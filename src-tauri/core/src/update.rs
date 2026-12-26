//! The portable updater. Tauri's own updater runs installers on Windows, so
//! Kekenik replaces its own files instead:
//! manifest (signed) → compare versions → download (size, SHA-256, signature)
//! → unpack beside the data folder → swap by renaming, with rollback.
//!
//! Every replaced item is a direct child of the program folder, and
//! `kekenik-data` can never be one of them.

use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use base64::Engine;
use minisign_verify::{PublicKey, Signature};
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::net;
use crate::paths::{Os, DATA_DIR_NAME};

/// Releases are read from here and nowhere else.
pub const RELEASES: &str = "https://github.com/adam1442/Kekenik-GitUI/releases/";
/// The key every update must be signed with (`tauri signer generate`).
pub const PUBLIC_KEY: &str = include_str!("../../updater.pub");

const MAX_MANIFEST: u64 = 256 * 1024;
const MAX_ARTIFACT: u64 = 1024 * 1024 * 1024;
/// Top-level folder of the Windows package.
const PACKAGE_DIR: &str = "Kekenik";
/// Marks a `git` folder as the one Kekenik shipped.
const GIT_MARKER: &str = "git/KEKENIK-MINGIT.txt";
const LICENSE_MARKER: &str = "licenses/Kekenik-LICENSE.txt";
const README: &str = "READ ME - Kekenik.txt";
const RECORD: &str = "replaced.json";

#[derive(Debug, PartialEq, Eq)]
pub enum Error {
    Network(String),
    /// The signature, size or checksum is wrong. Nothing was installed.
    Untrusted(String),
    Cancelled,
    /// The files could not be replaced; the previous version is still there.
    Install(String),
}

