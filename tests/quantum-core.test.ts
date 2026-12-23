import test from "node:test";
import assert from "node:assert/strict";
import { Complex } from "../src/quantum-ai/core/Complex";
import { QuantumState } from "../src/quantum-ai/core/QuantumState";
import { QuantumCircuit } from "../src/quantum-ai/core/QuantumCircuit";
import { isValidIp, sanitizeIp, FirewallManager, HoneypotEngine } from "../server/honeypot";
import { AegisVQE } from "../src/quantum-ai/models/AegisVQE";
import { AegisQSVM } from "../src/quantum-ai/models/AegisQSVM";
import { AegisVQC } from "../src/quantum-ai/models/AegisVQC";
import { AegisQRC } from "../src/quantum-ai/models/AegisQRC";
import { AegisQGAN } from "../src/quantum-ai/models/AegisQGAN";
import { CircuitExporter } from "../src/quantum-ai/exporters/circuitExporter";

test("Bloch Y coordinate is positive for |+i>", () => {
  const a = 1 / Math.sqrt(2);
  const state = new QuantumState(1, [new Complex(a, 0), new Complex(0, a)]);
  assert.ok(Math.abs(state.getBlochCoordinates(0).y - 1) < 1e-10);
  assert.ok(Math.abs(state.expectationPauliY(0) - 1) < 1e-10);
});

test("Bloch Y coordinate is negative for |-i>", () => {
  const a = 1 / Math.sqrt(2);
  const state = new QuantumState(1, [new Complex(a, 0), new Complex(0, -a)]);
  assert.ok(Math.abs(state.getBlochCoordinates(0).y + 1) < 1e-10);
});

test("rejects zero, non-normalized and non-finite statevectors", () => {
  assert.throws(() => new QuantumState(1, [Complex.zero(), Complex.zero()]), /normalized/);
  assert.throws(() => new QuantumState(1, [new Complex(2, 0), Complex.zero()]), /normalized/);
  assert.throws(() => new QuantumState(1, [new Complex(Number.NaN, 0), Complex.zero()]), /finite/);
});

test("SWAP exchanges computational basis amplitudes", () => {
  const state = new QuantumState(2, [Complex.zero(), Complex.one(), Complex.zero(), Complex.zero()]);
  const result = new QuantumCircuit(2).swap(0, 1).execute(state);
  assert.equal(result.amplitudes[1].magnitudeSquared(), 0);
  assert.ok(Math.abs(result.amplitudes[2].magnitudeSquared() - 1) < 1e-12);
});

test("phase damping is rejected rather than silently treated as depolarizing noise", () => {
  const circuit = new QuantumCircuit(1).h(0);
  assert.throws(() => circuit.execute(undefined, { type: "phase_damping", errorRate: 0.1 }), /not implemented/);
});

test("noise probability and initial-state dimensions are validated", () => {
  const circuit = new QuantumCircuit(1);
  assert.throws(() => circuit.execute(undefined, { type: "depolarizing", errorRate: 1.1 }), /probability/);
  assert.throws(() => circuit.execute(QuantumState.groundState(2)), /qubit count/);
});

test("circuit rejects invalid qubit counts", () => {
  assert.throws(() => new QuantumCircuit(0), /1 to 14/);
  assert.throws(() => new QuantumCircuit(1.5), /1 to 14/);
});

test("IP validation rejects malformed input instead of substituting a firewall target", () => {
  assert.equal(isValidIp("192.0.2.10"), true);
  assert.equal(isValidIp("not-an-ip"), false);
  assert.throws(() => sanitizeIp("not-an-ip"), /Invalid IP address/);
});

test("firewall manager defaults to no automatic blocking and no seeded rules", () => {
  const manager = new FirewallManager();
  assert.equal(manager.isAutoBlockEnabled(), false);
  assert.equal(manager.getRules().length, 0);
});

test("SWAP contributes two-qubit depth but is not counted as a CNOT", () => {
  const metrics = new QuantumCircuit(2).swap(0, 1).getMetrics();
  assert.equal(metrics.circuitDepth, 1);
  assert.equal(metrics.cnotCount, 0);
});


test("VQE Ising mapping matches a one-vector squared norm", () => {
  const vqe = new AegisVQE(1, 1);
  vqe.setupLatticeProblem([[3, 4]]);
  const result = vqe.computeEnergy([Math.PI, 0]);
  assert.ok(Math.abs(result.energy - 25) < 1e-8);
});

test("VQE rejects malformed basis matrices and parameter vectors", () => {
  const vqe = new AegisVQE(2, 1);
  assert.throws(() => vqe.setupLatticeProblem([[1, 2], [3]]), /rectangular/);
  assert.throws(() => vqe.buildAnsatz([0]), /invalid length/);
});

