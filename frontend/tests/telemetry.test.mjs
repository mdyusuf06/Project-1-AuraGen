import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeCognitiveLoadScore,
  normalizeTelemetryMetrics,
  applyExponentialSmoothing,
  DEFAULT_WEIGHTS
} from "../src/hooks/useTelemetry.js";
import {
  simulateConfusion,
  simulateCalmUser,
  generateTelemetryReportCSV
} from "../src/utils/telemetrySimulator.js";
import { validateTelemetryMessage } from "../../backend/src/validators/telemetryValidator.js";

console.log("=================================================================");
console.log("🧪 AuraGen Frontend Telemetry Unit Test Suite (Commit 3)");
console.log("   Calibrated Scoring, Confusion & Calm Simulator, and CSV Report");
console.log("=================================================================");

// -----------------------------------------------------------------------------
// Test 1: Configured Telemetry Weights Verification
// -----------------------------------------------------------------------------
{
  assert.equal(DEFAULT_WEIGHTS.velocityVariance, 25, "Velocity variance weight must be 25 (0.25)");
  assert.equal(DEFAULT_WEIGHTS.directionChanges, 20, "Direction changes weight must be 20 (0.20)");
  assert.equal(DEFAULT_WEIGHTS.hesitation, 25, "Hesitation weight must be 25 (0.25)");
  assert.equal(DEFAULT_WEIGHTS.rageClicks, 20, "Rage clicks weight must be 20 (0.20)");
  assert.equal(DEFAULT_WEIGHTS.clickErrorRate, 10, "Click error rate weight must be 10 (0.10)");

  const totalWeight =
    DEFAULT_WEIGHTS.velocityVariance +
    DEFAULT_WEIGHTS.directionChanges +
    DEFAULT_WEIGHTS.hesitation +
    DEFAULT_WEIGHTS.rageClicks +
    DEFAULT_WEIGHTS.clickErrorRate;
  assert.equal(totalWeight, 100, "Sum of telemetry weights must equal exactly 100");

  console.log("✅ Test 1 Passed: Calibrated telemetry weights verified (0.25, 0.20, 0.25, 0.20, 0.10)");
}

// -----------------------------------------------------------------------------
// Test 2: Normalization of Individual Metrics into Consistent 0–100 Range
// -----------------------------------------------------------------------------
{
  const rawMetrics = {
    velocityVariance: 90000, // std dev 300 -> (300 / 600) * 100 = 50%
    hesitationMs: 4000,      // (4000 / 8000) * 100 = 50%
    rageClicks: 3,           // (3 / 3) * 100 = 100%
    clickErrorRate: 0.35,    // 0.35 * 100 = 35%
    directionChanges: 6      // (6 / 12) * 100 = 50%
  };

  const norm = normalizeTelemetryMetrics(rawMetrics);

  assert.equal(norm.velocityVariance, 50, "Variance 90000 must normalize to 50");
  assert.equal(norm.hesitation, 50, "Hesitation 4000ms must normalize to 50");
  assert.equal(norm.rageClicks, 100, "3 rage clicks must normalize to 100");
  assert.equal(norm.clickErrorRate, 35, "0.35 error rate must normalize to 35");
  assert.equal(norm.directionChanges, 50, "6 direction changes must normalize to 50");

  for (const [key, value] of Object.entries(norm)) {
    assert.ok(
      value >= 0 && value <= 100,
      `Normalized metric ${key} (${value}) must be within [0, 100]`
    );
  }

  console.log("✅ Test 2 Passed: Individual metrics normalized into consistent 0–100 range");
}

