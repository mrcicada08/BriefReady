import React, { useState } from 'react';
import { Calculator, Copy, FileText, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { BriefAnalysisResult, EstimateExtra, EstimateLine, EstimateState } from '../types/brief.ts';
import { compareBudget, createEstimate, estimateAsText, formatMoney, hasPrice, quotationHtml, refreshEstimate, suggestedBuffer, totals } from '../utils/estimate.ts';

/** Prints a self-contained HTML page through a hidden frame (the browser offers "Save as PDF"). */
function printHtml(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.srcdoc = html;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } finally {
      setTimeout(() => frame.remove(), 60_000);
    }
  };
  document.body.appendChild(frame);
}

interface EstimateTabProps {
  analysis: BriefAnalysisResult;
  estimate: EstimateState;
  onChange: (next: EstimateState) => void;
  onCopy: (text: string) => void;
}

const num = (v: string, min = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, n) : min;
};

const fieldCls = 'border border-[#E5DFD3] bg-white px-2 py-1.5 text-sm tabular-nums text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none';
const inputCls =
  'w-full border border-[#E5DFD3] bg-white px-2 py-1.5 text-sm tabular-nums text-[#1C1917] focus:border-[#1E3A8A] focus:outline-none';

const TONE: Record<string, string> = {
  ok: 'border-[#14532D]/30 bg-[#E7F4EC] text-[#14532D]',
  tight: 'border-[#92400E]/30 bg-[#FDF3D7] text-[#92400E]',
  short: 'border-[#991B1B]/30 bg-[#FDECEB] text-[#991B1B]',
  none: 'border-[#E5DFD3] bg-[#FBF9F5] text-[#1C1917]',
};

