# AuraGen Engineering & Evaluation Troubleshooting Guide

**Author:** Raksha R. (Senior Frontend Lead)  
**Applies to:** Monorepo (`backend`, `frontend`, WebSocket Protocol)

---

## 1. Quick Diagnostic Checklist

If experiencing unexpected behavior during a demonstration or testing run, verify these 5 health checks:

| Check | Expected Value | Diagnostic Command |
| :--- | :--- | :--- |
| **Backend HTTP Health** | `HTTP 200 OK` | `curl.exe -s http://localhost:8080/health` |
| **Backend Port** | `8080` LISTENING | `netstat -ano \| findstr "8080"` |
| **Frontend Next.js** | `HTTP 200 OK` | `curl.exe -s -I http://localhost:3000` |
| **Frontend Port** | `3000` LISTENING | `netstat -ano \| findstr "3000"` |
| **WebSocket Connection** | `WS Connected` (Green) | Inspect HUD banner in browser header |

---

## 2. Port Collisions (Port 3000 or 8080 In Use)

### Symptom
Next.js fails to start on port 3000 (`EADDRINUSE: address already in use :::3000`) or chooses an unexpected fallback port like `3001`. Or the backend crashes on startup with `EADDRINUSE: address already in use :::8080`.

### Solution (Windows PowerShell)
```powershell
# 1. Identify which Process ID (PID) is listening on port 3000 or 8080
Get-NetTCPConnection -LocalPort 3000, 8080 -ErrorAction SilentlyContinue | Select-Object OwningProcess, LocalPort

# 2. Terminate the blocking process by PID (e.g. PID 18540)
Stop-Process -Id <PID> -Force

# 3. Verify ports are completely free
netstat -ano | findstr "3000 8080"
```

### Solution (macOS / Linux / Bash)
```bash
# Identify and terminate process on port 3000 or 8080
lsof -ti:3000 | xargs kill -9
lsof -ti:8080 | xargs kill -9
```

---

## 3. WebSocket Disconnection & Reconnection Issues

### Symptom
The Telemetry HUD header displays `WS Disconnected` (amber pulse) or `WS Reconnecting...`, and cognitive load metrics fail to stream to the backend terminal.

### Root Causes & Fixes
1. **Backend Server Is Not Running:**
   - Verify the backend is running via `cd backend && npm run dev`.
   - Confirm terminal output: `[AuraGen WS] Server listening on ws://localhost:8080`.
2. **Environment URL Mismatch:**
   - Verify `frontend/.env.local` contains:
     ```bash
     NEXT_PUBLIC_WS_URL=ws://localhost:8080
     ```
   - If using remote or Docker deployments, ensure `ws://` protocol matches host network routing.
3. **Exponential Backoff with Jitter Active:**
   - The underlying `wsService.js` retries connections using `baseReconnectDelayMs = 1000ms` capped at `maxReconnectDelayMs = 15000ms` (`1000ms`, `2000ms`, `4000ms`, `8000ms`, `15000ms`), plus `0–299ms` random jitter.
   - Starting the backend server automatically triggers reconnection on the next retry interval; clean disconnects while `CONNECTING` defer `.close(1000)` until `onopen` to prevent browser handshake warnings.

---

## 4. Next.js 15 Webpack Cache & Stale Build Issues

### Symptom
Changes made to files do not reflect in the browser, or the browser shows a stale runtime error after modifying dynamic import variants.

### Root Cause
Next.js caches build chunks in `frontend/.next/`. Long-running dev servers can retain stale memory references across branch switches.

### Solution
```powershell
# Stop running Next.js dev server
Stop-Process -Name "node" -Force -ErrorAction SilentlyContinue

# Clear Next.js cache directory
Remove-Item -Recurse -Force frontend\.next -ErrorAction SilentlyContinue

# Restart fresh dev server
npm --prefix frontend run dev
```

---

## 5. Framer Motion Dynamic Variant Function Errors

### Symptom
Browser console throws `Runtime TypeError: a[d] is not a function` during step navigation or morph transitions.

### Root Cause
In Framer Motion, dynamic variants (such as `stepSlideVariant`) use functions for parameterized transitions:
```javascript
export const stepSlideVariant = {
  initial: (direction) => ({ x: direction > 0 ? 36 : -36, opacity: 0 }),
  exit: (direction) => ({ x: direction > 0 ? -36 : 36, opacity: 0 })
};
```
If an accessibility wrapper or utility applies destructive object spreading (`{ ...stepSlideVariant.initial }`), it converts the function into an empty object `{}`. When Framer Motion subsequently invokes `a[d](custom)`, a `TypeError` occurs.

