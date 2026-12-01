// UbatKu — ILMU output is not always clean JSON: the API docs warn replies can arrive
// wrapped in markdown fences or mixed with prose. This parser strips fences, takes the
// first balanced JSON object, and lets callers retry once before falling back.
// (design.md §7 "Known quirks")

/** Strip markdown code fences and return the first balanced {...} JSON object text. */
export function extractJsonText(raw: string): string {
  let text = (raw ?? "").trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const start = text.indexOf("{");
  if (start === -1) throw new Error("No JSON object found in model output");

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      if (inString) escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  throw new Error("Unbalanced JSON object in model output");
}

/** Parse an LLM reply into a typed value (throws on failure — caller retries). */
export function parseLlmJson<T>(raw: string): T {
  return JSON.parse(extractJsonText(raw)) as T;
}
