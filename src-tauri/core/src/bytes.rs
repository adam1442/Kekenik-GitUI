//! Lossless text for git output and paths that are not valid UTF-8.
//!
//! Each undecodable byte `b` becomes the character `U+10FF00 + b`, a private-use
//! code point. Real characters from that range are escaped byte by byte too, so
//! decoding and encoding round-trip exactly. `src/git/bytes.ts` mirrors this.

use std::ffi::{OsStr, OsString};

const BASE: u32 = 0x10_FF00;

fn is_reserved(c: char) -> bool {
    (c as u32) >= BASE + 0x80 && (c as u32) <= BASE + 0xFF
}

fn push_escaped(out: &mut String, bytes: &[u8]) {
    for &byte in bytes {
        out.push(char::from_u32(BASE + u32::from(byte)).expect("valid code point"));
    }
}

pub fn decode(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len());
    for chunk in bytes.utf8_chunks() {
        for c in chunk.valid().chars() {
            if is_reserved(c) {
                push_escaped(&mut out, c.encode_utf8(&mut [0; 4]).as_bytes());
            } else {
                out.push(c);
            }
        }
        push_escaped(&mut out, chunk.invalid());
    }
    out
}

pub fn encode(text: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(text.len());
    for c in text.chars() {
        if is_reserved(c) {
            out.push((c as u32 - BASE) as u8);
        } else {
            out.extend_from_slice(c.encode_utf8(&mut [0; 4]).as_bytes());
        }
    }
    out
}

/// An argument or path for the operating system.
pub fn to_os(text: &str) -> OsString {
    #[cfg(unix)]
    {
        use std::os::unix::ffi::OsStringExt;
        OsString::from_vec(encode(text))
    }
    #[cfg(not(unix))]
    {
        OsString::from(text)
    }
}

pub fn from_os(value: &OsStr) -> String {
    #[cfg(unix)]
    {
        use std::os::unix::ffi::OsStrExt;
        decode(value.as_bytes())
    }
    #[cfg(not(unix))]
    {
        value.to_string_lossy().into_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_any_bytes() {
        let reserved = "\u{10FF80}".as_bytes();
        for input in [
            b"plain" as &[u8],
            "سلام.txt".as_bytes(),
            b"latin1-\xe9\xff.txt",
            reserved,
            b"cut \xf4\x8f",
        ] {
            assert_eq!(encode(&decode(input)), input, "{input:?}");
        }
        assert_eq!(decode("é".as_bytes()), "é");
        assert_eq!(decode(b"\xe9"), "\u{10FFE9}");
    }
}
