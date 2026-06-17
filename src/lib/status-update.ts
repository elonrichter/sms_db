import { parseNumberLines, normalizePhoneList } from "@/lib/phone";

// Shared input handling for the status-update tool (SPEC 03 §7.1). Accepts a paste
// box (`numbers`) and/or file lines (`numbers_list`), normalizes to E.164, and
// de-duplicates — so preview and commit see exactly the same set.
export interface CollectedNumbers {
  totalSubmitted: number; // raw non-empty entries
  accepted: string[]; // unique, valid E.164
  invalid: string[]; // could not be parsed to E.164
}

export function collectNumbers(input: { numbers?: string | null; numbers_list?: string[] | null }): CollectedNumbers {
  const lines: string[] = [];
  if (input.numbers) lines.push(...parseNumberLines(input.numbers));
  if (input.numbers_list) {
    for (const item of input.numbers_list) lines.push(...parseNumberLines(String(item)));
  }

  const { accepted, rejected } = normalizePhoneList(lines, "1");
  const unique = Array.from(new Set(accepted));
  return { totalSubmitted: lines.length, accepted: unique, invalid: rejected };
}
