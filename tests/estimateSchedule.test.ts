import { describe, expect, it } from 'vitest';
import { buildDeterministicFallbackAnalysis } from '../server/verifier.ts';
import { compareBudget, createEstimate, estimateAsText, formatMoney, quotationHtml, suggestedBuffer, totals } from '../src/utils/estimate.ts';
import { addWorkingDays, buildIcs, createSchedule, googleCalendarLink, parseDeadline, planSchedule, workingDaysBetween } from '../src/utils/schedule.ts';

const REQ =
  'We need a website with 4 pages: Home, Menu, Gallery and Contact, plus a contact form and online ordering. Budget is ₹15,000 and it must be live by 15 January. Two rounds of revisions.';
const analysis = buildDeterministicFallbackAnalysis(REQ, 'website', 'test');

describe('estimator', () => {
  const est = { ...createEstimate(analysis), hourlyRate: 500 };

  it('suggests lines only from confirmed scope, with quantities from the client’s words', () => {
    const pages = est.lines.find((l) => l.id === 'est-pages')!;
    expect(pages.quantity).toBe(4);
    expect(pages.basis).toMatch(/client’s “4 pages”/);
    expect(est.lines.map((l) => l.id)).toEqual(expect.arrayContaining(['est-contact', 'est-ordering']));
    expect(est.lines.some((l) => l.id === 'est-menu')).toBe(false); // the Menu page is already a page
  });

  it('takes review rounds from the client when stated, and the currency from the budget', () => {
    expect(est.reviewRounds).toBe(2);
    expect(est.reviewRoundsSource).toBe('client');
    expect(est.currency).toBe('₹');
  });

  it('adds a buffer for open items, capped at 40%', () => {
    const b = suggestedBuffer(analysis);
    expect(b.percent).toBeGreaterThan(0);
    expect(b.percent).toBeLessThanOrEqual(40);
    expect(b.reasons.length).toBeGreaterThan(0);
  });

  it('computes hours, days and cost ranges', () => {
    const t = totals(est);
    expect(t.buildLow).toBe(4 * 3 + 2 + 10);
    expect(t.hoursHigh).toBeGreaterThan(t.hoursLow);
    expect(t.costLow).toBe(Math.round(t.hoursLow * 500));
    expect(t.daysLow).toBe(Math.ceil(t.hoursLow / 6));
  });

  it('compares the estimate with the client’s stated budget', () => {
    expect(compareBudget(analysis, est).tone).toBe('short');
    expect(compareBudget(analysis, est).message).toMatch(/covers about \d+% of your low estimate/);
    expect(compareBudget(analysis, { ...est, hourlyRate: 100 }).tone).toBe('ok');
  });

  it('says so when the client gave no budget', () => {
    const a = buildDeterministicFallbackAnalysis('Need a website with 3 pages.', 'website', 'x');
    expect(compareBudget(a, { ...createEstimate(a), hourlyRate: 500 }).tone).toBe('none');
  });

  it('labels the copied text as the freelancer’s estimate', () => {
    expect(estimateAsText(analysis, est)).toMatch(/^Estimate for .* \(my estimate/);
  });
});

describe('deadline planner', () => {
  it('reads common deadline formats and rejects vague ones', () => {
    expect(parseDeadline('by 15 January', '2026-12-10')).toBe('2027-01-15');
    expect(parseDeadline('Jan 15', '2026-12-10')).toBe('2027-01-15');
    expect(parseDeadline('15/01/2027', '2026-12-10')).toBe('2027-01-15');
    expect(parseDeadline('within 3 weeks', '2026-12-10')).toBe('2026-12-31');
    expect(parseDeadline('by 30 June 2027', '2026-12-10')).toBe('2027-06-30');
    expect(parseDeadline('ASAP', '2026-12-10')).toBeNull();
  });

  it('counts working days and skips weekends', () => {
    expect(addWorkingDays('2026-12-11', 1, false)).toBe('2026-12-14'); // Friday + 1 → Monday
    expect(workingDaysBetween('2026-12-11', '2026-12-18', false)).toBe(5);
    expect(addWorkingDays('2026-12-11', 1, true)).toBe('2026-12-12');
  });

  it('takes the deadline and review rounds from the client and checks the plan fits', () => {
    const s = createSchedule(analysis, new Date('2026-12-10T10:00:00'));
    expect(s).toMatchObject({ deadline: '2027-01-15', deadlineSource: 'client', reviewRounds: 2, reviewRoundsSource: 'client' });
    const plan = planSchedule(s, createEstimate(analysis));
    expect(plan.milestones.map((m) => m.kind)).toEqual(['start', 'draft', 'review', 'review', 'review', 'review', 'handover']);
    expect(plan.verdict).toBe('fits');
  });

  it('warns when the plan finishes after the deadline', () => {
    const s = { ...createSchedule(analysis, new Date('2026-12-10T10:00:00')), deadline: '2026-12-18', deadlineSource: 'user' as const };
    const plan = planSchedule(s, createEstimate(analysis));
    expect(plan.verdict).toBe('late');
    expect(plan.slackDays).toBeLessThan(0);
  });

  it('keeps milestones the user moved', () => {
    const s = createSchedule(analysis, new Date('2026-12-10T10:00:00'));
    const moved = { ...s, milestones: [{ id: 'ms-draft', label: 'First draft sent to client', date: '2027-01-04', kind: 'draft' as const, edited: true }] };
    expect(planSchedule(moved, createEstimate(analysis)).milestones.find((m) => m.id === 'ms-draft')!.date).toBe('2027-01-04');
  });

  it('exports a valid .ics calendar', () => {
    const s = createSchedule(analysis, new Date('2026-12-10T10:00:00'));
    const plan = planSchedule(s, createEstimate(analysis));
    const ics = buildIcs('Bakery website, phase 1', plan.milestones, s.deadline, new Date('2026-12-10T10:00:00Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(plan.milestones.length + 1); // + client deadline
    expect(ics).toContain('DTSTART;VALUE=DATE:20270115');
    expect(ics).toContain('SUMMARY:Bakery website\\, phase 1: Final handover');
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it('builds a Google Calendar link for a milestone', () => {
    const url = googleCalendarLink('Bakery', { id: 'x', label: 'Final handover', date: '2027-01-06', kind: 'handover', edited: false });
    expect(url).toContain('dates=20270106%2F20270107');
  });
});

describe('estimator: pricing options from the team’s cost-estimator plan', () => {
  const base = { ...createEstimate(analysis), hourlyRate: 500 };

  it('adds other costs (hosting, software) to both ends of the quote', () => {
    const t0 = totals(base);
    const t = totals({ ...base, extras: [{ id: 'h', label: 'Hosting, 1 year', amount: 3000 }, { id: 'd', label: 'Domain', amount: 800 }] });
    expect(t.extrasTotal).toBe(3800);
    expect(t.costLow).toBe(t0.costLow + 3800);
    expect(t.costHigh).toBe(t0.costHigh + 3800);
  });

  it('prices an item at its own rate when given, and the rest at your hourly rate', () => {
    const lines = base.lines.map((l) => (l.id === 'est-pages' ? { ...l, rate: 1000 } : l));
    const t = totals({ ...base, lines });
    const pages = lines.find((l) => l.id === 'est-pages')!;
    const others = lines.filter((l) => l.id !== 'est-pages').reduce((a, l) => a + l.quantity * l.lowHours, 0);
    expect(t.labourLow).toBe(Math.round(pages.quantity * pages.lowHours * 1000 + others * 500));
    expect(t.costLow).toBeGreaterThan(totals(base).costLow);
  });

  it('quotes one fixed price, shows what it works out to per hour, and compares it with the budget', () => {
    const est = { ...base, pricing: 'fixed' as const, fixedPrice: 30000, extras: [{ id: 'h', label: 'Hosting', amount: 2000 }] };
    const t = totals(est);
    expect(t.costLow).toBe(32000);
    expect(t.costHigh).toBe(32000);
    expect(t.effectiveRateLow).toBe(Math.round(30000 / t.hoursHigh));
    expect(compareBudget(analysis, est).message).toMatch(/covers about 47% of your fixed quote of ₹32,000/);
    expect(estimateAsText(analysis, est)).toContain('Fixed price: ₹30,000 + ₹2,000 other costs = ₹32,000');
  });

  it('needs a price before comparing with the budget', () => {
    expect(compareBudget(analysis, { ...base, hourlyRate: 0 }).message).toMatch(/Add your hourly rate or a fixed price/);
    expect(compareBudget(analysis, { ...base, hourlyRate: 0, lines: base.lines.map((l) => ({ ...l, rate: 400 })) }).tone).not.toBe('none');
  });

  it('builds a printable quotation: escaped text, the breakdown, and open points as assumptions', () => {
    const a = { ...analysis, projectTitle: 'Café <Ravi> & Sons' };
    const html = quotationHtml(a, { ...base, clientName: 'Ravi "R" Kumar', extras: [{ id: 'h', label: 'Hosting', amount: 3000 }] }, new Date('2026-12-13T10:00:00Z'));
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('Café &lt;Ravi&gt; &amp; Sons');
    expect(html).toContain('For: Ravi &quot;R&quot; Kumar');
    expect(html).not.toContain('<Ravi>');
    expect(html).toContain('Valid until 27 December 2026');
    expect(html).toContain('Hosting');
    expect(html).toMatch(/Estimated total<\/td><td class="n">[\d.]+–[\d.]+ h/);
    const t = totals({ ...base, extras: [{ id: 'h', label: 'Hosting', amount: 3000 }] });
    expect(html).toContain(formatMoney(t.costHigh, '₹'));
    expect(html).toMatch(/Still to be confirmed with you: .*Platform/);
  });

  it('keeps every row of the fixed-price quotation the same width', () => {
    const html = quotationHtml(analysis, { ...base, pricing: 'fixed', fixedPrice: 30000 });
    for (const row of html.match(/<tr[^>]*>.*?<\/tr>/g) ?? []) {
      const cells = (row.match(/<t[dh][ >]/g) ?? []).length + (row.includes('colspan="3"') ? 2 : 0);
      expect(cells).toBe(3);
    }
  });
});
