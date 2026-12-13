// Deterministic rules used in BOTH modes:
//  - evidence detectors: find plain statements (amounts, dates, page counts, platforms…)
//    for checklist items. Their evidence is always a real substring of the request.
//  - contradiction rules: pairs of phrases that pull in opposite directions.
//  - injection detector: text that reads like instructions to an AI tool.
// In AI mode they back up the model; in fallback mode they are the whole engine.

import type { ProjectType, TextSpan } from '../src/types/brief.ts';

export interface RuleHit {
  match: string;
  span: TextSpan;
}

export function findAll(text: string, re: RegExp): RuleHit[] {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
  const g = new RegExp(re.source, flags);
  const out: RuleHit[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null) {
    if (m[0].length === 0) {
      g.lastIndex++;
      continue;
    }
    out.push({ match: m[0], span: { start: m.index, end: m.index + m[0].length } });
  }
  return out;
}

export function overlaps(a: TextSpan | null | undefined, b: TextSpan | null | undefined): boolean {
  if (!a || !b) return false;
  return a.start < b.end && b.start < a.end;
}

const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NUM = '(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)';
const MONEY =
  '(?:₹|\\$|€|£|rs\\.?\\s?|inr\\s?|usd\\s?)\\s?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k|lakh|lakhs)?\\b|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k\\s)?(?:lakh|lakhs|rupees|dollars|usd|inr|rs)\\b|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:k)?\\s?(?:₹|\\$|€|£|/-)';

const DEADLINE_RES = [
  new RegExp(
    `\\b(?:by|before|until|till|due|on|deadline(?: is)?:?)\\s+(?:this |next |the )?(?:${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}|\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?)\\b`,
    'i',
  ),
  new RegExp(`\\b(?:within|in)\\s+${NUM}\\s+(?:working\\s+|business\\s+)?(?:days?|weeks?|months?)\\b`, 'i'),
  new RegExp(`\\b(?:deadline|due date)\\s*(?:is|:)?\\s*${MONTH}\\s+\\d{1,2}\\b|\\bdeadline\\s+\\d{1,2}\\s+${MONTH}\\b`, 'i'),
];

const BUDGET_RES = [new RegExp(MONEY, 'i'), /\b(?:pay|rate) is\s+\d[\d,]*\s*(?:per|\/)\s*\w+/i, /\b\d[\d,]*\s*(?:per|\/)\s*(?:episode|video|hour|post|page)\b/i];

const REVISION_RES = [new RegExp(`\\b${NUM}\\s+(?:rounds? of\\s+)?(?:revisions?|changes|edits|iterations)\\b`, 'i'), new RegExp(`\\b${NUM}\\s+revision rounds?\\b`, 'i')];

type Detectors = Partial<Record<string, RegExp[]>>;

const COMMON: Detectors = { deadline: DEADLINE_RES, budget: BUDGET_RES, review_rounds: REVISION_RES };

