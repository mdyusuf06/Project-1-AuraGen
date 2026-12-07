import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToString } from "react-dom/server";
import * as Babel from "@babel/standalone";
import { serializeFormState } from "../src/hooks/useFormState.js";
import { ALL_FORM_FIELDS, createInitialFormValues } from "../src/data/financialFormSchema.js";

console.log("=================================================================");
console.log("🧪 AuraGen Real-Time State Mirror Integrity Integration Tests");
console.log("   financialFormState <-> aiWizardState Verification & Console Warnings");
console.log("=================================================================");

// Transpile StateIntegrityOverlay.jsx & DynamicRenderer.jsx for Node ESM evaluation
function loadJsxModule(relPath, mocks = {}) {
  const fileUrl = new URL(relPath, import.meta.url);
  const source = fs.readFileSync(fileUrl, "utf-8");
  const transpiled = (Babel.default || Babel).transform(source, {
    presets: [
      ["react", { runtime: "classic" }],
      ["env", { modules: "commonjs" }]
    ],
    filename: relPath
  }).code;

  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  const customRequire = (mod) => {
    if (mod === "react") return React;
    if (mod === "prop-types") {
      const anyProp = Object.assign(() => {}, { isRequired: () => {} });
      return {
        string: anyProp,
        number: anyProp,
        bool: anyProp,
        object: anyProp,
        func: anyProp,
        node: anyProp,
        element: anyProp,
        oneOfType: () => anyProp
      };
    }
    if (mocks[mod]) return mocks[mod];
    throw new Error(`Unexpected module require: ${mod}`);
  };

  const fn = new Function("React", "require", "exports", "module", transpiled);
  fn(React, customRequire, exportsObj, moduleObj);
  return moduleObj.exports;
}

import * as safeCompiler from "../src/utils/safeCompiler.js";

const integrityMod = loadJsxModule("../src/components/StateIntegrityOverlay.jsx");
const dynamicRendererMod = loadJsxModule("../src/components/DynamicRenderer.jsx", {
  "../utils/safeCompiler.js": safeCompiler
});

const StateIntegrityOverlay = integrityMod.default || integrityMod.StateIntegrityOverlay;
const {
  compareStateMirrorIntegrity,
  emitIntegrityWarningIfMismatched,
  normalizeMemorySnapshot
} = integrityMod;
const { extractInitialValues, normalizeWizardChangePayload } = dynamicRendererMod;

// -----------------------------------------------------------------------------
// Test 1: Perfect Mirror Between useFormState Schema & Extracted AI Wizard State
// -----------------------------------------------------------------------------
{
  const financialFormValues = {
    ...createInitialFormValues(),
    fullName: "Jordan Mercer",
    email: "jordan@infotact.com",
    annualIncome: "185000",
    employmentStatus: "full_time"
  };

  const financialFormState = serializeFormState({
    formId: "financial-application-commercial",
    values: financialFormValues,
    focusedField: "annualIncome",
    schema: ALL_FORM_FIELDS
  });

  // Pre-fill AI wizard from useFormState serialized snapshot
  const aiWizardState = extractInitialValues({}, financialFormState);

  const report = compareStateMirrorIntegrity(financialFormState, aiWizardState);
  assert.equal(report.isMirrored, true, "Initial wizard state must mirror financialFormState 100%");
  assert.equal(report.mismatches.length, 0);
  assert.equal(report.checkedCount, 21);

  const warnings = [];
  const emitted = emitIntegrityWarningIfMismatched(report, "wizard", (...args) => warnings.push(args));
  assert.equal(emitted, false, "No console warning may be emitted when states mirror");
  assert.equal(warnings.length, 0);

  console.log("✅ Test 1 Passed: financialFormState and aiWizardState mirror identically on initial morph.");
}

// -----------------------------------------------------------------------------
// Test 2: Continuous Real-Time Sync Across Multi-Step Wizard Edits & Revert
// -----------------------------------------------------------------------------
{
  let financialFormState = {
    ...createInitialFormValues(),
    fullName: "Eleanor Vance",
    annualIncome: "120000"
  };
  let aiWizardState = { ...financialFormState };

  // Simulate user editing fields in the AI wizard via DynamicRenderer's unified onChange
  const edits = [
    ["annualIncome", "165000"],
    [{ target: { name: "monthlyNetIncome", value: "9800", type: "number" } }],
    [{ employerName: "Vance Capital", jobTitle: "Managing Partner" }]
  ];

  for (const args of edits) {
    const patch = normalizeWizardChangePayload(...args);
    aiWizardState = { ...aiWizardState, ...patch };
    // Unified central state sync handler updates original form memory in real time
    financialFormState = { ...financialFormState, ...patch };

    const report = compareStateMirrorIntegrity(financialFormState, aiWizardState);
    assert.equal(report.isMirrored, true, `Mirror failed after patch ${JSON.stringify(patch)}`);
  }

  assert.equal(financialFormState.annualIncome, "165000");
  assert.equal(financialFormState.monthlyNetIncome, "9800");
  assert.equal(financialFormState.employerName, "Vance Capital");
  console.log("✅ Test 2 Passed: Continuous real-time sync keeps both memories 100% mirrored across edits.");
}