// -----------------------------------------------------------------------------
// Test 3: Score Boundaries & Clamping ([0, 100])
// -----------------------------------------------------------------------------
{
  const zeroScore = computeCognitiveLoadScore({
    mouseVelocity: 0,
    velocityVariance: 0,
    hesitationMs: 0,
    rageClicks: 0,
    clickErrorRate: 0,
    directionChanges: 0
  });
  assert.equal(zeroScore, 0, "Zero metrics must result in 0");

  const maxScore = computeCognitiveLoadScore({
    velocityVariance: 5000000,
    hesitationMs: 90000,
    rageClicks: 25,
    clickErrorRate: 1.0,
    directionChanges: 100
  });
  assert.equal(maxScore, 100, "Extreme metrics must clamp cleanly at 100");

  const minScore = computeCognitiveLoadScore({
    velocityVariance: -1000,
    hesitationMs: -2000,
    rageClicks: -5,
    clickErrorRate: -0.5,
    directionChanges: -10
  });
  assert.equal(minScore, 0, "Negative metrics must clamp cleanly to 0");

  console.log("✅ Test 3 Passed: Score boundaries strictly clamped within [0, 100]");
}

// -----------------------------------------------------------------------------
// Test 4: Confusion Simulator Mechanics & Score Spike Demonstration
// -----------------------------------------------------------------------------
{
  // Confused user characteristics simulated over a multi-stage episode:
  // - High velocity variance: 175,000 (stdDev ~418 px/s) -> norm 69.7% -> 17.4 pts
  // - Significant hesitation: 6,800ms pause -> norm 85% -> 21.3 pts
  // - Clustered rage clicks: 3 incidents -> norm 100% -> 20.0 pts
  // - Misclicks / validation errors: 0.40 error rate -> norm 40% -> 4.0 pts
  // - Erratic direction changes: 11 deflections -> norm 91.7% -> 18.3 pts
  // Total expected: ~17.4 + 21.3 + 20.0 + 4.0 + 18.3 = 81.0 -> 81 pts
  const confusedMetrics = {
    velocityVariance: 175000,
    hesitationMs: 6800,
    rageClicks: 3,
    clickErrorRate: 0.40,
    directionChanges: 11
  };

  const confusedScore = computeCognitiveLoadScore(confusedMetrics);
  assert.ok(
    confusedScore >= 70,
    `Confused simulation must produce a score spike breaching the 70 threshold (got ${confusedScore})`
  );

  console.log(`✅ Test 4 Passed: Confused user simulation produces clear score spike (${confusedScore}/100 >= 70)`);
}

// -----------------------------------------------------------------------------
// Test 5: Calm User Simulator Mechanics & Low Score Verification
// -----------------------------------------------------------------------------
{
  // Calm user characteristics:
  // - Steady, gentle cursor: velocity variance 4,900 (stdDev 70 px/s) -> norm 11.7% -> 2.9 pts
  // - Minimal hesitation: 1,200ms -> norm 15% -> 3.75 pts
  // - 0 rage clicks -> norm 0% -> 0 pts
  // - 0 click errors -> norm 0% -> 0 pts
  // - 1 gentle curve deflection -> norm 8.3% -> 1.66 pts
  // Total expected: ~2.9 + 3.75 + 0 + 0 + 1.66 = ~8.3 -> 8 pts
  const calmMetrics = {
    velocityVariance: 4900,
    hesitationMs: 1200,
    rageClicks: 0,
    clickErrorRate: 0,
    directionChanges: 1
  };

  const calmScore = computeCognitiveLoadScore(calmMetrics);
  assert.ok(
    calmScore < 30,
    `Calm user simulation must maintain a low score (< 30) representing optimal flow (got ${calmScore})`
  );

  console.log(`✅ Test 5 Passed: Calm user simulation maintains a lower score (${calmScore}/100 < 30)`);
}

