// Calendar clash check for the deadline planner.
//
// The freelancer can drop in an export of their own calendar (.ics from Google, Apple or
// Outlook, or a .csv). It is read in the browser only, never sent anywhere and never saved:
// it lives in memory while the tab is open. Milestones that fall on a busy day are flagged,
// with a one-click move to the next free working day.

import type { BusyEvent, Milestone } from '../types/brief.ts';
import { addDays, fromISO, isWorkingDay } from './schedule.ts';

const MAX_EVENTS = 2000;
const WEEKDAYS: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function unescapeIcs(v: string): string {
  return v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
}

/** Reads an ICS date or date-time value. UTC times ("Z") are shown in the browser's local day. */
function parseIcsDate(value: string): { date: string; time?: string; allDay: boolean } | null {
  const v = value.trim();
  let m = v.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, allDay: true };
  m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/);
  if (!m) return null;
  const [, y, mo, d, hh, mm, , z] = m;
  if (z) {
    const local = new Date(Date.UTC(+y, +mo - 1, +d, +hh, +mm));
    const pad = (n: number) => String(n).padStart(2, '0');
    return { date: `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`, time: `${pad(local.getHours())}:${pad(local.getMinutes())}`, allDay: false };
  }
  return { date: `${y}-${mo}-${d}`, time: `${hh}:${mm}`, allDay: false };
}

/** Expands a simple RRULE (DAILY / WEEKLY with BYDAY / MONTHLY / YEARLY, INTERVAL, COUNT, UNTIL) within the window. */
function expandRule(start: string, rule: string, windowStart: string, windowEnd: string, exdates: Set<string>): string[] {
  const parts = new Map(rule.split(';').map((kv) => kv.split('=').map((x) => x.trim().toUpperCase()) as [string, string]));
  const freq = parts.get('FREQ');
  if (!freq) return [start];
  const interval = Math.max(1, Number(parts.get('INTERVAL')) || 1);
  const count = parts.has('COUNT') ? Math.max(1, Number(parts.get('COUNT')) || 1) : Infinity;
  const until = parts.get('UNTIL') ? parseIcsDate(parts.get('UNTIL')!)?.date : undefined;
  const last = until && until < windowEnd ? until : windowEnd;
  const byDay = parts.get('BYDAY')?.split(',').map((t) => t.replace(/^[+-]?\d+/, '')).filter((t) => t in WEEKDAYS);
  const out: string[] = [];
  let made = 0;
  const take = (d: string) => {
    made++;
    if (d >= windowStart && d <= last && !exdates.has(d)) out.push(d);
  };

  if (freq === 'WEEKLY' && byDay?.length) {
    const days = new Set(byDay.map((t) => WEEKDAYS[t]));
    let weekStart = addDays(start, -fromISO(start).getUTCDay());
    for (let guard = 0; weekStart <= last && made < count && guard < 600; guard++) {
      for (let i = 0; i < 7 && made < count; i++) {
        const d = addDays(weekStart, i);
        if (d >= start && d <= last && days.has(fromISO(d).getUTCDay())) take(d);
      }
      weekStart = addDays(weekStart, 7 * interval);
    }
    return out;
  }
  let cursor = start;
  for (let guard = 0; cursor <= last && made < count && guard < 1500; guard++) {
    take(cursor);
    const d = fromISO(cursor);
    if (freq === 'DAILY') d.setUTCDate(d.getUTCDate() + interval);
    else if (freq === 'WEEKLY') d.setUTCDate(d.getUTCDate() + 7 * interval);
    else if (freq === 'MONTHLY') d.setUTCMonth(d.getUTCMonth() + interval);
    else if (freq === 'YEARLY') d.setUTCFullYear(d.getUTCFullYear() + interval);
    else break;
    cursor = d.toISOString().slice(0, 10);
  }
  return out;
}

