import { describe, expect, it } from 'vitest';
import { detectProjectType } from '../src/utils/projectType.ts';

describe('project type hint', () => {
  it('suggests a type from the wording', () => {
    expect(detectProjectType('edit my vlog for youtube')).toBe('video');
    expect(detectProjectType('android app for our club')).toBe('app');
    expect(detectProjectType('need a website for my gym')).toBe('website');
    expect(detectProjectType('Need a logo for my bakery, budget $100.')).toBe('other');
    expect(detectProjectType('hi')).toBeNull();
  });
});
