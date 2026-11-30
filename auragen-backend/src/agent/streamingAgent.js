// ============================================================
// STREAMING CODE-GEN AGENT — WEEK 4
// ============================================================

import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { buildSystemPrompt } from "./prompts/systemPrompt.js";
import { buildUserPrompt } from "./prompts/userPromptBuilder.js";
import { CodeGenOutputParser } from "./outputParser.js";

export class StreamingCodeGenAgent {
    constructor() {
        const modelName = process.env.GEMINI_MODEL || "gemini-3-flash-preview";
        this.llm = new ChatGoogleGenerativeAI({
            model: modelName,
            temperature: 0.2,
            maxOutputTokens: 4096,
            apiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
            streaming: true,            // ← Enable token-by-token streaming
        });

        this.parser = new CodeGenOutputParser();
        this.systemPrompt = buildSystemPrompt();

        console.log(`[StreamingAgent] ✅ Initialized with ${modelName} streaming`);
    }

    /**
     * Stream component generation, calling handlers for each chunk.
     *
     * @param {Object} frictionContext  - Full enriched friction context
     * @param {Object} handlers
     * @param {Function} handlers.onChunk    - Called per token chunk
     * @param {Function} handlers.onComplete - Called when done + compiled
     * @param {Function} handlers.onError    - Called on any failure
     */
    async streamComponent(frictionContext, { onChunk, onComplete, onError }) {
        const startTime = Date.now();

        console.log(
            `[StreamingAgent] 🌊 Stream start for field: ` +
            `"${frictionContext.frictionPoint?.fieldId}"`
        );

        const messages = [
            new SystemMessage(this.systemPrompt),
            new HumanMessage(buildUserPrompt(frictionContext)),
        ];

        let fullResponse = "";
        let chunkCount = 0;

        try {
            // ── Open stream ───────────────────────────────────────
            const stream = await this.llm.stream(messages);

            // ── Iterate token chunks ──────────────────────────────
            for await (const chunk of stream) {
                const token = chunk.content;

                if (token) {
                    fullResponse += token;
                    chunkCount++;

                    // Forward each token to WS client immediately
                    onChunk({
                        type: "STREAM_CHUNK",
                        token,
                        chunkIndex: chunkCount,
                        totalCharsReceived: fullResponse.length,
                    });
                }
            }

            console.log(
                `[StreamingAgent] ✅ Stream complete | ` +
                `${chunkCount} chunks | ${fullResponse.length} chars`
            );

            // ── Parse assembled response ──────────────────────────
            let parsed;
            try {
                parsed = this.parser.parse(fullResponse);
            } catch (parseError) {
                return onError(
                    new Error(`Parse failed after streaming: ${parseError.message}`)
                );
            }

            const generationTimeMs = Date.now() - startTime;

            // Notify caller stream is complete with full parsed output
            onComplete({
                ...parsed,
                generationTimeMs,
                chunkCount,
            });

        } catch (streamError) {
            console.error("[StreamingAgent] ❌ Stream error:", streamError.message);
            onError(streamError);
        }
    }
}