/** Busy periods from an .ics file that overlap the planning window. */
export function parseIcsBusy(text: string, windowStart: string, windowEnd: string): BusyEvent[] {
  // Unfold continuation lines (RFC 5545: a line starting with a space or tab continues the previous one).
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const events: BusyEvent[] = [];
  let cur: Record<string, string> | null = null;
  const exdates: string[] = [];
  for (const line of lines) {
    if (/^BEGIN:VEVENT/i.test(line)) {
      cur = {};
      exdates.length = 0;
      continue;
    }
    if (!cur) continue;
    if (/^END:VEVENT/i.test(line)) {
      const ev = cur;
      cur = null;
      if (/^CANCELLED$/i.test(ev.STATUS ?? '') || /^TRANSPARENT$/i.test(ev.TRANSP ?? '')) continue; // free time doesn't block
      const s = ev.DTSTART ? parseIcsDate(ev.DTSTART) : null;
      if (!s) continue;
      const e = ev.DTEND ? parseIcsDate(ev.DTEND) : null;
      // All-day DTEND is exclusive; a timed event ending at 00:00 also ends the day before.
      let endDate = s.date;
      if (e) endDate = e.allDay || e.time === '00:00' ? addDays(e.date, -1) : e.date;
      if (endDate < s.date) endDate = s.date;
      const spanDays = Math.round((fromISO(endDate).getTime() - fromISO(s.date).getTime()) / 86400000);
      const title = unescapeIcs(ev.SUMMARY ?? '') || 'Busy';
      const starts = ev.RRULE ? expandRule(s.date, ev.RRULE, addDays(windowStart, -spanDays), windowEnd, new Set(exdates)) : [s.date];
      for (const d of starts) {
        const end = addDays(d, spanDays);
        if (end < windowStart || d > windowEnd) continue;
        events.push({ title, start: d, end, allDay: s.allDay, time: s.time, recurring: Boolean(ev.RRULE) });
        if (events.length >= MAX_EVENTS) return events;
      }
      continue;
    }
    const m = line.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/i);
    if (!m) continue;
    const key = m[1].toUpperCase();
    if (key === 'EXDATE') {
      for (const v of m[3].split(',')) {
        const d = parseIcsDate(v);
        if (d) exdates.push(d.date);
      }
    } else if (['DTSTART', 'DTEND', 'SUMMARY', 'RRULE', 'STATUS', 'TRANSP'].includes(key) && !(key in cur)) {
      cur[key] = m[3];
    }
  }
  return events;
}

function csvRow(line: string): string[] {
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  out.push(cell.trim());
  return out;
}

/** "2026-12-24", "24/12/2026" (day first, as in India and the UK) or "12/24/2026" when the day can only be second. */
function csvDate(v: string): string | null {
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return null;
  let [a, b] = [Number(m[1]), Number(m[2])];
  if (b > 12 && a <= 12) [a, b] = [b, a]; // month first, e.g. Outlook US export
  if (a > 31 || b > 12) return null;
  return `${m[3]}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
}

/** Busy periods from a .csv export (Google/Outlook style headers: Subject, Start Date, End Date…). */
export function parseCsvBusy(text: string, windowStart: string, windowEnd: string): BusyEvent[] {
  const rows = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim());
  if (rows.length < 2) return [];
  const head = csvRow(rows[0]).map((h) => h.toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iTitle = col('subject', 'summary', 'title', 'event');
  const iStart = col('start date', 'start', 'date', 'begin date');
  const iEnd = col('end date', 'end', 'finish date');
  const iTime = col('start time');
  if (iStart === -1) return [];
  const events: BusyEvent[] = [];
  for (const row of rows.slice(1)) {
    const cells = csvRow(row);
    const start = csvDate(cells[iStart] ?? '');
    if (!start) continue;
    const endRaw = iEnd === -1 ? null : csvDate(cells[iEnd] ?? '');
    const end = endRaw && endRaw >= start ? endRaw : start;
    if (end < windowStart || start > windowEnd) continue;
    const time = iTime === -1 ? undefined : cells[iTime] || undefined;
    events.push({ title: (iTitle !== -1 && cells[iTitle]) || 'Busy', start, end, allDay: !time, time, recurring: false });
    if (events.length >= MAX_EVENTS) break;
  }
  return events;
}

export function parseCalendarFile(fileName: string, text: string, windowStart: string, windowEnd: string): BusyEvent[] {
  return /\.csv$/i.test(fileName) ? parseCsvBusy(text, windowStart, windowEnd) : parseIcsBusy(text, windowStart, windowEnd);
}

/** Milestones that fall on a day with something in your calendar. */
export function findClashes(milestones: Milestone[], busy: BusyEvent[]): Map<string, BusyEvent[]> {
  const out = new Map<string, BusyEvent[]>();
  for (const m of milestones) {
    const hits = busy.filter((b) => m.date >= b.start && m.date <= b.end);
    if (hits.length) out.set(m.id, hits);
  }
  return out;
}

/** The next working day after `from` with nothing in your calendar (within 90 days). */
export function nextFreeDay(from: string, busy: BusyEvent[], weekends: boolean): string {
  let d = addDays(from, 1);
  for (let guard = 0; guard < 90; guard++, d = addDays(d, 1)) {
    if (isWorkingDay(d, weekends) && !busy.some((b) => d >= b.start && d <= b.end)) return d;
  }
  return addDays(from, 1);
}
