export interface VagueTermRule {
  pattern: RegExp;
  label: string;
  reason: string;
  suggestedQuestion: string;
}

/**
 * Curated ~50-term freelance ambiguity dictionary drawn from Round 1 research,
 * real freelancer posts, and IEEE 29148 requirements ambiguity guidelines.
 */
export const FREELANCE_VAGUE_TERM_RULES: VagueTermRule[] = [
  // Visual & aesthetic subjectivity
  {
    pattern: /\bmodern\b/gi,
    label: 'modern',
    reason: 'modern: no visual style reference given; subjective aesthetic',
    suggestedQuestion: 'Could you share 2–3 reference examples that represent the "modern" look you have in mind?',
  },
  {
    pattern: /\bmake it pop\b/gi,
    label: 'make it pop',
    reason: 'make it pop: subjective design phrase; could mean color, typography, motion, or layout',
    suggestedQuestion: 'When you say "make it pop," are you picturing bolder colors, motion/animations, or a specific reference style?',
  },
  {
    pattern: /\bnothing fancy\b/gi,
    label: 'nothing fancy',
    reason: 'nothing fancy: hides exact scope boundaries and quality expectations',
    suggestedQuestion: 'What exact elements must be included versus left out when you say "nothing fancy"?',
  },
  {
    pattern: /\bclean\b/gi,
    label: 'clean',
    reason: 'clean: subjective visual adjective without layout or brand references',
    suggestedQuestion: 'Do you have 1–2 examples of the "clean" layout style you want to match?',
  },
  {
    pattern: /\bsleek\b/gi,
    label: 'sleek',
    reason: 'sleek: subjective aesthetic term requiring visual examples',
    suggestedQuestion: 'Can you share reference examples showing what "sleek" looks like to you?',
  },
  {
    pattern: /\bnice\b/gi,
    label: 'nice',
    reason: 'nice: unmeasurable aesthetic expectation; clarify concrete visual direction',
    suggestedQuestion: 'Are there existing brand guidelines or visual examples you want me to follow?',
  },
  {
    pattern: /\bfresh\b/gi,
    label: 'fresh',
    reason: 'fresh: vague visual direction; clarify what should change versus stay',
    suggestedQuestion: 'What specific elements feel outdated today and need a "fresh" look?',
  },
  {
    pattern: /\bminimalist\b|\bminimal\b/gi,
    label: 'minimal',
    reason: 'minimal: could refer to visual styling or reduced feature scope',
    suggestedQuestion: 'Does "minimal" refer to visual design style, fewer pages/features, or both?',
  },
  {
    pattern: /\bprofessional\b/gi,
    label: 'professional',
    reason: 'professional: subjective tone; clarify audience and reference examples',
    suggestedQuestion: 'Who is your target audience, and which competitors or brands capture the professional tone you want?',
  },
  {
    pattern: /\bpolished\b/gi,
    label: 'polished',
    reason: 'polished: undefined quality bar; clarify animations, copy, or asset expectations',
    suggestedQuestion: 'What specific finishing touches (custom graphics, copy editing, animations) matter most for a polished result?',
  },
  {
    pattern: /\bpremium\b/gi,
    label: 'premium',
    reason: 'premium: implies high-effort custom work without defining scope or budget',
    suggestedQuestion: 'Which specific custom touches or visual references define "premium" for this project?',
  },
  {
    pattern: /\beye[- ]catching\b/gi,
    label: 'eye-catching',
    reason: 'eye-catching: subjective visual goal; ask for concrete references',
    suggestedQuestion: 'Could you link 1–2 examples of the eye-catching look or thumbnails you like?',
  },
  {
    pattern: /\bhigh[- ]quality\b|\btop[- ]notch\b/gi,
    label: 'high quality',
    reason: 'high quality: subjective standard without concrete acceptance criteria',
    suggestedQuestion: 'What measurable standards or deliverables define "high quality" for sign-off?',
  },
  {
    pattern: /\bgood pacing\b|\bengaging\b/gi,
    label: 'engaging',
    reason: 'engaging: subjective editing/content goal; clarify style and reference videos',
    suggestedQuestion: 'Can you share 1–2 reference videos that match the exact pacing and energy you want?',
  },
  {
    pattern: /\bmrbeast style\b|\bviral\b/gi,
    label: 'viral / creator style',
    reason: 'creator/viral style: implies heavy effects, SFX, and motion graphics without explicit scope',
    suggestedQuestion: 'Which specific editing techniques (fast cuts, animated captions, SFX, custom graphics) do you expect included?',
  },
  {
    pattern: /\bsomething like\b|\bsimilar to\b/gi,
    label: 'something like',
    reason: 'approximate comparison; clarify which exact features to borrow versus omit',
    suggestedQuestion: 'Which exact elements from your reference should we include, and what can we skip?',
  },

  // Timeline & urgency ambiguity
  {
    pattern: /\bquickly\b|\bquick\b/gi,
    label: 'quickly',
    reason: 'quickly: no calendar date given; ask for a concrete deadline',
    suggestedQuestion: 'What specific calendar date do you need this delivered by?',
  },
  {
    pattern: /\basap\b|\bas soon as possible\b/gi,
    label: 'ASAP',
    reason: 'ASAP: no date given; ask for a concrete deadline and turnaround window',
    suggestedQuestion: 'What is your hard calendar deadline, and when can you provide all required inputs?',
  },
  {
    pattern: /\bby (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
    label: 'ambiguous weekday',
    reason: 'weekday without date: could mean this week or next week; confirm exact calendar date',
    suggestedQuestion: 'Just to be sure on the calendar date, did you mean this coming week or next week?',
  },
  {
    pattern: /\bsoon\b/gi,
    label: 'soon',
    reason: 'soon: unquantified timeframe; clarify target date',
    suggestedQuestion: 'Which target launch date or week are you aiming for?',
  },
  {
    pattern: /\burgent\b/gi,
    label: 'urgent',
    reason: 'urgent: signals rush expectations without stating exact deadline or rush fee terms',
    suggestedQuestion: 'What exact date and time is the hard deadline for this urgent request?',
  },
  {
    pattern: /\bfast\b/gi,
    label: 'fast',
    reason: 'fast: could mean delivery turnaround or technical performance target',
    suggestedQuestion: 'When you mention "fast," do you mean a tight delivery date, page/app performance targets, or both?',
  },
  {
    pattern: /\bwhenever\b|\bno rush\b/gi,
    label: 'no rush / whenever',
    reason: 'open-ended timeline; projects without milestones often stall on feedback',
    suggestedQuestion: 'Even without a rush deadline, what target delivery window works best for you?',
  },
  {
    pattern: /\bflexible\b/gi,
    label: 'flexible',
    reason: 'flexible: leaves schedule, scope, or architecture boundaries undefined',
    suggestedQuestion: 'What are the firm boundaries versus the truly flexible parts of the scope or timeline?',
  },

  // Scope minimizers & open-ended lists
  {
    pattern: /\bsimple\b/gi,
    label: 'simple',
    reason: 'simple: hides page count, roles, and feature list; ask for concrete scope',
    suggestedQuestion: 'What exact pages, screens, or features are included in this "simple" first version?',
  },
  {
    pattern: /\bcan you just\b|\bjust make\b|\bjust add\b/gi,
    label: 'just / minimizer',
    reason: 'minimizing phrase ("just"): often hides substantial design, copy, or engineering work',
    suggestedQuestion: 'Can you walk through the exact deliverables and edge cases expected for this item?',
  },
  {
    pattern: /\bsmall tweak\b|\bquick fix\b/gi,
    label: 'small tweak / quick fix',
    reason: 'subjective effort estimate from client; verify exact change scope before quoting',
    suggestedQuestion: 'Can you list the exact changes needed so we can confirm scope and turnaround?',
  },
  {
    pattern: /\bbasic\b/gi,
    label: 'basic',
    reason: 'basic: undefined baseline; list exact included and excluded items',
    suggestedQuestion: 'Which concrete features make up the "basic" version you need for launch?',
  },
  {
    pattern: /\bstandard\b|\btypical\b/gi,
    label: 'standard / typical',
    reason: 'assumed baseline; different clients expect very different deliverables as "standard"',
    suggestedQuestion: 'Could you list the exact items you expect included rather than leaving them as "standard"?',
  },
  {
    pattern: /\betc\.?(?=\s|$|[),;])/gi,
    label: 'etc.',
    reason: 'etc.: open-ended scope loophole; enumerate every required item',
    suggestedQuestion: 'Could you list every item covered by "etc." so nothing is overlooked in the quote?',
  },
  {
    pattern: /\band more\b|\band stuff\b|\band so on\b/gi,
    label: 'and more / and stuff',
    reason: 'open-ended phrase that invites unbounded scope creep',
    suggestedQuestion: 'What exact additional features did you have in mind under "and more"?',
  },
  {
    pattern: /\bsimilar features\b|\bother features\b/gi,
    label: 'similar features',
    reason: 'undefined feature bucket; list every required capability explicitly',
    suggestedQuestion: 'Which exact features should be included in this release versus saved for later?',
  },
  {
    pattern: /\bseveral\b|\bvarious\b|\ba few\b|\bsome\b(?=\s+(?:pages|screens|videos|revisions|features|changes|sections|posts|clips))/gi,
    label: 'indefinite quantity',
    reason: 'indefinite quantity; confirm exact counts before pricing',
    suggestedQuestion: 'Roughly how many exact items (pages, screens, clips, or sections) should we scope for?',
  },

  // UX, technical & commercial vagueness
  {
    pattern: /\buser[- ]friendly\b/gi,
    label: 'user-friendly',
    reason: 'user-friendly: unmeasurable UX term; define target users and key flows',
    suggestedQuestion: 'Who are the primary users, and which 2–3 actions should be easiest for them?',
  },
  {
    pattern: /\bintuitive\b/gi,
    label: 'intuitive',
    reason: 'intuitive: subjective UX goal without concrete user flows or wireframes',
    suggestedQuestion: 'Do you have wireframes or example apps that show the flow you consider intuitive?',
  },
  {
    pattern: /\bseamless\b|\bsmooth\b/gi,
    label: 'seamless / smooth',
    reason: 'unmeasurable quality adjective; clarify integrations or transitions expected',
    suggestedQuestion: 'Which specific integrations, transitions, or handoffs need special attention?',
  },
  {
    pattern: /\beasy to use\b|\beasy\b/gi,
    label: 'easy',
    reason: 'easy: subjective usability or effort term; specify concrete workflows',
    suggestedQuestion: 'What specific workflow needs to be simplified, and for which user role?',
  },
  {
    pattern: /\bscalable\b|\brobust\b/gi,
    label: 'scalable / robust',
    reason: 'unbounded technical requirement; clarify expected user volume or growth horizon',
    suggestedQuestion: 'What user traffic, data volume, or future expansion do we need to plan for in v1?',
  },
  {
    pattern: /\blightweight\b/gi,
    label: 'lightweight',
    reason: 'lightweight: could mean minimal features, fast load times, or low hosting cost',
    suggestedQuestion: 'Does "lightweight" mean keeping features minimal for v1, low hosting overhead, or strict speed targets?',
  },
  {
    pattern: /\baffordable\b|\bcheap\b|\breasonable\b|\bbudget[- ]friendly\b/gi,
    label: 'unquantified budget',
    reason: 'no price range given; ask for an explicit budget figure',
    suggestedQuestion: 'What concrete budget range are you targeting so we can right-size the scope?',
  },
];
