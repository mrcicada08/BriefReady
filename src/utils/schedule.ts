// Deadline planner with calendar export (Round 3, improvement 3).
//
// From the confirmed deadline, the review rounds and the effort estimate, proposes milestones
// (start, first draft, each review round, final handover), checks whether they fit before the
// deadline, and exports them as an .ics calendar file. All dates are calendar dates
// (YYYY-MM-DD) handled in UTC, so time zones and daylight saving never shift a day.

import type { BriefAnalysisResult, CalendarExportOptions, EstimateState, Milestone, ReminderChoice, ScheduleState } from '../types/brief.ts';
import { reviewRoundsFromBrief, totals } from './estimate.ts';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NUM_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

// ---- date helpers (all UTC) ----
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const fromISO = (s: string) => new Date(`${s}T00:00:00Z`);
export const todayISO = (now: Date = new Date()) => toISO(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
export const addDays = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
};
export const isWorkingDay = (iso: string, weekends: boolean) => {
  const day = fromISO(iso).getUTCDay();
  return weekends || (day !== 0 && day !== 6);
};

/** Moves forward to the next working day (or stays, if it already is one). */
export function nextWorkingDay(iso: string, weekends: boolean): string {
  let d = iso;
  while (!isWorkingDay(d, weekends)) d = addDays(d, 1);
  return d;
}

/** The date `n` working days after `iso` (n = 0 returns iso moved to a working day). */
export function addWorkingDays(iso: string, n: number, weekends: boolean): string {
  let d = nextWorkingDay(iso, weekends);
  let left = Math.max(0, Math.round(n));
  while (left > 0) {
    d = addDays(d, 1);
    if (isWorkingDay(d, weekends)) left--;
  }
  return d;
}

/** Working days from a to b, counting b but not a (0 if b is not after a). */
export function workingDaysBetween(a: string, b: string, weekends: boolean): number {
  if (b <= a) return 0;
  let n = 0;
  for (let d = addDays(a, 1); d <= b; d = addDays(d, 1)) if (isWorkingDay(d, weekends)) n++;
  return n;
}

/**
 * Reads a deadline written by the client: "by 15 January", "Jan 15", "15/01/2027",
 * "within 3 weeks", "in 10 days". Dates without a year take the next one on or after today.
 * Returns null for anything vague; those deadlines stay Unclear and the user picks a date.
 */
