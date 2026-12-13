export interface PiiDetectionResult {
  emails: string[];
  phones: string[];
  links: string[];
  totalCount: number;
}

export interface MaskResult {
  maskedText: string;
  tokenMap: Record<string, string>;
}

type PiiKind = 'EMAIL' | 'LINK' | 'PHONE';

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
// http(s):// or www. URLs; trailing sentence punctuation is trimmed afterwards.
const LINK_REGEX = /\b(?:https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/gi;
// Phone candidates in Indian and international formats:
//   +91 98765 43210 · 9876543210 · +91-9876543210 · 098765 43210 · 080 2345 6789 · (555) 123-4567 · 415-555-0194
// A candidate counts if it has 10–13 digits, or 7–9 digits right after a phone word such as
// "call" or "WhatsApp", so budgets (₹15,000), years and dates are left alone.
const PHONE_CANDIDATE_REGEX = /(?<![\w₹$€£@./])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?)?\d{2,5}(?:[\s.-]?\d{2,5}){0,4}(?![\w@])/g;

function trimTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,;:!?)]+$/, '');
}

function digitCount(s: string): number {
  return (s.match(/\d/g) ?? []).length;
}

interface PiiHit {
  kind: PiiKind;
  value: string;
  start: number;
  end: number;
}

/** Finds emails, links and phone numbers without overlaps (emails and links win over phones). */
function findPii(text: string): PiiHit[] {
  const hits: PiiHit[] = [];
  const taken = (s: number, e: number) => hits.some((h) => s < h.end && h.start < e);
  const scan = (kind: PiiKind, re: RegExp) => {
    const g = new RegExp(re.source, re.flags);
    let m: RegExpExecArray | null;
    while ((m = g.exec(text)) !== null) {
      const value = kind === 'PHONE' ? m[0].trim() : trimTrailingPunctuation(m[0]);
      const start = m.index;
      const end = start + value.length;
      if (kind === 'PHONE') {
        const d = digitCount(value);
        // 7–9 digit numbers (landlines, extensions) count only right after a phone word.
        const context = text.slice(Math.max(0, start - 24), start);
        const phoneWord = /\b(?:call|phone|ph|mob(?:ile)?|tel|telephone|whatsapp|landline|contact|reach me (?:at|on))\b[^\n\d]{0,10}$/i.test(context);
        if (d > 13 || d < 7 || (d < 10 && !phoneWord)) continue;
        if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(value)) continue;
      }
      if (taken(start, end)) continue;
      hits.push({ kind, value, start, end });
    }
  };
  scan('EMAIL', EMAIL_REGEX);
  scan('LINK', LINK_REGEX);
  scan('PHONE', PHONE_CANDIDATE_REGEX);
  return hits.sort((a, b) => a.start - b.start);
}

export function detectPii(text: string): PiiDetectionResult {
  const hits = findPii(text);
  const uniq = (kind: PiiKind) => Array.from(new Set(hits.filter((h) => h.kind === kind).map((h) => h.value)));
  const emails = uniq('EMAIL');
  const phones = uniq('PHONE');
  const links = uniq('LINK');
  return { emails, phones, links, totalCount: emails.length + phones.length + links.length };
}

/**
 * Replaces emails, phone numbers, and links with numbered placeholders
 * ([EMAIL_1], [PHONE_1], [LINK_1]) while leaving budget figures untouched.
 * Returns both the masked text and a reversible browser-only lookup map.
 */
export function maskPiiWithPlaceholders(text: string): MaskResult {
  const tokenMap: Record<string, string> = {};
  const reverseMap = new Map<string, string>();
  const counters: Record<PiiKind, number> = { EMAIL: 0, LINK: 0, PHONE: 0 };

  let out = '';
  let cursor = 0;
  for (const hit of findPii(text)) {
    let token = reverseMap.get(`${hit.kind}:${hit.value}`);
    if (!token) {
      counters[hit.kind] += 1;
      token = `[${hit.kind}_${counters[hit.kind]}]`;
      tokenMap[token] = hit.value;
      reverseMap.set(`${hit.kind}:${hit.value}`, token);
    }
    out += text.slice(cursor, hit.start) + token;
    cursor = hit.end;
  }
  out += text.slice(cursor);
  return { maskedText: out, tokenMap };
}

/**
 * Masks text while reusing and extending an existing token map, so the same email gets the
 * same placeholder everywhere and new values get the next free number. Used by follow-up mode
 * to mask the client's reply and the earlier quotes sent with it. The map is updated in place.
 */
export function maskWithMap(text: string, tokenMap: Record<string, string>): string {
  const reverse = new Map<string, string>();
  const counters: Record<PiiKind, number> = { EMAIL: 0, LINK: 0, PHONE: 0 };
  for (const [token, value] of Object.entries(tokenMap)) {
    const m = token.match(/^\[(EMAIL|LINK|PHONE)_(\d+)\]$/);
    if (!m) continue;
    const kind = m[1] as PiiKind;
    counters[kind] = Math.max(counters[kind], Number(m[2]));
    reverse.set(`${kind}:${value}`, token);
  }
  let out = '';
  let cursor = 0;
  for (const hit of findPii(text)) {
    let token = reverse.get(`${hit.kind}:${hit.value}`);
    if (!token) {
      counters[hit.kind] += 1;
      token = `[${hit.kind}_${counters[hit.kind]}]`;
      tokenMap[token] = hit.value;
      reverse.set(`${hit.kind}:${hit.value}`, token);
    }
    out += text.slice(cursor, hit.start) + token;
    cursor = hit.end;
  }
  return out + text.slice(cursor);
}

/**
 * Restores [EMAIL_1], [PHONE_1], [LINK_1] placeholders inside a string
 * using the browser-only token map.
 */
export function restorePlaceholdersInText(
  text: string,
  tokenMap: Record<string, string>,
): string {
  let restored = text;
  for (const [token, original] of Object.entries(tokenMap)) {
    if (restored.includes(token)) {
      restored = restored.split(token).join(original);
    }
  }
  return restored;
}
