// ============================================================
// CACHE KEY GENERATOR — WEEK 4
// ============================================================

import { createHash } from "crypto";

export class CacheKeyGenerator {
    /**
     * Generate stable cache key from friction context.
     * @param {Object} frictionContext
     * @returns {string} 16-char hex key
     */
    generate(frictionContext) {
        const { frictionPoint, sessionContext, cognitiveLoadScore, domContext } =
            frictionContext;

        // Build structural fingerprint — NO user-specific values
        const fingerprint = {
            fieldId: frictionPoint?.fieldId || "unknown",
            fieldType: frictionPoint?.fieldType || "text",
            scoreBand: this.getScoreBand(cognitiveLoadScore),
            remainingFieldCount: (sessionContext?.remainingFields || []).length,
            schemaShape: this.getSchemaShape(sessionContext),
            hasErrors: Object.keys(domContext?.fieldErrors || {}).length > 0,
            completedFieldCount: Object.keys(domContext?.completedFields || {}).length,
        };

        const hash = createHash("sha256")
            .update(JSON.stringify(fingerprint))
            .digest("hex")
            .substring(0, 16);

        console.log(
            `[CacheKeyGenerator] 🔑 Key: ${hash} | ` +
            `Field: ${fingerprint.fieldId} | Band: ${fingerprint.scoreBand}`
        );

        return hash;
    }

    // Map score to a band — prevents cache misses for similar scores
    getScoreBand(score) {
        if (score >= 90) return "critical";   // 90-100
        if (score >= 80) return "high";       // 80-89
        if (score >= 70) return "moderate";   // 70-79
        return "below-threshold";
    }

    // Extract field TYPES in order (not labels — labels vary per portal)
    getSchemaShape(sessionContext) {
        const remaining = sessionContext?.remainingFields || [];
        return remaining.slice(0, 10).join(",");
    }
}
