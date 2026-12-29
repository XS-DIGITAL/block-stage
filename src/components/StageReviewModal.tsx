import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Film,
  Mic,
  Play,
  RefreshCw,
  Repeat,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { STAGE_META, STYLE_BIBLE_VARIATIONS } from '../data/pipelineDefaults';
import { getFacePreviewDataUrl } from '../engine/proceduralTextures';
import {
  ActorPose,
  CaptionStyle,
  FaceExpression,
  LightingMode,
  PipelineStageNumber,
  PipelineState,
  SceneEffect,
  SceneSoundCue,
  StoryProject,
  StudioPreset,
  StudioScene,
  StyleBibleConfig,
} from '../types/studio';

interface StageReviewModalProps {
  stage: PipelineStageNumber;
  pipeline: PipelineState;
  project: StoryProject;
  presets: StudioPreset[];
  activeSceneId: string;
  isBusy: boolean;
  isSynthesizingAudio: boolean;
  loopSingleShot: boolean;
  onClose: () => void;
  onSelectStage: (stage: PipelineStageNumber) => void;
  onUpdatePipeline: (patch: Partial<PipelineState>) => void;
  onRunStageAI: (stage: PipelineStageNumber, feedback?: string) => void;
  onApproveStage: (stage: PipelineStageNumber) => void;
  onTestCastLook: (
    presetId: string,
    expression: FaceExpression,
    pose: ActorPose
  ) => void;
  onFocusSet: (locationPresetId: string, lightingMode: LightingMode, fly?: boolean) => void;
  onCaptureHeroFrame: (locationPresetId: string) => void;
  onJumpToScene: (sceneId: string) => void;
  onPlaySingleShot: (sceneId: string) => void;
  onToggleLoopSingleShot: () => void;
  onRetimeScene: (sceneId: string, newDuration: number) => void;
  onUpdateSceneById: (sceneId: string, patch: Partial<StudioScene>) => void;
  onPreviewSoundCue: (cue: SceneSoundCue) => void;
  onGenerateTTS: () => void;
  onPreviewFullVideo?: () => void;
  onExportVideo: () => void;
}

const LINEUP_EXPRESSIONS: { id: FaceExpression; label: string }[] = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'happy', label: 'Happy Grin' },
  { id: 'happy_squint', label: 'Squint Smile' },
  { id: 'smug', label: 'Smug' },
  { id: 'terrified', label: 'Shocked' },
  { id: 'screaming', label: 'Screaming' },
  { id: 'crying', label: 'Crying' },
  { id: 'blush', label: 'Blush' },
  { id: 'worried', label: 'Worried' },
  { id: 'dizzy_spiral', label: 'Dizzy' },
];

const LINEUP_POSES: { id: ActorPose; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Walk' },
  { id: 'run', label: 'Run' },
  { id: 'arms_up_panic', label: 'Arms-Up Panic' },
  { id: 'hands_head', label: 'Hands on Head' },
  { id: 'shrug', label: 'Shrug' },
  { id: 'cheer', label: 'Cheer Jump' },
  { id: 'recoil', label: 'Recoil' },
  { id: 'think', label: 'Think' },
  { id: 'point', label: 'Point' },
  { id: 'crouch', label: 'Crouch' },
  { id: 'sit', label: 'Sit' },
  { id: 'fall_over', label: 'Fall Over' },
  { id: 'frozen', label: 'Frozen' },
];

