import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { synthesizeStudioTTSSegment } from './server/studioTts';
import { FACELESS_SHORT_STYLES } from './server/facelessShorts';
import {
  enforceCameraFramingAndCues,
  normalizeStoryTiming,
  VALID_SOUND_CUES,
} from './server/studioState';
import { registerMcpRoutes } from './server/mcpStudio';
import {
  ChatbotProviderId,
  getIntegrationStatusSnapshot,
  runExternalChatbotDirector,
} from './server/chatbotBridge';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const DIRECTOR_SYSTEM_INSTRUCTION = `You are the Full-Engine AI Animation Studio Director inside BlockStage Studio, a browser-based Roblox-style 3D vertical shorts studio.

Core Directing & Retention Rules (Playbook Quality Standard):
1. Story Structure (Playbook Narrative Formula):
   - HOOK (0.00s): Start result-first with an immediate absurd/dramatic outcome — never "Let me tell you a story".
   - RULE (beat 2): State the weird world rule in one crisp sentence: "You see, in this world, [rule]."
   - SOCIETY EXAMPLES: Show 1-2 escalating everyday consequences across town/school.
   - PIVOT ("But..."): Introduce the protagonist's personal catch or complication.
   - ESCALATION LADDER: Escalate stakes/numbers visibly across new locations/props. Every noun mentioned in narration MUST be visible in that shot's actors or props.
   - TURN ("Then I noticed something..."): Sudden reveal or realization beat.
   - BUTTON ENDING: End on a punchy 2-6 word closer and visual payoff — zero long outros.

2. Fast-Cut Vertical Pacing (17 Shots in 20 Seconds Standard):
   - Whenever generating, editing, or auditing a story ("generate_story", "edit_story", or "audit_and_polish"), default to **17 punchy fast-cut scenes in ~20 seconds** (totalDuration ~18 to 22 seconds, ~1.0s to 1.4s per shot — NEVER sluggish 4-6+ second static holds unless the user explicitly asks for a 60s/longer episode!).
   - Write 50 to 70 words of tight, escalating "narrationText" first, then break it into crisp phrase-by-phrase "narrationSegment" lines across the ~17 rapid shots.
   - Alternate shot scale every cut ("wide_establishing", "low_angle_hero", "medium_shot", "over_shoulder", "extreme_closeup_face", "insert_macro", "scale_gag") — never repeat the same shotType consecutively.
   - Shot-Type-Aware 9:16 Camera Framing: Match camera distance to shotType: extreme_closeup_face / insert_macro / scale_gag at 2.0m-3.0m from target (cameraFov 42-52), medium_shot / low_angle_hero at 3.1m-4.8m (cameraFov 48-56), and wide_establishing / over_shoulder at 4.8m-8.5m (cameraFov 52-60). Keep |cameraPosition.x - cameraTarget.x| <= 2.4 on street/hallway scenes and keep interior room cameras inside z <= 8.4m so flanking walls never block the lens.

3. Multi-Voice Casting, Expressive Kit Acting & Real WAV SFX:
   - Assign punchy kit SFX cues selectively on impacts, reveals, whip-pans, and comedy beats (use "none" on calm dialogue shots, and mix "whoosh", "poof", "boom", "gasp", "bonk", "ding", "sparkle", "rise", "glitch", "sneeze", "door_slam", "footsteps", "pause_freeze" across ~40% of cuts).
   - Assign expressive poses per cut: "idle", "walk", "run", "arms_up_panic", "hands_head", "shrug", "cheer", "recoil", "think", "tremble", "look_back", "point", "lunge", "crouch", "sit", "fall_over", "frozen".
   - Assign each scene a "voiceRole":
     - "narrator" (default teen storyteller: en-US-JennyNeural, rate "-4%", pitch "-2Hz")
     - "usher_whisper" (ominous whisper/monster dialogue: en-US-GuyNeural, rate "-18%", pitch "-24Hz")
     - "elder_male" (authority/official male: en-US-GuyNeural, rate "-10%", pitch "-12Hz")
     - "doctor_female" (female lead/mother/official: en-US-AriaNeural, rate "-6%", pitch "-4Hz")
     - "friend_female" (peer/friend line: en-US-AnaNeural, rate "0%", pitch "+6Hz")
   - Keep each scene's "caption" punchy (the exact spoken line or short 2-5 word highlight-ready phrase).

4. Unified Town World, Characters & Lighting:
   - All locations live inside ONE continuous connected 3D town map (Main Ave connects Suburban Street -> Town Square -> Town Hall -> Lower Grid Smokestacks, with Sweet Bakery, Hospital, Playground, School Hallway, Dark Classroom, Midnight Bathroom, Basement Stairs, Key Selection Center, Restricted Neon Corridor, and the Floating Sky Island hovering 22m above the Lower Grid).
   - Outdoor sunset scenes look best with "golden_sun". Twilight/night tension works best with "overcast_dusk" or "blood_moon"; bright stylized Roblox shorts use "bright_toy_day" or "snow_day".
   - Valid location templates/IDs: loc_full_town, loc_bedroom, loc_cafeteria, loc_snow_town, loc_snow_mountain, loc_boardroom, loc_midnight_bathroom, loc_school_hallway, loc_dark_classroom, loc_suburban_street, loc_basement_stairs, loc_town_square, loc_bakery, loc_playground, loc_hospital_entrance, loc_town_hall, loc_selection_hall, loc_sky_island, loc_industrial_slum, loc_neon_corridor.
   - Valid lightingMode options: bright_toy_day, snow_day, daylight_clear, golden_sun, overcast_dusk, midnight_hallway, flickering_classroom, blood_moon, basement_bulb, foggy_street.
   - If the user asks you to audit, review, or polish the current project ("audit_and_polish"), tighten pacing (~17 fast shots in ~20s, alternating shotTypes, splitting any >2.2s scene unless a 60s episode is requested), upgrade poses ("hands_head", "shrug", "cheer", "recoil", "think"), place crisp WAV SFX cues on reveals/impacts, ensure unobstructed 9:16 framing, and upgrade lighting contrast.
   - Characters are high-poly Roblox R15 figures. Prefer our detailed turnaround cast presets (char_itt_jayden, char_itt_marcus, char_itt_lily, char_itt_dre, char_itt_kevin, char_itt_zack, char_itt_rex, char_itt_maya, char_itt_tobi, char_itt_dami) or customize with hairStyle (none, short_spiky, fluffy_black, dreadlocks, headband_spiky, cap_curls, long_wavy_shades, beanie_headphones, hood_up_mask, long_hair, hoodie, cap, bob, bacon_hair, pigtails, fedora, top_hat, horned_helmet, antlers, snail_hood, messy_curls, wolf_cut, high_ponytail, crown_tiara, cyber_headphones), accessory / extraAccessories (none, sunglasses, cross_chain, crossbody_bag, wallet_chain, fingerless_gloves, face_mask, flashlight, backpack, keycard, wings, visor, sign_noob, scarf, glasses, clipboard, shoulder_pet, katana_back, gold_chain, halo, cape), shirtLabel (STAR_TEE, CROP_STAR, GRUNGE_TEE, GRUNGE_HOODIE, ZIP_HOODIE, WHITE_HOODIE, HOODIE, STARS_PJ, FAIR_ISLE, ARGYLE, LAB_COAT, RIBBED_KNIT, OVERALLS, BATHROBE, PLAID, VARSITY, TRENCH, ROYAL, ROBLOX, E, R, DUKE, SUIT, SKATER_V, VEST), sleeveStyle (long, short, sleeveless, hoodie_zip), pantsStyle (plain, jeans, ripped_jeans, cargo_jeans, baggy_cargo, stars_pj, slacks), shoeStyle (white_chunky, black_white, green_white, red_white, dress), armMark (none, dolphin_tattoo, bandage), and expressions including happy_squint.

5. Concise Communication:
   - Keep "reply" and "manualHandoffNote" to 1 short, crisp sentence each.`;

