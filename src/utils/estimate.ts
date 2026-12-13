// Budget and effort estimator (Round 3, improvement 1).
//
// Turns the confirmed scope into an hours and cost range. Every number here is the
// FREELANCER'S estimate: starting ranges are suggestions the user edits, and nothing from
// this file is ever shown as the client's words. Open (Unclear or Missing) items add a risk
// buffer, and the result is compared with the budget the client actually stated.

import { SCOPING_CHECKLISTS } from '../../server/checklists.ts';
import { moneyAmounts } from '../../server/rules.ts';
import type { AuditItem, BriefAnalysisResult, EstimateLine, EstimateState, ProjectType } from '../types/brief.ts';

const NUM_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  a: 1, an: 1, single: 1, couple: 2,
};
const NUM = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)';
const toNum = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM_WORDS[s.toLowerCase()] ?? 1);

interface Rule {
  id: string;
  label: string;
  low: number;
  high: number;
  /** Matches the scope text. Group 1, if present, is a quantity. */
  re: RegExp;
  unit?: string;
  /** Skip this rule when another rule id already produced a line. */
  unless?: string[];
}

const RULES: Record<ProjectType, Rule[]> = {
  website: [
    { id: 'pages', label: 'Page design and build', low: 3, high: 6, unit: 'page', re: new RegExp(`\\b${NUM}[- ]?(?:page|pager)s?\\b`, 'i') },
    { id: 'store', label: 'Online store setup', low: 30, high: 60, re: /\b(?:online store|e-?commerce)\b/i },
    { id: 'ordering', label: 'Online ordering / cart / checkout', low: 10, high: 20, re: /\b(?:online ordering|order online|cart|checkout)\b/i },
    { id: 'payments', label: 'Payment gateway', low: 6, high: 12, re: /\b(?:payments?|payment gateway|razorpay|stripe|upi)\b/i },
    { id: 'booking', label: 'Booking / appointments', low: 6, high: 12, re: /\b(?:booking|appointments?|reservations?|book (?:a|an) \w+)\b/i },
    { id: 'contact', label: 'Contact form', low: 2, high: 4, re: /\bcontact form\b/i },
    { id: 'login', label: 'User accounts / login', low: 6, high: 10, re: /\b(?:login|log in|sign[- ]?up|user accounts?)\b/i },
    { id: 'blog', label: 'Blog / content management', low: 4, high: 8, re: /\b(?:blog|cms)\b/i },
    { id: 'gallery', label: 'Gallery / portfolio section', low: 2, high: 4, re: /\b(?:gallery|portfolio)\b/i, unless: ['pages'] },
    { id: 'menu', label: 'Menu section', low: 2, high: 3, re: /\bmenu\b/i, unless: ['pages'] },
    { id: 'newsletter', label: 'Newsletter signup', low: 1, high: 2, re: /\bnewsletter\b/i },
    { id: 'search', label: 'Search', low: 4, high: 8, re: /\bsearch\b/i },
    { id: 'seo', label: 'Basic SEO setup', low: 3, high: 6, re: /\bseo\b/i },
    { id: 'landing', label: 'Landing page build', low: 8, high: 14, re: /\blanding page\b/i, unless: ['pages'] },
    { id: 'site', label: 'Website build (size not stated yet)', low: 20, high: 40, re: /\b(?:website|web ?site|site)\b/i, unless: ['pages', 'landing', 'store'] },
  ],
  app: [
    { id: 'core', label: 'App setup, navigation and data model', low: 16, high: 30, re: /\b(?:app|application)\b/i },
    { id: 'screens', label: 'Screen design and build', low: 6, high: 10, unit: 'screen', re: new RegExp(`\\b${NUM}\\s+screens?\\b`, 'i') },
    { id: 'login', label: 'Accounts / login', low: 8, high: 14, re: /\b(?:login|log in|sign[- ]?up|accounts?|login with google)\b/i },
    { id: 'notifications', label: 'Notifications', low: 6, high: 12, re: /\bnotifications?\b/i },
    { id: 'payments', label: 'Payments', low: 12, high: 20, re: /\b(?:payments?|pay maintenance|pay online)\b/i },
    { id: 'chat', label: 'Chat', low: 16, high: 30, re: /\bchat\b/i },
    { id: 'events', label: 'Events and registration', low: 8, high: 14, re: /\b(?:events?|register|registration)\b/i },
    { id: 'attendance', label: 'Attendance tracking', low: 8, high: 14, re: /\battendance\b/i },
    { id: 'complaints', label: 'Complaints / notices', low: 6, high: 10, re: /\b(?:complaints?|notices?)\b/i },
    { id: 'admin', label: 'Admin tools and reports', low: 10, high: 20, re: /\b(?:admins?|reports?|dashboard)\b/i },
    { id: 'upload', label: 'File / photo upload', low: 4, high: 8, re: /\bupload\b/i },
    { id: 'hours', label: 'Hours logging', low: 6, high: 10, re: /\blog (?:their )?hours\b/i },
    { id: 'cross', label: 'Second platform testing (Android + iOS)', low: 8, high: 16, re: /\b(?:ios and android|android and ios|both platforms|cross[- ]platform)\b/i },
    { id: 'store', label: 'Store publishing', low: 4, high: 8, re: /\b(?:play store|app store|publish)\b/i },
  ],
  video: [
    { id: 'minutes', label: 'Editing per finished minute', low: 1.5, high: 3, unit: 'minute', re: /\b(?:\d+\s*(?:-|to)\s*)?(\d+)\s*(?:min(?:ute)?s?)\b/i },
    { id: 'reels', label: 'Short-form edit (reel / short)', low: 2, high: 4, unit: 'video', re: new RegExp(`\\b${NUM}\\s+(?:instagram\\s+)?(?:reels?|shorts?|clips?)\\b`, 'i') },
    { id: 'episodes', label: 'Episode edit', low: 3, high: 6, unit: 'episode', re: new RegExp(`\\b${NUM}\\s+(?:podcast\\s+)?episodes?\\b`, 'i') },
    { id: 'subtitles', label: 'Subtitles / captions', low: 1, high: 2, re: /\b(?:subtitles?|captions?)\b/i },
    { id: 'music', label: 'Music selection and mix', low: 1, high: 2, re: /\bmusic\b/i },
    { id: 'thumbnail', label: 'Thumbnail', low: 1, high: 2, re: /\bthumbnails?\b/i },
    { id: 'graphics', label: 'Motion graphics / memes / B-roll', low: 3, high: 6, re: /\b(?:motion graphics|memes?|b-?roll|transitions)\b/i },
    { id: 'grading', label: 'Colour grading', low: 2, high: 4, re: /\bcolou?r grading\b/i },
    { id: 'footage', label: 'Footage review', low: 0.5, high: 1, unit: 'hour of footage', re: /\b(\d+)\s*(?:hours?|hrs?) of (?:raw )?footage\b/i },
    { id: 'edit', label: 'Video edit (length not stated yet)', low: 6, high: 12, re: /\b(?:video|vlog|edit|promo|highlights)\b/i, unless: ['minutes', 'reels', 'episodes'] },
  ],
  other: [
    { id: 'logo', label: 'Logo design (concepts + final)', low: 6, high: 12, re: /\blogo\b/i },
    { id: 'blogposts', label: 'Blog post / article', low: 2, high: 4, unit: 'post', re: new RegExp(`\\b${NUM}\\s+(?:blog\\s+)?(?:posts?|articles?)\\b`, 'i') },
    { id: 'slides', label: 'Slide design', low: 0.5, high: 1, unit: 'slide', re: new RegExp(`\\b(?:about\\s+)?${NUM}\\s+slides?\\b`, 'i') },
    { id: 'deck', label: 'Pitch deck design', low: 8, high: 16, re: /\b(?:pitch deck|presentation)\b/i, unless: ['slides'] },
    { id: 'social', label: 'Social media post design', low: 1, high: 2, unit: 'post', re: /\bsocial media posts?\b/i, unless: ['blogposts'] },
    { id: 'brochure', label: 'Brochure / flyer', low: 6, high: 10, re: /\b(?:brochure|flyer|poster)\b/i },
    { id: 'design', label: 'Design work (scope not stated yet)', low: 4, high: 8, re: /\b(?:design|deliverable|work)\b/i, unless: ['logo', 'deck', 'slides', 'social', 'brochure', 'blogposts'] },
  ],
};

