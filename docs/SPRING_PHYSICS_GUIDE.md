# Framer Motion Spring Physics Calibration Guide

**Author:** Raksha R. (Senior Frontend Lead)  
**File:** [`frontend/src/animation/variants.js`](../frontend/src/animation/variants.js)

---

## 1. Calibrated `springTransition` Matrix

AuraGen calibrates `springTransition` parameters for responsive, non-jarring SaaS UI transitions without visual overshoot:

| Parameter | Verified Value | Rationale |
| :--- | :--- | :--- |
| **`type`** | `"spring"` | Physics-driven motion rather than fixed linear curves. |
| **`stiffness`** | `320` | Responsive snap ensuring prompt entrance for the simplified assistant. |
| **`damping`** | `26` | Controlled kinetic dissipation preventing oscillatory bounce. |
| **`mass`** | `0.85` | Lightweight virtual inertia matching card-level UI containers. |

## 2. Exported Transformation & Navigation Variants

- **`scaleDown` / `originalFormMorphVariant`:** Exits the 21-field form with `opacity: 0`, `scale: 0.94`, and `duration: 0.35` (`350ms`, calibrated inside the `300–400ms` range) using `[0.32, 0, 0.67, 0]` easing.
- **`wizardMorphVariant`:** Slides and scales the Conversational Wizard into place (`scale: 0.96 -> 1`, `y: 24 -> 0`) using `springTransition`.
- **`revertMorphVariant`:** Smoothly restores the original form (`scale: 0.97 -> 1`, `y: -14 -> 0`) with zero page reload.
- **`simplifyingOverlayVariant` (`overlayVariant`):** Glassmorphic overlay scaling `0.92 -> 1.0` (`0.28s` ease-out enter, `0.22s` scale `1.04` exit).
- **`stepSlideVariant`:** Direction-aware functional variant translating `x: +36px -> 0` (forward) or `x: -36px -> 0` (backward), honoring `custom.reduceMotion`.
- **`reviewCardVariant` / `staggerContainer` / `staggerItem`:** Orchestrated `0.06s` staggered entrance for form cards and final review summaries.
