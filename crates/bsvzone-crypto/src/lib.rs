//! Streaming SHA-256 and AES-256-GCM for BSV Zone.
//!
//! The browser publishes files by hashing the plaintext (the listing's
//! fingerprint) and, for paid content, sealing it with AES-256-GCM. Doing that
//! in JavaScript means holding the whole file in memory as a plain array, which
//! a multi-gigabyte video cannot survive. This crate does both a chunk at a
//! time, so memory stays flat whatever the file size.
//!
//! The sealed format is the one `SymmetricKey.encrypt` in `@bsv/sdk` produces,
//! byte for byte: a 32-byte random IV, the ciphertext, then a 16-byte tag. The
//! IV is not the usual 12 bytes, so the counter starts from GHASH(IV), as the
//! GCM spec (NIST SP 800-38D §7.1) defines for any other length. Buyers keep
//! decrypting with the SDK unchanged.
//!
//! [`abi`] exposes a plain C interface for WebAssembly: no generated glue, just
//! pointers into linear memory, wrapped by `apps/web/lib/fast-crypto.ts`.

use aes::cipher::{Array, BlockCipherEncrypt, KeyInit};
use aes::Aes256;
use ghash::universal_hash::UniversalHash;
use ghash::GHash;
use sha2::{Digest, Sha256};

/// Length of the IV that `@bsv/sdk`'s `SymmetricKey` puts in front of every ciphertext.
pub const IV_LEN: usize = 32;
/// Length of the GCM authentication tag at the end of a sealed message.
pub const TAG_LEN: usize = 16;

type Block = Array<u8, aes::cipher::consts::U16>;

/// Keystream blocks generated per batch; the software AES encrypts several blocks in parallel.
const BATCH: usize = 8;

/// Incremental SHA-256.
#[derive(Default, Clone)]
pub struct Sha256Stream(Sha256);

impl Sha256Stream {
    pub fn new() -> Self {
        Self(Sha256::new())
    }
    pub fn update(&mut self, data: &[u8]) {
        self.0.update(data);
    }
    pub fn finish(self) -> [u8; 32] {
        self.0.finalize().into()
    }
}

/// One-shot SHA-256.
pub fn sha256(data: &[u8]) -> [u8; 32] {
    Sha256::digest(data).into()
}

/// Which way a [`Gcm`] stream runs. GHASH always covers the ciphertext, so the
/// two directions differ only in whether it is the input or the output.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Direction {
    Encrypt,
    Decrypt,
}

/// AES-256-GCM over a stream, without associated data.
///
/// Feed any number of [`update`](Gcm::update) calls of any length, then
/// [`finish_encrypt`](Gcm::finish_encrypt) or [`finish_decrypt`](Gcm::finish_decrypt).
/// When decrypting, the plaintext handed back by `update` is not authenticated
/// until `finish_decrypt` returns `true`: do not use it before then.
pub struct Gcm {
    cipher: Aes256,
    ghash: GHash,
    direction: Direction,
    /// Pre-counter block J0; its low 32 bits are the counter the stream starts from.
    j0: [u8; 16],
    /// Counter for the next keystream block.
    counter: u32,
    /// Keystream block for the partial block in progress (valid while `len % 16 != 0`).
    ks: [u8; 16],
    /// Ciphertext bytes of the partial block in progress, waiting to enter GHASH.
    pending: [u8; 16],
    /// Bytes processed so far.
    len: u64,
}

impl Gcm {
    /// Starts a stream with a 32-byte key and an IV of any non-zero length.
    pub fn new(key: &[u8; 32], iv: &[u8], direction: Direction) -> Option<Self> {
        if iv.is_empty() {
            return None;
        }
        let cipher = Aes256::new(&Array::from(*key));
        let mut h = Block::default();
        cipher.encrypt_block(&mut h);
        let ghash = GHash::new(&h);

        let mut j0 = [0u8; 16];
        if iv.len() == 12 {
            j0[..12].copy_from_slice(iv);
            j0[15] = 1;
        } else {
            let mut g = GHash::new(&h);
            g.update_padded(iv);
            let mut lens = [0u8; 16];
            lens[8..].copy_from_slice(&((iv.len() as u64) * 8).to_be_bytes());
            g.update(&[Block::from(lens)]);
            j0 = g.finalize().into();
        }
        let counter = u32::from_be_bytes([j0[12], j0[13], j0[14], j0[15]]).wrapping_add(1);
        Some(Self { cipher, ghash, direction, j0, counter, ks: [0; 16], pending: [0; 16], len: 0 })
    }

    fn counter_block(&self, counter: u32) -> Block {
        let mut b = [0u8; 16];
        b[..12].copy_from_slice(&self.j0[..12]);
        b[12..].copy_from_slice(&counter.to_be_bytes());
        Block::from(b)
    }