### Fix Implemented in AuraGen
In [frontend/src/animation/variants.js](file:///c:/Users/Admin/OneDrive/Desktop/Project-1-AuraGen/frontend/src/animation/variants.js), `getAccessibleVariant` uses function reflection:
```javascript
const processVariantProp = (prop) => {
  if (typeof prop === "function") {
    return (custom) => ({
      ...prop(custom),
      x: 0,
      y: 0,
      scale: 1,
      transition: { duration: 0.15 }
    });
  }
  // Standard object variant handling
};
```
Always use `getAccessibleVariant(variant, reducedMotion)` to safely adjust animations for accessibility.

---

## 6. Accessibility & Reduced Motion Testing

### Symptom
Animations do not appear when running the application on certain systems or accessibility modes.

### Diagnosis
AuraGen strictly respects operating system accessibility preferences (`prefers-reduced-motion`).
- On Windows: *Settings $\to$ Accessibility $\to$ Visual effects $\to$ Animation effects (Off)*.
- On macOS: *System Settings $\to$ Accessibility $\to$ Display $\to$ Reduce motion (On)*.

### Expected Behavior Under Reduced Motion
When reduced motion is enabled:
- Morph transitions use smooth opacity fades without spatial translations (`x`, `y` zeroed).
- Stepper slide-ins do not animate across the horizontal axis.
- Shimmer skeleton uses high-contrast static states.
- Cognitive load score transitions remain fully legible.

---

## 7. Test Suite Execution & Typeless Module Warnings

### Symptom
Running `npm test` prints:
```text
(node:15156) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file ... is not specified
```

### Explanation
This is an informational warning emitted by Node.js when ES module syntax (`import`/`export`) is used inside files ending in `.js` within a package whose `package.json` omits `"type": "module"`. Node.js automatically detects the ES syntax, reparses the module, and executes all tests with 100% fidelity. All 81 test cases (`70` frontend + `11` backend) pass cleanly.

---

## 8. Slow-Request Diagnosis & Latency Budget Troubleshooting

### Symptom
The UI transformation feels sluggish, or an end-to-end assistance journey exceeds the 180-second ceiling.

### Diagnostic Steps
1. **Check Generation Duration:** Click the bottom-right **`Debug HUD`** pill to expand `TelemetryDebugPanel` (press `Escape` to collapse) and check `durationMs` under generation timing.
   - If `durationMs > 4,000ms`, confirm whether `GenerationFallbackManager` engaged Pavilson's prebuilt fallback template.
2. **Inspect Backend WebSocket Logs:** Look for timestamps:
   - `[Telemetry] ... score=.../70` (Time score crossed threshold)
   - `[CodeGen] Calling generateComponent()...` (Time code generation started)
   - `[CodeGen] Sent { type: "component", code }` (Time response left server)
3. **Verify Main Thread Blocking:**
   - In Chrome DevTools, open the **Performance** tab and record 5 seconds while triggering friction.
   - Long tasks ($> 50\text{ms}$) indicate high-frequency mouse event handlers or heavy Babel AST compilation. Ensure 100ms mouse throttling is functioning.
4. **Network Latency Check:**
   - For local development, WebSocket ping should be $< 5\text{ms}$. If WebSocket latency $> 50\text{ms}$, inspect local firewall or proxy settings.

---

## 9. Windows PowerShell Execution Policy (`PSSecurityException`)

### Symptom
Running `npm run dev` or npm scripts fails in PowerShell with:
```text
File ...\npm.ps1 cannot be loaded because running scripts is disabled on this system.
```

### Solution
Open PowerShell as Current User and set the ExecutionPolicy to RemoteSigned:
```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```
Or run commands via Command Prompt (`cmd.exe`) where execution policy is not enforced.

---

## 10. Next.js Automatic Port Fallback (Port 3001 Instead of 3000)

### Symptom
Next.js outputs:
```text
Port 3000 is in use, trying 3001 instead.
```
Navigating to `http://localhost:3000` serves a stale application or 404.

### Solution
1. Identify and kill the lingering node process holding port 3000:
   ```powershell
   Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | Select-Object OwningProcess
   Stop-Process -Id <OwningProcess> -Force
   ```
2. Re-launch `npm --prefix frontend run dev` to ensure it binds directly to port 3000.

---

## 11. High-DPI Displays & Trackpad Hardware Differences

### Clarification
- On high-DPI displays (Retina, 4K), cursor movement pixel distances can be proportionally higher.
- AuraGen's velocity variance normalization denominator ($600\text{ px/s}$) incorporates dynamic range compression ($\sqrt{\sigma^2}$) to remain balanced across trackpads, standard optical mice, and high-DPI gaming sensors.
- If testing on trackpads, smooth multi-touch gestures generate gentle velocity profiles; triggering friction requires erratic directional reversals ($> 45^\circ$) or rapid click bursts.