const DIRECTOR_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    actionType: {
      type: Type.STRING,
      description:
        'One of: generate_story, edit_story, audit_and_polish, create_preset, update_active_scene, list_presets, studio_advice',
    },
    reply: {
      type: Type.STRING,
      description: 'Short 1-sentence confirmation.',
    },
    manualHandoffNote: {
      type: Type.STRING,
      description: 'Optional 1-sentence manual tweak tip.',
    },
    actionSummary: {
      type: Type.STRING,
      description: 'Short label of the change.',
    },
    storyProject: {
      type: Type.OBJECT,
      description: 'Provide when actionType is generate_story, edit_story, or audit_and_polish.',
      properties: {
        title: { type: Type.STRING },
        genre: { type: Type.STRING },
        totalDuration: { type: Type.NUMBER },
        narrationText: { type: Type.STRING },
        freeTTS: {
          type: Type.OBJECT,
          properties: {
            voice: { type: Type.STRING },
            rate: { type: Type.STRING },
            pitch: { type: Type.STRING },
            style: { type: Type.STRING },
          },
        },
        scenes: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              startTime: { type: Type.NUMBER },
              endTime: { type: Type.NUMBER },
              locationPresetId: { type: Type.STRING },
              lightingMode: { type: Type.STRING },
              cameraMove: { type: Type.STRING },
              cameraPosition: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              cameraTarget: { type: Type.ARRAY, items: { type: Type.NUMBER } },
              cameraFov: { type: Type.NUMBER },
              caption: { type: Type.STRING },
              narrationSegment: { type: Type.STRING },
              effect: { type: Type.STRING },
              voiceRole: { type: Type.STRING },
              soundCue: { type: Type.STRING },
              shotType: { type: Type.STRING },
              isBreather: { type: Type.BOOLEAN },
              actors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    presetId: { type: Type.STRING },
                    label: { type: Type.STRING },
                    category: { type: Type.STRING },
                    position: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    endPosition: { type: Type.ARRAY, items: { type: Type.NUMBER } },
                    rotationY: { type: Type.NUMBER },
                    endRotationY: { type: Type.NUMBER },
                    scale: { type: Type.NUMBER },
                    expression: { type: Type.STRING },
                    pose: { type: Type.STRING },
                    endPose: { type: Type.STRING },
                    poseTransitionAt: { type: Type.NUMBER },
                    poseTransitionDuration: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      },
    },
    newPreset: {
      type: Type.OBJECT,
      description: 'Provide when actionType is create_preset.',
      properties: {
        id: { type: Type.STRING },
        name: { type: Type.STRING },
        category: { type: Type.STRING },
        description: { type: Type.STRING },
        character: {
          type: Type.OBJECT,
          properties: {
            skinColor: { type: Type.STRING },
            torsoColor: { type: Type.STRING },
            legsColor: { type: Type.STRING },
            hairStyle: { type: Type.STRING },
            hairColor: { type: Type.STRING },
            accessory: { type: Type.STRING },
            extraAccessories: { type: Type.ARRAY, items: { type: Type.STRING } },
            shirtLabel: { type: Type.STRING },
            sleeveStyle: { type: Type.STRING },
            pantsStyle: { type: Type.STRING },
            shoeStyle: { type: Type.STRING },
            armMark: { type: Type.STRING },
            defaultExpression: { type: Type.STRING },
            heightScale: { type: Type.NUMBER },
          },
        },
        monster: {
          type: Type.OBJECT,
          properties: {
            style: { type: Type.STRING },
            bodyColor: { type: Type.STRING },
            eyeColor: { type: Type.STRING },
            heightScale: { type: Type.NUMBER },
            limbLength: { type: Type.NUMBER },
          },
        },
        vehicle: {
          type: Type.OBJECT,
          properties: {
            style: { type: Type.STRING },
            primaryColor: { type: Type.STRING },
            accentColor: { type: Type.STRING },
          },
        },
        prop: {
          type: Type.OBJECT,
          properties: {
            style: { type: Type.STRING },
            primaryColor: { type: Type.STRING },
          },
        },
        location: {
          type: Type.OBJECT,
          properties: {
            template: { type: Type.STRING },
            wallColor: { type: Type.STRING },
            floorColor: { type: Type.STRING },
            fogColor: { type: Type.STRING },
            fogDensity: { type: Type.NUMBER },
          },
        },
      },
    },
    sceneUpdate: {
      type: Type.OBJECT,
      description: 'Provide when actionType is update_active_scene.',
      properties: {
        locationPresetId: { type: Type.STRING },
        lightingMode: { type: Type.STRING },
        cameraMove: { type: Type.STRING },
        cameraPosition: { type: Type.ARRAY, items: { type: Type.NUMBER } },
        cameraTarget: { type: Type.ARRAY, items: { type: Type.NUMBER } },
        cameraFov: { type: Type.NUMBER },
        caption: { type: Type.STRING },
        effect: { type: Type.STRING },
        voiceRole: { type: Type.STRING },
        soundCue: { type: Type.STRING },
        characterDesignPatch: {
          type: Type.OBJECT,
          properties: {
            hairStyle: { type: Type.STRING },
            hairColor: { type: Type.STRING },
            torsoColor: { type: Type.STRING },
            skinColor: { type: Type.STRING },
            accessory: { type: Type.STRING },
            shirtLabel: { type: Type.STRING },
            sleeveStyle: { type: Type.STRING },
            pantsStyle: { type: Type.STRING },
            shoeStyle: { type: Type.STRING },
          },
        },
      },
    },
  },
  required: ['actionType', 'reply'],
};

