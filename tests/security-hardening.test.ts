import assert from "node:assert/strict";
import { test } from "node:test";
import { FirewallManager, HoneypotEngine, isValidIp, sanitizeIp } from "../server/honeypot";
import { Complex } from "../src/quantum-ai/core/Complex";
import { QuantumState } from "../src/quantum-ai/core/QuantumState";
import { QuantumCircuit } from "../src/quantum-ai/core/QuantumCircuit";
import { CircuitExporter } from "../src/quantum-ai/exporters/circuitExporter";
import { AegisVQE } from "../src/quantum-ai/models/AegisVQE";
import { AegisQSVM } from "../src/quantum-ai/models/AegisQSVM";
import { AegisVQC } from "../src/quantum-ai/models/AegisVQC";
import { AegisQRC } from "../src/quantum-ai/models/AegisQRC";
import { AegisQGAN } from "../src/quantum-ai/models/AegisQGAN";
import { evaluateBpfFilter, isIpWhitelisted, WhitelistedIpEntry } from "../src/components/PacketFilterPanel";
import { tokenMatches, isLoopbackAddress, parseAllowedOrigins, isApiRequestAuthorized } from "../server/security";

test("host firewall enforcement is disabled by default", async () => {
  const firewall = new FirewallManager();
  assert.equal(firewall.isAutoBlockEnabled(), false);
  const result = await firewall.executeFirewallCommand("iptables -F");
  assert.equal(result.success, false);
  assert.match(result.output, /disabled/i);
});

test("block requests are recorded as not enforced, never as executed", async () => {
  const firewall = new FirewallManager();
  const rule = await firewall.blockIp("203.0.113.7", "test");
  assert.equal(rule.executionStatus, "NOT_ENFORCED");
  assert.match(rule.commandExecuted, /NOT_EXECUTED/);
  assert.equal(rule.packetsDropped, 0);
});

test("loopback addresses cannot be inserted into the firewall ledger", async () => {
  const firewall = new FirewallManager();
  await assert.rejects(() => firewall.blockIp("127.0.0.1"), /loopback/i);
  await assert.rejects(() => firewall.blockIp("::1"), /loopback/i);
});

test("honeypot listeners remain disabled unless explicitly enabled", () => {
  const previous = process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS;
  const previousWeb = process.env.AEGIS_ENABLE_WEB_HONEYPOT;
  delete process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS;
  delete process.env.AEGIS_ENABLE_WEB_HONEYPOT;
  try {
    const honeypot = new HoneypotEngine(new FirewallManager());
    const status = honeypot.getStatus();
    assert.equal(status.sshOnline, false);
    assert.equal(status.telnetOnline, false);
    assert.equal(status.webTrapsOnline, false);
    assert.equal(status.autoBlockEnabled, false);
  } finally {
    if (previous === undefined) delete process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS;
    else process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS = previous;
    if (previousWeb === undefined) delete process.env.AEGIS_ENABLE_WEB_HONEYPOT;
    else process.env.AEGIS_ENABLE_WEB_HONEYPOT = previousWeb;
  }
});

test("web honeypot redacts bearer tokens and credential headers before logs and socket broadcasts", async () => {
  const emitted: Array<{ event: string; payload: unknown }> = [];
  const io = {
    emit: (event: string, payload: unknown) => emitted.push({ event, payload })
  } as any;
  const honeypot = new HoneypotEngine(new FirewallManager(), io);
  const response = {
    setHeader: () => response,
    send: () => response,
    status: () => response,
    json: () => response
  } as any;
  const secrets = [
    "Bearer super-secret-api-token",
    "session=private-cookie",
    "Basic proxy-secret",
    "api-key-secret",
    "auth-token-secret",
    "csrf-secret"
  ];
  await honeypot.createWebHoneypotMiddleware()({
    path: "/admin",
    method: "GET",
    headers: {
      Authorization: secrets[0],
      cookie: secrets[1],
      "proxy-authorization": secrets[2],
      "x-api-key": secrets[3],
      "x-auth-token": secrets[4],
      "x-csrf-token": secrets[5],
      "user-agent": "security-test"
    },
    socket: { remoteAddress: "203.0.113.10" }
  } as any, response, () => {
    throw new Error("Decoy request unexpectedly passed to next middleware");
  });

  const stored = JSON.stringify(honeypot.getLogs());
  const broadcast = JSON.stringify(emitted.filter((entry) => entry.event === "honeypot_log"));
  for (const secret of secrets) {
    assert.equal(stored.includes(secret), false);
    assert.equal(broadcast.includes(secret), false);
  }
  assert.match(stored, /REDACTED/);
  assert.match(broadcast, /REDACTED/);
});

