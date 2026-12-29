import {
  PipelineState,
  StyleBibleConfig,
} from '../types/studio';

export const STYLE_BIBLE_VARIATIONS: StyleBibleConfig[] = [
  {
    id: 'crisp_bright_toy',
    name: 'Crisp Bright Toy',
    warmth: 0.04,
    saturation: 1.15,
    dofStrength: 0.35,
    bloomGlow: 0.45,
    captionStyle: 'word_lower_mid',
  },
  {
    id: 'warm_sunset_pop',
    name: 'Warm Sunset Pop',
    warmth: 0.16,
    saturation: 1.24,
    dofStrength: 0.48,
    bloomGlow: 0.62,
    captionStyle: 'word_lower_mid',
  },
  {
    id: 'cool_frost_boost',
    name: 'Cool Frost Boost',
    warmth: -0.08,
    saturation: 1.12,
    dofStrength: 0.42,
    bloomGlow: 0.38,
    captionStyle: 'phrase_top',
  },
];

export const STAGE_META: Array<{
  stage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  title: string;
  short: string;
  description: string;
}> = [
  {
    stage: 1,
    title: 'Story & Beat Sheet',
    short: 'Beats',
    description: 'First-person spoken narration structured into Hook, Setup, Escalation, and Twist/Payoff.',
  },
  {
    stage: 2,
    title: 'Shot List & Storyboard',
    short: 'Shots',
    description: 'Variable shot types every cut with vertical safe framing and live 9:16 storyboard thumbnails.',
  },
  {
    stage: 3,
    title: 'Characters & Props Lineup',
    short: 'Cast',
    description: 'Inspect blocky Roblox outfits, 9 swappable face decals, and live pose animations per actor.',
  },
  {
    stage: 4,
    title: '3D Town Sets & Lighting',
    short: 'Sets',
    description: 'Camera-fly previews of each required unified-town set with Day / Snow / Interior toggles.',
  },
  {
    stage: 5,
    title: 'Hero Test Frames & Style Bible',
    short: 'Style',
    description: 'Real 9:16 test renders per set next to checklist and 3 Style Bible color/DOF variations.',
  },
  {
    stage: 6,
    title: 'Blocking Animatic & Retiming',
    short: 'Animatic',
    description: 'Live average & median shot duration telemetry, >2s & repeat-shot flags, single-shot loop & slider.',
  },
  {
    stage: 7,
    title: 'Scene-by-Scene Polish & FX',
    short: 'Animate',
    description: 'Animate 3-6 shots at a time with expression swaps, pause freezes, star bursts, puffs & shake.',
  },
  {
    stage: 8,
    title: 'Captions, Cues & 1080×1920 Export',
    short: 'Export',
    description: 'Toggle Style A/B captions, audition Grok TTS + cue markers, preview final video, and export.',
  },
];