/** Round 3, improvement 1: the freelancer's own effort and cost estimate. */
export const EstimateTab: React.FC<EstimateTabProps> = ({ analysis, estimate, onChange, onCopy }) => {
  const [newLine, setNewLine] = useState({ label: '', quantity: '1', low: '', high: '' });
  const [showReasons, setShowReasons] = useState(false);
  const [newExtra, setNewExtra] = useState({ label: '', amount: '' });
  const fixed = estimate.pricing === 'fixed';
  const extras = estimate.extras ?? [];
  const setExtras = (next: EstimateExtra[]) => onChange({ ...estimate, extras: next });
  const t = totals(estimate);
  const cmp = compareBudget(analysis, estimate, t);
  const buffer = suggestedBuffer(analysis);
  const cur = estimate.currency;

  const setLine = (id: string, patch: Partial<EstimateLine>) =>
    onChange({ ...estimate, lines: estimate.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });

  const addLine = () => {
    const low = num(newLine.low);
    const high = Math.max(low, num(newLine.high || newLine.low));
    if (!newLine.label.trim() || high === 0) return;
    onChange({
      ...estimate,
      lines: [
        ...estimate.lines,
        { id: `est-user-${Date.now()}`, label: newLine.label.trim().slice(0, 120), origin: 'user', sourceQuote: null, quantity: num(newLine.quantity, 0) || 1, lowHours: low, highHours: high, basis: 'Added by you' },
      ],
    });
    setNewLine({ label: '', quantity: '1', low: '', high: '' });
  };

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Calculator className="mt-0.5 h-5 w-5 text-[#1E3A8A]" aria-hidden="true" />
          <div>
            <h2 className="text-[15px] font-semibold text-[#1C1917]">Effort and cost estimate</h2>
            <p className="mt-0.5 max-w-[60ch] text-xs leading-relaxed text-[#57534E]">
              Built from the confirmed scope. Every number here is <span className="font-semibold text-[#1C1917]">your estimate</span>,
              never the client&rsquo;s words: the ranges are starting suggestions for you to adjust, and open items add a buffer.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange(refreshEstimate(analysis, estimate))}
            className="inline-flex items-center gap-1.5 border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:border-[#1E3A8A] cursor-pointer"
            title="Add lines for scope confirmed since this estimate was made, e.g. by a client reply. Your edits are kept."
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Add newly confirmed scope
          </button>
          <button
            type="button"
            onClick={() => window.confirm('Replace the work items and allowances with fresh suggestions? Your rate, price, other costs and names are kept.') && onChange({ ...createEstimate(analysis), hourlyRate: estimate.hourlyRate, currency: estimate.currency, hoursPerDay: estimate.hoursPerDay, pricing: estimate.pricing, fixedPrice: estimate.fixedPrice, extras: estimate.extras, clientName: estimate.clientName, yourName: estimate.yourName })}
            className="border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
          >
            Start again
          </button>
        </div>
      </header>

      {/* Rate settings */}
      <fieldset className="text-xs font-medium text-[#57534E]">
        <legend>How you charge</legend>
        <div className="mt-1 inline-flex border border-[#E5DFD3] bg-white">
          {[
            { v: 'hourly', l: 'By the hour (a range)' },
            { v: 'fixed', l: 'One fixed price' },
          ].map((o) => (
            <button
              key={o.v}
              type="button"
              aria-pressed={(estimate.pricing ?? 'hourly') === o.v}
              onClick={() => onChange({ ...estimate, pricing: o.v as 'hourly' | 'fixed' })}
              className={`px-3 py-1.5 text-xs cursor-pointer ${(estimate.pricing ?? 'hourly') === o.v ? 'bg-[#1C1917] text-white' : 'text-[#1C1917]'}`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </fieldset>

      <section aria-label="Rate" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {fixed && (
          <label className="text-xs font-medium text-[#57534E]">
            Your fixed price ({cur})
            <input type="number" min={0} inputMode="decimal" value={estimate.fixedPrice || ''} placeholder="e.g. 30000" onChange={(e) => onChange({ ...estimate, fixedPrice: num(e.target.value) })} className={`${inputCls} mt-1`} />
          </label>
        )}
        <label className="text-xs font-medium text-[#57534E]">
          {fixed ? 'Your usual hourly rate (to check the price)' : 'Your hourly rate'}
          <div className="mt-1 flex">
            <select
              aria-label="Currency"
              value={cur}
              onChange={(e) => onChange({ ...estimate, currency: e.target.value })}
              className="border border-r-0 border-[#E5DFD3] bg-[#FBF9F5] px-2 text-sm"
            >
              {['₹', '$', '€', '£'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input type="number" min={0} inputMode="decimal" value={estimate.hourlyRate || ''} placeholder="e.g. 500" onChange={(e) => onChange({ ...estimate, hourlyRate: num(e.target.value) })} className={inputCls} />
          </div>
        </label>
        <label className="text-xs font-medium text-[#57534E]">
          Working hours per day
          <input type="number" min={1} max={16} value={estimate.hoursPerDay} onChange={(e) => onChange({ ...estimate, hoursPerDay: num(e.target.value, 1) })} className={`${inputCls} mt-1`} />
        </label>
        <div className="text-xs text-[#57534E]">
          Client&rsquo;s budget
          <p className="mt-1.5 text-sm text-[#1C1917]">
            {(() => {
              const item = analysis.auditItems.find((i) => i.checklistKey === 'budget');
              const conflict = (analysis.contradictions ?? []).find((c) => c.checklistKey === 'budget');
              if (conflict && item?.status !== 'confirmed' && item?.status !== 'resolved')
                return <span className="text-[#92400E]">Two figures: &ldquo;{conflict.quoteA}&rdquo; and &ldquo;{conflict.quoteB}&rdquo;</span>;
              if (item?.status === 'confirmed' && item.quote) return <>&ldquo;{item.quote}&rdquo;</>;
              if (item?.status === 'resolved' && item.resolutionText) return <>{item.resolutionText} (your note)</>;
              return <span className="text-[#57534E]">Not stated{item?.status === 'unclear' ? ' clearly' : ''}</span>;
            })()}
          </p>
        </div>
      </section>

      {/* Lines */}
      <section aria-labelledby="est-lines">
        <h3 id="est-lines" className="mb-2 text-sm font-semibold text-[#1C1917]">Work items</h3>
        {estimate.lines.length === 0 && (
          <p className="mb-3 border border-dashed border-[#E5DFD3] p-4 text-sm text-[#57534E]">
            No confirmed deliverables to price yet. Confirm the deliverable (or resolve it from a call or a client reply), then press
            &ldquo;Add newly confirmed scope&rdquo;, or add items yourself below.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E5DFD3] text-left text-[11px] font-medium uppercase tracking-wide text-[#57534E]">
                <th className="py-2 pr-2 font-medium">Item</th>
                <th className="w-16 py-2 pr-2 font-medium">Qty</th>
                <th className="w-20 py-2 pr-2 font-medium">Low h</th>
                <th className="w-20 py-2 pr-2 font-medium">High h</th>
                <th className="w-24 py-2 pr-2 font-medium" title="Leave empty to use your hourly rate">Rate/h</th>
                <th className="w-24 py-2 pr-2 text-right font-medium">Hours</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {estimate.lines.map((l) => (
                <tr key={l.id} className="border-b border-[#E5DFD3] align-top">
                  <td className="py-2 pr-2">
                    <input aria-label="Item" value={l.label} onChange={(e) => setLine(l.id, { label: e.target.value.slice(0, 120) })} className="w-full border-0 bg-transparent p-0 text-sm font-medium text-[#1C1917] focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]" />
                    <p className="mt-0.5 text-[11px] text-[#57534E]">{l.basis}</p>
                  </td>
                  <td className="py-2 pr-2"><input aria-label={`Quantity for ${l.label}`} type="number" min={0} value={l.quantity} onChange={(e) => setLine(l.id, { quantity: num(e.target.value) })} className={inputCls} /></td>
                  <td className="py-2 pr-2"><input aria-label={`Low hours for ${l.label}`} type="number" min={0} step={0.5} value={l.lowHours} onChange={(e) => setLine(l.id, { lowHours: num(e.target.value) })} className={inputCls} /></td>
                  <td className="py-2 pr-2"><input aria-label={`High hours for ${l.label}`} type="number" min={0} step={0.5} value={l.highHours} onChange={(e) => setLine(l.id, { highHours: num(e.target.value) })} className={inputCls} /></td>
                  <td className="py-2 pr-2">
                    <input
                      aria-label={`Rate for ${l.label} (empty = your hourly rate)`}
                      type="number"
                      min={0}
                      value={l.rate || ''}
                      placeholder={estimate.hourlyRate ? String(estimate.hourlyRate) : 'your rate'}
                      onChange={(e) => setLine(l.id, { rate: e.target.value === '' ? null : num(e.target.value) })}
                      className={inputCls}
                    />
                  </td>
                  <td className="py-2 pr-2 text-right font-mono text-xs tabular-nums text-[#1C1917]">
                    {+(l.quantity * l.lowHours).toFixed(1)}–{+(l.quantity * Math.max(l.lowHours, l.highHours)).toFixed(1)}
                  </td>
                  <td className="py-2 text-right">
                    <button type="button" aria-label={`Remove ${l.label}`} onClick={() => onChange({ ...estimate, lines: estimate.lines.filter((x) => x.id !== l.id) })} className="p-1 text-[#57534E] hover:text-[#991B1B] cursor-pointer">
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="align-top">
                <td className="py-2 pr-2"><input aria-label="New item" placeholder="Add an item, e.g. Logo refresh" value={newLine.label} onChange={(e) => setNewLine({ ...newLine, label: e.target.value })} className={inputCls} /></td>
                <td className="py-2 pr-2"><input aria-label="New item quantity" type="number" min={0} value={newLine.quantity} onChange={(e) => setNewLine({ ...newLine, quantity: e.target.value })} className={inputCls} /></td>
                <td className="py-2 pr-2"><input aria-label="New item low hours" type="number" min={0} step={0.5} value={newLine.low} onChange={(e) => setNewLine({ ...newLine, low: e.target.value })} className={inputCls} /></td>
                <td className="py-2 pr-2"><input aria-label="New item high hours" type="number" min={0} step={0.5} value={newLine.high} onChange={(e) => setNewLine({ ...newLine, high: e.target.value })} className={inputCls} /></td>
                <td />
                <td colSpan={2} className="py-2 text-right">
                  <button type="button" onClick={addLine} className="inline-flex items-center gap-1 border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E3A8A] hover:border-[#1E3A8A] cursor-pointer">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add item
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Allowances */}
      <section aria-labelledby="est-allow" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <h3 id="est-allow" className="sr-only">Allowances</h3>
        <label className="text-xs font-medium text-[#57534E]">
          Review rounds{' '}
          <span className={estimate.reviewRoundsSource === 'client' ? 'text-[#14532D]' : 'text-[#92400E]'}>
            ({estimate.reviewRoundsSource === 'client' ? 'client confirmed' : 'your assumption, not confirmed by the client'})
          </span>
          <div className="mt-1 flex items-center gap-2">
            <input type="number" min={0} max={10} value={estimate.reviewRounds} onChange={(e) => onChange({ ...estimate, reviewRounds: num(e.target.value), reviewRoundsSource: 'assumed' })} className={`${inputCls} w-16`} />
            <span>×</span>
            <input aria-label="Percent of build hours per review round" type="number" min={0} max={50} value={estimate.reviewPercent} onChange={(e) => onChange({ ...estimate, reviewPercent: num(e.target.value) })} className={`${inputCls} w-16`} />
            <span>% of build each</span>
          </div>
        </label>
        <label className="text-xs font-medium text-[#57534E]">
          Communication, setup and handover
          <div className="mt-1 flex items-center gap-2">
            <input type="number" min={0} max={50} value={estimate.overheadPercent} onChange={(e) => onChange({ ...estimate, overheadPercent: num(e.target.value) })} className={`${inputCls} w-16`} />
            <span>% of build</span>
          </div>
        </label>
        <div className="text-xs font-medium text-[#57534E]">
          <label htmlFor="est-buffer">Buffer for open items</label>
          <div className="mt-1 flex items-center gap-2">
            <input id="est-buffer" type="number" min={0} max={100} value={estimate.bufferPercent} onChange={(e) => onChange({ ...estimate, bufferPercent: num(e.target.value), bufferEdited: true })} className={`${inputCls} w-16`} />
            <span>%</span>
            {estimate.bufferPercent !== buffer.percent && (
              <button type="button" onClick={() => onChange({ ...estimate, bufferPercent: buffer.percent, bufferEdited: false })} className="text-[#1E3A8A] hover:underline cursor-pointer">
                use suggested {buffer.percent}%
              </button>
            )}
          </div>
          {buffer.reasons.length > 0 && (
            <button type="button" onClick={() => setShowReasons((v) => !v)} className="mt-1 text-[11px] font-normal text-[#57534E] underline underline-offset-2 cursor-pointer">
              {showReasons ? 'Hide' : 'Why'} {buffer.percent}%?
            </button>
          )}
          {showReasons && (
            <ul className="mt-1 list-disc pl-4 text-[11px] font-normal text-[#57534E]">
              {buffer.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Other costs */}
      <section aria-labelledby="est-extras">
        <h3 id="est-extras" className="text-sm font-semibold text-[#1C1917]">Other costs</h3>
        <p className="mt-0.5 text-xs text-[#57534E]">Fixed costs you pass on, such as hosting, a domain, software or stock photos. Added to both ends of the quote.</p>
        <ul className="mt-2 divide-y divide-[#E5DFD3] border-y border-[#E5DFD3]">
          {extras.map((x) => (
            <li key={x.id} className="flex items-center gap-2 py-2">
              <input aria-label="Cost name" value={x.label} onChange={(e) => setExtras(extras.map((y) => (y.id === x.id ? { ...y, label: e.target.value.slice(0, 80) } : y)))} className={`${fieldCls} min-w-0 flex-1`} />
              <span className="text-xs text-[#57534E]">{cur}</span>
              <input aria-label={`Amount for ${x.label}`} type="number" min={0} value={x.amount || ''} onChange={(e) => setExtras(extras.map((y) => (y.id === x.id ? { ...y, amount: num(e.target.value) } : y)))} className={`${fieldCls} w-28 shrink-0`} />
              <button type="button" aria-label={`Remove ${x.label}`} onClick={() => setExtras(extras.filter((y) => y.id !== x.id))} className="p-1 text-[#57534E] hover:text-[#991B1B] cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
          <li className="flex items-center gap-2 py-2">
            <input aria-label="New cost name" placeholder="e.g. Hosting, 1 year" value={newExtra.label} onChange={(e) => setNewExtra({ ...newExtra, label: e.target.value })} className={`${fieldCls} min-w-0 flex-1`} />
            <span className="text-xs text-[#57534E]">{cur}</span>
            <input aria-label="New cost amount" type="number" min={0} value={newExtra.amount} onChange={(e) => setNewExtra({ ...newExtra, amount: e.target.value })} className={`${fieldCls} w-28 shrink-0`} />
            <button
              type="button"
              onClick={() => {
                const amount = num(newExtra.amount);
                if (!newExtra.label.trim() || !amount) return;
                setExtras([...extras, { id: `extra-${Date.now()}`, label: newExtra.label.trim().slice(0, 80), amount }]);
                setNewExtra({ label: '', amount: '' });
              }}
              className="inline-flex items-center gap-1 border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1E3A8A] hover:border-[#1E3A8A] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add cost
            </button>
          </li>
        </ul>
      </section>

      {/* Totals */}
      <section aria-labelledby="est-total" className="border border-[#E5DFD3] bg-[#FBF9F5] p-5">
        <h3 id="est-total" className="text-xs font-medium text-[#57534E]">Your estimate</h3>
        <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#1C1917]">
              {t.hoursLow}–{t.hoursHigh} h
            </p>
            <p className="text-xs text-[#57534E]">build {t.buildLow}–{t.buildHigh} h + reviews, handover and buffer</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#1C1917]">
              {t.daysLow}–{t.daysHigh} days
            </p>
            <p className="text-xs text-[#57534E]">working days at {estimate.hoursPerDay} h/day</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#1C1917]">
              {!hasPrice(estimate) ? '—' : fixed ? formatMoney(t.costHigh, cur) : `${formatMoney(t.costLow, cur)}–${formatMoney(t.costHigh, cur)}`}
            </p>
            <p className="text-xs text-[#57534E]">
              {!hasPrice(estimate)
                ? fixed
                  ? 'add your fixed price'
                  : 'add your hourly rate'
                : fixed
                  ? `fixed price${t.extrasTotal ? ` + ${formatMoney(t.extrasTotal, cur)} other costs` : ''}`
                  : `${estimate.hourlyRate ? `at ${formatMoney(estimate.hourlyRate, cur)}/hour` : 'at your item rates'}${t.extrasTotal ? `, incl. ${formatMoney(t.extrasTotal, cur)} other costs` : ''}`}
            </p>
          </div>
        </div>

        {hasPrice(estimate) && (
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 border-t border-[#E5DFD3] pt-3 text-xs sm:grid-cols-4">
            {fixed ? (
              <>
                <div>
                  <dt className="text-[#57534E]">Works out to</dt>
                  <dd className="font-mono tabular-nums text-[#1C1917]">
                    {formatMoney(t.effectiveRateLow ?? 0, cur)}–{formatMoney(t.effectiveRateHigh ?? 0, cur)}/h
                  </dd>
                </div>
                {estimate.hourlyRate > 0 && (
                  <div className="col-span-2 sm:col-span-3">
                    <dt className="text-[#57534E]">Compared with your usual rate</dt>
                    <dd className={(t.effectiveRateLow ?? 0) < estimate.hourlyRate ? 'text-[#92400E]' : 'text-[#14532D]'}>
                      {(t.effectiveRateLow ?? 0) < estimate.hourlyRate
                        ? `If the work takes the high end (${t.hoursHigh} h), you earn less than your ${formatMoney(estimate.hourlyRate, cur)}/h. Hourly, the high end would be ${formatMoney(Math.round(t.hoursHigh * estimate.hourlyRate), cur)}.`
                        : `Covers your ${formatMoney(estimate.hourlyRate, cur)}/h even at the high end of your estimate.`}
                    </dd>
                  </div>
                )}
              </>
            ) : (
              <>
                <div>
                  <dt className="text-[#57534E]">Work items</dt>
                  <dd className="font-mono tabular-nums text-[#1C1917]">{formatMoney(t.labourLow, cur)}–{formatMoney(t.labourHigh, cur)}</dd>
                </div>
                <div>
                  <dt className="text-[#57534E]">Reviews and handover</dt>
                  <dd className="font-mono tabular-nums text-[#1C1917]">
                    {formatMoney(t.reviewCostLow + t.overheadCostLow, cur)}–{formatMoney(t.reviewCostHigh + t.overheadCostHigh, cur)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#57534E]">Contingency</dt>
                  <dd className="font-mono tabular-nums text-[#1C1917]">up to {formatMoney(t.contingencyCost, cur)}</dd>
                </div>
                <div>
                  <dt className="text-[#57534E]">Other costs</dt>
                  <dd className="font-mono tabular-nums text-[#1C1917]">{formatMoney(t.extrasTotal, cur)}</dd>
                </div>
              </>
            )}
          </dl>
        )}
        <p role="status" className={`mt-4 border px-3 py-2.5 text-sm leading-relaxed ${TONE[cmp.tone]}`}>
          {cmp.message}
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E5DFD3] pt-4 sm:grid-cols-2">
          <label className="text-xs font-medium text-[#57534E]">
            Client name on the quotation (optional)
            <input value={estimate.clientName ?? ''} onChange={(e) => onChange({ ...estimate, clientName: e.target.value.slice(0, 80) })} className={`${inputCls} mt-1`} />
          </label>
          <label className="text-xs font-medium text-[#57534E]">
            Your name or business (optional)
            <input value={estimate.yourName ?? ''} onChange={(e) => onChange({ ...estimate, yourName: e.target.value.slice(0, 80) })} className={`${inputCls} mt-1`} />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={!hasPrice(estimate)}
            title={hasPrice(estimate) ? 'Opens your browser’s print window; choose “Save as PDF”.' : 'Add your rate or fixed price first.'}
            onClick={() => printHtml(quotationHtml(analysis, estimate))}
            className="inline-flex items-center gap-1.5 border border-[#E5DFD3] bg-white px-4 py-2 text-sm font-medium text-[#1C1917] hover:border-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <FileText className="h-4 w-4" aria-hidden="true" /> Quotation as PDF
          </button>
          <button
            type="button"
            onClick={() => onCopy(estimateAsText(analysis, estimate))}
            className="inline-flex items-center gap-1.5 bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172E6E] cursor-pointer"
          >
            <Copy className="h-4 w-4" aria-hidden="true" /> Copy estimate for a quote
          </button>
        </div>
      </section>
    </div>
  );
};