// -----------------------------------------------------------------------------
// Test 3: Mismatch Detection & Dev Console Warning Flash
// -----------------------------------------------------------------------------
{
  const financialFormState = {
    ...createInitialFormValues(),
    fullName: "Marcus Reid",
    annualIncome: "145000",
    loanAmount: "300000"
  };

  // Introduce divergence in AI wizard memory (e.g. stale or dropped field value)
  const driftedAiWizardState = {
    ...financialFormState,
    annualIncome: "95000",
    loanAmount: ""
  };

  const report = compareStateMirrorIntegrity(financialFormState, driftedAiWizardState);
  assert.equal(report.isMirrored, false, "Divergent memory must fail mirror integrity check");
  assert.equal(report.mismatches.length, 2);
  assert.deepEqual(
    report.mismatches.map((m) => m.field),
    ["annualIncome", "loanAmount"]
  );

  const consoleWarnings = [];
  const warned = emitIntegrityWarningIfMismatched(report, "wizard", (...args) =>
    consoleWarnings.push(args)
  );
  assert.equal(warned, true, "Dev console warning must flash immediately when mismatch occurs");
  assert.equal(consoleWarnings.length, 1);
  assert.ok(String(consoleWarnings[0][0]).includes("State mismatch detected"));

  console.log("✅ Test 3 Passed: Divergence immediately detected and flashed warning to dev console.");
}

// -----------------------------------------------------------------------------
// Test 4: Hidden & Open Render Verification for StateIntegrityOverlay Component
// -----------------------------------------------------------------------------
{
  const formMemory = { fullName: "Jordan Mercer", annualIncome: "185000" };
  const wizardMemoryMirrored = { fullName: "Jordan Mercer", annualIncome: "185000" };
  const wizardMemoryDrifted = { fullName: "Jordan Mercer", annualIncome: "99000" };

  // 1. Default hidden mode renders silent sentinel without cluttering UI
  const hiddenHtml = renderToString(
    React.createElement(StateIntegrityOverlay, {
      financialFormState: formMemory,
      aiWizardState: wizardMemoryMirrored,
      uiMode: "wizard"
    })
  );
  assert.ok(hiddenHtml.includes('data-testid="state-integrity-hidden-sentinel"'));
  assert.ok(hiddenHtml.includes('data-mirrored="true"'));

  // 2. Open mode with mirrored state displays MIRRORED badge
  const openMirroredHtml = renderToString(
    React.createElement(StateIntegrityOverlay, {
      financialFormState: formMemory,
      aiWizardState: wizardMemoryMirrored,
      uiMode: "wizard",
      defaultOpen: true
    })
  );
  assert.ok(openMirroredHtml.includes("MIRRORED (2/2)"));
  assert.ok(openMirroredHtml.includes("185000"));

  // 3. Open mode with drifted state visually flashes MISMATCH warning
  const openMismatchHtml = renderToString(
    React.createElement(StateIntegrityOverlay, {
      financialFormState: formMemory,
      aiWizardState: wizardMemoryDrifted,
      uiMode: "wizard",
      defaultOpen: true
    })
  );
  assert.ok(openMismatchHtml.includes("MISMATCH (1)"));
  assert.ok(openMismatchHtml.includes("Memory divergence detected"));
  assert.ok(openMismatchHtml.includes("DIFF"));

  // 4. normalizeMemorySnapshot ignores prototype pollution keys cleanly
  const safeNorm = normalizeMemorySnapshot(
    Object.assign(Object.create(null), { __proto__: "bad", annualIncome: 50000 })
  );
  assert.equal(safeNorm.annualIncome, 50000);
  assert.equal(Object.hasOwn(safeNorm, "__proto__"), false);

  console.log("✅ Test 4 Passed: StateIntegrityOverlay hidden sentinel & visual diff UI verified.");
}

console.log("=================================================================");
console.log("🎉 All 4 State Mirror Integrity Integration Tests Passed!");
console.log("=================================================================");
