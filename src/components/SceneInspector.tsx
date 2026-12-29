import React, { useMemo, useState } from 'react';
import { Camera, Trash2, User, Video } from 'lucide-react';
import { getFacePreviewDataUrl } from '../engine/proceduralTextures';
import {
  AccessoryType,
  ActorPose,
  CameraMoveType,
  CharacterConfig,
  FaceExpression,
  LightingMode,
  SceneActorPlacement,
  SceneEffect,
  StudioPreset,
  StudioScene,
  VoiceRole,
} from '../types/studio';

interface SceneInspectorProps {
  scene: StudioScene;
  presets: StudioPreset[];
  selectedActorId: string | null;
  onSelectActor: (actorId: string | null) => void;
  onUpdateActor: (actorId: string, patch: Partial<SceneActorPlacement>) => void;
  onRemoveActor: (actorId: string) => void;
  onUpdateScene: (patch: Partial<StudioScene>) => void;
  onCaptureViewportCamera: () => void;
}

const EXPRESSIONS: { id: FaceExpression; label: string }[] = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'happy', label: 'Happy Grin' },
  { id: 'happy_squint', label: 'Squint Smile' },
  { id: 'smug', label: 'Smug' },
  { id: 'worried', label: 'Worried' },
  { id: 'terrified', label: 'Shocked' },
  { id: 'screaming', label: 'Screaming' },
  { id: 'crying', label: 'Crying' },
  { id: 'blush', label: 'Blush' },
  { id: 'dizzy_spiral', label: 'Dizzy' },
  { id: 'suspicious', label: 'Suspicious' },
  { id: 'smirk', label: 'Smirk' },
  { id: 'hollow_eyes', label: 'Hollow' },
  { id: 'monster_grin', label: 'Grin' },
  { id: 'blank', label: 'Blank' },
];

const POSES: { id: ActorPose; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'arms_up_panic', label: 'Arms-Up Panic' },
  { id: 'hands_head', label: 'Hands on Head' },
  { id: 'shrug', label: 'Shrug' },
  { id: 'cheer', label: 'Cheer / Jump' },
  { id: 'recoil', label: 'Startled Recoil' },
  { id: 'think', label: 'Think / Chin' },
  { id: 'point', label: 'Point' },
  { id: 'crouch', label: 'Crouch' },
  { id: 'sit', label: 'Sit' },
  { id: 'fall_over', label: 'Fall Over' },
  { id: 'frozen', label: 'Frozen' },
  { id: 'tremble', label: 'Tremble' },
  { id: 'look_back', label: 'Look Back' },
  { id: 'lunge', label: 'Lunge' },
];

const CAMERA_MOVES: { id: CameraMoveType; label: string }[] = [
  { id: 'static', label: 'Static Tripod' },
  { id: 'slow_dolly_in', label: 'Slow Push-In' },
  { id: 'side_track', label: 'Side Tracking' },
  { id: 'handheld_dread', label: 'Handheld Drift' },
  { id: 'jump_cut_zoom', label: 'Jump-Cut Zoom' },
  { id: 'over_shoulder', label: 'Over-Shoulder' },
  { id: 'low_angle_loom', label: 'Low-Angle Hero' },
  { id: 'whip_pan', label: 'Whip Pan' },
  { id: 'orbit_reveal', label: 'Orbit Reveal' },
];

const LIGHTING_MODES: { id: LightingMode; label: string }[] = [
  { id: 'bright_toy_day', label: 'Bright Toy Day' },
  { id: 'snow_day', label: 'Snow Biome Day' },
  { id: 'daylight_clear', label: 'Clear Sunlit Day' },
  { id: 'golden_sun', label: 'Golden Hour Sun' },
  { id: 'overcast_dusk', label: 'Eerie Dusk Sun' },
  { id: 'midnight_hallway', label: 'Cold Fluorescent' },
  { id: 'blood_moon', label: 'Crimson Horror' },
  { id: 'basement_bulb', label: 'Flickering Bulb' },
  { id: 'flickering_classroom', label: 'Moonlit Classroom' },
  { id: 'foggy_street', label: '3 AM Streetlight' },
];