impl From<io::Error> for Error {
    fn from(error: io::Error) -> Self {
        Error::Install(error.to_string())
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct Artifact {
    pub url: String,
    pub size: u64,
    pub sha256: String,
    pub signature: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Manifest {
    pub version: String,
    #[serde(default)]
    pub notes: String,
    pub platforms: BTreeMap<String, Artifact>,
}

#[derive(Debug, Clone)]
pub struct Release {
    pub version: String,
    pub notes: String,
    pub artifact: Artifact,
}

pub fn platform_key(os: Os) -> &'static str {
    match os {
        Os::Windows => "windows-x86_64",
        Os::Linux => "linux-x86_64",
        Os::MacOs => "darwin-universal",
    }
}

/// Semantic versioning order; anything unreadable is never "newer".
pub fn is_newer(current: &str, candidate: &str) -> bool {
    match (
        semver::Version::parse(current),
        semver::Version::parse(candidate),
    ) {
        (Ok(current), Ok(candidate)) => candidate.cmp_precedence(&current).is_gt(),
        _ => false,
    }
}

fn decode_text(base64: &str) -> Result<String, Error> {
    base64::engine::general_purpose::STANDARD
        .decode(base64.trim())
        .ok()
        .and_then(|bytes| String::from_utf8(bytes).ok())
        .ok_or_else(|| Error::Untrusted("unreadable signature or key".into()))
}

/// Both arguments are base64, the way `tauri signer` writes them.
pub fn verify(public_key: &str, data: &[u8], signature: &str) -> Result<(), Error> {
    let untrusted = |e: minisign_verify::Error| Error::Untrusted(e.to_string());
    let key = PublicKey::decode(&decode_text(public_key)?).map_err(untrusted)?;
    let signature = Signature::decode(&decode_text(signature)?).map_err(untrusted)?;
    key.verify(data, &signature, true).map_err(untrusted)
}

/// Nothing in the manifest is read before its signature is checked.
pub fn read_manifest(public_key: &str, bytes: &[u8], signature: &str) -> Result<Manifest, Error> {
    verify(public_key, bytes, signature)?;
    serde_json::from_slice(bytes).map_err(|e| Error::Untrusted(e.to_string()))
}

/// The release to offer, if the manifest is newer and has this system.
pub fn select(manifest: &Manifest, current: &str, platform: &str) -> Option<Release> {
    if !is_newer(current, &manifest.version) {
        return None;
    }
    let artifact = manifest.platforms.get(platform)?;
    Some(Release {
        version: manifest.version.clone(),
        notes: manifest.notes.clone(),
        artifact: artifact.clone(),
    })
}

/// A download is fetched in pieces, so a dropped or stalled connection costs
/// one piece and not the whole file.
const CHUNK: u64 = 1024 * 1024;
const CHUNK_TIMEOUT: Duration = Duration::from_secs(90);
/// Failures in a row, without a single byte, before giving up.
const ATTEMPTS: u32 = 8;

fn agent(timeout: Duration, proxy: Option<ureq::Proxy>) -> ureq::Agent {
    let builder = ureq::Agent::config_builder()
        .https_only(true)
        // GitHub redirects release downloads to its file host.
        .max_redirects(5)
        .http_status_as_error(false)
        .timeout_connect(Some(Duration::from_secs(20)))
        .timeout_global(Some(timeout))
        .tls_config(
            ureq::tls::TlsConfig::builder()
                .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                .build(),
        );
    match proxy {
        Some(proxy) => builder.proxy(Some(proxy)),
        None => builder,
    }
    .build()
    .into()
}

fn agents(timeout: Duration) -> Vec<ureq::Agent> {
    net::routes()
        .into_iter()
        .map(|proxy| agent(timeout, proxy))
        .collect()
}

fn get_once(agent: &ureq::Agent, url: &str) -> Result<Option<Vec<u8>>, Error> {
    let response = agent
        .get(url)
        .header("User-Agent", "Kekenik")
        .call()
        .map_err(|e| Error::Network(e.to_string()))?;
    match response.status().as_u16() {
        200 => response
            .into_body()
            .with_config()
            .limit(MAX_MANIFEST)
            .read_to_vec()
            .map(Some)
            .map_err(|e| Error::Network(e.to_string())),
        404 => Ok(None),
        status => Err(Error::Network(format!("HTTP {status} from {url}"))),
    }
}

fn get_text(url: &str) -> Result<Option<Vec<u8>>, Error> {
    let agents = agents(Duration::from_secs(20));
    let mut attempt = 0;
    loop {
        match get_once(&agents[attempt % agents.len()], url) {
            Err(_) if attempt < 3 => attempt += 1,
            result => return result,
        }
        std::thread::sleep(Duration::from_millis(500));
    }
}

type Source = Box<dyn Read>;

/// Reads a file of `size` bytes through as many connections as it takes.
/// `open(offset, route)` starts a connection at `offset`.
struct Resuming<'a, F> {
    open: F,
    source: Option<Source>,
    offset: u64,
    size: u64,
    /// Changes after a failure, to try another way out.
    route: usize,
    failures: u32,
    /// The open connection has delivered something.
    delivered: bool,
    pause: Duration,
    cancel: &'a AtomicBool,
}

impl<F: FnMut(u64, usize) -> Result<Source, Error>> Resuming<'_, F> {
    fn failed(&mut self, detail: String) -> io::Result<()> {
        self.source = None;
        self.route += 1;
        self.failures += 1;
        if self.failures >= ATTEMPTS {
            return Err(io::Error::other(detail));
        }
        std::thread::sleep(self.pause * self.failures.min(4));
        Ok(())
    }
}

impl<F: FnMut(u64, usize) -> Result<Source, Error>> Read for Resuming<'_, F> {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        while self.offset < self.size && !self.cancel.load(Ordering::Relaxed) {
            let Some(source) = &mut self.source else {
                match (self.open)(self.offset, self.route) {
                    Ok(source) => {
                        self.source = Some(source);
                        self.delivered = false;
                    }
                    Err(Error::Network(detail)) => self.failed(detail)?,
                    Err(other) => return Err(io::Error::other(format!("{other:?}"))),
                }
                continue;
            };
            match source.read(buffer) {
                // The end of a piece, unless nothing came at all.
                Ok(0) if self.delivered => self.source = None,
                Ok(0) => self.failed("the server sent nothing".into())?,
                Ok(count) => {
                    self.offset += count as u64;
                    self.delivered = true;
                    self.failures = 0;
                    return Ok(count);
                }
                Err(error) => self.failed(error.to_string())?,
            }
        }
        Ok(0)
    }
}

/// One piece of the file, from `offset` on.
fn open_range(agent: &ureq::Agent, url: &str, offset: u64, size: u64) -> Result<Source, Error> {
    let last = (offset + CHUNK).min(size) - 1;
    let response = agent
        .get(url)
        .header("User-Agent", "Kekenik")
        .header("Range", &format!("bytes={offset}-{last}"))
        .call()
        .map_err(|e| Error::Network(e.to_string()))?;
    let status = response.status().as_u16();
    let mut reader = response.into_body().into_reader();
    match status {
        206 => {}
        // The range was ignored: pass over what is already here.
        200 => {
            io::copy(&mut (&mut reader).take(offset), &mut io::sink())
                .map_err(|e| Error::Network(e.to_string()))?;
        }
        status => return Err(Error::Network(format!("HTTP {status} from {url}"))),
    }
    Ok(Box::new(reader))
}

