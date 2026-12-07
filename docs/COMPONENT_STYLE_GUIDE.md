# Frontend Component Style Guide & Architecture Conventions

**Author:** Raksha R. (Senior Frontend Lead)  
**Scope:** Next.js App Router, Framer Motion & Tailwind CSS Components

---

## 1. Architectural Rules

1. **Client Components:** Always declare `"use client";` at the top of interactive components, hooks, and fallback wrappers using browser APIs or React state.
2. **Direct Motion Imports:** Import `motion`, `AnimatePresence`, and `useReducedMotion` directly from `"framer-motion"` rather than deep internal paths to maintain Next.js 15 / Webpack 5 compatibility.
3. **Semantic Markup & Accessibility:** Prefer standard semantic elements (`<aside>`, `<h2>`, `<button type="button">`, `role="status"`) with explicit `focus-visible:ring-2 focus-visible:ring-indigo-500` outlines.
4. **Dark Glassmorphic Surface Palette:** Style primary panels with AuraGen dark tokens (`#080B16` background, `#11172A` glass cards, `#8057FF` violet glow, `#25D9E8` cyan indicator) paired with `backdrop-blur-xl` and subtle `border-indigo-500/25` borders.
5. **Dual `.js`/`.jsx` Compatibility:** Keep Node-testable helper modules (`variants.js`, `ErrorBoundary.js`, `prebuiltTemplates.js`, `generationFallbackManager.js`) using standard ES modules and JSX-free `React.createElement` where executed directly under `node tests/*.test.mjs`.