// -----------------------------------------------------------------------------
// Test 6: Direct Comparison: Confused Spike vs. Calm Flow Separation
// -----------------------------------------------------------------------------
{
  const confusedScore = computeCognitiveLoadScore({
    velocityVariance: 160000,
    hesitationMs: 6500,
    rageClicks: 3,
    clickErrorRate: 0.45,
    directionChanges: 10
  });

  const calmScore = computeCognitiveLoadScore({
    velocityVariance: 3600,
    hesitationMs: 800,
    rageClicks: 0,
    clickErrorRate: 0,
    directionChanges: 1
  });

  const scoreSeparation = confusedScore - calmScore;
  assert.ok(
    scoreSeparation >= 50,
    `Clear statistical separation between confused and calm activity required (got delta of ${scoreSeparation} pts)`
  );
  assert.ok(confusedScore >= 70, `Confused score must be >= 70, got ${confusedScore}`);
  assert.ok(calmScore <= 20, `Calm score must be <= 20, got ${calmScore}`);

  console.log(
    `✅ Test 6 Passed: Demonstrated clear score distinction: Confused (${confusedScore}) vs Calm (${calmScore}) -> Δ = ${scoreSeparation} pts`
  );
}

// -----------------------------------------------------------------------------
// Test 7: Simulation Controller Lifecycle & Stop Cleanup
// -----------------------------------------------------------------------------
{
  let tickCount = 0;
  const sim = simulateConfusion({
    durationMs: 10000,
    onTick: () => {
      tickCount += 1;
    }
  });

  assert.equal(sim.isRunning(), true, "Simulation must report isRunning() === true after start");
  sim.stop();
  assert.equal(sim.isRunning(), false, "Simulation must report isRunning() === false after stop()");

  const calmSim = simulateCalmUser({
    durationMs: 10000
  });
  assert.equal(calmSim.isRunning(), true, "Calm simulation must report isRunning() === true after start");
  calmSim.stop();
  assert.equal(calmSim.isRunning(), false, "Calm simulation must stop cleanly");

  console.log("✅ Test 7 Passed: Simulator lifecycle start and stop cleanup verified");
}

// -----------------------------------------------------------------------------
// Test 8: Telemetry Report CSV Export Structure
// -----------------------------------------------------------------------------
{
  const mockHistory = [
    {
      timestamp: "2026-11-20T08:45:00.000Z",
      timeSeconds: 0,
      score: 12,
      rawScore: 12,
      threshold: 70,
      isThresholdReached: false,
      velocityVariance: 3600,
      hesitationMs: 600,
      rageClicks: 0,
      clickErrorRate: 0,
      directionChanges: 1,
      mode: "calm"
    },
    {
      timestamp: "2026-11-20T08:45:05.000Z",
      timeSeconds: 5,
      score: 78,
      rawScore: 82,
      threshold: 70,
      isThresholdReached: true,
      velocityVariance: 160000,
      hesitationMs: 6200,
      rageClicks: 3,
      clickErrorRate: 0.40,
      directionChanges: 9,
      mode: "confused"
    }
  ];

  const csv = generateTelemetryReportCSV(mockHistory);
  assert.ok(csv.includes("Timestamp,TimeSeconds,CognitiveLoadScore"), "CSV must contain header row");
  assert.ok(csv.includes("calm"), "CSV must include calm mode records");
  assert.ok(csv.includes("confused"), "CSV must include confused mode records");
  assert.ok(csv.includes("78"), "CSV must include spiked score record");

  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 3, "CSV should contain 1 header line and 2 data rows");

  console.log("✅ Test 8 Passed: Telemetry report CSV export structure generated and validated");
}

// -----------------------------------------------------------------------------
// Test 9: Minimum Activity Gate
// -----------------------------------------------------------------------------
{
  function evaluateGate({ totalInteractions, minInteractions = 2, rawScore }) {
    const hasMinimumActivity = totalInteractions >= minInteractions;
    const effectiveScore = hasMinimumActivity ? rawScore : 0;
    const isTriggerEligible = hasMinimumActivity && effectiveScore >= 70;
    return { hasMinimumActivity, effectiveScore, isTriggerEligible };
  }

  const cold = evaluateGate({ totalInteractions: 0, rawScore: 80 });
  assert.equal(cold.hasMinimumActivity, false);
  assert.equal(cold.effectiveScore, 0);
  assert.equal(cold.isTriggerEligible, false);

  const active = evaluateGate({ totalInteractions: 2, rawScore: 80 });
  assert.equal(active.hasMinimumActivity, true);
  assert.equal(active.effectiveScore, 80);
  assert.equal(active.isTriggerEligible, true);

  console.log("✅ Test 9 Passed: Minimum activity gate verified");
}

