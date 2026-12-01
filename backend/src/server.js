import http from "node:http";
import { pathToFileURL } from "node:url";
import { WebSocketServer, WebSocket } from "ws";
import {
<<<<<<< HEAD
  WS_PORT,
  COGNITIVE_LOAD_THRESHOLD,
  GENERATION_COOLDOWN_MS,
  DEFAULT_FORM_FIELDS
} from "./config/constants.js";
import { validateTelemetryMessage } from "./validators/telemetryValidator.js";
import { generateComponent } from "./services/codeGenService.js";
import {
  validateComponentAst,
  validate,
  ASTSecurityError
} from "./services/astValidator.js";
import { createSessionStore } from "./store/sessionStore.js";

/**
 * Creates the HTTP + WebSocket server instance for AuraGen.
 *
 * Implements full messaging protocol:
 * - Handshake: { type: "connected", sessionId, threshold }
 * - Explicit Generation: { type: "generate_request", activeField, userInput, ... }
 * - Telemetry Streaming: { type: "telemetry", metrics, cognitiveLoadScore, ... }
 * - Form Revert: { type: "revert", sessionId }
 * - Strict emitted events:
 *     1. generation_started: Emitted when LLM generation begins
 *     2. component: Emitted when generated code passes security validator
 *     3. validation_failed: Emitted when generated code fails security validation
 *     4. error: Emitted on pipeline crash, malformed payload, or invalid message
 *
 * Session management:
 * - Uses a JavaScript Map (`sessions`) to track connected clients and state
 */
=======
  WS_PORT, COGNITIVE_LOAD_THRESHOLD, GENERATION_COOLDOWN_MS, MAX_MESSAGE_BYTES
} from "./config/constants.js";
import { validateTelemetryMessage } from "./validators/telemetryValidator.js";
import { approveComponentResponse, generateComponent } from "./services/codeGenService.js";
import { publicGenerationError } from "./services/generationErrors.js";
import { createRateLimit } from "./services/rateLimit.js";
import { createSessionStore } from "./store/sessionStore.js";

const localOrigins = ["http://localhost:3000", "http://127.0.0.1:3000", "http://[::1]:3000"];
const minute = 60_000;