test("IP validation rejects malformed values", () => {
  assert.equal(isValidIp("203.0.113.7"), true);
  assert.equal(isValidIp("300.0.0.1"), false);
  assert.equal(isValidIp("not-an-ip"), false);
});

test("CIDR evaluator rejects missing prefixes and preserves explicit /0", () => {
  const packet = { sourceIp: "203.0.113.7", destPort: 443 };
  assert.equal(evaluateBpfFilter(packet, "src net 10.0.0.0/"), false);
  assert.equal(evaluateBpfFilter(packet, "src net 0.0.0.0/"), false);
  assert.equal(evaluateBpfFilter(packet, "src net 0.0.0.0/0"), true);
  assert.equal(evaluateBpfFilter(packet, "src net 203.0.113.0/24"), true);
});

test("QuantumState rejects non-normalized, zero, and non-finite amplitudes", () => {
  assert.throws(() => new QuantumState(1, [new Complex(2, 0), Complex.zero()]), /normalized/i);
  assert.throws(() => new QuantumState(1, [Complex.zero(), Complex.zero()]), /normalized/i);
  assert.throws(() => new QuantumState(1, [new Complex(Number.NaN, 0), Complex.zero()]), /finite/i);
});

test("Bloch Y coordinate uses the correct rho10 convention for |+i> and |-i>", () => {
  const scale = 1 / Math.sqrt(2);
  const plusI = new QuantumState(1, [new Complex(scale, 0), new Complex(0, scale)]);
  const minusI = new QuantumState(1, [new Complex(scale, 0), new Complex(0, -scale)]);
  assert.ok(Math.abs(plusI.getBlochCoordinates(0).y - 1) < 1e-10);
  assert.ok(Math.abs(minusI.getBlochCoordinates(0).y + 1) < 1e-10);
});

test("phase damping uses a Z trajectory and validates its probability", () => {
  const scale = 1 / Math.sqrt(2);
  const state = new QuantumState(1, [new Complex(scale, 0), new Complex(0, scale)]);
  const originalRandom = Math.random;
  try {
    Math.random = () => 0;
    state.applyPhaseDampingNoise(0, 1);
  } finally {
    Math.random = originalRandom;
  }
  assert.ok(Math.abs(state.getBlochCoordinates(0).y + 1) < 1e-10);
  assert.throws(() => state.applyPhaseDampingNoise(0, 1.1), /\[0, 1\]/);
});

test("SWAP exchanges two qubit basis states and contributes two-qubit depth", () => {
  const initial = new QuantumState(2, [
    Complex.zero(),
    Complex.one(),
    Complex.zero(),
    Complex.zero()
  ]);
  const circuit = new QuantumCircuit(2).swap(0, 1);
  const result = circuit.execute(initial);
  assert.ok(Math.abs(result.getProbabilities()[2] - 1) < 1e-10);
  assert.equal(circuit.getMetrics().circuitDepth, 1);
});

test("circuit noise model rejects invalid rates", () => {
  const circuit = new QuantumCircuit(1).h(0);
  assert.throws(() => circuit.execute(undefined, { type: "phase_damping", errorRate: 2 }), /\[0, 1\]/);
});

test("VQE does not claim a result before training", () => {
  const model = new AegisVQE(2, 1);
  const result = model.getBinarySubsetDiagnostic();
  assert.equal(result.status, "NOT_RUN");
  assert.equal(result.expectedEnergy, null);
  assert.equal(result.mostProbableNonzeroBitstring, null);
});

test("VQE rejects malformed and rank-deficient basis matrices", () => {
  const model = new AegisVQE(2, 1);
  assert.throws(() => model.setupLatticeProblem([[1, 0], [1]]), /equal row lengths/i);
  assert.throws(() => model.setupLatticeProblem([[1, 0], [2, 0]]), /linearly independent/i);
});

