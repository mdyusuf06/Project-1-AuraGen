import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToString } from "react-dom/server";
import * as Babel from "@babel/standalone";
import * as variantsMod from "../src/animation/variants.js";

console.log("=================================================================");
console.log("🧪 AuraGen GenerationProgress Streaming Overlay Unit Tests");
console.log("   Typing Indicator, Dynamic Phase Text & Live Byte Counter");
console.log("=================================================================");

const fileUrl = new URL("../src/components/GenerationProgress.jsx", import.meta.url);
const source = fs.readFileSync(fileUrl, "utf-8");

const transpiled = (Babel.default || Babel).transform(source, {
  presets: [
    ["react", { runtime: "classic" }],
    ["env", { modules: "commonjs" }]
  ],
  filename: "GenerationProgress.jsx"
}).code;

const exportsObj = {};
const moduleObj = { exports: exportsObj };

const motionProxy = new Proxy(
  {},
  {
    get: (_, tag) => {
      return function MotionStub({ children, variants, initial, animate, exit, transition, ...rest }) {
        return React.createElement(String(tag), rest, children);
      };
    }
  }
);

const customRequire = (mod) => {
  if (mod === "react") return React;
  if (mod === "framer-motion") {
    return {
      motion: motionProxy,
      useReducedMotion: () => false
    };
  }
  if (mod.includes("variants")) return variantsMod;
  if (mod === "prop-types") {
    const anyProp = Object.assign(() => {}, { isRequired: () => {} });
    return {
      bool: anyProp,
      string: anyProp,
      number: anyProp,
      func: anyProp
    };
  }
  throw new Error(`Unexpected require: ${mod}`);
};

const fn = new Function("React", "require", "exports", "module", transpiled);
fn(React, customRequire, exportsObj, moduleObj);

const GenerationProgress = moduleObj.exports.default || moduleObj.exports;
const { formatBytes, resolveGenerationStage, STREAMING_STAGES } = moduleObj.exports;

// -----------------------------------------------------------------------------
// Test 1: Dynamic Phase Progression Across Streamed Bytes & Chunks
// -----------------------------------------------------------------------------
{
  assert.equal(STREAMING_STAGES.length, 3);

  const stage0 = resolveGenerationStage({ receivedChunks: 0, bufferedBytes: 0, stageTick: 0 });
  assert.equal(stage0.stage.label, "Analyzing friction...");

  const stage1 = resolveGenerationStage({ receivedChunks: 1, totalChunks: 4, bufferedBytes: 420 });
  assert.equal(stage1.stage.label, "Designing simplified UI...");
  assert.equal(stage1.progressPct, 25);

  const stage2 = resolveGenerationStage({ receivedChunks: 3, totalChunks: 4, bufferedBytes: 1650 });
  assert.equal(stage2.stage.label, "Injecting code...");
  assert.equal(stage2.progressPct, 75);

  // Byte-driven fallback when totalChunks is omitted
  const byteStage2 = resolveGenerationStage({ receivedChunks: 2, totalChunks: null, bufferedBytes: 1800 });
  assert.equal(byteStage2.stage.label, "Injecting code...");

  console.log("✅ Test 1 Passed: Dynamic streaming phases progress accurately.");
}

// -----------------------------------------------------------------------------
// Test 2: Byte Counter Formatting Utility
// -----------------------------------------------------------------------------
{
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(845), "845 B");
  assert.equal(formatBytes(2048), "2.00 KB");
  assert.equal(formatBytes(-50), "0 B");

  console.log("✅ Test 2 Passed: formatBytes formats raw and KB byte counts cleanly.");
}

// -----------------------------------------------------------------------------
// Test 3: Rendered Overlay Contains Typing Indicator, Dynamic Text & Live Byte Counter
// -----------------------------------------------------------------------------
{
  const html = renderToString(
    React.createElement(GenerationProgress, {
      isVisible: true,
      activeField: "annualIncome",
      bufferedBytes: 1536,
      receivedChunks: 3,
      totalChunks: 4,
      streamId: "stream_99",
      onCancel: () => {}
    })
  );

  const plainHtml = html.replace(/<!--[\s\S]*?-->/g, "");

  assert.ok(plainHtml.includes('data-testid="generation-progress-overlay"'));
  assert.ok(plainHtml.includes('data-testid="typing-indicator"'), "Typing indicator dots must render");
  assert.ok(plainHtml.includes('data-testid="live-byte-counter"'), "Live byte counter must render");
  assert.ok(plainHtml.includes("1.50 KB"), "Formatted KB size must appear in live byte counter");
  assert.ok(plainHtml.includes("1,536 bytes"), "Exact byte count must appear in live byte counter");
  assert.ok(plainHtml.includes("Injecting code..."), "Dynamic stage label must render");
  assert.ok(plainHtml.includes("Chunk 3/4"), "Chunk progress must render");
  assert.ok(plainHtml.includes("Annual Income"), "Formatted active friction field must render");
  assert.ok(plainHtml.includes('aria-busy="true"'), "Accessible busy status must be set");

  console.log("✅ Test 3 Passed: Overlay renders typing indicator, stage label, and live byte counter.");
}

// -----------------------------------------------------------------------------
// Test 4: Hidden State Returns Empty Output Cleanly
// -----------------------------------------------------------------------------
{
  const hiddenHtml = renderToString(
    React.createElement(GenerationProgress, {
      isVisible: false,
      bufferedBytes: 500
    })
  );
  assert.equal(hiddenHtml, "");
  console.log("✅ Test 4 Passed: isVisible=false cleanly suppresses overlay rendering.");
}

console.log("=================================================================");
console.log("🎉 All 4 GenerationProgress Streaming Overlay Tests Passed!");
console.log("=================================================================");
