/**
 * AegisQGAN: Quantum Generative Adversarial Network for PQC Stress-Testing
 * Quantum Generator produces synthetic quantum noise & lattice perturbation vectors,
 * while the Discriminator evaluates adversarial evasion potential in Post-Quantum Cryptography.
 */

import { QuantumCircuit } from "../core/QuantumCircuit";
import { QuantumState } from "../core/QuantumState";
import { TrainingEpochMetric } from "./types";

export class AegisQGAN {
  readonly numQubits: number;
  readonly layers: number;

  // Generator parameters (quantum circuit rotations)
  genParams: number[];
  // Discriminator parameters (weights and bias)
  discWeights: number[];
  discBias: number;

  private lrGen: number = 0.05;
  private lrDisc: number = 0.05;

  constructor(numQubits: number = 4, layers: number = 2) {
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 14) throw new Error("QGAN qubit count must be an integer from 1 to 14.");
    if (!Number.isInteger(layers) || layers < 1 || layers > 32) throw new Error("QGAN layer count must be an integer from 1 to 32.");
    this.numQubits = numQubits;
    this.layers = layers;

    // Generator has 2 rotation parameters per qubit per layer
    const totalGenParams = layers * numQubits * 2;
    this.genParams = Array.from({ length: totalGenParams }, (_, index) => Math.sin((index + 1) * 0.754877666) * Math.PI / 2);

    // Discriminator takes numQubits expectation features
    this.discWeights = Array.from({ length: numQubits }, (_, index) => Math.cos((index + 1) * 0.569840291) * 0.25);
    this.discBias = 0;
  }

  /**
   * Build Quantum Generator Circuit:
   * Maps |0...0> -> H^n -> [Ry(theta) -> Rz(phi) -> CNOT-ring]^L
   */
  buildGeneratorCircuit(params: number[] = this.genParams): QuantumCircuit {
    if (!Array.isArray(params) || params.length !== this.genParams.length || params.some(value => !Number.isFinite(value))) throw new Error("QGAN generator parameters are invalid.");
    const circuit = new QuantumCircuit(this.numQubits);

    // Latent quantum superposition
    for (let q = 0; q < this.numQubits; q++) {
      circuit.h(q);
    }

    let pIdx = 0;
    for (let l = 0; l < this.layers; l++) {
      for (let q = 0; q < this.numQubits; q++) {
        circuit.ry(q, params[pIdx++]);
        circuit.rz(q, params[pIdx++]);
      }
      if (this.numQubits > 1) {
        for (let q = 0; q < this.numQubits; q++) circuit.cnot(q, (q + 1) % this.numQubits);
      }
    }

    return circuit;
  }

  /**
   * Generate synthetic quantum noise / perturbation vector from Generator:
   * Extracts Pauli Z expectations from generated quantum state
   */
  generate(params: number[] = this.genParams): {
    syntheticVector: number[];
    state: QuantumState;
  } {
    const circ = this.buildGeneratorCircuit(params);
    const state = circ.execute();

    const vector: number[] = [];
    for (let q = 0; q < this.numQubits; q++) {
      // Scale Pauli Z expectation [-1, 1] to normalized perturbation in [-pi, pi]
      vector.push(state.expectationPauliZ(q) * Math.PI);
    }

    return { syntheticVector: vector, state };
  }

  /**
   * Discriminator forward evaluation: D(x) in [0, 1]
   */
  discriminator(x: number[]): number {
    this.validateFeatures(x);
    let logit = this.discBias;
    for (let i = 0; i < this.numQubits; i++) {
      const val = (x[i]) / Math.PI; // normalize to [-1, 1]
      logit += val * this.discWeights[i];
    }
    return 1 / (1 + Math.exp(-Math.max(-10, Math.min(10, logit))));
  }

  /**
   * Train one adversarial epoch against caller-provided reference vectors; their provenance is external.
   */
  trainEpoch(realSamples: number[][], epochNum: number): TrainingEpochMetric {
    if (!Number.isInteger(epochNum) || epochNum < 1) throw new Error("Epoch number must be a positive integer.");
    if (!Array.isArray(realSamples) || realSamples.length === 0) throw new Error("QGAN training requires at least one reference sample.");
    realSamples.forEach(sample => this.validateFeatures(sample));
    let dLossTotal = 0;
    let gLossTotal = 0;
    let entropyTotal = 0;
    let discriminatorCorrect = 0;
    let gradientNormSq = 0;
    for (const realVec of realSamples) {
      const dReal = this.discriminator(realVec);
      const dRealLoss = -Math.log(Math.max(1e-7, dReal));
      const { syntheticVector, state } = this.generate();
      entropyTotal += state.getEntanglementEntropy(0);
      const dFake = this.discriminator(syntheticVector);
      const dFakeLoss = -Math.log(Math.max(1e-7, 1 - dFake));
      dLossTotal += (dRealLoss + dFakeLoss) / 2;
      discriminatorCorrect += (dReal >= 0.5 ? 1 : 0) + (dFake < 0.5 ? 1 : 0);
      const gradReal = 1 - dReal;
      const gradFake = -dFake;
      for (let i = 0; i < this.numQubits; i++) {
        const xReal = realVec[i] / Math.PI;
        const xFake = syntheticVector[i] / Math.PI;
        const dw = 0.5 * (gradReal * xReal + gradFake * xFake);
        this.discWeights[i] += this.lrDisc * dw;
        gradientNormSq += dw * dw;
      }
      const biasGradient = 0.5 * (gradReal + gradFake);
      this.discBias += this.lrDisc * biasGradient;
      gradientNormSq += biasGradient * biasGradient;
      const dFakeAfter = this.discriminator(syntheticVector);
      gLossTotal += -Math.log(Math.max(1e-7, dFakeAfter));
      // Evaluate all generator derivatives from one immutable parameter snapshot.
      const original = [...this.genParams];
      const generatorGradients = original.map((value, index) => {
        const plus = [...original]; plus[index] = value + Math.PI / 2;
        const minus = [...original]; minus[index] = value - Math.PI / 2;
        const dPlus = this.discriminator(this.generate(plus).syntheticVector);
        const dMinus = this.discriminator(this.generate(minus).syntheticVector);
        return -(dPlus - dMinus) / (2 * Math.max(1e-5, dFakeAfter));
      });
      this.genParams = original.map((value, index) => {
        const gradient = Math.max(-1, Math.min(1, generatorGradients[index]));
        gradientNormSq += gradient * gradient;
        return value - this.lrGen * gradient;
      });
    }
    const n = realSamples.length;
    return {
      epoch: epochNum,
      loss: (dLossTotal + gLossTotal) / (2 * n),
      accuracy: discriminatorCorrect / (2 * n) * 100, // Paired real/fake discriminator accuracy, not threat-detection accuracy.
      entanglementEntropy: entropyTotal / n,
      gradientNorm: Math.sqrt(gradientNormSq),
    };
  }

  private validateFeatures(features: number[]): void {
    if (!Array.isArray(features) || features.length !== this.numQubits || features.some(value => !Number.isFinite(value))) throw new Error("QGAN vectors must contain exactly " + this.numQubits + " finite values.");
  }
}
