//! Removes credentials from text before it is shown or logged.
//! `src/git/redact.ts` covers the same cases on the frontend.

const TOKEN_PREFIXES: &[&str] = &[
    "ghp_",
    "gho_",
    "ghu_",
    "ghs_",
    "ghr_",
    "github_pat_",
    "glpat-",
];

fn is_token_char(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_' || c == '-'
}

fn url_credentials(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(at) = rest.find("://") {
        let (head, tail) = rest.split_at(at + 3);
        out.push_str(head);
        let end = tail
            .find(|c: char| c == '/' || c.is_whitespace() || c == '\'' || c == '"')
            .unwrap_or(tail.len());
        match tail[..end].rfind('@') {
            Some(user_end) => {
                out.push_str("***");
                rest = &tail[user_end..];
            }
            None => rest = tail,
        }
    }
    out.push_str(rest);
    out
}

fn tokens(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some((at, prefix)) = TOKEN_PREFIXES
        .iter()
        .filter_map(|p| rest.find(p).map(|at| (at, *p)))
        .min()
    {
        out.push_str(&rest[..at]);
        let body = &rest[at + prefix.len()..];
        let length = body.find(|c| !is_token_char(c)).unwrap_or(body.len());
        if length >= 16 {
            out.push_str("***");
        } else {
            out.push_str(&rest[at..at + prefix.len() + length]);
        }
        rest = &body[length..];
    }
    out.push_str(rest);
    out
}

fn authorization(line: &str) -> String {
    // ASCII lowercasing keeps byte positions.
    let lower = line.to_ascii_lowercase();
    match lower.find("authorization:") {
        Some(at) => format!("{}authorization: ***", &line[..at]),
        None => line.to_string(),
    }
}

/// `secrets` are exact values known to this process.
pub fn redact(text: &str, secrets: &[&str]) -> String {
    let mut text = text.to_string();
    for secret in secrets.iter().filter(|s| s.len() >= 8) {
        text = text.replace(secret, "***");
    }
    tokens(&url_credentials(&text))
        .split('\n')
        .map(authorization)
        .collect::<Vec<_>>()
        .join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hides_credentials_and_keeps_the_rest() {
        let token = format!("ghp_{}", "a1".repeat(18));
        let text = format!(
            "fatal: https://user:pw@example.com/a.git\ntoken {token} end\nAuthorization: Basic QUJD\nsecret-value-1"
        );
        assert_eq!(
            redact(&text, &["secret-value-1"]),
            "fatal: https://***@example.com/a.git\ntoken *** end\nauthorization: ***\n***"
        );
        assert_eq!(
            redact("ghp_short https://a.io/x@y", &[]),
            "ghp_short https://a.io/x@y"
        );
    }
}
