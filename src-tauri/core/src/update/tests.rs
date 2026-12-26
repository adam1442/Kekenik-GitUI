use std::sync::atomic::AtomicBool;

use super::*;
use crate::testing::TempDir;

// Made with `tauri signer` and a throwaway key, so the format matches releases.
const PAYLOAD: &[u8] = include_bytes!("../../tests/fixtures/payload.bin");
const SIGNATURE: &str = include_str!("../../tests/fixtures/payload.bin.sig");
const KEY: &str = include_str!("../../tests/fixtures/test.pub");

fn artifact() -> Artifact {
    Artifact {
        url: format!("{RELEASES}download/v9.0.0/x"),
        size: PAYLOAD.len() as u64,
        sha256: Sha256::digest(PAYLOAD)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect(),
        signature: SIGNATURE.into(),
    }
}

fn fetch(dir: &Path, data: &[u8], artifact: &Artifact, cancel: bool) -> Result<(), Error> {
    receive(
        &mut &data[..],
        artifact,
        KEY,
        &dir.join("download.bin"),
        &AtomicBool::new(cancel),
        &mut |_| {},
    )
}

fn write(path: &Path, text: &str) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

fn read(path: &Path) -> String {
    fs::read_to_string(path).unwrap()
}

#[test]
fn compares_versions_by_semantic_precedence() {
    for (current, next) in [
        ("0.1.0", "0.1.1"),
        ("0.9.0", "0.10.0"),
        ("1.0.0-beta.2", "1.0.0-beta.11"),
        ("1.0.0-rc.1", "1.0.0"),
    ] {
        assert!(is_newer(current, next), "{current} -> {next}");
        assert!(!is_newer(next, current), "{next} -> {current}");
    }
    assert!(!is_newer("1.0.0", "1.0.0"));
    assert!(!is_newer("1.0.0", "1.0.0+build.2"));
    assert!(!is_newer("1.0.0", "v2"));
}

#[test]
fn accepts_a_real_tauri_signature_and_rejects_changes() {
    assert_eq!(verify(KEY, PAYLOAD, SIGNATURE), Ok(()));
    let mut changed = PAYLOAD.to_vec();
    changed[0] ^= 1;
    assert!(matches!(
        verify(KEY, &changed, SIGNATURE),
        Err(Error::Untrusted(_))
    ));
    // Signed by somebody else.
    assert!(verify(PUBLIC_KEY, PAYLOAD, SIGNATURE).is_err());
    assert!(verify(KEY, PAYLOAD, "not a signature").is_err());
}

#[test]
fn the_compiled_in_key_is_readable() {
    PublicKey::decode(&decode_text(PUBLIC_KEY).unwrap()).unwrap();
}

#[test]
fn reads_no_unsigned_manifest() {
    let text = br#"{"version":"9.0.0","platforms":{}}"#;
    assert!(matches!(
        read_manifest(KEY, text, SIGNATURE),
        Err(Error::Untrusted(_))
    ));
}

#[test]
fn offers_only_newer_releases_for_this_system() {
    let manifest = Manifest {
        version: "9.0.0".into(),
        notes: "n".into(),
        platforms: [("linux-x86_64".to_string(), artifact())].into(),
    };
    assert!(select(&manifest, "0.1.0", "linux-x86_64").is_some());
    assert!(select(&manifest, "9.0.0", "linux-x86_64").is_none());
    assert!(select(&manifest, "0.1.0", "windows-x86_64").is_none());
}

#[test]
fn keeps_only_an_intact_download() {
    let dir = TempDir::new();
    let file = dir.path().join("download.bin");
    let mut tampered = PAYLOAD.to_vec();
    tampered[3] ^= 1;
    // The checksum is "right" for the tampered bytes: the signature still fails.
    let mut lying = artifact();
    lying.sha256 = Sha256::digest(&tampered)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    let longer = [PAYLOAD, b"x"].concat();
    for (data, expected) in [
        (&tampered[..], artifact()),
        (&tampered[..], lying),
        (&PAYLOAD[..5], artifact()),
        (&longer[..], artifact()),
    ] {
        assert!(matches!(
            fetch(dir.path(), data, &expected, false),
            Err(Error::Untrusted(_))
        ));
        assert!(!file.exists() && !dir.path().join("download.part").exists());
    }
    assert_eq!(
        fetch(dir.path(), PAYLOAD, &artifact(), true),
        Err(Error::Cancelled)
    );
    assert_eq!(fetch(dir.path(), PAYLOAD, &artifact(), false), Ok(()));
    assert_eq!(check_file(&file, &artifact(), KEY), Ok(()));
    // Changed on disk after the download.
    fs::write(&file, tampered).unwrap();
    assert!(check_file(&file, &artifact(), KEY).is_err());
}