function rejectUpgrade(socket, status) {
  socket.end(`HTTP/1.1 ${status} ${http.STATUS_CODES[status]}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

function send(ws, message) {
  if (ws.readyState !== WebSocket.OPEN) return;
  const serialized = JSON.stringify(message);
  if (ws.bufferedAmount + Buffer.byteLength(serialized) > 256 * 1024) {
    ws.terminate();
    return;
  }
  ws.send(serialized);
}

>>>>>>> origin/member-2---Pavilson
export function createAuraGenServer({
  port = WS_PORT,
  host = process.env.WS_HOST || (process.env.NODE_ENV === "production" ? "127.0.0.1" : undefined),
  threshold = COGNITIVE_LOAD_THRESHOLD,
  cooldownMs = GENERATION_COOLDOWN_MS,
  codeGenerator = generateComponent,
<<<<<<< HEAD
  validator = validate,
  sessionStore = createSessionStore()
} = {}) {
  // JavaScript Map to track connected clients and their runtime session states
  const sessions = new Map();

  function sendJson(res, statusCode, payload) {
    res.writeHead(statusCode, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    res.end(JSON.stringify(payload));
=======
  sessionStore = createSessionStore(),
  allowedOrigins = process.env.WS_ALLOWED_ORIGINS?.split(",").map((origin) => origin.trim()) ??
    (process.env.NODE_ENV === "production" ? [] : localOrigins),
  allowMissingOrigin = process.env.NODE_ENV !== "production",
  authorizeUpgrade = () => true,
  limits = {}
} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65_535 ||
      !Number.isFinite(threshold) || threshold < 0 || threshold > 100 ||
      !Number.isInteger(cooldownMs) || cooldownMs < 0) {
    throw new Error("Invalid AuraGen WebSocket configuration.");
>>>>>>> origin/member-2---Pavilson
  }
  const {
    maxClients = 100, maxClientsPerIp = 16, upgradesPerIp = 60,
    messagesPerClient = 300, messagesPerIp = 2400, generationsPerIp = 30
  } = limits;
  const origins = new Set(allowedOrigins);
  const ipConnections = new Map();
  const upgrades = createRateLimit(upgradesPerIp, minute, 1024);
  const messages = createRateLimit(messagesPerIp, minute, 1024);
  const generations = createRateLimit(generationsPerIp, minute, 1024);
  const sessionGenerations = new WeakMap();

<<<<<<< HEAD
  /**
   * Evaluates component code through the security validator (`validate`).
   * Supports both validator functions that throw ASTSecurityError and those
   * returning { isValid: false, errors: [...] }.
   */
  function runSecurityValidation(code) {
    try {
      const res = validator(code);
      if (res && typeof res === "object") {
        if (res.isValid === false || res.valid === false || res.passed === false) {
          const errs = res.errors || (res.error ? [res.error] : ["Security validation failed"]);
          return {
            valid: false,
            message: "Generated component failed security validation",
            errors: errs.map((e) =>
              typeof e === "string" ? { rule: "security-violation", message: e } : e
            )
          };
        }
      }
      return {
        valid: true,
        code: typeof res === "string" ? res : code
      };
    } catch (err) {
      return {
        valid: false,
        message: err.message || "Generated component failed security validation",
        errors: [
          {
            rule: err.details?.rule || err.name || "ASTSecurityError",
            message: err.message
          }
        ],
        rawError: err
      };
    }
  }

  const httpServer = http.createServer((req, res) => {
=======
  const httpServer = http.createServer({
    maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 10_000, connectionsCheckingInterval: 1000
  }, (req, res) => {
    const origin = req.headers.origin;
    if (origins.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
>>>>>>> origin/member-2---Pavilson
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      return res.end();
    }
    const pathname = req.url?.split("?")[0];
    const sendJson = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (req.method === "GET" && pathname === "/health") {
<<<<<<< HEAD
      sendJson(res, 200, {
        status: "ok",
        service: "auragen-websocket-server",
        threshold,
        cooldownMs,
        connectedClients: wss.clients.size,
        activeSessions: sessions.size,
        storedSessions: sessionStore.size,
        timestamp: Date.now()
=======
      return sendJson(200, {
        status: "ok", service: "auragen-websocket-server", threshold, cooldownMs,
        connectedClients: wss.clients.size, activeSessions: sessionStore.size, timestamp: Date.now()
>>>>>>> origin/member-2---Pavilson
      });
    }
    if (req.method === "GET" && pathname === "/api/sessions") {
<<<<<<< HEAD
      const activeList = Array.from(sessions.values()).map((s) => ({
        sessionId: s.sessionId,
        clientIp: s.clientIp,
        connectedAt: s.connectedAt,
        lastActiveAt: s.lastActiveAt,
        activeField: s.activeField,
        inFlight: s.inFlight,
        generationCount: s.generationCount
      }));

      sendJson(res, 200, {
        activeSessions: activeList,
        sessions: sessionStore.listSessions(),
        total: sessions.size
      });
      return;
    }

    // Historical friction metrics for a specific session: GET /api/sessions/:sessionId/metrics
    const sessionMetricsMatch = pathname.match(/^\/api\/sessions\/([^/]+)\/metrics$/);
    if (req.method === "GET" && sessionMetricsMatch) {
      const sessionId = decodeURIComponent(sessionMetricsMatch[1]);
      const metrics = sessionStore.getSessionMetrics(sessionId);

      if (!metrics) {
        sendJson(res, 404, {
          error: "Session not found",
          sessionId
        });
        return;
      }

      sendJson(res, 200, metrics);
      return;
    }

    sendJson(res, 404, {
      error: "Not found. Available routes: GET /health, GET /api/sessions, GET /api/sessions/:sessionId/metrics"
    });
  });

  const wss = new WebSocketServer({ server: httpServer });

  wss.on("connection", (ws, req) => {
    const urlObj = new URL(req.url || "/", "http://localhost");
    const initialSessionId =
      urlObj.searchParams.get("sessionId") ||
      `sess_${Math.random().toString(36).slice(2, 10)}`;
    const clientIp = req.socket.remoteAddress || "unknown";

    ws.isAlive = true;
    ws.sessionId = initialSessionId;

    // Session Management: Register client in JavaScript Map
    const sessionInfo = {
      sessionId: initialSessionId,
      ws,
      clientIp,
      connectedAt: Date.now(),
      lastActiveAt: Date.now(),
      activeField: null,
      inFlight: false,
      lastTriggeredAt: 0,
      generationCount: 0
    };
    sessions.set(initialSessionId, sessionInfo);

    console.log(
      `[WS] Client connected from ${clientIp} [session: "${initialSessionId}"] (Active sessions: ${sessions.size})`
    );

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    // Notify client of successful connection and active cognitive load threshold
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: "connected",
          sessionId: initialSessionId,
          threshold,
          timestamp: Date.now()
        })
      );
    }

    ws.on("message", async (rawData) => {
      let parsed = null;
      try {
        parsed =
          typeof rawData === "string"
            ? JSON.parse(rawData)
            : JSON.parse(rawData.toString("utf-8"));
      } catch (parseErr) {
        console.warn("[WS] Failed to parse incoming JSON:", parseErr.message);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "error",
              message: "Invalid JSON format: unable to parse message",
              timestamp: Date.now()
            })
          );
        }
        return;
      }

      if (!parsed || typeof parsed !== "object") {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "error",
              message: "Message payload must be a non-null JSON object",
              timestamp: Date.now()
            })
          );
        }
        return;
      }

      const rawType = parsed.type;
      const msgType = String(rawType || "").toLowerCase();

      // Synchronize session ID in JavaScript Map
      const sid = parsed.sessionId || ws.sessionId;
      if (sid) {
        if (ws.sessionId && ws.sessionId !== sid) {
          sessions.delete(ws.sessionId);
        }
        ws.sessionId = sid;

        let s = sessions.get(sid);
        if (!s) {
          s = {
            sessionId: sid,
            ws,
            clientIp,
            connectedAt: Date.now(),
            inFlight: false,
            lastTriggeredAt: 0,
            generationCount: 0
          };
          sessions.set(sid, s);
        } else {
          s.ws = ws;
        }

        s.lastActiveAt = Date.now();
        if (parsed.activeField || parsed.activeFieldId) {
          s.activeField = parsed.activeField || parsed.activeFieldId;
        }
      }

      const currentSession = sessions.get(sid) || {
        sessionId: sid,
        ws,
        inFlight: false,
        lastTriggeredAt: 0,
        generationCount: 0
      };

      // -----------------------------------------------------------------------
      // Protocol Handler 1: Explicit generate_request
      // -----------------------------------------------------------------------
      if (msgType === "generate_request") {
        const targetField =
          parsed.activeField || parsed.activeFieldId || parsed.field || "annualIncome";
        const userInput =
          parsed.userInput ||
          parsed.formValues ||
          parsed.formStateSnapshot?.values ||
          {};
        const domContext =
          parsed.domContext || parsed.formStateSnapshot?.domContext || {};
        const formFields = parsed.formFields || DEFAULT_FORM_FIELDS;
        const score = typeof parsed.score === "number" ? parsed.score : 85;
        const templateId = parsed.templateId || null;

        // Guard against duplicate in-flight requests for this session
        if (currentSession.inFlight) {
          console.warn(`[CodeGen] Generation already in flight for session "${sid}". Skipping duplicate.`);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: "error",
                sessionId: sid,
                message: "Component generation already in flight for this session",
                timestamp: Date.now()
              })
            );
          }
          return;
        }

        currentSession.inFlight = true;
        currentSession.activeField = targetField;

        // 1. Emit strict event: generation_started
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "generation_started",
              sessionId: sid,
              activeField: targetField,
              timestamp: Date.now()
            })
          );
        }

        console.log(
          `[CodeGen] 🚀 generate_request received for session "${sid}" at "${targetField}". Routing to LLM pipeline...`
        );

        let rawCode = null;
        try {
          // 2. Route to LLM pipeline (generateComponent)
          rawCode = await codeGenerator({
            activeField: targetField,
            formFields,
            userInput,
            domContext,
            score
          });
        } catch (genErr) {
          currentSession.inFlight = false;
          console.error(
            `[CodeGen] ❌ LLM pipeline generation failed for session "${sid}":`,
            genErr.message
          );
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: "error",
                sessionId: sid,
                message: genErr.message || "Component generation pipeline failed",
                details: genErr.stack || genErr.message,
                timestamp: Date.now()
              })
            );
          }
          return;
        }

        // 3. Pass output through security validator (validate)
        const validation = runSecurityValidation(rawCode);

        currentSession.inFlight = false;
        currentSession.lastTriggeredAt = Date.now();

        if (!validation.valid) {
          console.error(
            `[CodeGen] ❌ Security validator rejected generated code for session "${sid}":`,
            validation.message
          );
          // Emit strict event: validation_failed
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(
              JSON.stringify({
                type: "validation_failed",
                sessionId: sid,
                activeField: targetField,
                templateId,
                message: validation.message,
                errors: validation.errors,
                timestamp: Date.now()
              })
            );
          }
          return;
        }

        // 4. Emit strict event: component
        const code = validation.code;
        currentSession.generationCount = (currentSession.generationCount || 0) + 1;

        sessionStore.recordComponentGeneration(sid, {
          activeFieldId: targetField,
          score,
          codeLength: code.length
        });

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "component",
              code,
              sessionId: sid,
              activeField: targetField,
              timestamp: Date.now()
            })
          );
          console.log(
            `[CodeGen] ✅ Security-validated & sent { type: "component", code } (${code.length} chars) to session "${sid}".`
          );
        }
        return;
      }

      // -----------------------------------------------------------------------
      // Protocol Handler 2: Form Revert Synchronization
      // -----------------------------------------------------------------------
      if (msgType === "revert") {
        console.log(`[WS] Revert message received for session "${sid}". Resetting in-flight state.`);
        currentSession.inFlight = false;
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "reverted",
              sessionId: sid,
              timestamp: Date.now()
            })
          );
        }
        return;
      }

      // -----------------------------------------------------------------------
      // Protocol Handler 3: Ping / Keep-alive
      // -----------------------------------------------------------------------
      if (msgType === "ping") {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "pong",
              timestamp: Date.now()
            })
          );
        }
        return;
      }

      // -----------------------------------------------------------------------
      // Protocol Handler 4: Telemetry Streaming & Threshold Breach Evaluation
      // -----------------------------------------------------------------------
      const telemetryValidation = validateTelemetryMessage(rawData);

      if (!telemetryValidation.valid) {
        console.warn(`[WS] Rejected invalid telemetry message (Zod):`, telemetryValidation.errors);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "error",
              sessionId: sid,
              message: "Invalid telemetry message format",
              errors: telemetryValidation.errors,
              timestamp: Date.now()
            })
          );
        }
        return;
      }

      const telemetry = telemetryValidation.data;
      const {
        sessionId: tSessionId,
        timestamp,
        metrics,
        instantScore,
        rollingAverageScore,
        activeFieldId,
        formStateSnapshot,
        formFields
      } = telemetry;

      // Aggregate packet into the in-memory LRU session store
      sessionStore.recordTelemetry(telemetry, threshold);

      const snapshotFieldCount = formStateSnapshot?.values
        ? Object.keys(formStateSnapshot.values).filter((k) => formStateSnapshot.values[k] !== "").length
        : 0;

      console.log(
        `[Telemetry] ${new Date(timestamp).toISOString()} | session="${tSessionId}" | field="${activeFieldId || "none"}" | instant=${instantScore} | rolling5s=${rollingAverageScore}/${threshold} | vel=${metrics.mouseVelocity} | hes=${metrics.hesitationMs}ms | rage=${metrics.rageClicks}${formStateSnapshot ? ` | snapshotFields=${snapshotFieldCount}` : ""}`
      );

      // Evaluate threshold using the smoothed 5-second rolling average score
      if (rollingAverageScore < threshold) {
        return;
      }

      // Guard against flooding generation requests for the same session/field during cooldown
      const now = Date.now();
      if (currentSession.inFlight) {
        console.log(`[CodeGen] Generation already in flight for session "${tSessionId}". Skipping.`);
        return;
      }

      const withinCooldown =
        now - currentSession.lastTriggeredAt < cooldownMs && currentSession.activeField === activeFieldId;

      if (withinCooldown) {
        console.log(
          `[CodeGen] Cooldown active for session "${tSessionId}" on field "${activeFieldId}". Skipping duplicate trigger.`
        );
        return;
      }

      currentSession.inFlight = true;
      currentSession.activeField = activeFieldId;

      console.log(
        `[CodeGen] 🚨 Threshold breached (rolling5s=${rollingAverageScore} >= ${threshold}, instant=${instantScore}) at "${activeFieldId}". Calling generateComponent()...`
      );

      // Emit generation_started event
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "generation_started",
            sessionId: tSessionId,
            activeField: activeFieldId || "annualIncome",
            timestamp: Date.now()
          })
        );
      }

      try {
        const preservedUserInput = formStateSnapshot?.values || telemetry.userInput || {};
        const rawCode = await codeGenerator({
          activeField: activeFieldId || "annualIncome",
          formFields,
          userInput: preservedUserInput,
          domContext: formStateSnapshot?.domContext,
          score: rollingAverageScore
        });

        // Pass output through security validator
        const valRes = runSecurityValidation(rawCode);

        currentSession.lastTriggeredAt = Date.now();
        currentSession.inFlight = false;

        if (!valRes.valid) {
          console.error(
            `[CodeGen] ❌ Security validation rejected generated code for session "${tSessionId}":`,
            valRes.message
          );

          if (ws.readyState === WebSocket.OPEN) {
            // Emit error for Test 8 AST security gate compatibility
            ws.send(
              JSON.stringify({
                type: "error",
                sessionId: tSessionId,
                message: "Generated component failed AST security validation",
                details: valRes.message,
                timestamp: Date.now()
              })
            );

            // Emit strict event: validation_failed
            ws.send(
              JSON.stringify({
                type: "validation_failed",
                sessionId: tSessionId,
                activeField: activeFieldId || "annualIncome",
                message: valRes.message,
                errors: valRes.errors,
                timestamp: Date.now()
              })
            );
          }
          return;
        }

        const code = valRes.code;
        currentSession.generationCount = (currentSession.generationCount || 0) + 1;

        sessionStore.recordComponentGeneration(tSessionId, {
          activeFieldId: activeFieldId || "annualIncome",
          score: rollingAverageScore,
          codeLength: code.length
        });

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "component",
              code,
              sessionId: tSessionId,
              activeField: activeFieldId || "annualIncome",
              timestamp: Date.now()
            })
          );
          console.log(
            `[CodeGen] ✅ AST-validated & sent { type: "component", code } (${code.length} chars, preservedFields=${Object.keys(preservedUserInput).length}) to session "${tSessionId}".`
          );
        }
      } catch (err) {
        currentSession.inFlight = false;
        console.error(`[CodeGen] ❌ Blocked or failed component for session "${tSessionId}":`, err.message);

        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              type: "error",
              sessionId: tSessionId,
              message:
                err.name === "ASTSecurityError"
                  ? "Generated component failed AST security validation"
                  : "Component generation failed",
              details: err.message,
              timestamp: Date.now()
            })
          );
        }
      }
    });

    ws.on("close", (code, reason) => {
      // Session Management: Remove disconnected client from JavaScript Map
      if (ws.sessionId) {
        sessions.delete(ws.sessionId);
      }
      for (const [id, s] of sessions.entries()) {
        if (s.ws === ws) {
          sessions.delete(id);
        }
      }
      console.log(
        `[WS] Client disconnected (code=${code}, reason="${reason?.toString() || ""}", remaining active: ${sessions.size})`
      );
    });

    ws.on("error", (err) => {
      console.error("[WS] Client socket error:", err.message);
    });
  });

  // Heartbeat interval to terminate stale connections
  const heartbeatTimer = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      client.ping();
=======
      return sendJson(200, { sessions: sessionStore.listSessions(), total: sessionStore.size });
    }
    const metricsRoute = pathname?.match(/^\/api\/sessions\/([^/]+)\/metrics$/);
    if (req.method === "GET" && metricsRoute) {
      let sessionId;
      try {
        sessionId = decodeURIComponent(metricsRoute[1]);
      } catch {
        return sendJson(400, { error: "Invalid session identifier" });
      }
      const metrics = sessionStore.getSessionMetrics(sessionId);
      return metrics ? sendJson(200, metrics) : sendJson(404, { error: "Session not found", sessionId });
>>>>>>> origin/member-2---Pavilson
    }
    return sendJson(404, { error: "Not found. Connect via WebSocket or GET /health." });
  });
  httpServer.maxConnections = maxClients + 32;
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES, perMessageDeflate: false });

  httpServer.on("upgrade", (req, socket, head) => {
    const ip = socket.remoteAddress || "unknown";
    const origin = req.headers.origin;
    if (!upgrades.take(ip)) return rejectUpgrade(socket, 429);
    if (origin === undefined ? !allowMissingOrigin : !origins.has(origin)) return rejectUpgrade(socket, 403);
    if (wss.clients.size >= maxClients || (ipConnections.get(ip) ?? 0) >= maxClientsPerIp) {
      return rejectUpgrade(socket, 503);
    }
    try {
      if (authorizeUpgrade(req) !== true) return rejectUpgrade(socket, 401);
    } catch {
      return rejectUpgrade(socket, 401);
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, ip));
  });

  wss.on("connection", (ws, ip) => {
    ipConnections.set(ip, (ipConnections.get(ip) ?? 0) + 1);
    const localMessages = createRateLimit(messagesPerClient, minute, 1);
    const disconnected = new AbortController();
    let inFlight = false;
    let lastField;
    let nextGenerationAt = 0;
    ws.isAlive = true;
    ws.on("pong", () => { ws.isAlive = true; });
    // ws owns error shutdown, including the close frame for oversized messages.
    ws.on("error", () => {});
    ws.on("close", () => {
      disconnected.abort();
      const remaining = ipConnections.get(ip) - 1;
      if (remaining > 0) ipConnections.set(ip, remaining);
      else ipConnections.delete(ip);
    });
    send(ws, { type: "connected", threshold, timestamp: Date.now() });

    ws.on("message", async (rawData, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (!localMessages.take(ws, now) || !messages.take(ip, now)) {
        send(ws, { type: "error", code: "RATE_LIMIT", message: "Too many telemetry messages." });
        ws.close(1008, "Rate limit");
        return;
      }
      if (binary) {
        send(ws, { type: "error", code: "INVALID_TELEMETRY", message: "Invalid telemetry message format", errors: ["Send JSON as a text message."] });
        return;
      }

      let started = false;
      let sessionGeneration;
      try {
        const validation = validateTelemetryMessage(rawData);
        if (!validation.valid) {
          send(ws, { type: "error", code: "INVALID_TELEMETRY", message: "Invalid telemetry message format", errors: validation.errors });
          return;
        }
        const telemetry = validation.data;
        const { rollingAverageScore, activeField, formFields, sessionId } = telemetry;
        const session = sessionStore.recordTelemetry(telemetry, threshold);
        if (rollingAverageScore < threshold || inFlight || (lastField === activeField && now < nextGenerationAt)) return;
        const previous = sessionGenerations.get(session);
        if (previous?.inFlight || (previous?.field === activeField && now < previous.nextGenerationAt)) return;
        lastField = activeField;
        nextGenerationAt = now + cooldownMs;
        if (!generations.take(ip, now)) {
          send(ws, { type: "error", code: "RATE_LIMIT", message: "Too many generation requests. Try again shortly." });
          return;
        }
        inFlight = started = true;
        sessionGeneration = { inFlight: true, field: activeField, nextGenerationAt: 0 };
        sessionGenerations.set(session, sessionGeneration);
        const generationField = activeField || (formFields === undefined ? "annualIncome" : "");
        const code = await approveComponentResponse(codeGenerator, {
          activeField: generationField,
          formFields,
          score: rollingAverageScore,
          signal: disconnected.signal
        });
        if (ws.readyState !== WebSocket.OPEN) return;
        sessionStore.recordComponentGeneration(sessionId, {
          activeFieldId: generationField, score: rollingAverageScore, codeLength: code.length
        });
        send(ws, { type: "component", code });
      } catch (error) {
        const { code, message, issues } = publicGenerationError(error);
        send(ws, {
          type: "error", code,
          message: code === "INVALID_COMPONENT" ? "Generated component failed AST security validation" : "Component generation failed",
          details: message,
          ...(issues.length > 0 && { issues })
        });
      } finally {
        if (started) {
          inFlight = false;
          nextGenerationAt = Date.now() + cooldownMs;
          sessionGeneration.inFlight = false;
          sessionGeneration.nextGenerationAt = nextGenerationAt;
        }
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) ws.terminate();
      else {
        ws.isAlive = false;
        if (ws.readyState === WebSocket.OPEN) ws.ping();
      }
    }
    for (const limiter of [upgrades, messages, generations]) limiter.prune();
  }, 30_000).unref();
  wss.once("close", () => clearInterval(heartbeat));

  function start() {
<<<<<<< HEAD
    return new Promise((resolve) => {
      httpServer.listen(port, () => {
        const address = httpServer.address();
        const boundPort = typeof address === "object" && address ? address.port : port;
        console.log("=================================================================");
        console.log(`🚀 AuraGen WebSocket Server listening on ws://localhost:${boundPort}`);
        console.log(`🩺 Health check: http://localhost:${boundPort}/health`);
        console.log(`📊 Session metrics API: http://localhost:${boundPort}/api/sessions/:sessionId/metrics`);
        console.log(`🧠 Cognitive Load Threshold: ${threshold}`);
        console.log(`⏱️  Generation Cooldown: ${cooldownMs}ms`);
        console.log("=================================================================");
        resolve({ port: boundPort, httpServer, wss, sessions, sessionStore });
=======
    return new Promise((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(port, host, () => {
        httpServer.off("error", reject);
        resolve({ port: httpServer.address().port, httpServer, wss, sessionStore });
>>>>>>> origin/member-2---Pavilson
      });
    });
  }

  async function stop() {
    for (const ws of wss.clients) ws.terminate();
    await Promise.all([
      new Promise((resolve) => wss.close(resolve)),
      new Promise((resolve) => httpServer.close(resolve))
    ]);
  }

  return { httpServer, wss, sessions, sessionStore, start, stop };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const server = createAuraGenServer();
    const { port } = await server.start();
    console.log(`AuraGen backend listening on port ${port}`);
    for (const event of ["SIGINT", "SIGTERM"]) process.once(event, () => { void server.stop(); });
  } catch {
    console.error("AuraGen backend could not start. Check the WebSocket settings and port availability.");
    process.exitCode = 1;
  }
}
