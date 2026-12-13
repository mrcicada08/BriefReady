import React, { useRef, useState } from 'react';
import { CalendarCheck, CalendarDays, Download, ExternalLink, Plus, RotateCcw, StickyNote, Trash2, X } from 'lucide-react';
import type { BriefAnalysisResult, BusyEvent, EstimateState, Milestone, ScheduleState } from '../types/brief.ts';
import { totals } from '../utils/estimate.ts';
import { findClashes, nextFreeDay, parseCalendarFile } from '../utils/calendarImport.ts';
import { addDays, buildIcs, DEFAULT_CALENDAR_EXPORT, fromISO, googleCalendarLink, planSchedule, REMINDER_OPTIONS, scheduleAsText } from '../utils/schedule.ts';

export interface BusyCalendar {
  fileName: string;
  events: BusyEvent[];
}

interface ScheduleTabProps {
  analysis: BriefAnalysisResult;
  schedule: ScheduleState;
  estimate: EstimateState | undefined;
  onChange: (next: ScheduleState) => void;
  onCopy: (text: string) => void;
  onOpenEstimate: () => void;
  onDownloaded: () => void;
  /** Your own calendar, read in the browser for the clash check. Kept in memory only. */
  busyCalendar: BusyCalendar | null;
  onBusyCalendar: (next: BusyCalendar | null) => void;
}

