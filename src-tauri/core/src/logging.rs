//! A small rotating log in `kekenik-data/logs`, with secrets removed.

use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::redact::redact;

const MAX_BYTES: u64 = 512 * 1024;
const OLD_FILES: usize = 3;
const MAX_LINE: usize = 4 * 1024;

pub struct Logger {
    dir: PathBuf,
    max_bytes: u64,
    lock: Mutex<()>,
}

impl Logger {
    pub fn new(data_dir: &std::path::Path) -> Self {
        Self {
            dir: data_dir.join("logs"),
            max_bytes: MAX_BYTES,
            lock: Mutex::new(()),
        }
    }

    pub fn info(&self, message: &str) {
        self.write("INFO", message);
    }

    pub fn error(&self, message: &str) {
        self.write("ERROR", message);
    }

    /// Logging must never break the app, so failures are ignored.
    fn write(&self, level: &str, message: &str) {
        let _guard = self.lock.lock();
        let seconds = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        let mut line = redact(message, &[]).replace(['\r', '\n'], " | ");
        if line.len() > MAX_LINE {
            let mut end = MAX_LINE;
            while !line.is_char_boundary(end) {
                end -= 1;
            }
            line.truncate(end);
        }
        let _ = fs::create_dir_all(&self.dir);
        let current = self.dir.join("kekenik.log");
        if fs::metadata(&current).is_ok_and(|m| m.len() >= self.max_bytes) {
            for index in (1..OLD_FILES).rev() {
                let _ = fs::rename(self.old(index), self.old(index + 1));
            }
            let _ = fs::rename(&current, self.old(1));
        }
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(current) {
            let _ = writeln!(file, "{} {level} {line}", timestamp(seconds));
        }
    }

    fn old(&self, index: usize) -> PathBuf {
        self.dir.join(format!("kekenik.{index}.log"))
    }
}

/// UTC time without a date library (Howard Hinnant's civil-from-days).
fn timestamp(seconds: u64) -> String {
    let days = (seconds / 86_400) as i64 + 719_468;
    let era = days / 146_097;
    let doe = days - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + i64::from(month <= 2);
    let (h, m, s) = (seconds / 3600 % 24, seconds / 60 % 60, seconds % 60);
    format!("{year:04}-{month:02}-{day:02}T{h:02}:{m:02}:{s:02}Z")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::TempDir;

    #[test]
    fn rotates_and_redacts() {
        let temp = TempDir::new();
        let mut log = Logger::new(temp.path());
        log.max_bytes = 100;
        for _ in 0..20 {
            log.error("push https://me:hunter2@example.com failed\nsecond line that is long enough to rotate the file");
        }
        let files: Vec<_> = fs::read_dir(temp.path().join("logs")).unwrap().collect();
        assert_eq!(files.len(), OLD_FILES + 1);
        let text = fs::read_to_string(temp.path().join("logs/kekenik.log")).unwrap();
        assert!(text.contains("https://***@example.com") && !text.contains("hunter2"));
        assert_eq!(text.lines().count(), 1);
    }

    #[test]
    fn formats_utc_time() {
        assert_eq!(timestamp(0), "1970-01-01T00:00:00Z");
        assert_eq!(timestamp(1_709_210_096), "2024-02-29T12:34:56Z");
    }
}
