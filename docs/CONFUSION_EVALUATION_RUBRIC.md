# Confusion vs Calm User Evaluation Rubric

**Author:** Raksha R. (Senior Frontend Lead)  
**Scope:** Evaluator & National Demonstration Guidelines  
**Implementation:** [`frontend/src/utils/telemetrySimulator.js`](../frontend/src/utils/telemetrySimulator.js)

---

## 1. Evaluation Benchmark Criteria

| Evaluation Dimension | Calm User Benchmark | Confused User Benchmark | Verification Method |
| :--- | :--- | :--- | :--- |
| **Cognitive Load Score** | Remains low: **8–18 pts** (`<= 25`) | Spikes rapidly: **75–88 pts** (`>= 70`) | `CognitiveScoreGauge` & Telemetry HUD |
| **Score Delta ($\Delta$)** | Baseline stability | $\Delta \ge 50\text{ pts}$ separation | Telemetry Comparison Banner |
| **Velocity Profile** | Smooth elliptical flow: ~`120–240 px/s` | Erratic zig-zag bursts: `270–675 px/tick` | `TelemetryDebugPanel` & Chart |
| **Hesitation Dwell** | Short deliberate cadence (`< 1,500 ms`) | Extended idle pause (`3,000–7,000 ms` phase) | `TelemetryHUD` metric card |
| **Rage Clicking** | `0` incidents; 1 deliberate click / 4s | Rapid bursts (`>= 140ms` intervals in 7.5s–11s) | Rage Clicks metric card |
| **UI Transformation** | Full 21-field form remains stable | Smooth morph into 3-step Conversational Wizard | Glassmorphic overlay & wizard |

## 2. Simulator Timeline & Default Configuration

Both deterministic simulators run on a **`100ms` tick interval** for a default **`15,000ms` (15-second)** duration:

- **`simulateConfusion(options)` Phases:**
  - **`erratic_motion` (`0s–3s` and `11s–15s`):** Sinusoidal oscillations combined with random burst multipliers and occasional off-target misclicks.
  - **`hesitation` (`3s–7s`):** Micro-jitter (`<= 6px`) simulating an undecided user hunting for disclosure details while paused on an input.
  - **`rage_clicks` (`7.5s–11s`):** High-frequency synthetic clicks spaced every `>= 140ms` within a tight spatial cluster to trigger rage-click detection.
- **`simulateCalmUser(options)` Phase (`smooth_flow`):**
  - Follows a smooth continuous elliptical curve around `(500, 350)` with deliberate, spaced single clicks every `4,000ms`.
