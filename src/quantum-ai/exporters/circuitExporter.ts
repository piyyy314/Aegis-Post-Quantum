/**
 * Quantum Circuit & AI Model Exporter
 * Generates validated Python source for local Qiskit Aer and PennyLane simulators.
 * Hardware execution requires a separate provider, transpilation, credentials, and job submission.
 */

import { QuantumCircuit } from "../core/QuantumCircuit";

export class CircuitExporter {
  /**
   * Export circuit to IBM Qiskit (Python)
   */
  static toQiskit(circuit: QuantumCircuit, circuitName: string = "aegis_quantum_circuit"): string {
    this.validateCircuit(circuit);
    const safeCircuitName = this.validateIdentifier(circuitName, "circuit name");
    const lines: string[] = [
      `# ==============================================================================`,
      `# Aegis Quantum Defense Suite - Autonomous Quantum AI Model Exporter`,
      `# Generated as Qiskit source; execution below uses a local Aer simulator`,
      `# ==============================================================================`,
      `from qiskit import QuantumCircuit, transpile`,
      `from qiskit_aer import AerSimulator`,
      `import numpy as np`,
      ``,
      `# Initialize ${circuit.numQubits}-Qubit Quantum Register`,
      `qc = QuantumCircuit(${circuit.numQubits}, ${circuit.numQubits}, name="${safeCircuitName}")`,
      ``,
    ];

    for (const inst of circuit.instructions) {
      const val = inst.paramValue ?? (inst.paramName ? circuit.parameters.get(inst.paramName) ?? 0 : 0);
      const valStr = val.toFixed(4);

      switch (inst.type) {
        case "H":
          lines.push(`qc.h(${inst.targets[0]})`);
          break;
        case "X":
          lines.push(`qc.x(${inst.targets[0]})`);
          break;
        case "Y":
          lines.push(`qc.y(${inst.targets[0]})`);
          break;
        case "Z":
          lines.push(`qc.z(${inst.targets[0]})`);
          break;
        case "S":
          lines.push(`qc.s(${inst.targets[0]})`);
          break;
        case "T":
          lines.push(`qc.t(${inst.targets[0]})`);
          break;
        case "Rx":
          lines.push(`qc.rx(${valStr}, ${inst.targets[0]})`);
          break;
        case "Ry":
          lines.push(`qc.ry(${valStr}, ${inst.targets[0]})`);
          break;
        case "Rz":
          lines.push(`qc.rz(${valStr}, ${inst.targets[0]})`);
          break;
        case "Phase":
          lines.push(`qc.p(${valStr}, ${inst.targets[0]})`);
          break;
        case "SWAP":
          lines.push(`qc.swap(${inst.targets[0]}, ${inst.targets[1]})`);
          break;
        case "CNOT":
          lines.push(`qc.cx(${inst.controls![0]}, ${inst.targets[0]})`);
          break;
        case "CZ":
          lines.push(`qc.cz(${inst.controls![0]}, ${inst.targets[0]})`);
          break;
        case "CRy":
          lines.push(`qc.cry(${valStr}, ${inst.controls![0]}, ${inst.targets[0]})`);
          break;
        default:
          throw new Error(`Unsupported Qiskit gate: ${String(inst.type)}`);
      }
    }

    lines.push(
      ``,
      `# Measure all qubits into classical registers`,
      `qc.measure(range(${circuit.numQubits}), range(${circuit.numQubits}))`,
      ``,
      `# Transpile & Execute on Aer Quantum Simulator`,
      `simulator = AerSimulator()`,
      `compiled_circuit = transpile(qc, simulator)`,
      `job = simulator.run(compiled_circuit, shots=1024)`,
      `result = job.result()`,
      `counts = result.get_counts(qc)`,
      `print("[+] Aegis local Aer simulator measurement histogram:", counts)`
    );

    return lines.join("\n");
  }

