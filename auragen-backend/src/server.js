// ============================================================
// SERVER ENTRY POINT — WEEK 1
// ============================================================

import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import cors from "cors";
import { WebSocketGateway } from "./ws/gateway.js";

const app = express();
const PORT = process.env.PORT || 8080;

// ── Middleware ────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── Health Check ──────────────────────────────────────────────
app.get("/health", (req, res) => {
    res.json({
        status: "healthy",
        service: "AuraGen Backend",
        version: "1.0.0",
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV,
    });
});

// ── Cache Stats Endpoint (Week 4) ────────────────────────────
app.get("/stats", (req, res) => {
    res.json({
        message: "Connect via WebSocket and send CACHE_STATS_REQUEST event.",
        wsUrl: `ws://localhost:${PORT}/ws`,
    });
});

// ── Create HTTP + WS Server ────────────────────────────────────
const httpServer = createServer(app);

const wss = new WebSocketServer({
    server: httpServer,
    path: "/ws",
});

// Initialize Gateway (all logic lives here)
new WebSocketGateway(wss);

// ── Start Server ──────────────────────────────────────────────
httpServer.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════╗
║           AURAGEN BACKEND — RUNNING              ║
╠══════════════════════════════════════════════════╣
║  HTTP   →  http://localhost:${PORT}                 ║
║  WS     →  ws://localhost:${PORT}/ws                ║
║  Health →  http://localhost:${PORT}/health           ║
╚══════════════════════════════════════════════════╝
  `);
});