test("VQE binary subset energy excludes the all-zero coefficient state", () => {
  const model = new AegisVQE(1, 1);
  model.setupLatticeProblem([[3]]);
  model.parameters = [0, 0];
  const zeroStateEnergy = model.computeEnergy().energy;
  model.parameters = [Math.PI, 0];
  const nonZeroStateEnergy = model.computeEnergy().energy;
  assert.ok(zeroStateEnergy > nonZeroStateEnergy);
  assert.ok(Math.abs(nonZeroStateEnergy - 9) < 1e-8);
});

test("VQE training metrics do not invent classification accuracy", () => {
  const model = new AegisVQE(2, 1);
  const metric = model.trainEpoch(1);
  assert.equal("accuracy" in metric, false);
});

test("QSVM enforces the dual equality constraint with SMO pair updates", () => {
  const model = new AegisQSVM(1, 1);
  assert.throws(() => model.predict([0.5]), /must be trained/i);
  const dataset = [
    { id: "a", features: [0], label: 0, category: "test", description: "negative" },
    { id: "b", features: [1], label: 1, category: "test", description: "positive" }
  ];
  const result = model.train(dataset, 30);
  assert.ok(Math.abs(model.getDualEqualityResidual()) < 1e-8);
  assert.equal(result.accuracyScope, "TRAINING_RESUBSTITUTION");
  assert.ok(result.supportVectorCount >= 1);
});

test("QSVM evaluates zero-curvature bounds and uses a deterministic majority tie-break", () => {
  const model = new AegisQSVM(1, 1);
  const dataset = [
    { id: "a", features: [0], label: 0, category: "test", description: "negative one" },
    { id: "b", features: [0], label: 0, category: "test", description: "negative two" },
    { id: "c", features: [0], label: 1, category: "test", description: "positive" }
  ];
  const result = model.train(dataset, 30);
  assert.ok(result.supportVectorCount > 0);
  assert.ok(Math.abs(model.getDualEqualityResidual()) < 1e-8);
  assert.ok(result.accuracy >= 66.6);
  assert.equal(model.predict([0]).predictedClass, 0);
});

test("QSVM rejects empty, single-class, and non-finite datasets", () => {
  const model = new AegisQSVM(1, 1);
  assert.throws(() => model.train([]), /at least two samples/i);
  assert.throws(() => model.train([
    { id: "a", features: [0], label: 1, category: "test", description: "one" },
    { id: "b", features: [1], label: 1, category: "test", description: "two" }
  ]), /both label classes/i);
  assert.throws(() => model.train([
    { id: "a", features: [Number.NaN], label: 0, category: "test", description: "bad" },
    { id: "b", features: [1], label: 1, category: "test", description: "good" }
  ]), /finite non-empty features/i);
});

test("QSVM rank estimation handles large matrices without argument-spread overflow", () => {
  const model = new AegisQSVM(1, 1) as any;
  const matrix = Array.from({ length: 400 }, () => new Array(400).fill(0));
  assert.equal(model.estimateMatrixRank(matrix), 0);
});

test("QSVM inference does not claim calibrated confidence or quantum advantage", () => {
  const model = new AegisQSVM(1, 1);
  model.train([
    { id: "a", features: [0], label: 0, category: "test", description: "negative" },
    { id: "b", features: [1], label: 1, category: "test", description: "positive" }
  ], 30);
  const result = model.predict([0.25]);
  assert.equal(result.confidenceIsCalibrated, false);
  assert.equal("quantumAdvantageRatio" in result, false);
});

