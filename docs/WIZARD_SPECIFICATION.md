# `ConversationalWizard` 3-Step Assistant Specification

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/components/ConversationalWizard.jsx`](../frontend/src/components/ConversationalWizard.jsx)

---

## 1. Conversational Journey & Pre-Filled Fields

When cognitive friction crosses the trigger threshold, the 21-field form morphs into a 3-step guided wizard preserving 6 core inputs plus full `initialValues` context:
- Tracked wizard fields initialized from `initialValues`: `annualIncome`, `monthlyNetIncome`, `incomeVerificationType` (`"W2"` default), `employmentStatus` (`"Employed"` default), `employerName`, and `jobTitle`.
- **Step 1 (Income):** Collects income details with required-field validation blocking advancement until `annualIncome` is populated.
- **Step 2 (Employment):** Collects employment classification, employer name, and job title (navigable sequentially or via `jumpToStep()`).
- **Step 3 (Review & Confirm):** Consolidated summary using `reviewCardVariant` before invoking `onSubmitWizard(wizardValues)`.

## 2. Navigation, Keyboard & Resilience Controls

- **Direction-Aware Transitions:** Uses `[currentStep, direction]` tuple (`1` forward, `-1` backward) driving `stepSlideVariant` (`+/-36px`) inside `AnimatePresence mode="wait"` while respecting `useReducedMotion()`.
- **Keyboard Support:** Pressing **`Escape`** invokes `onRestoreOriginal` to revert immediately to the 21-field form; form submission (`Enter` inside inputs) triggers `handleNext`.
- **Error Boundary Testing Hook:** Exposes `simulateCrash` prop (`default: false`) to intentionally throw a render exception during `<ErrorBoundary>` recovery verification.
