# AuraGen Telemetry Architecture Diagram & Flow Guide

**Author:** Raksha R. (Senior Frontend Lead)  
**Module:** [`frontend/src/hooks/useTelemetry.js`](../frontend/src/hooks/useTelemetry.js)

---

## 1. End-to-End Telemetry Pipeline Flow

```text
[User Input / Cursor] ──(100ms Gate)──> [Velocity & Heading Calculation]
                                                      │
                                                      ▼
[Active Field Focus]  ──(Dwell Timer)─> [Hesitation Measurement]
                                                      │
                                                      ▼
[Mouse Click Stream]  ──(Radius / Time)─> [Rage Click Clustering]
                                                      │
                                                      ▼
[10-Second Rolling Window] ─────────────> [FIFO Queue Pruning]
                                                      │
                                                      ▼
[Metric Normalization] ─────────────────> [Weighted Score Sum (0-100)]
                                                      │
                                                      ▼
[Asymmetric Smoothing Filter] ──────────> [Smoothed Cognitive Load Score]
                                                      │
                                                      ▼
[Threshold Evaluator (>= 70)] ──────────> [onThreshold Trigger / Cooldown (60s)]
```

## 2. Ingestion Subsystems & Memory Bounds

1. **MouseMove Gating:** Samples pointer positions at a minimum `100ms` cadence via `performance.now()` to prevent main-thread saturation.
2. **Velocity Tracking:** Computes instantaneous distance over delta time, capped at `15,000 px/s` and bounded in `velocitySamples` (`<= 250` entries).
3. **Heading Deflection:** Registers sharp direction reversals when travel exceeds `8px` and heading change `|deltaTheta| > 45 deg` (`directionEvents <= 100` entries).
4. **Hesitation Timer:** Measures continuous idle dwell on `activeField` since `lastInteractionTime` (`keydown` or pointer action resets the dwell clock).
5. **Rage Click Engine:** Detects clusters of `>= 3` clicks within `1,000ms` inside a `35px` Euclidean radius (`clickEvents <= 50`, `rageClickIncidents <= 20`).
6. **Minimum Activity & Cooldown:** Enforces `minInteractions >= 2` before scoring activates, and suppresses duplicate triggers for `60,000ms` after a breach until hysteresis resets below `85%` of threshold.
7. **Asymmetric Exponential Smoothing:** Uses fast attack (`alpha <= 0.45`) for rising friction and gentle decay (`alpha = 0.65`) for calming intervals.
