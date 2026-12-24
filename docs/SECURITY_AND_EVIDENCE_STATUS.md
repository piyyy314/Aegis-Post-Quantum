# AEGIS security and evidence status

## Safe defaults

- The HTTP server binds to `127.0.0.1` unless `AEGIS_BIND_HOST` is explicitly set.
- `/api` routes have a 120-request-per-minute per-process limit keyed by remote address, before JSON parsing. External deployments must additionally enforce distributed rate limits at the trusted gateway.
- Binding to a non-loopback interface requires `AEGIS_API_TOKEN` with at least 32 characters. The token is checked on every `/api` request using a constant-time comparison. If a reverse proxy, tunnel, or other process exposes the loopback service externally, set the token even though the app itself binds to loopback; the trusted gateway must inject it server-side. Never place it in browser code.
- Socket.IO origins are restricted by `AEGIS_ALLOWED_ORIGINS`. External deployments must configure the exact browser origins and have the gateway inject the server-side authorization header.
- SSH/Telnet honeypot listeners and web decoy routes are disabled by default. Listener exposure requires explicit environment configuration. External honeypot binding additionally requires `AEGIS_ALLOW_EXTERNAL_HONEYPOT=true`.
- Host firewall commands are disabled. Firewall records created by the application are explicitly marked `NOT_ENFORCED`; they are not host firewall rules.
- No synthetic blockchain blocks or synthetic threat events are emitted automatically. Explicit demo events carry `provenance: SIMULATION`.

## Current capability boundaries

- The quantum circuits in this repository execute using classical JavaScript statevector simulation. No quantum processor backend is connected.
- The key-generation panel is disabled because it previously generated placeholder strings rather than standards-compliant ML-KEM/ML-DSA/SLH-DSA keypairs.
- PQC benchmark figures are reference-only and unverified. The live benchmark control is disabled.
- QML benchmark tables do not claim measured accuracy, hardware speedup, or cryptanalysis efficacy. Classification scores derived from training data are labeled training resubstitution.
- Packet inspector data is synthetic fixture data. There is no raw network-interface capture provider connected; its simulated attack controls do not perform packet capture or firewall enforcement.
- Circuit exporters target Qiskit Aer and PennyLane `default.qubit` simulators. Exported scripts do not establish physical QPU execution.
- The VQE module solves a bounded binary non-zero subset objective in a classical statevector simulator. It is not a general integer-coefficient Shortest Vector Problem solver and does not establish a cryptanalytic attack.

## Dependency remediation

The package manifest pins patched resolutions for the advisories found in the 21 December 2026 dependency scan. The lockfile is regenerated in CI from `package.json`; the workflow then runs `npm ci`, regression tests, type-checking, and a production build. Do not mark dependency remediation complete until the regenerated lockfile is committed and the full workflow passes.

## Release gate

A release is blocked until all of the following are true:

1. The remediation workflow passes on the final PR head.
2. An independent dependency scan reports no unresolved critical/high findings, or each exception has a reviewed, documented reachability and mitigation analysis.
3. External API and Socket.IO deployments are verified behind the intended authenticated gateway.
4. Any future privileged firewall adapter is isolated, allowlisted, explicitly approved, and separately tested.
5. Cryptographic key generation uses a real standards-conformant implementation with known-answer tests and cross-implementation interoperability tests.
6. Benchmark values are produced by reproducible operations and report platform, provider, version, trial distribution, and raw evidence.
7. QPU, production capture, and threat-detection claims are made only after their corresponding backends and validation evidence exist.


## Operational security boundaries (2026-12-24)

- **Host firewall rules:** the application's clear-all operation clears only the in-memory application block ledger. It does not inspect, remove, or verify operating-system firewall rules. During upgrades from older releases, separately review existing host rules with the platform's native firewall tooling; do not infer that they were removed by the dashboard.
- **Rate limiting behind gateways:** the current API limiter is keyed to the observed client address and is a global service backstop, not a per-user quota. Clients behind a shared reverse proxy may share one address and therefore share the limit. Do not trust arbitrary client-supplied forwarding headers; configure a trusted proxy identity chain before relying on per-client attribution.
- **Audit provenance:** AI-generated and offline heuristic audit results are marked UNVERIFIED. An empty finding list is not a clean bill of health or a FIPS compliance determination. PDF exports preserve that status.
- **Remediation:** automatic source edits are disabled. No finding is marked remediated solely because an AI/heuristic recommendation was returned or inserted into the editor; a fresh independent audit is required.
- **Honeypot telemetry:** request authentication, cookie, and API-key headers are redacted before persistence and Socket.IO broadcast.
