/**
 * Quantum AI Models Lab & Studio
 * Master Workspace hosting all 5 custom quantum AI models built from scratch.
 */

import React, { useState, useEffect, useRef } from "react";
import {
  Cpu,
  Zap,
  Activity,
  Award,
  Layers,
  Sparkles,
  Download,
  Copy,
  Check,
  FileCode,
  ShieldAlert,
  Compass,
  Sliders,
  Terminal,
  RefreshCw,
} from "lucide-react";
import { AegisVQC, EntanglementTopology } from "../models/AegisVQC";
import { AegisQSVM } from "../models/AegisQSVM";
import { AegisQRC } from "../models/AegisQRC";
import { AegisQGAN } from "../models/AegisQGAN";
import { AegisVQE } from "../models/AegisVQE";
import {
  QuantumModelId,
  QuantumModelDescriptor,
  TrainingEpochMetric,
  QuantumInferenceResult,
  QuantumBenchmarkRow,
} from "../models/types";
import { CYBER_SECURITY_DATASETS } from "../datasets/cyberSecurityDatasets";
import { CircuitExporter } from "../exporters/circuitExporter";
import { QuantumCircuitViewer } from "./QuantumCircuitViewer";
import { BlochSphereVisualizer } from "./BlochSphereVisualizer";
import { ModelTrainingPanel } from "./ModelTrainingPanel";
import { QuantumInferencePlayground } from "./QuantumInferencePlayground";
import { QuantumBenchmarkMatrix } from "./QuantumBenchmarkMatrix";
import { QuantumCircuit } from "../core/QuantumCircuit";