    /// One byte of a partial block: XOR with the saved keystream, queue its ciphertext for GHASH.
    fn step_byte(&mut self, byte: &mut u8) {
        let pos = (self.len % 16) as usize;
        if pos == 0 {
            let mut ks = self.counter_block(self.counter);
            self.counter = self.counter.wrapping_add(1);
            self.cipher.encrypt_block(&mut ks);
            self.ks.copy_from_slice(&ks);
        }
        let input = *byte;
        *byte = input ^ self.ks[pos];
        self.pending[pos] = if self.direction == Direction::Encrypt { *byte } else { input };
        self.len += 1;
        if pos == 15 {
            self.ghash.update(&[Block::from(self.pending)]);
        }
    }

    /// Encrypts or decrypts `buf` in place.
    pub fn update(&mut self, buf: &mut [u8]) {
        let mut i = 0;
        // Finish a partial block left by the previous call.
        while i < buf.len() && self.len % 16 != 0 {
            self.step_byte(&mut buf[i]);
            i += 1;
        }
        // Whole blocks, in batches.
        while buf.len() - i >= 16 {
            let n = ((buf.len() - i) / 16).min(BATCH);
            let mut ks = [Block::default(); BATCH];
            for (k, slot) in ks.iter_mut().take(n).enumerate() {
                *slot = self.counter_block(self.counter.wrapping_add(k as u32));
            }
            self.counter = self.counter.wrapping_add(n as u32);
            self.cipher.encrypt_blocks(&mut ks[..n]);
            let mut ct = [Block::default(); BATCH];
            for k in 0..n {
                let chunk = &mut buf[i + k * 16..i + k * 16 + 16];
                if self.direction == Direction::Decrypt {
                    ct[k].copy_from_slice(chunk);
                }
                for (b, s) in chunk.iter_mut().zip(ks[k].iter()) {
                    *b ^= s;
                }
                if self.direction == Direction::Encrypt {
                    ct[k].copy_from_slice(chunk);
                }
            }
            self.ghash.update(&ct[..n]);
            self.len += (n * 16) as u64;
            i += n * 16;
        }
        // A tail shorter than a block.
        while i < buf.len() {
            self.step_byte(&mut buf[i]);
            i += 1;
        }
    }

    fn tag(mut self) -> [u8; 16] {
        let rem = (self.len % 16) as usize;
        if rem != 0 {
            self.ghash.update_padded(&self.pending[..rem]);
        }
        let mut lens = [0u8; 16];
        lens[8..].copy_from_slice(&(self.len * 8).to_be_bytes());
        self.ghash.update(&[Block::from(lens)]);
        let s: [u8; 16] = self.ghash.clone().finalize().into();
        let mut e = Block::from(self.j0);
        self.cipher.encrypt_block(&mut e);
        let mut tag = [0u8; 16];
        for k in 0..16 {
            tag[k] = s[k] ^ e[k];
        }
        tag
    }

    /// Ends an encryption stream and returns the tag to append.
    pub fn finish_encrypt(self) -> [u8; TAG_LEN] {
        debug_assert!(self.direction == Direction::Encrypt);
        self.tag()
    }

    /// Ends a decryption stream; `true` only if `expected` is the right tag.
    pub fn finish_decrypt(self, expected: &[u8; TAG_LEN]) -> bool {
        debug_assert!(self.direction == Direction::Decrypt);
        let tag = self.tag();
        // Constant time: no early exit on the first differing byte.
        tag.iter().zip(expected.iter()).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
    }

    /// Bytes processed so far.
    pub fn len(&self) -> u64 {
        self.len
    }

    pub fn is_empty(&self) -> bool {
        self.len == 0
    }
}

impl Drop for Gcm {
    fn drop(&mut self) {
        // The cipher and GHASH state hold key material too; these are the parts we own.
        self.ks = [0; 16];
        self.pending = [0; 16];
        self.j0 = [0; 16];
    }
}

/// `SymmetricKey.encrypt` in one call: `iv || ciphertext || tag`.
pub fn seal(key: &[u8; 32], iv: &[u8; IV_LEN], plaintext: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(IV_LEN + plaintext.len() + TAG_LEN);
    out.extend_from_slice(iv);
    out.extend_from_slice(plaintext);
    let mut gcm = Gcm::new(key, iv, Direction::Encrypt).expect("32-byte IV");
    gcm.update(&mut out[IV_LEN..]);
    let tag = gcm.finish_encrypt();
    out.extend_from_slice(&tag);
    out
}

