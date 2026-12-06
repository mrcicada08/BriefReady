export interface PiiDetectionResult {
  emails: string[];
  phones: string[];
  totalCount: number;
}

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
// Matches common international and North American phone formats without false-matching dates like 2026-06-15
const PHONE_REGEX =
  /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;

export function detectPii(text: string): PiiDetectionResult {
  const emailMatches = Array.from(new Set(text.match(EMAIL_REGEX) ?? []));
  const phoneMatches = Array.from(new Set(text.match(PHONE_REGEX) ?? []));

  return {
    emails: emailMatches,
    phones: phoneMatches,
    totalCount: emailMatches.length + phoneMatches.length,
  };
}

export function maskPii(text: string): string {
  return text
    .replace(EMAIL_REGEX, '[email redacted]')
    .replace(PHONE_REGEX, '[phone redacted]');
}