// Story timing normalization, camera framing, and Grok TTS live in ./server/studioState.ts & ./server/grokTts.ts

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/integrations/status', (_req, res) => {
    res.json(getIntegrationStatusSnapshot());
  });

  registerMcpRoutes(app);

  app.post('/api/director/command', async (req, res) => {
    try {
      const {
        prompt,
        currentProject,
        activeSceneId,
        presets,
        history,
        imageBase64,
        imageMimeType,
        provider,
      } = req.body ?? {};

      if (!prompt && !imageBase64) {
        res.status(400).json({ error: 'Prompt or image is required.' });
        return;
      }

      const presetSummary = Array.isArray(presets)
        ? presets.map((p: { id: string; name: string; category: string }) => ({
            id: p.id,
            name: p.name,
            category: p.category,
          }))
        : [];

      const recentHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m: { role: string; content: string }) => `${m.role}: ${m.content}`)
            .join('\n')
        : '';

      const contextMessage = `
Available Presets:
${JSON.stringify(presetSummary)}

Active Scene ID: ${activeSceneId}
Current Project:
${JSON.stringify(currentProject)}

Recent Conversation:
${recentHistory}

User Command:
"${prompt || 'Create a Roblox character preset matching the attached image.'}"

Remember:
- Target 17 fast-cut shots in ~20 seconds totalDuration (~1.0s-1.4s per shot) unless the user asks for a longer duration.
- Match 9:16 camera distance to shotType: 2.0m-3.0m (cameraFov 42-50) for extreme_closeup_face / insert_macro / scale_gag, 3.1m-4.8m (cameraFov 48-56) for medium_shot / low_angle_hero, and 4.8m-8.5m (cameraFov 52-60) for wide_establishing / over_shoulder. Keep |dx|<=2.4 on street/hallway zones and interior camera z<=8.4m so walls never block the lens.
- Use expressive poses (idle, walk, run, arms_up_panic, hands_head, shrug, cheer, recoil, think, point, crouch, sit, fall_over, frozen) and optional endPose transitions (poseTransitionAt, poseTransitionDuration), plus selective kit WAV soundCue markers ("whoosh", "poof", "boom", "gasp", "bonk", "ding", "sparkle", "rise", "glitch", "sneeze", "door_slam", "footsteps", or "none") on key beats. Set voiceRole per scene.
- Use valid preset IDs from Available Presets (or the newPreset ID if creating one).
- Keep actor positions grounded at y=0, within x:[-3.0, 3.0], z:[-4.5, 2.5] so subjects stay unobstructed in frame.
`;

      const selectedProvider: ChatbotProviderId =
        provider === 'chatgpt' || provider === 'grok' ? provider : 'gemini';

      let parsed: Record<string, unknown>;
      if ((selectedProvider === 'chatgpt' || selectedProvider === 'grok') && !imageBase64) {
        parsed = await runExternalChatbotDirector({
          provider: selectedProvider,
          systemInstruction: DIRECTOR_SYSTEM_INSTRUCTION,
          userContextPrompt: contextMessage,
        });
      } else {
        const contents =
          imageBase64 && imageMimeType
            ? {
                parts: [
                  {
                    inlineData: {
                      mimeType: imageMimeType,
                      data: imageBase64,
                    },
                  },
                  { text: contextMessage },
                ],
              }
            : contextMessage;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction: DIRECTOR_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: DIRECTOR_RESPONSE_SCHEMA,
          },
        });

        const rawText = (response.text ?? '{}').trim();
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      }

      if (parsed.storyProject && typeof parsed.storyProject === 'object') {
        normalizeStoryTiming(parsed.storyProject as Record<string, unknown>);
        enforceCameraFramingAndCues(parsed.storyProject as Record<string, unknown>);
      }
      if (parsed.sceneUpdate && typeof parsed.sceneUpdate === 'object') {
        const scUpdate = parsed.sceneUpdate as Record<string, unknown>;
        if (scUpdate.soundCue !== undefined) {
          const cue = String(scUpdate.soundCue);
          scUpdate.soundCue = VALID_SOUND_CUES.has(cue) ? cue : 'none';
        }
      }

      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Director request failed.';
      console.error('Director API error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/director/pipeline', async (req, res) => {
    try {
      const { stage, pipelineState, currentProject, feedback, presets } = req.body ?? {};
      const targetStage = Number(stage) || 1;
      const presetList = Array.isArray(presets)
        ? presets.map((p: { id: string; name: string; category: string }) => ({
            id: p.id,
            name: p.name,
            category: p.category,
          }))
        : [];

      const pipelineSchema = {
        type: Type.OBJECT,
        properties: {
          aiNote: { type: Type.STRING },
          beats: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                beatNumber: { type: Type.NUMBER },
                narrationLine: { type: Type.STRING },
                whatWeSee: { type: Type.STRING },
                location: { type: Type.STRING },
                characters: { type: Type.STRING },
                effectOrGag: { type: Type.STRING },
                beatType: { type: Type.STRING },
              },
            },
          },
          shots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                shotNumber: { type: Type.NUMBER },
                sceneId: { type: Type.STRING },
                startTime: { type: Type.NUMBER },
                duration: { type: Type.NUMBER },
                narrationWords: { type: Type.STRING },
                shotType: { type: Type.STRING },
                cameraHeight: { type: Type.STRING },
                cameraAngle: { type: Type.STRING },
                fov: { type: Type.NUMBER },
                cameraMove: { type: Type.STRING },
                subjectPosition: { type: Type.STRING },
                whatAnimates: { type: Type.STRING },
                effectOverlay: { type: Type.STRING },
                isBreather: { type: Type.BOOLEAN },
              },
            },
          },
          cast: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                presetId: { type: Type.STRING },
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                outfitSummary: { type: Type.STRING },
                approved: { type: Type.BOOLEAN },
              },
            },
          },
          sets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                locationPresetId: { type: Type.STRING },
                name: { type: Type.STRING },
                lookNotes: { type: Type.STRING },
                lightingMode: { type: Type.STRING },
                approved: { type: Type.BOOLEAN },
              },
            },
          },
          newPresets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                description: { type: Type.STRING },
                character: {
                  type: Type.OBJECT,
                  properties: {
                    skinColor: { type: Type.STRING },
                    torsoColor: { type: Type.STRING },
                    legsColor: { type: Type.STRING },
                    hairStyle: { type: Type.STRING },
                    hairColor: { type: Type.STRING },
                    accessory: { type: Type.STRING },
                    extraAccessories: { type: Type.ARRAY, items: { type: Type.STRING } },
                    shirtLabel: { type: Type.STRING },
                    sleeveStyle: { type: Type.STRING },
                    pantsStyle: { type: Type.STRING },
                    shoeStyle: { type: Type.STRING },
                    armMark: { type: Type.STRING },
                    defaultExpression: { type: Type.STRING },
                  },
                },
                prop: {
                  type: Type.OBJECT,
                  properties: {
                    style: { type: Type.STRING },
                    primaryColor: { type: Type.STRING },
                  },
                },
              },
            },
          },
          storyProject: DIRECTOR_RESPONSE_SCHEMA.properties.storyProject,
        },
        required: ['aiNote'],
      };

      const stageDirectives: Record<number, string> = {
        1: `STAGE 1 (Story & Beat Sheet — Playbook Formula):
Write first-person, past-tense, spoken-style narration targeting ~${pipelineState?.targetRuntime ?? 42}s (~2.5 words/sec) for premise: "${pipelineState?.premise || 'In this town, secrets turn into mice'}".
Structure strictly as:
- HOOK (0.00s): result-first dramatic opening — jump straight into the weird moment
- RULE (next line): one crisp sentence: "You see, in this world, [rule]."
- SOCIETY EXAMPLES (~8s): 1-2 normal/absurd town examples where every noun can be shown on screen
- PIVOT ("But...") & ESCALATION (middle): personal complication then bigger consequence with new location/prop
- TURN ("Then I noticed something...") & BUTTON ENDING (last ~6s): unexpected reveal landing on a 2-6 word closer and visual punchline
Return "beats" (6 to 10 beats, with beatType one of: story, scale_gag, reaction, effect; location using valid preset IDs like loc_bedroom, loc_cafeteria, loc_snow_town, loc_boardroom, loc_school_hallway, loc_town_square). Do NOT design shots/cameras yet.`,
        2: `STAGE 2 (Shot List & 3D Blocking):
Convert the approved Stage 1 "beats" into BOTH "shots" (PipelineShotSpec[]) AND synced playable "storyProject" scenes!
Rules:
- Average shot length ~${pipelineState?.avgShotTarget ?? 1.4}s; median < average (most shots 0.6s-1.3s with occasional 2.2s-3.0s breather marked isBreather: true).
- NEVER repeat the same shotType consecutively (vary between: extreme_closeup_face, medium_shot, low_angle_hero, wide_establishing, insert_macro, scale_gag, over_shoulder).
- Every noun spoken in narrationSegment MUST appear in that shot's actors/props.
- Every scene.id MUST match shot.sceneId ("scene_1", "scene_2", ...), with matching startTime/endTime = startTime+duration.
- Use valid locationPresetId and valid presetIds from Available Presets (e.g. char_itt_jayden, char_itt_lily, char_itt_tobi, char_marlin, prop_mouse, prop_alley_cat, prop_pizza_tray).
- Set cameraFov 44-58 with shot-type-aware 9:16 distances (2.0m-3.0m for closeups/macros, 3.1m-4.8m for medium/low-angle, 4.8m-8.5m for wide/over-shoulder; interior z<=8.4m).`,
        3: `STAGE 3 (Characters & Props Lineup):
Review the approved beats/shots and return "cast" (every character & prop presetId used, marked approved: false for user sign-off). IMPORTANT: The studio enforces a strict maximum of 15 character presets total—always cast from the 15 existing characters and use actor characterOverrides for costume changes rather than adding extra character presets.`,
        4: `STAGE 4 (Sets & Lighting):
Based on the approved shot list, return "sets" listing ONLY the required locationPresetId values from Available Presets, each with lookNotes and lightingMode (bright_toy_day, snow_day, daylight_clear, golden_sun, etc.) and approved: false for user inspection.`,
        5: `STAGE 5 (Hero Test Frames & Style Bible Review):
Review the current sets and hero shots and provide concise "aiNote" guidance on perspective, lighting warmth, saturation (+10-15%), DOF, and caption safe zones.`,
        6: `STAGE 6 (Blocking Animatic & Retiming):
Inspect current "shots" and "currentProject.scenes". Fix any consecutive duplicate shotTypes, retime any >2.0s shot that isn't marked isBreather: true, or apply user feedback: "${feedback || 'Optimize pacing'}". Return updated "shots" and synced "storyProject".`,
        7: `STAGE 7 (Scene-by-Scene Polish & FX):
Animate ONLY the active scene group (shots starting at index ${Number(pipelineState?.activeSceneGroupIndex ?? 0) * 4}, 3 to 6 shots) in "currentProject.scenes"!
Add expressive kit poses (hands_head, shrug, cheer, recoil, think, arms_up_panic, sit, fall_over, point, crouch, frozen, run, walk), expression swaps timed to narration (happy, smug, worried, terrified, screaming, crying, blush, dizzy_spiral), and Stage 7 FX (freeze_pause, star_burst, smoke_puff, impact_shake, snow_particles). Return the full updated "storyProject" preserving other scenes.`,
        8: `STAGE 8 (Captions & Kit WAV SFX Cues):
Refine captions for Caption Style "${pipelineState?.styleBible?.captionStyle || 'word_lower_mid'}" (if phrase_top: 2-5 word phrases with key words in CAPS; if word_lower_mid: punchy uppercase-ready focal spoken words) and place real WAV soundCue markers selectively on impacts, whip-pans, and reveals ("whoosh", "poof", "boom", "gasp", "bonk", "ding", "sparkle", "rise", "glitch", "sneeze", "door_slam", "footsteps", "pause_freeze", or "none"). Return updated "storyProject".`,
      };

      const promptBody = `
You are operating BlockStage Studio's 8-Stage Animation Production Pipeline.
Target Stage: ${targetStage}
${stageDirectives[targetStage] || stageDirectives[1]}

User Feedback / Edit Request: "${feedback || 'Execute this stage cleanly following all pipeline rules.'}"

Current Pipeline State:
${JSON.stringify({
  premise: pipelineState?.premise,
  targetRuntime: pipelineState?.targetRuntime,
  avgShotTarget: pipelineState?.avgShotTarget,
  beats: pipelineState?.beats,
  shots: pipelineState?.shots,
  cast: pipelineState?.cast,
  sets: pipelineState?.sets,
  activeSceneGroupIndex: pipelineState?.activeSceneGroupIndex,
  styleBible: pipelineState?.styleBible,
})}

Available Presets:
${JSON.stringify(presetList)}

Current Project Summary:
${JSON.stringify({
  title: currentProject?.title,
  totalDuration: currentProject?.totalDuration,
  scenes: Array.isArray(currentProject?.scenes)
    ? currentProject.scenes.map((s: Record<string, unknown>) => ({
        id: s.id,
        title: s.title,
        startTime: s.startTime,
        endTime: s.endTime,
        locationPresetId: s.locationPresetId,
        lightingMode: s.lightingMode,
        cameraMove: s.cameraMove,
        cameraPosition: s.cameraPosition,
        cameraTarget: s.cameraTarget,
        cameraFov: s.cameraFov,
        caption: s.caption,
        narrationSegment: s.narrationSegment,
        effect: s.effect,
        soundCue: s.soundCue,
        shotType: s.shotType,
        isBreather: s.isBreather,
        actors: s.actors,
      }))
    : [],
})}
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptBody,
        config: {
          systemInstruction: DIRECTOR_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: pipelineSchema,
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (parsed.storyProject) {
        normalizeStoryTiming(parsed.storyProject);
        enforceCameraFramingAndCues(parsed.storyProject);
      }

      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Pipeline stage failed.';
      console.error('Pipeline API error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/director/auto-produce', async (req, res) => {
    try {
      const { pipelineState, presets } = req.body ?? {};
      const presetList = Array.isArray(presets)
        ? presets.map((p: { id: string; name: string; category: string }) => ({
            id: p.id,
            name: p.name,
            category: p.category,
          }))
        : [];

      const autoSchema = {
        type: Type.OBJECT,
        properties: {
          aiNote: { type: Type.STRING },
          beats: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                beatNumber: { type: Type.NUMBER },
                narrationLine: { type: Type.STRING },
                whatWeSee: { type: Type.STRING },
                location: { type: Type.STRING },
                characters: { type: Type.STRING },
                effectOrGag: { type: Type.STRING },
                beatType: { type: Type.STRING },
              },
            },
          },
          shots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                shotNumber: { type: Type.NUMBER },
                sceneId: { type: Type.STRING },
                startTime: { type: Type.NUMBER },
                duration: { type: Type.NUMBER },
                narrationWords: { type: Type.STRING },
                shotType: { type: Type.STRING },
                cameraHeight: { type: Type.STRING },
                cameraAngle: { type: Type.STRING },
                fov: { type: Type.NUMBER },
                cameraMove: { type: Type.STRING },
                subjectPosition: { type: Type.STRING },
                whatAnimates: { type: Type.STRING },
                effectOverlay: { type: Type.STRING },
                isBreather: { type: Type.BOOLEAN },
              },
            },
          },
          cast: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                presetId: { type: Type.STRING },
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                outfitSummary: { type: Type.STRING },
                approved: { type: Type.BOOLEAN },
              },
            },
          },
          sets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                locationPresetId: { type: Type.STRING },
                name: { type: Type.STRING },
                lookNotes: { type: Type.STRING },
                lightingMode: { type: Type.STRING },
                approved: { type: Type.BOOLEAN },
              },
            },
          },
          newPresets: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                description: { type: Type.STRING },
                character: {
                  type: Type.OBJECT,
                  properties: {
                    skinColor: { type: Type.STRING },
                    torsoColor: { type: Type.STRING },
                    legsColor: { type: Type.STRING },
                    hairStyle: { type: Type.STRING },
                    hairColor: { type: Type.STRING },
                    accessory: { type: Type.STRING },
                    extraAccessories: { type: Type.ARRAY, items: { type: Type.STRING } },
                    shirtLabel: { type: Type.STRING },
                    sleeveStyle: { type: Type.STRING },
                    pantsStyle: { type: Type.STRING },
                    shoeStyle: { type: Type.STRING },
                    armMark: { type: Type.STRING },
                    defaultExpression: { type: Type.STRING },
                  },
                },
                prop: {
                  type: Type.OBJECT,
                  properties: {
                    style: { type: Type.STRING },
                    primaryColor: { type: Type.STRING },
                  },
                },
              },
            },
          },
          storyProject: DIRECTOR_RESPONSE_SCHEMA.properties.storyProject,
        },
        required: ['aiNote', 'beats', 'shots', 'cast', 'sets', 'storyProject'],
      };

      const targetRuntime = Number(pipelineState?.targetRuntime ?? 35);
      const avgShot = Number(pipelineState?.avgShotTarget ?? 1.4);
      const shotCount = Math.max(14, Math.min(28, Math.round(targetRuntime / avgShot)));

      const promptBody = `
