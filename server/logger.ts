/**
 * @fileoverview Structured INFO logger for Guru backend functions and Gemini API calls.
 *
 * This module provides sanitized, consistent INFO-level logging across all backend
 * function invocations and `@google/genai` SDK interactions. To prevent log bloat
 * and avoid dumping large binary payloads, any inline base64 image or audio data is
 * automatically stripped and replaced with a compact byte-size summary before printing.
 *
 * Use cases:
 * - Auditing function calls and their sanitized arguments during debugging and demos.
 * - Recording Gemini model name, prompt, configuration, and structured output for every call.
 * - Ensuring API keys and raw media blobs never appear in server logs.
 */

/**
 * Recursively clones a value while replacing large inline base64 strings or media blobs
 * with compact metadata summaries so logs stay readable and safe.
 *
 * @param value - Any object, array, or primitive to sanitize for logging.
 * @returns A log-safe representation with inline base64 data stripped.
 */
export function stripInlineData(value: unknown): unknown {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (
      value.startsWith('data:image/') ||
      value.startsWith('data:audio/') ||
      value.startsWith('data:application/pdf')
    ) {
      return `[inline-data-url stripped, length=${value.length}]`;
    }
    if (value.length > 500 && /^[A-Za-z0-9+/=]+$/.test(value.slice(0, 120))) {
      return `[inline-base64 stripped, length=${value.length}]`;
    }
    return value.length > 1200 ? `${value.slice(0, 1200)}... [truncated]` : value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => stripInlineData(item));
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sanitized: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
      if (
        (key === 'data' || key === 'imageBase64' || key === 'inlineData') &&
        typeof val === 'string' &&
        val.length > 120
      ) {
        sanitized[key] = `[inline-data stripped, chars=${val.length}]`;
      } else if (key.toLowerCase().includes('apikey')) {
        sanitized[key] = '[redacted]';
      } else {
        sanitized[key] = stripInlineData(val);
      }
    }
    return sanitized;
  }

  return value;
}

/**
 * Logs a backend function invocation at INFO level with sanitized parameters.
 *
 * @param fnName - Name of the function being invoked.
 * @param params - Input parameters passed to the function.
 */
export function logFunctionCall(fnName: string, params: Record<string, unknown> = {}): void {
  console.log(
    JSON.stringify({
      level: 'INFO',
      event: 'function_call',
      function: fnName,
      params: stripInlineData(params),
      timestamp: new Date().toISOString(),
    })
  );
}

/**
 * Logs a `@google/genai` SDK call (REST interaction or Live API session event) at INFO level,
 * including model, prompt, configuration, and output while stripping inline media payloads.
 *
 * @param details - Metadata describing the Gemini API call and its output.
 */
export function logGenAiCall(details: {
  surface: 'interactions.create' | 'live.connect' | 'live.toolCall' | 'live.realtimeInput';
  model: string;
  prompt?: unknown;
  config?: unknown;
  output?: unknown;
  attempt?: number;
  error?: string;
}): void {
  const payload = {
    level: details.error ? 'ERROR' : 'INFO',
    event: 'genai_call',
    surface: details.surface,
    model: details.model,
    attempt: details.attempt,
    prompt: stripInlineData(details.prompt),
    config: stripInlineData(details.config),
    output: stripInlineData(details.output),
    error: details.error,
    timestamp: new Date().toISOString(),
  };

  if (details.error) {
    console.error(JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}
