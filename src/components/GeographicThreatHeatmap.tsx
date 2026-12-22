/**
 * Geographic threat view. It intentionally displays no attack origins until a
 * trusted IP geolocation provider is configured and supplies verified coordinates.
 */

import React, { useState, useMemo } from "react";
import {
  Globe,
  Flame,
  ShieldAlert,
  Radio,
  Crosshair,
  Zap,
  Maximize2,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  Info,
} from "lucide-react";
import { HoneypotLogEntry } from "../types";

export interface GeoThreatPoint {
  id: string;
  country: string;
  countryCode: string;
  region: string;
  lat: number;
  lon: number;
  ip: string;
  activeAttacks: number;
  severity: "INFO" | "WARN" | "CRITICAL";
  primaryVector: string;
  targetPort: number;
  lastSeen: string;
  isp: string;
}

export const INITIAL_GEO_THREATS: GeoThreatPoint[] = [];

// Coordinate Translation: Lat/Lon to SVG (W=900, H=450)
function latLonToSvg(lat: number, lon: number, width = 900, height = 450) {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return { x: Math.max(10, Math.min(width - 10, x)), y: Math.max(10, Math.min(height - 10, y)) };
}

interface GeographicThreatHeatmapProps {
  logs?: HoneypotLogEntry[];
  onFirewallBlock?: (ip: string, reason: string) => void;
}

