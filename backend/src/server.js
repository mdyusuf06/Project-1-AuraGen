import http from "node:http";
import { pathToFileURL } from "node:url";
import { WebSocketServer, WebSocket } from "ws";
import {
  WS_PORT,
  COGNITIVE_LOAD_THRESHOLD,
  GENERATION_COOLDOWN_MS,
  MAX_MESSAGE_BYTES
} from "./config/constants.js";
import { validateTelemetryMessage } from "./validators/telemetryValidator.js";
import { approveComponentResponse, generateComponent } from "./services/codeGenService.js";
import { publicGenerationError } from "./services/generationErrors.js";
import { createRateLimit } from "./services/rateLimit.js";
import { createSessionStore } from "./store/sessionStore.js";
import { sanitizeAndFormatFormState } from "./utils/formStateFormatter.js";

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

/**
 * Creates the HTTP + WebSocket server instance for AuraGen.
 *
 * Implements full messaging protocol + hardening:
 * - Handshake: { type: "connected", sessionId, threshold }
 * - Explicit Generation: { type: "generate_request", activeField, userInput, formState, ... }
 *   (sanitizes & compresses formState into token-efficient Markdown before LLM invocation)
 * - Telemetry Streaming: { type: "telemetry", metrics, cognitiveLoadScore, ... }
 * - Form Revert: { type: "revert", sessionId }
 * - Strict emitted events:
 *     1. generation_started: Emitted when LLM generation begins
 *     2. component: Emitted when generated code passes security validator
 *     3. validation_failed: Emitted when generated code fails security validation
 *     4. error: Emitted on pipeline crash, rate limit, malformed payload, or invalid message
 */