export function parseDeadline(text: string, today: string = todayISO()): string | null {
  const t = text.toLowerCase();
  const base = fromISO(today);
  const year = base.getUTCFullYear();
  const make = (y: number, m: number, d: number) => {
    const dt = new Date(Date.UTC(y, m, d));
    return dt.getUTCMonth() === m ? toISO(dt) : null;
  };
  const upcoming = (m: number, d: number) => {
    const thisYear = make(year, m, d);
    if (thisYear && thisYear >= today) return thisYear;
    return make(year + 1, m, d);
  };
  let m: RegExpMatchArray | null;
  if ((m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}(?:,?\\s+(\\d{4}))?`)))) {
    const mon = MONTHS.indexOf(m[2].slice(0, 3));
    return m[3] ? make(Number(m[3]), mon, Number(m[1])) : upcoming(mon, Number(m[1]));
  }
  if ((m = t.match(new RegExp(`\\b${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`)))) {
    const mon = MONTHS.indexOf(m[1].slice(0, 3));
    return m[3] ? make(Number(m[3]), mon, Number(m[2])) : upcoming(mon, Number(m[2]));
  }
  if ((m = t.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/))) {
    // Day first (Indian and most non-US usage).
    const d = Number(m[1]);
    const mon = Number(m[2]) - 1;
    if (mon < 0 || mon > 11) return null;
    if (m[3]) return make(m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]), mon, d);
    return upcoming(mon, d);
  }
  if ((m = t.match(/\b(?:within|in)\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+(day|week|month)s?\b/))) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : NUM_WORDS[m[1]];
    if (m[2] === 'day') return addDays(today, n);
    if (m[2] === 'week') return addDays(today, 7 * n);
    const d = fromISO(today);
    d.setUTCMonth(d.getUTCMonth() + n);
    return toISO(d);
  }
  return null;
}

export function createSchedule(analysis: BriefAnalysisResult, now: Date = new Date()): ScheduleState {
  const today = todayISO(now);
  const item = analysis.auditItems.find((i) => i.checklistKey === 'deadline');
  let deadline: string | null = null;
  let deadlineSource: ScheduleState['deadlineSource'] = null;
  let deadlineQuote: string | null = null;
  if (item?.status === 'confirmed' && item.quote) {
    deadline = parseDeadline(`${item.quote} ${item.summary}`, today);
    if (deadline) {
      deadlineSource = 'client';
      deadlineQuote = item.quote;
    }
  } else if (item?.status === 'resolved' && item.resolutionText) {
    deadline = parseDeadline(item.resolutionText, today);
    if (deadline) deadlineSource = 'user';
  }
  const rounds = reviewRoundsFromBrief(analysis);
  return {
    startDate: nextWorkingDay(addDays(today, 1), false),
    deadline,
    deadlineSource,
    deadlineQuote,
    reviewRounds: rounds ?? 2,
    reviewRoundsSource: rounds === null ? 'default' : 'client',
    clientReviewDays: 2,
    workOnWeekends: false,
    milestones: [],
  };
}

export interface PlanResult {
  milestones: Milestone[];
  workDaysNeeded: number;
  /** Working days between start and deadline, or null without a deadline. */
  workDaysAvailable: number | null;
  /** Positive = days to spare, negative = days short. Null without a deadline. */
  slackDays: number | null;
  /** Latest start date that still meets the deadline. */
  latestStart: string | null;
  verdict: 'fits' | 'tight' | 'late' | 'no-deadline';
}

/**
 * Proposes milestones: ~60% of the work before the first draft, then for each review round
 * the client's review time plus fixes (the remaining work split evenly), then handover.
 * Milestones the user moved by hand are kept as they are.
 */
export function planSchedule(schedule: ScheduleState, estimate: EstimateState | undefined, hoursPerDayFallback = 6): PlanResult {
  const weekends = schedule.workOnWeekends;
  const t = estimate ? totals(estimate) : null;
  const hours = t ? t.hoursHigh : 0;
  const perDay = Math.max(1, estimate?.hoursPerDay ?? hoursPerDayFallback);
  const workDays = Math.max(1, Math.ceil(hours / perDay) || 5);
  const rounds = Math.max(0, Math.round(schedule.reviewRounds));
  const draftDays = Math.max(1, Math.round(workDays * (rounds ? 0.6 : 0.9)));
  const fixDaysTotal = Math.max(rounds, workDays - draftDays);
  const fixPerRound = rounds ? Math.max(1, Math.round(fixDaysTotal / rounds)) : 0;

  const start = nextWorkingDay(schedule.startDate, weekends);
  const auto: Milestone[] = [{ id: 'ms-start', label: 'Kick-off: work starts', date: start, kind: 'start', edited: false }];
  let cursor = addWorkingDays(start, draftDays - 1, weekends);
  auto.push({ id: 'ms-draft', label: 'First draft sent to client', date: cursor, kind: 'draft', edited: false });
  for (let r = 1; r <= rounds; r++) {
    const feedback = addWorkingDays(cursor, schedule.clientReviewDays, weekends);
    auto.push({ id: `ms-review-${r}`, label: `Client feedback due (review round ${r})`, date: feedback, kind: 'review', edited: false });
    cursor = addWorkingDays(feedback, fixPerRound, weekends);
    auto.push({ id: `ms-revision-${r}`, label: r === rounds ? 'Final revisions done' : `Revised version sent (round ${r})`, date: cursor, kind: 'review', edited: false });
  }
  const handover = addWorkingDays(cursor, 1, weekends);
  auto.push({ id: 'ms-handover', label: 'Final handover', date: handover, kind: 'handover', edited: false });

  // Keep the user's manual changes and custom milestones.
  const edited = new Map(schedule.milestones.filter((m) => m.edited || m.kind === 'custom').map((m) => [m.id, m]));
  const milestones = [...auto.map((m) => edited.get(m.id) ?? m), ...[...edited.values()].filter((m) => !auto.some((a) => a.id === m.id))].sort((a, b) =>
    a.date === b.date ? 0 : a.date < b.date ? -1 : 1,
  );

  const finish = milestones.find((m) => m.kind === 'handover')?.date ?? handover;
  const needed = workingDaysBetween(addDays(start, -1), finish, weekends);
  if (!schedule.deadline) {
    return { milestones, workDaysNeeded: needed, workDaysAvailable: null, slackDays: null, latestStart: null, verdict: 'no-deadline' };
  }
  const available = workingDaysBetween(addDays(start, -1), schedule.deadline, weekends);
  const slack = finish <= schedule.deadline ? workingDaysBetween(finish, schedule.deadline, weekends) : -workingDaysBetween(schedule.deadline, finish, weekends);
  // Latest start: walk back from the deadline by the days the plan needs.
  let latest = schedule.deadline;
  for (let n = needed - 1; n > 0; ) {
    latest = addDays(latest, -1);
    if (isWorkingDay(latest, weekends)) n--;
  }
  const verdict = slack < 0 ? 'late' : slack <= 2 ? 'tight' : 'fits';
  return { milestones, workDaysNeeded: needed, workDaysAvailable: available, slackDays: slack, latestStart: latest, verdict };
}

// ---- calendar export ----

function icsEscape(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Folds lines longer than 75 octets, as RFC 5545 requires. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let curBytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (curBytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      curBytes = 0;
    }
    cur += ch;
    curBytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const compact = (iso: string) => iso.replace(/-/g, '');

/** An .ics calendar with one all-day event per milestone; feedback dates and handover get a reminder. */
export const DEFAULT_CALENDAR_EXPORT: CalendarExportOptions = { timed: false, time: '10:00', durationMinutes: 60, reminder: '1d', remindFor: 'key' };

const TRIGGERS: Record<ReminderChoice, string | null> = { none: null, 'at-start': 'PT0M', '1h': '-PT1H', '1d': '-P1D', '2d': '-P2D', '1w': '-P1W' };
const REMINDER_LABEL: Record<ReminderChoice, string> = { none: 'No reminder', 'at-start': 'When it starts', '1h': '1 hour before', '1d': '1 day before', '2d': '2 days before', '1w': '1 week before' };
export const REMINDER_OPTIONS = (Object.keys(REMINDER_LABEL) as ReminderChoice[]).map((value) => ({ value, label: REMINDER_LABEL[value] }));

function addMinutesTo(iso: string, time: string, minutes: number): { date: string; time: string } {
  const [h, m] = time.split(':').map(Number);
  const total = (h || 0) * 60 + (m || 0) + minutes;
  const dayShift = Math.floor(total / 1440);
  const rest = ((total % 1440) + 1440) % 1440;
  return { date: addDays(iso, dayShift), time: `${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}` };
}

export function buildIcs(
  projectTitle: string,
  milestones: Milestone[],
  deadline: string | null,
  now: Date = new Date(),
  options: CalendarExportOptions = DEFAULT_CALENDAR_EXPORT,
  notes: Record<string, string> = {},
): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const slug = projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BriefReady//Deadline planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEscape(projectTitle)}`];
  const events = [...milestones];
  if (deadline && !milestones.some((m) => m.date === deadline && m.kind === 'handover')) {
    events.push({ id: 'ms-deadline', label: 'Client deadline', date: deadline, kind: 'custom', edited: false });
  }
  const trigger = TRIGGERS[options.reminder] ?? null;
  const time = /^\d{2}:\d{2}$/.test(options.time) ? options.time : DEFAULT_CALENDAR_EXPORT.time;
  const duration = Math.max(15, Math.min(24 * 60, Math.round(options.durationMinutes) || 60));
  for (const m of events) {
    const note = notes[m.id]?.trim();
    const description = [note, 'Planned with BriefReady. Dates are the freelancer’s plan unless marked as the client deadline.'].filter(Boolean).join('\n\n');
    const timed = options.timed && m.id !== 'ms-deadline';
    let when: string[];
    if (timed) {
      const endAt = addMinutesTo(m.date, time, duration);
      // Floating local time (no time zone): the calendar app shows it at this clock time wherever you are.
      when = [`DTSTART:${compact(m.date)}T${time.replace(':', '')}00`, `DTEND:${compact(endAt.date)}T${endAt.time.replace(':', '')}00`];
    } else {
      when = [`DTSTART;VALUE=DATE:${compact(m.date)}`, `DTEND;VALUE=DATE:${compact(addDays(m.date, 1))}`];
    }
    lines.push(
      'BEGIN:VEVENT',
      `UID:${m.id}-${compact(m.date)}-${slug}@briefready`,
      `DTSTAMP:${stamp}`,
      ...when,
      `SUMMARY:${icsEscape(`${projectTitle}: ${m.label}`)}`,
      `DESCRIPTION:${icsEscape(description)}`,
      timed ? 'TRANSP:OPAQUE' : 'TRANSP:TRANSPARENT',
    );
    const isKey = m.kind !== 'start' && m.kind !== 'custom' ? true : m.id === 'ms-deadline';
    if (trigger && (options.remindFor === 'all' || isKey)) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(m.label)}`, `TRIGGER:${trigger}`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** A Google Calendar "add event" link for one milestone (opens Google Calendar; nothing is sent by BriefReady). */
export function googleCalendarLink(projectTitle: string, m: Milestone, note?: string): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${projectTitle}: ${m.label}`,
    dates: `${compact(m.date)}/${compact(addDays(m.date, 1))}`,
    details: [note?.trim(), 'Planned with BriefReady.'].filter(Boolean).join('\n\n'),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Plain text of the plan, for the brief export. */
export function scheduleAsText(plan: PlanResult, schedule: ScheduleState): string {
  const fmt = (iso: string) => fromISO(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const lines = plan.milestones.map((m) => {
    const note = schedule.notes?.[m.id]?.trim();
    return `- ${fmt(m.date)}: ${m.label}${m.edited ? ' (moved by you)' : ''}${note ? ` (note: ${note})` : ''}`;
  });
  if (schedule.deadline) {
    lines.push(`- ${fmt(schedule.deadline)}: Client deadline${schedule.deadlineSource === 'client' ? ` (client: “${schedule.deadlineQuote}”)` : ' (set by you)'}`);
  }
  return lines.join('\n');
}
