# mxapp-runtimes

Signed manifests and built packages for
[MxApp](https://github.com/NocnyRest/MxApp)'s Runtime Manager: PHP,
Apache, Node.js, MariaDB, and phpMyAdmin.

Nothing here is MxApp application code; the repo contains:

- signed manifests, one JSON file per component, uploaded to a GitHub
  Release per platform (`manifests-stable-<os>-<arch>`), each naming
  whichever version of that component is currently the one to install.
- the packages themselves, one GitHub Release per
  `(component, version, os, arch, repack-revision)` combination,
  immutable once published.
- the GitHub Actions workflow that builds, signs, and publishes both.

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
upstream license.
