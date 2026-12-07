import { describe, expect, it } from 'vitest';
import { detectPii, maskPiiWithPlaceholders, restorePlaceholdersInText } from '../src/utils/pii.ts';

describe('masking', () => {
  it.each(['+91 98765 43210', '9876543210', '+91-9876543210', '098765 43210', '080 2345 6789', '415-555-0194', '(555) 123-4567'])(
    'masks the phone number %s',
    (phone) => {
      expect(maskPiiWithPlaceholders(`Call me on ${phone} today`).maskedText).toBe('Call me on [PHONE_1] today');
    },
  );

  it('leaves budgets, dates and years alone', () => {
    const t = 'Budget ₹15,000 or Rs 12000 (1,50,000 max), by 12/03/2027, plan for 2025-2026.';
    expect(detectPii(t).totalCount).toBe(0);
  });

  it('masks emails and links and restores them exactly', () => {
    const t = 'Mail maya@northstar.example or see https://youtube.com/@northstarvlogs, or call 415-555-0194.';
    const { maskedText, tokenMap } = maskPiiWithPlaceholders(t);
    expect(maskedText).toBe('Mail [EMAIL_1] or see [LINK_1], or call [PHONE_1].');
    expect(restorePlaceholdersInText(maskedText, tokenMap)).toBe(t);
  });
});
