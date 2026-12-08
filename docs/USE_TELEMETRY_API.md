# `useTelemetry` React Hook API Reference

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/hooks/useTelemetry.js`](../frontend/src/hooks/useTelemetry.js)

---

## 1. Hook Signature

```typescript
function useTelemetry(options: TelemetryOptions): TelemetryReturn
```

### Options (`TelemetryOptions`)
- `sessionId` (`string`): Active user session identifier sent with WebSocket telemetry frames.
- `activeField` (`string`, default: `""`): Focused form input name used for active hesitation dwell tracking.
- `threshold` (`number`, default: `70`): Cognitive Load Score threshold triggering adaptive UI transformation.
- `weights` (`object`, default: `DEFAULT_WEIGHTS`): Metric weight configuration accepting either point values (summing to `100`) or normalized fractions (summing to `1.0`).
- `streamIntervalMs` (`number`, default: `1000`): Cadence in milliseconds for WebSocket telemetry dispatch and rolling history updates.
- `windowDurationMs` (`number`, default: `10000`): Rolling time window duration for FIFO metric aggregation.
- `smoothingAlpha` (`number`, default: `0.65`): Base exponential smoothing factor (`alpha`); rising scores use `Math.min(alpha, 0.45)` for fast attack.
- `cooldownMs` (`number`, default: `60000`): Minimum cooldown duration in milliseconds after a threshold breach.
- `minInteractions` (`number`, default: `2`): Minimum real interactions required before scoring exits cold-start idle state.
- `isConnected` (`boolean`, default: `false`): Active WebSocket connection status flag gating outbound dispatches.
- `sendTelemetry` (`function`): Transport callback emitting the formatted telemetry snapshot over WebSocket.
- `onThreshold` (`function`): Callback fired once when the smoothed score crosses `threshold` outside cooldown.

### Return Values (`TelemetryReturn`)
- `telemetrySnapshot` (`object`): Latest computed telemetry state containing:
  - `metrics`: Raw rolling channels (`mouseVelocity`, `velocityVariance`, `hesitationMs`, `rageClicks`, `clickErrorRate`, `directionChanges`).
  - `normalizedMetrics`: Channel scores scaled `[0, 100]` (`velocityVariance`, `hesitation`, `rageClicks`, `clickErrorRate`, `directionChanges`).
  - `cognitiveLoadScore` (`number`): Smoothed `[0, 100]` integer score.
  - `rawScore` (`number`): Unsmoothed instantaneous weighted score.
  - `activeField`, `threshold`, `isTriggered`, `isCooldownActive`, `cooldownRemaining`, `hasMinimumActivity`.
- `simulationMode` (`string`): Current simulation status (`"idle"` | `"confused"` | `"calm"`).
- `telemetryHistory` (`array`): Up to 60 seconds of rolling time-series snapshots for charts and CSV export.
- `startConfusionSimulation` (`function`): Initiates progressive confusion simulation (`simulateConfusion`).
- `startCalmSimulation` (`function`): Initiates steady optimal-flow simulation (`simulateCalmUser`).
- `stopSimulation` (`function`): Stops any active simulator loop and restores `simulationMode` to `"idle"`.
- `triggerSimulatedFriction` (`function`): One-click helper injecting a synthetic high-friction telemetry spike for rapid demo testing.
- `resetTelemetry` (`function`): Clears all rolling sample buffers, cooldown timers, and resets the score to `0`.

---

## 2. Exported Pure Helper Functions

In addition to `useTelemetry`, [`useTelemetry.js`](../frontend/src/hooks/useTelemetry.js) exports calibrated pure functions for unit testing and server-side verification:

- `DEFAULT_WEIGHTS`: `{ velocityVariance: 25, directionChanges: 20, hesitation: 25, rageClicks: 20, clickErrorRate: 10 }`
- `normalizeTelemetryMetrics(metrics)`: Normalizes raw channels into `[0, 100]` (`NaN`/non-finite safe, with standard deviation scaling against `600 px/s` when `velocityVariance > 2500`).
- `computeCognitiveLoadScore(metrics, customWeights)`: Computes weighted, clamped `[0, 100]` raw score supporting both point and fractional weights (falling back to defaults for non-finite or negative weights).
- `applyExponentialSmoothing(prevScore, rawScore, alpha = 0.65)`: Asymmetric smoothing guard (`NaN` and `Infinity` safe, clamping `alpha` within `[0, 1]` with `0.65` default) using fast attack (`<= 0.45`) and gentle decay (`0.65`).
- `simulateConfusion` / `simulateCalmUser` (`telemetrySimulator.js`): Return controller `{ stop, isRunning, getFrames }` (with `simulateConfusion` also exposing `getStats()` for `{ elapsedMs, framesCount, rageClickCounter }`).
