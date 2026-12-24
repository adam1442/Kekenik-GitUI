//! The GitHub token. Never stored as plain text: DPAPI on Windows, a passphrase
//! (Argon2id + AES-256-GCM) anywhere, or memory only.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use aes_gcm::aead::rand_core::RngCore;
use aes_gcm::aead::{Aead, KeyInit, OsRng};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::engine::general_purpose::STANDARD as BASE64;
use base64::Engine;
use serde::{Deserialize, Serialize};

use crate::store;

const FILE: &str = "github-token.json";
/// 64 MiB, 3 passes.
const MEMORY_KIB: u32 = 64 * 1024;
const PASSES: u32 = 3;
pub const MIN_PASSPHRASE: usize = 8;

pub const DPAPI_AVAILABLE: bool = cfg!(windows);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    Memory,
    Dpapi,
    Passphrase,
}

#[derive(Debug, PartialEq, Eq)]
pub enum SecretError {
    InvalidToken,
    WeakPassphrase,
    WrongPassphrase,
    /// DPAPI data from another Windows user or PC, or a damaged file.
    Unreadable,
    Unsupported,
    Io(String),
}

impl From<io::Error> for SecretError {
    fn from(error: io::Error) -> Self {
        Self::Io(error.to_string())
    }
}

#[derive(Serialize, Deserialize)]
struct Sealed {
    version: u32,
    mode: Mode,
    data: String,
    #[serde(default)]
    salt: String,
    #[serde(default)]
    nonce: String,
    #[serde(default)]
    memory_kib: u32,
    #[serde(default)]
    passes: u32,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// How the token is kept, `None` when there is none.
    pub mode: Option<Mode>,
    /// A passphrase is needed before the token can be used.
    pub locked: bool,
    /// The saved token cannot be opened here; sign in again.
    pub unreadable: bool,
    pub dpapi_available: bool,
}

pub struct TokenVault {
    path: PathBuf,
    cached: Mutex<Option<(Mode, String)>>,
}

fn valid_token(token: &str) -> bool {
    (20..=255).contains(&token.len())
        && token.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
}

fn key(
    passphrase: &str,
    salt: &[u8],
    memory_kib: u32,
    passes: u32,
) -> Result<[u8; 32], SecretError> {
    // A tampered file must not make us allocate without limit.
    if memory_kib > 512 * 1024 || passes > 10 {
        return Err(SecretError::Unreadable);
    }
    let params =
        Params::new(memory_kib, passes, 1, Some(32)).map_err(|_| SecretError::Unreadable)?;
    let mut key = [0; 32];
    Argon2::new(Algorithm::Argon2id, Version::V0x13, params)
        .hash_password_into(passphrase.as_bytes(), salt, &mut key)
        .map_err(|_| SecretError::Unreadable)?;
    Ok(key)
}

fn seal_with_passphrase(token: &str, passphrase: &str) -> Result<Sealed, SecretError> {
    if passphrase.chars().count() < MIN_PASSPHRASE {
        return Err(SecretError::WeakPassphrase);
    }
    let (mut salt, mut nonce) = ([0u8; 16], [0u8; 12]);
    OsRng.fill_bytes(&mut salt);
    OsRng.fill_bytes(&mut nonce);
    let key = key(passphrase, &salt, MEMORY_KIB, PASSES)?;
    let data = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key))
        .encrypt(Nonce::from_slice(&nonce), token.as_bytes())
        .map_err(|_| SecretError::Unreadable)?;
    Ok(Sealed {
        version: 1,
        mode: Mode::Passphrase,
        data: BASE64.encode(data),
        salt: BASE64.encode(salt),
        nonce: BASE64.encode(nonce),
        memory_kib: MEMORY_KIB,
        passes: PASSES,
    })
}

fn decode(text: &str) -> Result<Vec<u8>, SecretError> {
    BASE64.decode(text).map_err(|_| SecretError::Unreadable)
}

