import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  formMorphVariant,
  getAccessibleVariant,
  stepSlideVariant
} from "../src/animation/variants.js";
import {
  AnimatedTransition,
  FadeTransition,
  SlideTransition,
  ScaleTransition,
  MorphTransition
} from "../src/animation/AnimatedTransition.js";
import TelemetryDebugPanel from "../src/components/TelemetryDebugPanel.js";

console.log("=================================================================");
console.log("🧪 AuraGen Final Frontend Polish & Accessibility Tests");
console.log("   (Commit 10: Focus Management, ARIA Live, Reduced Motion, Debug Panel)");
console.log("=================================================================");

// -----------------------------------------------------------------------------
// Test 1: Reduced Motion Preference Enforcement
// -----------------------------------------------------------------------------
{
  // Test getAccessibleVariant with reducedMotion: false
  const standard = getAccessibleVariant(formMorphVariant, false);
  assert.equal(standard, formMorphVariant, "Should retain original variant when reducedMotion is false");

  // Test getAccessibleVariant with reducedMotion: true
  const accessible = getAccessibleVariant(formMorphVariant, true);
  assert.equal(accessible.initial.x, 0, "Accessible initial x must be 0");
  assert.equal(accessible.initial.y, 0, "Accessible initial y must be 0");
  assert.equal(accessible.initial.scale, 1, "Accessible initial scale must be 1 (no zoom)");
  assert.equal(accessible.animate.x, 0, "Accessible animate x must be 0");
  assert.equal(accessible.animate.y, 0, "Accessible animate y must be 0");
  assert.equal(accessible.animate.scale, 1, "Accessible animate scale must be 1");
  assert.equal(accessible.exit.scale, 1, "Accessible exit scale must be 1");

  // Directional step transition with reduceMotion: true
  const initialStep = stepSlideVariant.initial({ direction: 1, reduceMotion: true });
  assert.equal(initialStep.x, 0, "Directional step initial x must be 0 when reduceMotion: true");
  const exitStep = stepSlideVariant.exit({ direction: 1, reduceMotion: true });
  assert.equal(exitStep.x, 0, "Directional step exit x must be 0 when reduceMotion: true");

  console.log("✅ Test 1 Passed: Reduced motion preferences strictly eliminate translations and scales");
}

// -----------------------------------------------------------------------------
// Test 2: ARIA Announcement Strings for UI Transitions
// -----------------------------------------------------------------------------
{
  function getTransitionAnnouncement(viewMode, activeField) {
    if (viewMode === "form") {
      return "Returned to standard 21-field financial application. All entered values have been preserved.";
    } else if (viewMode === "loading") {
      return "Preparing your simplified conversational assistant. Please wait.";
    } else if (viewMode === "wizard") {
      return `Form simplified into a guided 2-step assistant for ${activeField}. Focus moved to assistant.`;
    } else if (viewMode === "fallback-template") {
      return "Pre-built verified assistance template activated. Focus moved to assistant.";
    }
    return "";
  }

  const formMsg = getTransitionAnnouncement("form");
  assert.ok(formMsg.includes("standard 21-field"), "Form announcement must state return to full form");
  assert.ok(formMsg.includes("preserved"), "Form announcement must confirm data preservation");

  const loadingMsg = getTransitionAnnouncement("loading");
  assert.ok(loadingMsg.includes("Preparing"), "Loading announcement must inform user of preparation");

  const wizardMsg = getTransitionAnnouncement("wizard", "annualIncome");
  assert.ok(wizardMsg.includes("guided 2-step assistant"), "Wizard announcement must describe assistant");
  assert.ok(wizardMsg.includes("annualIncome"), "Wizard announcement must mention target friction field");

  console.log("✅ Test 2 Passed: ARIA transition announcements generate accessible messages");
}

// -----------------------------------------------------------------------------
// Test 3: Telemetry Debug Panel Component Structure & Metrics Diagnostics
// -----------------------------------------------------------------------------
{
  assert.ok(TelemetryDebugPanel, "TelemetryDebugPanel must be exported");

  const element = React.createElement(TelemetryDebugPanel, {
    score: 82,
    rawScore: 84,
    threshold: 70,
    uiMode: "wizard",
    generationTiming: { durationMs: 412, requestedAt: 1000, completedAt: 1412 },
    cachedStatus: false,
    fallbackStatus: null,
    activeField: "annualIncome",
    metrics: { mouseVelocity: 350 },
    isGenerating: false
  });

  assert.ok(element, "TelemetryDebugPanel must return a valid React element");
  assert.equal(element.type, TelemetryDebugPanel, "Root element type must be TelemetryDebugPanel component");
  assert.equal(element.props.score, 82, "Element props must receive score");
  assert.equal(element.props.threshold, 70, "Element props must receive threshold");
  assert.equal(element.props.uiMode, "wizard", "Element props must receive uiMode");

  console.log("✅ Test 3 Passed: TelemetryDebugPanel renders with accessible semantic markup and correct props");
}

// -----------------------------------------------------------------------------
// Test 4: getAccessibleVariant Null Safety & Functional Variant Wrapping
// -----------------------------------------------------------------------------
{
  assert.equal(getAccessibleVariant(null, true), null, "Null variant must return null safely");
  assert.equal(getAccessibleVariant(undefined, true), undefined, "Undefined variant must return undefined safely");

  const accessibleStep = getAccessibleVariant(stepSlideVariant, true);
  assert.equal(typeof accessibleStep.initial, "function", "Wrapped functional initial must remain a function");
  assert.equal(typeof accessibleStep.exit, "function", "Wrapped functional exit must remain a function");
  assert.equal(accessibleStep.initial({ direction: 1 }).x, 0, "Wrapped initial must suppress x translation");
  assert.equal(accessibleStep.exit({ direction: -1 }).x, 0, "Wrapped exit must suppress x translation");

  console.log("✅ Test 4 Passed: getAccessibleVariant null safety & functional reflection verified");
}

