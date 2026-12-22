# Simulator, Model, and Honeypot Safety Boundaries

## Execution boundary

The AEGIS quantum-model package currently executes on a classical statevector simulator. The Qiskit export targets Aer and the PennyLane export targets `default.qubit`. Neither exporter submits a quantum-hardware job. Hardware use requires a separately configured provider, credentials, transpilation, and job submission.

The cybersecurity dataset bundled with the model lab is hand-authored synthetic demo data. It is not live SOC telemetry, a validated benchmark corpus, or independently labeled field data.

## Model scope and metric semantics

- **AegisVQC:** parameterized statevector classifier. Accuracy is measured on the training samples (resubstitution), not a held-out set. Confidence is neutral until calibration is performed.
- **AegisQSVM:** fidelity-kernel SVM using projected gradient steps constrained to both (0 \leq \alpha_i \leq C) and (sum_i \alpha_i y_i = 0). Reported accuracy is training-set resubstitution. Kernel rank is numerical rank. Confidence is not calibrated.
- **AegisQRC:** deterministic simulator reservoir features with a closed-form ridge-regression readout. Accuracy is training-set resubstitution; loss is ridge MSE; a gradient norm is not applicable.
- **AegisQGAN:** synthetic generator and classical discriminator. The reported accuracy is paired real/reference-versus-generated discriminator accuracy, not threat-detection accuracy. Reference-vector provenance is external and must be recorded by the caller.
- **AegisVQE:** restricted binary subset-lattice objective with coefficients in ({0,1}). It is not a general shortest-vector solver, not a Kyber/ML-KEM attack, and not a cryptographic security evaluation. It does not have a classification accuracy metric.

No empirical quantum advantage, hardware execution, PQC cryptanalysis success, or operational threat-detection efficacy is claimed. Benchmark table values remain explicitly unmeasured until an instrumented, held-out evaluation is implemented.

## Circuit export contract

Both exporters validate target/control indices, parameter values, and Python identifiers. Gate mappings include Phase, S, T, controlled-Ry, and SWAP. Unknown gates fail closed instead of being silently omitted. Exported source labels the simulator backend.

## Honeypot and firewall safety

- Host firewall execution is disabled unless `AEGIS_ENABLE_HOST_FIREWALL=true` is explicitly set.
- Automatic blocking defaults off. SSH/Telnet honeypot listeners default off and bind to loopback when explicitly enabled.
- Simulated attack requests create simulation-only log entries; they never call host firewall commands.
- A rule is marked blocked only after successful enforcement. Recorded-but-unenforced rules are inactive and do not count as banned IPs.
- Clearing rules attempts to remove enforced host rules and returns separate cleared/failed counts.
- IPv6 rules use `ip6tables` when the iptables path is selected.
- Honeypot logs and firewall controls require the operator bearer token. Captured passwords are redacted in persisted/in-memory log records and are not printed to application logs.
- The web honeypot does not trust client-supplied `X-Forwarded-For` for blocking decisions. Sensitive request headers are redacted before logging.
- AI-backed report/explanation endpoints are rate-limited to 10 requests per minute per socket source address and bound user-supplied text lengths.

## Validation status

Regression tests have been added for quantum-state normalization, Bloch Y orientation, SWAP, noise handling, VQE mapping and bit ordering, QSVM dual constraints, VQC/QRC/QGAN validation, circuit export completeness, firewall enforcement status, IPv6 tool selection, and simulation-side-effect isolation.

The earlier successful CI run predates the latest model, exporter, dashboard, and honeypot changes. The current branch head has not yet received a fresh CI run. Do not merge until `npm ci`, tests, TypeScript validation, and the production build pass on the current head, followed by a current dependency/Snyk review.