AUTO-PRODUCE ALL 8 STAGES END-TO-END (PLAYBOOK STANDARD, ZERO APPROVAL GATES):
Premise: "${pipelineState?.premise || 'In this town, whatever happens to your twin across the ocean happens to you.'}"
Target Runtime: ~${targetRuntime} seconds (~${Math.round(targetRuntime * 2.5)} spoken words, first-person past-tense).
Target Shot Count: ~${shotCount} fast-cut shots (~${avgShot}s average, most shots 0.9s-1.5s, with 1-2 payoff breathers 2.2s-3.5s marked isBreather: true).

Execute Stages 1 through 8 autonomously in one cohesive production package:
1. Beats (6-8 beats following Playbook formula: Result-first 0.00s Hook, "You see, in this world..." one-line rule, Society examples, "But..." pivot, Escalation ladder, "Then I noticed something..." turn, 2-6 word button ending).
2. Shots & StoryProject (~${shotCount} scenes, matching shot.sceneId = scene.id):
   - NEVER repeat the same shotType consecutively (alternate: wide_establishing, low_angle_hero, medium_shot, insert_macro, over_shoulder, extreme_closeup_face, scale_gag).
   - Every noun spoken in narrationSegment MUST appear visibly in that shot's actors or props.
   - Use dynamic varied cameraMoves (slow_dolly_in, side_track, low_angle_loom, orbit_reveal, jump_cut_zoom, whip_pan, handheld_dread).
   - Use shot-type-aware camera distances & cameraFov (2.0m-3.0m / FOV 44-50 for close-ups/macros, 3.1m-4.8m / FOV 48-56 for medium/low-angle hero, 4.8m-8.5m / FOV 52-58 for wide/over-shoulder; interior camera z<=8.4m) so subjects fill the 9:16 vertical frame with zero wall occlusion.
   - Use rich textured clothing presets from the 15-character roster (char_itt_jayden, char_itt_marcus, char_itt_lily, char_itt_dre, char_itt_kevin, char_itt_zack, char_itt_rex, char_itt_maya, char_itt_tobi, char_itt_dami, char_hoodie_kid, char_juno, char_marlin, char_leo_hoodie, char_mira_twin) plus characterOverrides for outfit variations (never exceed 15 total character presets), and props (prop_red_bicycle, prop_world_globe, prop_palm_note, prop_stopwatch, prop_mouse, prop_alley_cat, prop_pizza_tray) with textured shirtLabel (STAR_TEE, CROP_STAR, GRUNGE_TEE, GRUNGE_HOODIE, ZIP_HOODIE, WHITE_HOODIE, STARS_PJ, FAIR_ISLE, ARGYLE, LAB_COAT, RIBBED_KNIT, OVERALLS, BATHROBE, HOODIE, PLAID) and pantsStyle (cargo_jeans, baggy_cargo, jeans, ripped_jeans, stars_pj, slacks).
   - Stage 7 animation & FX: assign expressive kit poses (idle, walk, run, arms_up_panic, hands_head, shrug, cheer, recoil, think, point, crouch, sit, fall_over, frozen, look_back) and expressions (happy, happy_squint, smug, worried, terrified, screaming, crying, blush, suspicious) plus Stage 7 FX (freeze_pause, star_burst, smoke_puff, impact_shake, snow_particles, vignette_pulse) on key beats!
   - Stage 8 captions & WAV SFX: crisp punchy spoken captions per shot; assign WAV soundCue markers selectively on impacts/whips/reveals/comedy beats ("whoosh", "poof", "boom", "gasp", "bonk", "ding", "sparkle", "rise", "glitch", "sneeze", "door_slam", "footsteps", "pause_freeze") while leaving calm dialogue shots as "none".