#[test]
fn finds_what_to_replace() {
    let mac = detect(
        Os::MacOs,
        Path::new("/a/My Kekenik.app/Contents/MacOS/kekenik"),
        None,
    )
    .unwrap();
    assert_eq!(mac.program_dir, Path::new("/a"));
    assert_eq!(mac.name, "My Kekenik.app");
    assert_eq!(
        mac.launch,
        Path::new("My Kekenik.app/Contents/MacOS/kekenik")
    );
    let linux = detect(
        Os::Linux,
        Path::new("/tmp/.mount/usr/bin/kekenik"),
        Some(Path::new("/a/K.AppImage")),
    )
    .unwrap();
    assert_eq!(linux.launch, Path::new("K.AppImage"));
    assert_eq!(detect(Os::Linux, Path::new("/usr/bin/kekenik"), None), None);
    assert_eq!(detect(Os::MacOs, Path::new("/x/kekenik"), None), None);
}

fn package(path: &Path, entries: &[(&str, &str)]) {
    let mut zip = zip::ZipWriter::new(File::create(path).unwrap());
    for (name, text) in entries {
        zip.start_file(*name, zip::write::SimpleFileOptions::default())
            .unwrap();
        zip.write_all(text.as_bytes()).unwrap();
    }
    zip.finish().unwrap();
}

fn windows_install(dir: &Path) -> Install {
    write(&dir.join("app/kekenik.exe"), "old program");
    write(&dir.join("app/git/cmd/git.exe"), "old git");
    write(&dir.join("app/git/KEKENIK-MINGIT.txt"), "1");
    write(&dir.join("app/kekenik-data/settings.json"), "mine");
    detect(Os::Windows, &dir.join("app/kekenik.exe"), None).unwrap()
}

#[test]
fn updates_the_program_and_bundled_git_and_keeps_the_data() {
    let dir = TempDir::new();
    let install = windows_install(dir.path());
    let zip = dir.path().join("u.zip");
    package(
        &zip,
        &[
            ("Kekenik/Kekenik.exe", "new program"),
            ("Kekenik/git/cmd/git.exe", "new git"),
            ("Kekenik/licenses/Kekenik-LICENSE.txt", "MIT"),
            ("Kekenik/kekenik-data/settings.json", "theirs"),
        ],
    );
    let app = dir.path().join("app");
    let updates = app.join("kekenik-data/updates");
    let moves = stage(&install, &zip, &updates.join("staging")).unwrap();
    let swapped = swap(&moves).unwrap();
    assert_eq!(read(&app.join("kekenik.exe")), "new program");
    assert_eq!(read(&app.join("git/cmd/git.exe")), "new git");
    assert_eq!(read(&app.join("kekenik.exe.old")), "old program");
    record(&updates, &swapped).unwrap();
    assert!(clean_up(&app, &updates).is_empty());
    assert!(!app.join("kekenik.exe.old").exists() && !app.join("git.old").exists());
    assert!(!updates.exists());
    assert_eq!(read(&app.join("kekenik-data/settings.json")), "mine");
}

#[test]
fn leaves_a_git_folder_it_did_not_ship() {
    let dir = TempDir::new();
    let install = windows_install(dir.path());
    fs::remove_file(dir.path().join("app/git/KEKENIK-MINGIT.txt")).unwrap();
    let zip = dir.path().join("u.zip");
    package(
        &zip,
        &[
            ("Kekenik/Kekenik.exe", "new"),
            ("Kekenik/git/cmd/git.exe", "new git"),
        ],
    );
    let moves = stage(&install, &zip, &dir.path().join("staging")).unwrap();
    assert_eq!(moves.len(), 1);
}

#[test]
fn refuses_paths_that_leave_the_staging_folder() {
    let dir = TempDir::new();
    let zip = dir.path().join("u.zip");
    package(&zip, &[("../escaped.txt", "x")]);
    assert!(unzip(&zip, &dir.path().join("staging")).is_err());
    assert!(!dir.path().join("escaped.txt").exists());
}