/// The newest published release that is newer than `current`. `None` also when
/// nothing has been published yet. Pre-releases are never "latest" on GitHub.
pub fn check(current: &str, os: Os) -> Result<Option<Release>, Error> {
    let base = format!("{RELEASES}latest/download/latest.json");
    let Some(manifest) = get_text(&base)? else {
        return Ok(None);
    };
    let signature = get_text(&format!("{base}.sig"))?
        .ok_or_else(|| Error::Untrusted("the update manifest is not signed".into()))?;
    let manifest = read_manifest(PUBLIC_KEY, &manifest, &String::from_utf8_lossy(&signature))?;
    Ok(select(&manifest, current, platform_key(os)))
}

/// Writes `source` to `destination` only if it is exactly the signed artifact.
pub fn receive(
    source: &mut dyn Read,
    artifact: &Artifact,
    public_key: &str,
    destination: &Path,
    cancel: &AtomicBool,
    progress: &mut dyn FnMut(u64),
) -> Result<(), Error> {
    if artifact.size > MAX_ARTIFACT {
        return Err(Error::Untrusted("the download is implausibly large".into()));
    }
    let partial = destination.with_extension("part");
    let result = (|| {
        let mut file = File::create(&partial)?;
        let mut data = Vec::with_capacity(artifact.size as usize);
        let mut buffer = vec![0; 64 * 1024];
        let mut reported = 0;
        loop {
            if cancel.load(Ordering::Relaxed) {
                return Err(Error::Cancelled);
            }
            let count = source
                .read(&mut buffer)
                .map_err(|e| Error::Network(e.to_string()))?;
            if count == 0 {
                if cancel.load(Ordering::Relaxed) {
                    return Err(Error::Cancelled);
                }
                break;
            }
            data.extend_from_slice(&buffer[..count]);
            if data.len() as u64 > artifact.size {
                return Err(Error::Untrusted("the download is too large".into()));
            }
            file.write_all(&buffer[..count])?;
            // About a hundred reports per download.
            let done = data.len() as u64;
            if done - reported > artifact.size / 100 || done == artifact.size {
                reported = done;
                progress(done);
            }
        }
        file.sync_all()?;
        check_bytes(&data, artifact, public_key)
    })();
    match result {
        Ok(()) => Ok(fs::rename(&partial, destination)?),
        Err(error) => {
            let _ = fs::remove_file(&partial);
            Err(error)
        }
    }
}

fn check_bytes(data: &[u8], artifact: &Artifact, public_key: &str) -> Result<(), Error> {
    if data.len() as u64 != artifact.size {
        return Err(Error::Untrusted("the download is incomplete".into()));
    }
    let digest: String = Sha256::digest(data)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    if !digest.eq_ignore_ascii_case(&artifact.sha256) {
        return Err(Error::Untrusted("the checksum does not match".into()));
    }
    verify(public_key, data, &artifact.signature)
}

/// Checks a downloaded file again, right before it is installed.
pub fn check_file(path: &Path, artifact: &Artifact, public_key: &str) -> Result<(), Error> {
    check_bytes(&fs::read(path)?, artifact, public_key)
}

pub fn download(
    release: &Release,
    updates: &Path,
    cancel: &AtomicBool,
    progress: &mut dyn FnMut(u64),
) -> Result<PathBuf, Error> {
    let url = &release.artifact.url;
    if !url.starts_with(&format!("{RELEASES}download/")) {
        return Err(Error::Untrusted(format!("unexpected address: {url}")));
    }
    fs::create_dir_all(updates)?;
    let destination = updates.join("download.bin");
    let agents = agents(CHUNK_TIMEOUT);
    let size = release.artifact.size;
    let mut reader = Resuming {
        open: |offset, route: usize| open_range(&agents[route % agents.len()], url, offset, size),
        source: None,
        offset: 0,
        size,
        route: 0,
        failures: 0,
        delivered: false,
        pause: Duration::from_secs(1),
        cancel,
    };
    receive(
        &mut reader,
        &release.artifact,
        PUBLIC_KEY,
        &destination,
        cancel,
        progress,
    )?;
    Ok(destination)
}

