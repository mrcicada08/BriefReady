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
    title: 'Short vague chat message',
    channel: 'Chat message',
    projectType: 'website',
    summary: 'Classic one-liner leaving out pages, features, content owner, and deadline.',
    text: 'Build a modern website quickly',
  },
  {
    id: 'studio-redesign-email',
    title: 'Partial redesign email with PII & vague terms',
    channel: 'Client email',
    projectType: 'redesign',
    summary: 'Names 3 pages and a tentative month, but includes contact PII and open-ended wording.',
    text: `Hi there,

We want to refresh our bakery's current site so it feels clean, modern, and easy to use on mobile. We definitely need to update the Home page, Menu page, and a Contact page with an inquiry form and embedded Google Map.

Ideally we want this live sometime next month ASAP because our summer catering season starts soon. We already have our logo and brand colors, though we haven't decided who is updating the menu photos yet. Let's also add online ordering or similar features if it's simple.

You can reach me at clara@hearthstonebakery.example or 415-555-0194 to get started!

Best,
Clara`,
  },
  {
    id: 'client-portal-spec',
    title: 'Detailed app request with subtle gaps',
    channel: 'Project email',
    projectType: 'app',
    summary: 'Contains clear deadlines and stack notes, while leaving review rounds, budget, and "etc." unsettled.',
    text: `Hello,

We need a lightweight web app for our 12-person architectural firm so clients can log in, view project milestones, download PDF drawings, and leave comments on each drawing.

Hard requirements:
- Must launch by June 15 for our summer client cohort.
- Built on our existing AWS account; our internal engineer Sam will supply the domain and staging credentials.
- Two user roles: Admin (our architects) and Client (view + comment only).

We want the interface to look minimal and professional, with email notifications, search, etc. Let us know what you think and how quickly we can kick off.`,
  },
];