#[test]
fn puts_everything_back_when_one_item_fails() {
    let dir = TempDir::new();
    let at = |name: &str| dir.path().join(name);
    write(&at("app/a"), "old a");
    write(&at("app/b/file"), "old b");
    write(&at("new/a"), "new a");
    write(&at("new/b/file"), "new b");
    let item = |name: &str| Move {
        staged: at("new").join(name),
        target: at("app").join(name),
    };
    // "c" was never staged, so its rename fails after two successes.
    write(&at("app/c"), "old c");
    let result = swap(&[item("a"), item("b"), item("c")]);
    assert!(matches!(result, Err(Error::Install(_))));
    assert_eq!(read(&at("app/a")), "old a");
    assert_eq!(read(&at("app/b/file")), "old b");
    assert_eq!(read(&at("app/c")), "old c");
    assert!(!at("app/a.old").exists() && !at("app/b.old").exists());
}

#[test]
fn restores_after_a_successful_swap() {
    let dir = TempDir::new();
    let target = dir.path().join("K.AppImage");
    let download = dir.path().join("d");
    write(&target, "old");
    write(&download, "new");
    let install = detect(Os::Linux, Path::new("x"), Some(&target)).unwrap();
    let swapped = swap(&stage(&install, &download, &dir.path().join("s")).unwrap()).unwrap();
    assert_eq!(read(&target), "new");
    swapped.restore().unwrap();
    assert_eq!(read(&target), "old");
}

#[test]
fn never_replaces_or_deletes_the_data_folder() {
    let dir = TempDir::new();
    let data = dir.path().join("Kekenik-Data");
    write(&data.join("x"), "mine");
    write(&dir.path().join("new/x"), "other");
    assert!(swap(&[Move {
        staged: dir.path().join("new"),
        target: data.clone(),
    }])
    .is_err());
    let updates = dir.path().join("updates");
    write(
        &updates.join(RECORD),
        r#"["Kekenik-Data","../x.old","Kekenik-Data/x"]"#,
    );
    clean_up(dir.path(), &updates);
    assert_eq!(read(&data.join("x")), "mine");
}

/// The real situation on Windows: the program being replaced is running.
#[cfg(windows)]
#[test]
fn replaces_a_running_program_and_rolls_back_around_a_locked_file() {
    use std::os::windows::fs::OpenOptionsExt;
    let dir = TempDir::new();
    let exe = dir.path().join("kekenik.exe");
    fs::copy(r"C:\Windows\System32\PING.EXE", &exe).unwrap();
    let mut running = std::process::Command::new(&exe)
        .args(["-n", "30", "127.0.0.1"])
        .stdout(std::process::Stdio::null())
        .spawn()
        .unwrap();
    write(&dir.path().join("new/kekenik.exe"), "new");
    write(&dir.path().join("git/locked"), "old git");
    write(&dir.path().join("new/git/locked"), "new git");
    let item = |name: &str| Move {
        staged: dir.path().join("new").join(name),
        target: dir.path().join(name),
    };
    let lock = fs::OpenOptions::new()
        .read(true)
        .share_mode(0)
        .open(dir.path().join("git/locked"))
        .unwrap();
    assert!(swap(&[item("kekenik.exe"), item("git")]).is_err());
    assert!(fs::metadata(&exe).unwrap().len() > 3, "old program is back");
    drop(lock);
    // Rolling back discards what was staged; the updater stages again.
    write(&dir.path().join("new/kekenik.exe"), "new");
    let swapped = swap(&[item("kekenik.exe"), item("git")]).unwrap();
    assert_eq!(read(&exe), "new");
    let updates = dir.path().join("updates");
    record(&updates, &swapped).unwrap();
    // Still running, so it cannot be deleted yet.
    assert_eq!(clean_up(dir.path(), &updates), ["kekenik.exe.old"]);
    running.kill().unwrap();
    running.wait().unwrap();
    assert!(clean_up(dir.path(), &updates).is_empty());
}

/// Hands out `data` five bytes at a time and fails every other connection.
#[test]
fn a_broken_connection_is_resumed_where_it_stopped() {
    let data: Vec<u8> = (0..23).collect();
    let cancel = AtomicBool::new(false);
    let mut calls = 0;
    let mut reader = super::Resuming {
        open: |offset: u64, _| {
            calls += 1;
            if calls % 2 == 0 {
                return Err(Error::Network("reset".into()));
            }
            let start = offset as usize;
            let piece = data[start..(start + 5).min(data.len())].to_vec();
            Ok(Box::new(std::io::Cursor::new(piece)) as super::Source)
        },
        source: None,
        offset: 0,
        size: 23,
        route: 0,
        failures: 0,
        delivered: false,
        pause: std::time::Duration::ZERO,
        cancel: &cancel,
    };
    let mut received = Vec::new();
    std::io::Read::read_to_end(&mut reader, &mut received).unwrap();
    assert_eq!(received, data);
}
