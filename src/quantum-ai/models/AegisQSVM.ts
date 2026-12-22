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
  private C: number = 1.0; // Regularization parameter
  private gramMatrix: number[][] = [];

  constructor(numQubits: number = 4, C: number = 1.0) {
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 14) throw new Error("AegisQSVM requires an integer qubit count from 1 to 14.");
    if (!Number.isFinite(C) || C <= 0) throw new Error("SVM regularization C must be finite and greater than zero.");
    this.numQubits = numQubits;
    this.C = C;
  }

  /**
   * Build the second-order ZZ-Feature Map circuit:
   * U_Phi(x) = exp(i sum_j x_j Z_j + sum_{j<k} (pi - x_j)(pi - x_k) Z_j Z_k) H^{\otimes n}
   */
  buildFeatureMapCircuit(x: number[]): QuantumCircuit {
    this.validateFeatures(x);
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
    this.validateDataset(dataset);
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
    accuracy: number; supportVectorCount: number; quantumKernelRank: number; meanEntanglementEntropy: number; gradientNorm: number; loss: number;
  } {
    this.validateDataset(dataset);
    if (!Number.isInteger(epochs) || epochs < 1 || epochs > 10000) throw new Error("Training epochs must be an integer from 1 to 10000.");
    this.trainSamples = dataset.map(sample => ({ ...sample, features: [...sample.features] }));
    const n = dataset.length;
    this.computeGramMatrix(this.trainSamples);
    const y = this.trainSamples.map(sample => sample.label === 1 ? 1 : -1);
    this.alpha = new Array(n).fill(0);
    const learningRate = 0.05;
    let gradientNorm = 0;
    // Project each gradient step onto the box constraints and equality hyperplane.
    for (let epoch = 0; epoch < epochs; epoch++) {
      const candidate = new Array(n);
      for (let i = 0; i < n; i++) {
        let margin = 0;
        for (let j = 0; j < n; j++) margin += this.alpha[j] * y[j] * this.gramMatrix[i][j];
        candidate[i] = this.alpha[i] + learningRate * (1 - y[i] * margin);
      }
      const projected = this.projectDualVariables(candidate, y);
      gradientNorm = Math.sqrt(projected.reduce((sum, value, index) => sum + Math.pow(value - this.alpha[index], 2), 0));
      this.alpha = projected;
    }
    let biasSum = 0;
    let freeSupportCount = 0;
    for (let i = 0; i < n; i++) {
      if (this.alpha[i] > 1e-6 && this.alpha[i] < this.C - 1e-6) {
        let score = 0;
        for (let j = 0; j < n; j++) score += this.alpha[j] * y[j] * this.gramMatrix[i][j];
        biasSum += y[i] - score;
        freeSupportCount++;
      }
    }
    this.bias = freeSupportCount ? biasSum / freeSupportCount : 0;
    // This is resubstitution accuracy on the training set, not held-out performance.
    let correct = 0;
    for (let i = 0; i < n; i++) {
      const predicted = this.decisionFunction(this.trainSamples[i].features) >= 0 ? 1 : 0;
      if (predicted === this.trainSamples[i].label) correct++;
    }
    const meanEntanglementEntropy = this.trainSamples.reduce((sum, sample) => sum + this.buildFeatureMapCircuit(sample.features).execute().getEntanglementEntropy(0), 0) / n;
    let dualObjective = this.alpha.reduce((sum, value) => sum + value, 0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) dualObjective -= 0.5 * this.alpha[i] * this.alpha[j] * y[i] * y[j] * this.gramMatrix[i][j];
    return { accuracy: correct / n * 100, supportVectorCount: this.alpha.filter(value => value > 1e-6).length, quantumKernelRank: this.estimateMatrixRank(this.gramMatrix), meanEntanglementEntropy, gradientNorm, loss: -dualObjective };
  }

  private projectDualVariables(candidate: number[], labels: number[]): number[] {
    const constraint = (lambda: number): number => candidate.reduce((sum, value, index) => sum + labels[index] * Math.max(0, Math.min(this.C, value - lambda * labels[index])), 0);
    let low = -2 * this.C - Math.max(...candidate.map(Math.abs)) - 1;
    let high = 2 * this.C + Math.max(...candidate.map(Math.abs)) + 1;
    for (let iteration = 0; iteration < 100; iteration++) {
      const mid = (low + high) / 2;
      if (constraint(mid) > 0) low = mid; else high = mid;
    }
    const lambda = (low + high) / 2;
    return candidate.map((value, index) => Math.max(0, Math.min(this.C, value - lambda * labels[index])));
  }

  private validateFeatures(features: number[]): void {
    if (!Array.isArray(features) || features.length !== this.numQubits || features.some(value => !Number.isFinite(value))) {
      throw new Error(`Feature vectors must contain exactly ${this.numQubits} finite values.`);
    }
  }

  getDualVariables(): number[] {
    return [...this.alpha];
  }

  getDualConstraintResidual(): number {
    if (!this.trainSamples.length || this.alpha.length !== this.trainSamples.length) return 0;
    return this.alpha.reduce((sum, value, index) => sum + value * (this.trainSamples[index].label === 1 ? 1 : -1), 0);
  }

  private validateDataset(dataset: QuantumDatasetSample[]): void {
    if (!Array.isArray(dataset) || dataset.length < 2) throw new Error("QSVM training requires at least two samples.");
    if (!dataset.some(sample => sample?.label === 0) || !dataset.some(sample => sample?.label === 1)) throw new Error("QSVM training requires both binary classes 0 and 1.");
    for (const sample of dataset) {
      if (!sample || (sample.label !== 0 && sample.label !== 1)) throw new Error("Every QSVM sample must have a binary label (0 or 1).");
      this.validateFeatures(sample.features);
    }
  }
  /**
   * Continuous decision value: f(x) = sum_i alpha_i y_i K(x_i, x) + b
   */
  decisionFunction(x: number[]): number {
    this.validateFeatures(x);
    if (!this.trainSamples.length) throw new Error("QSVM must be trained before prediction.");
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

    const predictedClass = decisionVal >= 0 ? 1 : 0;
    // No calibration set is available; do not present an uncalibrated margin as probability.
    const confidence = 0.5;

    // Run feature map on target to extract state properties
    const circ = this.buildFeatureMapCircuit(features);
    const state = circ.execute();

    return {
      predictedClass,
      confidence: Math.round(confidence * 1000) / 1000,
      quantumExpectation: Math.round(decisionVal * 1000) / 1000,
      probabilities: state.getProbabilities().slice(0, 16),
      entanglementEntropy: state.getEntanglementEntropy(0),
      purity: state.getBlochCoordinates(0).purity,
      inferenceTimeMs: Math.round((t1 - t0) * 100) / 100,
      quantumAdvantageRatio: 0, // No quantum advantage has been measured.
    };
  }

  getGramMatrix(): number[][] {
    return this.gramMatrix;
  }

  private estimateMatrixRank(matrix: number[][]): number {
    const a = matrix.map(row => [...row]);
    const rows = a.length;
    const cols = rows ? a[0].length : 0;
    if (!rows || !cols) return 0;
    const scale = Math.max(1, ...a.flat().map(value => Math.abs(value)));
    const tolerance = Number.EPSILON * Math.max(rows, cols) * scale * 100;
    let rank = 0;
    for (let col = 0; col < cols && rank < rows; col++) {
      let pivot = rank;
      for (let row = rank + 1; row < rows; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
      if (Math.abs(a[pivot][col]) <= tolerance) continue;
      [a[rank], a[pivot]] = [a[pivot], a[rank]];
      const divisor = a[rank][col];
      for (let j = col; j < cols; j++) a[rank][j] /= divisor;
      for (let row = 0; row < rows; row++) {
        if (row === rank) continue;
        const factor = a[row][col];
        for (let j = col; j < cols; j++) a[row][j] -= factor * a[rank][j];
      }
      rank++;
    }
    return rank;
  }
}