/// `SymmetricKey.decrypt` in one call; `None` if the message is too short or was tampered with.
pub fn open(key: &[u8; 32], sealed: &[u8]) -> Option<Vec<u8>> {
    if sealed.len() < IV_LEN + TAG_LEN {
        return None;
    }
    let (iv, rest) = sealed.split_at(IV_LEN);
    let (ct, tag) = rest.split_at(rest.len() - TAG_LEN);
    let mut out = ct.to_vec();
    let mut gcm = Gcm::new(key, iv, Direction::Decrypt)?;
    gcm.update(&mut out);
    let tag: [u8; TAG_LEN] = tag.try_into().ok()?;
    gcm.finish_decrypt(&tag).then_some(out)
}

/// Plain C interface for WebAssembly. Every function takes pointers into the
/// module's linear memory; buffers come from [`abi::mx_alloc`]. Handles are
/// boxed streams: `*_finish` consumes one, `*_drop` discards an unfinished one.
#[allow(clippy::missing_safety_doc)]
pub mod abi {
    use super::*;
    use core::slice;

    /// Reserves `len` bytes the caller can write into; release with [`mx_free`].
    #[no_mangle]
    pub extern "C" fn mx_alloc(len: usize) -> *mut u8 {
        let mut v = Vec::<u8>::with_capacity(len.max(1));
        let p = v.as_mut_ptr();
        core::mem::forget(v);
        p
    }

    #[no_mangle]
    pub unsafe extern "C" fn mx_free(ptr: *mut u8, len: usize) {
        if !ptr.is_null() {
            drop(Vec::from_raw_parts(ptr, 0, len.max(1)));
        }
    }

    #[no_mangle]
    pub extern "C" fn mx_sha256_new() -> *mut Sha256Stream {
        Box::into_raw(Box::new(Sha256Stream::new()))
    }

    #[no_mangle]
    pub unsafe extern "C" fn mx_sha256_update(h: *mut Sha256Stream, ptr: *const u8, len: usize) {
        if let Some(h) = h.as_mut() {
            h.update(slice::from_raw_parts(ptr, len));
        }
    }

    /// Writes the 32-byte digest to `out` and frees the stream.
    #[no_mangle]
    pub unsafe extern "C" fn mx_sha256_finish(h: *mut Sha256Stream, out: *mut u8) {
        if h.is_null() {
            return;
        }
        let digest = Box::from_raw(h).finish();
        slice::from_raw_parts_mut(out, 32).copy_from_slice(&digest);
    }

    #[no_mangle]
    pub unsafe extern "C" fn mx_sha256_drop(h: *mut Sha256Stream) {
        if !h.is_null() {
            drop(Box::from_raw(h));
        }
    }

    /// Starts a GCM stream (`decrypt` = 0 to encrypt, 1 to decrypt). Null if the IV is empty.
    #[no_mangle]
    pub unsafe extern "C" fn mx_gcm_new(key: *const u8, iv: *const u8, iv_len: usize, decrypt: u32) -> *mut Gcm {
        let key: [u8; 32] = match slice::from_raw_parts(key, 32).try_into() {
            Ok(k) => k,
            Err(_) => return core::ptr::null_mut(),
        };
        let dir = if decrypt == 0 { Direction::Encrypt } else { Direction::Decrypt };
        match Gcm::new(&key, slice::from_raw_parts(iv, iv_len), dir) {
            Some(g) => Box::into_raw(Box::new(g)),
            None => core::ptr::null_mut(),
        }
    }

    /// Encrypts or decrypts `len` bytes at `ptr` in place.
    #[no_mangle]
    pub unsafe extern "C" fn mx_gcm_update(g: *mut Gcm, ptr: *mut u8, len: usize) {
        if let Some(g) = g.as_mut() {
            g.update(slice::from_raw_parts_mut(ptr, len));
        }
    }

    /// Ends the stream and frees it. Encrypting: writes the tag to `tag`, returns 1.
    /// Decrypting: checks the tag at `tag`, returns 1 if it matches, 0 if not.
    #[no_mangle]
    pub unsafe extern "C" fn mx_gcm_finish(g: *mut Gcm, tag: *mut u8) -> u32 {
        if g.is_null() {
            return 0;
        }
        let g = Box::from_raw(g);
        let t = slice::from_raw_parts_mut(tag, TAG_LEN);
        match g.direction {
            Direction::Encrypt => {
                t.copy_from_slice(&g.finish_encrypt());
                1
            }
            Direction::Decrypt => {
                let expected: [u8; TAG_LEN] = t.try_into().unwrap_or([0; TAG_LEN]);
                g.finish_decrypt(&expected) as u32
            }
        }
    }

    #[no_mangle]
    pub unsafe extern "C" fn mx_gcm_drop(g: *mut Gcm) {
        if !g.is_null() {
            drop(Box::from_raw(g));
        }
    }
}
