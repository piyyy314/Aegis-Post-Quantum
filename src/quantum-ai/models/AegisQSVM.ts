/**
 * AegisQSVM: Quantum Support Vector Machine & Quantum Kernel Estimator
 * Implements second-order Pauli ZZ-Feature Maps, Quantum State Fidelity Kernels,
 * Quantum Gram Matrix computation, and dual SVM quadratic solver.
 */

import { QuantumCircuit } from "../core/QuantumCircuit";
import { QuantumState } from "../core/QuantumState";
import { QuantumDatasetSample, QuantumInferenceResult } from "./types";

export class AegisQSVM {
  readonly numQubits: number;
  private trainSamples: QuantumDatasetSample[] = [];
  private alpha: number[] = []; // Lagrange multipliers
  private bias: number = 0;
  private tieBreakLabel: 0 | 1 = 1;
  private C: number = 1.0; // Regularization parameter
  private gramMatrix: number[][] = [];

  constructor(numQubits: number = 4, C: number = 1.0) {
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 14) {
      throw new Error("AegisQSVM supports 1 to 14 qubits in the statevector simulator.");
    }
    if (!Number.isFinite(C) || C <= 0) throw new Error("SVM C must be a finite positive number.");
    this.numQubits = numQubits;
    this.C = C;
  }

  /**
   * Build the second-order ZZ-Feature Map circuit:
   * U_Phi(x) = exp(i sum_j x_j Z_j + sum_{j<k} (pi - x_j)(pi - x_k) Z_j Z_k) H^{\otimes n}
   */
  buildFeatureMapCircuit(x: number[]): QuantumCircuit {
    if (!Array.isArray(x) || x.length === 0 || x.some((value) => !Number.isFinite(value))) {
      throw new Error("Feature vectors must be non-empty arrays of finite numbers.");
    }
    const circuit = new QuantumCircuit(this.numQubits);

    // Initial Hadamard layer to create superposition
    for (let q = 0; q < this.numQubits; q++) {
      circuit.h(q);
    }

    // 1st order Z rotations: exp(i * x_j * Z_j) -> Rz(2 * x_j)
    for (let q = 0; q < this.numQubits; q++) {
      const val = x[q % x.length] ?? 0;
      circuit.rz(q, 2 * val);
    }

    // 2nd order ZZ entangling interactions: exp(i * (pi - x_j)(pi - x_k) * Z_j Z_k)
    // Implemented via CNOT -> Rz(2 * phi_jk) -> CNOT
    for (let j = 0; j < this.numQubits; j++) {
      for (let k = j + 1; k < this.numQubits; k++) {
        const xj = x[j % x.length] ?? 0;
        const xk = x[k % x.length] ?? 0;
        const phi_jk = 2 * (Math.PI - xj) * (Math.PI - xk);

        circuit.cnot(j, k);
        circuit.rz(k, phi_jk);
        circuit.cnot(j, k);
      }
    }

    return circuit;
  }

  /**
   * Compute Quantum Fidelity Kernel between two classical vectors:
   * K(x_a, x_b) = |<psi(x_a) | psi(x_b)>|^2
   */
  computeKernel(x_a: number[], x_b: number[]): number {
    const circA = this.buildFeatureMapCircuit(x_a);
    const circB = this.buildFeatureMapCircuit(x_b);

    const stateA = circA.execute();
    const stateB = circB.execute();

    return stateA.fidelityWith(stateB);
  }

  /**
   * Compute full Quantum Gram Matrix for training dataset
   */
  computeGramMatrix(dataset: QuantumDatasetSample[]): number[][] {
    const n = dataset.length;
    const K: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));

    for (let i = 0; i < n; i++) {
      K[i][i] = 1.0; // Self-fidelity is always 1
      for (let j = i + 1; j < n; j++) {
        const kVal = this.computeKernel(dataset[i].features, dataset[j].features);
        K[i][j] = kVal;
        K[j][i] = kVal;
      }
    }

    this.gramMatrix = K;
    return K;
  }

  /**
   * Train the QSVM on training data using Projected Gradient Ascent on Dual Formulation:
   * max_alpha sum_i alpha_i - 0.5 * sum_{i,j} alpha_i alpha_j y_i y_j K(x_i, x_j)
   * subject to 0 <= alpha_i <= C and sum_i alpha_i y_i = 0
   */
  train(dataset: QuantumDatasetSample[], epochs: number = 30): {
    accuracy: number;
    accuracyScope: "TRAINING_RESUBSTITUTION";
    supportVectorCount: number;
    quantumKernelRank: number;
  } {
    if (!Array.isArray(dataset) || dataset.length < 2) {
      throw new Error("QSVM training requires at least two samples.");
    }
    if (!Number.isInteger(epochs) || epochs < 1 || epochs > 1000) {
      throw new Error("QSVM epochs must be an integer from 1 to 1000.");
    }
    if (dataset.some((sample) =>
      !sample || !Array.isArray(sample.features) || sample.features.length === 0 ||
      sample.features.some((value) => !Number.isFinite(value)) ||
      (sample.label !== 0 && sample.label !== 1)
    )) {
      throw new Error("QSVM samples require finite non-empty features and binary labels.");
    }
    const y = dataset.map((sample) => sample.label === 1 ? 1 : -1);
    if (new Set(y).size !== 2) throw new Error("QSVM training requires both label classes.");
    const positiveCount = y.filter((label) => label === 1).length;
    this.tieBreakLabel = positiveCount * 2 >= y.length ? 1 : 0;

    this.trainSamples = dataset;
    const n = dataset.length;
    this.computeGramMatrix(dataset);
    this.alpha = new Array(n).fill(0);
    this.bias = 0;

    const tolerance = 1e-3;
    const epsilon = 1e-6;

    const trainingDecision = (index: number): number => {
      let value = this.bias;
      for (let k = 0; k < n; k++) value += this.alpha[k] * y[k] * this.gramMatrix[k][index];
      return value;
    };

    // Sequential Minimal Optimization updates alpha pairs while preserving
    // sum(alpha_i * y_i) = 0 and 0 <= alpha_i <= C.
    for (let epoch = 0; epoch < epochs; epoch++) {
      let changed = 0;
      for (let i = 0; i < n; i++) {
        const errorI = trainingDecision(i) - y[i];
        const violatesKkt =
          (y[i] * errorI < -tolerance && this.alpha[i] < this.C - epsilon) ||
          (y[i] * errorI > tolerance && this.alpha[i] > epsilon);
        if (!violatesKkt) continue;

        let j = -1;
        let errorJ = 0;
        let maxDifference = -1;
        for (let candidate = 0; candidate < n; candidate++) {
          if (candidate === i) continue;
          const candidateError = trainingDecision(candidate) - y[candidate];
          const difference = Math.abs(errorI - candidateError);
          if (difference > maxDifference) {
            maxDifference = difference;
            j = candidate;
            errorJ = candidateError;
          }
        }
        if (j < 0) continue;

        const alphaI = this.alpha[i];
        const alphaJ = this.alpha[j];
        let lower: number;
        let upper: number;
        if (y[i] !== y[j]) {
          lower = Math.max(0, alphaJ - alphaI);
          upper = Math.min(this.C, this.C + alphaJ - alphaI);
        } else {
          lower = Math.max(0, alphaI + alphaJ - this.C);
          upper = Math.min(this.C, alphaI + alphaJ);
        }
        if (upper - lower < epsilon) continue;

        const kii = this.gramMatrix[i][i];
        const kjj = this.gramMatrix[j][j];
        const kij = this.gramMatrix[i][j];
        const eta = 2 * kij - kii - kjj;
        let nextAlphaJ: number;
        if (eta < -epsilon) {
          nextAlphaJ = alphaJ - y[j] * (errorI - errorJ) / eta;
          nextAlphaJ = Math.max(lower, Math.min(upper, nextAlphaJ));
        } else {
          // Zero/positive curvature still has feasible endpoint candidates.
          // Evaluate the dual objective at both bounds instead of skipping the pair.
          const sign = y[i] * y[j];
          const gradientI = trainingDecision(i) - this.bias;
          const gradientJ = trainingDecision(j) - this.bias;
          const dualObjectiveDelta = (candidateAlphaJ: number): number => {
            const deltaJ = candidateAlphaJ - alphaJ;
            const deltaI = sign * (alphaJ - candidateAlphaJ);
            return deltaI + deltaJ
              - deltaI * y[i] * gradientI
              - deltaJ * y[j] * gradientJ
              - 0.5 * (
                deltaI * deltaI * kii +
                2 * deltaI * deltaJ * sign * kij +
                deltaJ * deltaJ * kjj
              );
          };
          const lowerObjective = dualObjectiveDelta(lower);
          const upperObjective = dualObjectiveDelta(upper);
          if (lowerObjective > upperObjective + epsilon) nextAlphaJ = lower;
          else if (upperObjective > lowerObjective + epsilon) nextAlphaJ = upper;
          else nextAlphaJ = alphaJ;
        }
        if (Math.abs(nextAlphaJ - alphaJ) < epsilon * (nextAlphaJ + alphaJ + epsilon)) continue;

        const nextAlphaI = alphaI + y[i] * y[j] * (alphaJ - nextAlphaJ);
        const deltaI = nextAlphaI - alphaI;
        const deltaJ = nextAlphaJ - alphaJ;
        const b1 = this.bias - errorI - y[i] * deltaI * kii - y[j] * deltaJ * kij;
        const b2 = this.bias - errorJ - y[i] * deltaI * kij - y[j] * deltaJ * kjj;

        this.alpha[i] = nextAlphaI;
        this.alpha[j] = nextAlphaJ;
        if (nextAlphaI > epsilon && nextAlphaI < this.C - epsilon) this.bias = b1;
        else if (nextAlphaJ > epsilon && nextAlphaJ < this.C - epsilon) this.bias = b2;
        else this.bias = (b1 + b2) / 2;
        changed++;
      }
      if (changed === 0) break;
    }

    const supportVectorCount = this.alpha.filter((value) => value > epsilon).length;
    let correct = 0;
    for (let i = 0; i < n; i++) {
      const decision = trainingDecision(i);
      const predicted = Math.abs(decision) <= epsilon
        ? (this.tieBreakLabel === 1 ? 1 : -1)
        : decision > 0 ? 1 : -1;
      if (predicted === y[i]) correct++;
    }

    return {
      accuracy: (correct / n) * 100,
      accuracyScope: "TRAINING_RESUBSTITUTION",
      supportVectorCount,
      quantumKernelRank: this.estimateMatrixRank(this.gramMatrix),
    };
  }

  /**
   * Continuous decision value: f(x) = sum_i alpha_i y_i K(x_i, x) + b
   */
  decisionFunction(x: number[]): number {
    if (this.trainSamples.length === 0 || this.alpha.length !== this.trainSamples.length) {
      throw new Error("QSVM must be trained before evaluating a decision function.");
    }
    if (!Array.isArray(x) || x.length === 0 || x.some((value) => !Number.isFinite(value))) {
      throw new Error("QSVM prediction features must be a non-empty finite vector.");
    }
    let sum = this.bias;
    const y = this.trainSamples.map(s => (s.label === 1 ? 1 : -1));

    for (let i = 0; i < this.trainSamples.length; i++) {
      if (this.alpha[i] > 1e-4) {
        const kVal = this.computeKernel(this.trainSamples[i].features, x);
        sum += this.alpha[i] * y[i] * kVal;
      }
    }
    return sum;
  }

  predict(features: number[]): QuantumInferenceResult {
    const t0 = performance.now();
    const decisionVal = this.decisionFunction(features);
    const t1 = performance.now();

    const predictedClass = Math.abs(decisionVal) <= 1e-9
      ? this.tieBreakLabel
      : decisionVal > 0 ? 1 : 0;
    // Map decision value to pseudo-probability via sigmoid
    const prob = 1 / (1 + Math.exp(-Math.max(-10, Math.min(10, decisionVal * 2))));
    const confidence = predictedClass === 1 ? prob : 1 - prob;

    // Run feature map on target to extract state properties
    const circ = this.buildFeatureMapCircuit(features);
    const state = circ.execute();

    return {
      predictedClass,
      confidence: Math.round(confidence * 1000) / 1000,
      confidenceIsCalibrated: false,
      resultKind: "SIMULATION_DIAGNOSTIC",
      quantumExpectation: Math.round(decisionVal * 1000) / 1000,
      probabilities: state.getProbabilities().slice(0, 16),
      entanglementEntropy: state.getEntanglementEntropy(0),
      purity: state.getBlochCoordinates(0).purity,
      inferenceTimeMs: Math.round((t1 - t0) * 100) / 100,
    };
  }

  getGramMatrix(): number[][] {
    return this.gramMatrix;
  }

  getDualEqualityResidual(): number {
    return this.trainSamples.reduce((sum, sample, index) =>
      sum + this.alpha[index] * (sample.label === 1 ? 1 : -1), 0);
  }

  private estimateMatrixRank(matrix: number[][]): number {
    const n = matrix.length;
    if (n === 0) return 0;
    const work = matrix.map((row) => [...row]);
    let scale = 1;
    for (const row of work) {
      for (const value of row) {
        scale = Math.max(scale, Math.abs(value));
      }
    }
    const tolerance = scale * 1e-10;
    let rank = 0;
    for (let column = 0; column < n && rank < n; column++) {
      let pivot = rank;
      for (let row = rank + 1; row < n; row++) {
        if (Math.abs(work[row][column]) > Math.abs(work[pivot][column])) pivot = row;
      }
      if (Math.abs(work[pivot][column]) <= tolerance) continue;
      [work[rank], work[pivot]] = [work[pivot], work[rank]];
      const pivotValue = work[rank][column];
      for (let col = column; col < n; col++) work[rank][col] /= pivotValue;
      for (let row = 0; row < n; row++) {
        if (row === rank) continue;
        const factor = work[row][column];
        for (let col = column; col < n; col++) work[row][col] -= factor * work[rank][col];
      }
      rank++;
    }
    return rank;
  }
}
