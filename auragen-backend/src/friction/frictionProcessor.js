// ============================================================
// FRICTION PROCESSOR — WEEK 1
// Computes a 0–100 cognitive load score from behavioral telemetry.
// ============================================================

const DEFAULT_THRESHOLD = 70;
const MAX_RAGE_SCORE = 40;
const RAGE_POINTS_PER_CLICK = 10;
const MAX_HESITATION_SCORE = 30;
const HESITATION_SATURATION_MS = 16000;
const MAX_ERRATICNESS_SCORE = 30;

function toNonNegativeNumber(value) {
    const num = Number(value);
    return Number.isFinite(num) && num > 0 ? num : 0;
}

export class FrictionProcessor {
    /**
     * @param {Object} [options]
     * @param {number} [options.threshold] - Score threshold (0-100) to trigger adaptation
     */
    constructor(options = {}) {
        const envThreshold = Number(process.env.COGNITIVE_LOAD_THRESHOLD);
        this.threshold = Number.isFinite(options.threshold)
            ? options.threshold
            : (Number.isFinite(envThreshold) && envThreshold > 0 ? envThreshold : DEFAULT_THRESHOLD);

        console.log(`[FrictionProcessor] ✅ Initialized | Threshold: ${this.threshold}`);
    }

    /**
     * Calculate cognitive load score from raw behavioral telemetry.
     * @param {Object} [telemetry]
     * @param {number} [telemetry.rageClicks] - Repeated rapid clicks on the same element
     * @param {number} [telemetry.hesitationMs] - Dwell/idle time on field in milliseconds
     * @param {number} [telemetry.cursorErraticness] - Normalized erratic movement metric (0-100)
     * @returns {{ cognitiveLoadScore: number, shouldTrigger: boolean, breakdown: Object }}
     */
    calculateScore(telemetry = {}) {
        const safeTelemetry = telemetry && typeof telemetry === "object" ? telemetry : {};

        const rageClicks = toNonNegativeNumber(safeTelemetry.rageClicks);
        const hesitationMs = toNonNegativeNumber(safeTelemetry.hesitationMs);
        const cursorErraticness = Math.min(100, toNonNegativeNumber(safeTelemetry.cursorErraticness));

        const rageScore = Math.min(MAX_RAGE_SCORE, Math.floor(rageClicks * RAGE_POINTS_PER_CLICK));
        const hesitationScore = Math.min(
            MAX_HESITATION_SCORE,
            Math.floor((hesitationMs / HESITATION_SATURATION_MS) * MAX_HESITATION_SCORE)
        );
        const erraticnessScore = Math.min(
            MAX_ERRATICNESS_SCORE,
            Math.floor((cursorErraticness / 100) * MAX_ERRATICNESS_SCORE)
        );

        const cognitiveLoadScore = Math.min(
            100,
            Math.max(0, rageScore + hesitationScore + erraticnessScore)
        );

        return {
            cognitiveLoadScore,
            shouldTrigger: cognitiveLoadScore >= this.threshold,
            breakdown: {
                rageScore,
                hesitationScore,
                erraticnessScore,
            },
        };
    }
}