fn open_with_passphrase(sealed: &Sealed, passphrase: &str) -> Result<String, SecretError> {
    let key = key(
        passphrase,
        &decode(&sealed.salt)?,
        sealed.memory_kib,
        sealed.passes,
    )?;
    let nonce = decode(&sealed.nonce)?;
    if nonce.len() != 12 {
        return Err(SecretError::Unreadable);
    }
    let plain = Aes256Gcm::new(Key::<Aes256Gcm>::from_slice(&key))
        .decrypt(Nonce::from_slice(&nonce), decode(&sealed.data)?.as_slice())
        .map_err(|_| SecretError::WrongPassphrase)?;
    String::from_utf8(plain).map_err(|_| SecretError::Unreadable)
}

#[cfg(windows)]
mod dpapi {
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    };

    fn run(input: &[u8], protect: bool) -> Option<Vec<u8>> {
        let source = CRYPT_INTEGER_BLOB {
            cbData: u32::try_from(input.len()).ok()?,
            pbData: input.as_ptr().cast_mut(),
        };
        let mut output = CRYPT_INTEGER_BLOB {
            cbData: 0,
            pbData: std::ptr::null_mut(),
        };
        // SAFETY: `source` borrows `input` for the call only (the API does not
        // write to it); `output` is allocated by Windows and freed below.
        unsafe {
            let ok = if protect {
                CryptProtectData(
                    &source,
                    std::ptr::null(),
                    std::ptr::null(),
                    std::ptr::null(),
                    std::ptr::null(),
                    CRYPTPROTECT_UI_FORBIDDEN,
                    &mut output,
                )
            } else {
                CryptUnprotectData(
                    &source,
                    std::ptr::null_mut(),
                    std::ptr::null(),
                    std::ptr::null(),
                    std::ptr::null(),
                    CRYPTPROTECT_UI_FORBIDDEN,
                    &mut output,
                )
            };
            if ok == 0 {
                return None;
            }
            let bytes = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
            LocalFree(output.pbData.cast());
            Some(bytes)
        }
    }

    pub fn protect(input: &[u8]) -> Option<Vec<u8>> {
        run(input, true)
    }

    pub fn unprotect(input: &[u8]) -> Option<Vec<u8>> {
        run(input, false)
    }
}

#[cfg(not(windows))]
mod dpapi {
    pub fn protect(_: &[u8]) -> Option<Vec<u8>> {
        None
    }
    pub fn unprotect(_: &[u8]) -> Option<Vec<u8>> {
        None
    }
}

impl TokenVault {
    pub fn new(data_dir: &Path) -> Self {
        Self {
            path: data_dir.join(FILE),
            cached: Mutex::new(None),
        }
    }

    fn sealed(&self) -> Option<Result<Sealed, SecretError>> {
        let bytes = fs::read(&self.path).ok()?;
        Some(serde_json::from_slice(&bytes).map_err(|_| SecretError::Unreadable))
    }

    fn cache(&self) -> std::sync::MutexGuard<'_, Option<(Mode, String)>> {
        self.cached.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn open_dpapi(sealed: &Sealed) -> Result<String, SecretError> {
        let plain = dpapi::unprotect(&decode(&sealed.data)?).ok_or(SecretError::Unreadable)?;
        String::from_utf8(plain).map_err(|_| SecretError::Unreadable)
    }

    /// The token for git, opening DPAPI data on first use.
    pub fn token(&self) -> Option<String> {
        if let Some((_, token)) = self.cache().as_ref() {
            return Some(token.clone());
        }
        let sealed = self.sealed()?.ok()?;
        if sealed.mode != Mode::Dpapi {
            return None;
        }
        let token = Self::open_dpapi(&sealed).ok()?;
        *self.cache() = Some((Mode::Dpapi, token.clone()));
        Some(token)
    }

    pub fn status(&self) -> Status {
        let unlocked = self.token().is_some();
        let cached = self.cache().as_ref().map(|(mode, _)| *mode);
        let sealed = self.sealed();
        let mode = cached.or(match &sealed {
            Some(Ok(sealed)) => Some(sealed.mode),
            _ => None,
        });
        Status {
            mode,
            locked: !unlocked && mode == Some(Mode::Passphrase),
            unreadable: !unlocked && (matches!(sealed, Some(Err(_))) || mode == Some(Mode::Dpapi)),
            dpapi_available: DPAPI_AVAILABLE,
        }
    }

