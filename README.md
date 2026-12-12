# mxapp-runtimes

Signed manifests and built packages for
[MxApp](https://github.com/NocnyRest/MxApp)'s Runtime Manager: PHP,
Apache, Node.js, MariaDB, and phpMyAdmin.

This repository holds no MxApp application code. It holds:

- signed manifests, one JSON file per component, uploaded to a GitHub
  Release per platform (`manifests-stable-<os>-<arch>`), each naming
  whichever version of that component is currently the one to install;
- the packages themselves, one GitHub Release per
  `(component, version, os, arch, repack-revision)` combination,
  immutable once published;
- the GitHub Actions workflow that builds, signs, and publishes both.

For why this repository exists and how it fits MxApp's own hybrid
delivery model, see MxApp's `docs/LICENSING_AND_DISTRIBUTION.md` §7 and
`docs/superpowers/specs/2026-11-23-runtime-hosting-design.md`.

## Manifest feed

MxApp's compiled-in default points here:

```
https://github.com/NocnyRest/mxapp-runtimes/releases/download/manifests-stable-<os>-<arch>/<component>.json
```

Each `.json` file is a `SignedManifestEnvelope`, Ed25519-signed. The
verification logic lives in MxApp's `src-tauri/src/runtimes/manifest.rs`.

## License

This repository's own content (the workflow, the scripts, this file) is
MIT; see `LICENSE`. Each distributed runtime component keeps its own
upstream license. MxApp's `docs/LICENSING_AND_DISTRIBUTION.md` §5-6
tracks that accounting per release.
