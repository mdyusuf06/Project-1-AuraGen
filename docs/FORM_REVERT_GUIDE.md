# Bidirectional Form State Preservation & Revert Protocol

**Author:** Raksha R. (Senior Frontend Lead)  
**Module:** [`frontend/src/app/page.js`](../frontend/src/app/page.js) & WebSocket Protocol

---

## 1. Zero Data Loss Invariant (`handleRevertToOriginalForm`)

When a user switches between the 21-field `FinancialForm` and `ConversationalWizard` (or any prebuilt fallback template):
- **100% Data Preservation:** All inputs updated in the wizard merge continuously into central `sharedFormValues` React state initialized via `createInitialFormValues()`.
- **Timer & Template Cleanup:** Reverting clears in-flight `overlayTimerRef` and `loadingTimerRef` handles, hides `SimplifyingOverlay`, clears `activeFallbackTemplate`, and sets `viewMode` back to `"form"`.
- **Zero Page Refresh & Confirmation Banner:** Re-mounts the 21-field form in-memory and renders the `"Original Form Restored"` confirmation notification (`type: "restored"`).

## 2. WebSocket Revert Message Specification

Upon clicking **`← Back to Original Form`** (or pressing `Escape` inside `ConversationalWizard`), the client dispatches `sendRevert(sessionId, sharedFormValues)`:
```json
{
  "type": "revert",
  "sessionId": "sess_123456",
  "timestamp": 1700000000000,
  "formValues": {
    "annualIncome": "185000",
    "employmentStatus": "Employed"
  }
}
```
