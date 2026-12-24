import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { createServer } from "http";
import { isApiRequestAuthorized, isLoopbackAddress, parseAllowedOrigins } from "./server/security";
import { Server } from "socket.io";
import { ethers } from "ethers";
import { FirewallManager, HoneypotEngine, isValidIp } from "./server/honeypot";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const BIND_HOST = process.env.AEGIS_BIND_HOST || "127.0.0.1";
const API_TOKEN = process.env.AEGIS_API_TOKEN || "";
const IS_LOOPBACK_BIND = BIND_HOST === "127.0.0.1" || BIND_HOST === "::1" || BIND_HOST === "localhost";
if (!IS_LOOPBACK_BIND && API_TOKEN.length < 32) {
  throw new Error("Non-loopback binding requires AEGIS_API_TOKEN with at least 32 characters.");
}
if (API_TOKEN && API_TOKEN.length < 32) {
  throw new Error("AEGIS_API_TOKEN must contain at least 32 characters.");
}

// Lightweight per-process API rate limit. External deployments must also
// enforce distributed rate limits at the trusted gateway.
const apiRateWindows = new Map<string, { startedAt: number; count: number }>();
app.use("/api", (req, res, next) => {
  const now = Date.now();
  const key = req.socket.remoteAddress || "unknown";
  const current = apiRateWindows.get(key);
  if (!current || now - current.startedAt >= 60_000) {
    if (apiRateWindows.size >= 10_000) {
      for (const [address, window] of apiRateWindows) {
        if (now - window.startedAt >= 60_000) apiRateWindows.delete(address);
      }
    }
    if (apiRateWindows.size >= 10_000 && !current) {
      return res.status(503).json({ error: "API rate limiter capacity reached; retry later." });
    }
    apiRateWindows.set(key, { startedAt: now, count: 1 });
  } else if (current.count >= 120) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ error: "API rate limit exceeded." });
  } else {
    current.count++;
  }
  next();
});

// Local-only by default. When exposed behind a trusted gateway, the gateway must
// inject AEGIS_API_TOKEN; do not ship this token to browser code.
app.use("/api", (req, res, next) => {
  const authorization = req.header("authorization") || "";
  const candidate = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!isApiRequestAuthorized(candidate, API_TOKEN, IS_LOOPBACK_BIND && !API_TOKEN)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
});

app.use(express.json({ limit: "256kb" }));

// Initialize HTTP server and socket.io for real-time telemetry stream
const httpServer = createServer(app);
const allowedOrigins = parseAllowedOrigins(
  process.env.AEGIS_ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000"
);
const io = new Server(httpServer, {
  cors: { origin: Array.from(allowedOrigins) },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    const remote = req.socket.remoteAddress || "";
    callback(null, origin ? allowedOrigins.has(origin) : isLoopbackAddress(remote));
  },
});
io.use((socket, next) => {
  const header = socket.handshake.headers.authorization || "";
  const headerToken = header.startsWith("Bearer ") ? header.slice(7) : "";
  const authToken = typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : "";
  if (isApiRequestAuthorized(authToken || headerToken, API_TOKEN, IS_LOOPBACK_BIND && !API_TOKEN)) return next();
  next(new Error("Unauthorized"));
});

// Initialize Honeypot Subsystem and Firewall Enforcer
const firewall = new FirewallManager(io);
const honeypot = new HoneypotEngine(firewall, io);

// Mount Web Decoy Honeypot Traps (e.g. /admin, /.env, /wp-login.php, etc.)
if (process.env.AEGIS_ENABLE_WEB_HONEYPOT === "true") {
  app.use(honeypot.createWebHoneypotMiddleware());
}


// Secure RPC Connection via Local Auth Proxy
const RPC_URL = process.env.SECURE_RPC_URL || "http://127.0.0.1:8545";
let provider: ethers.JsonRpcProvider | null = null;
let isRealRPC = false;

