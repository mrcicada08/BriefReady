export type ProjectType = 'website' | 'app' | 'video' | 'other';

/** 'resolved' = the user typed the client's answer; never counted as the client's own words. */
export type RequirementStatus = 'confirmed' | 'unclear' | 'missing' | 'resolved';

export type RequirementCategory =
  | 'deliverable'
  | 'feature'
  | 'constraint'
  | 'date'
  | 'responsibility'
  | 'decision';

export type OriginTag = 'client' | 'user' | 'tool';

export type QuestionPriority = 'high' | 'medium' | 'low';

export interface TextSpan {
  start: number;
  end: number;
}

export type BriefFieldKey =
  | 'deliverableSummary'
  | 'pagesOrScreens'
  | 'confirmedFeatures'
  | 'visualStyle'
  | 'contentOwnership'
  | 'timeline'
  | 'budget'
  | 'reviewRounds'
  | 'constraints'
  | 'definitionOfDone';

export interface AuditItem {
  id: string;
  checklistKey: string | null;
  briefFieldKey: BriefFieldKey | null;
  category: RequirementCategory;
  label: string;
  summary: string;
  status: RequirementStatus;
  origin: OriginTag;
  quote: string | null;
  quoteSpan: TextSpan | null;
  reason: string | null;
  verificationNote: string | null;
  resolutionText: string | null;
  /** Who found the evidence: the language model, or a deterministic rule. */
  evidenceSource?: 'model' | 'rule' | null;
  /** Where the quote comes from: the original request (null/undefined) or a client reply id. */
  quoteSource?: string | null;
}

export interface VagueTermFlag {
  id: string;
  term: string;
  quote: string;
  reason: string;
  suggestedQuestion?: string;
  span: TextSpan | null;
  origin: 'tool';
  /** Checklist keys this vague wording leaves unsettled. */
  affects?: string[];
  /** The original request (null/undefined) or a client reply id. */
  source?: string | null;
}

export interface ContradictionItem {
  id: string;
  topic: string;
  quoteA: string;
  spanA: TextSpan | null;
  quoteB: string;
  spanB: TextSpan | null;
  reason: string;
  origin: 'tool';
  checklistKey?: string | null;
  /** Where quoteA / quoteB come from: the original request (null/undefined) or a reply id. */
  sourceA?: string | null;
  sourceB?: string | null;
  /** Set when a later client reply settled this conflict: the reply's quote and id. */
  settledByReply?: { quote: string; source: string } | null;
}

export interface DraftBriefField {
  key: BriefFieldKey;
  label: string;
  value: string;
  isTbc: boolean;
  origin: OriginTag;
  sourceQuote: string | null;
}

export interface DeliverableChecklistItem {
  id: string;
  text: string;
  checked: boolean;
  origin: 'client' | 'user';
  sourceQuote: string | null;
}

export interface ClientQuestion {
  id: string;
  question: string;
  priority: QuestionPriority;
  reason: string;
  included: boolean;
  origin: 'tool' | 'user';
  /** The checklist item this question resolves (null for custom questions). */
  checklistKey?: string | null;
}

/** A client reply added in follow-up mode. */
export interface ClientReply {
  id: string;
  /** 1-based number shown to the user ("Client reply 1"). */
  number: number;
  text: string;
  receivedAt: string;
  analysisMode: 'ai' | 'fallback';
  fallbackNotice: string | null;
  injectionSpans: TextSpan[];
  /** What the reply settled. */
  outcome: { confirmed: string[]; unclear: string[]; conflicts: string[] };
}

export interface VerificationStats {
  modelItems: number;
  quotesRejected: number;
  summariesRewritten: number;
  downgraded: number;
  wordListAdded: number;
  ruleEvidence: number;
}

export interface BriefAnalysisResult {
  projectType: ProjectType;
  projectTitle: string;
  originalRequest: string;
  analyzedAt: string;
  analysisMode: 'ai' | 'fallback';
  fallbackNotice: string | null;
  auditItems: AuditItem[];
  vagueTerms: VagueTermFlag[];
  contradictions: ContradictionItem[];
  briefFields: DraftBriefField[];
  deliverablesChecklist: DeliverableChecklistItem[];
  clientQuestions: ClientQuestion[];
  /** Text that reads like instructions to an AI tool. Never treated as requirements. */
  injectionSpans?: TextSpan[];
  /** Plain-language notices for the user (e.g. an injection warning). */
  notices?: string[];
  modelName?: string | null;
  verification?: VerificationStats;
  /** Follow-up mode: client replies, oldest first. */
  replies?: ClientReply[];
  /** Freelancer's own estimate (never the client's words). Browser-only state. */
  estimate?: EstimateState;
  /** Freelancer's schedule. Browser-only state. */
  schedule?: ScheduleState;
}

// ---------------------------------------------------------------------------
// Follow-up mode API

export interface FollowUpItemInput {
  checklistKey: string;
  label: string;
  status: RequirementStatus;
  quote: string | null;
  summary: string;
}

export interface FollowUpQuestionInput {
  checklistKey: string | null;
  question: string;
}

