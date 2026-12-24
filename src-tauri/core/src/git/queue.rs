//! One changing operation per repository at a time.

use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, Mutex};
use std::time::Duration;

use super::GitError;

#[derive(Default)]
pub struct Queue {
    busy: Mutex<HashSet<String>>,
    released: Condvar,
}

pub struct Turn<'a> {
    queue: &'a Queue,
    key: String,
}

impl Queue {
    /// Waits until no other operation holds `key`. Waiting can be cancelled.
    pub fn enter(&self, key: &str, cancel: &AtomicBool) -> Result<Turn<'_>, GitError> {
        let mut busy = self.busy.lock().unwrap_or_else(|e| e.into_inner());
        loop {
            if cancel.load(Ordering::SeqCst) {
                return Err(GitError::Cancelled);
            }
            if busy.insert(key.to_string()) {
                return Ok(Turn {
                    queue: self,
                    key: key.to_string(),
                });
            }
            busy = self
                .released
                .wait_timeout(busy, Duration::from_millis(50))
                .unwrap_or_else(|e| e.into_inner())
                .0;
        }
    }
}

impl Drop for Turn<'_> {
    fn drop(&mut self) {
        let mut busy = self.queue.busy.lock().unwrap_or_else(|e| e.into_inner());
        busy.remove(&self.key);
        self.queue.released.notify_all();
    }
}