3. Cast & Sets: populate "cast" and "sets" with approved: true.

Available Presets:
${JSON.stringify(presetList)}
`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptBody,
        config: {
          systemInstruction: DIRECTOR_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: autoSchema,
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (parsed.storyProject) {
        normalizeStoryTiming(parsed.storyProject);
        enforceCameraFramingAndCues(parsed.storyProject);
      }
      if (Array.isArray(parsed.cast)) {
        parsed.cast = parsed.cast.map((c: Record<string, unknown>) => ({ ...c, approved: true }));
      }
      if (Array.isArray(parsed.sets)) {
        parsed.sets = parsed.sets.map((s: Record<string, unknown>) => ({ ...s, approved: true }));
      }

      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Auto-produce pipeline failed.';
      console.error('Auto-produce API error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/faceless-shorts/styles', (_req, res) => {
    res.json({
      styles: FACELESS_SHORT_STYLES,
      defaultStyle: 'night-file',
      renderer: 'blockstage-3d',
    });
  });

  app.post('/api/tts/generate', async (req, res) => {
    try {
      const { text, voice, language, segments } = req.body ?? {};

      // Groq Orpheus is the preferred expressive narration engine. The existing
      // xAI Grok TTS integration remains the automatic fallback.
      const synthesize = async (input: string, selectedVoice?: string, lang?: string) =>
        synthesizeStudioTTSSegment(input, selectedVoice, lang || language || 'en');

      if (Array.isArray(segments) && segments.length > 0) {
        const results: Array<{
          sceneId: string;
          audioBase64: string;
          mimeType: string;
          voiceId: string;
          provider: string;
        }> = [];

        for (const seg of segments) {
          if (!seg || typeof seg.text !== 'string' || !seg.text.trim()) continue;
          const out = await synthesize(
            seg.text.trim(),
            seg.voice || seg.voiceRole || voice,
            seg.language || language || 'en'
          );
          results.push({
            sceneId: String(seg.sceneId || ''),
            audioBase64: out.audioBase64,
            mimeType: out.mimeType,
            voiceId: out.voiceId,
            provider: out.provider,
          });
        }

        if (results.length === 0) {
          res.status(400).json({ error: 'No non-empty narration segments provided.' });
          return;
        }

        res.json({
          segments: results,
          provider: results.every((item) => item.provider === results[0].provider)
            ? results[0].provider
            : 'multi-provider-fallback',
        });
        return;
      }

      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'Narration text or segments array is required.' });
        return;
      }

      const out = await synthesize(text, voice, language || 'en');
      res.json({
        audioBase64: out.audioBase64,
        mimeType: out.mimeType,
        voiceId: out.voiceId,
        provider: out.provider,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Narration generation failed.';
      console.error('Studio TTS API error:', message);
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`BlockStage Studio running on http://0.0.0.0:${port}`);
  });
}

startServer();