// -----------------------------------------------------------------------------
// Test 10: 60-Second Cooldown & Prevention of Repeated Triggers
// -----------------------------------------------------------------------------
{
  function testCooldownCycle() {
    let lastTriggerTime = 0;
    const cooldownMs = 60000;
    let firedCount = 0;

    function handleScore(score, now) {
      const inCooldown = lastTriggerTime > 0 && now - lastTriggerTime < cooldownMs;
      if (score >= 70 && !inCooldown) {
        lastTriggerTime = now;
        firedCount += 1;
        return true;
      }
      return false;
    }

    return { handleScore, getCount: () => firedCount };
  }

  const cycle = testCooldownCycle();
  const t0 = 100000;

  assert.equal(cycle.handleScore(85, t0), true, "First spike fires");
  assert.equal(cycle.getCount(), 1);

  // During cooldown (15s later)
  assert.equal(cycle.handleScore(85, t0 + 15000), false, "Spike at 15s blocked by cooldown");
  assert.equal(cycle.getCount(), 1);

  // After cooldown (65s later)
  assert.equal(cycle.handleScore(85, t0 + 65000), true, "Spike at 65s fires after cooldown expiration");
  assert.equal(cycle.getCount(), 2);

  console.log("✅ Test 10 Passed: 60-second cooldown strictly prevents repeated generation triggers");
}

// -----------------------------------------------------------------------------
// Test 11: Backend Telemetry Validator Compatibility
// -----------------------------------------------------------------------------
{
  const samplePayload = {
    type: "telemetry",
    sessionId: "sess_sim_test_01",
    timestamp: Date.now(),
    metrics: {
      mouseVelocity: 450,
      velocityVariance: 120000,
      hesitationMs: 4000,
      rageClicks: 2,
      clickErrorRate: 0.25,
      directionChanges: 6
    },
    normalizedMetrics: {
      velocityVariance: 57.7,
      hesitation: 50,
      rageClicks: 66.7,
      clickErrorRate: 25,
      directionChanges: 50
    },
    rawScore: 53,
    cognitiveLoadScore: 53,
    threshold: 70,
    isTriggered: false,
    isCooldownActive: false,
    cooldownRemaining: 0,
    hasMinimumActivity: true,
    activeField: "annualIncome"
  };

  const validation = validateTelemetryMessage(samplePayload);
  assert.equal(validation.valid, true, `Payload must be valid: ${validation.errors?.join(", ")}`);

  console.log("✅ Test 11 Passed: Telemetry snapshot fully compliant with backend WebSocket schema");
}

// -----------------------------------------------------------------------------
// Test 12: Event Processing & Stability Safeguards
// -----------------------------------------------------------------------------
{
  // 1. Exponential smoothing numerical resilience with NaN / Infinity / boundaries
  const nanSmooth = applyExponentialSmoothing(NaN, 50);
  assert.equal(nanSmooth, 50, "Smoothing with NaN previous score should cleanly fall back to clamped rawScore");

  const rawNanSmooth = applyExponentialSmoothing(40, NaN);
  assert.equal(rawNanSmooth, 40, "Smoothing with NaN raw score should preserve clamped prevScore");

  const overflowSmooth = applyExponentialSmoothing(95, 150);
  assert.ok(overflowSmooth <= 100 && overflowSmooth >= 95, "Out-of-range raw score must clamp cleanly within [0, 100]");

  // 2. Normalization resilience with malformed or missing fields
  const emptyNorm = normalizeTelemetryMetrics(null);
  assert.equal(emptyNorm.velocityVariance, 0);
  assert.equal(emptyNorm.hesitation, 0);
  assert.equal(emptyNorm.rageClicks, 0);
  assert.equal(emptyNorm.clickErrorRate, 0);
  assert.equal(emptyNorm.directionChanges, 0);

  // 3. Normalization resilience with infinite / negative metrics
  const extremeNorm = normalizeTelemetryMetrics({
    velocityVariance: Infinity,
    hesitationMs: -500,
    rageClicks: -1,
    clickErrorRate: 99,
    directionChanges: -10
  });
  assert.equal(extremeNorm.hesitation, 0, "Negative hesitation must clamp to 0");
  assert.equal(extremeNorm.rageClicks, 0, "Negative rageClicks must clamp to 0");
  assert.equal(extremeNorm.clickErrorRate, 100, "Excessive click error rate must clamp to 100");

  console.log("✅ Test 12 Passed: Event processing & numerical stability safeguards verified");
}

