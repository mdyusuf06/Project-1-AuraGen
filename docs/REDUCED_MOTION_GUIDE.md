# Accessible Reduced Motion Fallback Strategies

**Author:** Raksha R. (Senior Frontend Lead)  
**Module:** [`frontend/src/animation/variants.js`](../frontend/src/animation/variants.js)

---

## 1. Operating System Compliance

AuraGen actively monitors the user's `prefers-reduced-motion` media query (via Framer Motion's `useReducedMotion`) to support vestibular sensitivity:
- On Windows: *Settings -> Accessibility -> Visual effects -> Animation effects (Off)*.
- On macOS: *System Settings -> Accessibility -> Display -> Reduce motion (On)*.

## 2. Safe Variant Reflection via `getAccessibleVariant`

Dynamic Framer Motion functional variants (such as `stepSlideVariant.initial(custom)` and `stepSlideVariant.exit(custom)`) must not be destructively spread as objects:

```javascript
export function getAccessibleVariant(variant, reduceMotion = false) {
  if (!reduceMotion || !variant) return variant;

  const processVariantProp = (prop) => {
    if (typeof prop === "function") {
      return (custom) => {
        const evaluated = prop(custom);
        return { ...(evaluated || {}), x: 0, y: 0, scale: 1 };
      };
    }
    if (typeof prop === "object" && prop !== null) {
      return { ...prop, x: 0, y: 0, scale: 1 };
    }
    return prop;
  };

  return {
    ...variant,
    initial: processVariantProp(variant.initial),
    animate: processVariantProp(variant.animate),
    exit: processVariantProp(variant.exit)
  };
}
```

### Dual-Layer Enforcement
1. **`getAccessibleVariant(variant, reduceMotion)`:** Zeroes spatial offsets (`x: 0`, `y: 0`, `scale: 1`) across object and callable variants while preserving opacity transitions.
2. **`stepSlideVariant` Direct Guard:** Evaluates `custom.reduceMotion` directly inside `initial` and `exit` callbacks before applying `+/-36px` horizontal offsets.