test("VQE does not invent a default shortest-vector answer or security verdict", () => {
  const vqe = new AegisVQE(2, 1);
  vqe.parameters = new Array(4).fill(0);
  const metric = vqe.trainEpoch(1);
  const solution = vqe.getShortestVectorSolution();
  assert.equal(metric.accuracy, 0);
  assert.equal(solution.vectorBitstring, "");
  assert.match(solution.cryptanalysisRisk, /NOT_RUN/);
});

test("QSVM enforces box bounds and the dual equality constraint", () => {
  const model = new AegisQSVM(4, 1);
  const sample = (id: string, label: number, features: number[]) => ({
    id, label, features, category: "test", description: "synthetic unit test"
  });
  model.train([
    sample("a", 0, [0.1, 0.2, 0.3, 0.4]),
    sample("b", 0, [0.2, 0.1, 0.4, 0.3]),
    sample("c", 1, [2.8, 2.9, 3.0, 3.1]),
    sample("d", 1, [2.9, 2.7, 3.1, 2.8])
  ], 40);
  assert.ok(Math.abs(model.getDualConstraintResidual()) < 1e-8);
  assert.ok(model.getDualVariables().every(value => value >= 0 && value <= 1));
});

test("QSVM rejects malformed datasets and feature dimensions", () => {
  const model = new AegisQSVM(2, 1);
  assert.throws(() => model.train([], 10), /at least two samples/);
  assert.throws(() => model.buildFeatureMapCircuit([1]), /exactly 2 finite values/);
  assert.throws(() => model.train([
    { id: "a", label: 0, features: [0, 1], category: "x", description: "x" },
    { id: "b", label: 0, features: [1, 0], category: "x", description: "x" }
  ]), /both binary classes/);
});

test("Qiskit and PennyLane exporters preserve every declared circuit gate", () => {
  const circuit = new QuantumCircuit(2).h(0).s(0).t(0).phase(0, 0.3).cry(0, 1, 0.7).swap(0, 1);
  const qiskit = CircuitExporter.toQiskit(circuit);
  const pennylane = CircuitExporter.toPennyLane(circuit);
  for (const gate of ["qc.s(", "qc.t(", "qc.p(", "qc.cry(", "qc.swap("]) assert.ok(qiskit.includes(gate), gate);
  for (const gate of ["qml.S(", "qml.T(", "qml.PhaseShift(", "qml.CRY(", "qml.SWAP("]) assert.ok(pennylane.includes(gate), gate);
  assert.match(qiskit, /local Aer simulator/);
  assert.match(pennylane, /classical simulator/);
});

test("circuit exporters reject unsafe Python identifiers and unsupported gates", () => {
  const circuit = new QuantumCircuit(1).h(0);
  assert.throws(() => CircuitExporter.toQiskit(circuit, 'x"); import os; #'), /Python-safe/);
  assert.throws(() => CircuitExporter.toPennyLane(circuit, "class"), /Python-safe/);
  const unsupported = new QuantumCircuit(1);
  unsupported.instructions.push({ id: "bad", type: "UNKNOWN" as any, targets: [0] });
  assert.throws(() => CircuitExporter.toQiskit(unsupported), /Unsupported circuit instruction/);
  assert.throws(() => CircuitExporter.toPennyLane(unsupported), /Unsupported circuit instruction/);
});
test("VQC rejects invalid hyperparameters and feature vectors", () => {
  assert.throws(() => new AegisVQC({ numQubits: 0 }), /qubit count/);
  assert.throws(() => new AegisVQC({ noiseRate: 1.5 }), /noise rate/);
  const model = new AegisVQC({ numQubits: 2, layers: 1 });
  assert.throws(() => model.buildCircuit([0.1]), /exactly 2 finite values/);
});

test("one-qubit VQC ring topology does not create a self-controlled CNOT", () => {
  const model = new AegisVQC({ numQubits: 1, layers: 1, topology: "ring" });
  const circuit = model.buildCircuit([0.2]);
  assert.equal(circuit.instructions.some(inst => inst.type === "CNOT" && inst.controls?.[0] === inst.targets[0]), false);
  assert.ok(Number.isFinite(model.forward([0.2]).expectation));
});
test("QRC validates training data and requires training before prediction", () => {
  const model = new AegisQRC(1, 1);
  assert.throws(() => model.processSample([]), /exactly 1 finite values/);
  assert.throws(() => model.predict([0.1]), /must be trained/);
  const result = model.train([
    { id: "a", label: 0, features: [0.1], category: "test", description: "test" },
    { id: "b", label: 1, features: [2.8], category: "test", description: "test" }
  ]);
  assert.ok(Number.isFinite(result.accuracy));
  assert.equal(model.predict([0.4]).quantumAdvantageRatio, 0);
});