// 5 Custom Quantum AI Models Descriptors
export const QUANTUM_MODELS: QuantumModelDescriptor[] = [
  {
    id: "vqc",
    name: "AegisVQC",
    tagline: "Classical statevector VQC simulator",
    architecture: "Angle Embedding -> Variational Rotation Layers (Ry, Rz) -> Entanglement Ring (CNOT) -> Parameter Shift",
    quantumFeatureMap: "Angle & Phase State Preparation: |x⟩ = U(x)|0⟩",
    mathematicalFoundation: "Exact Quantum Analytic Gradients via Parameter-Shift Rule: ∂⟨H⟩/∂θ = [⟨H⟩(θ + π/2) - ⟨H⟩(θ - π/2)] / 2",
    cyberUseCases: [
      "Exploratory classification of labeled synthetic security telemetry",
      "Synthetic decapsulation-metadata classification study; no ML-KEM operations are performed",
      "Classical feature experiments on entropy-related telemetry",
    ],
    theoreticalAdvantage: "Statevector dimension grows as 2^N; no computational or cryptanalytic advantage has been demonstrated.",
    defaultQubits: 4,
    maxQubits: 8,
    defaultLayers: 2,
  },
  {
    id: "qsvm",
    name: "AegisQSVM",
    tagline: "Classical fidelity-kernel SVM prototype",
    architecture: "2nd-Order Pauli ZZ-Feature Map -> Quantum State Overlap Fidelity -> Dual SMO Convex Solver",
    quantumFeatureMap: "ZZ-Feature Map: U_Φ(x) = exp(i ∑ x_j Z_j + ∑ (π-x_j)(π-x_k) Z_j Z_k) H^⊗n",
    mathematicalFoundation: "Quantum Fidelity Kernel: K(x_i, x_j) = |⟨0^⊗n | U_Φ(x_j)† U_Φ(x_i) | 0^⊗n⟩|^2",
    cyberUseCases: [
      "Synthetic feature classification; no key-exchange integrity is verified",
      "Exploratory nonlinear classification on synthetic telemetry",
      "Proposed future test case; no hardware telemetry or tamper detection is connected",
    ],
    theoreticalAdvantage: "Fidelity-kernel simulation; classical hardness and advantage are not established.",
    defaultQubits: 4,
    maxQubits: 8,
    defaultLayers: 2,
  },
  {
    id: "qrc",
    name: "AegisQRC",
    tagline: "Classical reservoir statevector prototype",
    architecture: "Disordered Transverse-Field Ising Spin Glass -> Continuous Unitary Evolution -> Ridge Readout",
    quantumFeatureMap: "Unitary Time Evolution U(t) = exp(-iHt) with Disordered Spin Couplings J_ij Z_i Z_j",
    mathematicalFoundation: "Tikhonov-Regularized Closed-Form Readout: W_out = (S^T S + λ I)^(-1) S^T Y",
    cyberUseCases: [
      "Future research direction requiring measured side-channel traces",
      "Synthetic sequence experiments; no packet interception is implemented",
      "Future research direction requiring a physical photonic/QKD data source",
    ],
    theoreticalAdvantage: "Classical ridge-readout prototype; no O(1) complexity or training advantage is claimed.",
    defaultQubits: 4,
    maxQubits: 8,
    defaultLayers: 3,
  },
  {
    id: "qgan",
    name: "AegisQGAN",
    tagline: "Classical statevector GAN prototype",
    architecture: "Parameterized Quantum Generator G_θ -> Latent Superposition -> Classical-Quantum Discriminator",
    quantumFeatureMap: "Adversarial Lattice Perturbation Space: Δv = ⟨G_θ(z) | Z | G_θ(z)⟩",
    mathematicalFoundation: "Minimax Objective: min_θ max_ϕ E[log D_ϕ(x)] + E[log(1 - D_ϕ(G_θ(z)))]",
    cyberUseCases: [
      "Synthetic-data experiments only; no lattice attack or FIPS cryptographic operation",
      "Classical synthetic-noise generation prototype",
      "Exploratory evaluation on synthetic labeled data",
    ],
    theoreticalAdvantage: "No quantum distribution or advantage over classical generators has been demonstrated.",
    defaultQubits: 4,
    maxQubits: 8,
    defaultLayers: 2,
  },
  {
    id: "vqe",
    name: "AegisVQE (binary subset simulator)",
    tagline: "Classical statevector energy prototype for binary lattice subsets",
    architecture: "Row-vector Gram matrix B B^T -> Ising encoding of x∈{0,1}^n -> classical statevector ansatz",
    quantumFeatureMap: "Bounded binary subset objective: x^T (B B^T) x, x_i∈{0,1}; not general integer-coefficient SVP",
    mathematicalFoundation: "Variational expectation estimate for a bounded binary subset Hamiltonian; not a general integer-coefficient SVP solver",
    cyberUseCases: [
      "Small-dimensional binary subset objective experiments",
      "Mathematical comparison against exhaustive bounded classical search",
      "No cryptographic security-margin estimate is produced",
    ],
    theoreticalAdvantage: "No quantum adversary, SVP solution, or cryptanalytic capability is implemented.",
    defaultQubits: 4,
    maxQubits: 8,
    defaultLayers: 2,
  },
];

