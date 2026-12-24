/**
 * Aegis Cyber Suite Type Declarations
 */

export interface AlgorithmInfo {
  id: string;
  name: string;
  type: "KEM" | "Signature" | "Symmetric";
  description: string;
  nistLevel: number;
  pubKeySize: string;
  privKeySize: string;
  estimatedStrength: string;
}

export interface GeneratedKey {
  id: string;
  algorithmName: string;
  algorithmType: string;
  timestamp: string;
  publicKeyHex: string;
  privateKeyHex: string;
  keySizeBits: number;
  entropyBits: number;
  nistLevel: number;
  generationSpeedMs: number;
  estimatedLifetime: string;
  quantumCrackResistance: string; // e.g. "Extreme (> 2^128 operations)"
}

export type ThreatScenarioType = 
  | "ZERO_DAY"
  | "APT_INTRUSION"
  | "INSIDER_THREAT"
  | "QUANTUM_DECRYPTION"
  | "API_FUZZ_ATTACK";

export interface LogEntry {
  id: string;
  timestamp: string;
  component: string;
  message: string;
  level: "INFO" | "WARN" | "CRITICAL" | "SECURE" | "COUNTER";
  threatType?: "classical" | "quantum" | "system";
}

export interface AuditVulnerability {
  algorithm: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  threat: string;
  lineMatch: string;
  pqcReplacement: string;
  mitigationSteps: string;
  pqcReplacementCode?: string;
  replacementStatus?: "NOT_GENERATED" | "GENERATED_UNVERIFIED" | "APPROVED" | "APPLIED_UNVERIFIED";
  isRemediated?: boolean;
}

export interface AuditResult {
  isVulnerable: boolean;
  overallRiskScore: number;
  remediationSummary: string;
  vulnerabilities: AuditVulnerability[];
  assessmentStatus?: "VERIFIED" | "UNVERIFIED" | "NOT_ASSESSED";
  provenance?: string;
  generated?: boolean;
}

export interface AuditHistoryEntry {
  id: string;
  timestamp: string;
  rawTimestamp: number;
  overallRiskScore: number;
  isVulnerable: boolean;
  snippetName: string;
  remediationsPerformed: string[];
  initialVulnerabilitiesCount: number;
  vulnerabilities: AuditVulnerability[];
  assessmentStatus?: "VERIFIED" | "UNVERIFIED" | "NOT_ASSESSED";
  provenance?: string;
}

export interface VulnerabilityTimelinePoint {
  id: string;
  timeOffset: string;
  timestamp: string;
  rawTimestamp: number;
  label: string;
  riskScore: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  totalVulnerabilities: number;
  remediatedCount: number;
  activeAlgorithms: string[];
  remediatedAlgorithms?: string[];
  status: "CRITICAL" | "HIGH" | "NOMINAL" | "REMEDIATED";
  phase: string;
  eventDescription: string;
}

export interface HoneypotLogEntry {
  id: string;
  timestamp: string;
  rawTimestamp: number;
  service: "SSH" | "TELNET" | "WEB" | "SATCOM";
  port: number;
  sourceIp: string;
  sourcePort?: number;
  action: string;
  payload?: string;
  credentials?: { username?: string; password?: string };
  command?: string;
  blocked: boolean;
  firewallRule?: string;
  provenance?: "OBSERVED_CONNECTION" | "SIMULATION";
  enforcementScope?: "APPLICATION_LEDGER_ONLY" | "NONE";
  severity: "INFO" | "WARN" | "CRITICAL";
}

export interface FirewallRule {
  id: string;
  ip: string;
  reason: string;
  firewallTool: "iptables" | "ufw" | "ip-route" | "kernel-socket";
  commandExecuted: string;
  executionStatus: "EXECUTED" | "CONTAINER_ENFORCED" | "ACTIVE" | "NOT_ENFORCED";
  bannedAt: string;
  packetsDropped: number;
  active: boolean;
}

export interface HoneypotStatus {
  sshOnline: boolean;
  sshPort: number;
  telnetOnline: boolean;
  telnetPort: number;
  webTrapsOnline: boolean;
  totalConnectionsCaught: number;
  totalCredentialsHarvested: number;
  totalMaliciousCommands: number;
  bannedIpsCount: number;
  applicationBlockLedgerCount?: number;
  hostFirewallEnforced?: boolean;
  autoBlockEnabled: boolean;
}

export interface InspectedPacket {
  id: string;
  packetNumber: number;
  timeOffset: number; // in seconds, formatted e.g. 0.000000
  timestamp: string;
  sourceIp: string;
  sourcePort: number;
  destIp: string;
  destPort: number;
  protocol: "SSHv2" | "TELNET" | "HTTP" | "TCP" | "SATCOM" | "DNS";
  length: number;
  tcpFlags: string[];
  seqNumber: number;
  ackNumber: number;
  windowSize: number;
  threatLevel: "INFO" | "WARN" | "CRITICAL";
  honeypotService: "SSH" | "TELNET" | "WEB" | "SATCOM" | "TCP_PROBE";
  info: string;
  payloadUtf8?: string;
  rawBytesHex: string;
  dissectorData: {
    ethernet: { srcMac: string; destMac: string; ethType: string };
    ip: { version: number; headerLen: number; ttl: number; protocolNum: number; checksum: string };
    tcp: { flagsHex: string; options: string };
    honeypotMetadata: {
      trapName: string;
      credentialsCaptured?: { username?: string; password?: string };
      commandInjected?: string;
      firewallAction: "SIMULATED_BLOCK" | "HONEYPOT_DECOY_CAPTURED" | "NOMINAL";
      mitreAttackTactic: string;
    };
  };
}