/// How this copy of Kekenik was packaged, which decides what gets replaced.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Install {
    pub os: Os,
    pub program_dir: PathBuf,
    /// The executable (Windows), image (Linux) or bundle (macOS), by name.
    pub name: std::ffi::OsString,
    /// What to start after the update, relative to `program_dir`.
    pub launch: PathBuf,
}

/// `None` for copies that are not a release package, such as development builds.
pub fn detect(os: Os, executable: &Path, appimage: Option<&Path>) -> Option<Install> {
    let (target, inside) = match os {
        Os::Windows => (executable, None),
        Os::Linux => (appimage?, None),
        Os::MacOs => {
            let bundle = executable
                .ancestors()
                .find(|path| path.extension().is_some_and(|e| e == "app"))?;
            (bundle, executable.strip_prefix(bundle).ok())
        }
    };
    let name = target.file_name()?.to_os_string();
    let launch = match inside {
        Some(inside) => Path::new(&name).join(inside),
        None => PathBuf::from(&name),
    };
    Some(Install {
        os,
        program_dir: target.parent()?.to_path_buf(),
        name,
        launch,
    })
}

/// One item to put into the program folder.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Move {
    pub staged: PathBuf,
    pub target: PathBuf,
}

/// Unpacks the Windows package, refusing paths that leave the staging folder.
pub fn unzip(archive: &Path, staging: &Path) -> Result<(), Error> {
    let bad = |e: zip::result::ZipError| Error::Install(e.to_string());
    let mut zip = zip::ZipArchive::new(File::open(archive)?).map_err(bad)?;
    for index in 0..zip.len() {
        let mut entry = zip.by_index(index).map_err(bad)?;
        let path = entry
            .enclosed_name()
            .filter(|path| path.components().all(|c| matches!(c, Component::Normal(_))))
            .ok_or_else(|| {
                Error::Untrusted(format!("unsafe path: {}", entry.name_raw().escape_ascii()))
            })?;
        let output = staging.join(path);
        if entry.is_dir() {
            fs::create_dir_all(output)?;
        } else {
            if let Some(parent) = output.parent() {
                fs::create_dir_all(parent)?;
            }
            io::copy(&mut entry, &mut File::create(output)?)?;
        }
    }
    Ok(())
}

fn windows_moves(install: &Install, root: &Path) -> Result<Vec<Move>, Error> {
    let program = &install.program_dir;
    let executable = root.join("Kekenik.exe");
    if !executable.is_file() {
        return Err(Error::Install("the package has no Kekenik.exe".into()));
    }
    let mut moves = Vec::new();
    // A folder of the same name that Kekenik did not ship is left alone.
    for (name, marker) in [("git", GIT_MARKER), ("licenses", LICENSE_MARKER)] {
        let target = program.join(name);
        let ours = !target.exists() || program.join(marker).is_file();
        if ours && root.join(name).is_dir() {
            moves.push(Move {
                staged: root.join(name),
                target,
            });
        }
    }
    if root.join(README).is_file() {
        moves.push(Move {
            staged: root.join(README),
            target: program.join(README),
        });
    }
    // Last, so that a failure earlier never leaves a new program with old parts.
    moves.push(Move {
        staged: executable,
        target: program.join(&install.name),
    });
    Ok(moves)
}

/// Turns the verified download into the items to swap in.
pub fn stage(install: &Install, download: &Path, staging: &Path) -> Result<Vec<Move>, Error> {
    let _ = fs::remove_dir_all(staging);
    fs::create_dir_all(staging)?;
    let target = install.program_dir.join(&install.name);
    match install.os {
        Os::Windows => {
            unzip(download, staging)?;
            windows_moves(install, &staging.join(PACKAGE_DIR))
        }
        Os::Linux => {
            let staged = staging.join("Kekenik.AppImage");
            fs::copy(download, &staged)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                fs::set_permissions(&staged, fs::Permissions::from_mode(0o755))?;
            }
            Ok(vec![Move { staged, target }])
        }
        Os::MacOs => {
            // `ditto` keeps permissions, links and the code signature.
            let status = std::process::Command::new("/usr/bin/ditto")
                .args(["-x", "-k"])
                .arg(download)
                .arg(staging)
                .status()?;
            let staged = staging.join("Kekenik.app");
            let inside = install.launch.strip_prefix(&install.name);
            if !status.success() || !inside.is_ok_and(|path| staged.join(path).is_file()) {
                return Err(Error::Install("the package could not be unpacked".into()));
            }
            Ok(vec![Move { staged, target }])
        }
    }
}