export const StageReviewModal: React.FC<StageReviewModalProps> = ({
  stage,
  pipeline,
  project,
  presets,
  activeSceneId,
  isBusy,
  isSynthesizingAudio,
  loopSingleShot,
  onClose,
  onSelectStage,
  onUpdatePipeline,
  onRunStageAI,
  onApproveStage,
  onTestCastLook,
  onFocusSet,
  onCaptureHeroFrame,
  onJumpToScene,
  onPlaySingleShot,
  onToggleLoopSingleShot,
  onRetimeScene,
  onUpdateSceneById,
  onPreviewSoundCue,
  onGenerateTTS,
  onPreviewFullVideo,
  onExportVideo,
}) => {
  const [reviseInput, setReviseInput] = useState('');
  const [showSafeOverlay, setShowSafeOverlay] = useState(true);
  const [selectedTestPose, setSelectedTestPose] = useState<Record<string, ActorPose>>({});
  const [selectedTestExpr, setSelectedTestExpr] = useState<Record<string, FaceExpression>>({});

  const meta = STAGE_META.find((s) => s.stage === stage) ?? STAGE_META[0];
  const isApproved = pipeline.approvedStages.includes(stage);

  // Stage 6 live animatic pacing telemetry
  const animaticTelemetry = useMemo(() => {
    const durations = project.scenes.map((s) =>
      Number(Math.max(0.3, s.endTime - s.startTime).toFixed(2))
    );
    const total = durations.reduce((a, b) => a + b, 0);
    const avg = durations.length > 0 ? total / durations.length : 0;
    const sorted = [...durations].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length === 0
        ? 0
        : sorted.length % 2 === 1
          ? sorted[mid]
          : (sorted[mid - 1] + sorted[mid]) / 2;

    const overTwoSecIds = project.scenes
      .filter((s) => s.endTime - s.startTime > 2.05 && !s.isBreather)
      .map((s) => s.id);

    const repeatedFramingIds: string[] = [];
    for (let i = 1; i < project.scenes.length; i++) {
      const prev = project.scenes[i - 1];
      const curr = project.scenes[i];
      const prevKey = prev.shotType || prev.cameraMove;
      const currKey = curr.shotType || curr.cameraMove;
      if (prevKey && currKey && prevKey === currKey) {
        repeatedFramingIds.push(curr.id);
      }
    }

    return {
      avg,
      median,
      overTwoSecIds,
      repeatedFramingIds,
    };
  }, [project.scenes]);

  // Stage 7 scene groups (3-6 shots per group -> chunk of 4 shots)
  const sceneGroups = useMemo(() => {
    const groups: StudioScene[][] = [];
    const chunkSize = 4;
    for (let i = 0; i < project.scenes.length; i += chunkSize) {
      groups.push(project.scenes.slice(i, i + chunkSize));
    }
    return groups;
  }, [project.scenes]);

  const activeGroupIndex = Math.min(
    pipeline.activeSceneGroupIndex,
    Math.max(0, sceneGroups.length - 1)
  );
  const activeGroup = sceneGroups[activeGroupIndex] ?? [];

  const activeScene =
    project.scenes.find((s) => s.id === activeSceneId) ?? project.scenes[0];

  const canApproveStage = useMemo(() => {
    if (stage === 3) {
      return pipeline.cast.length === 0 || pipeline.cast.every((c) => c.approved);
    }
    if (stage === 4) {
      return pipeline.sets.length === 0 || pipeline.sets.every((s) => s.approved);
    }
    return true;
  }, [stage, pipeline.cast, pipeline.sets]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-lg bg-[#11141B] border border-white/[0.12] shadow-2xl overflow-hidden">
        {/* Modal Header + Stage Switcher */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#151922] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <span className="font-mono-tabular uppercase">
                Stage {meta.stage} of 8
              </span>
              <span aria-hidden="true">·</span>
              <span>{isApproved ? 'Approved' : 'Awaiting Your Approval'}</span>
            </div>
            <h2 className="font-display text-base font-bold text-white truncate">
              {meta.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            {STAGE_META.map((s) => {
              const done = pipeline.approvedStages.includes(s.stage);
              const curr = s.stage === stage;
              return (
                <button
                  key={s.stage}
                  type="button"
                  onClick={() => onSelectStage(s.stage)}
                  title={`${s.stage}. ${s.title}`}
                  className={`px-2 py-1 rounded text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                    curr
                      ? 'bg-rose-600 text-white'
                      : done
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-[#1D222E] text-zinc-400 hover:text-white'
                  }`}
                >
                  {s.stage}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close stage review"
              className="ml-2 p-1.5 rounded bg-[#1D222E] text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* AI Note & Stage Context Bar */}
        <div className="px-5 py-2.5 border-b border-white/[0.06] bg-[#131720] flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-zinc-300 max-w-2xl">{meta.description}</p>
          <button
            type="button"
            onClick={() => onRunStageAI(stage, reviseInput.trim() || undefined)}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#222836] hover:bg-[#2C3447] disabled:opacity-50 text-xs font-medium text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className={`w-3.5 h-3.5 text-rose-400 ${isBusy ? 'animate-spin' : ''}`} />
            {isBusy ? 'AI Working...' : `Regenerate Stage ${stage} (AI)`}
          </button>
        </div>

        {/* Main Scrollable Stage Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* STAGE 1: BEAT SHEET */}
          {stage === 1 && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-md border border-white/[0.08]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#161B26] text-zinc-400 border-b border-white/[0.08]">
                    <tr>
                      <th className="px-3 py-2 font-medium">#</th>
                      <th className="px-3 py-2 font-medium">Narration Line</th>
                      <th className="px-3 py-2 font-medium">What We See</th>
                      <th className="px-3 py-2 font-medium">Location</th>
                      <th className="px-3 py-2 font-medium">Characters</th>
                      <th className="px-3 py-2 font-medium">Effect / Gag</th>
                      <th className="px-3 py-2 font-medium">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {pipeline.beats.map((b) => (
                      <tr key={b.beatNumber} className="bg-[#12161F]">
                        <td className="px-3 py-2 font-mono-tabular text-zinc-400">
                          {b.beatNumber}
                        </td>
                        <td className="px-3 py-2 text-zinc-100 min-w-[210px]">
                          {b.narrationLine}
                        </td>
                        <td className="px-3 py-2 text-zinc-300 min-w-[200px]">
                          {b.whatWeSee}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular text-zinc-400">
                          {b.location}
                        </td>
                        <td className="px-3 py-2 text-zinc-300">{b.characters}</td>
                        <td className="px-3 py-2 text-amber-300/90">
                          {b.effectOrGag}
                        </td>
                        <td className="px-3 py-2 font-mono-tabular text-rose-300">
                          {b.beatType}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-zinc-400">
                Word count:{' '}
                <span className="font-mono-tabular text-zinc-200">
                  {
                    pipeline.beats
                      .map((b) => b.narrationLine)
                      .join(' ')
                      .split(/\s+/)
                      .filter(Boolean).length
                  }{' '}
                  words
                </span>{' '}
                · Target runtime {pipeline.targetRuntime}s
              </p>
            </div>
          )}

          {/* STAGE 2: SHOT LIST + STORYBOARD THUMBNAIL GRID */}
          {stage === 2 && (
            <div className="space-y-4">
              {pipeline.shots.length === 0 ? (
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-6 text-center space-y-3">
                  <p className="text-sm text-zinc-200">
                    Click <strong>Regenerate Stage 2 (AI)</strong> above to break your approved Stage 1 beats into a fast-cut shot list and 3D blocking scenes.
                  </p>
                </div>
              ) : (
                <>
                  {/* Storyboard 9:16 Placeholders */}
                  <div>
                    <h3 className="text-xs font-semibold text-zinc-200 mb-2">
                      9:16 Storyboard Preview ({pipeline.shots.length} shots)
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                      {pipeline.shots.map((shot) => (
                        <button
                          key={shot.shotNumber}
                          type="button"
                          onClick={() => onJumpToScene(shot.sceneId)}
                          className="rounded-md bg-[#161A23] border border-white/[0.08] hover:border-rose-500/60 p-2 text-left transition-colors cursor-pointer"
                        >
                          <div className="aspect-[9/16] rounded bg-[#0B0D11] border border-white/[0.06] relative flex flex-col justify-between p-1.5 overflow-hidden">
                            <div className="text-[9px] font-mono-tabular text-zinc-400 flex justify-between">
                              <span>#{shot.shotNumber}</span>
                              <span>{shot.duration.toFixed(1)}s</span>
                            </div>
                            {/* Silhouette & Camera angle SVG placeholder */}
                            <svg viewBox="0 0 90 130" className="w-full h-24">
                              <rect x="0" y="96" width="90" height="34" fill="#182030" />
                              <rect x="33" y="42" width="24" height="30" rx="2" fill="#38bdf8" opacity="0.7" />
                              <rect x="36" y="20" width="18" height="18" rx="3" fill="#f5cfa0" opacity="0.9" />
                              <rect x="34" y="74" width="10" height="24" fill="#1e3a8a" opacity="0.8" />
                              <rect x="46" y="74" width="10" height="24" fill="#1e3a8a" opacity="0.8" />
                              <rect x="8" y="8" width="74" height="14" stroke="#fde047" strokeDasharray="3 2" fill="none" opacity="0.55" />
                            </svg>
                            <div className="text-[9px] text-amber-300 truncate text-center">
                              {shot.narrationWords}
                            </div>
                          </div>
                          <p className="mt-1.5 text-[10px] font-medium text-zinc-200 truncate">
                            {shot.shotType}
                          </p>
                          <p className="text-[10px] font-mono-tabular text-zinc-400 truncate">
                            {shot.fov}° · {shot.cameraMove}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Shot Table */}
                  <div className="overflow-x-auto rounded-md border border-white/[0.08]">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-[#161B26] text-zinc-400 border-b border-white/[0.08]">
                        <tr>
                          <th className="px-2.5 py-2">Shot</th>
                          <th className="px-2.5 py-2">Start</th>
                          <th className="px-2.5 py-2">Dur</th>
                          <th className="px-2.5 py-2">Words</th>
                          <th className="px-2.5 py-2">Shot Type</th>
                          <th className="px-2.5 py-2">Height / Angle</th>
                          <th className="px-2.5 py-2">FOV</th>
                          <th className="px-2.5 py-2">Move</th>
                          <th className="px-2.5 py-2">Animates / FX</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {pipeline.shots.map((s) => (
                          <tr
                            key={s.shotNumber}
                            onClick={() => onJumpToScene(s.sceneId)}
                            className="bg-[#12161F] hover:bg-[#19202D] cursor-pointer"
                          >
                            <td className="px-2.5 py-1.5 font-mono-tabular">#{s.shotNumber}</td>
                            <td className="px-2.5 py-1.5 font-mono-tabular">{s.startTime.toFixed(1)}s</td>
                            <td className="px-2.5 py-1.5 font-mono-tabular">{s.duration.toFixed(2)}s</td>
                            <td className="px-2.5 py-1.5 text-zinc-100 max-w-[180px] truncate">{s.narrationWords}</td>
                            <td className="px-2.5 py-1.5 text-rose-300">{s.shotType}</td>
                            <td className="px-2.5 py-1.5 text-zinc-400">{s.cameraHeight} · {s.cameraAngle}</td>
                            <td className="px-2.5 py-1.5 font-mono-tabular">{s.fov}°</td>
                            <td className="px-2.5 py-1.5 text-zinc-300">{s.cameraMove}</td>
                            <td className="px-2.5 py-1.5 text-zinc-400">{s.whatAnimates} ({s.effectOverlay})</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* STAGE 3: CHARACTER & PROP LINEUP */}
          {stage === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {pipeline.cast.map((member) => {
                  const preset = presets.find((p) => p.id === member.presetId);
                  const skin = preset?.character?.skinColor ?? '#f5cfa0';
                  const curExpr =
                    selectedTestExpr[member.presetId] ??
                    preset?.character?.defaultExpression ??
                    'neutral';
                  const curPose = selectedTestPose[member.presetId] ?? 'idle';

                  return (
                    <div
                      key={member.presetId}
                      className="rounded-md bg-[#161A23] border border-white/[0.08] p-3.5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-white">
                            {member.name}
                          </h3>
                          <p className="text-[11px] text-zinc-400">
                            {member.outfitSummary}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdatePipeline({
                              cast: pipeline.cast.map((c) =>
                                c.presetId === member.presetId
                                  ? { ...c, approved: !c.approved }
                                  : c
                              ),
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                            member.approved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#222836] hover:bg-[#2C3447] text-zinc-200'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          {member.approved ? 'Approved' : 'Approve Character'}
                        </button>
                      </div>

                      {member.category === 'character' ? (
                        <>
                          {/* 9-Expression Decal Grid */}
                          <div>
                            <span className="text-[10px] font-medium text-zinc-400 block mb-1.5">
                              Expression Decals (click to preview live in 3D)
                            </span>
                            <div className="grid grid-cols-9 gap-1">
                              {LINEUP_EXPRESSIONS.map((ex) => (
                                <button
                                  key={ex.id}
                                  type="button"
                                  title={ex.label}
                                  onClick={() => {
                                    setSelectedTestExpr((p) => ({
                                      ...p,
                                      [member.presetId]: ex.id,
                                    }));
                                    onTestCastLook(member.presetId, ex.id, curPose);
                                  }}
                                  className={`rounded p-0.5 border cursor-pointer ${
                                    curExpr === ex.id
                                      ? 'border-rose-500 bg-rose-600/20'
                                      : 'border-white/[0.08] bg-[#0B0D11]'
                                  }`}
                                >
                                  <img
                                    src={getFacePreviewDataUrl(ex.id, skin)}
                                    alt={ex.label}
                                    className="w-full aspect-square rounded-sm object-cover"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Animation Clip Tester */}
                          <div>
                            <span className="text-[10px] font-medium text-zinc-400 block mb-1.5">
                              Test Animation Clip
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {LINEUP_POSES.map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTestPose((prev) => ({
                                      ...prev,
                                      [member.presetId]: p.id,
                                    }));
                                    onTestCastLook(member.presetId, curExpr, p.id);
                                  }}
                                  className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer ${
                                    curPose === p.id
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-[#1D222E] text-zinc-300 hover:bg-[#272E3D]'
                                  }`}
                                >
                                  {p.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onTestCastLook(member.presetId, 'neutral', 'idle')}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1D222E] hover:bg-[#272E3D] text-xs text-zinc-200 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                          Inspect 3D Creature / Prop in Viewport
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {!canApproveStage && (
                <p className="text-xs text-amber-300">
                  Approve each character & creature individually above before moving to Stage 4.
                </p>
              )}
            </div>
          )}

          {/* STAGE 4: 3D SETS & LIGHTING TOGGLES */}
          {stage === 4 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {pipeline.sets.map((setItem) => (
                <div
                  key={setItem.locationPresetId}
                  className="rounded-md bg-[#161A23] border border-white/[0.08] p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        {setItem.name}
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        {setItem.lookNotes}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePipeline({
                          sets: pipeline.sets.map((s) =>
                            s.locationPresetId === setItem.locationPresetId
                              ? { ...s, approved: !s.approved }
                              : s
                          ),
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        setItem.approved
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#222836] hover:bg-[#2C3447] text-zinc-200'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      {setItem.approved ? 'Approved' : 'Approve Set'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onFocusSet(setItem.locationPresetId, setItem.lightingMode, true)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Camera-Fly Preview
                    </button>

                    {(
                      [
                        { mode: 'bright_toy_day', label: 'Day' },
                        { mode: 'snow_day', label: 'Snow' },
                        { mode: 'daylight_clear', label: 'Interior' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => {
                          onUpdatePipeline({
                            sets: pipeline.sets.map((s) =>
                              s.locationPresetId === setItem.locationPresetId
                                ? { ...s, lightingMode: opt.mode }
                                : s
                            ),
                          });
                          onFocusSet(setItem.locationPresetId, opt.mode, false);
                        }}
                        className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                          setItem.lightingMode === opt.mode
                            ? 'bg-[#2B3347] text-white border border-white/20'
                            : 'bg-[#1D222E] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STAGE 5: HERO TEST FRAMES + STYLE_BIBLE */}
          {stage === 5 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {STYLE_BIBLE_VARIATIONS.map((variant: StyleBibleConfig) => {
                    const active = pipeline.styleBible.id === variant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => onUpdatePipeline({ styleBible: variant })}
                        className={`px-3 py-1.5 rounded text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-rose-600/20 border-rose-500 text-white'
                            : 'bg-[#161A23] border-white/[0.08] text-zinc-300 hover:border-white/[0.2]'
                        }`}
                      >
                        {variant.name} · Sat {Math.round(variant.saturation * 100)}% · DOF{' '}
                        {Math.round(variant.dofStrength * 100)}%
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSafeOverlay}
                    onChange={(e) => setShowSafeOverlay(e.target.checked)}
                    className="accent-rose-500"
                  />
                  Caption Safe Overlay
                </label>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Side-by-Side 1080x1920 Test Renders */}
                <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {pipeline.sets.map((setItem) => {
                    const frameUrl = pipeline.stage5Frames[setItem.locationPresetId];
                    return (
                      <div
                        key={setItem.locationPresetId}
                        className="rounded-md bg-[#161A23] border border-white/[0.08] p-2.5 space-y-2"
                      >
                        <div className="aspect-[9/16] rounded bg-[#0B0D11] relative overflow-hidden flex items-center justify-center">
                          {frameUrl ? (
                            <img
                              src={frameUrl}
                              alt={setItem.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[11px] text-zinc-500 text-center px-2">
                              No test frame yet
                            </span>
                          )}
                          {showSafeOverlay && (
                            <div className="pointer-events-none absolute inset-x-2 top-[8%] h-[14%] border border-dashed border-amber-300/70 rounded-sm" />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-medium text-zinc-200 truncate">
                            {setItem.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => onCaptureHeroFrame(setItem.locationPresetId)}
                            className="px-2 py-1 rounded bg-[#222836] hover:bg-[#2B3347] text-[10px] font-medium text-white shrink-0 cursor-pointer"
                          >
                            Render 9:16
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Inspection Checklist */}
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3.5 space-y-2.5">
                  <h3 className="text-xs font-semibold text-white">
                    STYLE_BIBLE Checklist
                  </h3>
                  <ul className="space-y-2 text-xs text-zinc-300">
                    <li>1. Perspective: Wide-lens distortion readable on close-ups.</li>
                    <li>2. Lighting: Strong directional sun + blue-ish sky shadow fill.</li>
                    <li>3. Depth of Field: Background & foreground edges gently softened.</li>
                    <li>4. Saturation: +10-15% toy-bright color boost over neutral.</li>
                    <li>5. Caption Safe Zone: Faces stay inside middle two-thirds.</li>
                  </ul>
                  <div className="pt-2 border-t border-white/[0.08] text-[11px] font-mono-tabular text-zinc-400">
                    Active: {pipeline.styleBible.name}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 6: ANIMATIC & RETIME CONTROLS */}
          {stage === 6 && (
            <div className="space-y-4">
              {/* Live Pacing Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3">
                  <span className="text-[11px] text-zinc-400 block">
                    Avg Shot Length
                  </span>
                  <span className="font-mono-tabular text-lg font-bold text-white">
                    {animaticTelemetry.avg.toFixed(2)}s
                  </span>
                </div>
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3">
                  <span className="text-[11px] text-zinc-400 block">
                    Median Shot Length
                  </span>
                  <span className="font-mono-tabular text-lg font-bold text-emerald-300">
                    {animaticTelemetry.median.toFixed(2)}s
                  </span>
                </div>
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3">
                  <span className="text-[11px] text-zinc-400 block">
                    Shots &gt; 2.0s Flag
                  </span>
                  <span className="font-mono-tabular text-lg font-bold text-amber-300">
                    {animaticTelemetry.overTwoSecIds.length}
                  </span>
                </div>
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3">
                  <span className="text-[11px] text-zinc-400 block">
                    Repeated Framing
                  </span>
                  <span className="font-mono-tabular text-lg font-bold text-rose-300">
                    {animaticTelemetry.repeatedFramingIds.length}
                  </span>
                </div>
              </div>

              {/* Active Shot Duration Slider & Single Shot Playback */}
              {activeScene && (
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-white">
                        Selected Shot: {activeScene.title}
                      </span>
                      <span className="ml-2 text-xs font-mono-tabular text-zinc-400">
                        {(activeScene.endTime - activeScene.startTime).toFixed(2)}s
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onPlaySingleShot(activeScene.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        Play One Shot
                      </button>
                      <button
                        type="button"
                        onClick={onToggleLoopSingleShot}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                          loopSingleShot
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-[#222836] text-zinc-300'
                        }`}
                      >
                        <Repeat className="w-3 h-3" />
                        Loop One Shot
                      </button>
                    </div>
                  </div>

                  <label className="block">
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Shot Duration Slider</span>
                      <span className="font-mono-tabular">
                        {(activeScene.endTime - activeScene.startTime).toFixed(2)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={4.5}
                      step={0.05}
                      value={Number((activeScene.endTime - activeScene.startTime).toFixed(2))}
                      onChange={(e) =>
                        onRetimeScene(activeScene.id, Number(e.target.value))
                      }
                      className="w-full accent-rose-500"
                    />
                  </label>
                </div>
              )}

              {/* Clickable Shot Timeline */}
              <div className="space-y-1.5">
                {project.scenes.map((sc, idx) => {
                  const dur = sc.endTime - sc.startTime;
                  const isOver = animaticTelemetry.overTwoSecIds.includes(sc.id);
                  const isDup = animaticTelemetry.repeatedFramingIds.includes(sc.id);
                  const isSel = sc.id === activeSceneId;

                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => onJumpToScene(sc.id)}
                      className={`w-full text-left rounded px-3 py-2 border flex items-center justify-between gap-2 text-xs cursor-pointer ${
                        isSel
                          ? 'bg-[#221924] border-rose-500 text-white'
                          : 'bg-[#161A23] border-white/[0.06] text-zinc-300 hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-tabular text-zinc-400">
                          #{idx + 1}
                        </span>
                        <span className="truncate font-medium">
                          {sc.narrationSegment || sc.caption || sc.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono-tabular">
                        {(isOver || isDup) && (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <AlertTriangle className="w-3 h-3" />
                            {isOver ? '>2s' : ''} {isDup ? 'Repeat' : ''}
                          </span>
                        )}
                        <span>{dur.toFixed(2)}s</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STAGE 7: SCENE-BY-SCENE POLISH & FX */}
          {stage === 7 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {sceneGroups.map((_, gIdx) => {
                    const done = pipeline.approvedSceneGroups.includes(gIdx);
                    const curr = gIdx === activeGroupIndex;
                    return (
                      <button
                        key={gIdx}
                        type="button"
                        onClick={() =>
                          onUpdatePipeline({ activeSceneGroupIndex: gIdx })
                        }
                        className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
                          curr
                            ? 'bg-rose-600 text-white'
                            : done
                              ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-[#1D222E] text-zinc-300'
                        }`}
                      >
                        Scene Group {gIdx + 1} {done ? '✓' : ''}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (activeGroup[0]) onPlaySingleShot(activeGroup[0].id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#222836] hover:bg-[#2C3447] text-xs font-medium text-white cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Preview Scene Group
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextApproved = Array.from(
                        new Set([...pipeline.approvedSceneGroups, activeGroupIndex])
                      );
                      const nextGroup = Math.min(
                        sceneGroups.length - 1,
                        activeGroupIndex + 1
                      );
                      onUpdatePipeline({
                        approvedSceneGroups: nextApproved,
                        activeSceneGroupIndex: nextGroup,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve Scene Group {activeGroupIndex + 1}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {activeGroup.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-md bg-[#161A23] border border-white/[0.08] p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onJumpToScene(sc.id)}
                        className="text-left text-xs font-semibold text-white hover:text-rose-300 cursor-pointer"
                      >
                        {sc.title} · {(sc.endTime - sc.startTime).toFixed(2)}s
                      </button>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {sc.narrationSegment || sc.caption}
                      </p>
                    </div>

                    <select
                      value={sc.effect}
                      onChange={(e) =>
                        onUpdateSceneById(sc.id, {
                          effect: e.target.value as SceneEffect,
                        })
                      }
                      className="rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1 text-xs text-zinc-100"
                    >
                      <option value="none">FX: None</option>
                      <option value="freeze_pause">Freeze + Pause Icon</option>
                      <option value="star_burst">Impact Star Burst</option>
                      <option value="smoke_puff">Smoke Puff</option>
                      <option value="impact_shake">Impact Shake (3-4f)</option>
                      <option value="snow_particles">Snow Particles</option>
                      <option value="vignette_pulse">Vignette Pulse</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAGE 8: CAPTIONS, SOUND CUES & EXPORT */}
          {stage === 8 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Caption Style Selector */}
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3.5 space-y-2.5">
                  <h3 className="text-xs font-semibold text-white">
                    Burned-In Caption Style
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: 'word_lower_mid' as CaptionStyle,
                          title: 'Style A: Word Pop',
                          desc: 'One yellow word at a time, centered lower-middle',
                        },
                        {
                          id: 'phrase_top' as CaptionStyle,
                          title: 'Style B: Top Phrase',
                          desc: '2–5 word phrases in top 18%, key words in CAPS',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdatePipeline({
                            styleBible: {
                              ...pipeline.styleBible,
                              captionStyle: opt.id,
                            },
                          })
                        }
                        className={`text-left rounded p-2.5 border cursor-pointer ${
                          pipeline.styleBible.captionStyle === opt.id
                            ? 'bg-rose-600/20 border-rose-500 text-white'
                            : 'bg-[#0B0D11] border-white/[0.08] text-zinc-300'
                        }`}
                      >
                        <span className="block text-xs font-semibold">
                          {opt.title}
                        </span>
                        <span className="block text-[11px] text-zinc-400 mt-0.5">
                          {opt.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Audio, Preview & 1080x1920 Export */}
                <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3.5 space-y-2.5">
                  <h3 className="text-xs font-semibold text-white">
                    Voiceover & 1080×1920 30fps Export
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onGenerateTTS}
                      disabled={isSynthesizingAudio}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#222836] hover:bg-[#2B3347] text-xs font-medium text-white cursor-pointer"
                    >
                      <Mic className="w-3.5 h-3.5 text-rose-400" />
                      {isSynthesizingAudio ? 'Synthesizing Grok TTS...' : 'Synthesize Grok TTS'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (onPreviewFullVideo) {
                          onPreviewFullVideo();
                        } else if (project.scenes[0]) {
                          onJumpToScene(project.scenes[0].id);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#222836] hover:bg-[#2B3347] text-xs font-medium text-white cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Preview Before Export
                    </button>

                    <button
                      type="button"
                      onClick={onExportVideo}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5" />
                      Export 1080×1920 Video
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Exports at 1080×1920 30fps with active Style Bible grading and selected Caption Style.
                  </p>
                </div>
              </div>

              {/* Sound Cue Markers */}
              <div className="rounded-md bg-[#161A23] border border-white/[0.08] p-3.5 space-y-2">
                <span className="text-xs font-semibold text-white block">
                  Shot Cue Markers (Optional Timing Audition)
                </span>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {project.scenes.map((sc) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-2 text-xs bg-[#0B0D11] rounded px-2.5 py-1.5"
                    >
                      <span className="truncate text-zinc-200">{sc.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={sc.soundCue ?? 'none'}
                          onChange={(e) =>
                            onUpdateSceneById(sc.id, {
                              soundCue: e.target.value as SceneSoundCue,
                            })
                          }
                          className="rounded bg-[#161A23] border border-white/[0.1] px-2 py-0.5 text-[11px] text-zinc-200"
                        >
                          <option value="none">No SFX</option>
                          <option value="whoosh">Whoosh (Whip/Cut)</option>
                          <option value="boom">Boom (Impact)</option>
                          <option value="poof">Poof (Pop/Transform)</option>
                          <option value="gasp">Gasp (Shock)</option>
                          <option value="bonk">Bonk (Slapstick Hit)</option>
                          <option value="ding">Ding (Reveal/Idea)</option>
                          <option value="sparkle">Sparkle (Win/Magic)</option>
                          <option value="rise">Riser (Escalation)</option>
                          <option value="glitch">Glitch (Rule Twist)</option>
                          <option value="sneeze">Sneeze</option>
                          <option value="footsteps">Footsteps</option>
                          <option value="door_slam">Door Slam</option>
                          <option value="pause_freeze">Pause Pop</option>
                        </select>
                        {sc.soundCue && sc.soundCue !== 'none' && (
                          <button
                            type="button"
                            onClick={() => onPreviewSoundCue(sc.soundCue!)}
                            className="p-1 rounded bg-[#222836] text-zinc-200 hover:text-white cursor-pointer"
                            title="Audition cue"
                          >
                            <Volume2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer: Ask AI to Revise OR Approve & Advance */}
        <div className="px-5 py-3 border-t border-white/[0.08] bg-[#151922] flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[220px] flex items-center gap-2">
            <input
              type="text"
              value={reviseInput}
              onChange={(e) => setReviseInput(e.target.value)}
              placeholder={`Ask AI to revise Stage ${stage} (e.g. "make beat 4 funnier" or "short 0.6s cuts")...`}
              className="flex-1 rounded bg-[#0B0D11] border border-white/[0.1] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
            />
            <button
              type="button"
              onClick={() => {
                onRunStageAI(stage, reviseInput.trim());
                setReviseInput('');
              }}
              disabled={isBusy || !reviseInput.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#222836] hover:bg-[#2C3447] disabled:opacity-40 text-xs font-medium text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Revise
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-[#1D222E] hover:bg-[#262D3C] text-xs font-medium text-zinc-300 cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!canApproveStage}
              onClick={() => onApproveStage(stage)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              {stage < 8
                ? `Approve Stage ${stage} & Continue →`
                : 'Approve Final Master'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
