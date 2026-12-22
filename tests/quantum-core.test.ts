import test from "node:test";
import assert from "node:assert/strict";
import { Complex } from "../src/quantum-ai/core/Complex";
import { QuantumState } from "../src/quantum-ai/core/QuantumState";
import { QuantumCircuit } from "../src/quantum-ai/core/QuantumCircuit";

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
