"use client";

import React, { useEffect, useState, useMemo } from "react";
import PropTypes from "prop-types";
import { motion, useReducedMotion } from "framer-motion";
import { simplifyingOverlayVariant } from "../animation/variants.js";

export const STREAMING_STAGES = Object.freeze([
  {
    id: "analyzing",
    label: "Analyzing friction...",
    detail: "Inspecting telemetry spikes and preserving active form state"
  },
  {
    id: "designing",
    label: "Designing simplified UI...",
    detail: "Structuring multi-step layout and accessible design tokens"
  },
  {
    id: "injecting",
    label: "Injecting code...",
    detail: "Verifying streamed React AST and preparing live mount"
  }
]);

/**
 * Formats a raw byte/character count into a human-friendly live counter string.
 *
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  const safe = Number.isFinite(bytes) && bytes > 0 ? Math.floor(bytes) : 0;
  if (safe < 1024) {
    return `${safe} B`;
  }
  return `${(safe / 1024).toFixed(2)} KB`;
}

/**
 * Computes the active dynamic stage and completion percentage from
 * incoming WebSocket chunk progress and buffered byte count.
 *
 * @param {Object} params
 * @param {number} [params.receivedChunks=0]
 * @param {number|null} [params.totalChunks=null]
 * @param {number} [params.bufferedBytes=0]
 * @param {number} [params.stageTick=0]
 * @returns {{ stage: Object, stageIndex: number, progressPct: number }}
 */
export function resolveGenerationStage({
  receivedChunks = 0,
  totalChunks = null,
  bufferedBytes = 0,
  stageTick = 0
} = {}) {
  let progressPct = 14;
  let stageIndex = 0;

  if (Number.isInteger(totalChunks) && totalChunks > 0) {
    const ratio = Math.min(1, Math.max(0, receivedChunks / totalChunks));
    progressPct = Math.max(10, Math.round(ratio * 100));
    if (ratio >= 0.72) {
      stageIndex = 2;
    } else if (ratio >= 0.25 || receivedChunks > 0) {
      stageIndex = 1;
    } else {
      stageIndex = 0;
    }
  } else {
    // Byte-driven progression when totalChunks isn't advertised upfront
    if (bufferedBytes >= 1400) {
      stageIndex = 2;
      progressPct = 86;
    } else if (bufferedBytes >= 250 || receivedChunks >= 1) {
      stageIndex = 1;
      progressPct = Math.min(78, 32 + Math.round((bufferedBytes / 1400) * 45));
    } else {
      stageIndex = Math.min(1, stageTick % 2);
      progressPct = 18;
    }
  }

  const stage = STREAMING_STAGES[stageIndex] || STREAMING_STAGES[0];
  return { stage, stageIndex, progressPct };
}

/**
 * =============================================================================
 * GenerationProgress Overlay
 * =============================================================================
 * High-polish streaming progress overlay displayed while WebSocket
 * `component_chunk` payloads arrive. Features:
 * - Animated typing indicator dots + blinking cursor
 * - Dynamic stage copy ("Analyzing friction...", "Designing simplified UI...", "Injecting code...")
 * - Live WebSocket byte-counter and chunk progress bar
 * - Full prefers-reduced-motion accessibility
 */
