// ============================================================
// WEBSOCKET GATEWAY — FINAL VERSION (All Weeks)
//
// WEEK 1:  Core pipeline — friction → score → generate → deliver
// WEEK 2:  AST compile validation before delivery
// WEEK 3:  DOM context enrichment — LLM knows form state
// WEEK 4:  LRU cache layer + Gemini streaming + fallback events
// ============================================================

import { v4 as uuidv4 } from "uuid";
import { FrictionProcessor } from "../friction/frictionProcessor.js";
import { CodeGenAgent } from "../agent/codeGenAgent.js";
import { StreamingCodeGenAgent } from "../agent/streamingAgent.js";
import { ComponentCompiler, CompilationError } from "../compiler/componentCompiler.js";
import { ContextManager } from "../context/contextManager.js";
import { DOMStateParser } from "../context/domStateParser.js";
import { ComponentCache } from "../cache/componentCache.js";
import { CacheKeyGenerator } from "../cache/cacheKeyGenerator.js";

export class WebSocketGateway {
    constructor(wss) {
        this.wss = wss;

        // ── Week 1: Core services ─────────────────────────────────
        this.frictionProcessor = new FrictionProcessor();
        this.codeGenAgent = new CodeGenAgent();         // Non-streaming fallback
        this.compiler = new ComponentCompiler();

        // ── Week 3: Context awareness ─────────────────────────────
        this.contextManager = new ContextManager();
        this.domStateParser = new DOMStateParser();

        // ── Week 4: Cache + Streaming ─────────────────────────────
        this.cache = new ComponentCache();
        this.cacheKeyGen = new CacheKeyGenerator();
        this.streamingAgent = new StreamingCodeGenAgent(); // Primary agent

        // Per-session cooldown — prevents LLM spam
        this.sessionCooldowns = new Map();
        this.COOLDOWN_MS = Number(process.env.SESSION_COOLDOWN_MS) || 30000;

        this.setupConnectionHandler();
        console.log("[WebSocketGateway] ✅ Gateway initialized — All weeks active");
    }

    // ── CONNECTION HANDLER ────────────────────────────────────────
    setupConnectionHandler() {
        this.wss.on("connection", (ws) => {
            const sessionId = uuidv4();
            ws.sessionId = sessionId;

            console.log(`[Gateway] 🔌 Connected — Session: ${sessionId}`);

            // Handshake
            this.send(ws, {
                type: "CONNECTION_ESTABLISHED",
                sessionId,
                features: ["streaming", "caching", "context-aware", "fallback"],
                config: {
                    threshold: Number(process.env.COGNITIVE_LOAD_THRESHOLD) || 70,
                    cooldownMs: this.COOLDOWN_MS,
                },
            });

            ws.on("message", async (rawData) => {
                await this.handleMessage(ws, rawData);
            });

            ws.on("close", () => {
                console.log(`[Gateway] 🔌 Disconnected — Session: ${sessionId}`);
                this.contextManager.clearSession(sessionId);
                this.sessionCooldowns.delete(sessionId);
            });

            ws.on("error", (err) => {
                console.error(`[Gateway] ❌ WS Error — ${sessionId}:`, err.message);
            });
        });
    }

    // ── MESSAGE ROUTER ────────────────────────────────────────────
    async handleMessage(ws, rawData) {
        let message;

        try {
            message = JSON.parse(rawData.toString());
        } catch {
            return this.sendError(ws, "PARSE_ERROR", "Invalid JSON received");
        }

        console.log(`[Gateway] 📨 Event: "${message.type}" — Session: ${ws.sessionId}`);

        switch (message.type) {

            // ── WEEK 1: Core friction pipeline ───────────────────────
            case "FRICTION_TELEMETRY":
                await this.handleFrictionTelemetry(ws, message.payload);
                break;

            // ── WEEK 3: DOM state snapshot ───────────────────────────
            case "DOM_CONTEXT_UPDATE":
                this.handleDOMContextUpdate(ws, message.payload);
                break;

            // ── WEEK 4: Cache stats request ──────────────────────────
            case "CACHE_STATS_REQUEST":
                this.send(ws, {
                    type: "CACHE_STATS",
                    stats: this.cache.getStats(),
                });
                break;

            // ── WEEK 4: Manual retry after failure ───────────────────
            case "RETRY_GENERATION":
                // Clear cooldown so retry is allowed immediately
                this.sessionCooldowns.delete(ws.sessionId);
                this.send(ws, {
                    type: "RETRY_ACKNOWLEDGED",
                    message: "Ready for retry. Send FRICTION_TELEMETRY again.",
                });
                break;

            case "PING":
                this.send(ws, { type: "PONG", timestamp: Date.now() });
                break;

            default:
                console.warn(`[Gateway] ⚠️ Unknown event type: "${message.type}"`);
        }
    }

