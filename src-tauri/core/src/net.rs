//! How Kekenik's own requests reach the internet. Browsers use the proxy set in
//! Windows (most VPN programs set one); without it GitHub can be unreachable.

/// The routes to try, the preferred one first. `None` is what ureq does by
/// itself: the proxy of the environment, or a direct connection.
pub fn routes() -> Vec<Option<ureq::Proxy>> {
    // A proxy named in the environment wins over the system's.
    if ureq::Proxy::try_from_env().is_some() {
        return vec![None];
    }
    match system_proxy().and_then(|address| ureq::Proxy::new(&address).ok()) {
        // Direct comes second: the setting can outlive the program behind it.
        Some(proxy) => vec![Some(proxy), None],
        None => vec![None],
    }
}

#[cfg(windows)]
fn system_proxy() -> Option<String> {
    let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
    let mut command =
        std::process::Command::new(std::path::Path::new(&root).join("System32\\reg.exe"));
    command.args([
        "query",
        r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings",
    ]);
    crate::git::run::hide_console(&mut command);
    let output = command.output().ok()?;
    parse_settings(&String::from_utf8_lossy(&output.stdout))
}

#[cfg(not(windows))]
fn system_proxy() -> Option<String> {
    None
}

/// Reads `reg query` output. `ProxyServer` is either `host:port` or a list such
/// as `http=host:port;https=host:port`. SOCKS and scripts are not supported.
#[cfg_attr(not(windows), allow(dead_code))]
fn parse_settings(listing: &str) -> Option<String> {
    let value = |name: &str| {
        listing.lines().find_map(|line| {
            let mut words = line.split_whitespace();
            (words.next() == Some(name)).then(|| words.nth(1))?
        })
    };
    if value("ProxyEnable")? != "0x1" {
        return None;
    }
    let server = value("ProxyServer")?;
    let address = if server.contains('=') {
        let of = |kind: &str| {
            server
                .split(';')
                .find_map(|part| part.strip_prefix(kind)?.strip_prefix('='))
        };
        of("https").or_else(|| of("http"))?
    } else {
        server
    };
    Some(match address.split_once("://") {
        Some(_) => address.to_string(),
        None => format!("http://{address}"),
    })
}

#[cfg(test)]
mod tests {
    use super::parse_settings;

    #[test]
    fn reads_the_windows_proxy_setting() {
        let listing = |enable: &str, server: &str| {
            format!(
                "    ProxyEnable    REG_DWORD    {enable}\r\n    ProxyServer    REG_SZ    {server}\r\n"
            )
        };
        let read = |enable, server| parse_settings(&listing(enable, server));
        assert_eq!(
            read("0x1", "127.0.0.1:10809").as_deref(),
            Some("http://127.0.0.1:10809")
        );
        assert_eq!(
            read("0x1", "http=a:1;https=b:2").as_deref(),
            Some("http://b:2")
        );
        assert_eq!(read("0x1", "socks=a:1"), None);
        assert_eq!(read("0x0", "127.0.0.1:10809"), None);
    }
}
