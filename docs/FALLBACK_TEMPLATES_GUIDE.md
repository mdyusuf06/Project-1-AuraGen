# 4-Second Timeout & Prebuilt Fallback Templates Architecture

**Author:** Raksha R. (Senior Frontend Lead)  
**Files:** [`frontend/src/fallback/generationFallbackManager.js`](../frontend/src/fallback/generationFallbackManager.js) & [`frontend/src/fallback/prebuiltTemplates.js`](../frontend/src/fallback/prebuiltTemplates.js)

---

## 1. The 4-Second Countdown Rule

When cognitive friction crosses the trigger threshold (`70` pts), `GenerationFallbackManager` enforces `DEFAULT_GENERATION_TIMEOUT_MS` (`4000ms`), falling back to `4000ms` if a non-finite or negative `timeoutMs` is passed to the constructor:
- `startGeneration({ activeField, templateId })` clears any prior timers and starts an atomic `4,000ms` countdown.
- If a valid `{ type: "component", code }` payload arrives within 4 seconds (before fallback has triggered), the countdown is cancelled immediately and `onSuccess` fires. Late `{ type: "component" }` arrivals after fallback has already activated are ignored so `onSuccess` never overrides a fallback transition.
- If generation times out (`reason: "timeout"`), fails AST validation (`reason: "validation_failed"`), errors, receives an explicit `{ type: "fallback" }` directive, or loses the WebSocket connection, `_triggerFallback` resolves an atomic single-execution fallback.
- Duplicate fallback triggers during the same episode are blocked by `hasTriggeredFallback`.

## 2. Prebuilt Template Routing Matrix

`getFallbackTemplate(templateId, activeField)` resolves a verified prebuilt React component from `FALLBACK_TEMPLATES`:

| Template ID | Component Export | Mapped `activeField` Defaults | Wizard Layout |
| :--- | :--- | :--- | :--- |
| **`income-stepper`** | `PrebuiltIncomeWizard` | `annualIncome`, `monthlyNetIncome` | 2-step earnings & employment verification assistant (`incomeVerificationType`, `employmentStatus`, `employerName`) with dark-surface `#0D1220` / `#F4F3FF` contrast and `htmlFor` label bindings. |
| **`loan-details`** | `PrebuiltLoanWizard` | `loanAmount`, `loanPurpose` | Loan amount, term (`loanTermMonths`), and purpose assistant with dark-surface contrast and `htmlFor` label bindings. |
| **`quick-review`** | `PrebuiltQuickReviewWizard` | Explicit `templateId: "quick-review"` | Universal review and confirmation assistant displaying the active `activeField` pill while preserving entered form values. |

### React Hook Integration (`useGenerationFallback.js`)
- Wraps `GenerationFallbackManager` for React components in [`frontend/src/fallback/useGenerationFallback.js`](../frontend/src/fallback/useGenerationFallback.js).
- Exposes `{ isGenerating, fallbackState, hasTriggeredFallback, startGeneration, cancelGeneration, resetFallback, handleMessage, handleConnectionFailure }`.
- Automatically calls `handleConnectionFailure` if `isGenerating` is active when `isConnected` drops to `false` or `wsStatus` becomes `"disconnected"` or `"error"`, and cleans up active timers on unmount.

### Dynamic Registration & Graceful Revert
- External modules (such as Pavilson's validator/template bundle) can register additional templates via `registerFallbackTemplate(templateId, component)`, which validates that `templateId` is a non-empty string and `component` is a function (returning `true` on success or `false` if invalid).
- `getFallbackTemplate(templateId, activeField)` trims whitespace on both arguments; passing `"none"`, `"unavailable"`, or an unmapped `(templateId, activeField)` combination causes it to return `null`, prompting `GenerationFallbackManager` to invoke `onRestoreOriginal` and cleanly restore the 21-field form.
