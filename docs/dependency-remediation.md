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


## Quantum model corrections in the same remediation branch

- The VQE model now explicitly solves only a restricted binary subset-lattice objective. It must not be described as a general shortest-vector solver or as a Kyber attack.
- Its Gram matrix is computed from row basis vectors, and the Ising diagonal identity contribution is included. Candidate extraction excludes the all-zero vector and returns NOT_RUN until a nonzero state is observed.
- VQE gradients are computed from one immutable parameter snapshot before the optimizer update. Its metric no longer fabricates classification accuracy.
- The QSVM optimizer projects each gradient step onto both the box constraints and the equality constraint sum(alpha_i*y_i)=0. Bias estimation uses free support vectors only.
- QSVM input dimensions and labels are validated. Confidence is neutral until calibrated, and quantum advantage is marked unmeasured.
- QSVM training accuracy remains resubstitution accuracy, not held-out generalization performance; its reported kernel rank is numerical rank.

These corrections are covered by added regression tests. They remain subject to the branch CI result and independent mathematical review.


## Lifecycle-script review: @google/genai 2.9.0

The NPMScan install-script flag was traced to the published package's `prepare` script. The matching `googleapis/js-genai` source tag `v2.9.0` shows that `prepare` conditionally creates a CitC `dist` symlink if a helper file exists, then runs the package's own `npm run build` locally or `npm run build-prod` in CI. The script does not interpolate user-controlled input into its shell command. This is a build-at-install side effect, not evidence of malware.

The helper file is conditional and was not present at the inspected repository path. NPM provenance attestation was not present for this exact published version. The repository CI uses `npm ci --ignore-scripts`, so this lifecycle hook is not executed in CI. Keep that control unless the build-at-install behavior is explicitly needed and reviewed.