// Attempt to hook up Ethers live provider with fallback
try {
  provider = new ethers.JsonRpcProvider(RPC_URL);
  provider.getNetwork().then(() => {
    isRealRPC = true;
    console.log(`[+] Real Ethers security RPC proxy verified at ${RPC_URL}`);
    
    provider!.on("block", async (blockNumber) => {
      try {
        const blockInfo = await provider!.getBlock(blockNumber);
        if (blockInfo) {
          io.emit("telemetry_update", {
            type: "NEW_BLOCK",
            block: blockNumber,
            hash: blockInfo.hash,
            txCount: blockInfo.transactions.length,
            timestamp: blockInfo.timestamp || Math.floor(Date.now() / 1000),
            provenance: "LIVE_SOURCE"
          });
        }
      } catch (error: any) {
        console.error("[!] Palantir Live RPC Stream Error:", error.message);
      }
    });
  }).catch(() => {
    console.log(`[!] Ethers secure RPC offline at ${RPC_URL}. No live RPC connection; no blockchain ledger is available.`);
    isRealRPC = false;
  });
} catch (error) {
  console.log("[!] Failed standard ethers provider setup:", error);
  isRealRPC = false;
}

// Simulated Block stream for offline safety and interactive demo
let simulatedBlockHeight = 19485293;
const broadcastSimulatedBlock = () => {
  simulatedBlockHeight += 1;
  const hash = "0x" + Array.from({ length: 64 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join("");
  const txCount = Math.floor(Math.random() * 45) + 5;
  const blockData = {
    type: "NEW_BLOCK",
    block: simulatedBlockHeight,
    hash: hash,
    txCount: txCount,
    timestamp: Math.floor(Date.now() / 1000),
    provenance: "SIMULATION"
  };
  io.emit("telemetry_update", blockData);
  return blockData;
};

// No synthetic blocks are emitted automatically. Use the explicit local demo action only.
// Set up WebSocket connections
io.on("connection", (socket) => {
  console.log("[+] Secure connection established to Dashboard UI.");

  // Broadcast current state to newly connected client
  socket.emit("status_update", {
    rpcConfigured: Boolean(process.env.SECURE_RPC_URL),
    provenance: isRealRPC ? "LIVE_SOURCE" : "UNAVAILABLE",
    isRealRPC: isRealRPC,
    uptime: process.uptime()
  });

  // Mine a manual test block on operator request
  socket.on("mine_block", () => {
    const minedBlock = broadcastSimulatedBlock();
    socket.emit("mine_success", minedBlock);
  });

  // Red team penetration alert triggers
  socket.on("test_decryption", (data: { packetCount?: number } = {}) => {
    const requestedPackets = data?.packetCount ?? 10;
    const packets = Number.isInteger(requestedPackets) && requestedPackets >= 1 && requestedPackets <= 1000
      ? requestedPackets
      : 10;
    io.emit("security_alert", {
      type: "SIMULATED_DECRYPTION_EVENT",
      provenance: "SIMULATION",
      message: `SIMULATION ONLY: operator-triggered demo event with ${packets} synthetic TLS handshake records. No decryption attempt was observed or blocked.`,
      severity: "WARN"
    });
  });

  socket.on("disconnect", () => {
    console.log("[-] Dashboard UI disconnected.");
  });
});

// Initialize server-side Gemini client utility lazily to avoid startup crashes if key is missing
let ai: GoogleGenAI | null = null;
function getAiClient() {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is missing.");
    }
    ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return ai;
}

// Help check if Gemini is configured correctly
app.get("/api/config", (req, res) => {
  res.json({
    geminiConfigured: !!process.env.GEMINI_API_KEY,
    isRealRPC,
    rpcConfigured: Boolean(process.env.SECURE_RPC_URL),
    provenance: isRealRPC ? "LIVE_SOURCE" : "UNAVAILABLE",
    rpcEndpointSource: process.env.SECURE_RPC_URL ? "CONFIGURED" : "LOCAL_DEFAULT"
  });
});

// Honeypot Status Endpoint
app.get("/api/honeypot/status", (req, res) => {
  res.json(honeypot.getStatus());
});

// Honeypot Telemetry & Intercept Logs
app.get("/api/honeypot/logs", (req, res) => {
  res.json(honeypot.getLogs());
});

// Firewall Rules & Banned IP Ledger
app.get("/api/firewall/rules", (req, res) => {
  res.json(firewall.getRules());
});

// Record an application-level block request. Host firewall enforcement is disabled.
app.post("/api/firewall/block", async (req, res) => {
  const body = req.body || {};
  const { ip, reason, tool } = body;
  if (typeof ip !== "string" || !isValidIp(ip)) {
    return res.status(400).json({ error: "A valid IPv4 or IPv6 address is required." });
  }
  if (reason !== undefined && (typeof reason !== "string" || reason.length > 240)) {
    return res.status(400).json({ error: "reason must be a string of at most 240 characters." });
  }
  if (tool !== undefined && !["iptables", "ufw", "ip-route"].includes(tool)) {
    return res.status(400).json({ error: "tool must be iptables, ufw, or ip-route." });
  }

  try {
    const rule = await firewall.blockIp(
      ip,
      reason || "Manual Operator Firewall Enforcement",
      tool || "iptables"
    );
    res.status(202).json({ success: false, recorded: true, enforced: false, message: "Recorded in the application ledger only; host firewall was not modified.", rule });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to block IP" });
  }
});

// Unban IP and remove firewall rule
app.post("/api/firewall/unban", async (req, res) => {
  const body = req.body || {};
  const { ip } = body;
  if (typeof ip !== "string" || !isValidIp(ip)) {
    return res.status(400).json({ error: "IP address is required." });
  }

  try {
    const success = await firewall.unbanIp(ip);
    res.json({ success, ip, enforced: false, scope: "APPLICATION_LEDGER_ONLY" });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Failed to unban IP" });
  }
});

// Toggle auto-block on honeypot connection
app.post("/api/firewall/toggle-autoblock", (req, res) => {
  const { enabled } = req.body || {};
  if (enabled === true) {
    firewall.setAutoBlock(false);
    return res.status(409).json({
      success: false,
      autoBlock: false,
      enforced: false,
      message: "Automatic host blocking is disabled until a separately reviewed privileged adapter is implemented."
    });
  }
  firewall.setAutoBlock(false);
  res.json({ success: true, autoBlock: false, enforced: false });
});

// Clear all active firewall rules
app.post("/api/firewall/clear-all", (req, res) => {
  firewall.clearAllRules();
  res.json({ success: true, enforced: false, scope: "APPLICATION_LEDGER_ONLY" });
});

// Simulate Honeypot Intrusion and Firewall Enforcement for interactive testing
app.post("/api/honeypot/simulate-attack", async (req, res) => {
  const body = req.body || {};
  const { type = "ssh", ip, username, password, command } = body;
  if (!["ssh", "telnet", "web", "satcom"].includes(type)) {
    return res.status(400).json({ error: "type must be ssh, telnet, web, or satcom." });
  }
  if (ip !== undefined && (typeof ip !== "string" || !isValidIp(ip))) {
    return res.status(400).json({ error: "ip must be a valid IPv4 or IPv6 address." });
  }
  for (const [field, value, limit] of [
    ["username", username, 128],
    ["password", password, 128],
    ["command", command, 1024]
  ] as const) {
    if (value !== undefined && (typeof value !== "string" || value.length > limit)) {
      return res.status(400).json({ error: `${field} must be a string of at most ${limit} characters.` });
    }
  }
  try {
    const log = await honeypot.simulateAttack({
      type,
      ip,
      username,
      password,
      command
    });
    res.json({ success: true, provenance: "SIMULATION", log, status: honeypot.getStatus() });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Attack simulation failed" });
  }
});


// AI Cryptographic Audit API Endpoint
function runOfflineComplianceAudit(code: string) {
  const rules = [
    {
      algorithm: "RSA-1024 key material",
      pattern: /\bmodulusLength\s*:\s*1024\b/i,
      severity: "CRITICAL",
      score: 90,
      threat: "RSA-1024 is below modern classical security recommendations and is also vulnerable to a sufficiently capable fault-tolerant quantum computer running Shor's algorithm.",
      replacement: "For key establishment, evaluate ML-KEM (FIPS 203). For signatures, evaluate ML-DSA (FIPS 204) or SLH-DSA (FIPS 205). These are different primitives, not drop-in replacements.",
      mitigation: "Identify the cryptographic operation, protocol, key lifecycle, and interoperability constraints. Replace weak RSA-1024 only through a reviewed protocol migration."
    },
    {
      algorithm: "RSA-2048 key material",
      pattern: /\bmodulusLength\s*:\s*2048\b/i,
      severity: "MEDIUM",
      score: 50,
      threat: "RSA-2048 is not considered broken by current classical attacks, but it is not post-quantum secure. Harvest-now-decrypt-later exposure depends on whether an attacker can collect protected traffic and whether confidentiality must persist.",
      replacement: "ML-KEM (FIPS 203) for key establishment; ML-DSA (FIPS 204) or SLH-DSA (FIPS 205) for signatures.",
      mitigation: "Inventory use by purpose. Do not replace RSA signatures with ML-KEM; design a protocol-appropriate migration and consider hybrid key establishment."
    },
    {
      algorithm: "SHA-1",
      pattern: /createHash\s*\(\s*["']sha1["']\s*\)/i,
      severity: "HIGH",
      score: 75,
      threat: "SHA-1 is collision-broken for security-sensitive uses. This finding is a classical cryptographic weakness, not evidence of a quantum attack.",
      replacement: "Use a modern hash such as SHA-256 or SHA-3 where the protocol permits.",
      mitigation: "Replace SHA-1 in signatures, certificates, and integrity-sensitive identifiers after checking protocol compatibility."
    },
    {
      algorithm: "MD5",
      pattern: /createHash\s*\(\s*["']md5["']\s*\)/i,
      severity: "HIGH",
      score: 75,
      threat: "MD5 is collision-broken for security-sensitive uses. This finding is a classical cryptographic weakness, not evidence of a quantum attack.",
      replacement: "Use a modern hash such as SHA-256 or SHA-3 where the protocol permits.",
      mitigation: "Remove MD5 from security-sensitive integrity and signature workflows; assess compatibility before changing non-security identifiers."
    },
    {
      algorithm: "Diffie-Hellman / ECDH key establishment",
      pattern: /createECDH\s*\(|createDiffieHellman\s*\(|diffieHellman\s*\(/i,
      severity: "HIGH",
      score: 75,
      threat: "Classical DH/ECDH key establishment is not post-quantum secure against a sufficiently capable fault-tolerant quantum computer. The finding does not show that a live session was intercepted.",
      replacement: "Evaluate ML-KEM (FIPS 203) or a protocol-approved hybrid key-establishment design.",
      mitigation: "Map the exact protocol and peer support. ML-KEM is for key encapsulation, not digital signatures."
    }
  ];

  const findings: any[] = [];
  const lines = code.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    for (const rule of rules) {
      if (!rule.pattern.test(line)) continue;
      rule.pattern.lastIndex = 0;
      findings.push({
        algorithm: rule.algorithm,
        severity: rule.severity,
        threat: rule.threat,
        lineMatch: line.trim().slice(0, 500),
        lineNumber: index + 1,
        pqcReplacement: rule.replacement,
        mitigationSteps: rule.mitigation,
        pqcReplacementCode: "",
        replacementStatus: "NOT_GENERATED",
        isRemediated: false
      });
      break;
    }
  }

  const overallRiskScore = findings.reduce((score, finding) => {
    const rule = rules.find((item) => item.algorithm === finding.algorithm);
    return Math.max(score, rule?.score || 0);
  }, 0);

  return {
    analysisType: "HEURISTIC_STATIC_SCAN",
    assessmentStatus: "UNVERIFIED",
    provenance: "OFFLINE_HEURISTIC",
    generated: false,
    isVulnerable: findings.length > 0,
    overallRiskScore,
    remediationSummary: findings.length
      ? "UNVERIFIED OFFLINE HEURISTIC REVIEW: supported patterns were flagged for manual review; this does not prove exploitability or provide a complete software composition analysis."
      : "UNVERIFIED OFFLINE HEURISTIC REVIEW: no supported pattern matched. This does not establish cryptographic safety or compliance.",
    vulnerabilities: findings,
    limitations: [
      "Substring and line-pattern scanning only; no AST or data-flow analysis.",
      "May miss aliases, wrappers, indirect calls, configuration-driven algorithms, and dependency implementations.",
      "Does not verify runtime reachability, protocol context, or FIPS validation.",
      "Does not generate safe drop-in replacement code."
    ]
  };
}

app.post("/api/audit-code", async (req, res) => {
  const { code } = req.body || {};

  if (typeof code !== "string" || code.trim().length === 0) {
    return res.status(400).json({ error: "Code content is required." });
  }
  if (code.length > 200000) {
    return res.status(413).json({ error: "Code sample exceeds the 200,000 character limit." });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.json(runOfflineComplianceAudit(code));
  }

  try {
    const prompt = `Review the source for cryptographic risks and clearly distinguish classical weaknesses from quantum-related exposure. Shor's algorithm is relevant to RSA and discrete-log key establishment/signatures; Grover's algorithm affects brute-force search and symmetric security margins, not SHA-1/MD5 collision attacks. Do not label SHA-1 or MD5 as quantum-vulnerable; describe their classical collision weaknesses. Do not classify an RSA key size unless the source explicitly establishes it. For every finding, cite an exact source substring and explain uncertainty. Do not invent a drop-in replacement: ML-KEM is for key establishment, while ML-DSA/SLH-DSA are signatures.\n\nCode Content:\n\`\`\`\n${code}\n\`\`\``;

    const response = await getAiClient().models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        systemInstruction: "You are a cautious cryptographic code reviewer. Report only findings supported by exact source evidence. Do not claim a quantum attack occurred, do not treat RSA-2048 as currently broken, do not confuse ML-KEM key establishment with digital signatures, and do not invent drop-in replacement code. Use an empty findings list when no supported issue is found. State limitations and uncertainty.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["isVulnerable", "overallRiskScore", "remediationSummary", "vulnerabilities"],
          properties: {
            isVulnerable: {
              type: Type.BOOLEAN,
              description: "True if any vulnerable legacy algorithm, signature, key exchange, or hash is detected."
            },
            overallRiskScore: {
              type: Type.INTEGER,
              description: "Cryptographic risk rating from 0 (Perfect PQC Safe) to 100 (Extremely Vulnerable)"
            },
            remediationSummary: {
              type: Type.STRING,
              description: "A summary of general findings, security posture, and recommended migration actions."
            },
            vulnerabilities: {
              type: Type.ARRAY,
              description: "List of detected cryptographic risks.",
              items: {
                type: Type.OBJECT,
                required: ["algorithm", "severity", "threat", "lineMatch", "pqcReplacement", "mitigationSteps"],
                properties: {
                  algorithm: {
                    type: Type.STRING,
                    description: "The name of the detected weak legacy algorithm."
                  },
                  severity: {
                    type: Type.STRING,
                    description: "Severity level (CRITICAL, HIGH, MEDIUM, LOW)."
                  },
                  threat: {
                    type: Type.STRING,
                    description: "The failure channel, e.g., Shor's quantum factoring risk."
                  },
                  lineMatch: {
                    type: Type.STRING,
                    description: "The exact line or substring in the code that is legacy or weak."
                  },
                  pqcReplacement: {
                    type: Type.STRING,
                    description: "The NIST-approved quantum-safe cryptographic alternative name."
                  },
                  mitigationSteps: {
                    type: Type.STRING,
                    description: "Brief instructions or plan to guide the transition."
                  },
                }
              }
            }
          }
        }
      }
    });

    let text = response.text || "{}";
    text = text.replace(/```json/gi, "").replace(/```/g, "").trim();
    try {
      const parsed = JSON.parse(text);
      const vulnerabilities = Array.isArray(parsed.vulnerabilities)
        ? parsed.vulnerabilities.map((finding: any) => ({
            ...finding,
            pqcReplacementCode: "",
            replacementStatus: "NOT_GENERATED",
            isRemediated: false
          }))
        : [];
      res.setHeader("Content-Type", "application/json");
      const aiSummary = typeof parsed.remediationSummary === "string" ? parsed.remediationSummary.trim() : "";
      res.json({
        ...parsed,
        remediationSummary: aiSummary
          ? `UNVERIFIED AI REVIEW: ${aiSummary} This output is not a validated scan or compliance determination.`
          : "UNVERIFIED AI REVIEW: no validated scan or compliance determination is available.",
        vulnerabilities,
        assessmentStatus: "UNVERIFIED",
        provenance: "AI_GENERATED_FROM_UNVERIFIED_INPUT",
        generated: true
      });
    } catch (parseErr) {
      console.warn("AI response was not valid JSON, returning offline audit fallback.");
      res.json(runOfflineComplianceAudit(code));
    }
  } catch (error: any) {
    console.warn("Gemini API quota or network limit reached. Seamlessly utilizing Aegis PQC Compliance Analyzer.");
    try {
      return res.json(runOfflineComplianceAudit(code));
    } catch (fallbackError: any) {
      console.error("Critical server audit crash:", fallbackError);
      return res.status(500).json({
        error: "Server-side audit crash during post-quantum analysis",
        details: fallbackError.message || String(fallbackError),
        codeSampleLength: code ? code.length : 0
      });
    }
  }
});

// Incident Report - Metadata for Branded Cover Artworks
app.get("/api/report/cover-assets", (_req, res) => {
  res.json({
    covers: [
      {
        id: "critical",
        name: "Critical Quantum Breach Incident",
        path: "/src/assets/images/critical_breach_cover_1790134985155.jpg",
        recommendedRiskMin: 70,
        theme: "Crimson Hologram & Fractured Key Lattice"
      },
      {
        id: "elevated",
        name: "Elevated Shor's Threat Exposure",
        path: "/src/assets/images/elevated_risk_cover_1790134997166.jpg",
        recommendedRiskMin: 35,
        theme: "Amber Quantum Circuits & Threat Radar"
      },
      {
        id: "compliant",
        name: "Post-Quantum Cryptographic Shield",
        path: "/src/assets/images/compliant_pqc_cover_1790135007316.jpg",
        recommendedRiskMin: 0,
        theme: "Emerald Crystal Lattice Security Barrier"
      },
      {
        id: "executive",
        name: "Aegis Executive Defense Dossier",
        path: "/src/assets/images/aegis_dossier_cover_1790135019088.jpg",
        theme: "Classified Sapphire Defense Command Insignia"
      }
    ]
  });
});

// Incident Report - AI Executive Summary Enhancement
app.post("/api/report/enhance-summary", async (req, res) => {
  const body = req.body || {};
  const suppliedRisk = body.riskScore;
  const riskScore = Number.isFinite(suppliedRisk) ? Math.max(0, Math.min(100, Math.round(suppliedRisk))) : null;
  const targetSystem = typeof body.targetSystem === "string" ? body.targetSystem.slice(0, 160) : "Unspecified system";
  const vulnerabilities = Array.isArray(body.vulnerabilities) ? body.vulnerabilities.slice(0, 100) : [];
  const fallbackSummary = `Summary generation unavailable. Supplied risk score: ${riskScore === null ? "not provided" : riskScore + "/100"}. Supplied findings: ${vulnerabilities.length}. This endpoint does not independently validate findings; no compromise or active quantum attack is asserted.`;

  if (!process.env.GEMINI_API_KEY || vulnerabilities.length === 0) {
    return res.json({ summary: fallbackSummary, provenance: "UNVERIFIED_INPUT", generated: false });
  }

  try {
    const prompt = `Write a cautious executive summary using only the supplied, unverified findings. Do not infer a breach, active attack, exploitability, or quantum capability. Distinguish key establishment (ML-KEM, FIPS 203) from digital signatures (ML-DSA, FIPS 204; SLH-DSA, FIPS 205). State uncertainty and recommend validation.
System: "${targetSystem}"
Risk Score supplied by caller: ${riskScore === null ? "not provided" : riskScore + "/100"}
Unverified findings: ${JSON.stringify(vulnerabilities)}`;

    const aiCall = getAiClient().models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        systemInstruction: "You are a cautious technical report writer. Never invent findings, threat status, standards requirements, or compromise. Explicitly identify unverified user-supplied inputs and distinguish key encapsulation from signatures.",
        temperature: 0.7,
      }
    }).then((response) => ({
      text: response.text?.trim() || "",
      generated: true as const,
    })).catch((err) => {
      console.warn("AI summary generation error caught:", err instanceof Error ? err.name : "UnknownError");
      return { text: fallbackSummary, generated: false as const };
    });

    const timeoutPromise = new Promise<{ text: string; generated: false }>((resolve) =>
      setTimeout(() => resolve({ text: fallbackSummary, generated: false }), 2800)
    );

    const aiResponse = await Promise.race([aiCall, timeoutPromise]);
    if (!aiResponse.generated || !aiResponse.text) {
      return res.json({ summary: fallbackSummary, provenance: "UNVERIFIED_INPUT", generated: false });
    }
    return res.json({
      summary: aiResponse.text,
      provenance: "AI_SUMMARY_FROM_UNVERIFIED_INPUT",
      generated: true
    });
  } catch (error: unknown) {
    console.warn("AI summary generation error, falling back to deterministic summary:", error instanceof Error ? error.name : "UnknownError");
    return res.json({ summary: fallbackSummary, provenance: "UNVERIFIED_INPUT", generated: false });
  }
});