/** Confirmed (or user-resolved) scope items the estimate can be built from. */
function scopeSources(analysis: BriefAnalysisResult): { text: string; quote: string | null; origin: 'client' | 'user' }[] {
  const keys = new Set(['deliverable', 'pages_scope', 'key_features']);
  const out: { text: string; quote: string | null; origin: 'client' | 'user' }[] = [];
  for (const i of analysis.auditItems) {
    if (!i.checklistKey || !keys.has(i.checklistKey)) continue;
    if (i.status === 'confirmed') out.push({ text: `${i.summary} ${i.quote ?? ''}`, quote: i.quote, origin: 'client' });
    else if (i.status === 'resolved' && i.resolutionText) out.push({ text: i.resolutionText, quote: null, origin: 'user' });
  }
  for (const d of analysis.deliverablesChecklist) out.push({ text: d.text, quote: d.sourceQuote, origin: d.origin === 'user' ? 'user' : 'client' });
  return out;
}

/** Suggested starting lines. Each is labelled with how its range was chosen. */
export function suggestLines(analysis: BriefAnalysisResult): EstimateLine[] {
  const sources = scopeSources(analysis);
  const lines: EstimateLine[] = [];
  const used = new Set<string>();
  for (const rule of RULES[analysis.projectType]) {
    if (rule.unless?.some((u) => used.has(u))) continue;
    for (const src of sources) {
      const m = src.text.match(rule.re);
      if (!m) continue;
      const quantity = rule.unit && m[1] ? toNum(m[1]) : 1;
      used.add(rule.id);
      const words = m[0].trim();
      const fromWords = src.origin === 'client' ? `from the client’s “${words}”` : `from your answer “${words}”`;
      lines.push({
        id: `est-${rule.id}`,
        label: rule.label,
        origin: src.origin,
        sourceQuote: src.quote,
        quantity,
        lowHours: rule.low,
        highHours: rule.high,
        basis: `Suggested ${rule.low}–${rule.high} h${rule.unit ? ` per ${rule.unit}` : ''}, ${fromWords}`,
      });
      break;
    }
  }
  return lines;
}