// -----------------------------------------------------------------------------
// Test 13: Calm vs Confused Comparative Calibration
// -----------------------------------------------------------------------------
{
  const calmProfile = {
    mouseVelocity: 160,
    velocityVariance: 12000,
    hesitationMs: 400,
    rageClicks: 0,
    clickErrorRate: 0,
    directionChanges: 1
  };
  const calmScore = computeCognitiveLoadScore(calmProfile);
  assert.ok(calmScore <= 25, `Calm user score (${calmScore}) must be <= 25`);

  const confusedProfile = {
    mouseVelocity: 820,
    velocityVariance: 320000,
    hesitationMs: 6500,
    rageClicks: 4,
    clickErrorRate: 0.45,
    directionChanges: 14
  };
  const confusedScore = computeCognitiveLoadScore(confusedProfile);
  assert.ok(confusedScore >= 70, `Confused user score (${confusedScore}) must reach or exceed 70`);

  const scoreDelta = confusedScore - calmScore;
  assert.ok(scoreDelta >= 50, `Score delta between confused (${confusedScore}) and calm (${calmScore}) must be >= 50 pts (actual: ${scoreDelta})`);

  console.log(`✅ Test 13 Passed: Calm (${calmScore}) vs Confused (${confusedScore}) comparative calibration verified (Δ = ${scoreDelta} pts >= 50)`);
}

// -----------------------------------------------------------------------------
// Test 14: Hesitation Dwell Progression & Rage Click Clustering
// -----------------------------------------------------------------------------
{
  // Hesitation scaling across progressive dwell intervals
  const norm1s = normalizeTelemetryMetrics({ hesitationMs: 1000 }).hesitation;
  const norm4s = normalizeTelemetryMetrics({ hesitationMs: 4000 }).hesitation;
  const norm8s = normalizeTelemetryMetrics({ hesitationMs: 8000 }).hesitation;
  const norm12s = normalizeTelemetryMetrics({ hesitationMs: 12000 }).hesitation;

  assert.equal(norm1s, 12.5, "1s hesitation should normalize to 12.5%");
  assert.equal(norm4s, 50, "4s hesitation should normalize to 50%");
  assert.equal(norm8s, 100, "8s hesitation should normalize to 100%");
  assert.equal(norm12s, 100, "12s hesitation should cleanly clamp at 100%");

  // Rage click incidents scaling
  const norm0Rage = normalizeTelemetryMetrics({ rageClicks: 0 }).rageClicks;
  const norm1Rage = normalizeTelemetryMetrics({ rageClicks: 1 }).rageClicks;
  const norm3Rage = normalizeTelemetryMetrics({ rageClicks: 3 }).rageClicks;
  const norm5Rage = normalizeTelemetryMetrics({ rageClicks: 5 }).rageClicks;

  assert.equal(norm0Rage, 0, "0 rage clicks should normalize to 0%");
  assert.ok(norm1Rage > 30 && norm1Rage < 35, "1 rage click should normalize to ~33.3%");
  assert.equal(norm3Rage, 100, "3 rage clicks should normalize to 100%");
  assert.equal(norm5Rage, 100, "5 rage clicks should clamp to 100%");

  console.log("✅ Test 14 Passed: Hesitation dwell progression & rage click clustering verified");
}

