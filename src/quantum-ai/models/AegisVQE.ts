/**
 * AegisVQE: educational variational solver for a binary non-zero lattice subset problem.
 * This is not a general SVP solver and does not establish cryptanalytic capability.
 * H = sum_i h_i Z_i + sum_{i<j} J_ij Z_i Z_j
 * and optimizes variational quantum ansatz parameters to locate the ground state energy.
 */

import { QuantumCircuit } from "../core/QuantumCircuit";
import { QuantumState } from "../core/QuantumState";
import { TrainingEpochMetric } from "./types";

export interface LatticeBasis {
  dimension: number;
  vectors: number[][]; // Basis matrix B (k x d)
}

export class AegisVQE {
  readonly numQubits: number;
  readonly layers: number;
  parameters: number[];

  // Ising Hamiltonian parameters derived from the row-vector Gram matrix B B^T
  private h_coeffs: number[];   // Linear Pauli-Z coefficients h_i
  private J_couplings: number[][]; // Quadratic Pauli-ZZ couplings J_ij
  private constantOffset: number;
  private zeroVectorPenalty: number = 1;
  private bestObservedEnergyExpectation: number = Infinity;
  private bestStateVector: string = "";

  constructor(numQubits: number = 4, layers: number = 2) {
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 14) {
      throw new Error("AegisVQE supports 1 to 14 qubits in the statevector simulator.");
    }
    if (!Number.isInteger(layers) || layers < 1 || layers > 8) {
      throw new Error("AegisVQE layers must be an integer from 1 to 8.");
    }
    this.numQubits = numQubits;
    this.layers = layers;

    // Total parameters: 2 * numQubits * layers
    const totalParams = 2 * numQubits * layers;
    this.parameters = Array.from({ length: totalParams }, () => (Math.random() - 0.5) * Math.PI);

    this.h_coeffs = new Array(numQubits).fill(0);
    this.J_couplings = Array.from({ length: numQubits }, () => new Array(numQubits).fill(0));
    this.constantOffset = 0;

