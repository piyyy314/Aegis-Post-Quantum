# Dependency remediation

The remediation branch now has a regenerated npm lockfile synchronized with `package.json`. The root package identity and all declared dependencies are present in the lockfile. The lockfile is generated with lifecycle scripts disabled and the CI workflow uses `npm ci`.

## Pinned transitive resolutions

The `overrides` in `package.json` and the regenerated `package-lock.json` currently resolve:

| Package | Locked version |
|---|---:|
| `qs` | `6.16.3` |
| `ws` | `8.23.1` |
| `proxy-addr` | `2.0.8` |
| `engine.io` | `6.6.13` |
| `body-parser` | `2.4.0` |
| `browserslist` | `4.28.7` |
| `nanoid` | `3.3.18` |
| `postcss` | `8.5.23` |
| `socket.io-parser` | `4.2.7` |
| `source-map-js` | `1.2.2` |
| `baseline-browser-mapping` | `2.11.0` |
| `protobufjs` | `8.8.0` |
| `semver` | `6.3.2` |

These are dependency resolutions, not proof of complete security. The major overrides for `body-parser` and `protobufjs` require the full application checks and runtime compatibility review.

## Audit caveat

A subsequent NPMScan repository audit returned the same old resolved versions that were present before the lockfile update, despite the current branch lockfile showing the versions above. Treat that audit result as stale/inconsistent until a fresh lockfile-aware scan confirms the graph. Do not describe the dependency tree as vulnerability-free based on this document.

## Remaining verification

- Confirm the `npm ci`, test, TypeScript, and production-build workflow passes against the synchronized lockfile.
- Reconcile Snyk's code-analysis errors and security-check results.
- Review the two lifecycle-script signals from the partial 100-package detail scan.
- Run an up-to-date dependency audit against the exact lockfile commit.