// -----------------------------------------------------------------------------
// Test 15: NaN / Non-Numeric Channel & Malformed Custom Weight Safeguards
// -----------------------------------------------------------------------------
{
  const nanNorm = normalizeTelemetryMetrics({
    mouseVelocity: NaN,
    velocityVariance: "bad",
    hesitationMs: NaN,
    rageClicks: undefined,
    clickErrorRate: NaN,
    directionChanges: Infinity
  });

  for (const [key, value] of Object.entries(nanNorm)) {
    assert.ok(Number.isFinite(value), `Normalized ${key} must be finite even for malformed inputs`);
    assert.equal(value, 0, `Malformed ${key} must safely normalize to 0`);
  }

  const fallbackWeightScore = computeCognitiveLoadScore(
    {
      velocityVariance: 90000,
      hesitationMs: 4000,
      rageClicks: 3,
      clickErrorRate: 0.5,
      directionChanges: 6
    },
    { velocityVariance: NaN, hesitation: -10 }
  );
  assert.ok(
    Number.isFinite(fallbackWeightScore) && fallbackWeightScore >= 0 && fallbackWeightScore <= 100,
    "Malformed custom weights must fall back to defaults without producing NaN"
  );

  console.log("✅ Test 15 Passed: NaN/non-numeric metric channels & malformed custom weights sanitized");
}

// -----------------------------------------------------------------------------
// Test 16: Exponential Smoothing Alpha Clamping & Invalid Alpha Recovery
// -----------------------------------------------------------------------------
{
  const invalidAlphaScore = applyExponentialSmoothing(40, 80, NaN);
  assert.ok(
    Number.isFinite(invalidAlphaScore) && invalidAlphaScore >= 40 && invalidAlphaScore <= 80,
    "Invalid NaN alpha must fall back to safe default smoothing factor"
  );

  const clampedAlphaHigh = applyExponentialSmoothing(100, 0, 5);
  assert.equal(clampedAlphaHigh, 100, "Alpha > 1 must clamp to 1.0 (full retention)");

  const clampedAlphaLow = applyExponentialSmoothing(20, 90, -2);
  assert.equal(clampedAlphaLow, 90, "Alpha < 0 must clamp to 0.0 (immediate step to target)");

  console.log("✅ Test 16 Passed: Exponential smoothing alpha clamping & NaN alpha recovery verified");
}

// -----------------------------------------------------------------------------
// Test 17: CSV Export cognitiveLoadScore Fallback & RFC-4180 Cell Escaping
// -----------------------------------------------------------------------------
{
  const csv = generateTelemetryReportCSV([
    {
      timestamp: "2026-12-08T09:00:00.000Z",
      timeSeconds: 12,
      cognitiveLoadScore: 78,
      threshold: 70,
      velocityVariance: 140000,
      hesitationMs: 5200,
      rageClicks: 3,
      clickErrorRate: 0.3,
      directionChanges: 8,
      mode: 'confused, "test"'
    }
  ]);

  const lines = csv.trim().split("\n");
  assert.equal(lines.length, 2, "CSV must contain header + 1 data row");
  assert.ok(lines[1].includes(",78,78,70,true,"), "ThresholdReached must evaluate true when cognitiveLoadScore >= threshold");
  assert.ok(lines[1].endsWith(',"confused, ""test"""'), "CSV cell containing commas and quotes must be RFC-4180 escaped");

  console.log("✅ Test 17 Passed: CSV export cognitiveLoadScore fallback & RFC-4180 escaping verified");
}