    // Small deterministic demonstration basis; this is not a Kyber lattice instance.
    const demoBasis = Array.from({ length: numQubits }, (_, i) =>
      Array.from({ length: numQubits }, (_, j) => i === j ? 1 : 0)
    );
    this.setupLatticeProblem(demoBasis);
  }

  /**
   * Map row-vector basis B to a binary subset objective x^T (B B^T) x.
   * Coefficients are restricted to {0,1}; this is not the integer-coefficient SVP.
   */
  setupLatticeProblem(basisMatrix: number[][]): void {
    const n = this.numQubits;
    if (!Array.isArray(basisMatrix) || basisMatrix.length !== n || basisMatrix.length === 0) {
      throw new Error(`Basis must contain exactly ${n} row vectors.`);
    }
    const dimension = basisMatrix[0]?.length;
    if (!Number.isInteger(dimension) || dimension < n ||
        basisMatrix.some((row) => !Array.isArray(row) || row.length !== dimension ||
          row.some((value) => !Number.isFinite(value)))) {
      throw new Error("Basis must have at least n columns, equal row lengths, and finite numeric entries.");
    }

    // Require full row rank so no non-zero coefficient vector maps to the zero vector.
    const echelon = basisMatrix.map((row) => row.map(Number));
    let rank = 0;
    for (let column = 0; column < dimension && rank < n; column++) {
      let pivot = rank;
      for (let row = rank + 1; row < n; row++) {
        if (Math.abs(echelon[row][column]) > Math.abs(echelon[pivot][column])) pivot = row;
      }
      if (Math.abs(echelon[pivot][column]) < 1e-10) continue;
      [echelon[rank], echelon[pivot]] = [echelon[pivot], echelon[rank]];
      const pivotValue = echelon[rank][column];
      for (let col = column; col < dimension; col++) echelon[rank][col] /= pivotValue;
      for (let row = 0; row < n; row++) {
        if (row === rank) continue;
        const factor = echelon[row][column];
        for (let col = column; col < dimension; col++) echelon[row][col] -= factor * echelon[rank][col];
      }
      rank++;
    }
    if (rank !== n) throw new Error("Basis vectors must be linearly independent.");

    // Rows are basis vectors, so G_ij = b_i dot b_j (G = B B^T).
    const G: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let sum = 0;
        for (let k = 0; k < dimension; k++) sum += basisMatrix[i][k] * basisMatrix[j][k];
        G[i][j] = sum;
      }
    }
    this.zeroVectorPenalty = G.reduce((sum, row) =>
      sum + row.reduce((rowSum, value) => rowSum + Math.abs(value), 0), 0) + 1;

    // For binary x_i, x_i^2 = x_i. Expand diagonal and off-diagonal terms
    // separately to avoid treating Z_i^2 as an independent coupling.
    let offset = 0;
    this.h_coeffs = new Array(n).fill(0);
    this.J_couplings = Array.from({ length: n }, () => new Array(n).fill(0));

    for (let i = 0; i < n; i++) {
      offset += 0.5 * G[i][i];
      this.h_coeffs[i] -= 0.5 * G[i][i];
      for (let j = i + 1; j < n; j++) {
        const coupling = 0.5 * G[i][j];
        offset += coupling;
        this.h_coeffs[i] -= coupling;
        this.h_coeffs[j] -= coupling;
        this.J_couplings[i][j] = coupling;
      }
    }

    this.constantOffset = offset;
  }

  /**
   * Build Hardware-Efficient Ansatz (HEA) circuit
   */
  buildAnsatz(params: number[] = this.parameters): QuantumCircuit {
    const circuit = new QuantumCircuit(this.numQubits);

    let pIdx = 0;
    for (let l = 0; l < this.layers; l++) {
      // Rotation layer
      for (let q = 0; q < this.numQubits; q++) {
        circuit.ry(q, params[pIdx++]);
        circuit.rz(q, params[pIdx++]);
      }
      // Entangling layer
      for (let q = 0; q < this.numQubits - 1; q++) {
        circuit.cnot(q, q + 1);
      }
    }

    return circuit;
  }

  /**
   * Calculate Expectation Value of Lattice Hamiltonian:
   * <H> = sum_i h_i <Z_i> + sum_{i<j} J_ij <Z_i Z_j> + offset
   */
  computeEnergy(params: number[] = this.parameters): {
    energy: number;
    state: QuantumState;
  } {
    const circuit = this.buildAnsatz(params);
    const state = circuit.execute();

    let energy = this.constantOffset;

    for (let i = 0; i < this.numQubits; i++) {
      energy += this.h_coeffs[i] * state.expectationPauliZ(i);
    }

    for (let i = 0; i < this.numQubits; i++) {
      for (let j = i + 1; j < this.numQubits; j++) {
        energy += this.J_couplings[i][j] * state.expectationPauliZZ(i, j);
      }
    }

    // Penalize the all-zero coefficient state; otherwise it trivially wins with norm zero.
    energy += this.zeroVectorPenalty * state.amplitudes[0].magnitudeSquared();
    return { energy, state };
  }

  /**
   * Perform one VQE optimization step using Parameter Shift Rule
   */
  trainEpoch(epochNum: number): TrainingEpochMetric {
    const shift = Math.PI / 2;
    const lr = 0.08;
    const grads = new Array(this.parameters.length);

    const { energy: currentEnergy, state } = this.computeEnergy();

    if (currentEnergy < this.bestObservedEnergyExpectation) {
      this.bestObservedEnergyExpectation = currentEnergy;
      // Exclude the all-zero coefficient vector from candidate solutions.
      const probs = state.getProbabilities();
      let maxP = -1;
      let maxIdx = -1;
      for (let i = 1; i < probs.length; i++) {
        if (probs[i] > maxP) {
          maxP = probs[i];
          maxIdx = i;
        }
      }
      if (maxIdx > 0) this.bestStateVector = maxIdx.toString(2).padStart(this.numQubits, "0");
    }

    // Evaluate every derivative at the same parameter vector, then update simultaneously.
    const originalParameters = [...this.parameters];
    for (let p = 0; p < originalParameters.length; p++) {
      const plus = [...originalParameters];
      plus[p] += shift;
      const minus = [...originalParameters];
      minus[p] -= shift;
      const ePlus = this.computeEnergy(plus).energy;
      const eMinus = this.computeEnergy(minus).energy;
      grads[p] = (ePlus - eMinus) / 2;
    }
    this.parameters = originalParameters.map((value, index) => value - lr * grads[index]);

    const gradNorm = Math.sqrt(grads.reduce((sum, g) => sum + g * g, 0));

    return {
      epoch: epochNum,
      loss: Math.max(0, currentEnergy),
      entanglementEntropy: state.getEntanglementEntropy(0),
      gradientNorm: gradNorm,
    };
  }

  getBinarySubsetDiagnostic(): {
    status: "NOT_RUN" | "SIMULATION_RESULT";
    expectedEnergy: number | null;
    mostProbableNonzeroBitstring: string | null;
    note: string;
  } {
    const hasResult = Number.isFinite(this.bestObservedEnergyExpectation) && this.bestStateVector.length > 0;
    return {
      status: hasResult ? "SIMULATION_RESULT" : "NOT_RUN",
      expectedEnergy: hasResult ? Math.round(this.bestObservedEnergyExpectation * 1000) / 1000 : null,
      mostProbableNonzeroBitstring: hasResult ? this.bestStateVector : null,
      note: hasResult
        ? "Classical statevector simulation of a bounded binary subset objective. This is not a general SVP solution, proven optimum, or cryptanalysis finding."
        : "NOT_RUN: no non-zero subset diagnostic has been produced."
    };
  }
}