fn old_name(target: &Path) -> PathBuf {
    let mut name = target.file_name().unwrap_or_default().to_os_string();
    name.push(".old");
    target.with_file_name(name)
}

fn remove(path: &Path) -> io::Result<()> {
    match fs::symlink_metadata(path) {
        Ok(meta) if meta.is_dir() => fs::remove_dir_all(path),
        Ok(_) => fs::remove_file(path),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
    }
}

/// What a swap changed, enough to undo it.
#[derive(Debug)]
pub struct Swapped(Vec<(PathBuf, Option<PathBuf>)>);

impl Swapped {
    /// Puts the previous version back.
    pub fn restore(self) -> Result<(), Error> {
        let mut failed = None;
        for (target, old) in self.0.into_iter().rev() {
            let result = match old {
                Some(old) => remove(&target).and_then(|()| fs::rename(&old, &target)),
                None => remove(&target),
            };
            if let Err(error) = result {
                failed = Some(format!("{}: {error}", target.display()));
            }
        }
        match failed {
            Some(detail) => Err(Error::Install(detail)),
            None => Ok(()),
        }
    }

    fn old_names(&self) -> Vec<String> {
        self.0
            .iter()
            .filter_map(|(_, old)| old.as_ref()?.file_name()?.to_str())
            .map(str::to_owned)
            .collect()
    }
}

fn swap_one(item: &Move, done: &mut Vec<(PathBuf, Option<PathBuf>)>) -> io::Result<()> {
    let Move { staged, target } = item;
    if fs::symlink_metadata(target).is_err() {
        fs::rename(staged, target)?;
        done.push((target.clone(), None));
        return Ok(());
    }
    let old = old_name(target);
    remove(&old)?;
    // On Unix a file is replaced in one step, so the program is never missing:
    // keep a second link (or copy) to the old one, then rename over it.
    if cfg!(unix) && target.is_file() {
        fs::hard_link(target, &old).or_else(|_| fs::copy(target, &old).map(drop))?;
        fs::rename(staged, target)?;
        done.push((target.clone(), Some(old)));
    } else {
        // Windows allows renaming a running program, but not overwriting it.
        fs::rename(target, &old)?;
        done.push((target.clone(), Some(old)));
        fs::rename(staged, target)?;
    }
    Ok(())
}

/// Replaces every target, or none of them.
pub fn swap(moves: &[Move]) -> Result<Swapped, Error> {
    for item in moves {
        let name = item.target.file_name().and_then(|n| n.to_str());
        if name.is_none_or(|n| n.eq_ignore_ascii_case(DATA_DIR_NAME)) {
            return Err(Error::Install("refusing to replace the data folder".into()));
        }
    }
    let mut done = Vec::new();
    for item in moves {
        if let Err(error) = swap_one(item, &mut done) {
            let detail = format!("{}: {error}", item.target.display());
            return Err(match Swapped(done).restore() {
                Ok(()) => Error::Install(detail),
                Err(Error::Install(more)) => Error::Install(format!("{detail}; {more}")),
                Err(other) => other,
            });
        }
    }
    Ok(Swapped(done))
}

/// Notes what the next start should delete. The names are relative, so a drive
/// letter change in between does not matter.
pub fn record(updates: &Path, swapped: &Swapped) -> Result<(), Error> {
    fs::create_dir_all(updates)?;
    let names = serde_json::to_vec(&swapped.old_names()).unwrap_or_default();
    Ok(fs::write(updates.join(RECORD), names)?)
}

/// Removes downloads and returns the replaced items that could not be deleted
/// yet (the old program may still be closing). Only recorded `.old` names that
/// sit directly in the program folder are ever removed.
pub fn clean_up(program_dir: &Path, updates: &Path) -> Vec<String> {
    let names: Vec<String> = fs::read(updates.join(RECORD))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    let left: Vec<String> = names
        .into_iter()
        .filter(|name| {
            let plain = Path::new(name).file_name() == Some(name.as_ref());
            plain && name.ends_with(".old") && remove(&program_dir.join(name)).is_err()
        })
        .collect();
    if left.is_empty() {
        let _ = fs::remove_dir_all(updates);
    } else if let Ok(bytes) = serde_json::to_vec(&left) {
        let _ = fs::write(updates.join(RECORD), bytes);
    }
    left
}

#[cfg(test)]
mod tests;