export const INITIAL_PIPELINE_STATE: PipelineState = {
  premise: 'In this town, whatever happens to your twin across the ocean happens to you.',
  targetRuntime: 35,
  avgShotTarget: 1.4,
  autoMode: true,
  currentStage: 1,
  approvedStages: [],
  beats: [
    {
      beatNumber: 1,
      narrationLine: 'In this town, every secret you keep out loud turns into a real mouse.',
      whatWeSee: 'Marlin smiling in his starry blue bedroom while a tiny grey mouse peeks off his nightstand.',
      location: 'loc_bedroom',
      characters: 'Marlin, Secret Mouse',
      effectOrGag: 'Reveal tiny mouse on nightstand',
      beatType: 'effect',
    },
    {
      beatNumber: 2,
      narrationLine: 'Small white lies make tiny harmless mice nobody notices.',
      whatWeSee: 'Snowy town sidewalk: neighbor whispers while a tiny mouse scurries past their sneakers.',
      location: 'loc_snow_town',
      characters: 'Blond Sweater Kid, Secret Mouse',
      effectOrGag: 'Tiny mouse by giant boots',
      beatType: 'scale_gag',
    },
    {
      beatNumber: 3,
      narrationLine: 'At school, I whispered that I ate my little sister’s birthday pizza.',
      whatWeSee: 'Cafeteria lunch table with pepperoni pizza tray and a nervous Marlin leaning in.',
      location: 'loc_cafeteria',
      characters: 'Marlin, Cafeteria Pizza Tray',
      effectOrGag: 'Smoke puff spawns mouse on lunch tray',
      beatType: 'effect',
    },
    {
      beatNumber: 4,
      narrationLine: 'By fifth period, three hundred angry squeaks chased me down the hall.',
      whatWeSee: 'Marlin arms-up sprinting while mice flood the school corridor.',
      location: 'loc_school_hallway',
      characters: 'Marlin, Secret Mouse',
      effectOrGag: 'Arms-up panic + motion drift',
      beatType: 'reaction',
    },
    {
      beatNumber: 5,
      narrationLine: 'Then the mayor accidentally confessed in front of the entire boardroom.',
      whatWeSee: 'Long wooden boardroom table cracks under a giant towering mouse.',
      location: 'loc_boardroom',
      characters: 'Town Narrator, Secret Mouse (giant 2.2x)',
      effectOrGag: 'Low-angle giant mouse scale gag + impact shake',
      beatType: 'scale_gag',
    },
    {
      beatNumber: 6,
      narrationLine: 'That is why our town now pays one alley cat minimum wage to guard City Hall.',
      whatWeSee: 'Freeze frame on smug orange alley cat wearing sunglasses aura in snowy plaza.',
      location: 'loc_snow_town',
      characters: 'Alley Cat, Marlin',
      effectOrGag: 'Freeze frame + pause icon punchline',
      beatType: 'reaction',
    },
  ],
  shots: [],
  cast: [
    {
      presetId: 'char_marlin',
      name: 'Marlin',
      category: 'character',
      outfitSummary: 'Blue pullover hoodie, messy brown curls, denim jeans',
      approved: false,
    },
    {
      presetId: 'char_itt_jayden',
      name: 'Jayden',
      category: 'character',
      outfitSummary: 'White star tee, dark cargo jeans, wallet chain',
      approved: false,
    },
    {
      presetId: 'char_itt_tobi',
      name: 'Tobi',
      category: 'character',
      outfitSummary: 'Pale-lilac hoodie, black mask, baggy cargos',
      approved: false,
    },
    {
      presetId: 'prop_mouse',
      name: 'Secret Mouse',
      category: 'prop',
      outfitSummary: 'Chunky low-poly pastel grey mouse with pink ears & tail',
      approved: false,
    },
    {
      presetId: 'prop_alley_cat',
      name: 'Alley Cat',
      category: 'prop',
      outfitSummary: 'Chunky orange cat with cream belly & upright tail',
      approved: false,
    },
  ],
  sets: [
    {
      locationPresetId: 'loc_bedroom',
      name: 'Starry Blue Bedroom',
      lookNotes: 'Blue vertical stripes, glowing ceiling stars, warm nightstand lamp',
      lightingMode: 'bright_toy_day',
      approved: false,
    },
    {
      locationPresetId: 'loc_snow_town',
      name: 'Snowy Town Plaza',
      lookNotes: 'White-blue snow, bright green round trees, white picket fences',
      lightingMode: 'snow_day',
      approved: false,
    },
    {
      locationPresetId: 'loc_cafeteria',
      name: 'School Cafeteria',
      lookNotes: 'Warm cream walls, ceiling light panels, wood lunch tables',
      lightingMode: 'bright_toy_day',
      approved: false,
    },
    {
      locationPresetId: 'loc_boardroom',
      name: 'Town Boardroom',
      lookNotes: 'Long dark wood table, neutral walls, executive chairs',
      lightingMode: 'daylight_clear',
      approved: false,
    },
  ],
  styleBible: STYLE_BIBLE_VARIATIONS[0],
  stage5Frames: {},
  approvedSceneGroups: [],
  activeSceneGroupIndex: 0,
  aiNote: 'Stage 1 Beat Sheet ready. Review beats or generate a custom premise with AI Director, then approve to continue.',
};