// Incident Report - Custom AI Cover Image Generation Endpoint
app.post("/api/report/generate-cover", async (req, res) => {
  const body = req.body || {};
  const prompt = typeof body.prompt === "string" ? body.prompt.slice(0, 1000) : "";
  const riskScore = body.riskScore;
  const incidentId = typeof body.incidentId === "string" ? body.incidentId.slice(0, 128) : undefined;
  if (riskScore !== undefined && (!Number.isFinite(riskScore) || riskScore < 0 || riskScore > 100)) {
    return res.status(400).json({ error: "riskScore must be a number from 0 to 100." });
  }
  const score = riskScore ?? 50;
  let fallbackAsset = "/src/assets/images/elevated_risk_cover_1790134997166.jpg";
  if (score >= 70) {
    fallbackAsset = "/src/assets/images/critical_breach_cover_1790134985155.jpg";
  } else if (score < 35) {
    fallbackAsset = "/src/assets/images/compliant_pqc_cover_1790135007316.jpg";
  }

  if (process.env.GEMINI_API_KEY) {
    try {
      const fullPrompt = `Dark futuristic cybersecurity incident report cover artwork, ${prompt || "glowing post-quantum cryptographic shield with cyber telemetry"}, classified dossier aesthetic, 3D render`;
      
      const imageCall = getAiClient().models.generateContent({
        model: "gemini-3.1-flash-lite-image",
        contents: {
          parts: [{ text: fullPrompt }]
        },
        config: {
          imageConfig: {
            aspectRatio: "3:4"
          }
        }
      }).catch((err) => {
        console.warn("Gemini image call error caught:", err.message);
        return null;
      });

      const timeoutPromise = new Promise<any>((resolve) => 
        setTimeout(() => resolve(null), 3500)
      );

      const imageResponse = await Promise.race([imageCall, timeoutPromise]);

      if (imageResponse) {
        for (const part of imageResponse.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData?.data) {
            const imageBase64 = `data:${part.inlineData.mimeType || "image/png"};base64,${part.inlineData.data}`;
            return res.json({ imageBase64, fallbackAsset, success: true });
          }
        }
      }
    } catch (aiErr: any) {
      console.warn("Gemini image generation unavailable or requires paid key, falling back to profile asset:", aiErr.message);
    }
  }

  res.json({
    fallbackAsset,
    success: true,
    note: "Cover assigned based on vulnerability profile."
  });
});

