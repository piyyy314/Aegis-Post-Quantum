/**
 * AegisVQE: Variational optimization of a restricted binary subset-lattice objective
 * Maps a restricted binary subset-lattice objective into an Ising Hamiltonian (not general SVP):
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

  // Ising parameters for the row-vector Gram matrix B B^T
  private h_coeffs: number[];   // Linear Pauli-Z coefficients h_i
  private J_couplings: number[][]; // Quadratic Pauli-ZZ couplings J_ij
  private constantOffset: number;
  private gramMatrix: number[][] = [];
  private minGroundStateEnergy: number = Infinity;
  private bestStateVector: string = "";

  constructor(numQubits: number = 4, layers: number = 2) {
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 14) throw new Error("AegisVQE requires an integer qubit count from 1 to 14.");
    if (!Number.isInteger(layers) || layers < 1 || layers > 32) throw new Error("VQE layers must be an integer from 1 to 32.");
    this.numQubits = numQubits;
    this.layers = layers;

    // Total parameters: 2 * numQubits * layers
    const totalParams = 2 * numQubits * layers;
    this.parameters = Array.from({ length: totalParams }, (_, index) => Math.sin((index + 1) * 0.41421356237) * Math.PI / 2);

    this.h_coeffs = new Array(numQubits).fill(0);
    this.J_couplings = Array.from({ length: numQubits }, () => new Array(numQubits).fill(0));
    this.constantOffset = 0;

    // Deterministic identity basis is a transparent toy fixture, not a Kyber parameter set.
    this.setupLatticeProblem(Array.from({ length: numQubits }, (_, row) =>
      Array.from({ length: numQubits }, (_, column) => row === column ? 1 : 0)));
  }

  /**
   * Map Lattice Basis matrix B to Ising Hamiltonian:
   * Restricted objective: ||sum_i x_i b_i||^2 = x^T (B B^T) x, x_i in {0,1}.
   */
  setupLatticeProblem(basisMatrix: number[][]): void {
    const n = this.numQubits;
    if (!Array.isArray(basisMatrix) || basisMatrix.length !== n || !Array.isArray(basisMatrix[0]) || basisMatrix[0].length < 1) {
      throw new Error(`Lattice basis must contain exactly ${n} non-empty basis vectors.`);
    }
    const dimension = basisMatrix[0].length;
    if (basisMatrix.some(row => !Array.isArray(row) || row.length !== dimension || row.some(value => !Number.isFinite(value)))) {
      throw new Error("Lattice basis must be rectangular and contain only finite numbers.");
    }
    // Rows are basis vectors b_i; their Gram matrix is G_ij = b_i dot b_j.
    const G: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < dimension; k++) G[i][j] += basisMatrix[i][k] * basisMatrix[j][k];
      }
    }
    this.gramMatrix = G;
    let offset = 0;
    this.h_coeffs = new Array(n).fill(0);
    this.J_couplings = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const value = G[i][j];
        offset += 0.25 * value;
        if (i === j) offset += 0.25 * value; // Z_i squared equals identity for diagonal terms.
        this.h_coeffs[i] -= 0.25 * value;
        this.h_coeffs[j] -= 0.25 * value;
        if (i < j) this.J_couplings[i][j] += 0.25 * (G[i][j] + G[j][i]);
      }
    }
    this.constantOffset = offset;
    this.minGroundStateEnergy = Infinity;
    this.bestStateVector = "";
  }
  /**
   * Build Hardware-Efficient Ansatz (HEA) circuit
   */
  buildAnsatz(params: number[] = this.parameters): QuantumCircuit {
    if (!Array.isArray(params) || params.length !== 2 * this.numQubits * this.layers || params.some(value => !Number.isFinite(value))) {
      throw new Error("VQE parameter vector has an invalid length or non-finite value.");
    }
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

    return { energy, state };
  }

  /**
   * Perform one VQE optimization step using Parameter Shift Rule
   */
  trainEpoch(epochNum: number): TrainingEpochMetric {
    if (!Number.isInteger(epochNum) || epochNum < 1) throw new Error("Epoch number must be a positive integer.");
    const shift = Math.PI / 2;
    const learningRate = 0.08;
    const original = [...this.parameters];
    const { energy: currentEnergy, state } = this.computeEnergy(original);
    this.observeBestNonzeroState(state);
    // Compute every derivative against the same parameter snapshot, then update together.
    const gradients = original.map((value, index) => {
      const plus = [...original]; plus[index] = value + shift;
      const minus = [...original]; minus[index] = value - shift;
      return (this.computeEnergy(plus).energy - this.computeEnergy(minus).energy) / 2;
    });
    this.parameters = original.map((value, index) => value - learningRate * gradients[index]);
    const gradientNorm = Math.sqrt(gradients.reduce((sum, gradient) => sum + gradient * gradient, 0));
    return {
      epoch: epochNum,
      loss: Math.max(0, currentEnergy),
      accuracy: 0, // Not a supervised classifier; accuracy is not defined for this objective.
      entanglementEntropy: state.getEntanglementEntropy(0),
      gradientNorm,
    };
  }

  private observeBestNonzeroState(state: QuantumState): void {
    const probabilities = state.getProbabilities();
    for (let index = 1; index < probabilities.length; index++) {
      if (probabilities[index] <= 1e-12) continue;
      const bits = index.toString(2).padStart(this.numQubits, "0");
      const vector = bits.split("").reverse().map(bit => Number(bit));
      let energy = 0;
      for (let i = 0; i < this.numQubits; i++) {
        for (let j = 0; j < this.numQubits; j++) energy += vector[i] * this.gramMatrix[i][j] * vector[j];
      }
      if (energy < this.minGroundStateEnergy) {
        this.minGroundStateEnergy = energy;
        this.bestStateVector = bits;
      }
    }
  }
  getShortestVectorSolution(): {
    minEnergy: number;
    vectorBitstring: string;
    cryptanalysisRisk: string;
  } {
    return {
      minEnergy: this.minGroundStateEnergy,
      vectorBitstring: this.bestStateVector,
      cryptanalysisRisk: this.bestStateVector
        ? "NOT_ASSESSED: heuristic binary subset candidate only; this is not a general SVP solver or a security evaluation."
        : "NOT_RUN: no nonzero candidate state exceeded the simulation probability threshold.",
    };
  }
}