    // ── WEEK 3: DOM Context Update Handler ───────────────────────
    handleDOMContextUpdate(ws, payload) {
        const sessionId = ws.sessionId;

        // Parse + sanitize raw DOM snapshot
        const parsedContext = this.domStateParser.parse(payload);

        // Store in context manager with cognitive load score
        this.contextManager.updateContext(sessionId, {
            ...parsedContext,
            cognitiveLoadScore: payload.cognitiveLoadScore || 0,
        });

        // ACK to frontend
        this.send(ws, {
            type: "CONTEXT_UPDATED",
            savedFieldCount: Object.keys(parsedContext.formData || {}).length,
            activeField: parsedContext.activeFieldId,
        });

        console.log(
            `[Gateway] 📸 Context updated for ${sessionId} | ` +
            `${Object.keys(parsedContext.formData || {}).length} fields saved`
        );
    }

    // ── CORE PIPELINE: Friction Telemetry Handler ─────────────────
    async handleFrictionTelemetry(ws, payload) {
        const { telemetry, frictionContext } = payload;
        const sessionId = ws.sessionId;

        // ── STEP 1: Score the telemetry ──────────────────────────
        const { cognitiveLoadScore, shouldTrigger, breakdown } =
            this.frictionProcessor.calculateScore(telemetry);

        // Always send score back — frontend uses it for dev overlay
        this.send(ws, {
            type: "COGNITIVE_LOAD_SCORE",
            cognitiveLoadScore,
            breakdown,
            threshold: Number(process.env.COGNITIVE_LOAD_THRESHOLD) || 70,
            shouldTrigger,
        });

        // Below threshold — do nothing further
        if (!shouldTrigger) return;

        // ── STEP 2: Check cooldown ────────────────────────────────
        const lastTrigger = this.sessionCooldowns.get(sessionId);
        if (lastTrigger && Date.now() - lastTrigger < this.COOLDOWN_MS) {
            const remainingSec = Math.round(
                (this.COOLDOWN_MS - (Date.now() - lastTrigger)) / 1000
            );
            console.log(
                `[Gateway] ⏳ Cooldown active — ${sessionId} | ${remainingSec}s left`
            );
            return;
        }
        // Set cooldown immediately to prevent concurrent triggers
        this.sessionCooldowns.set(sessionId, Date.now());

        // ── WEEK 3: Enrich context with DOM state ─────────────────
        const domContext = this.contextManager.getContext(sessionId);
        const enrichedContext = {
            cognitiveLoadScore,
            ...frictionContext,
            domContext, // LLM now knows exactly what user has typed
        };

        // ── WEEK 4: Check cache BEFORE calling Gemini ─────────────
        const cacheKey = this.cacheKeyGen.generate(enrichedContext);
        const cached = this.cache.get(cacheKey);

        if (cached) {
            console.log(`[Gateway] ⚡ Cache HIT — instant delivery`);

            this.send(ws, {
                type: "GENERATION_STARTED",
                message: "Loading optimized UI...",
                fromCache: true,
                cognitiveLoadScore,
            });

            // Brief delay so the morph animation looks intentional
            await new Promise((r) => setTimeout(r, 300));

            this.send(ws, cached);
            return;
        }

        // ── WEEK 4: Stream generation (cache miss path) ───────────
        this.send(ws, {
            type: "GENERATION_STARTED",
            message: "High friction detected. Redesigning your form...",
            cognitiveLoadScore,
            frictionPoint: frictionContext.frictionPoint,
            fromCache: false,
            streaming: true,
        });

        // ── Use StreamingAgent as primary ─────────────────────────
        await this.streamingAgent.streamComponent(
            enrichedContext,
            {
                // onChunk: forward each LLM token to client immediately
                onChunk: (chunkData) => {
                    this.send(ws, chunkData);
                },

                // onComplete: validate, compile, cache, deliver
                onComplete: async (generatedOutput) => {
                    let compiledPackage;

                    try {
                        compiledPackage = await this.compiler.compile(generatedOutput);
                    } catch (compileError) {
                        // ── WEEK 4: Graceful degradation on compile fail ──
                        console.error(
                            "[Gateway] ❌ Compile failed:",
                            compileError.message,
                            compileError.violations
                        );

                        return this.send(ws, {
                            type: "GENERATION_FAILED",
                            reason: compileError.message,
                            violations: compileError instanceof CompilationError
                                ? compileError.violations
                                : [],
                            fallbackStrategy: this.chooseFallbackStrategy(
                                frictionContext.frictionPoint
                            ),
                        });
                    }

                    // ── WEEK 4: Store in cache for future identical scenarios
                    this.cache.set(cacheKey, compiledPackage);

                    // ── Deliver to client ─────────────────────────────
                    this.send(ws, compiledPackage);

                    console.log(
                        `[Gateway] 🚀 Delivered — ` +
                        `${compiledPackage.metadata.codeSizeBytes} bytes | ` +
                        `${generatedOutput.generationTimeMs}ms | ` +
                        `Cache: ${this.cache.getStats().cacheSize} entries`
                    );
                },

                // onError: stream itself failed → graceful degrade
                onError: async (streamError) => {
                    console.error("[Gateway] ❌ Stream error:", streamError.message);
                    console.log("[Gateway] 🔄 Falling back to non-streaming agent...");

                    // Fallback: Try non-streaming CodeGenAgent
                    try {
                        const generatedOutput = await this.codeGenAgent.generateComponent(
                            enrichedContext
                        );
                        const compiledPackage = await this.compiler.compile(generatedOutput);
                        this.cache.set(cacheKey, compiledPackage);
                        this.send(ws, compiledPackage);
                    } catch (fallbackError) {
                        // Both agents failed — tell frontend to degrade gracefully
                        this.send(ws, {
                            type: "GENERATION_FAILED",
                            reason: fallbackError.message,
                            fallbackStrategy: this.chooseFallbackStrategy(
                                frictionContext.frictionPoint
                            ),
                        });
                    }
                },
            }
        );
    }

