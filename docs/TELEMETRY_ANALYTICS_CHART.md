# `TelemetryAnalyticsChart` Time-Series Visualization

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/components/TelemetryAnalyticsChart.jsx`](../frontend/src/components/TelemetryAnalyticsChart.jsx)

---

## 1. Overview

`TelemetryAnalyticsChart` plots the rolling 60-second time series of Cognitive Load Scores alongside summary cards and normalized channel metrics.

## 2. SVG Geometry & Chart Invariants

- **Canvas Geometry & Input Safety:** Responsive SVG (`width = 480`, `height = 130`, `padding = 12`) mapping `score` `[0, 100]` over the active `telemetryHistory` slice (`Array.isArray` guarded, with `Number.isFinite` clamping on point scores and `threshold` so non-finite entries cannot corrupt SVG paths or summary stats).
- **Accessible SVG Labeling:** Exposes `role="img"` and a dynamic `aria-label` summarizing sample count.
- **Threshold Reference Line & Dynamic Legend:** Horizontal marker positioned dynamically at `thresholdY` (`safeThreshold` clamped `[0, 100]`, default `70` pts), mirrored in the footer `Friction Zone (≥{safeThreshold})` pill.
- **Trend Curve & Area Fill:** Smooth polyline path paired with gradient SVG `<path>` fill underneath.
- **Trigger & Session Mode Markers:** Highlights points where `isTriggered`, `isThresholdReached`, or `score >= safeThreshold` occurs, visually distinguishing `confused` vs `calm` frames.
- **Real-Time Statistical Summary Bar:** Displays `Average` (`avgScore` pts), `Peak` (`peakScore` pts), `Triggers` (`triggerCount`), and `totalSamples`.
- **Audit Export:** Header **`Export CSV`** action invokes `onExportCSV` (`downloadCSVReport`) to download the rolling buffer.
