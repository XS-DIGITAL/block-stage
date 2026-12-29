export type FaceExpression =
  | 'neutral'
  | 'happy'
  | 'happy_squint'
  | 'smug'
  | 'worried'
  | 'terrified'
  | 'screaming'
  | 'crying'
  | 'blush'
  | 'dizzy_spiral'
  | 'suspicious'
  | 'smirk'
  | 'hollow_eyes'
  | 'monster_grin'
  | 'blank'
  | 'custom';

export interface CustomFaceAsset {
  id: string;
  name: string;
  dataUrl: string;
}

export type ActorPose =
  | 'idle'
  | 'walk'
  | 'run'
  | 'arms_up_panic'
  | 'hands_head'
  | 'shrug'
  | 'cheer'
  | 'recoil'
  | 'think'
  | 'tremble'
  | 'look_back'
  | 'point'
  | 'lunge'
  | 'crouch'
  | 'sit'
  | 'fall_over'
  | 'frozen';

export type CameraMoveType =
  | 'static'
  | 'slow_dolly_in'
  | 'handheld_dread'
  | 'over_shoulder'
  | 'low_angle_loom'
  | 'whip_pan'
  | 'orbit_reveal'
  | 'side_track'
  | 'jump_cut_zoom';

export type LightingMode =
  | 'midnight_hallway'
  | 'flickering_classroom'
  | 'blood_moon'
  | 'basement_bulb'
  | 'foggy_street'
  | 'daylight_clear'
  | 'golden_sun'
  | 'overcast_dusk'
  | 'bright_toy_day'
  | 'snow_day';

export type LocationTemplate =
  | 'midnight_bathroom'
  | 'school_hallway'
  | 'dark_classroom'
  | 'suburban_street'
  | 'basement_stairs'
  | 'town_square'
  | 'bakery'
  | 'playground'
  | 'hospital_entrance'
  | 'town_hall'
  | 'selection_hall'
  | 'sky_island'
  | 'industrial_slum'
  | 'neon_corridor'
  | 'bedroom'
  | 'cafeteria'
  | 'snow_town'
  | 'snow_mountain'
  | 'boardroom'
  | 'full_town';

export type PresetCategory =
  | 'character'
  | 'monster'
  | 'vehicle'
  | 'prop'
  | 'location'
  | 'lighting'
  | 'camera'
  | 'scene';

export type HairStyle =
  | 'none'
  | 'short_spiky'
  | 'fluffy_black'
  | 'dreadlocks'
  | 'headband_spiky'
  | 'cap_curls'
  | 'long_wavy_shades'
  | 'beanie_headphones'
  | 'hood_up_mask'
  | 'long_hair'
  | 'hoodie'
  | 'cap'
  | 'bob'
  | 'bacon_hair'
  | 'pigtails'
  | 'fedora'
  | 'top_hat'
  | 'horned_helmet'
  | 'antlers'
  | 'snail_hood'
  | 'messy_curls'
  | 'wolf_cut'
  | 'high_ponytail'
  | 'crown_tiara'
  | 'cyber_headphones';

export type AccessoryType =
  | 'none'
  | 'sunglasses'
  | 'cross_chain'
  | 'crossbody_bag'
  | 'wallet_chain'
  | 'fingerless_gloves'
  | 'face_mask'
  | 'flashlight'
  | 'backpack'
  | 'keycard'
  | 'wings'
  | 'visor'
  | 'sign_noob'
  | 'scarf'
  | 'glasses'
  | 'clipboard'
  | 'shoulder_pet'
  | 'katana_back'
  | 'gold_chain'
  | 'halo'
  | 'cape';

export interface CharacterConfig {
  skinColor: string;
  torsoColor: string;
  legsColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  accessory: AccessoryType;
  extraAccessories?: AccessoryType[];
  defaultExpression: FaceExpression;
  heightScale?: number;
  shirtLabel?: string;
  sleeveStyle?: 'long' | 'short' | 'sleeveless' | 'hoodie_zip';
  pantsStyle?:
    | 'plain'
    | 'jeans'
    | 'ripped_jeans'
    | 'cargo_jeans'
    | 'baggy_cargo'
    | 'stars_pj'
    | 'slacks';
  shoeStyle?: 'white_chunky' | 'black_white' | 'green_white' | 'red_white' | 'dress';
  armMark?: 'none' | 'dolphin_tattoo' | 'bandage';
}

export interface MonsterConfig {
  style: 'crawler' | 'slender_grin' | 'mimic' | 'watcher' | 'usher';
  bodyColor: string;
  eyeColor: string;
  heightScale: number;
  limbLength: number;
}

export interface VehicleConfig {
  style: 'cruiser' | 'school_bus' | 'sedan' | 'limo';
  primaryColor: string;
  accentColor: string;
}

export interface PropConfig {
  style:
    | 'mirror'
    | 'locker'
    | 'desk'
    | 'streetlamp'
    | 'door'
    | 'analog_tv'
    | 'bed'
    | 'glass_door'
    | 'stroller'
    | 'ledger_desk'
    | 'bus_stop'
    | 'gold_pedestal'
    | 'shadow_pedestal'
    | 'warning_note'
    | 'countdown_screen'
    | 'notice_board'
    | 'restricted_door'
    | 'mouse'
    | 'cat'
    | 'pizza_tray'
    | 'bicycle'
    | 'globe'
    | 'hand_note'
    | 'stopwatch';
  primaryColor: string;
}

export interface LocationConfig {
  template: LocationTemplate;
  wallColor: string;
  floorColor: string;
  fogColor: string;
  fogDensity: number;
}