    pub fn save(&self, token: &str, mode: Mode, passphrase: &str) -> Result<(), SecretError> {
        let token = token.trim();
        if !valid_token(token) {
            return Err(SecretError::InvalidToken);
        }
        let sealed = match mode {
            Mode::Memory => None,
            Mode::Passphrase => Some(seal_with_passphrase(token, passphrase)?),
            Mode::Dpapi => Some(Sealed {
                version: 1,
                mode,
                data: BASE64
                    .encode(dpapi::protect(token.as_bytes()).ok_or(SecretError::Unsupported)?),
                salt: String::new(),
                nonce: String::new(),
                memory_kib: 0,
                passes: 0,
            }),
        };
        match sealed {
            // No `.bak`: a signed-out token must not linger on disk.
            Some(sealed) => store::write_atomic(
                &self.path,
                &serde_json::to_vec_pretty(&sealed).map_err(io::Error::from)?,
            )?,
            None => self.remove_file()?,
        }
        *self.cache() = Some((mode, token.to_string()));
        Ok(())
    }

    pub fn unlock(&self, passphrase: &str) -> Result<(), SecretError> {
        let sealed = self.sealed().ok_or(SecretError::Unreadable)??;
        if sealed.mode != Mode::Passphrase {
            return Err(SecretError::Unsupported);
        }
        let token = open_with_passphrase(&sealed, passphrase)?;
        *self.cache() = Some((Mode::Passphrase, token));
        Ok(())
    }

    fn remove_file(&self) -> Result<(), SecretError> {
        match fs::remove_file(&self.path) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    }

    pub fn forget(&self) -> Result<(), SecretError> {
        *self.cache() = None;
        self.remove_file()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    const TOKEN: &str = "ghp_exampleExampleExample0000";

    #[test]
    fn passphrase_mode_never_writes_the_token() {
        let temp = TempDir::new();
        let vault = TokenVault::new(temp.path());
        assert_eq!(
            vault.save(TOKEN, Mode::Passphrase, "short"),
            Err(SecretError::WeakPassphrase)
        );
        vault
            .save(TOKEN, Mode::Passphrase, "correct horse")
            .unwrap();
        let file = fs::read_to_string(temp.path().join(FILE)).unwrap();
        assert!(!file.contains(TOKEN) && !file.contains("ghp_"));

        let restarted = TokenVault::new(temp.path());
        assert!(restarted.status().locked);
        assert_eq!(restarted.token(), None);
        assert_eq!(
            restarted.unlock("wrong horse!"),
            Err(SecretError::WrongPassphrase)
        );
        restarted.unlock("correct horse").unwrap();
        assert_eq!(restarted.token().as_deref(), Some(TOKEN));
        restarted.forget().unwrap();
        assert!(!temp.path().join(FILE).exists());
        assert_eq!(restarted.status().mode, None);
    }

    #[test]
    fn memory_mode_leaves_nothing_on_disk() {
        let temp = TempDir::new();
        let vault = TokenVault::new(temp.path());
        vault.save(TOKEN, Mode::Memory, "").unwrap();
        assert_eq!(vault.token().as_deref(), Some(TOKEN));
        assert_eq!(fs::read_dir(temp.path()).unwrap().count(), 0);
        assert_eq!(
            vault.save("has space in it, not a token", Mode::Memory, ""),
            Err(SecretError::InvalidToken)
        );
    }

    #[test]
    #[cfg(windows)]
    fn dpapi_survives_a_restart() {
        let temp = TempDir::new();
        TokenVault::new(temp.path())
            .save(TOKEN, Mode::Dpapi, "")
            .unwrap();
        assert!(!fs::read_to_string(temp.path().join(FILE))
            .unwrap()
            .contains(TOKEN));
        assert_eq!(TokenVault::new(temp.path()).token().as_deref(), Some(TOKEN));
    }
}