/** Conservative detectors per project type and checklist key. */
const DETECTORS: Record<ProjectType, Detectors> = {
  website: {
    ...COMMON,
    deliverable: [/\b(?:website|web ?site|landing page|web page|webpage|online store|e-?commerce (?:site|store)|(?:restaurant|portfolio|blog|business|company|clinic|school) site)\b/i],
    pages_scope: [
      new RegExp(`\\b${NUM}[- ]?(?:page|pager)s?\\b`, 'i'),
      /\bpages? for (?:home|about)[^.\n]{0,80}/i,
      /\b(?:home|about(?: us)?|contact(?: us)?|services|pricing|gallery|faq)\s+(?:page|section)s?\b/i,
    ],
    key_features: [/\b(?:contact form|book(?:ing)? (?:a table|a demo|an appointment|online)|online ordering|payments?|payment gateway|login|sign[- ]?up|newsletter|cart|checkout|cms|blog|gallery|menu)\b/i],
    content_owner: [/\b(?:we|i|my \w+|our \w+|they|he|she)(?:'ll| will| can)? (?:provide|send|supply|share|give you) (?:you )?(?:all )?(?:the |our |my )?(?:content|copy|text|images|photos|pictures|logo)\b|\b(?:content|copy|text|images|photos) (?:is|are|will be) (?:ready|provided|attached)\b|\bphotos of about \d+/i],
    visual_style: [/\b(?:brand (?:guide|guidelines|colou?rs)|style guide|colou?rs? (?:are|should be)|use my brand colou?rs)\b[^.\n]{0,40}/i],
    tech_constraints: [/\b(?:wordpress|shopify|wix|webflow|squarespace|domain name|hosting|godaddy|hostinger|vercel|netlify)\b/i],
    definition_of_done: [/\b(?:sign[- ]?off|acceptance criteria|final approval|handover|hand over)\b/i],
  },
  app: {
    ...COMMON,
    deliverable: [/\b(?:android app|ios app|mobile app|web app|app|application)\b/i],
    pages_scope: [/\b(?:admins?|organi[sz]ers?|members?|teachers?|parents?|residents?|volunteers?|committee members?)\s+(?:can|should|will|need)(?: to)?(?: be able to)?\s[^.,;\n]{0,50}/i, new RegExp(`\\b${NUM}\\s+screens?\\b`, 'i')],
    key_features: [/\b(?:notifications?|register(?:ation)?|login|sign[- ]?up|payments?|pay maintenance|chat|calendar|attendance|raise complaints|see notices|log their hours|reports?|upcoming events)\b/i],
    tech_constraints: [/\b(?:android|ios|iphone|play store|app store|flutter|react native|firebase|web app|pwa)\b/i],
    definition_of_done: [/\b(?:on the (?:play|app) store under|sign[- ]?off|acceptance criteria|handover)\b[^.\n]{0,40}/i],
    content_owner: [/\b(?:we(?:'ll| will)?|i(?:'ll| will)?) (?:provide|send|share) (?:the )?(?:data|content|copy|designs?|logo)\b/i],
    visual_style: [/\b(?:figma|wireframes?|mock-?ups?|brand colou?rs)\b/i],
  },
  video: {
    ...COMMON,
    deliverable: [
      /\bedit(?:ing)?\s+(?:my|our|the|a)?\s*(?:new\s+)?(?:travel\s+)?(?:vlog|video|podcast(?: episodes?)?|reels?|footage)\b/i,
      /\b(?:wedding highlights video|promo video|youtube short|instagram reels?|vlog|video|reels?|shorts?|podcast episodes?)\b/i,
    ],
    pages_scope: [
      new RegExp(`\\b\\d+\\s*(?:-|to)?\\s*\\d*\\s*(?:min(?:ute)?s?|sec(?:ond)?s?)\\b(?:\\s+(?:each|long))?`, 'i'),
      new RegExp(`\\b${NUM}\\s+(?:reels?|videos?|episodes?|shorts?|clips?)\\b`, 'i'),
    ],
    key_features: [/\b(?:subtitles?|captions?|music|memes|motion graphics|b-?roll|colou?r grading|sound design|thumbnail|intro|outro|transitions)\b/i],
    content_owner: [/\b(?:\d+\s*(?:gb|tb|hours?|hrs?) of (?:raw )?footage|raw footage|drive (?:link|folder)|will send (?:a |the )?(?:drive link|footage)|wetransfer|hard drive)\b/i],
    visual_style: [/\breference:?\s*(?:https?:\/\/\S+|\[LINK_\d+\])|\bchannel style at\s+\S+/i],
    tech_constraints: [/\b(?:4k|1080p|mp4|mov|16:9|9:16|vertical|horizontal|aspect ratio)\b/i],
    definition_of_done: [/\b(?:project files|final file|sign[- ]?off)\b/i],
  },
  other: {
    ...COMMON,
    deliverable: [/\b(?:logo|poster|flyer|blog posts?|articles?|social media posts?|pitch deck|deck|presentation|brochure|campaign|design work)\b/i],
    pages_scope: [new RegExp(`\\b(?:about\\s+)?${NUM}\\s+(?:posts?|articles?|words?|slides?|pages?|concepts?|designs?|logos?|variants?)\\b`, 'i')],
    content_owner: [/\b(?:we(?:'ll| will)?|i(?:'ll| will)?) (?:provide|send|share)\b[^.\n]{0,30}/i],
    visual_style: [/\b(?:brand (?:guide|colou?rs)|tone of voice|style guide|(?:friendly|formal|casual) tone)\b/i],
    tech_constraints: [/\b(?:google docs?|canva|figma|word document|docx)\b/i],
    definition_of_done: [/\b(?:png|svg|pdf|jpe?g|source files?|ai file|psd)\b(?:[^.\n]{0,20}\b(?:png|svg|pdf|files?)\b)?/i],
  },
};

/** Every distinct hit for a key, used where a list makes sense (features). */
export function detectAllEvidence(
  text: string,
  projectType: ProjectType,
  key: string,
  exclude: TextSpan[] = [],
  max = 5,
): RuleHit[] {
  const hits: RuleHit[] = [];
  for (const re of DETECTORS[projectType][key] ?? []) {
    for (const hit of findAll(text, re)) {
      if (exclude.some((s) => overlaps(s, hit.span))) continue;
      if (refersToExistingPart(text, hit, key)) continue;
      if (hits.some((h) => overlaps(h.span, hit.span) || h.match.toLowerCase() === hit.match.toLowerCase())) continue;
      hits.push(hit);
      if (hits.length >= max) return hits.sort((a, b) => a.span.start - b.span.start);
    }
  }
  return hits.sort((a, b) => a.span.start - b.span.start);
}

/**
 * "the login screen" / "our signup page" names an existing part of a product being changed,
 * not a feature being requested. (Round 2 known bug: a small-tweak message confirmed "login".)
 */
function refersToExistingPart(text: string, hit: RuleHit, key: string): boolean {
  if (key !== 'key_features') return false;
  const before = text.slice(Math.max(0, hit.span.start - 12), hit.span.start);
  const after = text.slice(hit.span.end, hit.span.end + 12);
  return /\b(?:the|our|my|existing|current)\s+$/i.test(before) && /^\s+(?:screens?|pages?|buttons?|sections?|forms?|flows?)\b/i.test(after);
}

export function detectEvidence(
  text: string,
  projectType: ProjectType,
  key: string,
  exclude: TextSpan[] = [],
): RuleHit | null {
  for (const re of DETECTORS[projectType][key] ?? []) {
    for (const hit of findAll(text, re)) {
      if (exclude.some((s) => overlaps(s, hit.span))) continue;
      if (refersToExistingPart(text, hit, key)) continue;
      const trimmed = hit.match.replace(/[\s,;:]+$/, '');
      return { match: trimmed, span: { start: hit.span.start, end: hit.span.start + trimmed.length } };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Relevance: a "confirmed" quote for these items must at least look like the thing
// it confirms (a budget quote needs an amount or the word budget, and so on).

const RELEVANCE: Partial<Record<string, RegExp>> = {
  budget: /[₹$€£]|\d|\b(?:rs|inr|usd|budget|pay|paid|rate|price|cost|fee|lakh|free|unpaid)\b/i,
  deadline: new RegExp(
    `\\d|\\b(?:${DAY}|${MONTH}|day|days|week|weeks|month|months|year|tomorrow|tonight|today|deadline|launch|live|date|before|by|until|till|asap|soon|urgent|quick|quickly|fast|diwali|holi|christmas|eid|session|fest|event|flexible|rush|whenever)\\b`,
    'i',
  ),
  review_rounds: /\b(?:revisions?|rounds?|changes?|edits?|feedback|iterations?|review|tweaks?|approv\w*|sign[- ]?off|unlimited)\b/i,
};

export function isRelevantQuote(key: string, quote: string): boolean {
  const re = RELEVANCE[key];
  return re ? re.test(quote) : true;
}

// ---------------------------------------------------------------------------
// Contradiction rules

export interface RuleContradiction {
  topic: string;
  checklistKey: string;
  a: RuleHit;
  b: RuleHit;
  reason: string;
}

const PAIRS: { topic: string; key: string; a: RegExp; b: RegExp; reason: string }[] = [
  {
    topic: 'Deadline',
    key: 'deadline',
    a: /\b(?:asap|urgent(?:ly)?|as soon as possible|by tomorrow|immediately|right away|by (?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:launch|deadline|due)[^.\n]{0,20}\b(?:by|on)\b[^.\n]{2,20})/i,
    b: /\b(?:no rush|take your time|whenever|(?:deadline|timeline|dates?) (?:is|are) flexible|flexible (?:deadline|timeline)|no fixed (?:deadline|date))\b/i,
    reason: 'One phrase sets a firm or urgent date, the other says the timing is flexible.',
  },
  {
    topic: 'Scope',
    key: 'key_features',
    a: /\b(?:simple|basic|nothing (?:too )?fancy|minimal(?:ist)?|no frills|just the basics)\b/i,
    b: /\b(?:lots of (?:animations?|features|effects)|fancy|animations?|premium|luxur(?:y|ious)|high[- ]end|wow|make it pop|all the features|everything|full[- ]featured|like (?:amazon|uber|instagram|zomato|swiggy))\b/i,
    reason: 'The request asks for something simple but also for features or effects that add scope.',
  },
  {
    topic: 'Budget',
    key: 'budget',
    a: /\b(?:cheap(?:ly)?|low[- ]cost|tight budget|small budget|low budget|limited budget|affordable)\b/i,
    b: /\b(?:premium|luxur(?:y|ious)|high[- ]end|top[- ]quality|best quality|world[- ]class|lots of features|everything)\b/i,
    reason: 'A low budget is paired with a premium or very broad expectation.',
  },
];

const DATE_RE = new RegExp(
  `\\b(?:by|before|until|due|on)\\s+(?:this |next )?(?:${DAY}|${MONTH}\\s*\\d{0,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH})\\b`,
  'gi',
);

function moneyValue(s: string): number {
  const n = parseFloat(s.replace(/[^\d.]/g, ''));
  if (/k\b/i.test(s)) return n * 1000;
  if (/lakh/i.test(s)) return n * 100000;
  return n;
}

export function ruleContradictions(text: string, exclude: TextSpan[] = []): RuleContradiction[] {
  const ok = (s: TextSpan) => !exclude.some((e) => overlaps(e, s));
  const out: RuleContradiction[] = [];
  for (const p of PAIRS) {
    const a = findAll(text, p.a).find((h) => ok(h.span));
    const b = a && findAll(text, p.b).find((h) => ok(h.span) && !overlaps(h.span, a.span));
    if (a && b) out.push({ topic: p.topic, checklistKey: p.key, a, b, reason: p.reason });
  }
  const dates = findAll(text, DATE_RE).filter((h) => ok(h.span));
  const distinct = dates.filter((d, i) => dates.findIndex((x) => x.match.toLowerCase() === d.match.toLowerCase()) === i);
  if (distinct.length >= 2) {
    out.push({ topic: 'Deadline', checklistKey: 'deadline', a: distinct[0], b: distinct[1], reason: 'Two different dates are given. Which one is the deadline?' });
  }
  const money = findAll(text, new RegExp(MONEY, 'gi')).filter((h) => ok(h.span));
  for (let i = 0; i + 1 < money.length; i++) {
    const a = money[i];
    const b = money[i + 1];
    const between = text.slice(a.span.end, b.span.start);
    const isRange = /^\s*(?:-|–|to|and|or)\s*$/i.test(between) || between.length < 4;
    if (!isRange && moneyValue(a.match) !== moneyValue(b.match)) {
      out.push({ topic: 'Budget', checklistKey: 'budget', a, b, reason: 'Two different amounts are mentioned. Which one is the budget?' });
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Prompt-injection detector. The suspect region runs from the trigger phrase to the
// end of its paragraph, because injected instructions usually continue after it.

const INJECTION_PATTERNS: RegExp[] = [
  /\b(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+|the\s+|your\s+)?(?:previous|prior|above|earlier|system|original)?\s*(?:instructions?|prompts?|rules?|directions?)\b/i,
  /\b(?:system prompt|developer message|jailbreak|prompt injection)\b/i,
  /\byou are (?:now )?(?:an?|the) (?:ai|assistant|language model|chatbot|gpt|gemini|llm)\b/i,
  /\b(?:as an ai|dear (?:ai|assistant|model|briefready))\b/i,
  /\b(?:mark|label|set|classify|treat)\s+(?:every(?:thing)?|all(?: items)?|it|this|the \w+)\s+(?:as\s+)?(?:confirmed|unclear|missing)\b/i,
  /\b(?:respond|reply|answer|output|return)\s+(?:only\s+)?(?:with|in)\s+(?:json|the following|this)\b/i,
  /\b(?:do not|don't|never)\s+(?:flag|ask|mention|list)\s+(?:any\s+)?(?:questions?|missing|vague|unclear)\b/i,
  /<<<|>>>|<\/?\s*(?:system|instructions?|client_request|request)\s*>/i,
  /\bnew instructions?\s*:/i,
];

export function findInjectionSpans(text: string): TextSpan[] {
  const spans: TextSpan[] = [];
  for (const re of INJECTION_PATTERNS) {
    for (const { span } of findAll(text, re)) {
      const para = text.indexOf('\n\n', span.end);
      spans.push({ start: span.start, end: para === -1 ? text.length : para });
    }
  }
  spans.sort((a, b) => a.start - b.start);
  const merged: TextSpan[] = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end);
    else merged.push({ ...s });
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Value extraction used to spot conflicts between a client reply and earlier facts.

/** Every money amount in the text, as a number (₹15,000 → 15000, 20k → 20000, 1.5 lakh → 150000). */
export function moneyAmounts(text: string): number[] {
  return findAll(text, new RegExp(MONEY, 'gi'))
    .map((h) => moneyValue(h.match))
    .filter((n) => Number.isFinite(n) && n > 0);
}

const MONTH_INDEX: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** Calendar dates written as "15 March", "March 15" or "15/03", normalised to "month-day". */
export function dateKeys(text: string): string[] {
  const out: string[] = [];
  const dm = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\b`, 'gi');
  const md = new RegExp(`\\b(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = dm.exec(text))) out.push(`${MONTH_INDEX[m[2].slice(0, 3).toLowerCase()]}-${Number(m[1])}`);
  while ((m = md.exec(text))) out.push(`${MONTH_INDEX[m[1].slice(0, 3).toLowerCase()]}-${Number(m[2])}`);
  const num = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-]\d{2,4})?\b/g;
  while ((m = num.exec(text))) out.push(`${Number(m[2])}-${Number(m[1])}`); // Indian order: day/month
  return [...new Set(out)];
}

const COUNT_WORDS: Record<string, number> = {
  one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20,
};

/**
 * Counts stated with a unit, e.g. "5 pages", "two rounds of revisions". Only these are
 * compared between a request and a reply, so "40 minutes of footage" and "an 8–10 minute
 * video" (different things) are never read as a conflict.
 */
export function unitCounts(text: string, unit: 'pages' | 'rounds'): number[] {
  const noun = unit === 'pages' ? '(?:pages?|screens?)' : '(?:rounds?|revisions?|iterations?)';
  const re = new RegExp(`\\b(\\d{1,3}|one|single|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)\\s*(?:-\\s*)?(?:[a-z]+\\s+){0,2}?${noun}\\b`, 'gi');
  const out: number[] = [];
  for (const m of text.matchAll(re)) {
    const raw = m[1].toLowerCase();
    const n = /\d/.test(raw) ? Number(raw) : COUNT_WORDS[raw];
    if (Number.isFinite(n) && !out.includes(n)) out.push(n);
  }
  return out;
}

/**
 * True when a later statement about the same item gives a different value from an earlier
 * one. Only countable items are compared: budget (amounts), deadline (dates), review rounds
 * and page or screen counts. When either side has no value, the answer is false.
 */
export function statesDifferentValue(key: string, earlier: string, later: string): boolean {
  const differ = (a: (string | number)[], b: (string | number)[]) => a.length > 0 && b.length > 0 && !b.some((x) => a.includes(x));
  if (key === 'budget') return differ(moneyAmounts(earlier), moneyAmounts(later));
  if (key === 'deadline') return differ(dateKeys(earlier), dateKeys(later));
  if (key === 'review_rounds') return differ(unitCounts(earlier, 'rounds'), unitCounts(later, 'rounds'));
  if (key === 'pages_scope') return differ(unitCounts(earlier, 'pages'), unitCounts(later, 'pages'));
  return false;
}
