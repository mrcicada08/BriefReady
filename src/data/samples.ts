import type { ProjectType } from '../types/brief.ts';

export interface SampleRequest {
  id: string;
  title: string;
  channel: string;
  projectType: ProjectType;
  summary: string;
  text: string;
}

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: 'vague-modern-site',
    title: 'Short vague website chat',
    channel: 'Chat message',
    projectType: 'website',
    summary: 'The problem statement benchmark: leaves out pages, features, content owner, and deadline.',
    text: 'Build a modern website quickly',
  },
  {
    id: 'vlog-edit-with-pii',
    title: 'Vlog editing request with links & contact PII',
    channel: 'WhatsApp / Email',
    projectType: 'video',
    summary: 'Tests the Video checklist, vague terms ("engaging", "MrBeast style", "by Friday"), and link/email/phone masking while keeping budget intact.',
    text: `Hey! Can you edit my new vlog and make it engaging, MrBeast style? Nothing fancy, just tight pacing, subtitles, good music, etc.

Need it by Friday ASAP for our sponsor upload. Our budget is $400 for this edit. You can check our channel style at https://youtube.com/@northstarvlogs or reach me at maya@northstar.example or 415-555-0194 if you need the raw Drive folder!`,
  },
  {
    id: 'club-app-contradiction',
    title: 'College club app with conflicting dates',
    channel: 'Project email',
    projectType: 'app',
    summary: 'Tests explicit features alongside a timeline contradiction ("launch by March 15" vs. "deadline is flexible") and open-ended wording.',
    text: `Hi there,

We need a simple app for our college tech club so members can sign in with their student email, RSVP to workshops, and view the event schedule.

Key details:
- Two roles: Club Officers (create/edit events) and Members (RSVP and view schedule).
- Must launch by March 15 before our annual fest, though the deadline is flexible if we decide to add extra features.
- Our club secretary Priya will provide the club logo and event descriptions.

Please make it pop and feel intuitive, with push notifications, member badges, and more. Let us know what you think!`,
  },
];
