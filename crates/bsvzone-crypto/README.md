# bsvzone-crypto

Streaming SHA-256 and AES-256-GCM for BSV Zone, compiled to WebAssembly and
served from `apps/web/public/wasm/bsvzone-crypto.wasm`.

The browser hashes every upload (the listing's on-chain fingerprint) and
seals paid content before it is stored. In JavaScript that meant holding the
whole file as a plain number array and running pure-TypeScript AES, which is
slow and can't cope with large videos. This crate works a chunk at a time, so
memory stays flat and throughput is limited by the disk, not the cipher.

- **Format:** byte for byte what `SymmetricKey.encrypt` in `@bsv/sdk` writes:
  32-byte IV ‖ ciphertext ‖ 16-byte tag. Buyers' decryption is unchanged, and
  either side can be the Rust module or the SDK.
- **Interface:** plain `extern "C"` functions (`mx_*`), no generated glue. The
  TypeScript wrapper is `packages/shared/src/fastCrypto.ts`; the browser loader
  is `apps/web/lib/fast-crypto.ts`, which falls back to the SDK when
  WebAssembly can't load.
- **Tests:** `cargo test` checks against vectors from `@bsv/sdk`
  (`tests/vectors.json`) and against the `aes-gcm` crate, for any chunking.
  `node tests/run.mjs fast-crypto` checks the built `.wasm` against the SDK in
  both directions.

## Building

```sh
rustup toolchain install 1.97.0 --profile minimal --target wasm32-unknown-unknown
npm run build:wasm
```

CI rebuilds the module and fails if the committed `.wasm` differs from the
source, so commit the rebuilt file (or the `bsvzone-crypto-wasm` artifact from
the CI run) with any change to the crate.
