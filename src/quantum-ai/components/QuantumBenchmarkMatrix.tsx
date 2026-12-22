/**
 * Educational classical-simulator inventory. No quantum hardware or validated
 * cryptanalysis benchmark is connected to this view.
 */

import React from "react";
import { Award, CheckCircle2, Cpu, Zap, Activity, ShieldAlert, Layers } from "lucide-react";
import { QuantumBenchmarkRow, QuantumModelId } from "../models/types";

interface QuantumBenchmarkMatrixProps {
  benchmarks: QuantumBenchmarkRow[];
  onSelectModel: (id: QuantumModelId) => void;
  activeModelId: QuantumModelId;
  onRunBenchmarkSweep: () => void;
  isBenchmarking: boolean;
}

export const QuantumBenchmarkMatrix: React.FC<QuantumBenchmarkMatrixProps> = ({
  benchmarks,
  onSelectModel,
  activeModelId,
  onRunBenchmarkSweep,
  isBenchmarking,
}) => {
  return (
    <div className="bg-[#060a13] border border-blue-500/20 rounded-xl p-5 flex flex-col justify-between gap-5 select-none shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between border-b border-white/5 pb-3 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#14f7ff]" />
            <h3 className="font-mono text-sm font-bold text-white uppercase tracking-wider">
              Quantum Model Simulation Inventory
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Classical statevector simulations only. No measured accuracy, hardware execution, or cryptanalysis validation is available.
          </p>
        </div>

        <button
          onClick={onRunBenchmarkSweep}
          disabled={true}
          className="bg-[#14f7ff]/15 hover:bg-[#14f7ff]/25 border border-[#14f7ff]/50 text-[#14f7ff] font-mono text-xs py-1.5 px-3.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 font-bold"
        >
          {isBenchmarking ? (
            <>
              <Activity className="w-3.5 h-3.5 animate-spin" /> Benchmarking 5 Models...
            </>
          ) : (
            <>
              <Zap className="w-3.5 h-3.5" /> Benchmark unavailable
            </>
          )}
        </button>
      </div>

      {/* Comparative Table */}
      <div className="overflow-x-auto custom-scrollbar border border-white/5 rounded-lg bg-[#020617]/90 font-mono text-xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-white/10 bg-[#070b1a] text-slate-400 text-[10px] uppercase">
              <th className="p-3">Model Architecture</th>
              <th className="p-3">Measured Accuracy</th>
              <th className="p-3">Circuit Depth</th>
              <th className="p-3">Parameters</th>
              <th className="p-3">Entropy</th>
              <th className="p-3">Evidence Status</th>
              <th className="p-3">Cryptanalysis Validation</th>
              <th className="p-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5 text-[11px]">
            {benchmarks.map(row => {
              const isActive = activeModelId === row.modelId;
              return (
                <tr
                  key={row.modelId}
                  className={`transition-colors ${
                    isActive ? "bg-blue-500/10" : "hover:bg-white/[0.02]"
                  }`}
                >
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#14f7ff]" />
                      <span className="font-bold text-white">{row.modelName}</span>
                      {isActive && (
                        <span className="text-[9px] bg-[#14f7ff]/20 text-[#14f7ff] px-1.5 py-0.2 rounded font-bold">
                          ACTIVE
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="p-3 text-amber-300">{row.accuracy === undefined ? "NOT MEASURED" : `${row.accuracy.toFixed(1)}%`}</td>
                  <td className="p-3 text-slate-300">{row.circuitDepth === undefined ? "N/A" : `${row.circuitDepth} layers`}</td>
                  <td className="p-3 text-slate-300">{row.parameterCount === undefined ? "N/A" : `${row.parameterCount} params`}</td>
                  <td className="p-3 text-purple-300">{row.meanEntanglementEntropy === undefined ? "NOT MEASURED" : `${row.meanEntanglementEntropy.toFixed(3)} bits`}</td>
                  <td className="p-3 text-amber-300">{row.measurementStatus}</td>
                  <td className="p-3 text-slate-300 text-[10px]">{row.cryptanalysisResistance || "NOT ASSESSED"}</td>

                  <td className="p-3 text-right">
                    <button
                      onClick={() => onSelectModel(row.modelId)}
                      className={`text-[10px] px-2.5 py-1 rounded border transition-all cursor-pointer font-bold ${
                        isActive
                          ? "bg-[#14f7ff] text-black border-[#14f7ff]"
                          : "bg-transparent text-slate-300 border-white/10 hover:border-[#14f7ff]/50 hover:text-white"
                      }`}
                    >
                      {isActive ? "Selected" : "Switch Model"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Model Architecture Explanations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-[10.5px]">
        <div className="bg-[#030712] p-3 rounded-lg border border-white/5 space-y-1">
          <span className="text-[#14f7ff] font-bold block uppercase text-[10px]">
Classical Statevector Space
          </span>
          <p className="text-slate-400 leading-relaxed font-sans text-xs">
            The simulator stores 2^N complex amplitudes in classical memory. This is a classical numerical simulation, not a QPU execution or demonstrated quantum speedup.
          </p>
        </div>

        <div className="bg-[#030712] p-3 rounded-lg border border-white/5 space-y-1">
          <span className="text-emerald-400 font-bold block uppercase text-[10px]">
Gradient Calculation
          </span>
          <p className="text-slate-400 leading-relaxed font-sans text-xs">
            Parameter-shift calculations are evaluated by the local statevector simulator. Their output does not establish hardware performance or model generalization.
          </p>
        </div>

        <div className="bg-[#030712] p-3 rounded-lg border border-white/5 space-y-1">
          <span className="text-purple-400 font-bold block uppercase text-[10px]">
Correlation Diagnostics
          </span>
          <p className="text-slate-400 leading-relaxed font-sans text-xs">
            Entropy and correlation values describe simulated states. They are not validated security controls and do not demonstrate detection of real attacks.
          </p>
        </div>
      </div>
    </div>
  );
};