/** Risk buffer: open items make the job less predictable. Weighted by checklist priority, capped at 40%. */
export function suggestedBuffer(analysis: BriefAnalysisResult): { percent: number; reasons: string[] } {
  const weights = new Map(SCOPING_CHECKLISTS[analysis.projectType].map((s) => [s.key, s.priorityWeight]));
  let pct = 0;
  const reasons: string[] = [];
  for (const i of analysis.auditItems) {
    if (!i.checklistKey || (i.status !== 'unclear' && i.status !== 'missing')) continue;
    const w = weights.get(i.checklistKey) ?? 5;
    const add = i.status === 'missing' ? (w >= 9 ? 8 : w >= 7 ? 5 : 2) : w >= 9 ? 5 : w >= 7 ? 3 : 1;
    pct += add;
    reasons.push(`${i.label} is ${i.status} (+${add}%)`);
  }
  return { percent: Math.min(40, pct), reasons };
}

const CURRENCY_SYMBOLS: [RegExp, string][] = [
  [/₹|\brs\.?|\binr\b|\brupees?\b|\blakhs?\b/i, '₹'],
  [/\$|\busd\b|\bdollars?\b/i, '$'],
  [/€|\beuros?\b/i, '€'],
  [/£|\bpounds?\b/i, '£'],
];

export function currencyOf(text: string | null | undefined): string | null {
  if (!text) return null;
  for (const [re, sym] of CURRENCY_SYMBOLS) if (re.test(text)) return sym;
  return null;
}

