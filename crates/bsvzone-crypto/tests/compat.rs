//! The sealed format must match `@bsv/sdk`'s `SymmetricKey` byte for byte, or
//! buyers could not decrypt what creators publish. `vectors.json` was produced
//! by the SDK (native and pure-TS paths, which agreed); `aes-gcm` is an
//! independent implementation used as a second oracle for longer inputs.

use aes_gcm::aead::consts::U32;
use aes_gcm::aead::{AeadInOut, KeyInit};
use aes_gcm::aes::Aes256;
use aes_gcm::{AesGcm, Nonce};
use bsvzone_crypto::{abi, open, seal, sha256, Direction, Gcm, Sha256Stream, IV_LEN, TAG_LEN};
use serde::Deserialize;

#[derive(Deserialize)]
struct GcmVector { key: String, plaintext: String, sealed: String }
#[derive(Deserialize)]
struct ShaVector { data: String, digest: String }
#[derive(Deserialize)]
struct Vectors { gcm: Vec<GcmVector>, sha256: Vec<ShaVector> }

fn vectors() -> Vectors {
    serde_json::from_str(include_str!("vectors.json")).unwrap()
}

fn key32(h: &str) -> [u8; 32] {
    hex::decode(h).unwrap().try_into().unwrap()
}

/// Small deterministic PRNG so the tests need no extra crates.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }
    fn bytes(&mut self, n: usize) -> Vec<u8> {
        (0..n).map(|_| self.next() as u8).collect()
    }
}

/// Encrypts in random-sized pieces, the way a browser stream delivers a file.
fn seal_streaming(key: &[u8; 32], iv: &[u8], pt: &[u8], rng: &mut Rng) -> Vec<u8> {
    let mut gcm = Gcm::new(key, iv, Direction::Encrypt).unwrap();
    let mut out = iv.to_vec();
    let mut buf = pt.to_vec();
    let mut i = 0;
    while i < buf.len() {
        let n = ((rng.next() % 97) as usize + 1).min(buf.len() - i);
        gcm.update(&mut buf[i..i + n]);
        i += n;
    }
    out.extend_from_slice(&buf);
    out.extend_from_slice(&gcm.finish_encrypt());
    out
}

#[test]
fn seal_matches_bsv_sdk() {
    for v in vectors().gcm {
        let sealed = hex::decode(&v.sealed).unwrap();
        let iv: [u8; IV_LEN] = sealed[..IV_LEN].try_into().unwrap();
        let pt = hex::decode(&v.plaintext).unwrap();
        assert_eq!(hex::encode(seal(&key32(&v.key), &iv, &pt)), v.sealed, "len {}", pt.len());
    }
}

#[test]
fn streaming_matches_bsv_sdk_for_any_chunking() {
    let mut rng = Rng(0x9E37_79B9_7F4A_7C15);
    for v in vectors().gcm {
        let sealed = hex::decode(&v.sealed).unwrap();
        let pt = hex::decode(&v.plaintext).unwrap();
        for _ in 0..5 {
            assert_eq!(seal_streaming(&key32(&v.key), &sealed[..IV_LEN], &pt, &mut rng), sealed);
        }
    }
}

#[test]
fn opens_what_bsv_sdk_sealed() {
    for v in vectors().gcm {
        let got = open(&key32(&v.key), &hex::decode(&v.sealed).unwrap()).expect("authentic");
        assert_eq!(hex::encode(got), v.plaintext);
    }
}

#[test]
fn matches_independent_aes_gcm_on_long_inputs() {
    let mut rng = Rng(42);
    for &n in &[0usize, 5, 16, 127, 128, 129, 1023, 65_536 + 7, 1_000_003] {
        let key: [u8; 32] = rng.bytes(32).try_into().unwrap();
        let iv: [u8; IV_LEN] = rng.bytes(IV_LEN).try_into().unwrap();
        let pt = rng.bytes(n);
        let oracle = AesGcm::<Aes256, U32>::new(&key.into());
        let mut ct = pt.clone();
        let nonce = Nonce::<U32>::try_from(&iv[..]).unwrap();
        let tag = oracle.encrypt_inout_detached(&nonce, b"", ct.as_mut_slice().into()).unwrap();
        let mut expected = iv.to_vec();
        expected.extend_from_slice(&ct);
        expected.extend_from_slice(&tag);
        assert_eq!(seal(&key, &iv, &pt), expected, "len {n}");
        assert_eq!(seal_streaming(&key, &iv, &pt, &mut rng), expected, "streamed len {n}");
    }
}