const inputCls = 'border border-[#E5DFD3] bg-white px-2 py-1.5 text-sm text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none';
const fmt = (iso: string) => fromISO(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const VERDICT_STYLE = {
  fits: 'border-[#14532D]/30 bg-[#E7F4EC] text-[#14532D]',
  tight: 'border-[#92400E]/30 bg-[#FDF3D7] text-[#92400E]',
  late: 'border-[#991B1B]/30 bg-[#FDECEB] text-[#991B1B]',
  'no-deadline': 'border-[#E5DFD3] bg-[#FBF9F5] text-[#1C1917]',
};

/** Round 3, improvement 3: milestones from the deadline, review rounds and effort, exported as .ics. */
export const ScheduleTab: React.FC<ScheduleTabProps> = ({ analysis, schedule, estimate, onChange, onCopy, onOpenEstimate, onDownloaded, busyCalendar, onBusyCalendar }) => {
  const [custom, setCustom] = useState({ label: '', date: '' });
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const exportOpts = { ...DEFAULT_CALENDAR_EXPORT, ...schedule.calendarExport };
  const notes = schedule.notes ?? {};
  const plan = planSchedule(schedule, estimate);
  const t = estimate ? totals(estimate) : null;
  const usingEstimate = Boolean(t && t.hoursHigh > 0);
  const deadlineItem = analysis.auditItems.find((i) => i.checklistKey === 'deadline');
  const busy = busyCalendar?.events ?? [];
  const clashes = findClashes(plan.milestones, busy);
  const setNote = (id: string, text: string) => {
    const next = { ...notes };
    if (text.trim()) next[id] = text.slice(0, 300);
    else delete next[id];
    onChange({ ...schedule, notes: next });
  };
  const setExport = (patch: Partial<typeof exportOpts>) => onChange({ ...schedule, calendarExport: { ...exportOpts, ...patch } });

  const importCalendar = async (file: File) => {
    setImportError(null);
    if (file.size > 5_000_000) {
      setImportError('That file is over 5 MB. Export a shorter date range from your calendar and try again.');
      return;
    }
    try {
      const text = await file.text();
      const last = plan.milestones.reduce((mx, m) => (m.date > mx ? m.date : mx), schedule.deadline ?? schedule.startDate);
      const events = parseCalendarFile(file.name, text, schedule.startDate, addDays(last, 60));
      if (!events.length && !/BEGIN:VEVENT|,/i.test(text)) {
        setImportError('No events could be read. Use an .ics export from Google, Apple or Outlook, or a .csv with a “Start Date” column.');
        return;
      }
      onBusyCalendar({ fileName: file.name, events });
    } catch {
      setImportError('Could not read that file.');
    }
  };

  const upsertMilestone = (m: Milestone) => {
    const others = schedule.milestones.filter((x) => x.id !== m.id);
    onChange({ ...schedule, milestones: [...others, m] });
  };

  const download = () => {
    const ics = buildIcs(analysis.projectTitle, plan.milestones, schedule.deadline, new Date(), exportOpts, notes);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${analysis.projectTitle.replace(/[^\w\- ]+/g, '').trim() || 'project'} milestones.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onDownloaded();
  };

  const verdictText = (() => {
    if (plan.verdict === 'no-deadline') return 'No confirmed deadline yet, so this plan simply runs forward from the start date. Set a target date to check it fits.';
    const avail = `From start to handover takes ${plan.workDaysNeeded} working days (your work plus the client’s review time); ${plan.workDaysAvailable} are available before the deadline.`;
    if (plan.verdict === 'fits') return `Fits: ${avail} ${plan.slackDays} working day${plan.slackDays === 1 ? '' : 's'} to spare.`;
    if (plan.verdict === 'tight') return `Tight: ${avail} Only ${plan.slackDays} working day${plan.slackDays === 1 ? '' : 's'} to spare, so a late client review would push you past the deadline.`;
    return `Does not fit: ${avail} You would finish ${Math.abs(plan.slackDays ?? 0)} working day${Math.abs(plan.slackDays ?? 0) === 1 ? '' : 's'} late. Start by ${plan.latestStart ? fmt(plan.latestStart) : 'earlier'}, cut scope, or agree a later date with the client.`;
  })();

  return (
    <div className="space-y-7">
      <header className="flex items-start gap-3">
        <CalendarDays className="mt-0.5 h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
        <div>
          <h2 className="text-[15px] font-semibold text-[#1C1917]">Deadline planner</h2>
          <p className="mt-0.5 max-w-[62ch] text-xs leading-relaxed text-[#57534E]">
            Milestones from the deadline, the review rounds and your effort estimate. Move any date; export everything to Google,
            Apple or Outlook calendar as an .ics file. No sign-in, nothing stored on our server.
          </p>
        </div>
      </header>

      {/* Inputs */}
      <section aria-label="Plan settings" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs font-medium text-[#57534E]">
          Start date
          <input type="date" value={schedule.startDate} onChange={(e) => e.target.value && onChange({ ...schedule, startDate: e.target.value })} className={`${inputCls} mt-1 block w-full`} />
        </label>
        <div className="text-xs font-medium text-[#57534E]">
          <label htmlFor="sch-deadline">Deadline</label>{' '}
          {schedule.deadlineSource === 'client' ? (
            <span className="text-[#14532D]">(client: &ldquo;{schedule.deadlineQuote}&rdquo;)</span>
          ) : schedule.deadline ? (
            <span className="text-[#1E3A8A]">(set by you)</span>
          ) : (
            <span className="text-[#92400E]">
              ({deadlineItem?.status === 'unclear' ? `client said “${deadlineItem.quote ?? 'something vague'}”, no date` : 'not stated by the client'})
            </span>
          )}
          <div className="mt-1 flex items-center gap-2">
            <input
              id="sch-deadline"
              type="date"
              value={schedule.deadline ?? ''}
              onChange={(e) => onChange({ ...schedule, deadline: e.target.value || null, deadlineSource: e.target.value ? 'user' : null, deadlineQuote: null })}
              className={`${inputCls} block w-full`}
            />
          </div>
        </div>
        <label className="text-xs font-medium text-[#57534E]">
          Review rounds{' '}
          <span className={schedule.reviewRoundsSource === 'client' ? 'text-[#14532D]' : 'text-[#92400E]'}>
            ({schedule.reviewRoundsSource === 'client' ? 'client confirmed' : schedule.reviewRoundsSource === 'user' ? 'set by you' : 'assumed'})
          </span>
          <input type="number" min={0} max={10} value={schedule.reviewRounds} onChange={(e) => onChange({ ...schedule, reviewRounds: Math.max(0, Math.min(10, Number(e.target.value) || 0)), reviewRoundsSource: 'user' })} className={`${inputCls} mt-1 block w-full`} />
        </label>
        <label className="text-xs font-medium text-[#57534E]">
          Client review time per round (working days)
          <input type="number" min={0} max={20} value={schedule.clientReviewDays} onChange={(e) => onChange({ ...schedule, clientReviewDays: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })} className={`${inputCls} mt-1 block w-full`} />
        </label>
        <div className="text-xs font-medium text-[#57534E]">
          Effort
          <p className="mt-1.5 text-sm font-normal text-[#1C1917]">
            {usingEstimate ? (
              <>
                {t!.hoursHigh} h (top of your estimate) = {Math.ceil(t!.hoursHigh / Math.max(1, estimate!.hoursPerDay))} working days at {estimate!.hoursPerDay} h/day
              </>
            ) : (
              <>
                No estimate yet, so a 5-day placeholder is used.{' '}
                <button type="button" onClick={onOpenEstimate} className="text-[#1E3A8A] underline underline-offset-2 cursor-pointer">
                  Fill in the estimate
                </button>
              </>
            )}
          </p>
        </div>
        <label className="inline-flex items-center gap-2 self-end text-xs font-medium text-[#57534E]">
          <input type="checkbox" checked={schedule.workOnWeekends} onChange={(e) => onChange({ ...schedule, workOnWeekends: e.target.checked })} className="accent-[#1E3A8A]" />
          I work on weekends
        </label>
      </section>

      <p role="status" className={`border px-4 py-3 text-sm leading-relaxed ${VERDICT_STYLE[plan.verdict]}`}>
        {verdictText}
      </p>

      {/* Clash check against the freelancer's own calendar */}
      <section aria-labelledby="sch-clash" className="border border-[#E5DFD3] bg-[#FBF9F5] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-[60ch]">
            <h3 id="sch-clash" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1C1917]">
              <CalendarCheck className="h-4 w-4 text-[#1E3A8A]" aria-hidden="true" /> Check against your calendar
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#57534E]">
              Add an export of your own calendar (.ics from Google, Apple or Outlook, or .csv) to see which milestones land on busy days,
              including other clients&rsquo; deadlines. It is read in this browser tab only: never uploaded, never saved.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".ics,.ical,.ifb,.csv,text/calendar,text/csv"
              className="sr-only"
              aria-label="Choose your calendar file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importCalendar(f);
                e.target.value = '';
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className="border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:border-[#1E3A8A] cursor-pointer">
              {busyCalendar ? 'Use a different file' : 'Choose calendar file'}
            </button>
            {busyCalendar && (
              <button type="button" onClick={() => onBusyCalendar(null)} aria-label="Remove calendar file" className="p-1 text-[#57534E] hover:text-[#991B1B] cursor-pointer">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        {importError && (
          <p role="alert" className="mt-2 text-xs font-medium text-[#991B1B]">
            {importError}
          </p>
        )}
        {busyCalendar && (
          <p role="status" className={`mt-3 text-xs font-medium ${clashes.size ? 'text-[#92400E]' : 'text-[#14532D]'}`}>
            {busyCalendar.events.length} busy event{busyCalendar.events.length === 1 ? '' : 's'} read from {busyCalendar.fileName} in this period.{' '}
            {clashes.size === 0
              ? 'No milestone clashes with your calendar.'
              : `${clashes.size} milestone${clashes.size === 1 ? ' falls' : 's fall'} on a busy day; see the list below.`}
          </p>
        )}
      </section>

      {/* Milestones */}
      <section aria-labelledby="sch-ms">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="sch-ms" className="text-sm font-semibold text-[#1C1917]">Milestones</h3>
          {schedule.milestones.length > 0 && (
            <button type="button" onClick={() => onChange({ ...schedule, milestones: [] })} className="inline-flex items-center gap-1 text-xs text-[#57534E] hover:text-[#1C1917] cursor-pointer">
              <RotateCcw className="h-3 w-3" aria-hidden="true" /> Reset to the suggested plan
            </button>
          )}
        </div>
        <ol className="divide-y divide-[#E5DFD3] border-y border-[#E5DFD3]">
          {plan.milestones.map((m) => {
            const late = schedule.deadline && m.date > schedule.deadline;
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <input
                  aria-label={`Date for ${m.label}`}
                  type="date"
                  value={m.date}
                  onChange={(e) => e.target.value && upsertMilestone({ ...m, date: e.target.value, edited: true })}
                  className={`${inputCls} w-[150px] ${late ? 'border-[#991B1B] text-[#991B1B]' : ''}`}
                />
                <span className="min-w-0 flex-1 text-sm text-[#1C1917]">
                  {m.kind === 'custom' ? (
                    <input aria-label="Milestone name" value={m.label} onChange={(e) => upsertMilestone({ ...m, label: e.target.value.slice(0, 100) })} className="w-full border-0 bg-transparent p-0 text-sm focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]" />
                  ) : (
                    m.label
                  )}
                  {m.edited && m.kind !== 'custom' && <span className="ml-2 text-xs text-[#1E3A8A]">moved by you</span>}
                  {late && <span className="ml-2 text-xs font-medium text-[#991B1B]">after the deadline</span>}
                </span>
                <button
                  type="button"
                  onClick={() => setOpenNote(openNote === m.id ? null : m.id)}
                  aria-expanded={openNote === m.id}
                  className={`inline-flex items-center gap-1 text-xs hover:underline cursor-pointer ${notes[m.id] ? 'text-[#1C1917]' : 'text-[#57534E]'}`}
                >
                  <StickyNote className="h-3 w-3" aria-hidden="true" /> {notes[m.id] ? 'Note' : 'Add note'}
                </button>
                <a href={googleCalendarLink(analysis.projectTitle, m, notes[m.id])} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-[#1E3A8A] hover:underline">
                  Google Calendar <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                {(m.kind === 'custom' || m.edited) && (
                  <button
                    type="button"
                    aria-label={m.kind === 'custom' ? `Remove ${m.label}` : `Undo move of ${m.label}`}
                    onClick={() => onChange({ ...schedule, milestones: schedule.milestones.filter((x) => x.id !== m.id) })}
                    className="p-1 text-[#57534E] hover:text-[#991B1B] cursor-pointer"
                  >
                    {m.kind === 'custom' ? <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> : <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                )}
                {clashes.has(m.id) && (
                  <div className="basis-full pl-[162px] text-xs text-[#92400E]">
                    Clashes with{' '}
                    {clashes
                      .get(m.id)!
                      .slice(0, 2)
                      .map((b) => `“${b.title}”${b.time ? ` at ${b.time}` : ''}`)
                      .join(', ')}
                    {clashes.get(m.id)!.length > 2 ? ` and ${clashes.get(m.id)!.length - 2} more` : ''}.{' '}
                    {(() => {
                      const free = nextFreeDay(m.date, busy, schedule.workOnWeekends);
                      return (
                        <button type="button" onClick={() => upsertMilestone({ ...m, date: free, edited: true })} className="font-medium text-[#1E3A8A] underline underline-offset-2 cursor-pointer">
                          Move to {fmt(free)} (next free working day)
                        </button>
                      );
                    })()}
                  </div>
                )}
                {(openNote === m.id || notes[m.id]) && (
                  <div className="basis-full pl-[162px]">
                    {openNote === m.id ? (
                      <input
                        autoFocus
                        aria-label={`Note for ${m.label}`}
                        placeholder="e.g. Share staging link + short walkthrough video"
                        value={notes[m.id] ?? ''}
                        onChange={(e) => setNote(m.id, e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && setOpenNote(null)}
                        className={`${inputCls} w-full text-xs`}
                      />
                    ) : (
                      <p className="text-xs text-[#57534E]">{notes[m.id]}</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {schedule.deadline && (
            <li className="flex flex-wrap items-center gap-3 py-2.5 text-sm font-medium text-[#1C1917]">
              <span className="w-[150px] font-mono text-xs">{fmt(schedule.deadline)}</span>
              <span>Client deadline{schedule.deadlineSource === 'client' ? ` (client: “${schedule.deadlineQuote}”)` : ' (set by you)'}</span>
            </li>
          )}
        </ol>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <input aria-label="New milestone name" placeholder="Add a milestone, e.g. Content received" value={custom.label} onChange={(e) => setCustom({ ...custom, label: e.target.value })} className={`${inputCls} min-w-[220px] flex-1`} />
          <input aria-label="New milestone date" type="date" value={custom.date} onChange={(e) => setCustom({ ...custom, date: e.target.value })} className={inputCls} />
          <button
            type="button"
            onClick={() => {
              if (!custom.label.trim() || !custom.date) return;
              upsertMilestone({ id: `ms-custom-${Date.now()}`, label: custom.label.trim().slice(0, 100), date: custom.date, kind: 'custom', edited: true });
              setCustom({ label: '', date: '' });
            }}
            className="inline-flex items-center gap-1 border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#1E3A8A] hover:border-[#1E3A8A] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add milestone
          </button>
        </div>
      </section>

      <section aria-labelledby="sch-export" className="border-t border-[#E5DFD3] pt-5">
        <h3 id="sch-export" className="text-sm font-semibold text-[#1C1917]">Calendar file settings</h3>
        <p className="mt-0.5 text-xs text-[#57534E]">Notes go into each event&rsquo;s description. The client deadline is always an all-day event.</p>
        <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-4">
          <fieldset className="text-xs font-medium text-[#57534E]">
            <legend>Event type</legend>
            <div className="mt-1 inline-flex border border-[#E5DFD3] bg-white">
              {[
                { v: false, l: 'All-day' },
                { v: true, l: 'Timed block' },
              ].map((o) => (
                <button
                  key={o.l}
                  type="button"
                  aria-pressed={exportOpts.timed === o.v}
                  onClick={() => setExport({ timed: o.v })}
                  className={`whitespace-nowrap px-3 py-1.5 text-xs cursor-pointer ${exportOpts.timed === o.v ? 'bg-[#1C1917] text-white' : 'text-[#1C1917]'}`}
                >
                  {o.l}
                </button>
              ))}
            </div>
          </fieldset>
          {exportOpts.timed && (
            <div className="flex gap-2">
              <label className="text-xs font-medium text-[#57534E]">
                Time
                <input type="time" value={exportOpts.time} onChange={(e) => e.target.value && setExport({ time: e.target.value })} className={`${inputCls} mt-1 block w-[110px]`} />
              </label>
              <label className="text-xs font-medium text-[#57534E]">
                Length
                <select value={exportOpts.durationMinutes} onChange={(e) => setExport({ durationMinutes: Number(e.target.value) })} className={`${inputCls} mt-1 block`}>
                  {[30, 60, 90, 120, 180, 240].map((n) => (
                    <option key={n} value={n}>
                      {n < 60 ? `${n} min` : `${n / 60} h`}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <label className="text-xs font-medium text-[#57534E]">
            Reminder
            <select value={exportOpts.reminder} onChange={(e) => setExport({ reminder: e.target.value as typeof exportOpts.reminder })} className={`${inputCls} mt-1 block w-full`}>
              {REMINDER_OPTIONS.filter((o) => exportOpts.timed || o.value !== '1h').map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {exportOpts.reminder !== 'none' && (
            <label className="text-xs font-medium text-[#57534E]">
              Remind me for
              <select value={exportOpts.remindFor} onChange={(e) => setExport({ remindFor: e.target.value as 'key' | 'all' })} className={`${inputCls} mt-1 block w-full`}>
                <option value="key">Client-facing milestones</option>
                <option value="all">Every milestone</option>
              </select>
            </label>
          )}
        </div>
      </section>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => onCopy(scheduleAsText(plan, schedule))} className="border border-[#E5DFD3] bg-white px-4 py-2 text-sm font-medium text-[#1C1917] hover:border-[#1E3A8A] cursor-pointer">
          Copy plan as text
        </button>
        <button type="button" onClick={download} className="inline-flex items-center gap-1.5 bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172E6E] cursor-pointer">
          <Download className="h-4 w-4" aria-hidden="true" /> Download calendar file (.ics)
        </button>
      </div>
    </div>
  );
};
