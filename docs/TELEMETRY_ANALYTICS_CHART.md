# `TelemetryAnalyticsChart` Time-Series Visualization

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/components/TelemetryAnalyticsChart.jsx`](../frontend/src/components/TelemetryAnalyticsChart.jsx)

---

## 1. Overview

`TelemetryAnalyticsChart` plots the rolling 60-second time series of Cognitive Load Scores alongside summary cards and normalized channel metrics.

## 2. SVG Geometry & Chart Invariants

- **Canvas Geometry:** Responsive SVG (`width = 480`, `height = 130`, `padding = 12`) mapping `score` `[0, 100]` over the active `telemetryHistory` slice.
- **Threshold Reference Line:** Horizontal marker positioned dynamically at `thresholdY` (default: `70` pts).
- **Trend Curve & Area Fill:** Smooth polyline path paired with gradient SVG `<path>` fill underneath.
- **Trigger & Session Mode Markers:** Highlights points where `isTriggered`, `isThresholdReached`, or `score >= threshold` occurs, visually distinguishing `confused` vs `calm` frames.
- **Real-Time Statistical Summary Bar:** Displays `Average` (`avgScore` pts), `Peak` (`peakScore` pts), `Triggers` (`triggerCount`), and `totalSamples`.
- **Audit Export:** Header **`Export CSV`** action invokes `onExportCSV` (`downloadCSVReport`) to download the rolling buffer.
