# ⟁ AEGIS // POST-QUANTUM CYBER LAB

**PQC EXPERIMENTS · SECURITY TELEMETRY · QUANTUM-INSPIRED SIMULATION**

[![CI](https://github.com/piyyy314/Aegis-Post-Quantum/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/piyyy314/Aegis-Post-Quantum/actions/workflows/ci.yml)\n[![Version 1.0.0](https://img.shields.io/badge/version-1.0.0-2563eb.svg?style=for-the-badge)](package.json)
[![React 19](https://img.shields.io/badge/React-19-61dafb.svg?style=for-the-badge&logo=react)](https://react.dev/)
[![Vite 6](https://img.shields.io/badge/Vite-6-646cff.svg?style=for-the-badge&logo=vite)](https://vite.dev/)
[![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8-3178c6.svg?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)

*A research-oriented web suite for post-quantum cryptography experiments, telemetry visualization, SATCOM concepts, and honeypot/firewall lab interfaces.*

**Assurance boundary:** the new CI workflow validates dependency installation, TypeScript typechecking, and the production bundle only. Datadog synthetics remain separate. No root license file is present; simulation and dashboard claims are not certification or production-grade operational controls.


---

## 🚀 Key Features & Modules

### 1. Lattice PQC Sandbox & Benchmark Tool
- **PQC Algorithms:** NIST-standardized Post-Quantum Cryptography implementations including CRYSTALS-Kyber (Key Encapsulation), CRYSTALS-Dilithium (Digital Signatures), Falcon, and SPHINCS+.
- **Performance Benchmarking:** Real-time speed and memory overhead comparative benchmarking between PQC algorithms and classical RSA/ECDSA, visualized via comparison bar charts and data export.

### 2. Quantum AI Models Lab (QML)
- **Built from Scratch:** 5 custom quantum machine learning architectures (`AegisVQC`, `AegisQSVM`, `AegisQRC`, `AegisQGAN`, `AegisVQE`) running on a client-side complex statevector simulator (up to 14 qubits).
- **Interactive Visualizers:** 3D Bloch sphere visualizer, interactive SVG quantum circuit builder, training studio with Recharts convergence curves, and quantum threat inference playground.

### 3. Honeypot & Firewall IPS Dashboard
- **Wireshark-Style Packet Inspector:** Full 3-pane OSI protocol dissector tree (Ethernet II, IPv4, TCP, Application), authentic 16-byte aligned Hex/ASCII dump, and live capture controls.
- **Advanced Display & Keyword Filters:** Custom BPF-like filter expressions (`tcp.port == 2222`, `ip.src == ...`), keyword search input, threat severity filter bar (Info, Warn, Critical), and quick service filters (SSH, Telnet, Web, Satcom, Firewall Dropped).
- **IP Whitelist Management:** Trusted source IP whitelist management table to bypass honeypot alert systems.
- **Geographic Threat Heatmap:** Real-time SVG overlay visualizing global attack vectors and telemetry origins.

### 4. AI Cryptographic Audit Engine
- Powered by the Gemini API (`@google/genai`) to scan source code or cryptographic configurations, detect quantum vulnerability risks, and generate automated remediation patches.

### 5. Palantir Live Telemetry & Satellite Link Budget
- Real-time Socket.IO incident streams, node health diagnostics, and encrypted satellite link budget calculations for space-to-ground quantum key distribution (QKD).

---

## 🛠️ Technology Stack

- **Frontend:** React, TypeScript, Tailwind CSS, Recharts, Lucide Icons, Framer Motion.
- **Backend:** Express.js, Socket.IO, TypeScript (`server.ts`, `server/honeypot.ts`).
- **AI Integration:** Google Gemini API (`@google/genai`).
- **Simulation:** Custom TypeScript Quantum Statevector Simulator & BPF Parser.

---

## 📦 Getting Started

```bash
# Clone the repository
git clone https://github.com/piyyy314/Aegis-Post-Quantum.git
cd Aegis-Post-Quantum

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env
# Set your GEMINI_API_KEY in .env

# Run development server
npm run dev
```

---

## 📋 Available Scripts

| Script | Action |
| --- | --- |
| `npm run dev` | Starts the Express server and Vite development environment |
| `npm run build` | Builds the frontend and bundles the server to `dist/server.cjs` |
| `npm start` | Runs the production server |
| `npm run lint` | Type-checks code using TypeScript (`tsc --noEmit`) |

---

## 🔒 Configuration

| Environment Variable | Description |
| --- | --- |
| `GEMINI_API_KEY` | Required for AI cryptographic audit engine |
| `APP_URL` | Base URL for self-referential links and WebSocket connections |

---

## ⚠️ Disclaimer
This suite is designed for educational, research, and simulation purposes. Only test and evaluate against authorized infrastructure.
