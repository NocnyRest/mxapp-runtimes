#!/usr/bin/env node
// Builds a RuntimeManifest JSON (matching MxApp's own
// src-tauri/src/runtimes/manifest.rs schema exactly) from the fields given
// on stdin, signs its exact UTF-8 bytes with Ed25519, and prints the
// resulting SignedManifestEnvelope ({ manifest_json, signature_hex }) to
// stdout as JSON.
//
// Deliberately zero npm dependencies: this script is meant to run in this
// repo's own CI (a fresh checkout, no package.json, no npm install step)
// via plain `node sign-manifest.mjs < manifest-fields.json`. Node's
// built-in `crypto` module already supports Ed25519 (since Node 12), but
// only via PKCS8/SPKI-wrapped keys, not the raw 32-byte seed/public-key
// bytes `ed25519-dalek` (the Rust verifier, in MxApp's own
// `manifest.rs::verify_manifest_signature`) uses. The two short, fixed DER
// prefixes below (`ED25519_PKCS8_PREFIX`/`ED25519_SPKI_PREFIX`) are RFC
// 8410's own standard encoding for a bare Ed25519 key with no parameters —
// not something specific to this script — so wrapping/unwrapping them is a
// pure, lossless format conversion, not a cryptographic operation of its
// own.
//
// Input (stdin), one JSON object with exactly these fields — see
// `RuntimeManifest`'s own field list and doc comments in manifest.rs for
// what each one means:
//   component, version, os, arch, upstream_source, upstream_release_id,
//   filename, sha256, upstream_signature (string or null), license_spdx,
//   source_url, support_status, manifest_published_at, download_url
//
// The private signing key is read from the MXAPP_RUNTIME_SIGNING_KEY
// environment variable — the same GitHub Actions secret name the staged
// publish-runtime.yml workflow already checks for the presence of — as a
// 64-character hex string (the raw 32-byte Ed25519 seed, exactly what
// `ed25519_dalek::SigningKey::from_bytes` expects on the Rust side, and
// exactly what the keygen script in
// docs/superpowers/specs/2026-11-23-runtime-hosting-design.md produces).
// Never logged, never written to a file by this script.

import { createPrivateKey, createPublicKey, sign } from "node:crypto";

const REQUIRED_FIELDS = [
  "component",
  "version",
  "os",
  "arch",
  "upstream_source",
  "upstream_release_id",
  "filename",
  "sha256",
  "license_spdx",
  "source_url",
  "support_status",
  "manifest_published_at",
  "download_url",
];

// RFC 8410 §7: a PKCS8 PrivateKeyInfo wrapping a bare 32-byte Ed25519 seed,
// with no attributes. Fixed, standard, identical for every Ed25519 key —
// only the 32 seed bytes appended after it ever vary.
const ED25519_PKCS8_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

// RFC 8410 §4: a SubjectPublicKeyInfo wrapping a bare 32-byte Ed25519
// public key, with no parameters. Same fixed-prefix convention as above.
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

/** Converts a raw 32-byte Ed25519 private key seed (hex) into a Node KeyObject. */
export function privateKeyFromSeedHex(seedHex) {
  const seed = Buffer.from(seedHex, "hex");
  if (seed.length !== 32) {
    throw new Error(
      `Ed25519 private key seed must be exactly 32 bytes (64 hex characters), got ${seed.length} bytes.`,
    );
  }
  const der = Buffer.concat([ED25519_PKCS8_PREFIX, seed]);
  return createPrivateKey({ key: der, format: "der", type: "pkcs8" });
}

/** Converts a raw 32-byte Ed25519 public key (hex) into a Node KeyObject. */
export function publicKeyFromHex(publicKeyHex) {
  const key = Buffer.from(publicKeyHex, "hex");
  if (key.length !== 32) {
    throw new Error(
      `Ed25519 public key must be exactly 32 bytes (64 hex characters), got ${key.length} bytes.`,
    );
  }
  const der = Buffer.concat([ED25519_SPKI_PREFIX, key]);
  return createPublicKey({ key: der, format: "der", type: "spki" });
}

/**
 * Builds the manifest JSON text and signs it. Returns the
 * SignedManifestEnvelope shape MxApp's own `manifest.rs` expects:
 * `{ manifest_json, signature_hex }`. `manifest_json` is whatever exact
 * UTF-8 text `JSON.stringify` produces here — the Rust side never
 * re-serializes or canonicalizes it, it only verifies the signature over
 * these exact bytes and then parses them separately, so this script's own
 * key order/formatting choice is not load-bearing for compatibility.
 */
export function signManifest(fields, privateKeySeedHex) {
  const missing = REQUIRED_FIELDS.filter((name) => !(name in fields));
  if (missing.length > 0) {
    throw new Error(`Missing required manifest field(s): ${missing.join(", ")}`);
  }
  const manifest = {
    component: fields.component,
    version: fields.version,
    os: fields.os,
    arch: fields.arch,
    upstream_source: fields.upstream_source,
    upstream_release_id: fields.upstream_release_id,
    filename: fields.filename,
    sha256: fields.sha256,
    upstream_signature: fields.upstream_signature ?? null,
    license_spdx: fields.license_spdx,
    source_url: fields.source_url,
    support_status: fields.support_status,
    manifest_published_at: fields.manifest_published_at,
    download_url: fields.download_url,
  };
  const manifestJson = JSON.stringify(manifest);
  const privateKey = privateKeyFromSeedHex(privateKeySeedHex);
  // Ed25519 signs the message directly (no separate digest algorithm) —
  // Node's API spells this as passing `null` for the digest.
  const signature = sign(null, Buffer.from(manifestJson, "utf8"), privateKey);
  return { manifest_json: manifestJson, signature_hex: signature.toString("hex") };
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  const privateKeySeedHex = process.env.MXAPP_RUNTIME_SIGNING_KEY;
  if (!privateKeySeedHex) {
    console.error("MXAPP_RUNTIME_SIGNING_KEY is not set.");
    process.exitCode = 1;
    return;
  }
  const inputText = await readStdin();
  let fields;
  try {
    fields = JSON.parse(inputText);
  } catch (e) {
    console.error(`stdin was not valid JSON: ${e.message}`);
    process.exitCode = 1;
    return;
  }
  let envelope;
  try {
    envelope = signManifest(fields, privateKeySeedHex);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(JSON.stringify(envelope));
}

// Only run `main` when this file is executed directly (`node sign-manifest.mjs`),
// not when imported for its exported functions (e.g. by a test script).
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
