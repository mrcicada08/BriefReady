import type { ProjectType } from '../types/brief.ts';

/** Keyword guess at the project type, used only to suggest a switch. The user decides. */
export function detectProjectType(text: string): ProjectType | null {
  const t = text.toLowerCase();
  const score: Record<'website' | 'app' | 'video', number> = {
    video: (t.match(/\b(video|vlog|edit(ing)?|reels?|youtube|footage|shorts|tiktok|montage|thumbnail|podcast)\b/g) ?? []).length,
    app: (t.match(/\b(app|application|android|ios|iphone|play store|app store|mobile|flutter)\b/g) ?? []).length,
    website: (t.match(/\b(website|web ?site|landing page|webpage|web page|homepage|domain|wordpress|shopify|seo|site)\b/g) ?? []).length,
  };
  if (/\bweb app\b/.test(t)) score.app += 1;
  const best = (Object.entries(score) as [ProjectType, number][]).sort((a, b) => b[1] - a[1])[0];
  if (best[1] > 0) return best[0];
  return t.trim().length > 20 ? 'other' : null;
}
