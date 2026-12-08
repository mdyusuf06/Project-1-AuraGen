import assert from "node:assert/strict";
import React from "react";
import { renderToString } from "react-dom/server";
import {
  createComponentChunkBuffer,
  processIncomingWsMessage
} from "../src/hooks/useWebSocket.js";
import { compileSafeComponent, DEFAULT_ALLOWED_DS } from "../src/utils/safeCompiler.js";

console.log("=================================================================");
console.log("🧪 AuraGen WebSocket Component Stream Chunk Buffer Tests");
console.log("   Ordered & Out-of-Order Concatenation + Deferred Compilation");
console.log("=================================================================");

// -----------------------------------------------------------------------------
// Test 1: Ordered component_chunk Concatenation & Deferred Compilation Guard
// -----------------------------------------------------------------------------
{
  const buffer = createComponentChunkBuffer();
  const fullComponent = `
    import React from "react";
    import { Card, Button } from "DS";
    export default function StreamedWizard({ initialValues = {} }) {
      return (
        <Card className="streamed-card">
          <span>Income: {initialValues.annualIncome || "0"}</span>
          <Button>Continue</Button>
        </Card>
      );
    }
  `;

  // Split into 4 chunks
  const size = Math.ceil(fullComponent.length / 4);
  const chunks = [
    fullComponent.slice(0, size),
    fullComponent.slice(size, size * 2),
    fullComponent.slice(size * 2, size * 3),
    fullComponent.slice(size * 3)
  ];

  let compileAttempts = 0;
  let compiledComponent = null;

  const handlePacket = (msg) => {
    const { forwardMessage, streamState } = processIncomingWsMessage(msg, buffer);
    if (forwardMessage?.type === "component") {
      compileAttempts += 1;
      compiledComponent = compileSafeComponent(forwardMessage.code, {
        allowedDS: DEFAULT_ALLOWED_DS
      });
    }
    return { forwardMessage, streamState };
  };

  // Send chunks 0, 1, 2 (partial) -> MUST NOT compile or forward component
  for (let i = 0; i < 3; i++) {
    const { forwardMessage, streamState } = handlePacket({
      type: "component_chunk",
      streamId: "stream_01",
      index: i,
      totalChunks: 4,
      chunk: chunks[i]
    });
    assert.equal(forwardMessage, null, `Partial chunk ${i} must NOT trigger component forwarding/compilation`);
    assert.equal(streamState.isStreaming, true);
    assert.equal(compileAttempts, 0, "Compiler must NOT run on partial chunks");
  }

  // Send final chunk 3 -> NOW complete payload arrives and compiles once
  const finalResult = handlePacket({
    type: "component_chunk",
    streamId: "stream_01",
    index: 3,
    totalChunks: 4,
    isFinal: true,
    chunk: chunks[3]
  });

  assert.equal(compileAttempts, 1, "Compiler must execute exactly once after final chunk");
  assert.equal(finalResult.streamState.isStreaming, false);
  assert.equal(finalResult.forwardMessage.type, "component");
  assert.equal(finalResult.forwardMessage.code, fullComponent);

  const html = renderToString(
    React.createElement(compiledComponent, { initialValues: { annualIncome: "195000" } })
  );
  assert.ok(html.includes("195000"));
  assert.ok(html.includes("streamed-card"));

  console.log("✅ Test 1 Passed: Ordered chunks buffered safely and compiled only after completion.");
}

