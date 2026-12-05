/**
 * =============================================================================
 * AuraGen Form State Sanitizer & Token-Efficient Markdown Formatter
 * backend/src/utils/formStateFormatter.js
 * =============================================================================
 *
 * Sanitizes untrusted client JSON formState (whether structured via useFormState's
 * `{ formId, fields, focusedField }` schema, telemetry `formStateSnapshot`, or raw
 * `{ values, errors, formFields }`) and compresses it into a concise Markdown prompt
 * block for the LLM pipeline.
 *
 * Goals:
 * 1. Context Window Compression: Eliminates verbose JSON braces, repeated keys,
 *    and empty boilerplate (~70-85% smaller than raw JSON).
 * 2. High-Signal Friction Context: Explicitly surfaces the stuck/focused field
 *    and all fields currently holding validation errors at the top.
 * 3. Security & Privacy Sanitization: Strips control characters, neutralizes
 *    Markdown/HTML/prompt-injection vectors, traps prototype-pollution keys, and
 *    redacts sensitive PII/credential values before reaching the LLM.
 */

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const CONTROL_AND_BIDI_RE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu;
const HTML_TAG_RE = /<\/?[a-z][^>]*>/giu;
const SENSITIVE_FIELD_RE =
  /(?:tax|ssn|ein|tin|password|passcode|secret|token|pin|cvv|routing|account(?:_?num|number)|card|dob|birth|license|passport)/i;
const SSN_PATTERN_RE = /^\d{3}-?\d{2}-?\d{4}$/;
const EMAIL_PATTERN_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CREDIT_CARD_RE = /^(?:\d[ -]*?){13,19}$/;

/**
 * Sanitizes an untrusted string to prevent control-character smuggling,
 * Markdown heading/code-fence injection, and HTML tag injection.
 *
 * @param {*} raw
 * @param {number} [maxLen=80]
 * @returns {string}
 */
