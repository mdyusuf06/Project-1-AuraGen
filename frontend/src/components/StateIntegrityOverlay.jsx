"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import PropTypes from "prop-types";

/**
 * Extracts a normalized flat { [fieldName]: value } map from either a
 * useFormState serialized schema (`{ fields: [...] }`) or a plain object.
 *
 * @param {Object|null|undefined} state
 * @returns {Object}
 */
export function normalizeMemorySnapshot(state) {
  if (!state || typeof state !== "object") return {};

  if (Array.isArray(state.fields)) {
    const out = {};
    for (let i = 0; i < state.fields.length; i++) {
      const f = state.fields[i];
      if (f && typeof f.name === "string") {
        out[f.name] = f.value !== undefined && f.value !== null ? f.value : "";
      }
    }
    return out;
  }

  const out = {};
  const keys = Object.keys(state);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    const v = state[k];
    out[k] = v !== undefined && v !== null ? v : "";
  }
  return out;
}

function valuesEqual(a, b) {
  if (Object.is(a, b)) return true;
  if ((a === "" || a === null || a === undefined) && (b === "" || b === null || b === undefined)) {
    return true;
  }
  if (typeof a === "object" && typeof b === "object" && a !== null && b !== null) {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return String(a) === String(b);
}

/**
 * Compares financialFormState and aiWizardState field-by-field to verify
 * 100% real-time mirror integrity.
 *
 * @param {Object} financialFormState - Original static form React state / schema
 * @param {Object} aiWizardState - Generated AI wizard React state / schema
 * @returns {{
 *   isMirrored: boolean,
 *   checkedCount: number,
 *   matchedCount: number,
 *   mismatches: Array<{ field: string, financialValue: *, wizardValue: *, reason: string }>,
 *   rows: Array<{ field: string, financialValue: *, wizardValue: *, matched: boolean }>,
 *   signature: string
 * }}
 */
export function compareStateMirrorIntegrity(financialFormState = {}, aiWizardState = {}) {
  const formMap = normalizeMemorySnapshot(financialFormState);
  const wizardMap = normalizeMemorySnapshot(aiWizardState);

  const allKeys = Array.from(new Set([...Object.keys(formMap), ...Object.keys(wizardMap)])).sort();
  const mismatches = [];
  const rows = [];
  let matchedCount = 0;

  for (let i = 0; i < allKeys.length; i++) {
    const field = allKeys[i];
    const hasForm = Object.prototype.hasOwnProperty.call(formMap, field);
    const hasWizard = Object.prototype.hasOwnProperty.call(wizardMap, field);
    const financialValue = hasForm ? formMap[field] : "";
    const wizardValue = hasWizard ? wizardMap[field] : "";

    const matched = valuesEqual(financialValue, wizardValue);
    if (matched) {
      matchedCount++;
    } else {
      const reason = !hasForm
        ? "Extra key in aiWizardState missing from financialFormState"
        : !hasWizard
        ? "Key in financialFormState missing from aiWizardState"
        : "Value mismatch between financialFormState and aiWizardState";
      mismatches.push({
        field,
        financialValue,
        wizardValue,
        reason
      });
    }

    if (
      !matched ||
      (financialValue !== "" && financialValue !== null && financialValue !== undefined) ||
      (wizardValue !== "" && wizardValue !== null && wizardValue !== undefined)
    ) {
      rows.push({ field, financialValue, wizardValue, matched });
    }
  }

  const signature = mismatches
    .map((m) => `${m.field}:${String(m.financialValue)}!=${String(m.wizardValue)}`)
    .join("|");

  return {
    isMirrored: mismatches.length === 0,
    checkedCount: allKeys.length,
    matchedCount,
    mismatches,
    rows,
    signature
  };
}

/**
 * Emits a structured warning in the dev console whenever state memories diverge.
 *
 * @param {ReturnType<typeof compareStateMirrorIntegrity>} report
 * @param {string} [uiMode="unknown"]
 * @param {Function} [warnFn=console.warn]
 * @returns {boolean} True if a warning was emitted
 */
export function emitIntegrityWarningIfMismatched(
  report,
  uiMode = "unknown",
  warnFn = console.warn
) {
  if (!report || report.isMirrored || report.mismatches.length === 0) {
    return false;
  }

  warnFn(
    `[AuraGen StateIntegrity] ⚠️ State mismatch detected in "${uiMode}" mode (${report.mismatches.length} field(s) out of sync):`,
    report.mismatches
  );
  return true;
}

/**
 * =============================================================================
 * StateIntegrityOverlay
 * =============================================================================
 * Hidden debug overlay component (toggleable with Ctrl+Shift+M) that continuously
 * verifies financialFormState and aiWizardState remain mirrored in real time.
 * Emits a dev console warning immediately if any mismatch occurs.
 */
export function StateIntegrityOverlay({
  financialFormState = {},
  aiWizardState = {},
  uiMode = "form",
  defaultOpen = false,
  pollIntervalMs = 500,
  onMismatch = null
}) {
  const [isOpen, setIsOpen] = useState(Boolean(defaultOpen));
  const [tick, setTick] = useState(0);
  const lastWarnedSignatureRef = useRef("");

  // Toggle hidden overlay via keyboard shortcut: Ctrl+Shift+M (or Cmd+Shift+M)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  // Periodic background tick for continuous verification
  useEffect(() => {
    if (!pollIntervalMs || pollIntervalMs <= 0) return undefined;
    const timer = setInterval(() => {
      setTick((t) => (t + 1) % 100000);
    }, pollIntervalMs);
    return () => clearInterval(timer);
  }, [pollIntervalMs]);

  const integrity = useMemo(() => {
    void tick;
    return compareStateMirrorIntegrity(financialFormState, aiWizardState);
  }, [financialFormState, aiWizardState, tick]);

  // Flash warning in dev console whenever a mismatch is detected
  useEffect(() => {
    if (!integrity.isMirrored && integrity.signature !== lastWarnedSignatureRef.current) {
      lastWarnedSignatureRef.current = integrity.signature;
      if (process.env.NODE_ENV !== "production") {
        emitIntegrityWarningIfMismatched(integrity, uiMode);
      }
      if (typeof onMismatch === "function") {
        onMismatch(integrity.mismatches, integrity);
      }
    } else if (integrity.isMirrored) {
      lastWarnedSignatureRef.current = "";
    }
  }, [integrity, uiMode, onMismatch]);

  // Hidden by default: render invisible status marker unless opened via Ctrl+Shift+M or mismatch alert
  if (!isOpen) {
    return (
      <div
        data-testid="state-integrity-hidden-sentinel"
        data-mirrored={String(integrity.isMirrored)}
        data-mismatches={String(integrity.mismatches.length)}
        aria-hidden="true"
        className="sr-only"
      />
    );
  }

  const statusBad = !integrity.isMirrored;

  return (
    <aside
      aria-label="React State Integrity Overlay"
      data-testid="state-integrity-overlay"
      className={`fixed top-4 right-4 z-50 w-[92vw] sm:w-[430px] max-h-[75vh] flex flex-col rounded-2xl border shadow-2xl backdrop-blur-xl text-xs overflow-hidden ${
        statusBad
          ? "bg-rose-950/95 border-rose-500/70 text-rose-100 shadow-rose-950/60"
          : "bg-slate-950/95 border-emerald-500/50 text-slate-100 shadow-emerald-950/40"
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-black/25">
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full animate-pulse ${
              statusBad ? "bg-rose-400" : "bg-emerald-400"
            }`}
          />
          <span className="font-bold tracking-wider uppercase text-[11px]">
            State Mirror Integrity
          </span>
          <span
            className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${
              statusBad
                ? "bg-rose-500/30 text-rose-200 border border-rose-400/40"
                : "bg-emerald-500/25 text-emerald-300 border border-emerald-400/40"
            }`}
          >
            {statusBad
              ? `MISMATCH (${integrity.mismatches.length})`
              : `MIRRORED (${integrity.matchedCount}/${integrity.checkedCount})`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
          aria-label="Hide state integrity overlay"
        >
          Hide (Esc)
        </button>
      </div>

      {/* Mode & Shortcut Meta */}
      <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between text-[11px] text-slate-300 font-mono bg-black/15">
        <span>uiMode: {uiMode}</span>
        <span>Toggle: Ctrl+Shift+M</span>
      </div>

      {/* Mismatch Alert */}
      {statusBad && (
        <div className="px-4 py-2.5 bg-rose-900/60 border-b border-rose-500/40 text-rose-100 space-y-1">
          <div className="font-bold text-[11px]">
            ⚠️ Warning: Memory divergence detected! Check dev console.
          </div>
          {integrity.mismatches.map((m) => (
            <div key={m.field} className="font-mono text-[10px] text-rose-200">
              {m.field}: form={JSON.stringify(m.financialValue)} ≠ wizard=
              {JSON.stringify(m.wizardValue)}
            </div>
          ))}
        </div>
      )}

      {/* Side-by-Side Live Memory Table */}
      <div className="overflow-y-auto p-3 space-y-1.5 font-mono text-[11px]">
        {integrity.rows.length === 0 ? (
          <div className="text-slate-400 text-center py-4">
            Both financialFormState and aiWizardState are empty &amp; mirrored.
          </div>
        ) : (
          integrity.rows.map((row) => (
            <div
              key={row.field}
              className={`grid grid-cols-12 gap-2 items-center px-2.5 py-1.5 rounded-lg border ${
                row.matched
                  ? "bg-slate-900/70 border-slate-800"
                  : "bg-rose-900/40 border-rose-500/60"
              }`}
            >
              <span className="col-span-4 truncate font-semibold text-indigo-300">
                {row.field}
              </span>
              <span className="col-span-3 truncate text-slate-200" title={String(row.financialValue)}>
                {String(row.financialValue || "∅")}
              </span>
              <span className="col-span-3 truncate text-cyan-300" title={String(row.wizardValue)}>
                {String(row.wizardValue || "∅")}
              </span>
              <span
                className={`col-span-2 text-right font-bold ${
                  row.matched ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {row.matched ? "SYNC" : "DIFF"}
              </span>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}

StateIntegrityOverlay.propTypes = {
  financialFormState: PropTypes.object,
  aiWizardState: PropTypes.object,
  uiMode: PropTypes.string,
  defaultOpen: PropTypes.bool,
  pollIntervalMs: PropTypes.number,
  onMismatch: PropTypes.func
};

export default StateIntegrityOverlay;