// Custom Advanced Quantum AI Models Registry & Telemetry Endpoint
app.get("/api/quantum-ai/models", (req, res) => {
  res.json({
    status: "SIMULATOR_ONLY",
    provenance: "SIMULATION",
    backend: "classical-statevector-simulator",
    quantumHardwareConnected: false,
    engineVersion: "Aegis QML Core v4.0.2",
    models: [
      {
        id: "vqc",
        name: "AegisVQC",
        type: "Classical statevector VQC simulation",
        featureMap: "Angle & Phase Embedding",
        gradientMethod: "Exact Parameter-Shift Rule",
        hilbertDimension: "2^N complex amplitudes",
        cyberUseCase: "Research prototype only; no validated threat-detection capability"
      },
      {
        id: "qsvm",
        name: "AegisQSVM",
        type: "Classical fidelity-kernel SVM simulation",
        featureMap: "Second-Order Pauli ZZ-Feature Map",
        kernel: "Quantum State Fidelity Overlap |<0| U_dagger U |0>|^2",
        cyberUseCase: "Experimental classification on caller-supplied datasets; no production detection validation"
      },
      {
        id: "qrc",
        name: "AegisQRC",
        type: "Classical reservoir statevector simulation",
        dynamics: "Disordered Transverse-Field Ising Spin Glass Network",
        readout: "Tikhonov Ridge Regression Closed-Form Solver",
        cyberUseCase: "Synthetic feature experiments only; no hardware side-channel validation"
      },
      {
        id: "qgan",
        name: "AegisQGAN",
        type: "Classical statevector GAN prototype",
        generator: "Parameterized Ansatz Latent Superposition",
        discriminator: "Classical-Quantum Hybrid Evasion Evaluator",
        cyberUseCase: "Synthetic vector generation only; not PQC implementation testing"
      },
      {
        id: "vqe",
        name: "AegisVQE",
        type: "Binary subset variational simulator (not general SVP)",
        hamiltonian: "Bounded binary non-zero subset objective; not integer-coefficient SVP",
        ansatz: "Hardware-Efficient Rotation & Entanglement Circuit",
        cyberUseCase: "Educational objective demonstration; no cryptanalytic capability established"
      }
    ]
  });
});

