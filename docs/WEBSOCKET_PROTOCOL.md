# AuraGen WebSocket Protocol Message Reference

**Author:** Raksha R. (Senior Frontend Lead)  
**Files:** [`frontend/src/services/wsService.js`](../frontend/src/services/wsService.js), [`frontend/src/hooks/useWebSocket.js`](../frontend/src/hooks/useWebSocket.js), [`backend/src/server.js`](../backend/src/server.js)

---

## 1. Client-to-Server Messages

### `telemetry`
Streams calibrated telemetry metrics and Cognitive Load Score on a 1,000ms cadence:
```json
{
  "type": "telemetry",
  "sessionId": "sess_01",
  "timestamp": 1700000000000,
  "metrics": {
    "mouseVelocity": 420,
    "velocityVariance": 185000,
    "hesitationMs": 4500,
    "rageClicks": 2,
    "clickErrorRate": 0.25,
    "directionChanges": 7
  },
  "cognitiveLoadScore": 74,
  "activeField": "annualIncome"
}
```

### `generate_request`
Invokes AI component generation for a given session and focused form field:
```json
{
  "type": "generate_request",
  "sessionId": "sess_01",
  "formState": { "formId": "loan-app", "focusedField": "annualIncome" },
  "score": 78
}
```

### `revert`
Notifies the backend when the user reverts to the full 21-field form, carrying preserved `formValues`:
```json
{
  "type": "revert",
  "sessionId": "sess_01",
  "timestamp": 1700000000000,
  "formValues": {
    "annualIncome": "185000",
    "employmentStatus": "Employed"
  }
}
```

## 2. Server-to-Client Messages

- `connected`: Emitted immediately upon WebSocket handshake `{ type: "connected", threshold, timestamp }`.
- `reverted`: Acknowledgement emitted after server clears in-flight generation `{ type: "reverted", sessionId, timestamp }`.
- `error`: Schema rejection payload emitted when `validateTelemetryMessage()` fails `{ type: "error", message: "Invalid telemetry message format", errors }`.
- `component`: Full generated React wizard payload `{ type: "component", code }` (cancels `GenerationFallbackManager` 4s timer).
- `component_chunk`: Progressive token stream `{ type: "component_chunk", chunk, index }`.
- `validation_failed`: AST security validator rejection `{ type: "validation_failed", errors, templateId }` (triggers safe fallback template).
- `fallback`: Server directive to activate a prebuilt template `{ type: "fallback", reason, templateId }`.

## 3. HTTP Health Endpoint & Server Validation Rules

- **`GET /health` (`backend/src/server.js`):** Returns HTTP `200 OK` JSON `{ status: "ok", service: "auragen-websocket-server", threshold, cooldownMs, connectedClients, timestamp }`.
- **Telemetry Schema (`backend/src/validators/telemetryValidator.js`):** Enforces positive finite `timestamp`, trimmed non-empty `sessionId`, `cognitiveLoadScore` in `[0, 100]`, non-negative finite `mouseVelocity` / `hesitationMs` / `rageClicks`, `clickErrorRate` in `[0, 1]`, optional non-negative finite `velocityVariance` / `directionChanges`, string `activeField`, and optional `userInput` (object) and `formFields` (array).
- **Client Transport Sanitization (`frontend/src/services/wsService.js`):** Sanitizes outbound numeric metrics and `cognitiveLoadScore` to finite bounded numbers (preventing `NaN` from serializing to `null`), trims `sessionId` (falling back to `"anonymous"`), and guards against empty `url` strings before constructing `WebSocket`.
- **Revert Handling & Server Cooldown (`backend/src/server.js`):** `revert` messages trim `sessionId` (defaulting to `"anonymous"`), clear `inFlight` state, and reply with `{ type: "reverted", sessionId, timestamp }`. `backend/src/config/constants.js` defaults `GENERATION_COOLDOWN_MS` to `3000ms` per `(sessionId, activeField)` pair, complementing the `60,000ms` client cooldown in `useTelemetry`.
