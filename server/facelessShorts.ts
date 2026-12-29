/**
 * Visual language presets adapted from the Faceless Shorts skill.
 * These presets guide BlockStage's existing 3D scene and shot pipeline;
 * they do not replace the current Roblox-style scene editor or renderer.
 */
export type FacelessShortStyleId =
  | 'deep-dive'
  | 'night-file'
  | 'inside-out'
  | 'stick-story'
  | 'paper-atlas'
  | 'tall-tale';

export interface FacelessShortStyle {
  id: FacelessShortStyleId;
  name: string;
  summary: string;
  bestFor: string[];
  durationSeconds: [number, number];
  visualDirection: string;
  captionDirection: string;
  soundDirection: string;
}

export const FACELESS_SHORT_STYLES: FacelessShortStyle[] = [
  {
    id: 'deep-dive',
    name: 'Deep Dive 3D',
    summary: 'Cinematic 3D science and body explainers.',
    bestFor: ['what happens if', 'health', 'science', 'body facts'],
    durationSeconds: [30, 45],
    visualDirection: 'Sculpted 3D subjects, sunlit sets, x-ray cutaways, glowing anatomy details, camera journeys through microscopic environments, shallow depth of field.',
    captionDirection: 'Bold kinetic captions, 1-3 words per beat, highlight the spoken keyword.',
    soundDirection: 'Soft impacts, transitions and restrained cinematic tension; narration remains clear.',
  },
  {
    id: 'night-file',
    name: 'Night File 3D',
    summary: 'Dark 3D mystery and true-crime storytelling.',
    bestFor: ['mysteries', 'unexplained events', 'historical cases', 'true crime'],
    durationSeconds: [30, 45],
    visualDirection: 'Dark 3D locations, isolated practical light sources, faceless figures, red subject highlights, evidence boards and case-file inserts.',
    captionDirection: 'Minimal high-contrast captions with typewriter-style date and evidence callouts.',
    soundDirection: 'Low atmospheric beds, restrained risers and quiet transition effects.',
  },
  {
    id: 'inside-out',
    name: 'Inside Out',
    summary: 'Fast, clean 2D explainer visuals with x-ray cutaways.',
    bestFor: ['science explainers', 'body facts', 'simple what-if topics'],
    durationSeconds: [25, 40],
    visualDirection: 'Flat 2D hero subjects, clean silhouettes, simplified x-ray cutaways, bold graphic transitions and punchy compositions.',
    captionDirection: 'Large 1-3 word captions, one highlighted keyword at a time.',
    soundDirection: 'Light punchy transitions and subtle explanatory accents.',
  },
  {
    id: 'stick-story',
    name: 'Stick Story',
    summary: 'Step-based survival and practical scenario stories.',
    bestFor: ['survival scenarios', 'life hacks', 'what would you do', 'safety steps'],
    durationSeconds: [30, 45],
    visualDirection: 'Expressive stick figures with acting eyes, clear flat environments, day/night changes and numbered step cards.',
    captionDirection: 'Short readable step labels synchronized to each narration beat.',
    soundDirection: 'Clear soft cues for each step, with a stronger cue for reveals.',
  },
  {
    id: 'paper-atlas',
    name: 'Paper Atlas',
    summary: 'Historical stories told through cut-paper maps and figures.',
    bestFor: ['history', 'historical events', 'geography', 'how it happened'],
    durationSeconds: [30, 45],
    visualDirection: 'Layered parchment, cut-paper period figures, illustrated maps, crimson route lines and gold date ribbons.',
    captionDirection: 'Editorial date ribbons and concise location or event labels.',
    soundDirection: 'Paper movement, map transitions and restrained documentary ambience.',
  },
  {
    id: 'tall-tale',
    name: 'Tall Tale 3D',
    summary: 'Funny true stories in a stylized sunny 3D world.',
    bestFor: ['funny true stories', 'clever cons', 'loopholes', 'storytime'],
    durationSeconds: [40, 60],
    visualDirection: 'Flat 2D cartoon characters with large round heads and ink outlines placed in a sunny stylized 3D town; keep the camera moving.',
    captionDirection: 'Single-word punch captions timed to comedic beats.',
    soundDirection: 'Playful soft impacts, comedic pauses and light upbeat ambience.',
  },
];

export function getFacelessShortStyle(id: string): FacelessShortStyle | undefined {
  return FACELESS_SHORT_STYLES.find((style) => style.id === id);
}