export const GeographicThreatHeatmap: React.FC<GeographicThreatHeatmapProps> = ({
  logs = [],
  onFirewallBlock,
}) => {
  const [geoPoints, setGeoPoints] = useState<GeoThreatPoint[]>(INITIAL_GEO_THREATS);
  const [selectedGeoId, setSelectedGeoId] = useState<string | null>(null);
  const [hoveredGeoId, setHoveredGeoId] = useState<string | null>(null);
  // No geolocation provider is connected. Source IPs are not mapped to countries or coordinates.
  const targetSvg = useMemo<{ x: number; y: number } | null>(() => null, []);

  // Selected Threat Point
  const selectedPoint = useMemo(() => {
    return geoPoints.find(p => p.id === selectedGeoId) || null;
  }, [geoPoints, selectedGeoId]);

  return (
    <div className="space-y-6 font-mono select-none">
      {/* Header Banner */}
      <div className="border border-blue-500/20 bg-[#0a0f1d] p-5 rounded-xl shadow-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#14f7ff]/10 border border-[#14f7ff]/30 text-[#14f7ff]">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-mono font-bold text-white uppercase tracking-wider">
                Geographic Threat Intelligence Heatmap
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                No trusted IP geolocation provider is connected. {logs.length} honeypot event records are available, but source IP addresses are not mapped to countries or coordinates.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs">
          <div className="bg-[#040810] border border-white/10 px-3 py-1.5 rounded-lg flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span className="text-slate-300">Geolocation provider: <b className="text-amber-300">NOT CONFIGURED</b></span>
          </div>
        </div>
      </div>

      {/* SVG WORLD MAP DISPLAY (MAIN PANEL) */}
      <div className="border border-blue-500/20 bg-[#040714] rounded-xl p-4 shadow-2xl relative overflow-hidden">
        {/* Map Header HUD */}
        <div className="flex justify-between items-center mb-3 text-xs font-mono text-slate-400">
          <div className="flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-[#14f7ff]" />
            <span className="text-white font-bold uppercase">Geolocation projection — unavailable</span>
          </div>
          <div className="flex items-center gap-4 text-[10.5px]">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              No verified threat origins
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              No geolocation data
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              Gateway coordinates unavailable
            </span>
          </div>
        </div>

        {/* SVG CANVAS WORLD MAP */}
        <div className="w-full h-80 sm:h-96 bg-[#02050f] rounded-lg border border-white/10 relative overflow-hidden flex items-center justify-center">
          <svg
            viewBox="0 0 900 450"
            className="w-full h-full object-contain"
          >
            <defs>
              {/* Radial Glow Filters */}
              <radialGradient id="redGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="amberGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="cyanGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#14f7ff" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#14f7ff" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Grid Coordinates Lines */}
            <g stroke="#1e293b" strokeWidth="0.5" strokeDasharray="3 3">
              <line x1="0" y1="225" x2="900" y2="225" /> {/* Equator */}
              <line x1="450" y1="0" x2="450" y2="450" /> {/* Prime Meridian */}
              <circle cx="450" cy="225" r="180" opacity="0.15" fill="none" stroke="#14f7ff" />
              <circle cx="450" cy="225" r="320" opacity="0.1" fill="none" stroke="#14f7ff" />
            </g>

            {/* SVG WORLD MAP CONTINENT PATH OUTLINES */}
            <g fill="#0b1329" stroke="#1e3a8a" strokeWidth="1" opacity="0.85">
              {/* North America */}
              <path d="M 120 80 L 260 70 L 290 150 L 220 220 L 160 180 L 100 130 Z" />
              {/* South America */}
              <path d="M 230 230 L 290 230 L 320 340 L 270 410 L 220 310 Z" />
              {/* Europe */}
              <path d="M 430 70 L 520 70 L 540 140 L 460 150 L 420 110 Z" />
              {/* Africa */}
              <path d="M 420 160 L 540 160 L 560 300 L 480 370 L 420 260 Z" />
              {/* Asia */}
              <path d="M 530 60 L 780 50 L 820 180 L 680 230 L 550 150 Z" />
              {/* Australia */}
              <path d="M 700 280 L 820 280 L 800 370 L 710 360 Z" />
            </g>

            {/* ANIMATED BEZIER ATTACK ARCS (Origin -> Aegis Gateway) */}
            {geoPoints.map(pt => {
              if (!targetSvg) return null;
              const srcSvg = latLonToSvg(pt.lat, pt.lon);
              const controlX = (srcSvg.x + targetSvg.x) / 2;
              const controlY = Math.min(srcSvg.y, targetSvg.y) - 40;
              const pathD = `M ${srcSvg.x} ${srcSvg.y} Q ${controlX} ${controlY} ${targetSvg.x} ${targetSvg.y}`;

              const isSelected = selectedGeoId === pt.id;
              const isHovered = hoveredGeoId === pt.id;

              return (
                <g key={`arc_${pt.id}`}>
                  {/* Arc trajectory line */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke={pt.severity === "CRITICAL" ? "#ef4444" : "#f59e0b"}
                    strokeWidth={isSelected || isHovered ? "2.5" : "1.2"}
                    strokeDasharray="6 4"
                    opacity={isSelected || isHovered ? 0.95 : 0.45}
                    className="animate-pulse"
                  />
                </g>
              );
            })}

            {/* AEGIS DEFENSE GATEWAY NODE (TARGET) */}
            {targetSvg && <g transform={`translate(${targetSvg.x}, ${targetSvg.y})`}>
              <circle r="18" fill="url(#cyanGlow)" className="animate-ping" opacity="0.6" />
              <circle r="8" fill="#14f7ff" stroke="#ffffff" strokeWidth="2" />
              <text x="12" y="4" fill="#14f7ff" fontSize="10" fontWeight="bold" fontFamily="monospace">
                Aegis Gateway
              </text>
            </g>}

            {/* THREAT ORIGIN HOTSPOT NODES */}
            {geoPoints.map(pt => {
              const pos = latLonToSvg(pt.lat, pt.lon);
              const isSelected = selectedGeoId === pt.id;
              const isHovered = hoveredGeoId === pt.id;
              const nodeColor = pt.severity === "CRITICAL" ? "#ef4444" : "#f59e0b";

              return (
                <g
                  key={`node_${pt.id}`}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  className="cursor-pointer"
                  onClick={() => setSelectedGeoId(pt.id)}
                  onMouseEnter={() => setHoveredGeoId(pt.id)}
                  onMouseLeave={() => setHoveredGeoId(null)}
                >
                  {/* Outer pulse */}
                  <circle
                    r={isSelected ? "22" : "14"}
                    fill={pt.severity === "CRITICAL" ? "url(#redGlow)" : "url(#amberGlow)"}
                    className="animate-ping"
                    opacity="0.7"
                  />
                  {/* Center pin */}
                  <circle
                    r={isSelected ? "7" : "5"}
                    fill={nodeColor}
                    stroke="#ffffff"
                    strokeWidth={isSelected ? "2" : "1"}
                  />
                  <text
                    x="10"
                    y="3"
                    fill="#ffffff"
                    fontSize="9"
                    fontWeight="bold"
                    fontFamily="monospace"
                    opacity={isSelected || isHovered ? 1 : 0.7}
                  >
                    {pt.countryCode} ({pt.activeAttacks})
                  </text>
                </g>
              );
            })}
          </svg>

          {/* HOVER / SELECTION FLOATING MAP OVERLAY TOOLTIP */}
          {selectedPoint && (
            <div className="absolute bottom-3 left-3 bg-[#060a13]/90 border border-[#14f7ff]/40 p-3 rounded-lg shadow-2xl backdrop-blur-md max-w-xs font-mono text-xs text-white animate-fade-in z-20">
              <div className="flex justify-between items-start mb-1.5 border-b border-white/10 pb-1.5">
                <div>
                  <h4 className="font-bold text-[#14f7ff] uppercase">{selectedPoint.country}</h4>
                  <p className="text-[10px] text-slate-400">{selectedPoint.region}</p>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                  selectedPoint.severity === "CRITICAL"
                    ? "bg-red-950 text-red-400 border border-red-800"
                    : "bg-amber-950 text-amber-400 border border-amber-800"
                }`}>
                  {selectedPoint.severity}
                </span>
              </div>

              <div className="space-y-1 text-[11px] text-slate-300">
                <p>IP Address: <b className="text-white">{selectedPoint.ip}</b></p>
                <p>Primary Vector: <b className="text-amber-300">{selectedPoint.primaryVector}</b></p>
                <p>Target Port: <b className="text-[#14f7ff]">:{selectedPoint.targetPort}</b></p>
                <p>ISP: <span className="text-slate-400">{selectedPoint.isp}</span></p>
                <p>Total Intercepts: <b className="text-red-400">{selectedPoint.activeAttacks} Probes</b></p>
              </div>

              {onFirewallBlock && (
                <button
                  onClick={() => onFirewallBlock(selectedPoint.ip, `Geographic Threat Intelligence: ${selectedPoint.primaryVector}`)}
                  className="w-full mt-2.5 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 font-bold text-[10.5px] uppercase rounded transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Flame className="w-3.5 h-3.5" />
                  Block IP {selectedPoint.ip}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* REGIONAL THREAT LEADERBOARD — empty until verified geolocation exists */}
      <div className="border border-blue-500/20 bg-[#060a13] rounded-xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-red-400" />
            <h3 className="font-mono text-sm font-bold text-white uppercase tracking-wider">
              Verified Geolocation Records ({geoPoints.length})
            </h3>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">
            No geolocation feed connected
          </span>
        </div>

        <div className="overflow-x-auto custom-scrollbar border border-white/5 rounded-lg bg-[#02050f] text-xs">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-[#070b1a] text-slate-400 text-[10px] uppercase">
                <th className="p-3">Origin Region / Country</th>
                <th className="p-3">Source IP</th>
                <th className="p-3">Primary Attack Vector</th>
                <th className="p-3">Target Port</th>
                <th className="p-3">Total Probes</th>
                <th className="p-3">Severity</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-[11px] font-mono">
              {geoPoints.length === 0 ? (
                <tr><td colSpan={7} className="p-6 text-center text-slate-400">No verified geolocation records. Honeypot event IPs alone do not establish geographic origin.</td></tr>
              ) : geoPoints.map(pt => (
                <tr
                  key={pt.id}
                  onClick={() => setSelectedGeoId(pt.id)}
                  className={`cursor-pointer transition-colors ${
                    selectedGeoId === pt.id ? "bg-[#14f7ff]/15 font-bold" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <td className="p-3">
                    <div className="font-bold text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-400" />
                      {pt.country} ({pt.countryCode})
                    </div>
                    <span className="text-[9.5px] text-slate-400">{pt.region}</span>
                  </td>

                  <td className="p-3 text-[#14f7ff] font-semibold">{pt.ip}</td>
                  <td className="p-3 text-amber-300">{pt.primaryVector}</td>
                  <td className="p-3 text-slate-200">:{pt.targetPort}</td>
                  <td className="p-3 font-bold text-red-400">{pt.activeAttacks}</td>

                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded text-[9.5px] font-bold uppercase ${
                      pt.severity === "CRITICAL"
                        ? "bg-red-950 text-red-400 border border-red-800"
                        : "bg-amber-950 text-amber-400 border border-amber-800"
                    }`}>
                      {pt.severity}
                    </span>
                  </td>

                  <td className="p-3">
                    {onFirewallBlock && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onFirewallBlock(pt.ip, `Geographic Threat Leaderboard: ${pt.primaryVector}`);
                        }}
                        className="py-1 px-2.5 rounded bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/40 text-[10px] font-bold transition-all cursor-pointer"
                      >
                        Block
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
