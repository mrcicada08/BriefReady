// Regression tests for the known bugs listed in the Round 2 build report.
import { describe, expect, it } from 'vitest';
import { buildDeterministicFallbackAnalysis, buildVerifiedAnalysis, type RawModelAnalysis } from '../server/verifier.ts';
import { maskPiiWithPlaceholders } from '../src/utils/pii.ts';

const raw = (partial: Partial<RawModelAnalysis>): RawModelAnalysis => ({
  projectTitle: 'Website',
  checklistMatches: [],
  extraItems: [],
  vagueTerms: [],
  contradictions: [],
  confirmedDeliverables: [],
  clientQuestions: [],
  ...partial,
});
const statusOf = (r: ReturnType<typeof buildVerifiedAnalysis>, key: string) => r.auditItems.find((a) => a.checklistKey === key)!.status;

describe('Round 2 known bugs', () => {
  it('grounding: a weekday from the same sentence no longer rejects a correct summary', () => {
    const text = 'We need a website. Launch is Friday, by 15 March.';
    const r = buildVerifiedAnalysis(text, 'website', raw({ checklistMatches: [{ checklistKey: 'deadline', proposedStatus: 'confirmed', summary: 'Friday 15 March', quote: 'by 15 March' }] }));
    expect(statusOf(r, 'deadline')).toBe('confirmed');
    expect(r.auditItems.find((a) => a.checklistKey === 'deadline')!.summary).toBe('Friday 15 March');
  });

  it('grounding: details from another sentence are still rejected', () => {
    const text = 'Launch by 15 March. We had 4 meetings last year.';
    const r = buildVerifiedAnalysis(text, 'website', raw({ checklistMatches: [{ checklistKey: 'deadline', proposedStatus: 'confirmed', summary: 'Launch by 15 March with 4 pages', quote: 'by 15 March' }] }));
    expect(statusOf(r, 'deadline')).toBe('unclear');
  });

  it('“quick fix” no longer makes the deadline Unclear', () => {
    const r = buildDeterministicFallbackAnalysis('Can you just make a quick fix on our WordPress site?', 'website', 'x');
    expect(statusOf(r, 'deadline')).toBe('missing');
  });

  it('“premium” and “world class” affect only the visual style', () => {
    const r = buildDeterministicFallbackAnalysis('Make a premium, world class pitch deck. Budget is $300.', 'other', 'x');
    expect(statusOf(r, 'budget')).toBe('confirmed');
    expect(statusOf(r, 'definition_of_done')).toBe('missing');
  });

  it('“the login screen” in a tweak request is not a confirmed feature', () => {
    const r = buildDeterministicFallbackAnalysis('Small tweak in our Flutter app: the login screen should look nicer.', 'app', 'x');
    expect(statusOf(r, 'key_features')).not.toBe('confirmed');
    const r2 = buildDeterministicFallbackAnalysis('Build an app with login and notifications.', 'app', 'x');
    expect(statusOf(r2, 'key_features')).toBe('confirmed');
  });

  it('short phone numbers are masked after a phone word, budgets are not', () => {
    expect(maskPiiWithPlaceholders('Call me on 2345 6789').maskedText).toBe('Call me on [PHONE_1]');
    expect(maskPiiWithPlaceholders('landline 0431 234567').maskedText).toBe('landline [PHONE_1]');
    expect(maskPiiWithPlaceholders('Budget 15000, room 123456').maskedText).toBe('Budget 15000, room 123456');
  });

  it('basic Hinglish vague words are flagged', () => {
    const r = buildDeterministicFallbackAnalysis('Bhai website jaldi chahiye, accha sa design, budget kam hai, gallery waghera.', 'website', 'x');
    const quotes = r.vagueTerms.map((v) => v.quote.toLowerCase());
    expect(quotes).toEqual(expect.arrayContaining(['jaldi', 'accha sa', 'budget kam', 'waghera']));
    expect(statusOf(r, 'deadline')).toBe('unclear');
    expect(statusOf(r, 'budget')).toBe('unclear');
  });
});