// AI Synthesis & Explanation for Quantum Circuit Telemetry
app.post("/api/quantum-ai/explain", async (req, res) => {
  const body = req.body || {};
  const modelId = typeof body.modelId === "string" ? body.modelId.slice(0, 32) : "unknown";
  const numQubits = body.numQubits ?? 4;
  const layers = body.layers ?? 2;
  const expectation = body.expectation;
  const confidence = body.confidence;
  const threatDetected = body.threatDetected;

  if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 14 ||
      !Number.isInteger(layers) || layers < 1 || layers > 8) {
    return res.status(400).json({ error: "numQubits must be 1-14 and layers must be 1-8." });
  }
  if ((expectation !== undefined && !Number.isFinite(expectation)) ||
      (confidence !== undefined && (!Number.isFinite(confidence) || confidence < 0 || confidence > 1))) {
    return res.status(400).json({ error: "Expectation and confidence inputs must be finite; confidence must be in [0, 1]." });
  }

  let explanation = `Classical simulator diagnostic for model ${modelId}, ${numQubits} qubits, ${layers} layers, and a statevector dimension of ${2 ** numQubits}. Supplied expectation: ${expectation ?? "not provided"}. Supplied confidence: ${confidence ?? "not provided"} (uncalibrated). Caller threat flag: ${Boolean(threatDetected)} (unverified input, not a detection verdict). No live attack, QPU execution, or PQC compliance is established.`;

  if (process.env.GEMINI_API_KEY) {
    try {
      const aiClient = getAiClient();
      const prompt = `Explain these classical statevector simulator outputs for a technical reader. Do not assert an active threat, secure state, quantum advantage, QPU execution, or calibrated probability. The caller-supplied threat flag is unverified.
Model: ${modelId}
Qubits: ${numQubits}; layers: ${layers}; statevector dimension: ${2 ** numQubits}
Expectation: ${expectation ?? "not provided"}
Confidence score: ${confidence ?? "not provided"} (uncalibrated)
Caller threat flag: ${Boolean(threatDetected)} (unverified)`;

      const aiCall = aiClient.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt
      }).catch(err => {
        console.warn("Gemini quantum explain error caught:", err.message);
        return null;
      });

      const timeoutPromise = new Promise<any>((resolve) => setTimeout(() => resolve(null), 3000));
      const aiResponse = await Promise.race([aiCall, timeoutPromise]);
      if (aiResponse?.text) {
        explanation = aiResponse.text.trim();
      }
    } catch (err: any) {
      console.warn("Gemini quantum explain exception:", err.message);
    }
  }

  res.json({
    explanation,
    status: "SIMULATION_ONLY",
    provenance: "SIMULATION"
  });
});

// Configure Vite middleware in development, and host static build in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, BIND_HOST, () => {
    console.log(`========================================================`);
    console.log(`[+] PALANTIR DASHBOARD LIVE`);
    console.log(`[+] Routing through shadow313 proxy on port ${PORT}...`);
    console.log(`[+] Access UI at: http://${BIND_HOST}:${PORT}`);
    console.log(`========================================================`);
  });
}

startServer();
