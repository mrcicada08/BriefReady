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

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
// Matches common international and North American phone formats without false-matching dates or currency
const PHONE_REGEX =
  /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;
// Matches http(s):// or www. URLs cleanly without stripping trailing sentence punctuation
const LINK_REGEX = /\b(?:https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/gi;

function trimTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,;:!?)]+$/, '');
}

export function detectPii(text: string): PiiDetectionResult {
  const emailMatches = Array.from(new Set(text.match(EMAIL_REGEX) ?? []));
  const phoneMatches = Array.from(new Set(text.match(PHONE_REGEX) ?? []));
  const linkMatches = Array.from(
    new Set((text.match(LINK_REGEX) ?? []).map(trimTrailingPunctuation)),
  );

  return {
    emails: emailMatches,
    phones: phoneMatches,
    links: linkMatches,
    totalCount: emailMatches.length + phoneMatches.length + linkMatches.length,
  };
}

/**
 * Replaces emails, phone numbers, and links with numbered placeholders
 * ([EMAIL_1], [PHONE_1], [LINK_1]) while leaving budget figures untouched.
 * Returns both the masked text and a reversible browser-only lookup map.
 */
export function maskPiiWithPlaceholders(text: string): MaskResult {
  const tokenMap: Record<string, string> = {};
  const reverseMap = new Map<string, string>();

  let emailCounter = 0;
  let phoneCounter = 0;
  let linkCounter = 0;

  let result = text.replace(EMAIL_REGEX, (match) => {
    const existing = reverseMap.get(match);
    if (existing) return existing;
    emailCounter += 1;
    const token = `[EMAIL_${emailCounter}]`;
    tokenMap[token] = match;
    reverseMap.set(match, token);
    return token;
  });

  result = result.replace(PHONE_REGEX, (match) => {
    const existing = reverseMap.get(match);
    if (existing) return existing;
    phoneCounter += 1;
    const token = `[PHONE_${phoneCounter}]`;
    tokenMap[token] = match;
    reverseMap.set(match, token);
    return token;
  });

  result = result.replace(LINK_REGEX, (rawMatch) => {
    const clean = trimTrailingPunctuation(rawMatch);
    const trailing = rawMatch.slice(clean.length);
    const existing = reverseMap.get(clean);
    if (existing) return `${existing}${trailing}`;
    linkCounter += 1;
    const token = `[LINK_${linkCounter}]`;
    tokenMap[token] = clean;
    reverseMap.set(clean, token);
    return `${token}${trailing}`;
  });

  return { maskedText: result, tokenMap };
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
