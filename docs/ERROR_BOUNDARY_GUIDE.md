# `ErrorBoundary` & UI Resilience Guide

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/fallback/ErrorBoundary.js`](../frontend/src/fallback/ErrorBoundary.js)

---

## 1. Architecture & Privacy Guarantees

`ErrorBoundary` wraps dynamic UI modules (generated and prebuilt wizards) using React `getDerivedStateFromError` / `componentDidCatch` so rendering failures never crash the application shell.

### Privacy-First Error Masking (`WizardErrorFallback`)
- Internal stack traces, syntax errors, and AST compiler outputs are strictly suppressed from end-user UI.
- Displays a branded dark recovery card (`bg-[#11172A] border-rose-500/30`) labeled **`Assistant Recovery`** confirming that all previously entered form data remains safe.

## 2. Dual Recovery Flow & Loading Resilience (`onRetry`, `onRestoreOriginal`, `WizardLoadingSkeleton`)

1. **`Retry Assistance` (`onRetry`):** Clears boundary error state and re-mounts the simplified assistant.
2. **`Return to Original Form` (`onRestoreOriginal`):** Safely restores the standard 21-field disclosure form with all user inputs preserved in React state.
3. **Accessible Loading Skeleton (`WizardLoadingSkeleton`):** Exposes `role="status"`, `aria-busy="true"`, and `aria-live="polite"` while guarding non-string `activeField` values (falling back to `"Financial Input"`).