export interface FollowUpRequest {
  projectType: ProjectType;
  replyText: string;
  items: FollowUpItemInput[];
  /** Questions that were sent, in the order they were numbered. */
  questions: FollowUpQuestionInput[];
  /** Conflicts found earlier that are not settled yet, so their questions keep the conflict wording. */
  openConflicts?: { checklistKey: string; quoteA: string; quoteB: string; reason: string }[];
}

export interface FollowUpUpdate {
  checklistKey: string;
  status: 'confirmed' | 'unclear';
  summary: string;
  quote: string;
  quoteSpan: TextSpan;
  reason: string | null;
  verificationNote: string | null;
  evidenceSource: 'model' | 'rule';
}

export interface FollowUpConflict {
  checklistKey: string;
  earlierQuote: string;
  replyQuote: string;
  replySpan: TextSpan;
  reason: string;
}

export interface FollowUpResult {
  analysisMode: 'ai' | 'fallback';
  fallbackNotice: string | null;
  modelName: string | null;
  replyText: string;
  updates: FollowUpUpdate[];
  conflicts: FollowUpConflict[];
  vagueTerms: VagueTermFlag[];
  injectionSpans: TextSpan[];
  notices: string[];
  /** Questions for whatever is still open after this reply. */
  clientQuestions: ClientQuestion[];
  verification: { modelItems: number; quotesRejected: number; downgraded: number; ruleEvidence: number };
}

// ---------------------------------------------------------------------------
// Estimator and schedule (browser-only)

export interface EstimateLine {
  id: string;
  label: string;
  /** Where the line came from: a confirmed client item, or added by the freelancer. */
  origin: 'client' | 'user';
  sourceQuote: string | null;
  quantity: number;
  lowHours: number;
  highHours: number;
  /** How the starting range was chosen, shown to the user. */
  basis: string;
  /** Your rate for this item, if it differs from your usual hourly rate (e.g. design vs development). */
  rate?: number | null;
}

/** A fixed cost passed on in the quote, e.g. hosting, a domain, software, stock photos. */
export interface EstimateExtra {
  id: string;
  label: string;
  amount: number;
}

export interface EstimateState {
  currency: string;
  hourlyRate: number;
  hoursPerDay: number;
  /** Extra % added on top for open (unclear/missing) items. */
  bufferPercent: number;
  bufferEdited: boolean;
  /** Review rounds priced in: from the client's words, or an assumption the freelancer can change. */
  reviewRounds: number;
  reviewRoundsSource: 'client' | 'assumed';
  /** Each review round adds this % of the build hours. */
  reviewPercent: number;
  /** Communication, setup and handover as a % of the build hours. */
  overheadPercent: number;
  lines: EstimateLine[];
  /** Fixed costs added to the quote (both ends of the range). */
  extras?: EstimateExtra[];
  /** Charge by the hour (a range) or quote one fixed price. */
  pricing?: 'hourly' | 'fixed';
  fixedPrice?: number;
  /** Shown on the printed quotation. */
  clientName?: string;
  yourName?: string;
}

export interface Milestone {
  id: string;
  label: string;
  date: string; // YYYY-MM-DD
  kind: 'start' | 'draft' | 'review' | 'handover' | 'custom';
  edited: boolean;
}

export interface ScheduleState {
  startDate: string; // YYYY-MM-DD
  deadline: string | null; // YYYY-MM-DD
  deadlineSource: 'client' | 'user' | null;
  deadlineQuote: string | null;
  reviewRounds: number;
  reviewRoundsSource: 'client' | 'user' | 'default';
  clientReviewDays: number;
  workOnWeekends: boolean;
  milestones: Milestone[];
  /** Your short notes per milestone id; exported into the calendar event. */
  notes?: Record<string, string>;
  /** How the .ics file is written. */
  calendarExport?: CalendarExportOptions;
}

export type ReminderChoice = 'none' | 'at-start' | '1h' | '1d' | '2d' | '1w';

export interface CalendarExportOptions {
  /** All-day events (default) or timed blocks at `time` for `durationMinutes`. */
  timed: boolean;
  time: string; // HH:MM, local (floating) time
  durationMinutes: number;
  reminder: ReminderChoice;
  /** Remind for client-facing milestones only (draft, reviews, handover, deadline) or for all of them. */
  remindFor: 'key' | 'all';
}

/** A busy period from your own calendar, imported only into this browser tab to check for clashes. */
export interface BusyEvent {
  title: string;
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD, inclusive
  allDay: boolean;
  time?: string;
  recurring: boolean;
}

export const MAX_REQUEST_CHARS = 8000;
export const MAX_CLIENT_QUESTIONS = 7;
export const TBC_LITERAL = 'To be confirmed';

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  website: 'Website',
  app: 'App',
  video: 'Video',
  other: 'Other',
};

export const ORIGIN_LABELS: Record<OriginTag, string> = {
  client: 'Client text',
  user: 'Added by you',
  tool: 'Tool suggestion',
};

export const CATEGORY_LABELS: Record<RequirementCategory, string> = {
  deliverable: 'Deliverable',
  feature: 'Feature',
  constraint: 'Constraint',
  date: 'Date / Timeline',
  responsibility: 'Responsibility',
  decision: 'Decision',
};
