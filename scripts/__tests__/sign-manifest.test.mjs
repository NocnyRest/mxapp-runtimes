import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import {
  signManifest,
  privateKeyFromSeedHex,
  publicKeyFromHex,
} from "../sign-manifest.mjs";

const SAMPLE_FIELDS = {
  component: "php",
  version: "8.3.14",
  os: "linux",
  arch: "x64",
  upstream_source: "https://www.php.net/distributions/php-8.3.14.tar.gz",
  upstream_release_id: "php-8.3.14",
  filename: "php-8.3.14-linux-x64.zip",
  sha256: "abc123",
  license_spdx: "PHP-3.01",
  source_url: "https://www.php.net/",
  support_status: "supported",
  manifest_published_at: "2026-11-30T00:00:00Z",
  download_url: "https://example.com/php-8.3.14.zip",
};

/** Mirrors gen-testkey.mjs's own DER-stripping, for a self-contained test keypair. */
function freshTestSeedAndPublicKeyHex() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const seedHex = privateKey.export({ format: "der", type: "pkcs8" }).subarray(16).toString("hex");
  const publicKeyHex = publicKey.export({ format: "der", type: "spki" }).subarray(12).toString("hex");
  return { seedHex, publicKeyHex };
}

test("signManifest produces a manifest_json that parses back to the exact input fields", () => {
  const { seedHex } = freshTestSeedAndPublicKeyHex();
  const envelope = signManifest(SAMPLE_FIELDS, seedHex);
  const parsed = JSON.parse(envelope.manifest_json);
  for (const [key, value] of Object.entries(SAMPLE_FIELDS)) {
    assert.equal(parsed[key], value, `field ${key} must round-trip unchanged`);
  }
  assert.equal(parsed.upstream_signature, null, "omitted upstream_signature defaults to null");
});

test("signManifest's signature_hex is 128 hex characters (a real 64-byte Ed25519 signature)", () => {
  const { seedHex } = freshTestSeedAndPublicKeyHex();
  const envelope = signManifest(SAMPLE_FIELDS, seedHex);
  assert.match(envelope.signature_hex, /^[0-9a-f]{128}$/);
});

test("signManifest's signature genuinely verifies against the matching public key (Node's own crypto.verify)", () => {
  const { seedHex, publicKeyHex } = freshTestSeedAndPublicKeyHex();
  const envelope = signManifest(SAMPLE_FIELDS, seedHex);
  const publicKey = publicKeyFromHex(publicKeyHex);
  const signature = Buffer.from(envelope.signature_hex, "hex");
  const isValid = verify(null, Buffer.from(envelope.manifest_json, "utf8"), publicKey, signature);
  assert.equal(isValid, true);
});

test("signManifest's signature fails to verify against a different public key", () => {
  const { seedHex } = freshTestSeedAndPublicKeyHex();
  const { publicKeyHex: wrongPublicKeyHex } = freshTestSeedAndPublicKeyHex();
  const envelope = signManifest(SAMPLE_FIELDS, seedHex);
  const wrongPublicKey = publicKeyFromHex(wrongPublicKeyHex);
  const signature = Buffer.from(envelope.signature_hex, "hex");
  const isValid = verify(null, Buffer.from(envelope.manifest_json, "utf8"), wrongPublicKey, signature);
  assert.equal(isValid, false);
});

test("signManifest's signature fails to verify once the signed text is tampered with", () => {
  const { seedHex, publicKeyHex } = freshTestSeedAndPublicKeyHex();
  const envelope = signManifest(SAMPLE_FIELDS, seedHex);
  const publicKey = publicKeyFromHex(publicKeyHex);
  const signature = Buffer.from(envelope.signature_hex, "hex");
  const tampered = envelope.manifest_json.replace("php-3.01".toUpperCase(), "GPL-2.0");
  const isValid = verify(null, Buffer.from(tampered, "utf8"), publicKey, signature);
  assert.equal(isValid, false);
});

test("signManifest rejects a fields object missing a required field", () => {
  const { seedHex } = freshTestSeedAndPublicKeyHex();
  const incomplete = { ...SAMPLE_FIELDS };
  delete incomplete.sha256;
  assert.throws(() => signManifest(incomplete, seedHex), /sha256/);
});

test("privateKeyFromSeedHex rejects a seed that isn't exactly 32 bytes", () => {
  assert.throws(() => privateKeyFromSeedHex("abcd"), /32 bytes/);
});

test("publicKeyFromHex rejects a key that isn't exactly 32 bytes", () => {
  assert.throws(() => publicKeyFromHex("abcd"), /32 bytes/);
});

test("upstream_signature is carried through verbatim when provided", () => {
  const { seedHex } = freshTestSeedAndPublicKeyHex();
  const fieldsWithUpstreamSignature = {
    ...SAMPLE_FIELDS,
    upstream_signature: "SHA-256 verified against windows.php.net published hash",
  };
  const envelope = signManifest(fieldsWithUpstreamSignature, seedHex);
  const parsed = JSON.parse(envelope.manifest_json);
  assert.equal(
    parsed.upstream_signature,
    "SHA-256 verified against windows.php.net published hash",
  );
});
