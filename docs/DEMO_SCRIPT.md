# AuraGen National Project Demonstration Script

**Presenter:** Raksha R. (Senior Frontend Lead)  
**Audience:** Technical Evaluators & Project Review Board

---

## Demonstration Script (5-Minute Walkthrough)

### 1. Introduction (0:00 – 1:00)
- *"Welcome to AuraGen: Interfaces That Understand You."*
- Show the 21-field **Commercial Credit Disclosure** application on the `#080B16` dark interface.
- Highlight the **Telemetry HUD** showing `WS Connected` and baseline `Normal Flow` score (`< 50` pts).

### 2. Simulating User Confusion (1:00 – 2:30)
- Click **`Simulate Confused User`** (or **`⚡ 1-Click Spike`** for immediate demonstration).
- Point out erratic cursor velocity variance, active field hesitation dwell, and rage-click bursts inside the `10s` rolling window.
- Observe the `CognitiveScoreGauge` climbing from `Normal Flow` (`0–49`) -> `Elevated Load` (`50–69`) -> `High Friction` (`>= 70`).

### 3. The Generative UI Morph (2:30 – 3:30)
- Watch the score breach the configured `70`-pt threshold.
- The glassmorphic `SimplifyingOverlay` appears: *"AuraGen detected interaction difficulty. Simplifying your experience..."*.
- The 21-field form scales down (`scale: 0.94`, `350ms`) and morphs into the 3-step **`ConversationalWizard`** using spring physics.

### 4. Step Navigation & Bidirectional Revert (3:30 – 4:30)
- Enter or edit `annualIncome` in Step 1, advance to Step 2 and Step 3 with horizontal slide animations.
- Click **`← Back to Original Form`** (or press `Escape`): demonstrate 100% value preservation across all 21 fields with zero page reload.

### 5. Debug HUD & 4-Second Fallback Check (4:30 – 5:00)
- Click the bottom-right **`Debug HUD`** pill (`TelemetryDebugPanel`, press `Escape` to collapse) to inspect `uiMode`, `generationTiming`, and test simulated `4s` timeout / `validation_failed` fallback recovery.