export function createAuraGenServer({
  port = WS_PORT,
  host = process.env.WS_HOST || (process.env.NODE_ENV === "production" ? "127.0.0.1" : undefined),
  threshold = COGNITIVE_LOAD_THRESHOLD,
  cooldownMs = GENERATION_COOLDOWN_MS,
  codeGenerator = generateComponent,
  sessionStore = createSessionStore(),
  allowedOrigins = process.env.WS_ALLOWED_ORIGINS?.split(",").map((origin) => origin.trim()) ??
    (process.env.NODE_ENV === "production" ? [] : localOrigins),
  allowMissingOrigin = process.env.NODE_ENV !== "production",
  authorizeUpgrade = () => true,
  limits = {}
} = {}) {
  if (
    !Number.isInteger(port) || port < 0 || port > 65_535 ||
    !Number.isFinite(threshold) || threshold < 0 || threshold > 100 ||
    !Number.isInteger(cooldownMs) || cooldownMs < 0
  ) {
    throw new Error("Invalid AuraGen WebSocket configuration.");
  }

  const {
    maxClients = 100,
    maxClientsPerIp = 16,
    upgradesPerIp = 60,
    messagesPerClient = 300,
    messagesPerIp = 2400,
    generationsPerIp = 30
  } = limits;

  const origins = new Set(allowedOrigins);
  const sessions = new Map();
  const ipConnections = new Map();
  const upgrades = createRateLimit(upgradesPerIp, minute, 1024);
  const messages = createRateLimit(messagesPerIp, minute, 1024);
  const generations = createRateLimit(generationsPerIp, minute, 1024);
  const sessionGenerations = new WeakMap();

  const httpServer = http.createServer(
    {
      maxHeaderSize: 8192,
      headersTimeout: 5000,
      requestTimeout: 10_000,
      connectionsCheckingInterval: 1000
    },
    (req, res) => {
      const origin = req.headers.origin;
      if (origins.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
      } else if (process.env.NODE_ENV !== "production") {
        res.setHeader("Access-Control-Allow-Origin", "*");
      }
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
        return sendJson(200, {
          status: "ok",
          service: "auragen-websocket-server",
          threshold,
          cooldownMs,
          connectedClients: wss.clients.size,
          activeSessions: sessions.size,
          storedSessions: sessionStore.size,
          timestamp: Date.now()
        });
      }

      if (req.method === "GET" && pathname === "/api/sessions") {
        const activeList = Array.from(sessions.values()).map((s) => ({
          sessionId: s.sessionId,
          clientIp: s.clientIp,
          connectedAt: s.connectedAt,
          lastActiveAt: s.lastActiveAt,
          activeField: s.activeField,
          inFlight: s.inFlight,
          generationCount: s.generationCount
        }));

        return sendJson(200, {
          activeSessions: activeList,
          sessions: sessionStore.listSessions(),
          total: sessionStore.size
        });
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
        return metrics
          ? sendJson(200, metrics)
          : sendJson(404, { error: "Session not found", sessionId });
      }

      return sendJson(404, { error: "Not found. Connect via WebSocket or GET /health." });
    }
  );

  httpServer.maxConnections = maxClients + 32;
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
    perMessageDeflate: false
  });

  httpServer.on("upgrade", (req, socket, head) => {
    const ip = socket.remoteAddress || "unknown";
    const origin = req.headers.origin;
    if (!upgrades.take(ip)) return rejectUpgrade(socket, 429);
    if (origin === undefined ? !allowMissingOrigin : !origins.has(origin)) {
      return rejectUpgrade(socket, 403);
    }
    if (wss.clients.size >= maxClients || (ipConnections.get(ip) ?? 0) >= maxClientsPerIp) {
      return rejectUpgrade(socket, 503);
    }
    try {
      if (authorizeUpgrade(req) !== true) return rejectUpgrade(socket, 401);
    } catch {
      return rejectUpgrade(socket, 401);
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req, ip));
  });

  wss.on("connection", (ws, req, ipArg) => {
    const clientIp = ipArg || req?.socket?.remoteAddress || "unknown";
    const urlObj = new URL(req?.url || "/", "http://localhost");
    const initialSessionId =
      urlObj.searchParams.get("sessionId") ||
      `sess_${Math.random().toString(36).slice(2, 10)}`;

    ipConnections.set(clientIp, (ipConnections.get(clientIp) ?? 0) + 1);
    const localMessages = createRateLimit(messagesPerClient, minute, 1);
    const disconnected = new AbortController();
    let inFlight = false;
    let lastField;
    let nextGenerationAt = 0;

    ws.isAlive = true;
    ws.sessionId = initialSessionId;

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

    ws.on("pong", () => {
      ws.isAlive = true;
    });
    ws.on("error", () => {});
    ws.on("close", (code, reason) => {
      disconnected.abort();
      const remaining = (ipConnections.get(clientIp) ?? 1) - 1;
      if (remaining > 0) ipConnections.set(clientIp, remaining);
      else ipConnections.delete(clientIp);

      if (ws.sessionId) sessions.delete(ws.sessionId);
      for (const [id, s] of sessions.entries()) {
        if (s.ws === ws) sessions.delete(id);
      }
      console.log(
        `[WS] Client disconnected (code=${code}, reason="${reason?.toString() || ""}", remaining active: ${sessions.size})`
      );
    });

    send(ws, { type: "connected", sessionId: initialSessionId, threshold, timestamp: Date.now() });

    ws.on("message", async (rawData, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (!localMessages.take(ws, now) || !messages.take(clientIp, now)) {
        send(ws, { type: "error", code: "RATE_LIMIT", message: "Too many telemetry messages." });
        ws.close(1008, "Rate limit");
        return;
      }
      if (binary) {
        send(ws, {
          type: "error",
          code: "INVALID_TELEMETRY",
          message: "Invalid telemetry message format",
          errors: ["Send JSON as a text message."]
        });
        return;
      }

      let parsed = null;
      try {
        parsed =
          typeof rawData === "string"
            ? JSON.parse(rawData)
            : JSON.parse(rawData.toString("utf-8"));
      } catch {
        send(ws, {
          type: "error",
          code: "INVALID_TELEMETRY",
          message: "Invalid JSON format: unable to parse message",
          errors: ["Invalid JSON payload."]
        });
        return;
      }

      if (!parsed || typeof parsed !== "object") {
        send(ws, {
          type: "error",
          code: "INVALID_TELEMETRY",
          message: "Message payload must be a non-null JSON object"
        });
        return;
      }

      const msgType = String(parsed.type || "").toLowerCase();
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
            connectedAt: now,
            inFlight: false,
            lastTriggeredAt: 0,
            generationCount: 0
          };
          sessions.set(sid, s);
        } else {
          s.ws = ws;
        }
        s.lastActiveAt = now;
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
        const formFields = Array.isArray(parsed.formFields) ? parsed.formFields : undefined;
        const score = typeof parsed.score === "number" ? parsed.score : 85;
        const templateId = parsed.templateId || null;

        if (currentSession.inFlight) {
          send(ws, {
            type: "error",
            sessionId: sid,
            message: "Component generation already in flight for this session",
            timestamp: Date.now()
          });
          return;
        }

        if (!generations.take(clientIp, now)) {
          send(ws, {
            type: "error",
            code: "RATE_LIMIT",
            sessionId: sid,
            message: "Too many generation requests. Try again shortly.",
            timestamp: Date.now()
          });
          return;
        }

        // Build canonical raw formState from payload and compress into sanitized Markdown
        const rawFormState =
          parsed.formState && typeof parsed.formState === "object"
            ? parsed.formState
            : parsed.formStateSnapshot && typeof parsed.formStateSnapshot === "object"
            ? {
                ...parsed.formStateSnapshot,
                formId: parsed.formId || parsed.formStateSnapshot.formId,
                focusedField: parsed.focusedField || parsed.formStateSnapshot.focusedField || targetField,
                errors: parsed.errors || parsed.formStateSnapshot.errors
              }
            : {
                formId: parsed.formId || "financial-application",
                fields: Array.isArray(parsed.fields) ? parsed.fields : undefined,
                values: userInput,
                errors: parsed.errors || {},
                focusedField: parsed.focusedField || targetField,
                domContext
              };

        const { markdown: formStateMarkdown, summary: formStateSummary } =
          sanitizeAndFormatFormState(rawFormState, {
            activeField: targetField,
            formFields,
            score
          });

        currentSession.inFlight = true;
        currentSession.activeField = targetField;

        send(ws, {
          type: "generation_started",
          sessionId: sid,
          activeField: targetField,
          timestamp: Date.now()
        });

        console.log(
          `[CodeGen] 🚀 generate_request for "${sid}" at "${targetField}" | Markdown compressed ${formStateSummary.rawJsonChars} -> ${formStateSummary.markdownChars} chars (${formStateSummary.compressionRatio}% saved, errors=${formStateSummary.errorCount})`
        );

        try {
          const code = await approveComponentResponse(codeGenerator, {
            activeField: targetField,
            formFields,
            userInput,
            domContext,
            formStateMarkdown,
            formStateSummary,
            score,
            signal: disconnected.signal
          });

          currentSession.inFlight = false;
          currentSession.lastTriggeredAt = Date.now();
          if (ws.readyState !== WebSocket.OPEN) return;

          currentSession.generationCount = (currentSession.generationCount || 0) + 1;
          sessionStore.recordComponentGeneration(sid, {
            activeFieldId: targetField,
            score,
            codeLength: code.length
          });

          send(ws, {
            type: "component",
            code,
            sessionId: sid,
            activeField: targetField,
            timestamp: Date.now()
          });
        } catch (err) {
          currentSession.inFlight = false;
          currentSession.lastTriggeredAt = Date.now();
          const { code: errCode, message: errMessage, issues } = publicGenerationError(err);

          if (errCode === "INVALID_COMPONENT" || err?.name === "ASTSecurityError" || issues.length > 0) {
            send(ws, {
              type: "validation_failed",
              code: errCode,
              sessionId: sid,
              activeField: targetField,
              templateId,
              message: errMessage,
              errors: issues.length > 0 ? issues : [{ rule: "security-violation", message: errMessage }],
              timestamp: Date.now()
            });
          } else {
            send(ws, {
              type: "error",
              code: errCode,
              sessionId: sid,
              message: errMessage || "Component generation failed",
              details: err?.message || errMessage,
              timestamp: Date.now()
            });
          }
        }
        return;
      }

      // -----------------------------------------------------------------------
      // Protocol Handler 2: Form Revert Synchronization
      // -----------------------------------------------------------------------
      if (msgType === "revert") {
        currentSession.inFlight = false;
        send(ws, {
          type: "reverted",
          sessionId: sid,
          timestamp: Date.now()
        });
        return;
      }

      // -----------------------------------------------------------------------
      // Protocol Handler 3: Ping / Keep-alive
      // -----------------------------------------------------------------------
      if (msgType === "ping") {
        send(ws, { type: "pong", timestamp: Date.now() });
        return;
      }

      // -----------------------------------------------------------------------
      // Protocol Handler 4: Telemetry Streaming & Threshold Breach Evaluation
      // -----------------------------------------------------------------------
      let started = false;
      let sessionGeneration;
      try {
        const validation = validateTelemetryMessage(rawData);
        if (!validation.valid) {
          send(ws, {
            type: "error",
            code: "INVALID_TELEMETRY",
            message: "Invalid telemetry message format",
            errors: validation.errors
          });
          return;
        }
        const telemetry = validation.data;
        const { rollingAverageScore, activeField, formFields, sessionId, formStateSnapshot } = telemetry;
        const session = sessionStore.recordTelemetry(telemetry, threshold);

        if (rollingAverageScore < threshold || inFlight || (lastField === activeField && now < nextGenerationAt)) {
          return;
        }
        const previous = sessionGenerations.get(session);
        if (previous?.inFlight || (previous?.field === activeField && now < previous.nextGenerationAt)) {
          return;
        }

        lastField = activeField;
        nextGenerationAt = now + cooldownMs;

        if (!generations.take(clientIp, now)) {
          send(ws, {
            type: "error",
            code: "RATE_LIMIT",
            message: "Too many generation requests. Try again shortly."
          });
          return;
        }

        inFlight = started = true;
        sessionGeneration = { inFlight: true, field: activeField, nextGenerationAt: 0 };
        sessionGenerations.set(session, sessionGeneration);

        const generationField = activeField || (formFields === undefined ? "annualIncome" : "");
        const preservedUserInput = formStateSnapshot?.values || telemetry.userInput || {};
        const { markdown: formStateMarkdown, summary: formStateSummary } =
          sanitizeAndFormatFormState(
            formStateSnapshot || { values: preservedUserInput, focusedField: generationField },
            { activeField: generationField, formFields, score: rollingAverageScore }
          );

        const code = await approveComponentResponse(codeGenerator, {
          activeField: generationField,
          formFields,
          userInput: preservedUserInput,
          domContext: formStateSnapshot?.domContext,
          formStateMarkdown,
          formStateSummary,
          score: rollingAverageScore,
          signal: disconnected.signal
        });

        if (ws.readyState !== WebSocket.OPEN) return;

        sessionStore.recordComponentGeneration(sessionId, {
          activeFieldId: generationField,
          score: rollingAverageScore,
          codeLength: code.length
        });
        send(ws, { type: "component", code });
      } catch (error) {
        const { code, message, issues } = publicGenerationError(error);
        send(ws, {
          type: "error",
          code,
          message:
            code === "INVALID_COMPONENT"
              ? "Generated component failed AST security validation"
              : "Component generation failed",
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
    return new Promise((resolve, reject) => {
      httpServer.once("error", reject);
      httpServer.listen(port, host, () => {
        httpServer.off("error", reject);
        const boundPort = httpServer.address().port;
        console.log("=================================================================");
        console.log(`🚀 AuraGen WebSocket Server listening on ws://localhost:${boundPort}`);
        console.log(`🩺 Health check: http://localhost:${boundPort}/health`);
        console.log(`📊 Session metrics API: http://localhost:${boundPort}/api/sessions/:sessionId/metrics`);
        console.log(`🧠 Cognitive Load Threshold: ${threshold}`);
        console.log(`⏱️  Generation Cooldown: ${cooldownMs}ms`);
        console.log("=================================================================");
        resolve({ port: boundPort, httpServer, wss, sessions, sessionStore });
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
