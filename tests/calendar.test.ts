// Deadline planner additions: clash check against your own calendar, notes, export options.
import { describe, expect, it } from 'vitest';
import { buildDeterministicFallbackAnalysis } from '../server/verifier.ts';
import { findClashes, nextFreeDay, parseCalendarFile, parseCsvBusy, parseIcsBusy } from '../src/utils/calendarImport.ts';
import { createEstimate } from '../src/utils/estimate.ts';
import { buildIcs, createSchedule, planSchedule, scheduleAsText } from '../src/utils/schedule.ts';
import type { Milestone } from '../src/types/brief.ts';

const CAL = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261224',
  'DTEND;VALUE=DATE:20261226', // exclusive: busy 24 and 25 Dec
  'SUMMARY:Family trip\\, Goa',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;TZID=Asia/Kolkata:20261218T150000',
  'DTEND;TZID=Asia/Kolkata:20261218T160000',
  'SUMMARY:Call with another client about their very long project name that',
  '  wraps onto the next line',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20261221T100000',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4',
  'EXDATE:20261223T100000',
  'SUMMARY:Retainer stand-up',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261222',
  'SUMMARY:Cancelled meeting',
  'STATUS:CANCELLED',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART;VALUE=DATE:20261229',
  'SUMMARY:Reminder only',
  'TRANSP:TRANSPARENT',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('reading your calendar (.ics)', () => {
  const busy = parseIcsBusy(CAL, '2026-12-14', '2027-01-31');

  it('reads all-day events with an exclusive end date', () => {
    expect(busy.find((b) => b.title === 'Family trip, Goa')).toMatchObject({ start: '2026-12-24', end: '2026-12-25', allDay: true });
  });

  it('unfolds long lines and reads timed events', () => {
    const call = busy.find((b) => b.title.startsWith('Call with'))!;
    expect(call.title).toMatch(/project name that wraps onto the next line$/);
    expect(call).toMatchObject({ start: '2026-12-18', time: '15:00', allDay: false });
  });

  it('expands weekly repeats, honouring COUNT and EXDATE', () => {
    const dates = busy.filter((b) => b.title === 'Retainer stand-up').map((b) => b.start);
    expect(dates).toEqual(['2026-12-21', '2026-12-28', '2026-12-30']); // 4 occurrences, 23 Dec excluded
  });

  it('skips cancelled events and time marked as free', () => {
    expect(busy.some((b) => b.title === 'Cancelled meeting' || b.title === 'Reminder only')).toBe(false);
  });

  it('only keeps events in the planning window', () => {
    expect(parseIcsBusy(CAL, '2027-02-01', '2027-03-01')).toHaveLength(0);
  });
});

describe('reading your calendar (.csv)', () => {
  it('reads day-first dates and month-first dates when unambiguous', () => {
    const csv = 'Subject,Start Date,Start Time,End Date\n"Logo for Rao & Co, final",24/12/2026,,26/12/2026\nWorkshop,12/30/2026,10:00 AM,12/30/2026';
    const busy = parseCsvBusy(csv, '2026-12-01', '2027-01-31');
    expect(busy[0]).toMatchObject({ title: 'Logo for Rao & Co, final', start: '2026-12-24', end: '2026-12-26', allDay: true });
    expect(busy[1]).toMatchObject({ title: 'Workshop', start: '2026-12-30', allDay: false });
  });

  it('chooses the reader by file name', () => {
    expect(parseCalendarFile('mine.ics', CAL, '2026-12-14', '2027-01-31').length).toBeGreaterThan(0);
    expect(parseCalendarFile('mine.csv', 'Start Date\n2026-12-20', '2026-12-14', '2027-01-31')).toHaveLength(1);
  });
});

describe('clash check', () => {
  const busy = parseIcsBusy(CAL, '2026-12-14', '2027-01-31');
  const ms = (id: string, date: string): Milestone => ({ id, label: id, date, kind: 'review', edited: false });

  it('flags milestones on busy days only', () => {
    const clashes = findClashes([ms('a', '2026-12-24'), ms('b', '2026-12-22'), ms('c', '2026-12-21')], busy);
    expect([...clashes.keys()]).toEqual(['a', 'c']);
    expect(clashes.get('a')![0].title).toBe('Family trip, Goa');
  });

  it('suggests the next free working day, skipping weekends and busy days', () => {
    // 24–25 Dec busy (trip), 26–27 Dec weekend, 28 Dec stand-up → 29 Dec
    expect(nextFreeDay('2026-12-23', busy, false)).toBe('2026-12-29');
    expect(nextFreeDay('2026-12-23', busy, true)).toBe('2026-12-26');
  });
});

describe('calendar file options and notes', () => {
  const analysis = buildDeterministicFallbackAnalysis('Website with 4 pages, live by 15 January. Two rounds of revisions.', 'website', 'x');
  const schedule = createSchedule(analysis, new Date('2026-12-10T10:00:00'));
  const plan = planSchedule(schedule, createEstimate(analysis));
  const now = new Date('2026-12-10T10:00:00Z');

  it('writes timed blocks in local time when asked, with the chosen reminder for every milestone', () => {
    const ics = buildIcs('Salon site', plan.milestones, schedule.deadline, now, { timed: true, time: '23:30', durationMinutes: 60, reminder: '1h', remindFor: 'all' });
    const draft = plan.milestones.find((m) => m.kind === 'draft')!.date.replace(/-/g, '');
    expect(ics).toContain(`DTSTART:${draft}T233000`);
    expect(ics).toMatch(new RegExp(`DTEND:\\d{8}T003000`)); // crosses midnight into the next day
    expect((ics.match(/TRIGGER:-PT1H/g) ?? []).length).toBe(plan.milestones.length + 1);
    expect(ics).toContain('DTSTART;VALUE=DATE:20270115'); // the client deadline stays all-day
  });

  it('leaves reminders out when switched off', () => {
    const ics = buildIcs('Salon site', plan.milestones, schedule.deadline, now, { timed: false, time: '10:00', durationMinutes: 60, reminder: 'none', remindFor: 'key' });
    expect(ics).not.toContain('BEGIN:VALARM');
  });

  it('puts your notes into the event and the text export, and keeps them when the plan changes', () => {
    const withNote = { ...schedule, notes: { 'ms-draft': 'Share staging link; walkthrough video' } };
    const ics = buildIcs('Salon site', plan.milestones, schedule.deadline, now, undefined, withNote.notes);
    expect(ics.replace(/\r\n /g, '')).toContain('DESCRIPTION:Share staging link\\; walkthrough video\\n\\nPlanned with BriefReady.');
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const replanned = planSchedule({ ...withNote, reviewRounds: 3 }, createEstimate(analysis));
    expect(scheduleAsText(replanned, withNote)).toContain('First draft sent to client (note: Share staging link; walkthrough video)');
  });
});
