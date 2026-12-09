# `TelemetryDebugPanel` Developer Cockpit Guide

**Author:** Raksha R. (Senior Frontend Lead)  
**Files:** [`frontend/src/components/TelemetryDebugPanel.js`](../frontend/src/components/TelemetryDebugPanel.js) & [`TelemetryDebugPanel.jsx`](../frontend/src/components/TelemetryDebugPanel.jsx)

---

## 1. Overview & Toggle Controls

`TelemetryDebugPanel` renders a non-intrusive floating pill (`Debug HUD`) fixed in the bottom-right corner (`fixed bottom-4 right-4 z-50 print:hidden`) showing live `Score` and `Mode`, with `aria-expanded="false"` and an accessible `aria-label`.
- **Open Panel:** Click the floating `Debug HUD` pill button.
- **Switch Tabs:** Navigate between `Telemetry & Mode`, `Generation & Cache`, and `Fallback Health` tabs via an ARIA `role="tablist"` bar (`role="tab"`, `aria-selected`).
- **Close Panel:** Click the header close button (`aria-label="Close debug panel"`) or press **`Escape`** while expanded.

## 2. Props & Displayed Diagnostic Telemetry

- **Cognitive Load Score & Raw Score:** Displays real-time smoothed `score` (`0–100`), `rawScore`, and `threshold` (default: `70`).
- **Active UI Mode (`uiMode`):** `"form" | "loading" | "wizard" | "fallback-template"`.
- **Generation Latency (`generationTiming`):** Exposes `durationMs` between threshold trigger and component mount.
- **AST Cache & Fallback Health:** Displays `cachedStatus`, `fallbackStatus`, `activeField`, and `isGenerating` flag.
- **Diagnostic Simulation Triggers:** Supports `onResetTelemetry`, `onSimulateTimeout`, and `onSimulateValidationFailure` callbacks for deterministic resilience testing.
