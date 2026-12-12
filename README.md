# mxapp-runtimes

Real runtime-component manifests and packages for [MxApp](https://github.com/NocnyRest/MxApp) —
PHP, Apache, Node.js, MariaDB, and phpMyAdmin — served to MxApp's own
Runtime Manager per the hybrid delivery model described in MxApp's
`docs/LICENSING_AND_DISTRIBUTION.md` §7, and the hosting design in
`docs/superpowers/specs/2026-11-23-runtime-hosting-design.md`.

**This repository contains no MxApp application code.** It holds only:

- signed manifests (one JSON asset per component, on one GitHub Release
  per target platform — `manifests-stable-<os>-<arch>`), each describing
  whichever version of that component is currently the one to install;
- the actual runtime packages themselves, one GitHub Release per
  published `(component, version, os, arch, repack-revision)` combination,
  immutable once published;
- the CI workflow that builds, signs, and publishes new versions.

## Manifest feed

MxApp's own compiled-in default points at:

```
https://github.com/<owner>/mxapp-runtimes/releases/download/manifests-stable-<os>-<arch>/<component>.json
```

Each `.json` asset is a `SignedManifestEnvelope` — see MxApp's
`src-tauri/src/runtimes/manifest.rs` for the exact schema and Ed25519
verification this repository's CI must produce.

## License

This repository's own content (workflow scripts, documentation) is MIT —
see `LICENSE`. Each distributed runtime component carries its own
upstream license; see MxApp's `docs/LICENSING_AND_DISTRIBUTION.md` §5-6
for the accounting this repository's CI must keep per release.
