#!/usr/bin/env bash
# Builds crates/bsvzone-crypto to WebAssembly and copies it to where the web app
# serves it. Needs Rust 1.97.0 with the wasm32-unknown-unknown target:
#   rustup toolchain install 1.97.0 --profile minimal --target wasm32-unknown-unknown
# CI builds it too and fails if the committed file differs, so the .wasm in the
# repo always matches the Rust source.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
crate="$root/crates/bsvzone-crypto"
out="$root/apps/web/public/wasm/bsvzone-crypto.wasm"
toolchain="${BSVZONE_RUST_TOOLCHAIN:-1.97.0}"

# Strip machine-specific paths so the same source gives the same bytes anywhere.
export RUSTFLAGS="--remap-path-prefix=$HOME=~ --remap-path-prefix=$root=."
export CARGO_INCREMENTAL=0
cargo "+$toolchain" build --manifest-path "$crate/Cargo.toml" --release --locked --target wasm32-unknown-unknown
mkdir -p "$(dirname "$out")"
cp "$crate/target/wasm32-unknown-unknown/release/bsvzone_crypto.wasm" "$out"
echo "Built $out ($(wc -c < "$out") bytes, sha256 $(sha256sum "$out" | cut -c1-16)…)"