    // ── WEEK 4: Fallback Strategy Selector ───────────────────────
    /**
     * Decide which client-side fallback to use based on field type.
     * @param {Object} frictionPoint
     * @returns {string} Fallback strategy identifier
     */
    chooseFallbackStrategy(frictionPoint) {
        const fieldType = frictionPoint?.fieldType || "text";
        const strategyMap = {
            text: "ONE_FIELD_AT_TIME",
            email: "ONE_FIELD_AT_TIME",
            tel: "ONE_FIELD_AT_TIME",
            number: "ONE_FIELD_AT_TIME",
            select: "REVERT_TO_ORIGINAL",
            date: "REVERT_TO_ORIGINAL",
            file: "REVERT_TO_ORIGINAL",
            checkbox: "REVERT_TO_ORIGINAL",
        };
        return strategyMap[fieldType] || "REVERT_TO_ORIGINAL";
    }

    // ── UTILITIES ─────────────────────────────────────────────────

    send(ws, data) {
        if (ws.readyState === 1) { // 1 = WebSocket.OPEN
            ws.send(JSON.stringify(data));
        }
    }

    sendError(ws, code, detail) {
        this.send(ws, {
            type: "ERROR",
            code,
            detail,
            timestamp: new Date().toISOString(),
        });
    }
}