test("QGAN validates vectors and avoids a one-qubit self-controlled gate", () => {
  const model = new AegisQGAN(1, 1);
  assert.equal(model.buildGeneratorCircuit().instructions.some(inst => inst.type === "CNOT"), false);
  assert.throws(() => model.discriminator([]), /exactly 1 finite values/);
  assert.throws(() => model.trainEpoch([], 1), /at least one reference sample/);
  const metric = model.trainEpoch([[0.25]], 1);
  assert.ok(Number.isFinite(metric.loss));
  assert.ok(metric.accuracy >= 0 && metric.accuracy <= 100);
});
test("unenforced firewall records are not reported as blocked and can be cleared", async () => {
  const previous = process.env.AEGIS_ENABLE_HOST_FIREWALL;
  process.env.AEGIS_ENABLE_HOST_FIREWALL = "false";
  try {
    const manager = new FirewallManager();
    const rule = await manager.blockIp("192.0.2.44", "unit-test rule");
    assert.equal(rule.executionStatus, "NOT_ENFORCED");
    assert.equal(rule.active, false);
    assert.equal(manager.isBlocked("192.0.2.44"), false);
    const result = await manager.clearAllRules();
    assert.deepEqual(result, { cleared: 1, failed: 0 });
    assert.equal(manager.getRules().length, 0);
  } finally {
    if (previous === undefined) delete process.env.AEGIS_ENABLE_HOST_FIREWALL;
    else process.env.AEGIS_ENABLE_HOST_FIREWALL = previous;
  }
});
test("simulated attacks never execute firewall actions and redact passwords", async () => {
  const firewall = new FirewallManager();
  const honeypot = new HoneypotEngine(firewall);
  const entry = await honeypot.simulateAttack({ type: "ssh", ip: "192.0.2.77", username: "test-user", password: "dont-store-this" });
  assert.equal(entry.source, "SIMULATION");
  assert.equal(entry.executionStatus, "SIMULATED");
  assert.equal(entry.blocked, false);
  assert.equal(entry.credentials?.password, "[REDACTED]");
  assert.match(entry.firewallRule || "", /no host firewall command executed/);
  assert.equal(firewall.getRules().length, 0);
  assert.equal(entry.payload?.includes("dont-store-this"), false);
});
test("VQE candidate bitstrings map to the correct little-endian basis vectors", () => {
  const vqe = new AegisVQE(2, 1);
  vqe.setupLatticeProblem([[3], [4]]);
  vqe.parameters = [0, 0, Math.PI, 0];
  vqe.trainEpoch(1);
  const result = vqe.getShortestVectorSolution();
  assert.equal(result.vectorBitstring, "10");
  assert.ok(Math.abs(result.minEnergy - 16) < 1e-8);
});
test("IPv6 firewall records select ip6tables without claiming enforcement", async () => {
  const previous = process.env.AEGIS_ENABLE_HOST_FIREWALL;
  process.env.AEGIS_ENABLE_HOST_FIREWALL = "false";
  try {
    const manager = new FirewallManager();
    const rule = await manager.blockIp("2001:db8::44", "IPv6 unit test");
    assert.equal(rule.firewallTool, "ip6tables");
    assert.equal(rule.executionStatus, "NOT_ENFORCED");
    assert.equal(rule.active, false);
    assert.equal(manager.isBlocked("2001:db8::44"), false);
  } finally {
    if (previous === undefined) delete process.env.AEGIS_ENABLE_HOST_FIREWALL;
    else process.env.AEGIS_ENABLE_HOST_FIREWALL = previous;
  }
});
test("model initialization is deterministic for reproducible simulator runs", () => {
  assert.deepEqual(new AegisVQC({ numQubits: 2, layers: 1 }).parameters, new AegisVQC({ numQubits: 2, layers: 1 }).parameters);
  assert.deepEqual(new AegisQGAN(2, 1).genParams, new AegisQGAN(2, 1).genParams);
  assert.deepEqual(new AegisQGAN(2, 1).discWeights, new AegisQGAN(2, 1).discWeights);
  assert.deepEqual(new AegisVQE(2, 1).parameters, new AegisVQE(2, 1).parameters);
  assert.deepEqual(new AegisQRC(2, 1).processSample([0.1, 0.2]).stateVector, new AegisQRC(2, 1).processSample([0.1, 0.2]).stateVector);
});