  /**
   * Export circuit to Xanadu PennyLane (Python)
   */
  static toPennyLane(circuit: QuantumCircuit, modelName: string = "Aegis_QNN"): string {
    this.validateCircuit(circuit);
    const safeModelName = this.validateIdentifier(modelName.toLowerCase(), "model name");
    const lines: string[] = [
      `# ==============================================================================`,
      `# Aegis Quantum Defense Suite - PennyLane circuit export`,
      `# Uses default.qubit classical simulation; this does not submit a hardware job.`,
      `# ==============================================================================`,
      `import pennylane as qml`,
      `from pennylane import numpy as np`,
      ``,
      `dev = qml.device("default.qubit", wires=${circuit.numQubits})`,
      ``,
      `@qml.qnode(dev)`,
      `def ${safeModelName}_circuit(params, features):`,
    ];

    lines.push(`    # Quantum Circuit Execution Flow`);
    for (const inst of circuit.instructions) {
      const val = inst.paramValue ?? (inst.paramName ? circuit.parameters.get(inst.paramName) ?? 0 : 0);
      const valStr = val.toFixed(4);

      switch (inst.type) {
        case "H":
          lines.push(`    qml.Hadamard(wires=${inst.targets[0]})`);
          break;
        case "X":
          lines.push(`    qml.PauliX(wires=${inst.targets[0]})`);
          break;
        case "Y":
          lines.push(`    qml.PauliY(wires=${inst.targets[0]})`);
          break;
        case "Z":
          lines.push(`    qml.PauliZ(wires=${inst.targets[0]})`);
          break;
        case "S":
          lines.push(`    qml.S(wires=${inst.targets[0]})`);
          break;
        case "T":
          lines.push(`    qml.T(wires=${inst.targets[0]})`);
          break;
        case "Rx":
          lines.push(`    qml.RX(${valStr}, wires=${inst.targets[0]})`);
          break;
        case "Ry":
          lines.push(`    qml.RY(${valStr}, wires=${inst.targets[0]})`);
          break;
        case "Rz":
          lines.push(`    qml.RZ(${valStr}, wires=${inst.targets[0]})`);
          break;
        case "Phase":
          lines.push(`    qml.PhaseShift(${valStr}, wires=${inst.targets[0]})`);
          break;
        case "CRy":
          lines.push(`    qml.CRY(${valStr}, wires=[${inst.controls![0]}, ${inst.targets[0]}])`);
          break;
        case "SWAP":
          lines.push(`    qml.SWAP(wires=[${inst.targets[0]}, ${inst.targets[1]}])`);
          break;
        case "CNOT":
          lines.push(`    qml.CNOT(wires=[${inst.controls![0]}, ${inst.targets[0]}])`);
          break;
        case "CZ":
          lines.push(`    qml.CZ(wires=[${inst.controls![0]}, ${inst.targets[0]}])`);
          break;
        default:
          throw new Error(`Unsupported PennyLane gate: ${String(inst.type)}`);
      }
    }

    lines.push(
      `    # Readout Expectation Values of Pauli-Z across all qubits`,
      `    return [qml.expval(qml.PauliZ(i)) for i in range(${circuit.numQubits})]`,
      ``,
      `if __name__ == "__main__":`,
      `    print("[+] Aegis PennyLane QNode initialized with ${circuit.numQubits} wires.")`
    );

    return lines.join("\n");
  }

  /**
   * Export circuit to Raw JSON schema
   */
  static toJson(circuit: QuantumCircuit): string {
    this.validateCircuit(circuit);
    const payload = {
      generator: "Aegis Quantum Defense Suite",
      formatVersion: "1.0",
      numQubits: circuit.numQubits,
      metrics: circuit.getMetrics(),
      parameters: Object.fromEntries(circuit.parameters.entries()),
      instructions: circuit.instructions,
    };
    return JSON.stringify(payload, null, 2);
  }
  private static validateIdentifier(value: string, label: string): string {
    const reserved = new Set(["class", "def", "return", "import", "from", "for", "while", "if", "else", "lambda", "pass", "global", "nonlocal", "try", "except", "finally", "with", "as", "assert", "break", "continue", "del", "elif", "raise", "yield", "async", "await", "True", "False", "None"]);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value) || reserved.has(value)) throw new Error("Invalid Python-safe " + label + ".");
    return value;
  }
  private static validateCircuit(circuit: QuantumCircuit): void {
    if (!circuit || !Number.isInteger(circuit.numQubits) || circuit.numQubits < 1) throw new Error("A valid quantum circuit is required for export.");
    const supported = new Set(["H", "X", "Y", "Z", "S", "T", "Rx", "Ry", "Rz", "Phase", "CNOT", "CZ", "SWAP", "CRy"]);
    for (const inst of circuit.instructions) {
      if (!supported.has(inst.type)) throw new Error("Unsupported circuit instruction: " + String(inst.type));
      if (!Array.isArray(inst.targets) || inst.targets.length < 1 || inst.targets.some(target => !Number.isInteger(target) || target < 0 || target >= circuit.numQubits)) throw new Error("Invalid target index in circuit instruction " + inst.id + ".");
      if (inst.type === "SWAP" && (inst.targets.length !== 2 || inst.targets[0] === inst.targets[1])) throw new Error("SWAP requires two distinct targets: " + inst.id + ".");
      if (inst.type !== "SWAP" && inst.targets.length !== 1) throw new Error("Single-target gates require exactly one target: " + inst.id + ".");
      const controlled = inst.type === "CNOT" || inst.type === "CZ" || inst.type === "CRy";
      if (controlled && (!inst.controls || inst.controls.length !== 1 || !Number.isInteger(inst.controls[0]) || inst.controls[0] < 0 || inst.controls[0] >= circuit.numQubits || inst.controls[0] === inst.targets[0])) throw new Error("Invalid control index in circuit instruction " + inst.id + ".");
      if (!controlled && inst.controls && inst.controls.length) throw new Error("Unexpected control qubits in circuit instruction " + inst.id + ".");
      if ((inst.paramValue !== undefined && !Number.isFinite(inst.paramValue)) || (inst.paramName !== undefined && (!circuit.parameters.has(inst.paramName) || !Number.isFinite(circuit.parameters.get(inst.paramName))))) throw new Error("Unresolved or non-finite parameter in circuit instruction " + inst.id + ".");
    }
  }
}