test("IPv4 whitelist CIDR arithmetic handles prefix boundaries correctly", () => {
  const entry = (ipOrCidr: string): WhitelistedIpEntry => ({
    id: "test",
    ipOrCidr,
    description: "test",
    addedBy: "test",
    createdAt: "test",
    expiration: "PERMANENT",
    active: true,
    bypassedCount: 0
  });
  assert.equal(isIpWhitelisted("203.0.113.7", [entry("0.0.0.0/0")]), true);
  assert.equal(isIpWhitelisted("10.22.1.7", [entry("10.0.0.0/8")]), true);
  assert.equal(isIpWhitelisted("10.22.1.7", [entry("10.23.0.0/16")]), false);
  assert.equal(isIpWhitelisted("192.168.1.7", [entry("192.168.1.0/24")]), true);
  assert.equal(isIpWhitelisted("192.168.1.129", [entry("192.168.1.128/25")]), true);
  assert.equal(isIpWhitelisted("192.168.1.7", [entry("192.168.1.128/25")]), false);
  assert.equal(isIpWhitelisted("192.168.1.7", [entry("192.168.1.7/32")]), true);
  assert.equal(isIpWhitelisted("192.168.1.7", [entry("192.168.1.7/33")]), false);
});

test("BPF-like filter evaluator rejects unsupported syntax and honors boolean precedence", () => {
  const packet = {
    sourceIp: "192.168.1.2",
    destPort: 2222,
    sourcePort: 50000,
    protocol: "SSHv2",
    tcpFlags: ["SYN"]
  };
  assert.equal(evaluateBpfFilter(packet, "tcp dst port 2222 and tcp flags syn"), true);
  assert.equal(evaluateBpfFilter(packet, "src host 10.0.0.1 or src host 192.168.1.2 and dst port 2222"), true);
  assert.equal(evaluateBpfFilter(packet, "tcp and unknown expression"), false);
  assert.equal(evaluateBpfFilter(packet, "not unknown expression"), false);
  assert.equal(evaluateBpfFilter(packet, "not dst port 99999"), false);
  assert.equal(evaluateBpfFilter(packet, "not src net 10.0.0.0/33"), false);
  assert.equal(evaluateBpfFilter(packet, "(tcp and dst port 2222)"), false);
  assert.equal(evaluateBpfFilter(packet, "dst port 99999"), false);
  assert.equal(evaluateBpfFilter(packet, "src net 10.0.0.0/8"), false);
});

