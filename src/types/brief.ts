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