export default function GenerationProgress({
  isVisible = true,
  activeField = "annualIncome",
  bufferedBytes = 0,
  receivedChunks = 0,
  totalChunks = null,
  streamId = null,
  onCancel = null
}) {
  const shouldReduceMotion = useReducedMotion();
  const [stageTick, setStageTick] = useState(0);

  useEffect(() => {
    if (!isVisible) return undefined;
    const interval = setInterval(() => {
      setStageTick((prev) => (prev + 1) % 1000);
    }, 1100);
    return () => clearInterval(interval);
  }, [isVisible]);

  const safeBytes = Number.isFinite(bufferedBytes) && bufferedBytes > 0 ? Math.floor(bufferedBytes) : 0;

  const { stage, stageIndex, progressPct } = useMemo(
    () =>
      resolveGenerationStage({
        receivedChunks,
        totalChunks,
        bufferedBytes: safeBytes,
        stageTick
      }),
    [receivedChunks, totalChunks, safeBytes, stageTick]
  );

  if (!isVisible) return null;

  const formattedField = activeField
    ? String(activeField).replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase())
    : "Form Field";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={`Streaming adaptive UI generation: ${stage.label}`}
      data-testid="generation-progress-overlay"
    >
      <motion.div
        variants={simplifyingOverlayVariant}
        initial="initial"
        animate="animate"
        exit="exit"
        className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-[#11172A] to-slate-950 border border-indigo-500/40 rounded-3xl shadow-[0_20px_60px_rgba(79,70,229,0.35)] p-6 sm:p-8 max-w-md w-full text-white"
      >
        {/* Ambient radial neon glow */}
        <div className="absolute -top-20 -left-20 w-52 h-52 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -right-20 w-52 h-52 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Header: Stream status + Live WebSocket Byte Counter */}
        <div className="relative z-10 flex items-center justify-between gap-3 mb-5 pb-3.5 border-b border-slate-800/80">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {!shouldReduceMotion && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
              )}
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400" />
            </span>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-300">
              WebSocket Code Stream
            </span>
          </div>

          <div
            data-testid="live-byte-counter"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900/90 border border-cyan-500/40 font-mono text-[11px] font-bold text-cyan-300 tabular-nums shadow-inner"
          >
            <span className="text-emerald-400">↓</span>
            <span>{formatBytes(safeBytes)}</span>
            <span className="text-slate-500">({safeBytes.toLocaleString("en-US")} bytes)</span>
          </div>
        </div>

        {/* Typing-Indicator Animation & Dynamic Stage Text */}
        <div className="relative z-10 space-y-3 mb-5">
          <div className="flex items-center gap-3">
            {/* Three-dot staggered typing indicator */}
            <div
              data-testid="typing-indicator"
              aria-hidden="true"
              className="flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-indigo-950/70 border border-indigo-500/35"
            >
              {[0, 1, 2].map((dotIdx) => (
                <motion.span
                  key={dotIdx}
                  className="w-2 h-2 rounded-full bg-gradient-to-t from-indigo-400 to-cyan-300"
                  animate={
                    shouldReduceMotion
                      ? { opacity: 0.9 }
                      : {
                          y: [0, -5, 0],
                          opacity: [0.45, 1, 0.45]
                        }
                  }
                  transition={
                    shouldReduceMotion
                      ? { duration: 0 }
                      : {
                          duration: 0.9,
                          repeat: Infinity,
                          delay: dotIdx * 0.16,
                          ease: "easeInOut"
                        }
                  }
                />
              ))}
            </div>

            <div className="min-w-0 flex-1">
              <h3
                data-testid="generation-stage-label"
                className="text-lg sm:text-xl font-black tracking-tight text-white flex items-center gap-1"
              >
                <span className="truncate">{stage.label}</span>
                {!shouldReduceMotion && (
                  <span className="inline-block w-0.5 h-5 bg-cyan-400 animate-pulse" />
                )}
              </h3>
              <p className="text-xs text-indigo-200/85 truncate">{stage.detail}</p>
            </div>
          </div>

          {/* Stage Stepper Pills */}
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {STREAMING_STAGES.map((item, idx) => {
              const isActive = idx === stageIndex;
              const isDone = idx < stageIndex;
              return (
                <div
                  key={item.id}
                  className={`px-2 py-1 rounded-lg text-[10px] font-semibold text-center border truncate transition-colors ${
                    isActive
                      ? "bg-indigo-600/35 border-cyan-400/60 text-white"
                      : isDone
                      ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                      : "bg-slate-900/70 border-slate-800 text-slate-500"
                  }`}
                >
                  {isDone ? "✓ " : ""}
                  {item.label.replace("...", "")}
                </div>
              );
            })}
          </div>
        </div>

        {/* Stream Progress Bar & Telemetry Meta */}
        <div className="relative z-10 space-y-2">
          <div className="w-full h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden p-0.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400"
              initial={{ width: "12%" }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: "easeOut" }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
            <span>
              Field: <strong className="text-indigo-300">{formattedField}</strong>
            </span>
            <span data-testid="chunk-counter">
              {Number.isInteger(totalChunks) && totalChunks > 0
                ? `Chunk ${receivedChunks}/${totalChunks}`
                : `${receivedChunks} chunk${receivedChunks === 1 ? "" : "s"}`}
              {streamId ? ` • ${String(streamId).slice(0, 10)}` : ""}
            </span>
          </div>
        </div>

        {typeof onCancel === "function" && (
          <div className="relative z-10 mt-5 pt-3.5 border-t border-slate-800/80 flex justify-end">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-300 hover:text-white border border-slate-700 transition-colors"
            >
              Cancel Stream &amp; Keep Form
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

GenerationProgress.propTypes = {
  isVisible: PropTypes.bool,
  activeField: PropTypes.string,
  bufferedBytes: PropTypes.number,
  receivedChunks: PropTypes.number,
  totalChunks: PropTypes.number,
  streamId: PropTypes.string,
  onCancel: PropTypes.func
};
