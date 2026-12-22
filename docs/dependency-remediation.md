# Dependency remediation

This file records the dependency-resolution policy for the AEGIS remediation branch.

## Patched transitive resolutions

The package manifest uses npm overrides to force patched compatible resolutions for:

| Package | Requested resolution |
|---|---:|
| `qs` | `6.16.3` |
| `ws` | `8.23.1` |
| `proxy-addr` | `2.0.8` |
| `engine.io` | `6.6.13` |
| `body-parser` | `1.20.6` |
| `protobufjs` | `7.6.5` |

These overrides must be validated against the regenerated lockfile and the complete test/build pipeline. They do not, by themselves, establish that every advisory is resolved.

## Explicitly unresolved

- `body-parser` 1.x has a separate high-severity advisory whose listed fix is in 2.x; the 1.20.6 override only addresses the compatible 1.x update. A migration to Express 5 / body-parser 2 requires a separate compatibility change and integration tests.
- `protobufjs` 7.6.5 addresses the 7.x DoS advisory but does not include all fixes listed for 8.8.0. The major upgrade requires compatibility review.
- `semver` 6.3.1 remains under investigation because the advisory's reported fixed-version metadata is inconsistent with the current dependency range. Do not blindly downgrade or force a major override.
- Snyk code-analysis checks have returned errors in the connected repository contexts; those are not treated as clean results.

## Lockfile policy

The lockfile must be generated from the checked-in manifest with lifecycle scripts disabled, reviewed, and committed. CI must use `npm ci` once the committed lockfile is synchronized.
