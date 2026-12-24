# AEGIS Post-Quantum Security Lab

AEGIS is an experimental cybersecurity research dashboard with classical quantum-statevector simulations, PQC reference material, synthetic packet fixtures, and a heuristic AI-assisted code-review interface.

**Capability boundary:** this repository is not a production IPS, a validated cryptographic product, a quantum-computing platform, or a live packet-capture system. The current implementation is an educational and engineering prototype. Do not use its simulated outputs as security evidence or operational verdicts.

## Current capabilities

### Classical quantum-circuit simulator
- TypeScript statevector execution and circuit visualizations.
- VQC, QSVM, QRC, QGAN, and bounded binary-subset VQE research prototypes.
- Simulator outputs are labeled as simulations. No QPU or quantum hardware provider is connected.
- The VQE prototype searches a bounded binary subset objective; it is not a general integer-coefficient shortest-vector solver and does not demonstrate lattice cryptanalysis.

### Post-quantum cryptography research UI
- Reference information for ML-KEM, ML-DSA, SLH-DSA, and classical baselines.
- PQC key generation is disabled: the former interface emitted placeholder strings, not standards-compliant keypairs.
- Benchmark figures are reference-only and are not measurements from this application.
- No FIPS validation, cryptographic module certification, or cross-implementation interoperability is claimed.

### Honeypot and packet-inspection prototypes
- SSH/Telnet listeners and web decoys are disabled by default and require explicit opt-in.
- Packet-inspector records are synthetic fixtures; no raw network-interface capture provider is connected.
- The firewall view is an application-level block ledger only. It does not modify `iptables`, `ufw`, routing tables, or host firewall state.
- Demo attack events are simulations and must not be interpreted as observed intrusions.

### AI-assisted code review
- Gemini-backed explanations are advisory and must be independently verified.
- Static heuristics and model output are not a substitute for SAST, DAST, cryptographic review, or a reproducible test.
- A reported issue should include exact source evidence; model-generated remediation is not automatically safe to apply.

## Security defaults

- The server binds to `127.0.0.1` by default.
- Non-loopback binding requires `AEGIS_API_TOKEN` with at least 32 characters. Send it as a server-side bearer token; never expose it in browser code.
- Socket.IO origins are restricted by `AEGIS_ALLOWED_ORIGINS`.
- Honeypot listeners and web decoys are off unless explicitly enabled.
- Host firewall enforcement is disabled. API responses and UI labels identify ledger-only actions.
- JSON request bodies are size-limited.

See [Security and Evidence Status](docs/SECURITY_AND_EVIDENCE_STATUS.md) for the detailed capability register and limitations.

## Requirements

- Node.js 22 (CI target)
- npm

## Local setup

```bash
git clone https://github.com/piyyy314/Aegis-Post-Quantum.git
cd Aegis-Post-Quantum
npm ci
cp .env.example .env
# Set GEMINI_API_KEY only if you want to use the advisory Gemini integration.
npm run dev
```

The default bind is loopback. To expose the API outside the local machine, configure a trusted reverse proxy, a high-entropy `AEGIS_API_TOKEN` of at least 32 characters, and exact allowed browser origins. Do not put the token in a frontend environment variable or client bundle.

## Available commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the local Express/Vite development server |
| `npm test` | Run the security and mathematical regression tests |
| `npm run lint` | Run the TypeScript type-check |
| `npm run build` | Build the frontend and bundle the server |
| `npm start` | Start the built server |

## Explicitly not implemented

- Validated ML-KEM / ML-DSA / SLH-DSA key generation or signing.
- FIPS 140-3 validated cryptographic modules or NIST algorithm validation.
- Quantum hardware execution or demonstrated quantum advantage.
- Live packet capture, production IDS/IPS, or host firewall enforcement.
- Production-grade autonomous SOAR actions.
- A proven quantum attack on deployed cryptography.

## Responsible use

Use only against systems you own or are explicitly authorized to test. Keep honeypot listeners on loopback unless you have separately reviewed the network exposure and operational controls. Never deploy this prototype as the sole security control protecting production infrastructure.

## License

No root `LICENSE` file is currently included. Unless and until a license is added by the copyright holder, no open-source reuse or redistribution permission should be assumed.
