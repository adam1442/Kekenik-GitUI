//! The only HTTP requests Kekenik makes: a fixed set of calls to
//! `api.github.com`. The token is added here and never reaches the webview.

use std::time::Duration;

use serde::Serialize;

const HOST: &str = "https://api.github.com";
const MAX_BODY: u64 = 8 * 1024 * 1024;

#[derive(Debug, Serialize)]
pub struct Response {
    pub status: u16,
    pub body: String,
    /// GitHub reports another page of results.
    pub more: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Error {
    NotAllowed(String),
    Network(String),
}

fn is_name(value: &str) -> bool {
    !value.is_empty()
        && !matches!(value, "." | "..")
        && value
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.'))
}

fn is_query(value: &str) -> bool {
    value
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'=' | b'&' | b'_' | b',' | b'-'))
}

/// A new repository: only its name, description and visibility.
fn is_new_repository(body: &str) -> bool {
    serde_json::from_str::<serde_json::Map<String, serde_json::Value>>(body).is_ok_and(|map| {
        map.iter().all(|(key, value)| match key.as_str() {
            "name" => value.as_str().is_some_and(is_name),
            "description" => value.is_string(),
            "private" => value.is_boolean(),
            _ => false,
        }) && map.contains_key("name")
            && map.contains_key("private")
    })
}

/// `owner/name` and whatever follows it.
fn repository_route(route: &str) -> Option<Vec<&str>> {
    let parts: Vec<&str> = route.strip_prefix("/repos/")?.split('/').collect();
    (parts.len() >= 2 && parts.iter().all(|part| is_name(part))).then(|| parts[2..].to_vec())
}

/// A pull request: title, the two branches, description and draft state.
fn is_new_pull_request(body: &str) -> bool {
    serde_json::from_str::<serde_json::Map<String, serde_json::Value>>(body).is_ok_and(|map| {
        map.iter().all(|(key, value)| match key.as_str() {
            "title" | "head" | "base" | "body" => value.is_string(),
            "draft" => value.is_boolean(),
            _ => false,
        }) && ["title", "head", "base"]
            .iter()
            .all(|key| map.contains_key(*key))
    })
}

pub fn allowed(method: &str, path: &str, body: Option<&str>) -> bool {
    let (route, query) = path.split_once('?').unwrap_or((path, ""));
    if !is_query(query) {
        return false;
    }
    match (method, body) {
        ("GET", None) => match route {
            "/user" | "/user/repos" | "/user/starred" => true,
            _ => repository_route(route).is_some_and(|rest| {
                matches!(
                    rest.as_slice(),
                    [] | ["pulls"] | ["actions", "runs"] | ["commits", _, "check-runs" | "status"]
                )
            }),
        },
        ("POST", Some(body)) => {
            (path == "/user/repos" && is_new_repository(body))
                || (query.is_empty()
                    && repository_route(route).is_some_and(|rest| rest == ["pulls"])
                    && is_new_pull_request(body))
        }
        _ => false,
    }
}

pub fn request(
    token: &str,
    method: &str,
    path: &str,
    body: Option<&str>,
) -> Result<Response, Error> {
    if !allowed(method, path, body) {
        return Err(Error::NotAllowed(format!("{method} {path}")));
    }
    // The system's proxy, when there is one.
    let proxy = crate::net::routes().into_iter().next().flatten();
    let builder = ureq::Agent::config_builder()
        .https_only(true)
        // A redirect must never carry the token somewhere else.
        .max_redirects(0)
        .max_redirects_will_error(false)
        .http_status_as_error(false)
        .timeout_global(Some(Duration::from_secs(30)))
        .tls_config(
            ureq::tls::TlsConfig::builder()
                .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                .build(),
        );
    let agent: ureq::Agent = match proxy {
        Some(proxy) => builder.proxy(Some(proxy)),
        None => builder,
    }
    .build()
    .into();
    let url = format!("{HOST}{path}");
    let authorization = format!("Bearer {token}");
    let headers = [
        ("Authorization", authorization.as_str()),
        ("Accept", "application/vnd.github+json"),
        ("X-GitHub-Api-Version", "2022-11-28"),
        ("User-Agent", "Kekenik"),
    ];
    let result = match body {
        None => {
            let mut call = agent.get(&url);
            for (name, value) in headers {
                call = call.header(name, value);
            }
            call.call()
        }
        Some(body) => {
            let mut call = agent.post(&url).header("Content-Type", "application/json");
            for (name, value) in headers {
                call = call.header(name, value);
            }
            call.send(body)
        }
    };
    let mut response = result.map_err(|error| Error::Network(error.to_string()))?;
    let more = response
        .headers()
        .get("link")
        .and_then(|value| value.to_str().ok())
        .is_some_and(|link| link.contains("rel=\"next\""));
    let status = response.status().as_u16();
    let body = response
        .body_mut()
        .with_config()
        .limit(MAX_BODY)
        .read_to_string()
        .map_err(|error| Error::Network(error.to_string()))?;
    Ok(Response { status, body, more })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_pull_requests_and_their_checks_only() {
        let body = r#"{"title":"t","head":"a","base":"main","body":"","draft":false}"#;
        assert!(allowed(
            "GET",
            "/repos/o/n/pulls?state=open&per_page=100",
            None
        ));
        assert!(allowed("GET", "/repos/o/n/commits/abc123/check-runs", None));
        assert!(allowed("GET", "/repos/o/n/commits/abc123/status", None));
        assert!(allowed("POST", "/repos/o/n/pulls", Some(body)));
        assert!(allowed("GET", "/repos/o/n/actions/runs?head_sha=abc", None));
        assert!(!allowed("POST", "/repos/o/n/merges", Some(body)));
        assert!(!allowed(
            "POST",
            "/repos/o/n/pulls",
            Some(r#"{"title":"t"}"#)
        ));
        assert!(!allowed("GET", "/repos/o/n/actions/secrets", None));
        assert!(!allowed("GET", "/repos/o/../pulls", None));
    }

    #[test]
    fn allows_only_the_listed_calls() {
        for path in [
            "/user",
            "/user/repos?per_page=30&page=2&affiliation=owner&sort=updated",
            "/user/starred?per_page=30",
            "/repos/octo/hello.world",
        ] {
            assert!(allowed("GET", path, None), "{path}");
        }
        for path in [
            "/users/x",
            "/user/keys",
            "/repos/octo",
            "/repos/../user",
            "/repos/a/b/collaborators",
            "/user?x=%2e",
            "@evil.example/user",
        ] {
            assert!(!allowed("GET", path, None), "{path}");
        }
        let body = r#"{"name":"demo","private":true,"description":"x"}"#;
        assert!(allowed("POST", "/user/repos", Some(body)));
        assert!(!allowed("POST", "/user/keys", Some(body)));
        assert!(!allowed("POST", "/user/repos", Some(r#"{"name":"demo"}"#)));
        assert!(!allowed("DELETE", "/repos/a/b", None));
    }
}