export function sanitizeMarkdownText(raw, maxLen = 80) {
  if (raw === null || raw === undefined) return "";
  let text = String(raw)
    .replace(CONTROL_AND_BIDI_RE, " ")
    .replace(HTML_TAG_RE, "")
    .replace(/[`*_~|<>#]/g, "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!text) return "";
  if (text.length > maxLen) {
    return `${text.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
  }
  return text;
}

/**
 * Sanitizes a field identifier, section ID, or form ID into a safe token.
 *
 * @param {*} raw
 * @param {string} [fallback="unknown"]
 * @returns {string}
 */
export function sanitizeIdentifier(raw, fallback = "unknown") {
  if (typeof raw !== "string" && typeof raw !== "number") return fallback;
  const cleaned = String(raw)
    .replace(CONTROL_AND_BIDI_RE, "")
    .replace(/[^A-Za-z0-9_.:-]/g, "")
    .slice(0, 64);
  if (!cleaned || UNSAFE_KEYS.has(cleaned)) return fallback;
  return cleaned;
}

function isSensitiveFieldOrValue(fieldName, valueStr) {
  if (SENSITIVE_FIELD_RE.test(fieldName)) return true;
  if (!valueStr) return false;
  if (SSN_PATTERN_RE.test(valueStr) || EMAIL_PATTERN_RE.test(valueStr) || CREDIT_CARD_RE.test(valueStr)) {
    return true;
  }
  return false;
}

/**
 * Sanitizes and compacts a field value while protecting PII and bounding token length.
 *
 * @param {string} fieldName
 * @param {*} rawValue
 * @param {number} [maxValueLength=36]
 * @returns {{ filled: boolean, preview: string }}
 */
export function sanitizeFieldValue(fieldName, rawValue, maxValueLength = 36) {
  if (rawValue === null || rawValue === undefined || rawValue === "") {
    return { filled: false, preview: "" };
  }

  if (typeof rawValue === "boolean") {
    return { filled: true, preview: rawValue ? "true" : "false" };
  }

  if (typeof rawValue === "number") {
    return Number.isFinite(rawValue)
      ? {
          filled: true,
          preview: isSensitiveFieldOrValue(fieldName, String(rawValue))
            ? "[REDACTED]"
            : String(rawValue)
        }
      : { filled: false, preview: "" };
  }

  if (Array.isArray(rawValue)) {
    if (rawValue.length === 0) return { filled: false, preview: "" };
    return {
      filled: true,
      preview: SENSITIVE_FIELD_RE.test(fieldName) ? `[REDACTED:${rawValue.length}]` : `[${rawValue.length} items]`
    };
  }

  if (typeof rawValue === "object") {
    const keys = Object.keys(rawValue).filter((k) => !UNSAFE_KEYS.has(k));
    if (keys.length === 0) return { filled: false, preview: "" };
    return { filled: true, preview: `{${keys.length} keys}` };
  }

  const sanitized = sanitizeMarkdownText(rawValue, maxValueLength);
  if (!sanitized) return { filled: false, preview: "" };

  if (isSensitiveFieldOrValue(fieldName, sanitized)) {
    return { filled: true, preview: "[REDACTED]" };
  }

  return { filled: true, preview: sanitized };
}

function extractErrorText(rawError) {
  if (!rawError) return null;
  if (typeof rawError === "string") {
    const cleaned = sanitizeMarkdownText(rawError, 96);
    return cleaned || null;
  }
  if (typeof rawError === "object") {
    const candidate = rawError.message ?? rawError.error ?? rawError.code;
    if (candidate) {
      const cleaned = sanitizeMarkdownText(candidate, 96);
      return cleaned || null;
    }
  }
  return null;
}

/**
 * Normalizes any formState shape (useFormState schema, telemetry snapshot, or raw map)
 * into a canonical array of sanitized field records.
 *
 * @param {Object} rawFormState
 * @param {Object} [options={}]
 * @returns {Object} Normalized state
 */
export function normalizeFormStateForLLM(rawFormState = {}, options = {}) {
  const input = rawFormState && typeof rawFormState === "object" ? rawFormState : {};
  const formId = sanitizeIdentifier(
    input.formId || options.formId || "financial-application",
    "financial-application"
  );

  const stuckField = sanitizeIdentifier(
    input.focusedField ||
      input.domContext?.focusedFieldId ||
      input.domContext?.activeFieldId ||
      options.activeField ||
      "",
    ""
  );

  const fallbackErrors =
    input.errors && typeof input.errors === "object"
      ? input.errors
      : input.domContext?.validationErrors && typeof input.domContext.validationErrors === "object"
      ? input.domContext.validationErrors
      : {};

  const fallbackValues =
    input.values && typeof input.values === "object"
      ? input.values
      : input.formValues && typeof input.formValues === "object"
      ? input.formValues
      : {};

  const fieldMap = new Map();

  // 1. Primary path: strict useFormState schema (`fields: [{ name, label, type, value, error, section }]`)
  if (Array.isArray(input.fields)) {
    for (const rawField of input.fields) {
      if (!rawField || typeof rawField !== "object") continue;
      const name = sanitizeIdentifier(rawField.name, "");
      if (!name) continue;

      const rawVal = rawField.value !== undefined ? rawField.value : fallbackValues[name];
      const { filled, preview } = sanitizeFieldValue(name, rawVal);
      const error = extractErrorText(
        rawField.error !== undefined && rawField.error !== null ? rawField.error : fallbackErrors[name]
      );

      fieldMap.set(name, {
        name,
        label: sanitizeMarkdownText(rawField.label || name, 48) || name,
        type: sanitizeIdentifier(rawField.type || "text", "text"),
        section: sanitizeIdentifier(rawField.section || "general", "general"),
        filled,
        preview,
        error
      });
    }
  }

  // 2. Fallback/Merge path: explicit formFields schema passed separately
  const extraSchema = Array.isArray(options.formFields) ? options.formFields : [];
  for (const rawField of extraSchema) {
    if (!rawField || typeof rawField !== "object") continue;
    const name = sanitizeIdentifier(rawField.name, "");
    if (!name || fieldMap.has(name)) continue;

    const { filled, preview } = sanitizeFieldValue(name, fallbackValues[name]);
    const error = extractErrorText(fallbackErrors[name]);
    fieldMap.set(name, {
      name,
      label: sanitizeMarkdownText(rawField.label || name, 48) || name,
      type: sanitizeIdentifier(rawField.type || "text", "text"),
      section: sanitizeIdentifier(rawField.section || "general", "general"),
      filled,
      preview,
      error
    });
  }

  // 3. Fallback/Merge path: remaining raw values & error keys
  const extraKeys = new Set([
    ...Object.keys(fallbackValues).filter((k) => !UNSAFE_KEYS.has(k)),
    ...Object.keys(fallbackErrors).filter((k) => !UNSAFE_KEYS.has(k))
  ]);

  for (const rawKey of extraKeys) {
    const name = sanitizeIdentifier(rawKey, "");
    if (!name) continue;

    const { filled, preview } = sanitizeFieldValue(name, fallbackValues[rawKey]);
    const error = extractErrorText(fallbackErrors[rawKey]);

    if (fieldMap.has(name)) {
      const existing = fieldMap.get(name);
      if (!existing.filled && filled) {
        existing.filled = filled;
        existing.preview = preview;
      }
      if (!existing.error && error) {
        existing.error = error;
      }
    } else {
      fieldMap.set(name, {
        name,
        label: sanitizeMarkdownText(name, 48) || name,
        type: "text",
        section: "general",
        filled,
        preview,
        error
      });
    }
  }

  // Ensure stuckField exists even if not yet filled
  if (stuckField && !fieldMap.has(stuckField)) {
    fieldMap.set(stuckField, {
      name: stuckField,
      label: sanitizeMarkdownText(input.domContext?.activeFieldLabel || stuckField, 48) || stuckField,
      type: "text",
      section: sanitizeIdentifier(input.domContext?.activeSectionId || "general", "general"),
      filled: false,
      preview: "",
      error: extractErrorText(fallbackErrors[stuckField])
    });
  }

  const fields = Array.from(fieldMap.values());
  const errorFields = fields.filter((f) => Boolean(f.error));
  const completedCount = fields.filter((f) => f.filled).length;

  return {
    formId,
    stuckField: stuckField || null,
    score: Number.isFinite(options.score) ? Math.round(options.score) : null,
    fields,
    errorFields,
    completedCount,
    totalCount: fields.length
  };
}

/**
 * Sanitizes and formats a JSON formState into a compressed, token-efficient Markdown
 * representation highlighting validation errors and where the user is stuck.
 *
 * @param {Object} rawFormState
 * @param {Object} [options={}]
 * @param {string} [options.activeField] - Fallback stuck/active field name
 * @param {number} [options.score] - Cognitive load score (0-100)
 * @param {Array} [options.formFields] - Optional schema array when formState lacks `fields`
 * @param {boolean} [options.includeValues=true] - Include sanitized non-PII short previews
 * @returns {{ markdown: string, summary: Object }}
 */
export function sanitizeAndFormatFormState(rawFormState = {}, options = {}) {
  const { includeValues = true } = options;
  const normalized = normalizeFormStateForLLM(rawFormState, options);
  const { formId, stuckField, score, fields, errorFields, completedCount, totalCount } = normalized;

  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const lines = [];

  // Compact single-line header
  const metaParts = [`Form:${formId}`, `Progress:${completedCount}/${totalCount}(${pct}%)`];
  if (stuckField) metaParts.push(`Stuck:${stuckField}`);
  if (score !== null) metaParts.push(`Load:${score}/100`);
  lines.push(`## ${metaParts.join(" | ")}`);

  // Stuck / Focused field callout
  if (stuckField) {
    const stuckObj = fields.find((f) => f.name === stuckField);
    if (stuckObj) {
      const stuckStatus = stuckObj.error ? `ERROR:${stuckObj.error}` : stuckObj.filled ? "filled" : "empty";
      lines.push(
        `- **Stuck**: \`${stuckObj.name}\` (${stuckObj.label} | ${stuckObj.type} | sec:${stuckObj.section} | ${stuckStatus})`
      );
    } else {
      lines.push(`- **Stuck**: \`${stuckField}\``);
    }
  }

  // Errors block (only included when errors exist to save tokens)
  if (errorFields.length > 0) {
    lines.push(`### Errors (${errorFields.length})`);
    for (const ef of errorFields) {
      lines.push(`- \`${ef.name}\` (${ef.section}): ${ef.error}`);
    }
  }

  // Group remaining field progress compactly by section
  const bySection = new Map();
  for (const field of fields) {
    if (!bySection.has(field.section)) bySection.set(field.section, []);
    bySection.get(field.section).push(field);
  }

  if (bySection.size > 0) {
    lines.push("### Sections");
    for (const [section, sectionFields] of bySection.entries()) {
      const doneInSec = sectionFields.filter((f) => f.filled).length;
      const tokens = sectionFields.map((f) => {
        const star = f.name === stuckField ? "*" : "";
        if (f.error) return `${f.name}${star}[!]`;
        if (f.filled) {
          if (includeValues && f.preview && f.preview !== "[REDACTED]") {
            return `${f.name}${star}=${f.preview}`;
          }
          return `${f.name}${star}[✓]`;
        }
        return `${f.name}${star}[]`;
      });
      lines.push(`- **${section}** (${doneInSec}/${sectionFields.length}): ${tokens.join(", ")}`);
    }
  }

  const markdown = lines.join("\n");

  let rawJsonChars = 0;
  try {
    rawJsonChars = JSON.stringify(rawFormState ?? {}).length;
  } catch {
    rawJsonChars = markdown.length;
  }
  const markdownChars = markdown.length;
  const savedChars = Math.max(0, rawJsonChars - markdownChars);
  const compressionRatio =
    rawJsonChars > 0 ? Number(((savedChars / rawJsonChars) * 100).toFixed(1)) : 0;

  return {
    markdown,
    summary: {
      formId,
      stuckField,
      errorCount: errorFields.length,
      errorFields: errorFields.map((f) => f.name),
      completedCount,
      totalCount,
      progressPercentage: pct,
      rawJsonChars,
      markdownChars,
      savedChars,
      compressionRatio,
      estimatedTokens: Math.ceil(markdownChars / 4)
    }
  };
}

export { sanitizeAndFormatFormState as formatFormStateToMarkdown };