/** The budget the client stated, if it is Confirmed: one amount or a low–high range. */
export function clientBudget(analysis: BriefAnalysisResult): { low: number; high: number; quote: string; currency: string | null } | null {
  const item: AuditItem | undefined = analysis.auditItems.find((i) => i.checklistKey === 'budget');
  if (!item || item.status !== 'confirmed' || !item.quote) return null;
  const amounts = moneyAmounts(item.quote).length ? moneyAmounts(item.quote) : moneyAmounts(item.summary);
  if (!amounts.length) {
    const bare = (item.quote.match(/\d[\d,]*(?:\.\d+)?\s*k?\b/gi) ?? []).map((x) => {
      const n = parseFloat(x.replace(/[^\d.]/g, ''));
      return /k$/i.test(x.trim()) ? n * 1000 : n;
    });
    if (!bare.length) return null;
    amounts.push(...bare.filter((n) => n >= 100));
    if (!amounts.length) return null;
  }
  return { low: Math.min(...amounts), high: Math.max(...amounts), quote: item.quote, currency: currencyOf(item.quote) };
}

export function reviewRoundsFromBrief(analysis: BriefAnalysisResult): number | null {
  const item = analysis.auditItems.find((i) => i.checklistKey === 'review_rounds');
  const text = item?.status === 'confirmed' ? `${item.quote ?? ''} ${item.summary}` : item?.status === 'resolved' ? item.resolutionText ?? '' : '';
  const m = text.match(new RegExp(`\\b${NUM}\\s+(?:rounds?|revisions?|changes|iterations|review)`, 'i'));
  return m ? toNum(m[1]) : null;
}

export function createEstimate(analysis: BriefAnalysisResult): EstimateState {
  const rounds = reviewRoundsFromBrief(analysis);
  return {
    currency: clientBudget(analysis)?.currency ?? '₹',
    hourlyRate: 0,
    hoursPerDay: 6,
    bufferPercent: suggestedBuffer(analysis).percent,
    bufferEdited: false,
    reviewRounds: rounds ?? 2,
    reviewRoundsSource: rounds === null ? 'assumed' : 'client',
    reviewPercent: 10,
    overheadPercent: 10,
    lines: suggestLines(analysis),
  };
}

/** Adds lines for scope confirmed since the estimate was made (e.g. by a client reply). Keeps edits. */
export function refreshEstimate(analysis: BriefAnalysisResult, est: EstimateState): EstimateState {
  const existing = new Set(est.lines.map((l) => l.id));
  const added = suggestLines(analysis).filter((l) => !existing.has(l.id));
  const rounds = reviewRoundsFromBrief(analysis);
  return {
    ...est,
    lines: [...est.lines, ...added],
    bufferPercent: est.bufferEdited ? est.bufferPercent : suggestedBuffer(analysis).percent,
    ...(rounds !== null && est.reviewRoundsSource === 'assumed' ? { reviewRounds: rounds, reviewRoundsSource: 'client' as const } : {}),
  };
}