test("circuit exporters preserve S, T, SWAP, and controlled-RY gates", () => {
  const circuit = new QuantumCircuit(2).s(0).t(1).phase(0, 0.5).swap(0, 1).cry(0, 1, 0.25);
  const qiskit = CircuitExporter.toQiskit(circuit, "safe circuit name");
  const pennylane = CircuitExporter.toPennyLane(circuit, "9 unsafe model-name");
  assert.match(qiskit, /qc\.s\(0\)/);
  assert.match(qiskit, /qc\.t\(1\)/);
  assert.match(qiskit, /qc\.swap\(0, 1\)/);
  assert.match(qiskit, /qc\.cry\(/);
  assert.match(pennylane, /qml\.S\(/);
  assert.match(pennylane, /qml\.T\(/);
  assert.match(pennylane, /qml\.SWAP\(/);
  assert.match(pennylane, /qml\.CRY\(/);
  assert.match(qiskit, /not a physical QPU/i);
});

test("VQC one-qubit ring topology does not create a self-CNOT", () => {
  const model = new AegisVQC({ numQubits: 1, layers: 1, topology: "ring" });
  const circuit = model.buildCircuit([0.5]);
  assert.equal(circuit.instructions.filter((instruction) => instruction.type === "CNOT").length, 0);
});

test("VQC rejects invalid configuration and feature inputs", () => {
  assert.throws(() => new AegisVQC({ numQubits: 0 }), /1 to 14 qubits/i);
  assert.throws(() => new AegisVQC({ learningRate: 0 }), /learning rate/i);
  const model = new AegisVQC({ numQubits: 1, layers: 1 });
  assert.throws(() => model.buildCircuit([]), /non-empty array/i);
  assert.throws(() => model.buildCircuit([Number.POSITIVE_INFINITY]), /finite numbers/i);
});

test("API token comparison requires exact secret and equal length", () => {
  assert.equal(tokenMatches("a".repeat(32), "a".repeat(32)), true);
  assert.equal(tokenMatches("a".repeat(31), "a".repeat(32)), false);
  assert.equal(tokenMatches("b".repeat(32), "a".repeat(32)), false);
  assert.equal(tokenMatches("anything", ""), false);
});

test("loopback detection and allowed-origin parsing fail closed", () => {
  assert.equal(isLoopbackAddress("127.0.0.1"), true);
  assert.equal(isLoopbackAddress("127.88.1.2"), true);
  assert.equal(isLoopbackAddress("::1"), true);
  assert.equal(isLoopbackAddress("::ffff:127.0.0.1"), true);
  assert.equal(isLoopbackAddress("192.0.2.1"), false);
  const origins = parseAllowedOrigins("https://aegis.example, not a url, ftp://invalid.example");
  assert.equal(origins.has("https://aegis.example"), true);
  assert.equal(origins.size, 1);
});

test("QRC exposes its own validated circuit and requires training before inference", () => {
  const model = new AegisQRC(1, 1);
  assert.throws(() => model.buildCircuit([]), /non-empty array/i);
  assert.equal(model.buildCircuit([0.5]).numQubits, 1);
  assert.throws(() => model.predict([0.5]), /must be trained/i);
});

test("QRC training labels resubstitution accuracy and omits advantage claims", () => {
  const model = new AegisQRC(1, 1);
  const dataset = [
    { id: "a", features: [0.1], label: 0, category: "test", description: "negative" },
    { id: "b", features: [2.1], label: 1, category: "test", description: "positive" }
  ];
  const trained = model.train(dataset);
  assert.equal(trained.accuracyScope, "TRAINING_RESUBSTITUTION");
  const result = model.predict([1.0]);
  assert.equal(result.confidenceIsCalibrated, false);
  assert.equal("quantumAdvantageRatio" in result, false);
});

test("invalid IP input is rejected rather than replaced with a reserved fallback", async () => {
  const firewall = new FirewallManager();
  await assert.rejects(() => firewall.blockIp("not-an-ip"), /invalid IP/i);
  assert.throws(() => sanitizeIp("not-an-ip"), /invalid IP/i);
  assert.equal(firewall.getRules().length, 0);
});

test("application block ledger never claims host packet drops", async () => {
  const firewall = new FirewallManager();
  const rule = await firewall.blockIp("203.0.113.19", "test");
  assert.equal(rule.executionStatus, "NOT_ENFORCED");
  assert.equal(rule.packetsDropped, 0);
  assert.equal(firewall.isBlocked("203.0.113.19"), true);
});

test("QuantumCircuit rejects invalid qubit counts and out-of-range instructions", () => {
  assert.throws(() => new QuantumCircuit(0), /1 to 14 qubits/i);
  const circuit = new QuantumCircuit(1);
  (circuit as any).instructions.push({ id: "bad-target", type: "H", targets: [1] });
  assert.throws(() => circuit.execute(), /invalid target qubit/i);
  const controlled = new QuantumCircuit(1);
  (controlled as any).instructions.push({ id: "self-cnot", type: "CNOT", controls: [0], targets: [0] });
  assert.throws(() => controlled.execute(), /distinct control and target/i);
});

test("QGAN is a validated simulator prototype and does not fabricate accuracy", () => {
  const model = new AegisQGAN(1, 1);
  const circuit = model.buildGeneratorCircuit();
  assert.equal(circuit.instructions.filter((instruction) => instruction.type === "CNOT").length, 0);
  assert.throws(() => model.trainEpoch([], 1), /non-empty finite input vectors/i);
  const metric = model.trainEpoch([[0.1], [0.8]], 1);
  assert.equal(metric.status, "SIMULATION");
  assert.equal("accuracy" in metric, false);
  assert.equal("gradientNorm" in metric, false);
});

test("HTTP and Socket.IO auth policy allows only explicit loopback bypass or valid bearer token", () => {
  const secret = "s".repeat(40);
  assert.equal(isApiRequestAuthorized("", "", true), true);
  assert.equal(isApiRequestAuthorized("", secret, false), false);
  assert.equal(isApiRequestAuthorized("wrong", secret, false), false);
  assert.equal(isApiRequestAuthorized(secret, secret, false), true);
});

test("API authorization bypass is limited to explicit loopback-only mode", () => {
  assert.equal(isApiRequestAuthorized("", "", true), true);
  assert.equal(isApiRequestAuthorized("", "", false), false);
  assert.equal(isApiRequestAuthorized("x".repeat(32), "x".repeat(32), false), true);
  assert.equal(isApiRequestAuthorized("x".repeat(32), "y".repeat(32), false), false);
});