export interface LightingConfig {
  mode: LightingMode;
  ambientColor: string;
  ambientIntensity: number;
  keyColor: string;
  keyIntensity: number;
  rimColor: string;
  fogColor: string;
  fogDensity: number;
  flickerSpeed: number;
}

export interface CameraPresetConfig {
  move: CameraMoveType;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface StudioPreset {
  id: string;
  name: string;
  category: PresetCategory;
  description: string;
  builtIn?: boolean;
  createdAt: string;
  character?: CharacterConfig;
  monster?: MonsterConfig;
  vehicle?: VehicleConfig;
  prop?: PropConfig;
  location?: LocationConfig;
  lighting?: LightingConfig;
  camera?: CameraPresetConfig;
  sceneSnapshot?: StudioScene;
}

export interface SceneActorPlacement {
  id: string;
  presetId: string;
  label: string;
  category: 'character' | 'monster' | 'vehicle' | 'prop';
  position: [number, number, number];
  endPosition?: [number, number, number];
  rotationY: number;
  endRotationY?: number;
  scale: number;
  expression: FaceExpression;
  customFaceId?: string;
  pose: ActorPose;
  endPose?: ActorPose;
  poseTransitionAt?: number;
  poseTransitionDuration?: number;
  characterOverrides?: Partial<CharacterConfig>;
}

export type SceneEffect =
  | 'none'
  | 'flicker_lights'
  | 'red_flash'
  | 'vignette_pulse'
  | 'glitch_jitter'
  | 'fog_surge'
  | 'cut_to_black'
  | 'freeze_pause'
  | 'star_burst'
  | 'smoke_puff'
  | 'impact_shake'
  | 'snow_particles';

export type VoiceRole =
  | 'narrator'
  | 'usher_whisper'
  | 'elder_male'
  | 'doctor_female'
  | 'friend_female';

export type SceneSoundCue =
  | 'none'
  | 'whoosh'
  | 'poof'
  | 'boom'
  | 'gasp'
  | 'bonk'
  | 'ding'
  | 'sparkle'
  | 'rise'
  | 'glitch'
  | 'sneeze'
  | 'door_slam'
  | 'knock'
  | 'stinger'
  | 'footsteps'
  | 'pause_freeze'
  | 'pop_poof'
  | 'impact_thud'
  | 'ambient_loop';

export interface SceneVoiceSettings {
  voice: string;
  rate: string;
  pitch: string;
}

export interface StudioScene {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  locationPresetId: string;
  lightingMode: LightingMode;
  cameraMove: CameraMoveType;
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  cameraFov: number;
  caption: string;
  narrationSegment: string;
  effect: SceneEffect;
  voiceRole?: VoiceRole;
  voiceSettings?: SceneVoiceSettings;
  soundCue?: SceneSoundCue;
  audioDataUrl?: string;
  actualDuration?: number;
  shotType?: string;
  isBreather?: boolean;
  actors: SceneActorPlacement[];
}

export interface FreeTTSSettings {
  voice: string;
  rate: string;
  pitch: string;
  style: string;
  audioDataUrl?: string;
  actualDuration?: number;
  generatedAt?: string;
}

export interface StoryProject {
  id: string;
  title: string;
  genre: string;
  totalDuration: number;
  narrationText: string;
  freeTTS: FreeTTSSettings;
  scenes: StudioScene[];
}

export interface DirectorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  imageUrl?: string;
  jsonPayload?: unknown;
  manualHandoffNote?: string;
  actionSummary?: string;
  timestamp: string;
}

export type TransformToolMode = 'select' | 'translate' | 'rotate' | 'scale';

// ============================================================================
// 8-STAGE INTERACTIVE PRODUCTION PIPELINE & STYLE BIBLE
// ============================================================================

export type PipelineStageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type CaptionStyle = 'word_lower_mid' | 'phrase_top';

export interface StyleBibleConfig {
  id: 'warm_sunset_pop' | 'crisp_bright_toy' | 'cool_frost_boost';
  name: string;
  warmth: number; // -0.25 to +0.25
  saturation: number; // 1.0 to 1.35
  dofStrength: number; // 0 to 1
  bloomGlow: number; // 0 to 1
  captionStyle: CaptionStyle;
}

export interface PipelineBeatItem {
  beatNumber: number;
  narrationLine: string;
  whatWeSee: string;
  location: string;
  characters: string;
  effectOrGag: string;
  beatType: 'scale_gag' | 'reaction' | 'effect' | 'story';
}

export interface PipelineShotSpec {
  shotNumber: number;
  sceneId: string;
  startTime: number;
  duration: number;
  narrationWords: string;
  shotType: string;
  cameraHeight: string;
  cameraAngle: string;
  fov: number;
  cameraMove: CameraMoveType;
  subjectPosition: string;
  whatAnimates: string;
  effectOverlay: string;
  isBreather?: boolean;
}

export interface PipelineCastMember {
  presetId: string;
  name: string;
  category: 'character' | 'prop';
  outfitSummary: string;
  approved: boolean;
}

export interface PipelineSetItem {
  locationPresetId: string;
  name: string;
  lookNotes: string;
  lightingMode: LightingMode;
  approved: boolean;
}

export interface PipelineState {
  premise: string;
  targetRuntime: number;
  avgShotTarget: 0.8 | 1.4;
  currentStage: PipelineStageNumber;
  approvedStages: PipelineStageNumber[];
  beats: PipelineBeatItem[];
  shots: PipelineShotSpec[];
  cast: PipelineCastMember[];
  sets: PipelineSetItem[];
  styleBible: StyleBibleConfig;
  stage5Frames: Record<string, string>; // locationPresetId -> dataUrl
  approvedSceneGroups: number[]; // 0-indexed groups of 3-6 shots for Stage 7
  activeSceneGroupIndex: number;
  aiNote: string;
  autoMode?: boolean;
}