export interface EstimateTotals {
  /** Cost of the work items at their rates (your hourly rate unless a line has its own). */
  labourLow: number;
  labourHigh: number;
  /** Reviews, communication and the buffer, priced at the average rate of the work items. */
  reviewCostLow: number;
  reviewCostHigh: number;
  overheadCostLow: number;
  overheadCostHigh: number;
  contingencyCost: number;
  extrasTotal: number;
  /** Fixed-price mode: what your price works out to per hour of your estimate. */
  effectiveRateLow: number | null;
  effectiveRateHigh: number | null;
  buildLow: number;
  buildHigh: number;
  reviewLow: number;
  reviewHigh: number;
  overheadLow: number;
  overheadHigh: number;
  bufferLow: number;
  bufferHigh: number;
  hoursLow: number;
  hoursHigh: number;
  costLow: number;
  costHigh: number;
  daysLow: number;
  daysHigh: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function totals(est: EstimateState): EstimateTotals {
  const buildLow = est.lines.reduce((a, l) => a + Math.max(0, l.quantity) * Math.max(0, l.lowHours), 0);
  const buildHigh = est.lines.reduce((a, l) => a + Math.max(0, l.quantity) * Math.max(l.lowHours, l.highHours, 0), 0);
  const reviewLow = (buildLow * est.reviewPercent * est.reviewRounds) / 100;
  const reviewHigh = (buildHigh * est.reviewPercent * est.reviewRounds) / 100;
  const overheadLow = (buildLow * est.overheadPercent) / 100;
  const overheadHigh = (buildHigh * est.overheadPercent) / 100;
  const subLow = buildLow + reviewLow + overheadLow;
  const subHigh = buildHigh + reviewHigh + overheadHigh;
  // The buffer covers open items, so it widens the top of the range only.
  const bufferLow = 0;
  const bufferHigh = (subHigh * est.bufferPercent) / 100;
  const hoursLow = round1(subLow + bufferLow);
  const hoursHigh = round1(subHigh + bufferHigh);
  const perDay = Math.max(1, est.hoursPerDay);
  const money = priceOf(est, { buildLow, buildHigh, reviewLow, reviewHigh, overheadLow, overheadHigh, bufferHigh, hoursLow, hoursHigh });
  return {
    buildLow: round1(buildLow),
    buildHigh: round1(buildHigh),
    reviewLow: round1(reviewLow),
    reviewHigh: round1(reviewHigh),
    overheadLow: round1(overheadLow),
    overheadHigh: round1(overheadHigh),
    bufferLow,
    bufferHigh: round1(bufferHigh),
    hoursLow,
    hoursHigh,
    ...money,
    daysLow: Math.ceil(hoursLow / perDay),
    daysHigh: Math.ceil(hoursHigh / perDay),
  };
}

/** The money side of `totals`. costLow / costHigh are the full quote, extras included. */
function priceOf(est: EstimateState, h: { buildLow: number; buildHigh: number; reviewLow: number; reviewHigh: number; overheadLow: number; overheadHigh: number; bufferHigh: number; hoursLow: number; hoursHigh: number }) {
  const rateOf = (l: EstimateLine) => (l.rate && l.rate > 0 ? l.rate : est.hourlyRate);
  const labourLow = est.lines.reduce((a, l) => a + Math.max(0, l.quantity) * Math.max(0, l.lowHours) * rateOf(l), 0);
  const labourHigh = est.lines.reduce((a, l) => a + Math.max(0, l.quantity) * Math.max(l.lowHours, l.highHours, 0) * rateOf(l), 0);
  // Reviews, overhead and buffer are proportional to the build, so they use its average rate.
  const avgLow = h.buildLow > 0 ? labourLow / h.buildLow : est.hourlyRate;
  const avgHigh = h.buildHigh > 0 ? labourHigh / h.buildHigh : est.hourlyRate;
  const extrasTotal = (est.extras ?? []).reduce((a, x) => a + Math.max(0, Number(x.amount) || 0), 0);
  const reviewCostLow = h.reviewLow * avgLow;
  const reviewCostHigh = h.reviewHigh * avgHigh;
  const overheadCostLow = h.overheadLow * avgLow;
  const overheadCostHigh = h.overheadHigh * avgHigh;
  const contingencyCost = h.bufferHigh * avgHigh;
  const fixed = est.pricing === 'fixed' && (est.fixedPrice ?? 0) > 0 ? est.fixedPrice! : null;
  const workLow = labourLow + reviewCostLow + overheadCostLow;
  const workHigh = labourHigh + reviewCostHigh + overheadCostHigh + contingencyCost;
  return {
    labourLow: Math.round(labourLow),
    labourHigh: Math.round(labourHigh),
    reviewCostLow: Math.round(reviewCostLow),
    reviewCostHigh: Math.round(reviewCostHigh),
    overheadCostLow: Math.round(overheadCostLow),
    overheadCostHigh: Math.round(overheadCostHigh),
    contingencyCost: Math.round(contingencyCost),
    extrasTotal: Math.round(extrasTotal),
    costLow: Math.round((fixed ?? workLow) + extrasTotal),
    costHigh: Math.round((fixed ?? workHigh) + extrasTotal),
    effectiveRateLow: fixed && h.hoursHigh > 0 ? Math.round(fixed / h.hoursHigh) : null,
    effectiveRateHigh: fixed && h.hoursLow > 0 ? Math.round(fixed / h.hoursLow) : null,
  };
}

/** True when the estimate has a price: an hourly rate (on the items or overall) or a fixed price. */
export function hasPrice(est: EstimateState): boolean {
  if (est.pricing === 'fixed') return (est.fixedPrice ?? 0) > 0;
  return est.hourlyRate > 0 || est.lines.some((l) => (l.rate ?? 0) > 0);
}

export function formatMoney(n: number, currency: string): string {
  const locale = currency === '₹' ? 'en-IN' : 'en-US';
  return `${currency}${Math.round(n).toLocaleString(locale)}`;
}

export interface BudgetComparison {
  tone: 'ok' | 'tight' | 'short' | 'none';
  message: string;
}

/** Compares the client's stated budget with the freelancer's estimate. */
export function compareBudget(analysis: BriefAnalysisResult, est: EstimateState, t: EstimateTotals = totals(est)): BudgetComparison {
  const budget = clientBudget(analysis);
  const conflict = (analysis.contradictions ?? []).find((c) => c.checklistKey === 'budget');
  if (!budget && conflict) {
    return {
      tone: 'none',
      message: `The client has given two different budgets (“${conflict.quoteA}” and “${conflict.quoteB}”). Confirm which one applies; your estimate gives you a range to anchor that conversation.`,
    };
  }
  if (!budget) {
    const item = analysis.auditItems.find((i) => i.checklistKey === 'budget');
    return {
      tone: 'none',
      message:
        item?.status === 'unclear'
          ? `The client mentioned a budget only vaguely (“${item.quote ?? ''}”). Your estimate gives you a concrete range to propose.`
          : 'The client has not stated a budget. Your estimate gives you a concrete range to propose.',
    };
  }
  if (!hasPrice(est) || t.costLow === 0) {
    return { tone: 'none', message: `The client stated “${budget.quote}”. Add your hourly rate or a fixed price to compare it with your estimate.` };
  }
  if (est.pricing === 'fixed') {
    const cur0 = est.currency;
    const bt = budget.low === budget.high ? formatMoney(budget.high, cur0) : `${formatMoney(budget.low, cur0)}–${formatMoney(budget.high, cur0)}`;
    const quote = formatMoney(t.costHigh, cur0);
    if (budget.high >= t.costHigh) return { tone: 'ok', message: `The client’s ${bt} covers your fixed quote of ${quote}.` };
    return {
      tone: 'short',
      message: `The client’s ${bt} covers about ${Math.round((budget.high / t.costHigh) * 100)}% of your fixed quote of ${quote}. Suggest a smaller first phase, or explain what the price includes.`,
    };
  }
  const cur = est.currency;
  const budgetText = budget.low === budget.high ? formatMoney(budget.high, cur) : `${formatMoney(budget.low, cur)}–${formatMoney(budget.high, cur)}`;
  const mismatch = budget.currency && budget.currency !== cur ? ` (note: the client wrote ${budget.currency}, your estimate is in ${cur})` : '';
  if (budget.high >= t.costHigh) {
    return { tone: 'ok', message: `The client’s ${budgetText} covers your full estimate (${formatMoney(t.costLow, cur)}–${formatMoney(t.costHigh, cur)})${mismatch}.` };
  }
  if (budget.high >= t.costLow) {
    const pct = Math.round((budget.high / t.costHigh) * 100);
    return {
      tone: 'tight',
      message: `The client’s ${budgetText} is inside your range but covers only about ${pct}% of your high estimate. Agree what happens if the open items grow the scope${mismatch}.`,
    };
  }
  const pct = Math.round((budget.high / t.costLow) * 100);
  const avgRate = t.hoursLow > 0 ? (t.costLow - t.extrasTotal) / t.hoursLow : est.hourlyRate;
  const hoursAffordable = Math.max(0, Math.floor((budget.high - t.extrasTotal) / Math.max(1, avgRate)));
  return {
    tone: 'short',
    message: `The client’s ${budgetText} covers about ${pct}% of your low estimate (${formatMoney(t.costLow, cur)}). At your rate it pays for about ${hoursAffordable} hours: suggest a smaller first phase or a budget of at least ${formatMoney(t.costLow, cur)}${mismatch}.`,
  };
}

/** Plain text for pasting into a quote or proposal. Clearly marked as the freelancer's estimate. */
export function estimateAsText(analysis: BriefAnalysisResult, est: EstimateState): string {
  const t = totals(est);
  const cur = est.currency;
  const out: string[] = [
    `Estimate for ${analysis.projectTitle} (my estimate, based on the scope confirmed so far)`,
    '',
    ...est.lines.map(
      (l) =>
        `- ${l.label}${l.quantity !== 1 ? ` × ${l.quantity}` : ''}: ${round1(l.quantity * l.lowHours)}–${round1(l.quantity * l.highHours)} h${l.rate && l.rate > 0 ? ` at ${formatMoney(l.rate, est.currency)}/hour` : ''}`,
    ),
    `- Review rounds (${est.reviewRounds}${est.reviewRoundsSource === 'assumed' ? ', assumed' : ''}): ${t.reviewLow}–${t.reviewHigh} h`,
    `- Communication, setup and handover: ${t.overheadLow}–${t.overheadHigh} h`,
    ...(est.bufferPercent ? [`- Buffer for points not yet confirmed (${est.bufferPercent}%): up to ${t.bufferHigh} h`] : []),
    '',
    `Total: ${t.hoursLow}–${t.hoursHigh} hours (about ${t.daysLow}–${t.daysHigh} working days at ${est.hoursPerDay} h/day)`,
  ];
  const extras = (est.extras ?? []).filter((x) => x.amount > 0);
  if (extras.length) out.push('', 'Other costs (passed on at cost):', ...extras.map((x) => `- ${x.label || 'Other cost'}: ${formatMoney(x.amount, cur)}`));
  if (est.pricing === 'fixed' && hasPrice(est)) {
    out.push('', `Fixed price: ${formatMoney(est.fixedPrice!, cur)}${extras.length ? ` + ${formatMoney(t.extrasTotal, cur)} other costs = ${formatMoney(t.costHigh, cur)}` : ''}`);
  } else if (hasPrice(est)) {
    out.push(
      '',
      `Work: ${formatMoney(t.costLow - t.extrasTotal, cur)}–${formatMoney(t.costHigh - t.extrasTotal - t.contingencyCost, cur)}${est.hourlyRate ? ` at ${formatMoney(est.hourlyRate, cur)}/hour` : ''}`,
      ...(t.contingencyCost ? [`Contingency for points not yet confirmed: up to ${formatMoney(t.contingencyCost, cur)}`] : []),
      ...(extras.length ? [`Other costs: ${formatMoney(t.extrasTotal, cur)}`] : []),
      `Estimated total: ${formatMoney(t.costLow, cur)}–${formatMoney(t.costHigh, cur)}`,
    );
  }
  const open = analysis.auditItems.filter((i) => i.checklistKey && (i.status === 'unclear' || i.status === 'missing')).map((i) => i.label);
  if (open.length) out.push('', `This range assumes the points still to be confirmed (${open.join(', ')}) stay small; it will be firmed up once they are agreed.`);
  return out.join('\n');
}

// ---- printable quotation ----

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * A one-page quotation as a self-contained HTML document, printed (or saved as PDF) by the
 * browser. Built from the estimate only: every figure is the freelancer's, and the client's
 * open points are listed as assumptions, never as things the client agreed.
 */
export function quotationHtml(analysis: BriefAnalysisResult, est: EstimateState, now: Date = new Date()): string {
  const t = totals(est);
  const cur = est.currency;
  const m = (n: number) => esc(formatMoney(n, cur));
  const fixed = est.pricing === 'fixed' && hasPrice(est);
  const date = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const valid = new Date(now.getTime() + 14 * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const rateOf = (l: EstimateLine) => (l.rate && l.rate > 0 ? l.rate : est.hourlyRate);
  const rows = est.lines
    .map((l) => {
      const lo = round1(l.quantity * l.lowHours);
      const hi = round1(l.quantity * Math.max(l.lowHours, l.highHours));
      const cost = fixed ? '' : `<td class="n">${m(lo * rateOf(l))}–${m(hi * rateOf(l))}</td>`;
      return `<tr><td>${esc(l.label)}${l.quantity !== 1 ? ` × ${l.quantity}` : ''}</td><td class="n">${lo}–${hi} h</td>${fixed ? '<td></td>' : `<td class="n">${m(rateOf(l))}/h</td>`}${cost}</tr>`;
    })
    .join('');
  const cols = fixed ? 3 : 4;
  const sub = (label: string, hours: string, cost: string) =>
    `<tr class="sub"><td>${esc(label)}</td><td class="n">${hours}</td>${fixed ? '<td></td>' : `<td></td><td class="n">${cost}</td>`}</tr>`;
  const extras = (est.extras ?? []).filter((x) => x.amount > 0);
  const open = analysis.auditItems.filter((i) => i.checklistKey && (i.status === 'unclear' || i.status === 'missing')).map((i) => esc(i.label));
  const confirmed = analysis.deliverablesChecklist.map((d) => `<li>${esc(d.text)}</li>`).join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Quotation: ${esc(analysis.projectTitle)}</title>
<style>
@page{size:A4;margin:18mm}body{font:11pt/1.5 Georgia,'Times New Roman',serif;color:#1C1917;margin:0}
h1{font-size:20pt;margin:0 0 2pt}h2{font-size:11pt;margin:18pt 0 6pt;font-family:Arial,sans-serif}
.meta{font:9.5pt/1.5 Arial,sans-serif;color:#57534E}table{width:100%;border-collapse:collapse;font:10pt/1.4 Arial,sans-serif}
td,th{padding:5pt 4pt;border-bottom:1px solid #E5DFD3;text-align:left;vertical-align:top}th{font-weight:600;color:#57534E}
.n{text-align:right;white-space:nowrap}.sub td{color:#57534E}.total td{font-weight:700;border-top:2px solid #1C1917;border-bottom:0;font-size:11pt}
ul{margin:4pt 0 0 16pt;padding:0}.note{font:9pt/1.5 Arial,sans-serif;color:#57534E;margin-top:14pt}
</style></head><body>
<h1>Quotation</h1>
<p class="meta">${esc(analysis.projectTitle)}${est.clientName ? `<br>For: ${esc(est.clientName)}` : ''}${est.yourName ? `<br>From: ${esc(est.yourName)}` : ''}<br>Date: ${esc(date)} · Valid until ${esc(valid)}</p>
${confirmed ? `<h2>Scope confirmed so far</h2><ul>${confirmed}</ul>` : ''}
<h2>Breakdown</h2>
<table><thead><tr><th>Item</th><th class="n">Estimated time</th>${fixed ? '<th class="n">Price</th>' : '<th class="n">Rate</th><th class="n">Cost</th>'}</tr></thead><tbody>
${rows || `<tr><td colspan="${cols}">No work items yet.</td></tr>`}
${sub(`Review rounds (${est.reviewRounds})`, `${t.reviewLow}–${t.reviewHigh} h`, `${m(t.reviewCostLow)}–${m(t.reviewCostHigh)}`)}
${sub('Communication, setup and handover', `${t.overheadLow}–${t.overheadHigh} h`, `${m(t.overheadCostLow)}–${m(t.overheadCostHigh)}`)}
${est.bufferPercent ? sub(`Contingency for points not yet confirmed (${est.bufferPercent}%)`, `up to ${t.bufferHigh} h`, `up to ${m(t.contingencyCost)}`) : ''}
${extras.map((x) => `<tr class="sub"><td>${esc(x.label || 'Other cost')}</td><td class="n"></td>${fixed ? '' : '<td></td>'}<td class="n">${m(x.amount)}</td></tr>`).join('')}
<tr class="total"><td>${fixed ? 'Fixed price' : 'Estimated total'}</td><td class="n">${t.hoursLow}–${t.hoursHigh} h</td>${fixed ? '' : '<td></td>'}<td class="n">${fixed ? m(t.costHigh) : `${m(t.costLow)}–${m(t.costHigh)}`}</td></tr>
</tbody></table>
${open.length ? `<p class="note"><strong>Assumptions.</strong> Still to be confirmed with you: ${open.join(', ')}. This quotation assumes these stay small; it will be firmed up once they are agreed.</p>` : ''}
<p class="note">Time is my estimate, about ${t.daysLow}–${t.daysHigh} working days at ${est.hoursPerDay} hours a day.${extras.length ? ' Other costs are passed on at cost.' : ''}</p>
</body></html>`;
}
