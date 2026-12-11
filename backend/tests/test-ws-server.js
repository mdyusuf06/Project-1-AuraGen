import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { createAuraGenServer } from "../src/server.js";
import { validateTelemetryMessage } from "../src/validators/telemetryValidator.js";
import { generateComponent } from "../src/services/codeGenService.js";
import { generateComponentStub } from "../src/services/codeGenStub.js";

async function runBackendTests() {
  console.log("=================================================================");
  console.log("🧪 AuraGen Backend WebSocket Server Integration Tests");
  console.log("=================================================================");

  const server = createAuraGenServer({
    port: 0, // Let OS assign a free port
    threshold: 70,
    cooldownMs: 500
  });

  const { port } = await server.start();
  const wsUrl = `ws://localhost:${port}`;

  try {
    // 1. Verify /health endpoint
    const healthRes = await fetch(`http://localhost:${port}/health`);
    assert.equal(healthRes.status, 200, "Health endpoint should return 200");
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, "ok", "Health status should be ok");
    console.log("✅ Test 1 Passed: HTTP /health endpoint returned 200 OK");

    // Connect WebSocket client and register message listener BEFORE waiting for open
    const ws = new WebSocket(wsUrl);
    const receivedMessages = [];

    ws.on("message", (raw) => {
      receivedMessages.push(JSON.parse(raw.toString("utf-8")));
    });

    await new Promise((resolve, reject) => {
      ws.on("open", resolve);
      ws.on("error", reject);
    });

    // Wait briefly for initial "connected" handshake message
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(receivedMessages[0]?.type, "connected", "Should receive connected handshake");
    console.log("✅ Test 2 Passed: WebSocket handshake received");

    // 2. Test invalid telemetry rejection
    ws.send(JSON.stringify({ type: "telemetry", cognitiveLoadScore: 999 }));
    await new Promise((r) => setTimeout(r, 100));
    const errorReply = receivedMessages.find((m) => m.type === "error");
    assert.ok(errorReply, "Should receive error message for invalid telemetry");
    console.log("✅ Test 3 Passed: Invalid telemetry rejected with structured error");

    // 3. Test valid telemetry BELOW threshold (should NOT trigger component)
    const countBeforeLow = receivedMessages.length;
    ws.send(
      JSON.stringify({
        type: "telemetry",
        sessionId: "test_sess_01",
        timestamp: Date.now(),
        metrics: {
          mouseVelocity: 120,
          hesitationMs: 800,
          rageClicks: 0,
          clickErrorRate: 0.05
        },
        cognitiveLoadScore: 32,
        activeField: "fullName"
      })
    );
    await new Promise((r) => setTimeout(r, 150));
    const componentAfterLow = receivedMessages.slice(countBeforeLow).find((m) => m.type === "component");
    assert.equal(componentAfterLow, undefined, "Low score should NOT trigger component generation");
    console.log("✅ Test 4 Passed: Low cognitiveLoadScore (32 < 70) logged without triggering generation");

    // 4. Test valid telemetry ABOVE threshold (MUST trigger { type: "component", code })
    ws.send(
      JSON.stringify({
        type: "telemetry",
        sessionId: "test_sess_01",
        timestamp: Date.now(),
        metrics: {
          mouseVelocity: 540,
          hesitationMs: 12400,
          rageClicks: 6,
          clickErrorRate: 0.45
        },
        cognitiveLoadScore: 86,
        activeField: "annualIncome"
      })
    );

    // Wait for component message
    const componentMsg = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Timed out waiting for component reply")), 3000);
      const check = () => {
        const found = receivedMessages.find((m) => m.type === "component");
        if (found) {
          clearTimeout(timeout);
          resolve(found);
        } else {
          setTimeout(check, 50);
        }
      };
      check();
    });

    assert.equal(componentMsg.type, "component", "Reply type should be 'component'");
    assert.ok(typeof componentMsg.code === "string" && componentMsg.code.length > 100, "Code string should be non-empty");
    assert.ok(componentMsg.code.includes("export default function DynamicFormWizard"), "Code should include default export component");
    assert.ok(componentMsg.code.includes("annualIncome"), "Code should reference activeField 'annualIncome'");
    console.log("✅ Test 5 Passed: High cognitiveLoadScore (86 >= 70) triggered generateComponent() and returned { type: 'component', code }");

    // 5. Test cooldown suppression for repeated high score on same session & field
    const countBeforeCooldown = receivedMessages.length;
    ws.send(
      JSON.stringify({
        type: "telemetry",
        sessionId: "test_sess_01",
        timestamp: Date.now(),
        metrics: {
          mouseVelocity: 600,
          hesitationMs: 14000,
          rageClicks: 5,
          clickErrorRate: 0.5
        },
        cognitiveLoadScore: 89,
        activeField: "annualIncome"
      })
    );
    await new Promise((r) => setTimeout(r, 150));
    const duplicateComponent = receivedMessages.slice(countBeforeCooldown).find((m) => m.type === "component");
    assert.equal(duplicateComponent, undefined, "Cooldown must suppress duplicate component generation");
    console.log("✅ Test 6 Passed: Cooldown suppressed duplicate component generation on same session & field");

    // 6. Test revert protocol message & sessionId whitespace trimming
    ws.send(
      JSON.stringify({
        type: "revert",
        sessionId: "  test_sess_01  ",
        timestamp: Date.now()
      })
    );
    await new Promise((r) => setTimeout(r, 100));
    const revertedReply = receivedMessages.find((m) => m.type === "reverted");
    assert.ok(revertedReply, "Should receive reverted acknowledgement");
    assert.equal(revertedReply.sessionId, "test_sess_01", "Reverted sessionId should be trimmed");
    console.log("✅ Test 7 Passed: WebSocket revert acknowledged with trimmed sessionId");

    // 7. Test validateTelemetryMessage optional metric preservation & bounds rejection
    const validWithOptionals = validateTelemetryMessage({
      type: "telemetry",
      sessionId: "  sess_opt_01 ",
      timestamp: Date.now(),
      metrics: {
        mouseVelocity: 310,
        velocityVariance: 98000,
        hesitationMs: 3200,
        rageClicks: 2,
        clickErrorRate: 0.25,
        directionChanges: 5
      },
      cognitiveLoadScore: 68,
      activeField: "annualIncome"
    });
    assert.equal(validWithOptionals.valid, true, "Payload with valid optional metrics should pass");
    assert.equal(validWithOptionals.data.metrics.velocityVariance, 98000);
    assert.equal(validWithOptionals.data.metrics.directionChanges, 5);

    const invalidOptionals = validateTelemetryMessage({
      type: "telemetry",
      sessionId: "sess_opt_02",
      timestamp: Date.now(),
      metrics: {
        mouseVelocity: 100,
        velocityVariance: -50,
        hesitationMs: 500,
        rageClicks: 0,
        clickErrorRate: 1.5,
        directionChanges: -1
      },
      cognitiveLoadScore: 20,
      activeField: "fullName"
    });
    assert.equal(invalidOptionals.valid, false, "Negative optional metrics or clickErrorRate > 1 must fail");
    assert.ok(invalidOptionals.errors.length >= 3, "Should report all three metric validation errors");
    console.log("✅ Test 8 Passed: validateTelemetryMessage preserves optional metrics and rejects out-of-bounds values");

    // 8. Test generateComponentStub identifier, score & userInput sanitization
    const sanitizedCode = await generateComponentStub({
      activeField: "123---",
      formFields: [],
      userInput: ["not-an-object"],
      score: 999
    });
    assert.ok(sanitizedCode.includes("annualIncome: initialValues.annualIncome"), "Invalid activeField must fall back to annualIncome identifier");
    assert.ok(sanitizedCode.includes("Score: 100"), "Out-of-range score must clamp cleanly to 100");
    assert.ok(sanitizedCode.includes("initialValues = {}"), "Non-plain userInput array must normalize to {}");
    console.log("✅ Test 9 Passed: generateComponentStub sanitizes identifiers, scores, and userInput");

    // 9. Test generateComponent default 21-field schema fallback
    const serviceCode = await generateComponent({
      activeField: "loanAmount",
      formFields: [],
      userInput: { loanAmount: "45000" },
      score: NaN
    });
    assert.ok(serviceCode.includes("Original fields tracked: 21"), "Empty formFields must fall back to 21 DEFAULT_FORM_FIELDS");
    assert.ok(serviceCode.includes("Score: 75"), "NaN score must default cleanly to 75");
    console.log("✅ Test 10 Passed: generateComponent defaults to 21-field schema and safe score");

    // 10. Test HTTP 404 handling for unknown endpoints
    const notFoundRes = await fetch(`http://localhost:${port}/unknown-endpoint`);
    assert.equal(notFoundRes.status, 404, "Unknown route must return HTTP 404");
    const notFoundJson = await notFoundRes.json();
    assert.ok(notFoundJson.error, "404 response must include structured error JSON");
    console.log("✅ Test 11 Passed: HTTP unknown route returned structured 404 JSON");

    ws.close();
  } finally {
    await server.stop();
  }

  console.log("\n🎉 All Backend WebSocket Tests Passed!");
}

runBackendTests().catch((err) => {
  console.error("❌ Backend test failed:", err);
  process.exit(1);
});
