# AuraGen Master Documentation Index & Knowledge Base

**Author:** Raksha R. (Senior Frontend Lead)  
**Branch:** `raksha-telemetry`  
**Repository:** `https://github.com/mdyusuf06/Project-1-AuraGen.git`

---

## 1. Master Document Directory (25 Documents)

| Document | Primary Focus | Key Audience |
| :--- | :--- | :--- |
| [README.md](../README.md) | Full project overview, setup, and run instructions | All Engineers & Evaluators |
| [FRONTEND_MODULES.md](FRONTEND_MODULES.md) | Deep dive into Weeks 2–4 frontend modules | Frontend Engineers |
| [TELEMETRY_SPECIFICATION.md](TELEMETRY_SPECIFICATION.md) | Cognitive Load Score math, smoothing, and sensor pipeline | Telemetry & Data Leads |
| [FAST_PROCESSING_BUDGET.md](FAST_PROCESSING_BUDGET.md) | 180-second fast-processing budget and latency guide | Performance Engineers |
| [TROUBLESHOOTING.md](TROUBLESHOOTING.md) | Port conflicts, WebSocket drops, and Next.js cache fixes | Evaluators & Developers |
| [DEVELOPER_WORKFLOW.md](DEVELOPER_WORKFLOW.md) | Git conventions, branch rules, and PR checklist | Team Collaborators |
| [TELEMETRY_FLOW.md](TELEMETRY_FLOW.md) | Telemetry architecture diagram and bounded queues | Architecture Reviewers |
| [USE_TELEMETRY_API.md](USE_TELEMETRY_API.md) | Complete `useTelemetry` hook and pure math API reference | Frontend Developers |
| [COGNITIVE_SCORE_GAUGE.md](COGNITIVE_SCORE_GAUGE.md) | Circular SVG score gauge geometry and status bands | UI/UX Designers |
| [TELEMETRY_ANALYTICS_CHART.md](TELEMETRY_ANALYTICS_CHART.md) | Time-series SVG score chart and CSV export triggers | Analytics Engineers |
| [WIZARD_SPECIFICATION.md](WIZARD_SPECIFICATION.md) | 3-step `ConversationalWizard` UX and navigation spec | Product Designers |
| [FINANCIAL_FORM_SCHEMA.md](FINANCIAL_FORM_SCHEMA.md) | 21-field disclosure schema and validation helpers | Full-Stack Engineers |
| [SPRING_PHYSICS_GUIDE.md](SPRING_PHYSICS_GUIDE.md) | Calibrated Framer Motion spring physics and variants | Animation Engineers |
| [REDUCED_MOTION_GUIDE.md](REDUCED_MOTION_GUIDE.md) | WCAG reduced-motion variant reflection strategy | Accessibility Auditors |
| [ERROR_BOUNDARY_GUIDE.md](ERROR_BOUNDARY_GUIDE.md) | Resilient UI `ErrorBoundary` and privacy masking | QA & Resilience Leads |
| [FALLBACK_TEMPLATES_GUIDE.md](FALLBACK_TEMPLATES_GUIDE.md) | 4-second timeout manager and prebuilt template registry | Backend Integrators |
| [FORM_REVERT_GUIDE.md](FORM_REVERT_GUIDE.md) | Bidirectional 21-field value preservation and revert | State Management Leads |
| [ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md) | WCAG 2.1 AA accessibility compliance checklist | Compliance Reviewers |
| [DEBUG_PANEL_GUIDE.md](DEBUG_PANEL_GUIDE.md) | Floating `TelemetryDebugPanel` diagnostic cockpit guide | QA Engineers |
| [WEBSOCKET_PROTOCOL.md](WEBSOCKET_PROTOCOL.md) | Client-server JSON WebSocket message contracts | Full-Stack Integrators |
| [CSV_EXPORT_DICTIONARY.md](CSV_EXPORT_DICTIONARY.md) | 12-column PascalCase CSV export data dictionary | Data Analysts |
| [CONFUSION_EVALUATION_RUBRIC.md](CONFUSION_EVALUATION_RUBRIC.md) | Calm vs confused evaluation scoring and phase rubric | Demonstration Evaluators |
| [RESPONSIVE_CHECKLIST.md](RESPONSIVE_CHECKLIST.md) | Mobile, tablet, and desktop responsive test matrix | QA & Frontend Leads |
| [COMPONENT_STYLE_GUIDE.md](COMPONENT_STYLE_GUIDE.md) | Client module rules and dark glassmorphic palette | Code Reviewers |
| [DEMO_SCRIPT.md](DEMO_SCRIPT.md) | 5-minute national project demonstration walkthrough | Evaluator Presentations |

---

## 2. Quick Verification Commands

```powershell
# Run all frontend unit tests (70 tests across 7 suites)
npm --prefix frontend test

# Run backend WebSocket integration tests (11 tests)
npm --prefix backend test

# Verify Next.js production build
npm --prefix frontend run build
```
