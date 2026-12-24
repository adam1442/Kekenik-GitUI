//! Release check: `verify_release <assets folder> [public key file]`.
//! Verifies `latest.json` and every file it lists with the key compiled into
//! the app, so a wrong signing secret can never produce a published release.

use std::path::Path;

use kekenik_core::update::{check_file, read_manifest, PUBLIC_KEY};

fn main() {
    let mut args = std::env::args().skip(1);
    let assets = args.next().expect("assets folder");
    let assets = Path::new(&assets);
    let key = args.next().map_or_else(
        || PUBLIC_KEY.to_string(),
        |file| std::fs::read_to_string(file).expect("public key"),
    );
    let manifest = std::fs::read(assets.join("latest.json")).expect("latest.json");
    let signature = std::fs::read_to_string(assets.join("latest.json.sig")).expect("signature");
    let manifest = read_manifest(&key, &manifest, &signature).expect("manifest signature");
    for (platform, artifact) in &manifest.platforms {
        let name = artifact.url.rsplit('/').next().unwrap_or_default();
        check_file(&assets.join(name), artifact, &key)
            .unwrap_or_else(|error| panic!("{platform} {name}: {error:?}"));
        println!("verified {name}");
    }
}
