# `CognitiveScoreGauge` Visual Component Architecture

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/components/CognitiveScoreGauge.jsx`](../frontend/src/components/CognitiveScoreGauge.jsx)

---

## 1. Component Overview

The `CognitiveScoreGauge` renders a glowing circular SVG progress dial inside a dark glassmorphic surface (`bg-[#11172A]/90`) to visualize the user's real-time Cognitive Load Score (`0–100`) alongside live sampling and cooldown indicators.

## 2. Visual Specifications & Threshold Bands

- **SVG Geometry & Numerical Safety:** Fixed `viewBox="0 0 160 160"` rotated `-90 deg` (starting from 12 o'clock) with `radius = 60` (`circumference = 2 * Math.PI * 60 ≈ 376.99`) and dynamic `strokeDashoffset`. Non-finite `score`, `rawScore`, or `threshold` inputs are sanitized via `Number.isFinite` and clamped cleanly (`[0, 100]`, default threshold `70`) so SVG coordinates never render `NaN`.
- **ARIA Meter Accessibility:** Wraps the gauge dial in `role="meter"` with `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"`, and a live `aria-label` announcing score and status band.
- **Gradient Strokes & Glow:**
  - `optimalGrad`: `#25D9E8` -> `#8057FF` -> `#B69CFF`
  - `elevatedGrad`: `#8057FF` -> `#F59E0B`
  - `highGrad`: `#8057FF` -> `#FF647C` -> `#F43F5E`
  - `violetGlow`: SVG `<feGaussianBlur stdDeviation="3.5" />` glow filter.
- **Cyan Live Activity Pulse:** `#25D9E8` animated ping/dot displaying `"Idle • Awaiting Input"`, `"Live Sampling"`, or `"Simulating: <mode>"`.
- **Dynamic Status Pill Bands:** Applied directly to the outer pill container (`statusInfo.badge`):
  - **`Normal Flow` (`0–49`, `score < 50`):** Emerald badge indicating smooth interaction cadence.
  - **`Elevated Load` (`50–69`, `50 <= score < threshold`):** Amber warning badge indicating emerging hesitation.
  - **`High Friction` (`70–100`, `score >= threshold`):** Rose pulsing badge indicating threshold breach and active self-healing.
- **Radial Threshold & Cooldown Badges:** Positions a radial tick on the ring circumference at `(safeThreshold / 100) * 360 - 90` degrees, and swaps the threshold readout for an animated `Cooldown {cooldownRemaining}s` pill when cooldown is active.