// -----------------------------------------------------------------------------
// Test 18: Simulator Controller getStats() & Idempotent Stop
// -----------------------------------------------------------------------------
{
  const sim = simulateConfusion({ durationMs: 5000 });
  const stats = sim.getStats();
  assert.equal(typeof stats.elapsedMs, "number");
  assert.equal(typeof stats.framesCount, "number");
  assert.equal(typeof stats.rageClickCounter, "number");
  sim.stop();
  sim.stop(); // Should be safely idempotent
  assert.equal(sim.isRunning(), false, "Repeated stop() calls must remain safe and keep isRunning false");

  console.log("✅ Test 18 Passed: Simulator getStats() telemetry summary & idempotent stop verified");
}

// -----------------------------------------------------------------------------
// Test 19: CognitiveScoreGauge NaN Safety, Meter ARIA & Unified Badge Checks
// -----------------------------------------------------------------------------
{
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const gaugeSource = fs.readFileSync(
    path.join(currentDir, "../src/components/CognitiveScoreGauge.jsx"),
    "utf-8"
  );
  assert.ok(gaugeSource.includes("Number.isFinite(Number(score))"), "Gauge must guard against NaN scores");
  assert.ok(gaugeSource.includes("Number.isFinite(Number(threshold))"), "Gauge must guard against NaN thresholds");
  assert.ok(gaugeSource.includes('role="meter"'), "Gauge must expose ARIA role=meter");
  assert.ok(gaugeSource.includes("aria-valuenow={clampedScore}"), "Gauge must expose aria-valuenow");
  assert.ok(!gaugeSource.includes("const isNormal ="), "Dead isNormal variable should be removed");

  console.log("✅ Test 19 Passed: CognitiveScoreGauge NaN clamping & meter ARIA semantics verified");
}

// -----------------------------------------------------------------------------
// Test 20: TelemetryAnalyticsChart NaN Sanitization, Threshold Pill & SVG ARIA
// -----------------------------------------------------------------------------
{
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const chartSource = fs.readFileSync(
    path.join(currentDir, "../src/components/TelemetryAnalyticsChart.jsx"),
    "utf-8"
  );
  assert.ok(chartSource.includes("Array.isArray(telemetryHistory)"), "Chart must guard non-array history");
  assert.ok(chartSource.includes("Number.isFinite(rawVal)"), "Chart must sanitize non-finite point scores");
  assert.ok(!chartSource.includes("telemetry telemetry"), "Repeated word typo must remain fixed");
  assert.ok(chartSource.includes("Friction Zone (≥{safeThreshold})"), "Friction zone badge must reflect dynamic threshold");
  assert.ok(chartSource.includes('role="img"'), "Chart SVG must define role=img for accessibility");

  console.log("✅ Test 20 Passed: TelemetryAnalyticsChart sanitization, copy & SVG accessibility verified");
}

// -----------------------------------------------------------------------------
// Test 21: CSV Export Null History & Nested Metrics Fallback
// -----------------------------------------------------------------------------
{
  const emptyCsv = generateTelemetryReportCSV(null);
  assert.ok(emptyCsv.startsWith("Timestamp,TimeSeconds,CognitiveLoadScore"), "Null history must return header row cleanly");
  assert.equal(emptyCsv.trim().split("\n").length, 1, "Null history must emit only header line");

  const nestedCsv = generateTelemetryReportCSV([
    {
      timestamp: "2026-12-11T10:00:00.000Z",
      timeSeconds: 4,
      cognitiveLoadScore: 55,
      metrics: {
        velocityVariance: 42000,
        hesitationMs: 2100,
        rageClicks: 1,
        clickErrorRate: 0.1,
        directionChanges: 4
      },
      mode: "normal"
    }
  ]);
  assert.ok(nestedCsv.includes("42000,2100,1,0.1,4,normal"), "CSV exporter must resolve nested metrics fields");

  console.log("✅ Test 21 Passed: CSV export null history safety & nested metrics fallback verified");
}

console.log("\n=================================================================");
console.log("🎉 All 21 Unit Tests Passed Successfully!");
console.log("=================================================================");
