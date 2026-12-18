//! Rough throughput: `cargo run --release --example bench`.
use bsvzone_crypto::{Direction, Gcm, Sha256Stream};
use std::time::Instant;

fn main() {
    let mb = 64;
    let mut buf = vec![7u8; 1 << 20];
    let t = Instant::now();
    let mut g = Gcm::new(&[1; 32], &[2; 32], Direction::Encrypt).unwrap();
    for _ in 0..mb { g.update(&mut buf); }
    let _ = g.finish_encrypt();
    let enc = mb as f64 / t.elapsed().as_secs_f64();
    let t = Instant::now();
    let mut s = Sha256Stream::new();
    for _ in 0..mb { s.update(&buf); }
    let _ = s.finish();
    let sha = mb as f64 / t.elapsed().as_secs_f64();
    println!("AES-256-GCM {enc:.0} MB/s, SHA-256 {sha:.0} MB/s");
}