// -----------------------------------------------------------------------------
// Test 2: Out-of-Order & Duplicate Chunk Index Reassembly
// -----------------------------------------------------------------------------
{
  const buffer = createComponentChunkBuffer();
  const parts = [
    'import React from "react"; ',
    'export default function OutOfOrderWizard() { ',
    'return <div>Out-of-Order Reassembled</div>; ',
    '}'
  ];

  // Deliver out of order: 2 -> 0 -> duplicate 2 -> 3 (final flag) -> 1 (last missing gap!)
  assert.equal(buffer.pushChunk({ streamId: "ooo", index: 2, chunk: parts[2] }).complete, false);
  assert.equal(buffer.pushChunk({ streamId: "ooo", index: 0, chunk: parts[0] }).complete, false);
  assert.equal(buffer.pushChunk({ streamId: "ooo", index: 2, chunk: parts[2] }).complete, false);

  // Even when index 3 arrives with isFinal=true, gap at index 1 MUST defer completion!
  const beforeGapFilled = buffer.pushChunk({
    streamId: "ooo",
    index: 3,
    isFinal: true,
    totalChunks: 4,
    chunk: parts[3]
  });
  assert.equal(beforeGapFilled.complete, false, "Must wait for missing chunk index 1 before completing");

  // Fill index 1 -> Now contiguous 0..3 completes in exact order
  const completed = buffer.pushChunk({
    streamId: "ooo",
    index: 1,
    chunk: parts[1]
  });

  assert.equal(completed.complete, true);
  assert.equal(completed.code, parts.join(""));

  const Comp = compileSafeComponent(completed.code);
  const html = renderToString(React.createElement(Comp));
  assert.ok(html.includes("Out-of-Order Reassembled"));

  console.log("✅ Test 2 Passed: Out-of-order & duplicate chunks reassembled cleanly without gaps.");
}

// -----------------------------------------------------------------------------
// Test 3: Explicit component_complete / component Payload Finalization & Stream Isolation
// -----------------------------------------------------------------------------
{
  const buffer = createComponentChunkBuffer();

  // Stream A and Stream B interleaved
  processIncomingWsMessage(
    { type: "component_chunk", streamId: "streamA", index: 0, chunk: 'import React from "react"; ' },
    buffer
  );
  processIncomingWsMessage(
    { type: "component_chunk", streamId: "streamB", index: 0, chunk: 'import React from "react"; export default () => <span>B</span>;' },
    buffer
  );
  processIncomingWsMessage(
    { type: "component_chunk", streamId: "streamA", index: 1, chunk: "export default () => <span>A</span>;" },
    buffer
  );

  // Finalize Stream A without passing code on the final component_complete event
  const doneA = processIncomingWsMessage({ type: "component_complete", streamId: "streamA" }, buffer);
  assert.equal(doneA.forwardMessage.type, "component");
  assert.equal(doneA.forwardMessage.code, 'import React from "react"; export default () => <span>A</span>;');

  // Stream B remains isolated and intact
  const doneB = processIncomingWsMessage({ type: "component_complete", streamId: "streamB" }, buffer);
  assert.equal(doneB.forwardMessage.code, 'import React from "react"; export default () => <span>B</span>;');

  // Trailing duplicate `{ type: "component" }` without code for already-completed streamA is ignored cleanly
  const dupA = processIncomingWsMessage({ type: "component", streamId: "streamA" }, buffer);
  assert.equal(dupA.forwardMessage, null);

  console.log("✅ Test 3 Passed: Concurrent streamId buffers remain isolated and avoid duplicate emissions.");
}

// -----------------------------------------------------------------------------
// Test 4: Error / Validation Failure / Revert Mid-Stream Clears Buffer Safely
// -----------------------------------------------------------------------------
{
  const buffer = createComponentChunkBuffer();

  processIncomingWsMessage(
    { type: "component_chunk", streamId: "sess_err", index: 0, chunk: "partial bad code" },
    buffer
  );
  assert.equal(buffer.activeStreamCount, 1);

  const errRes = processIncomingWsMessage(
    { type: "validation_failed", sessionId: "sess_err", message: "AST blocked" },
    buffer
  );
  assert.equal(errRes.forwardMessage.type, "validation_failed");
  assert.equal(errRes.streamState.isStreaming, false);
  assert.equal(buffer.activeStreamCount, 0, "Failed stream buffer must be cleared cleanly");

  console.log("✅ Test 4 Passed: validation_failed / error / revert clears stale partial stream buffers.");
}

console.log("=================================================================");
console.log("🎉 All 4 WebSocket Streaming Chunk Buffer Tests Passed!");
console.log("=================================================================");