#[test]
fn rejects_tampering_and_wrong_keys() {
    let mut rng = Rng(7);
    let key: [u8; 32] = rng.bytes(32).try_into().unwrap();
    let iv: [u8; IV_LEN] = rng.bytes(IV_LEN).try_into().unwrap();
    let sealed = seal(&key, &iv, b"a licence to read chapter one");
    for i in [0, IV_LEN, sealed.len() - 1] {
        let mut bad = sealed.clone();
        bad[i] ^= 1;
        assert!(open(&key, &bad).is_none(), "flip at {i}");
    }
    let mut other = key;
    other[0] ^= 1;
    assert!(open(&other, &sealed).is_none());
    assert!(open(&key, &sealed[..IV_LEN + TAG_LEN - 1]).is_none());
}

#[test]
fn sha256_matches_bsv_sdk_streaming_or_not() {
    let mut rng = Rng(3);
    for v in vectors().sha256 {
        let data = hex::decode(&v.data).unwrap();
        assert_eq!(hex::encode(sha256(&data)), v.digest);
        let mut s = Sha256Stream::new();
        let mut i = 0;
        while i < data.len() {
            let n = ((rng.next() % 61) as usize + 1).min(data.len() - i);
            s.update(&data[i..i + n]);
            i += n;
        }
        assert_eq!(hex::encode(s.finish()), v.digest);
    }
}

#[test]
fn abi_round_trip() {
    let v = &vectors().gcm[9];
    let sealed = hex::decode(&v.sealed).unwrap();
    let pt = hex::decode(&v.plaintext).unwrap();
    let key = key32(&v.key);
    unsafe {
        // Encrypt through the C interface in two pieces.
        let g = abi::mx_gcm_new(key.as_ptr(), sealed.as_ptr(), IV_LEN, 0);
        assert!(!g.is_null());
        let mut buf = pt.clone();
        let (a, b) = buf.split_at_mut(pt.len() / 3);
        abi::mx_gcm_update(g, a.as_mut_ptr(), a.len());
        abi::mx_gcm_update(g, b.as_mut_ptr(), b.len());
        let mut tag = [0u8; TAG_LEN];
        assert_eq!(abi::mx_gcm_finish(g, tag.as_mut_ptr()), 1);
        assert_eq!(&buf[..], &sealed[IV_LEN..sealed.len() - TAG_LEN]);
        assert_eq!(&tag[..], &sealed[sealed.len() - TAG_LEN..]);

        // Decrypt, then check the tag is enforced.
        let g = abi::mx_gcm_new(key.as_ptr(), sealed.as_ptr(), IV_LEN, 1);
        abi::mx_gcm_update(g, buf.as_mut_ptr(), buf.len());
        assert_eq!(abi::mx_gcm_finish(g, tag.as_mut_ptr()), 1);
        assert_eq!(buf, pt);
        let g = abi::mx_gcm_new(key.as_ptr(), sealed.as_ptr(), IV_LEN, 1);
        tag[0] ^= 1;
        assert_eq!(abi::mx_gcm_finish(g, tag.as_mut_ptr()), 0);

        // Empty IV is refused; abandoned streams can be dropped.
        assert!(abi::mx_gcm_new(key.as_ptr(), sealed.as_ptr(), 0, 0).is_null());
        abi::mx_gcm_drop(abi::mx_gcm_new(key.as_ptr(), sealed.as_ptr(), IV_LEN, 0));

        // SHA-256 and the allocator.
        let p = abi::mx_alloc(pt.len());
        core::ptr::copy_nonoverlapping(pt.as_ptr(), p, pt.len());
        let h = abi::mx_sha256_new();
        abi::mx_sha256_update(h, p, pt.len());
        let mut d = [0u8; 32];
        abi::mx_sha256_finish(h, d.as_mut_ptr());
        assert_eq!(d, sha256(&pt));
        abi::mx_free(p, pt.len());
        abi::mx_sha256_drop(abi::mx_sha256_new());
    }
}
