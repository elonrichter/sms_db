// ============================================================================
// SPEC 03 §1 — E.164 is the canonical stored form (`+` + country code + local),
// matching the subscribers.phone_e164 CHECK `^\+[1-9]\d{6,14}$`. This is the ONE
// normalizer used by both ingest and the status-update tool so every format
// collapses to the same key.
// ============================================================================

export const E164_RE = /^\+[1-9]\d{6,14}$/;

export function isE164(value: string): boolean {
  return E164_RE.test(value);
}

/**
 * Normalize any input format to canonical E.164, or return null when it cannot be
 * a valid number. `defaultDialCode` is the assumed country calling code for bare
 * local numbers (default "1" = US/NANP, the 10DLC case).
 */
export function toE164(raw: unknown, defaultDialCode = "1"): string | null {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return null;

  const hasPlus = trimmed.startsWith("+");
  let digits = trimmed.replace(/[^\d]/g, "");
  if (!digits) return null;

  let candidate: string;
  if (hasPlus) {
    candidate = "+" + digits;
  } else if (digits.startsWith("00")) {
    // International "00" trunk prefix → "+".
    candidate = "+" + digits.slice(2);
  } else if (defaultDialCode === "1") {
    if (digits.length === 10) candidate = "+1" + digits; // bare US local
    else if (digits.length === 11 && digits.startsWith("1")) candidate = "+" + digits;
    else candidate = "+" + digits; // assume country code already present
  } else {
    candidate = "+" + digits;
  }

  return E164_RE.test(candidate) ? candidate : null;
}

/** Split free text (one number per line / comma / semicolon) into trimmed entries. */
export function parseNumberLines(text: string): string[] {
  return text
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Batch normalize for the status-update tool: canonical accepted vs raw rejected. */
export function normalizePhoneList(
  lines: string[],
  defaultDialCode = "1"
): { accepted: string[]; rejected: string[] } {
  const accepted: string[] = [];
  const rejected: string[] = [];
  for (const line of lines) {
    const e164 = toE164(line, defaultDialCode);
    if (e164) accepted.push(e164);
    else rejected.push(line.trim());
  }
  return { accepted, rejected };
}