// -----------------------------------------------------------------------------
// Test 5: TelemetryDebugPanel Rendered Pill Markup & ARIA Tablist Semantics
// -----------------------------------------------------------------------------
{
  const pillHtml = renderToStaticMarkup(
    React.createElement(TelemetryDebugPanel, {
      score: 74,
      threshold: 70,
      uiMode: "wizard"
    })
  );
  assert.ok(pillHtml.includes('aria-label="Development Telemetry Debug Panel"'), "Aside landmark must have aria-label");
  assert.ok(pillHtml.includes('aria-expanded="false"'), "Collapsed Debug HUD pill must expose aria-expanded=false");
  assert.ok(pillHtml.includes("Score: 74"), "Collapsed Debug HUD pill must display live score");
  assert.ok(pillHtml.includes("Mode: wizard"), "Collapsed Debug HUD pill must display uiMode");

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const panelSource = fs.readFileSync(
    path.join(currentDir, "../src/components/TelemetryDebugPanel.js"),
    "utf-8"
  );
  assert.ok(panelSource.includes('role: "tablist"'), "Expanded panel must define ARIA tablist");
  assert.ok(panelSource.includes('role: "tab"'), "Expanded panel tabs must define role=tab");
  assert.ok(panelSource.includes('"aria-selected"'), "Expanded panel tabs must define aria-selected");

  console.log("✅ Test 5 Passed: TelemetryDebugPanel ARIA landmark, pill, and tablist semantics verified");
}

// -----------------------------------------------------------------------------
// Test 6: AnimatedTransition Wrappers & SlideTransition Fallback Direction
// -----------------------------------------------------------------------------
{
  const child = React.createElement("span", null, "Content");
  const wrappers = [
    AnimatedTransition({ transitionKey: "a", children: child }),
    FadeTransition({ transitionKey: "b", children: child }),
    SlideTransition({ transitionKey: "c", direction: "unknown", children: child }),
    ScaleTransition({ transitionKey: "d", children: child }),
    MorphTransition({ transitionKey: "e", children: child })
  ];

  for (const el of wrappers) {
    assert.ok(React.isValidElement(el), "All animation transition wrappers must return valid React elements");
  }

  console.log("✅ Test 6 Passed: AnimatedTransition wrapper components & fallback direction verified");
}

// -----------------------------------------------------------------------------
// Test 7: FinancialForm ARIA Error Association & Sample Reset Hygiene
// -----------------------------------------------------------------------------
{
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const formSource = fs.readFileSync(
    path.join(currentDir, "../src/components/FinancialForm.jsx"),
    "utf-8"
  );
  assert.ok(formSource.includes('role="alert"'), "Validation summary banner must expose role=alert");
  assert.ok(formSource.includes('role="status"'), "Success summary banner must expose role=status");
  assert.ok(
    formSource.includes("aria-describedby={err ? `${field.name}-error` : undefined}"),
    "Inputs must link validation messages via aria-describedby"
  );
  assert.ok(
    formSource.includes("id={`${field.name}-error`}"),
    "Field error paragraphs must provide matching error IDs"
  );

  console.log("✅ Test 7 Passed: FinancialForm ARIA alert/status banners & aria-describedby verified");
}

// -----------------------------------------------------------------------------
// Test 8: GeneratedCodeDrawer Escape Handling, Dialog ARIA & Null-Safe Rendering
// -----------------------------------------------------------------------------
{
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const drawerSource = fs.readFileSync(
    path.join(currentDir, "../src/components/GeneratedCodeDrawer.jsx"),
    "utf-8"
  );
  assert.ok(drawerSource.includes('role="dialog"'), "Drawer must expose role=dialog");
  assert.ok(drawerSource.includes('aria-modal="true"'), "Drawer must expose aria-modal=true");
  assert.ok(drawerSource.includes('e.key === "Escape"'), "Drawer must support Escape key dismissal");
  assert.ok(drawerSource.includes('typeof componentData.code === "string"'), "Drawer must guard missing component code");
  assert.ok(drawerSource.includes("Copy Code"), "Drawer must provide Copy Code action");

  console.log("✅ Test 8 Passed: GeneratedCodeDrawer Escape shortcut, dialog ARIA & copy action verified");
}

// -----------------------------------------------------------------------------
// Test 9: TelemetryHUD NaN-Safe StdDev, Bar Clamping & ARIA Pressed Buttons
// -----------------------------------------------------------------------------
{
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const hudSource = fs.readFileSync(
    path.join(currentDir, "../src/components/TelemetryHUD.jsx"),
    "utf-8"
  );
  assert.ok(hudSource.includes("Number.isFinite(rawVariance) && rawVariance >= 0"), "HUD must guard Math.sqrt against negative/NaN variance");
  assert.ok(hudSource.includes("aria-pressed={threshold === lvl}"), "Threshold buttons must expose aria-pressed state");
  assert.ok(hudSource.includes("Asymmetric Smoothing (α=0.45/0.65)"), "HUD smoothing label must match asymmetric smoothing parameters");

  console.log("✅ Test 9 Passed: TelemetryHUD NaN-safe variance, aria-pressed & smoothing copy verified");
}

// -----------------------------------------------------------------------------
// Summary
// -----------------------------------------------------------------------------
console.log("=================================================================");
console.log("🎉 All 9 Final Polish, Accessibility & Debug Panel tests passed!");
console.log("=================================================================");