const EFFECTS: { id: SceneEffect; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'freeze_pause', label: 'Freeze + Pause Icon' },
  { id: 'star_burst', label: 'Impact Star Burst' },
  { id: 'smoke_puff', label: 'Smoke Puff' },
  { id: 'impact_shake', label: 'Impact Shake (3-4f)' },
  { id: 'snow_particles', label: 'Falling Snow' },
  { id: 'flicker_lights', label: 'Flicker Lights' },
  { id: 'vignette_pulse', label: 'Dread Vignette' },
  { id: 'red_flash', label: 'Red Threat Flash' },
  { id: 'cut_to_black', label: 'Cut to Black' },
];

export const SceneInspector: React.FC<SceneInspectorProps> = ({
  scene,
  presets,
  selectedActorId,
  onSelectActor,
  onUpdateActor,
  onRemoveActor,
  onUpdateScene,
  onCaptureViewportCamera,
}) => {
  const [tab, setTab] = useState<'actor' | 'scene'>('actor');

  const selectedActor = useMemo(
    () => scene.actors.find((a) => a.id === selectedActorId) ?? null,
    [scene.actors, selectedActorId]
  );

  const selectedPreset = useMemo(
    () => presets.find((p) => p.id === selectedActor?.presetId),
    [presets, selectedActor]
  );

  const locationPresets = useMemo(
    () => presets.filter((p) => p.category === 'location'),
    [presets]
  );

  const resolvedSkin =
    selectedActor?.characterOverrides?.skinColor ??
    selectedPreset?.character?.skinColor ??
    '#f1c27d';

  const resolvedTorso =
    selectedActor?.characterOverrides?.torsoColor ??
    selectedPreset?.character?.torsoColor ??
    '#334155';

  const resolvedHairStyle =
    selectedActor?.characterOverrides?.hairStyle ??
    selectedPreset?.character?.hairStyle ??
    'hoodie';

  const resolvedAccessory =
    selectedActor?.characterOverrides?.accessory ??
    selectedPreset?.character?.accessory ??
    'none';

  const resolvedShirtLabel =
    selectedActor?.characterOverrides?.shirtLabel ??
    selectedPreset?.character?.shirtLabel ??
    '';

  const resolvedPantsStyle =
    selectedActor?.characterOverrides?.pantsStyle ??
    selectedPreset?.character?.pantsStyle ??
    'plain';

  const resolvedArmMark =
    selectedActor?.characterOverrides?.armMark ??
    selectedPreset?.character?.armMark ??
    'none';

  const resolvedSleeveStyle =
    selectedActor?.characterOverrides?.sleeveStyle ??
    selectedPreset?.character?.sleeveStyle ??
    '';

  const resolvedShoeStyle =
    selectedActor?.characterOverrides?.shoeStyle ??
    selectedPreset?.character?.shoeStyle ??
    '';

  const updateCharOverride = (patch: Partial<CharacterConfig>) => {
    if (!selectedActor) return;
    onUpdateActor(selectedActor.id, {
      characterOverrides: {
        ...selectedActor.characterOverrides,
        ...patch,
      },
    });
  };

  return (
    <div className="flex flex-col h-full bg-[#11141B] border-l border-white/[0.08]">
      {/* Tab Switcher */}
      <div className="p-2.5 border-b border-white/[0.08] bg-[#151922] flex items-center gap-1">
        <button
          type="button"
          onClick={() => setTab('actor')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'actor'
              ? 'bg-[#222836] text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Actor & Face
        </button>
        <button
          type="button"
          onClick={() => setTab('scene')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            tab === 'scene'
              ? 'bg-[#222836] text-white'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Video className="w-3.5 h-3.5" />
          Scene & Camera
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {tab === 'actor' ? (
          <>
            {/* Scene Actors Roster */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-zinc-200">
                  Actors in Scene
                </span>
                <span className="text-[11px] font-mono-tabular text-zinc-500">
                  {scene.actors.length}
                </span>
              </div>
              <div className="space-y-1">
                {scene.actors.map((actor) => {
                  const isSel = actor.id === selectedActorId;
                  return (
                    <div
                      key={actor.id}
                      className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                        isSel
                          ? 'bg-rose-600/20 border border-rose-500/40 text-white'
                          : 'bg-[#161A23] border border-white/[0.06] text-zinc-300 hover:border-white/[0.14]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectActor(actor.id)}
                        className="flex-1 text-left truncate cursor-pointer"
                      >
                        <span className="font-medium">{actor.label}</span>
                        <span className="ml-2 text-[11px] text-zinc-400">
                          {actor.endPose && actor.endPose !== actor.pose
                            ? `${actor.pose} → ${actor.endPose}`
                            : actor.pose}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveActor(actor.id)}
                        aria-label={`Remove ${actor.label}`}
                        className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {selectedActor ? (
              <div className="space-y-4 pt-2 border-t border-white/[0.08]">
                {/* Transform Sliders */}
                <div className="space-y-2.5">
                  <span className="block text-xs font-semibold text-zinc-200">
                    Manual Placement
                  </span>

                  <div className="grid grid-cols-3 gap-2">
                    {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                      <label key={axis} className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Pos {axis}
                        </span>
                        <input
                          type="number"
                          step="0.1"
                          value={selectedActor.position[idx]}
                          onChange={(e) => {
                            const next: [number, number, number] = [
                              ...selectedActor.position,
                            ];
                            next[idx] = Number(e.target.value) || 0;
                            onUpdateActor(selectedActor.id, { position: next });
                          }}
                          className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1 text-xs font-mono-tabular text-zinc-100 focus:outline-none focus:border-rose-500"
                        />
                      </label>
                    ))}
                  </div>

                  <label className="block">
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Rotation Y</span>
                      <span className="font-mono-tabular">
                        {Math.round((selectedActor.rotationY * 180) / Math.PI)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-Math.PI}
                      max={Math.PI}
                      step={0.05}
                      value={selectedActor.rotationY}
                      onChange={(e) =>
                        onUpdateActor(selectedActor.id, {
                          rotationY: Number(e.target.value),
                        })
                      }
                      className="w-full accent-rose-500"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Scale</span>
                      <span className="font-mono-tabular">
                        {selectedActor.scale.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.2}
                      step={0.05}
                      value={selectedActor.scale}
                      onChange={(e) =>
                        onUpdateActor(selectedActor.id, {
                          scale: Number(e.target.value),
                        })
                      }
                      className="w-full accent-rose-500"
                    />
                  </label>
                </div>

                {/* Face Atlas Expression Picker (characters & monsters) */}
                {(selectedActor.category === 'character' ||
                  selectedActor.category === 'monster') && (
                  <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                    <span className="block text-xs font-semibold text-zinc-200">
                      Face Atlas Expression
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {EXPRESSIONS.map((expr) => {
                        const active = selectedActor.expression === expr.id;
                        return (
                          <button
                            key={expr.id}
                            type="button"
                            onClick={() =>
                              onUpdateActor(selectedActor.id, {
                                expression: expr.id,
                              })
                            }
                            className={`rounded-md p-1 border text-center transition-colors cursor-pointer ${
                              active
                                ? 'border-rose-500 bg-rose-600/20'
                                : 'border-white/[0.08] bg-[#161A23] hover:border-white/[0.2]'
                            }`}
                          >
                            <img
                              src={getFacePreviewDataUrl(expr.id, resolvedSkin)}
                              alt={expr.label}
                              className="w-9 h-9 mx-auto rounded-sm object-cover"
                            />
                            <span className="block mt-1 text-[10px] text-zinc-300 truncate">
                              {expr.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Pose Selector */}
                {(selectedActor.category === 'character' ||
                  selectedActor.category === 'monster') && (
                  <div className="space-y-2 pt-2 border-t border-white/[0.08]">
                    <span className="block text-xs font-semibold text-zinc-200">
                      Animation Pose
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {POSES.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            onUpdateActor(selectedActor.id, { pose: p.id })
                          }
                          className={`px-2 py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                            selectedActor.pose === p.id
                              ? 'bg-rose-600 text-white'
                              : 'bg-[#171B24] text-zinc-300 hover:bg-[#1F2430]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>

                    <div className="pt-2 space-y-2">
                      <label className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Pose Transition (End Pose)
                        </span>
                        <select
                          value={selectedActor.endPose ?? ''}
                          onChange={(e) => {
                            const nextEnd = (e.target.value || undefined) as ActorPose | undefined;
                            onUpdateActor(selectedActor.id, {
                              endPose: nextEnd,
                              poseTransitionAt:
                                nextEnd !== undefined
                                  ? selectedActor.poseTransitionAt ?? 0.45
                                  : undefined,
                              poseTransitionDuration:
                                nextEnd !== undefined
                                  ? selectedActor.poseTransitionDuration ?? 0.35
                                  : undefined,
                            });
                          }}
                          className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                        >
                          <option value="">None (Hold Pose)</option>
                          {POSES.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      {selectedActor.endPose && selectedActor.endPose !== selectedActor.pose && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block">
                            <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                              <span>Start At</span>
                              <span className="font-mono-tabular">
                                {Math.round((selectedActor.poseTransitionAt ?? 0.45) * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={0.9}
                              step={0.05}
                              value={selectedActor.poseTransitionAt ?? 0.45}
                              onChange={(e) =>
                                onUpdateActor(selectedActor.id, {
                                  poseTransitionAt: Number(e.target.value),
                                })
                              }
                              className="w-full accent-rose-500"
                            />
                          </label>
                          <label className="block">
                            <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                              <span>Blend Time</span>
                              <span className="font-mono-tabular">
                                {(selectedActor.poseTransitionDuration ?? 0.35).toFixed(2)}s
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.15}
                              max={1.0}
                              step={0.05}
                              value={selectedActor.poseTransitionDuration ?? 0.35}
                              onChange={(e) =>
                                onUpdateActor(selectedActor.id, {
                                  poseTransitionDuration: Number(e.target.value),
                                })
                              }
                              className="w-full accent-rose-500"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Character Design Customizer */}
                {selectedActor.category === 'character' && (
                  <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                    <span className="block text-xs font-semibold text-zinc-200">
                      Character Design
                    </span>

                    <label className="block">
                      <span className="text-[11px] text-zinc-400 block mb-1">
                        Hair / Headgear
                      </span>
                      <select
                        value={resolvedHairStyle}
                        onChange={(e) =>
                          updateCharOverride({
                            hairStyle: e.target.value as CharacterConfig['hairStyle'],
                          })
                        }
                        className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                      >
                        <option value="fluffy_black">Fluffy Messy Spikes</option>
                        <option value="dreadlocks">Short Dreadlocks</option>
                        <option value="headband_spiky">Red Headband + Spiky</option>
                        <option value="cap_curls">Black Cap + Curls</option>
                        <option value="long_wavy_shades">Long Wavy + White Shades</option>
                        <option value="beanie_headphones">Star Beanie + Headphones</option>
                        <option value="hood_up_mask">Hood Up + Bangs</option>
                        <option value="hoodie">Dark Hoodie</option>
                        <option value="messy_curls">Messy Curls</option>
                        <option value="wolf_cut">Wolf Cut</option>
                        <option value="high_ponytail">High Ponytail</option>
                        <option value="long_hair">Long Waves</option>
                        <option value="bob">Sleek Bob</option>
                        <option value="bacon_hair">Sculpted Bacon Hair</option>
                        <option value="pigtails">Braided Pigtails</option>
                        <option value="short_spiky">Short Spiky</option>
                        <option value="cyber_headphones">Cyber Headphones</option>
                        <option value="crown_tiara">Royal Crown</option>
                        <option value="cap">Patrol Cap</option>
                        <option value="fedora">Fedora Hat</option>
                        <option value="top_hat">Top Hat</option>
                        <option value="horned_helmet">Horned Helm</option>
                        <option value="antlers">Antlers</option>
                        <option value="snail_hood">Snail Hood</option>
                        <option value="none">None</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[11px] text-zinc-400 block mb-1">
                        Accessory
                      </span>
                      <select
                        value={resolvedAccessory}
                        onChange={(e) =>
                          updateCharOverride({
                            accessory: e.target.value as AccessoryType,
                          })
                        }
                        className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                      >
                        <option value="sunglasses">Dark Sunglasses</option>
                        <option value="cross_chain">Silver Cross Chain</option>
                        <option value="crossbody_bag">Crossbody Bag</option>
                        <option value="wallet_chain">Silver Wallet Chain</option>
                        <option value="fingerless_gloves">Fingerless Gloves</option>
                        <option value="face_mask">Black Face Mask</option>
                        <option value="flashlight">Flashlight + Beam</option>
                        <option value="backpack">Backpack</option>
                        <option value="shoulder_pet">Shoulder Buddy</option>
                        <option value="katana_back">Back Katana</option>
                        <option value="gold_chain">Gold Chain</option>
                        <option value="cape">Hero/Royal Cape</option>
                        <option value="halo">Golden Halo</option>
                        <option value="keycard">Security Keycard</option>
                        <option value="scarf">Red Scarf</option>
                        <option value="glasses">Thick Glasses</option>
                        <option value="clipboard">Doctor Clipboard</option>
                        <option value="wings">Angel Wings</option>
                        <option value="visor">Dark Visor</option>
                        <option value="sign_noob">NOOB Sign</option>
                        <option value="none">None</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[11px] text-zinc-400 block mb-1">
                        Outfit & Clothing
                      </span>
                      <select
                        value={resolvedShirtLabel}
                        onChange={(e) =>
                          updateCharOverride({
                            shirtLabel: e.target.value || undefined,
                          })
                        }
                        className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                      >
                        <option value="">Clean Woven Tee</option>
                        <option value="STAR_TEE">Star Chest Tee</option>
                        <option value="CROP_STAR">Star Crop Top</option>
                        <option value="GRUNGE_TEE">Cyber-Sigil Grunge Tee</option>
                        <option value="GRUNGE_HOODIE">Cyber-Sigil Pullover Hoodie</option>
                        <option value="ZIP_HOODIE">Open Zip Hoodie + Tee</option>
                        <option value="WHITE_HOODIE">Street Zip Hoodie</option>
                        <option value="HOODIE">Pullover Hoodie</option>
                        <option value="STARS_PJ">Starry Pajamas</option>
                        <option value="FAIR_ISLE">Fair Isle Knit Sweater</option>
                        <option value="ARGYLE">Argyle Sweater Vest</option>
                        <option value="LAB_COAT">Doctor Lab Coat</option>
                        <option value="RIBBED_KNIT">Ribbed Turtleneck</option>
                        <option value="OVERALLS">Denim Overalls</option>
                        <option value="BATHROBE">Waffle Bathrobe</option>
                        <option value="PLAID">Plaid Flannel Overshirt</option>
                        <option value="VARSITY">Varsity Letterman</option>
                        <option value="TRENCH">Detective Trench Coat</option>
                        <option value="ROYAL">Royal Gold Tunic</option>
                        <option value="ROBLOX">ROBLOX Tee</option>
                        <option value="E">White "E" Logo</option>
                        <option value="R">Classic "R" Badge</option>
                        <option value="DUKE">DUKE Crest</option>
                        <option value="SUIT">Suit & Tie</option>
                        <option value="SKATER_V">Skater V-Neck</option>
                        <option value="VEST">Safety Vest</option>
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Pants Style
                        </span>
                        <select
                          value={resolvedPantsStyle}
                          onChange={(e) =>
                            updateCharOverride({
                              pantsStyle: e.target.value as CharacterConfig['pantsStyle'],
                            })
                          }
                          className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                        >
                          <option value="plain">Plain Cloth</option>
                          <option value="cargo_jeans">Cargo Jeans (3D Pockets)</option>
                          <option value="baggy_cargo">Baggy Street Cargos</option>
                          <option value="jeans">Denim Jeans</option>
                          <option value="ripped_jeans">Ripped Jeans + Belt</option>
                          <option value="stars_pj">Starry PJ Pants</option>
                          <option value="slacks">Pressed Slacks</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Arm Detail
                        </span>
                        <select
                          value={resolvedArmMark}
                          onChange={(e) =>
                            updateCharOverride({
                              armMark: e.target.value as CharacterConfig['armMark'],
                            })
                          }
                          className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                        >
                          <option value="none">Clean Skin</option>
                          <option value="dolphin_tattoo">Dolphin Tattoo</option>
                          <option value="bandage">Wrist Bandage</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Sleeve Cut
                        </span>
                        <select
                          value={resolvedSleeveStyle}
                          onChange={(e) =>
                            updateCharOverride({
                              sleeveStyle: (e.target.value || undefined) as CharacterConfig['sleeveStyle'],
                            })
                          }
                          className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                        >
                          <option value="">Auto (Match Top)</option>
                          <option value="short">Short Sleeve Tee</option>
                          <option value="long">Long Sleeve</option>
                          <option value="hoodie_zip">Hoodie Rib Sleeve</option>
                          <option value="sleeveless">Sleeveless</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Footwear
                        </span>
                        <select
                          value={resolvedShoeStyle}
                          onChange={(e) =>
                            updateCharOverride({
                              shoeStyle: (e.target.value || undefined) as CharacterConfig['shoeStyle'],
                            })
                          }
                          className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
                        >
                          <option value="">Default Sneakers</option>
                          <option value="white_chunky">White Chunky</option>
                          <option value="black_white">Black & White</option>
                          <option value="green_white">Green & White</option>
                          <option value="red_white">Red & White</option>
                          <option value="dress">Dark Dress Shoes</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Shirt Color
                        </span>
                        <input
                          type="color"
                          value={resolvedTorso}
                          onChange={(e) =>
                            updateCharOverride({ torsoColor: e.target.value })
                          }
                          className="w-full h-8 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Skin Tone
                        </span>
                        <input
                          type="color"
                          value={resolvedSkin}
                          onChange={(e) =>
                            updateCharOverride({ skinColor: e.target.value })
                          }
                          className="w-full h-8 rounded bg-transparent cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-500 pt-2">
                Click any actor in the 3D viewport or roster above to manually adjust its position, expression, or pose.
              </p>
            )}
          </>
        ) : (
          <div className="space-y-3.5">
            <label className="block">
              <span className="text-[11px] text-zinc-400 block mb-1">
                Scene Title
              </span>
              <input
                type="text"
                value={scene.title}
                onChange={(e) => onUpdateScene({ title: e.target.value })}
                className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-rose-500"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] text-zinc-400 block mb-1">
                  Start (s)
                </span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={scene.startTime}
                  onChange={(e) =>
                    onUpdateScene({ startTime: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs font-mono-tabular text-zinc-100"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-zinc-400 block mb-1">
                  End (s)
                </span>
                <input
                  type="number"
                  step="0.5"
                  min={scene.startTime + 0.5}
                  value={scene.endTime}
                  onChange={(e) =>
                    onUpdateScene({
                      endTime: Math.max(scene.startTime + 0.5, Number(e.target.value)),
                    })
                  }
                  className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs font-mono-tabular text-zinc-100"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[11px] text-zinc-400 block mb-1">
                Burned-In Vertical Caption
              </span>
              <textarea
                rows={2}
                value={scene.caption}
                onChange={(e) => onUpdateScene({ caption: e.target.value })}
                className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-rose-500"
              />
            </label>

            <label className="block">
              <span className="text-[11px] text-zinc-400 block mb-1">
                Location Stage
              </span>
              <select
                value={scene.locationPresetId}
                onChange={(e) =>
                  onUpdateScene({ locationPresetId: e.target.value })
                }
                className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
              >
                {locationPresets.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] text-zinc-400 block mb-1">
                Lighting Rig
              </span>
              <select
                value={scene.lightingMode}
                onChange={(e) =>
                  onUpdateScene({ lightingMode: e.target.value as LightingMode })
                }
                className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
              >
                {LIGHTING_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] text-zinc-400 block mb-1">
                Camera Choreography
              </span>
              <select
                value={scene.cameraMove}
                onChange={(e) =>
                  onUpdateScene({ cameraMove: e.target.value as CameraMoveType })
                }
                className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
              >
                {CAMERA_MOVES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Camera FOV</span>
                <span className="font-mono-tabular">{scene.cameraFov}°</span>
              </div>
              <input
                type="range"
                min={42}
                max={82}
                step={1}
                value={scene.cameraFov}
                onChange={(e) =>
                  onUpdateScene({ cameraFov: Number(e.target.value) })
                }
                className="w-full accent-rose-500"
              />
            </label>

            <label className="block">
              <span className="text-[11px] text-zinc-400 block mb-1">
                Horror Effect
              </span>
              <select
                value={scene.effect}
                onChange={(e) =>
                  onUpdateScene({ effect: e.target.value as SceneEffect })
                }
                className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
              >
                {EFFECTS.map((ef) => (
                  <option key={ef.id} value={ef.id}>
                    {ef.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] text-zinc-400 block mb-1">
                Character Voice
              </span>
              <select
                value={scene.voiceRole ?? 'narrator'}
                onChange={(e) =>
                  onUpdateScene({ voiceRole: e.target.value as VoiceRole })
                }
                className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="narrator">Narrator (Jenny)</option>
                <option value="usher_whisper">Whisper / Deep (Guy)</option>
                <option value="elder_male">Authority Male (Guy)</option>
                <option value="doctor_female">Female Lead (Aria)</option>
                <option value="friend_female">Youth / Peer (Ana)</option>
              </select>
            </label>

            <button
              type="button"
              onClick={onCaptureViewportCamera}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-[#1D222E] hover:bg-[#262D3C] border border-white/[0.08] text-xs font-medium text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              Save Current Orbit Camera to Scene
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