export const QuantumAiLab: React.FC = () => {
  const [selectedModelId, setSelectedModelId] = useState<QuantumModelId>("vqc");
  const [subTab, setSubTab] = useState<"overview" | "training" | "inference" | "benchmark" | "exporter">("overview");

  // Active Model Hyperparameters
  const [numQubits, setNumQubits] = useState<number>(4);
  const [layers, setLayers] = useState<number>(2);
  const [topology, setTopology] = useState<EntanglementTopology>("ring");
  const [learningRate, setLearningRate] = useState<number>(0.08);
  const [noiseRate, setNoiseRate] = useState<number>(0.0);

  // Model Instances
  const vqcRef = useRef<AegisVQC>(new AegisVQC({ numQubits, layers, topology, learningRate, noiseRate }));
  const qsvmRef = useRef<AegisQSVM>(new AegisQSVM(numQubits));
  const qrcRef = useRef<AegisQRC>(new AegisQRC(numQubits));
  const qganRef = useRef<AegisQGAN>(new AegisQGAN(numQubits, layers));
  const vqeRef = useRef<AegisVQE>(new AegisVQE(numQubits, layers));

  // Visualizer Selected Qubit for Bloch Sphere
  const [selectedQubit, setSelectedQubit] = useState<number>(0);

  // Training States
  const [isTraining, setIsTraining] = useState<boolean>(false);
  const [currentEpoch, setCurrentEpoch] = useState<number>(0);
  const maxEpochs = 40;
  const [epochHistory, setEpochHistory] = useState<TrainingEpochMetric[]>([]);
  const trainingTimerRef = useRef<any>(null);

  // Export Modal Code
  const [exportedCodeType, setExportedCodeType] = useState<"qiskit" | "pennylane" | "json">("qiskit");
  const [copied, setCopied] = useState<boolean>(false);

  // Benchmark States
  const [isBenchmarking, setIsBenchmarking] = useState<boolean>(false);
  const [benchmarks, setBenchmarks] = useState<QuantumBenchmarkRow[]>([
    { modelId: "vqc", modelName: "AegisVQC (classical statevector)", measurementStatus: "SIMULATION_ONLY" },
    { modelId: "qsvm", modelName: "AegisQSVM (classical fidelity kernel)", measurementStatus: "SIMULATION_ONLY" },
    { modelId: "qrc", modelName: "AegisQRC (classical reservoir)", measurementStatus: "SIMULATION_ONLY" },
    { modelId: "qgan", modelName: "AegisQGAN (classical hybrid prototype)", measurementStatus: "SIMULATION_ONLY" },
    { modelId: "vqe", modelName: "AegisVQE (binary subset simulator)", measurementStatus: "SIMULATION_ONLY" },
  ]);

  // Active descriptor
  const activeDescriptor = QUANTUM_MODELS.find(m => m.id === selectedModelId)!;

  // Initialize or re-create model on hyperparameter change
  useEffect(() => {
    vqcRef.current = new AegisVQC({ numQubits, layers, topology, learningRate, noiseRate });
    qsvmRef.current = new AegisQSVM(numQubits);
    qrcRef.current = new AegisQRC(numQubits);
    qganRef.current = new AegisQGAN(numQubits, layers);
    vqeRef.current = new AegisVQE(numQubits, layers);

    // Initial baseline metric
    const initMetric: TrainingEpochMetric = {
      epoch: 0,
      loss: 0,
      entanglementEntropy: 0,
      status: "NOT_RUN",
    };
    setEpochHistory([initMetric]);
    setCurrentEpoch(0);
    setIsTraining(false);
  }, [selectedModelId, numQubits, layers, topology, learningRate, noiseRate]);

  // Current active circuit to render
  const getCurrentCircuit = (): QuantumCircuit => {
    const dummyFeatures = [1.2, 2.1, 0.8, 1.9];
    if (selectedModelId === "vqc") {
      return vqcRef.current.buildCircuit(dummyFeatures);
    } else if (selectedModelId === "qsvm") {
      return qsvmRef.current.buildFeatureMapCircuit(dummyFeatures);
    } else if (selectedModelId === "qrc") {
      return qrcRef.current.buildCircuit(dummyFeatures);
    } else if (selectedModelId === "qgan") {
      return qganRef.current.buildGeneratorCircuit();
    } else {
      return vqeRef.current.buildAnsatz();
    }
  };

  const activeCircuit = getCurrentCircuit();
  const activeState = activeCircuit.execute();
  const currentBloch = activeState.getBlochCoordinates(selectedQubit % numQubits);
  const currentEntropy = activeState.getEntanglementEntropy(selectedQubit % numQubits);

  // Step 1 training epoch
  const stepTrainingEpoch = () => {
    const dataset = CYBER_SECURITY_DATASETS[0].samples;
    const nextEpoch = currentEpoch + 1;

    let metric: TrainingEpochMetric;
    if (selectedModelId === "vqc") {
      metric = vqcRef.current.trainEpoch(dataset, nextEpoch);
    } else if (selectedModelId === "qsvm") {
      const res = qsvmRef.current.train(dataset, 5);
      const diagnostic = qsvmRef.current.predict(dataset[0].features);
      metric = {
        epoch: nextEpoch,
        loss: Math.max(0, 1 - res.accuracy / 100),
        accuracy: res.accuracy,
        accuracyScope: "TRAINING_RESUBSTITUTION",
        entanglementEntropy: diagnostic.entanglementEntropy,
        status: "SIMULATION",
      };
    } else if (selectedModelId === "qrc") {
      const res = qrcRef.current.train(dataset);
      const diagnostic = qrcRef.current.predict(dataset[0].features);
      metric = {
        epoch: nextEpoch,
        loss: Math.max(0, 1 - res.accuracy / 100),
        accuracy: res.accuracy,
        accuracyScope: "TRAINING_RESUBSTITUTION",
        entanglementEntropy: diagnostic.entanglementEntropy,
        status: "SIMULATION",
      };
    } else if (selectedModelId === "qgan") {
      const realSamples = dataset.map(s => s.features);
      metric = qganRef.current.trainEpoch(realSamples, nextEpoch);
    } else {
      metric = vqeRef.current.trainEpoch(nextEpoch);
    }

    metric = { ...metric, status: "SIMULATION" };
    setCurrentEpoch(nextEpoch);
    setEpochHistory(prev => [...prev.slice(-30), metric]);

    if (nextEpoch >= maxEpochs) {
      setIsTraining(false);
    }
  };

  // Training loop timer
  useEffect(() => {
    if (isTraining) {
      trainingTimerRef.current = setInterval(() => {
        stepTrainingEpoch();
      }, 350);
    } else {
      if (trainingTimerRef.current) clearInterval(trainingTimerRef.current);
    }
    return () => {
      if (trainingTimerRef.current) clearInterval(trainingTimerRef.current);
    };
  }, [isTraining, currentEpoch, selectedModelId]);

  // Run live inference on active model
  const handleRunInference = (features: number[], shots: number): QuantumInferenceResult => {
    if (selectedModelId === "vqc") {
      return vqcRef.current.predict(features, shots);
    } else if (selectedModelId === "qsvm") {
      return qsvmRef.current.predict(features);
    } else if (selectedModelId === "qrc") {
      return qrcRef.current.predict(features);
    } else if (selectedModelId === "qgan") {
      const inferenceStartedAt = performance.now();
      const gen = qganRef.current.generate();
      const dScore = qganRef.current.discriminator(features);
      return {
        predictedClass: dScore >= 0.5 ? 1 : 0,
        confidence: dScore >= 0.5 ? dScore : 1 - dScore,
        quantumExpectation: dScore * 2 - 1,
        probabilities: gen.state.getProbabilities().slice(0, 16),
        entanglementEntropy: gen.state.getEntanglementEntropy(0),
        purity: gen.state.getBlochCoordinates(0).purity,
        inferenceTimeMs: performance.now() - inferenceStartedAt,
        confidenceIsCalibrated: false,
        resultKind: "SIMULATION_DIAGNOSTIC",
      };
    } else {
      const startedAt = performance.now();
      const e = vqeRef.current.computeEnergy();
      const inferenceTimeMs = performance.now() - startedAt;
      return {
        predictedClass: 0,
        confidence: 0.5,
        quantumExpectation: e.energy,
        probabilities: e.state.getProbabilities().slice(0, 16),
        entanglementEntropy: e.state.getEntanglementEntropy(0),
        purity: e.state.getBlochCoordinates(0).purity,
        inferenceTimeMs,
        confidenceIsCalibrated: false,
        resultKind: "SIMULATION_DIAGNOSTIC",
      };
    }
  };

  // Benchmark execution is disabled: this project has no measured QPU or
  // validated cryptographic benchmark backend connected.
  const handleRunBenchmarkSweep = () => {
    setIsBenchmarking(false);
  };

  // Generate exported code
  const getExportedCode = () => {
    const circ = getCurrentCircuit();
    if (exportedCodeType === "qiskit") {
      return CircuitExporter.toQiskit(circ, activeDescriptor.name);
    } else if (exportedCodeType === "pennylane") {
      return CircuitExporter.toPennyLane(circ, activeDescriptor.name);
    } else {
      return CircuitExporter.toJson(circ);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(getExportedCode());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadCode = () => {
    const code = getExportedCode();
    const ext = exportedCodeType === "json" ? "json" : "py";
    const filename = `${activeDescriptor.name.toLowerCase()}_circuit.${ext}`;
    const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      {/* Top Banner & Model Selector Buttons */}
      <div className="border border-blue-500/20 bg-[#0a0f1d] p-5 rounded-xl shadow-2xl flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-white/5 pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#14f7ff]/10 border border-[#14f7ff]/40 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#14f7ff] animate-pulse" />
              </div>
              <h2 className="text-base font-mono font-bold text-white uppercase tracking-wider">
                Quantum Model Simulation Studio
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Educational classical statevector and hybrid simulations. No quantum processor, validated PQC provider, or demonstrated quantum advantage is connected.
            </p>
          </div>

          <div className="flex items-center gap-2 font-mono text-[10px]">
            <span className="bg-emerald-950/40 text-emerald-400 border border-emerald-800/40 py-1 px-3 rounded uppercase font-bold flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Classical Simulator: ACTIVE
            </span>
          </div>
        </div>

        {/* 5 Model Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3 font-mono">
          {QUANTUM_MODELS.map(m => {
            const isSelected = selectedModelId === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedModelId(m.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 group relative overflow-hidden ${
                  isSelected
                    ? "bg-blue-500/15 border-[#14f7ff] shadow-[0_0_15px_rgba(20,247,255,0.25)]"
                    : "bg-[#060a13] border-white/5 hover:border-white/15"
                }`}
              >
                {isSelected && (
                  <div className="absolute top-0 right-0 w-8 h-8 bg-gradient-to-bl from-[#14f7ff]/30 to-transparent pointer-events-none" />
                )}

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <span
                      className={`text-xs font-extrabold uppercase tracking-wider ${
                        isSelected ? "text-[#14f7ff]" : "text-white"
                      }`}
                    >
                      {m.name}
                    </span>
                    <Cpu className={`w-3.5 h-3.5 ${isSelected ? "text-[#14f7ff]" : "text-slate-500"}`} />
                  </div>
                  <p className="text-[10px] text-slate-400 line-clamp-2 leading-tight font-sans">
                    {m.tagline}
                  </p>
                </div>

                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[9px]">
                  <span className="text-slate-400 font-bold">{numQubits} Qubits</span>
                  <span className={`px-1.5 py-0.2 rounded font-bold uppercase ${
                    isSelected ? "bg-[#14f7ff]/20 text-[#14f7ff]" : "text-slate-400"
                  }`}>
                    {isSelected ? "Active" : "Select"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Model Spec & Mathematical Foundation Box */}
      <div className="border border-blue-500/20 bg-[#070b1a] rounded-xl p-4 font-mono text-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-lg">
        <div className="space-y-1 max-w-3xl">
          <div className="flex items-center gap-2">
            <span className="bg-[#14f7ff]/10 text-[#14f7ff] border border-[#14f7ff]/30 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
              {activeDescriptor.name} Spec
            </span>
            <span className="text-white font-bold">{activeDescriptor.tagline}</span>
          </div>
          <p className="text-[11px] text-slate-300 font-sans leading-relaxed">
            <b className="text-[#14f7ff] font-mono">Math Foundation: </b>
            {activeDescriptor.mathematicalFoundation}
          </p>
          <div className="flex flex-wrap gap-2 text-[10px] pt-1">
            <span className="text-slate-400">Applications:</span>
            {activeDescriptor.cyberUseCases.map((useCase, idx) => (
              <span
                key={idx}
                className="bg-blue-950/40 text-blue-300 border border-blue-800/40 px-2 py-0.5 rounded"
              >
                • {useCase}
              </span>
            ))}
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-2">
          <button
            onClick={() => setSubTab("exporter")}
            className="bg-[#14f7ff]/10 hover:bg-[#14f7ff]/20 border border-[#14f7ff]/40 text-[#14f7ff] py-1.5 px-3 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer font-bold text-[11px]"
          >
            <FileCode className="w-3.5 h-3.5" /> Export simulator code
          </button>
        </div>
      </div>

      {/* Workspace Sub Navigation Tabs */}
      <div className="flex bg-[#070b1a] border border-blue-500/20 rounded-xl p-1 font-mono text-xs select-none">
        <button
          onClick={() => setSubTab("overview")}
          className={`py-2 px-4 rounded-lg flex items-center gap-1.5 font-bold transition-all cursor-pointer ${
            subTab === "overview"
              ? "bg-blue-500/20 text-[#14f7ff] border border-[#14f7ff]/50 shadow-[0_0_10px_rgba(20,247,255,0.15)]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Compass className="w-3.5 h-3.5" /> Architecture & Quantum State
        </button>

        <button
          onClick={() => setSubTab("training")}
          className={`py-2 px-4 rounded-lg flex items-center gap-1.5 font-bold transition-all cursor-pointer ${
            subTab === "training"
              ? "bg-blue-500/20 text-[#14f7ff] border border-[#14f7ff]/50 shadow-[0_0_10px_rgba(20,247,255,0.15)]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Activity className="w-3.5 h-3.5" /> Live Training Studio
        </button>

        <button
          onClick={() => setSubTab("inference")}
          className={`py-2 px-4 rounded-lg flex items-center gap-1.5 font-bold transition-all cursor-pointer ${
            subTab === "inference"
              ? "bg-blue-500/20 text-[#14f7ff] border border-[#14f7ff]/50 shadow-[0_0_10px_rgba(20,247,255,0.15)]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Zap className="w-3.5 h-3.5" /> Threat Inference Playground
        </button>

        <button
          onClick={() => setSubTab("benchmark")}
          className={`py-2 px-4 rounded-lg flex items-center gap-1.5 font-bold transition-all cursor-pointer ${
            subTab === "benchmark"
              ? "bg-blue-500/20 text-[#14f7ff] border border-[#14f7ff]/50 shadow-[0_0_10px_rgba(20,247,255,0.15)]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Award className="w-3.5 h-3.5" /> 5-Model Benchmark Suite
        </button>

        <button
          onClick={() => setSubTab("exporter")}
          className={`py-2 px-4 rounded-lg flex items-center gap-1.5 font-bold transition-all cursor-pointer ${
            subTab === "exporter"
              ? "bg-blue-500/20 text-[#14f7ff] border border-[#14f7ff]/50 shadow-[0_0_10px_rgba(20,247,255,0.15)]"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <FileCode className="w-3.5 h-3.5" /> Hardware Exporter
        </button>
      </div>

      {/* Subtab Content: Overview (Circuit + Bloch Sphere) */}
      {subTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
          {/* Quantum Circuit Wire Diagram Viewer */}
          <div className="lg:col-span-8 flex flex-col gap-4">
            <QuantumCircuitViewer
              circuit={activeCircuit}
              title={`${activeDescriptor.name} Quantum Circuit Flow`}
            />

            {/* Circuit Theoretical Metrics Card */}
            <div className="bg-[#060a13] border border-blue-500/20 rounded-xl p-4 font-mono text-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <span className="text-[#14f7ff] font-bold block mb-1">
                  Unvalidated research hypothesis:
                </span>
                <p className="text-[11px] text-slate-300 font-sans leading-relaxed">
                  {activeDescriptor.theoreticalAdvantage}
                </p>
              </div>

              <div className="bg-[#0b1222] p-2.5 rounded-lg border border-white/5 text-right font-mono text-[10px] shrink-0">
                <span className="text-slate-400 block">Total State Vector Dim:</span>
                <span className="text-emerald-400 font-bold text-sm">
                  2^{numQubits} = {1 << numQubits} Complex Amplitudes
                </span>
              </div>
            </div>
          </div>

          {/* Interactive 3D Canvas Bloch Sphere Visualizer */}
          <div className="lg:col-span-4">
            <BlochSphereVisualizer
              coordinates={currentBloch}
              qubitIndex={selectedQubit % numQubits}
              totalQubits={numQubits}
              onSelectQubit={q => setSelectedQubit(q)}
              entropy={currentEntropy}
            />
          </div>
        </div>
      )}

      {/* Subtab Content: Training Studio */}
      {subTab === "training" && (
        <div className="animate-fade-in">
          <ModelTrainingPanel
            modelId={selectedModelId}
            isTraining={isTraining}
            onToggleTraining={() => setIsTraining(prev => !prev)}
            onStepEpoch={stepTrainingEpoch}
            onResetTraining={() => {
              setIsTraining(false);
              setCurrentEpoch(0);
              setEpochHistory([
                {
                  epoch: 0,
                  loss: 0.85,
                  status: "NOT_RUN",
                },
              ]);
            }}
            epochHistory={epochHistory}
            currentEpoch={currentEpoch}
            maxEpochs={maxEpochs}
            numQubits={numQubits}
            onChangeQubits={n => setNumQubits(n)}
            layers={layers}
            onChangeLayers={l => setLayers(l)}
            topology={topology}
            onChangeTopology={t => setTopology(t)}
            learningRate={learningRate}
            onChangeLearningRate={lr => setLearningRate(lr)}
            noiseRate={noiseRate}
            onChangeNoiseRate={nr => setNoiseRate(nr)}
          />
        </div>
      )}

      {/* Subtab Content: Threat Inference Playground */}
      {subTab === "inference" && (
        <div className="animate-fade-in">
          <QuantumInferencePlayground
            modelId={selectedModelId}
            onRunInference={handleRunInference}
          />
        </div>
      )}

      {/* Subtab Content: Benchmark Matrix */}
      {subTab === "benchmark" && (
        <div className="animate-fade-in">
          <QuantumBenchmarkMatrix
            benchmarks={benchmarks}
            activeModelId={selectedModelId}
            onSelectModel={id => setSelectedModelId(id)}
            onRunBenchmarkSweep={handleRunBenchmarkSweep}
            isBenchmarking={isBenchmarking}
          />
        </div>
      )}

      {/* Subtab Content: Exporter */}
      {subTab === "exporter" && (
        <div className="bg-[#060a13] border border-blue-500/20 rounded-xl p-5 flex flex-col justify-between gap-5 select-none shadow-2xl animate-fade-in">
          <div className="flex flex-wrap items-center justify-between border-b border-white/5 pb-3 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-[#14f7ff]" />
                <h3 className="font-mono text-sm font-bold text-white uppercase tracking-wider">
                  Simulator Python Exporter
                </h3>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Download or copy ready-to-run quantum scripts for IBM Quantum, Rigetti, or Xanadu hardware.
              </p>
            </div>

            {/* Target Framework Switcher */}
            <div className="flex items-center gap-2 font-mono text-xs">
              <button
                onClick={() => setExportedCodeType("qiskit")}
                className={`py-1.5 px-3 rounded-lg border font-bold cursor-pointer transition-all ${
                  exportedCodeType === "qiskit"
                    ? "bg-[#14f7ff]/20 text-[#14f7ff] border-[#14f7ff]/60"
                    : "bg-[#0b1222] text-slate-400 border-white/5 hover:text-white"
                }`}
              >
                IBM Qiskit
              </button>

              <button
                onClick={() => setExportedCodeType("pennylane")}
                className={`py-1.5 px-3 rounded-lg border font-bold cursor-pointer transition-all ${
                  exportedCodeType === "pennylane"
                    ? "bg-[#14f7ff]/20 text-[#14f7ff] border-[#14f7ff]/60"
                    : "bg-[#0b1222] text-slate-400 border-white/5 hover:text-white"
                }`}
              >
                Xanadu PennyLane
              </button>

              <button
                onClick={() => setExportedCodeType("json")}
                className={`py-1.5 px-3 rounded-lg border font-bold cursor-pointer transition-all ${
                  exportedCodeType === "json"
                    ? "bg-[#14f7ff]/20 text-[#14f7ff] border-[#14f7ff]/60"
                    : "bg-[#0b1222] text-slate-400 border-white/5 hover:text-white"
                }`}
              >
                Raw JSON Schema
              </button>
            </div>
          </div>

          {/* Code Viewer Area */}
          <div className="relative border border-white/10 rounded-lg overflow-hidden bg-[#020617] p-4 font-mono text-xs">
            <div className="flex justify-between items-center border-b border-white/5 pb-2 mb-3 text-[10px] text-slate-400">
              <span>{activeDescriptor.name} Export - {exportedCodeType.toUpperCase()} Target</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyCode}
                  className="py-1 px-2.5 rounded bg-blue-500/20 text-[#14f7ff] hover:bg-blue-500/30 flex items-center gap-1 font-bold cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Code
                    </>
                  )}
                </button>
                <button
                  onClick={handleDownloadCode}
                  className="py-1 px-2.5 rounded bg-[#0b1222] text-white hover:text-[#14f7ff] border border-white/10 flex items-center gap-1 font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>

            <pre className="max-h-96 overflow-y-auto custom-scrollbar text-slate-300 leading-relaxed font-mono">
              {getExportedCode()}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
