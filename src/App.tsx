import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  FileJson,
  Maximize2,
  MousePointer,
  Move,
  PanelLeft,
  PanelRight,
  RotateCw,
  Scaling,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AiIntegrationsModal, ChatbotProviderId } from './components/AiIntegrationsModal';
import { DirectorPanel } from './components/DirectorPanel';
import { PipelinePanel } from './components/PipelinePanel';
import { PresetLibraryPanel } from './components/PresetLibraryPanel';
import { SceneInspector } from './components/SceneInspector';
import { StageReviewModal } from './components/StageReviewModal';
import { StudioViewport, StudioViewportHandle } from './components/StudioViewport';
import { TimelineDock } from './components/TimelineDock';
import { DEFAULT_PRESETS } from './data/defaultPresets';
import { INITIAL_PIPELINE_STATE } from './data/pipelineDefaults';
import { TWIN_ECHO_PROJECT } from './data/twinEchoStoryProject';
import { TWO_KEYS_PART_1_PROJECT } from './data/twoKeysStoryProject';
import { USHER_PART_1_PROJECT, USHER_PART_2_PROJECT } from './data/usherStoryProjects';
import { getVoicePresetForRole, soundEngine } from './engine/soundEngine';
import {
  ActorPose,
  CameraMoveType,
  DirectorMessage,
  FaceExpression,
  LightingMode,
  PipelineStageNumber,
  PipelineState,
  SceneActorPlacement,
  SceneEffect,
  SceneSoundCue,
  StoryProject,
  StudioPreset,
  StudioScene,
  TransformToolMode,
  VoiceRole,
} from './types/studio';

const PRESET_STORAGE_KEY = 'blockstage_studio_presets_v2';
const PROJECT_STORAGE_KEY = 'blockstage_studio_project_v9';
const PIPELINE_STORAGE_KEY = 'blockstage_studio_pipeline_v2';

function loadSavedPipeline(): PipelineState {
  try {
    const raw = localStorage.getItem(PIPELINE_STORAGE_KEY);
    if (!raw) return INITIAL_PIPELINE_STATE;
    const parsed = JSON.parse(raw) as Partial<PipelineState>;
    return {
      ...INITIAL_PIPELINE_STATE,
      ...parsed,
      styleBible: {
        ...INITIAL_PIPELINE_STATE.styleBible,
        ...(parsed.styleBible ?? {}),
      },
      stage5Frames: {},
    };
  } catch {
    return INITIAL_PIPELINE_STATE;
  }
}

const MAX_CHARACTER_PRESETS = 15;

function enforceCharacterCap(list: StudioPreset[]): StudioPreset[] {
  let charCount = 0;
  return list.filter((p) => {
    if (p.category !== 'character') return true;
    if (charCount >= MAX_CHARACTER_PRESETS) return false;
    charCount += 1;
    return true;
  });
}

function mergePresetsWithCharacterCap(
  prev: StudioPreset[],
  additions: StudioPreset[]
): StudioPreset[] {
  const existingIds = new Set(prev.map((p) => p.id));
  const uniqueAdditions = additions.filter((a) => !existingIds.has(a.id));
  if (uniqueAdditions.length === 0) return prev;

  const next = [...prev];
  for (const item of uniqueAdditions) {
    if (item.category !== 'character') {
      next.unshift(item);
      continue;
    }
    const charIndices = next
      .map((p, idx) => (p.category === 'character' ? idx : -1))
      .filter((idx) => idx !== -1);
    if (charIndices.length < MAX_CHARACTER_PRESETS) {
      next.unshift(item);
    } else {
      // Replace the oldest custom character first, otherwise the last non-turnaround slot
      const replaceIdx =
        [...charIndices].reverse().find((idx) => !next[idx].builtIn) ??
        [...charIndices].reverse().find((idx) => !next[idx].id.startsWith('char_itt_')) ??
        charIndices[charIndices.length - 1];
      if (replaceIdx !== undefined) {
        next.splice(replaceIdx, 1);
      }
      next.unshift(item);
    }
  }
  return enforceCharacterCap(next);
}

function loadSavedPresets(): StudioPreset[] {
  try {
    const raw = localStorage.getItem(PRESET_STORAGE_KEY);
    if (!raw) return enforceCharacterCap(DEFAULT_PRESETS);
    const custom = JSON.parse(raw) as StudioPreset[];
    const builtInIds = new Set(DEFAULT_PRESETS.map((p) => p.id));
    return enforceCharacterCap([
      ...DEFAULT_PRESETS,
      ...custom.filter((p) => !builtInIds.has(p.id) && p.category !== 'character'),
    ]);
  } catch {
    return enforceCharacterCap(DEFAULT_PRESETS);
  }
}

function loadSavedProject(): StoryProject {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (!raw) return TWIN_ECHO_PROJECT;
    const parsed = JSON.parse(raw) as StoryProject;
    if (parsed && Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
      return parsed;
    }
    return TWIN_ECHO_PROJECT;
  } catch {
    return TWIN_ECHO_PROJECT;
  }
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const viewportRef = useRef<StudioViewportHandle | null>(null);

  const [presets, setPresets] = useState<StudioPreset[]>(loadSavedPresets);
  const [project, setProject] = useState<StoryProject>(loadSavedProject);
  const [activeSceneId, setActiveSceneId] = useState<string>(
    () => loadSavedProject().scenes[0]?.id ?? 'scene_1'
  );
  const [selectedActorId, setSelectedActorId] = useState<string | null>(
    () => loadSavedProject().scenes[0]?.actors[0]?.id ?? null
  );

  const [leftTab, setLeftTab] = useState<'director' | 'pipeline' | 'presets'>('pipeline');
  const [showLeftRail, setShowLeftRail] = useState(true);
  const [showRightRail, setShowRightRail] = useState(false);
  const [timelineCollapsed, setTimelineCollapsed] = useState(false);

  const [transformMode, setTransformMode] = useState<TransformToolMode>('translate');
  const [showVerticalGuide, setShowVerticalGuide] = useState(true);
  const [collisionAvoidance, setCollisionAvoidance] = useState(true);

  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [singleShotPlayId, setSingleShotPlayId] = useState<string | null>(null);
  const [loopSingleShot, setLoopSingleShot] = useState(false);

  const [pipeline, setPipeline] = useState<PipelineState>(loadSavedPipeline);
  const [reviewModalStage, setReviewModalStage] = useState<PipelineStageNumber | null>(null);
  const [isPipelineBusy, setIsPipelineBusy] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isSynthesizingAudio, setIsSynthesizingAudio] = useState(false);
  const [directorProvider, setDirectorProvider] = useState<ChatbotProviderId>('gemini');
  const [showIntegrationsModal, setShowIntegrationsModal] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [exportedVideo, setExportedVideo] = useState<{
    url: string;
    filename: string;
  } | null>(null);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);

  const [messages, setMessages] = useState<DirectorMessage[]>([
    {
      id: 'msg_welcome',
      role: 'assistant',
      content:
        'Loaded "The Echo Twin (Maple Hill)" (34.4s · 19 fast cuts) with textured knitwear, wood interiors, red bike hill run, snow mountain ridge, and Auto-Produce enabled.',
      timestamp: nowTimeLabel(),
    },
  ]);

  const handleLoadEpisode = useCallback((episode: StoryProject) => {
    setIsPlaying(false);
    soundEngine.stopAll();
    soundEngine.clearSceneAudioSegments();
    soundEngine.stopBrowserFallback();
    setProject(episode);
    setActiveSceneId(episode.scenes[0]?.id ?? 'scene_1');
    setSelectedActorId(episode.scenes[0]?.actors[0]?.id ?? null);
    setCurrentTime(0);
    setStudioNotice(`Loaded "${episode.title}" (${episode.totalDuration}s · ${episode.scenes.length} cuts).`);
  }, []);

  // Persist custom presets & active project locally
  useEffect(() => {
    try {
      const customOnly = presets.filter((p) => !p.builtIn);
      localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(customOnly));
    } catch {
      // ignore storage quota errors
    }
  }, [presets]);

  useEffect(() => {
    try {
      // Strip large base64 audio data before saving to localStorage
      const leanProject: StoryProject = {
        ...project,
        freeTTS: {
          ...project.freeTTS,
          audioDataUrl: undefined,
        },
        scenes: project.scenes.map((sc) => ({
          ...sc,
          audioDataUrl: undefined,
        })),
      };
      localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(leanProject));
    } catch {
      // ignore
    }
  }, [project]);

  useEffect(() => {
    try {
      const leanPipeline: PipelineState = {
        ...pipeline,
        stage5Frames: {},
      };
      localStorage.setItem(PIPELINE_STORAGE_KEY, JSON.stringify(leanPipeline));
    } catch {
      // ignore
    }
  }, [pipeline]);

  // Keep server-side LiveStudioStore synchronized for external MCP & ChatGPT clients
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const leanProject: StoryProject = {
        ...project,
        freeTTS: {
          ...project.freeTTS,
          audioDataUrl: undefined,
        },
        scenes: project.scenes.map((sc) => ({
          ...sc,
          audioDataUrl: undefined,
        })),
      };
      void fetch('/api/studio/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: leanProject,
          presets,
          activeSceneId,
        }),
      }).catch(() => {});
    }, 300);

    return () => window.clearTimeout(timer);
  }, [project, presets, activeSceneId]);

  // Listen to live studio updates pushed by external MCP clients or ChatGPT Actions
  useEffect(() => {
    const es = new EventSource('/api/studio/events');

    const handleStudioEvent = (evt: MessageEvent) => {
      try {
        const payload = JSON.parse(evt.data) as {
          type: string;
          data: unknown;
        };

        if (payload.type === 'project_updated' && payload.data) {
          const incoming = payload.data as StoryProject;
          if (incoming && Array.isArray(incoming.scenes) && incoming.scenes.length > 0) {
            setIsPlaying(false);
            soundEngine.stopAll();
            soundEngine.clearSceneAudioSegments();
            soundEngine.stopBrowserFallback();
            setProject(incoming);
            setActiveSceneId((prev) =>
              incoming.scenes.some((s) => s.id === prev) ? prev : incoming.scenes[0].id
            );
            setSelectedActorId(incoming.scenes[0]?.actors?.[0]?.id ?? null);
            setCurrentTime(0);
            setStudioNotice(`MCP / Chatbot updated "${incoming.title}" (${incoming.scenes.length} cuts).`);
          }
        } else if (payload.type === 'preset_created' && payload.data) {
          const newPreset = payload.data as StudioPreset;
          if (newPreset && newPreset.id && newPreset.name) {
            setPresets((prev) => mergePresetsWithCharacterCap(prev, [newPreset]));
            setStudioNotice(`MCP / Chatbot added preset "${newPreset.name}".`);
          }
        } else if (payload.type === 'select_scene' && payload.data) {
          const { sceneId } = payload.data as { sceneId?: string };
          if (sceneId) {
            setActiveSceneId(sceneId);
            setProject((prev) => {
              const target = prev.scenes.find((s) => s.id === sceneId);
              if (target) setCurrentTime(target.startTime + 0.04);
              return prev;
            });
          }
        } else if (payload.type === 'tts_audio_ready' && payload.data) {
          const { segments } = payload.data as {
            segments?: Array<{ sceneId: string; audioBase64: string; mimeType: string }>;
          };
          if (Array.isArray(segments) && segments.length > 0) {
            const urlMap = new Map<string, string>();
            const toDecode: Array<{ sceneId: string; dataUrl: string }> = [];
            for (const seg of segments) {
              const url = `data:${seg.mimeType};base64,${seg.audioBase64}`;
              urlMap.set(seg.sceneId, url);
              toDecode.push({ sceneId: seg.sceneId, dataUrl: url });
            }
            void soundEngine.loadSceneAudioSegments(toDecode).then((durationMap) => {
              setProject((prev) => {
                let cursor = 0;
                const syncedScenes = prev.scenes.map((sc) => {
                  const audioDur = durationMap[sc.id];
                  const fallbackDur = Math.max(1.8, sc.endTime - sc.startTime);
                  const span = audioDur
                    ? Number(Math.max(1.5, audioDur + 0.25).toFixed(2))
                    : Number(fallbackDur.toFixed(2));
                  const startTime = Number(cursor.toFixed(2));
                  const endTime = Number((cursor + span).toFixed(2));
                  cursor = endTime;
                  return {
                    ...sc,
                    startTime,
                    endTime,
                    audioDataUrl: urlMap.get(sc.id) ?? sc.audioDataUrl,
                    actualDuration: audioDur ?? sc.actualDuration,
                  };
                });
                const finalTotal = Number(cursor.toFixed(1));
                return {
                  ...prev,
                  totalDuration: finalTotal,
                  freeTTS: {
                    ...prev.freeTTS,
                    actualDuration: finalTotal,
                    generatedAt: new Date().toISOString(),
                  },
                  scenes: syncedScenes,
                };
              });
              setStudioNotice(`Grok TTS voiceover synced via MCP (${segments.length} cuts).`);
            });
          }
        }
      } catch {
        // ignore malformed SSE message
      }
    };

    es.addEventListener('studio_update', handleStudioEvent as EventListener);
    return () => {
      es.removeEventListener('studio_update', handleStudioEvent as EventListener);
      es.close();
    };
  }, []);

  const activeScene = useMemo(() => {
    return (
      project.scenes.find((s) => s.id === activeSceneId) ?? project.scenes[0]
    );
  }, [project.scenes, activeSceneId]);

  // Playback timer loop syncing currentTime -> activeScene
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastTick = performance.now();

    const step = (now: number) => {
      const rawDt = (now - lastTick) / 1000;
      const dt = Math.min(rawDt, isRecording ? 0.045 : 0.05);
      lastTick = now;

      setCurrentTime((prev) => {
        const next = prev + dt;

        // Single-shot preview / loop mode (Stage 6 & Stage 7)
        if (singleShotPlayId) {
          const shot = project.scenes.find((s) => s.id === singleShotPlayId);
          if (shot && next >= shot.endTime) {
            if (loopSingleShot) {
              soundEngine.startAmbienceAndNarration(shot.startTime, project.scenes);
              return shot.startTime;
            }
            setIsPlaying(false);
            setSingleShotPlayId(null);
            soundEngine.stopAll();
            soundEngine.stopBrowserFallback();
            return shot.endTime;
          }
        }

        if (next >= project.totalDuration) {
          if (isRecording) {
            viewportRef.current?.stopVerticalRecording();
            setIsRecording(false);
            setIsPlaying(false);
            setSingleShotPlayId(null);
            soundEngine.stopAll();
            soundEngine.stopBrowserFallback();
            return project.totalDuration;
          }
          if (loopEnabled) {
            soundEngine.startAmbienceAndNarration(0, project.scenes);
            if (project.scenes[0]?.soundCue && project.scenes[0].soundCue !== 'none') {
              soundEngine.triggerSoundCue(project.scenes[0].soundCue);
            }
            const hasSynthAudio =
              Boolean(project.freeTTS.audioDataUrl) ||
              project.scenes.some((s) => Boolean(s.audioDataUrl));
            if (!hasSynthAudio && !isMuted) {
              soundEngine.speakBrowserFallback(project.narrationText, 0.96, 0.92);
            }
            return 0;
          }
          setIsPlaying(false);
          soundEngine.stopAll();
          soundEngine.stopBrowserFallback();
          return project.totalDuration;
        }
        return next;
      });

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, loopEnabled, project.totalDuration, project.narrationText, project.freeTTS.audioDataUrl, project.scenes, isMuted, isRecording, singleShotPlayId, loopSingleShot]);

  // Auto-advance activeSceneId & trigger kit WAV SFX on cut transitions
  useEffect(() => {
    const matched = project.scenes.find(
      (s) => currentTime >= s.startTime && currentTime < s.endTime
    );
    if (matched && matched.id !== activeSceneId) {
      setActiveSceneId(matched.id);
      if (isPlaying && matched.soundCue && matched.soundCue !== 'none') {
        soundEngine.triggerSoundCue(matched.soundCue);
      }
    }
  }, [currentTime, project.scenes, activeSceneId, isPlaying]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      setSingleShotPlayId(null);
      soundEngine.stopAll();
      soundEngine.stopBrowserFallback();
    } else {
      setSingleShotPlayId(null);
      const startAt = currentTime >= project.totalDuration - 0.1 ? 0 : currentTime;
      if (startAt === 0) setCurrentTime(0);
      soundEngine.preloadKitSfx(project.scenes);
      soundEngine.startAmbienceAndNarration(startAt, project.scenes);
      const startScene =
        project.scenes.find((s) => startAt >= s.startTime && startAt < s.endTime) ??
        project.scenes[0];
      if (startScene?.soundCue && startScene.soundCue !== 'none') {
        soundEngine.triggerSoundCue(startScene.soundCue);
      }
      const hasSynthAudio =
        Boolean(project.freeTTS.audioDataUrl) ||
        project.scenes.some((s) => Boolean(s.audioDataUrl));
      if (!hasSynthAudio && !isMuted && startAt < 1) {
        soundEngine.speakBrowserFallback(project.narrationText, 0.96, 0.92);
      }
      setIsPlaying(true);
    }
  }, [isPlaying, currentTime, project.totalDuration, project.freeTTS.audioDataUrl, project.narrationText, project.scenes, isMuted]);

  const handleStop = useCallback(() => {
    setIsPlaying(false);
    setSingleShotPlayId(null);
    setCurrentTime(0);
    soundEngine.stopAll();
    soundEngine.stopBrowserFallback();
    if (project.scenes[0]) setActiveSceneId(project.scenes[0].id);
  }, [project.scenes]);

  const handleToggleMute = useCallback(() => {
    const next = !isMuted;
    setIsMuted(next);
    soundEngine.setMuted(next);
    if (next) soundEngine.stopBrowserFallback();
  }, [isMuted]);

  const handleScrub = useCallback(
    (time: number) => {
      setCurrentTime(time);
      const matched = project.scenes.find(
        (s) => time >= s.startTime && time < s.endTime
      );
      if (matched) setActiveSceneId(matched.id);
      if (isPlaying) {
        soundEngine.startAmbienceAndNarration(time, project.scenes);
      }
    },
    [project.scenes, isPlaying]
  );

  // Synthesize multi-voice xAI Grok TTS per-scene audio segments and snap timeline to exact spoken durations
  const handleGenerateTTS = useCallback(async () => {
    setIsSynthesizingAudio(true);
    setStudioNotice(null);
    try {
      const speechScenes = project.scenes.filter(
        (s) => (s.narrationSegment || s.caption || '').trim().length > 0
      );

      if (speechScenes.length === 0) {
        throw new Error('No narration lines found in scenes.');
      }

      const payloadSegments = speechScenes.map((sc) => {
        const presetVoice = getVoicePresetForRole(sc.voiceRole);
        return {
          sceneId: sc.id,
          text: (sc.narrationSegment || sc.caption).trim(),
          voiceRole: sc.voiceRole,
          voice: sc.voiceSettings?.voice || presetVoice.voice,
          rate: sc.voiceSettings?.rate || presetVoice.rate,
          pitch: sc.voiceSettings?.pitch || presetVoice.pitch,
        };
      });

      const res = await fetch('/api/tts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ segments: payloadSegments }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not synthesize multi-voice Grok TTS audio.');
      }

      const returnedSegments = Array.isArray(data.segments)
        ? (data.segments as Array<{ sceneId: string; audioBase64: string; mimeType: string }>)
        : [];
      if (returnedSegments.length === 0) {
        throw new Error('Grok TTS returned empty segments.');
      }

      const urlMap = new Map<string, string>();
      const toDecode: Array<{ sceneId: string; dataUrl: string }> = [];
      for (const seg of returnedSegments) {
        const url = `data:${seg.mimeType};base64,${seg.audioBase64}`;
        urlMap.set(seg.sceneId, url);
        toDecode.push({ sceneId: seg.sceneId, dataUrl: url });
      }

      const durationMap = await soundEngine.loadSceneAudioSegments(toDecode);

      // Snap every scene sequentially to its actual synthesized MP3 duration + 0.25s breath padding
      let cursor = 0;
      const syncedScenes = project.scenes.map((sc) => {
        const audioDur = durationMap[sc.id];
        const fallbackDur = Math.max(1.8, sc.endTime - sc.startTime);
        const span = audioDur
          ? Number(Math.max(1.5, audioDur + 0.25).toFixed(2))
          : Number(fallbackDur.toFixed(2));
        const startTime = Number(cursor.toFixed(2));
        const endTime = Number((cursor + span).toFixed(2));
        cursor = endTime;
        return {
          ...sc,
          startTime,
          endTime,
          audioDataUrl: urlMap.get(sc.id),
          actualDuration: audioDur,
        };
      });

      const finalTotal = Number(cursor.toFixed(1));
      setProject((prev) => ({
        ...prev,
        totalDuration: finalTotal,
        freeTTS: {
          ...prev.freeTTS,
          actualDuration: finalTotal,
          generatedAt: new Date().toISOString(),
        },
        scenes: syncedScenes,
      }));
      setStudioNotice(
        `Multi-voice Grok TTS synced across ${returnedSegments.length} cuts (${finalTotal}s exact timeline).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Audio synthesis failed.';
      setStudioNotice(`Grok TTS blueprint active (Browser fallback: ${msg})`);
      soundEngine.speakBrowserFallback(project.narrationText, 0.96, 0.92);
    } finally {
      setIsSynthesizingAudio(false);
    }
  }, [project]);

  const handleToggleRecord = useCallback(() => {
    if (isRecording) {
      viewportRef.current?.stopVerticalRecording();
      setIsRecording(false);
      setIsPlaying(false);
      setSingleShotPlayId(null);
      soundEngine.stopAll();
    } else {
      setReviewModalStage(null);
      setExportedVideo(null);
      setSingleShotPlayId(null);
      setCurrentTime(0);
      if (project.scenes[0]) setActiveSceneId(project.scenes[0].id);
      soundEngine.preloadKitSfx(project.scenes);
      setIsRecording(true);
      viewportRef.current?.startVerticalRecording(1080, 1920);
      soundEngine.startAmbienceAndNarration(0, project.scenes);
      if (project.scenes[0]?.soundCue && project.scenes[0].soundCue !== 'none') {
        soundEngine.triggerSoundCue(project.scenes[0].soundCue);
      }
      setIsPlaying(true);
      setStudioNotice('Recording 1080×1920 30fps vertical video from start to finish...');
    }
  }, [isRecording, project.scenes]);

  const handleUpdateScene = useCallback(
    (patch: Partial<StudioScene>) => {
      setProject((prev) => {
        const scenes = prev.scenes.map((s) =>
          s.id === activeSceneId ? { ...s, ...patch } : s
        );
        const maxEnd = scenes.reduce((m, s) => Math.max(m, s.endTime), 1);
        return { ...prev, scenes, totalDuration: maxEnd };
      });
    },
    [activeSceneId]
  );

  const handleUpdateActor = useCallback(
    (actorId: string, patch: Partial<SceneActorPlacement>) => {
      setProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s) =>
          s.id !== activeSceneId
            ? s
            : {
                ...s,
                actors: s.actors.map((a) =>
                  a.id === actorId ? { ...a, ...patch } : a
                ),
              }
        ),
      }));
    },
    [activeSceneId]
  );

  const handleRemoveActor = useCallback(
    (actorId: string) => {
      setProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((s) =>
          s.id !== activeSceneId
            ? s
            : { ...s, actors: s.actors.filter((a) => a.id !== actorId) }
        ),
      }));
      if (selectedActorId === actorId) setSelectedActorId(null);
    },
    [activeSceneId, selectedActorId]
  );

  const handleSpawnPresetToScene = useCallback(
    (preset: StudioPreset) => {
      if (preset.category === 'location') {
        handleUpdateScene({ locationPresetId: preset.id });
        setStudioNotice(`Applied location "${preset.name}" to ${activeScene.title}.`);
        return;
      }
      if (preset.category === 'lighting' && preset.lighting) {
        handleUpdateScene({ lightingMode: preset.lighting.mode });
        setStudioNotice(`Applied lighting "${preset.name}".`);
        return;
      }
      if (preset.category === 'camera' && preset.camera) {
        handleUpdateScene({
          cameraMove: preset.camera.move,
          cameraPosition: preset.camera.position,
          cameraTarget: preset.camera.target,
          cameraFov: preset.camera.fov,
        });
        setStudioNotice(`Applied camera preset "${preset.name}".`);
        return;
      }
      if (preset.category === 'scene' && preset.sceneSnapshot) {
        const snap = preset.sceneSnapshot;
        handleUpdateScene({
          locationPresetId: snap.locationPresetId,
          lightingMode: snap.lightingMode,
          cameraMove: snap.cameraMove,
          cameraPosition: snap.cameraPosition,
          cameraTarget: snap.cameraTarget,
          cameraFov: snap.cameraFov,
          actors: snap.actors.map((a) => ({
            ...a,
            id: `${a.id}_${Date.now().toString(36)}`,
          })),
        });
        setStudioNotice(`Loaded full scene preset "${preset.name}".`);
        return;
      }

      // Spawn actor (character, monster, vehicle, prop)
      const cat = preset.category as 'character' | 'monster' | 'vehicle' | 'prop';
      const newId = `actor_${Date.now().toString(36)}`;
      const offset = (activeScene.actors.length % 4) * 0.8 - 0.8;
      const newActor: SceneActorPlacement = {
        id: newId,
        presetId: preset.id,
        label: preset.name,
        category: cat,
        position: [Number(offset.toFixed(1)), 0, 0],
        rotationY: cat === 'character' ? Math.PI : 0,
        scale: 1,
        expression:
          preset.character?.defaultExpression ??
          (cat === 'monster' ? 'monster_grin' : 'neutral'),
        pose: cat === 'monster' ? 'idle' : 'idle',
      };

      handleUpdateScene({
        actors: [...activeScene.actors, newActor],
      });
      setSelectedActorId(newId);
      setStudioNotice(
        `Spawned "${preset.name}". Click or drag in the viewport to position manually.`
      );
    },
    [activeScene, handleUpdateScene]
  );

  const handleSaveCurrentSceneAsPreset = useCallback(
    (name: string) => {
      const preset: StudioPreset = {
        id: `scene_preset_${Date.now().toString(36)}`,
        name,
        category: 'scene',
        description: `Full scene snapshot from "${activeScene.title}" (${activeScene.actors.length} actors).`,
        createdAt: new Date().toISOString(),
        sceneSnapshot: JSON.parse(JSON.stringify(activeScene)) as StudioScene,
      };
      setPresets((prev) => [preset, ...prev]);
      setStudioNotice(`Saved full scene preset "${name}".`);
    },
    [activeScene]
  );

  const handleSaveSelectedActorAsPreset = useCallback(
    (name: string) => {
      const actor = activeScene.actors.find((a) => a.id === selectedActorId);
      if (!actor) return;
      const sourcePreset = presets.find((p) => p.id === actor.presetId);

      const newPreset: StudioPreset = {
        id: `custom_${actor.category}_${Date.now().toString(36)}`,
        name,
        category: actor.category,
        description: `Saved from ${actor.label} (${actor.expression}, ${actor.pose}).`,
        createdAt: new Date().toISOString(),
      };

      if (actor.category === 'character') {
        newPreset.character = {
          skinColor: sourcePreset?.character?.skinColor ?? '#f1c27d',
          torsoColor: sourcePreset?.character?.torsoColor ?? '#334155',
          legsColor: sourcePreset?.character?.legsColor ?? '#1e293b',
          hairStyle: sourcePreset?.character?.hairStyle ?? 'hoodie',
          hairColor: sourcePreset?.character?.hairColor ?? '#1e293b',
          accessory: sourcePreset?.character?.accessory ?? 'flashlight',
          defaultExpression: actor.expression,
          heightScale: actor.scale,
          ...actor.characterOverrides,
        };
      } else if (actor.category === 'monster' && sourcePreset?.monster) {
        newPreset.monster = { ...sourcePreset.monster };
      } else if (actor.category === 'vehicle' && sourcePreset?.vehicle) {
        newPreset.vehicle = { ...sourcePreset.vehicle };
      } else if (actor.category === 'prop' && sourcePreset?.prop) {
        newPreset.prop = { ...sourcePreset.prop };
      }

      setPresets((prev) => mergePresetsWithCharacterCap(prev, [newPreset]));
      setStudioNotice(
        actor.category === 'character'
          ? `Saved character preset "${name}" (capped at ${MAX_CHARACTER_PRESETS} characters max).`
          : `Saved ${actor.category} preset "${name}" to Preset Library.`
      );
    },
    [activeScene.actors, selectedActorId, presets]
  );

  const handleDeletePreset = useCallback((id: string) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleAddScene = useCallback(() => {
    const last = project.scenes[project.scenes.length - 1];
    const start = last ? last.endTime : 0;
    const end = start + 5;
    const newId = `scene_${Date.now().toString(36)}`;
    const cloneActors = last
      ? last.actors.map((a) => ({
          ...a,
          id: `${a.id}_${Date.now().toString(36)}`,
        }))
      : [];

    const newScene: StudioScene = {
      id: newId,
      title: `0${project.scenes.length + 1}. Next Beat`,
      startTime: start,
      endTime: end,
      locationPresetId: last?.locationPresetId ?? 'loc_midnight_bathroom',
      lightingMode: last?.lightingMode ?? 'midnight_hallway',
      cameraMove: 'slow_dolly_in',
      cameraPosition: last?.cameraPosition ?? [1.4, 2.6, 7.2],
      cameraTarget: last?.cameraTarget ?? [0, 1.4, -1.2],
      cameraFov: 54,
      caption: 'Something moved in the corner.',
      narrationSegment: '',
      effect: 'none',
      actors: cloneActors,
    };

    setProject((prev) => ({
      ...prev,
      totalDuration: end,
      scenes: [...prev.scenes, newScene],
    }));
    setActiveSceneId(newId);
    setCurrentTime(start + 0.05);
  }, [project.scenes]);

  const handleDeleteScene = useCallback(
    (sceneId: string) => {
      if (project.scenes.length <= 1) return;
      setProject((prev) => {
        const remaining = prev.scenes.filter((s) => s.id !== sceneId);
        let cursor = 0;
        const normalized = remaining.map((sc) => {
          const span = Math.max(1, sc.endTime - sc.startTime);
          const next = { ...sc, startTime: cursor, endTime: cursor + span };
          cursor += span;
          return next;
        });
        return {
          ...prev,
          scenes: normalized,
          totalDuration: cursor,
        };
      });
      if (activeSceneId === sceneId) {
        const first = project.scenes.find((s) => s.id !== sceneId);
        if (first) setActiveSceneId(first.id);
      }
    },
    [project.scenes, activeSceneId]
  );

  // Send natural language command (and optional character reference image) to AI Director
  const handleSendCommand = useCallback(
    async (
      command: string,
      attachment?: { base64: string; mimeType: string; previewUrl: string }
    ) => {
      const userMsg: DirectorMessage = {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: command,
        imageUrl: attachment?.previewUrl,
        timestamp: nowTimeLabel(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsGenerating(true);

      try {
        const res = await fetch('/api/director/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: directorProvider,
            prompt: command,
            imageBase64: attachment?.base64,
            imageMimeType: attachment?.mimeType,
            currentProject: {
              ...project,
              freeTTS: { ...project.freeTTS, audioDataUrl: undefined },
            },
            activeSceneId,
            presets,
            history: messages.slice(-6),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'AI Director request failed.');
        }

        let jsonToDisplay: unknown;

        // 1. Create Preset if requested
        if (data.newPreset && data.newPreset.name && data.newPreset.category) {
          const np: StudioPreset = {
            id: data.newPreset.id || `preset_${Date.now().toString(36)}`,
            name: data.newPreset.name,
            category: data.newPreset.category,
            description: data.newPreset.description || 'AI-generated studio preset.',
            createdAt: new Date().toISOString(),
            character: data.newPreset.character,
            monster: data.newPreset.monster,
            vehicle: data.newPreset.vehicle,
            prop: data.newPreset.prop,
            location: data.newPreset.location,
          };
          setPresets((prev) => mergePresetsWithCharacterCap(prev, [np]));
          jsonToDisplay = np;

          // If it's a location, apply to active scene; if actor, spawn it
          if (np.category === 'location') {
            handleUpdateScene({ locationPresetId: np.id });
          } else if (
            np.category === 'character' ||
            np.category === 'monster' ||
            np.category === 'vehicle' ||
            np.category === 'prop'
          ) {
            const spawnedId = `actor_${Date.now().toString(36)}`;
            handleUpdateScene({
              actors: [
                ...activeScene.actors,
                {
                  id: spawnedId,
                  presetId: np.id,
                  label: np.name,
                  category: np.category,
                  position: [0, 0, -0.6],
                  rotationY: np.category === 'character' ? Math.PI : 0,
                  scale: 1,
                  expression:
                    np.character?.defaultExpression ??
                    (np.category === 'monster' ? 'monster_grin' : 'neutral'),
                  pose: 'idle',
                },
              ],
            });
            setSelectedActorId(spawnedId);
          }
        }

        // 2. Full Story or Story Edit
        if (data.storyProject && Array.isArray(data.storyProject.scenes) && data.storyProject.scenes.length > 0) {
          const sp = data.storyProject;
          const sanitizedScenes: StudioScene[] = sp.scenes.map(
            (sc: Partial<StudioScene>, idx: number) => ({
              id: sc.id || `scene_${idx + 1}`,
              title: sc.title || `0${idx + 1}. Scene`,
              startTime: Number(sc.startTime ?? idx * 5),
              endTime: Number(sc.endTime ?? (idx + 1) * 5),
              locationPresetId: sc.locationPresetId || 'loc_midnight_bathroom',
              lightingMode: (sc.lightingMode as LightingMode) || 'midnight_hallway',
              cameraMove: (sc.cameraMove as CameraMoveType) || 'slow_dolly_in',
              cameraPosition:
                Array.isArray(sc.cameraPosition) && sc.cameraPosition.length === 3
                  ? [Number(sc.cameraPosition[0]), Number(sc.cameraPosition[1]), Number(sc.cameraPosition[2])]
                  : [1.4, 2.6, 7.2],
              cameraTarget:
                Array.isArray(sc.cameraTarget) && sc.cameraTarget.length === 3
                  ? [Number(sc.cameraTarget[0]), Number(sc.cameraTarget[1]), Number(sc.cameraTarget[2])]
                  : [0, 1.4, -1.2],
              cameraFov: Number(sc.cameraFov ?? 54),
              caption: sc.caption || '',
              narrationSegment: sc.narrationSegment || '',
              effect: (sc.effect as SceneEffect) || 'none',
              voiceRole: (sc.voiceRole as VoiceRole) || 'narrator',
              soundCue: (sc.soundCue as SceneSoundCue) || 'none',
              shotType: sc.shotType,
              isBreather: sc.isBreather,
              actors: Array.isArray(sc.actors)
                ? sc.actors.map((a, aIdx) => ({
                    id: a.id || `actor_${idx}_${aIdx}`,
                    presetId: a.presetId || 'char_hoodie_kid',
                    label: a.label || 'Actor',
                    category: a.category || 'character',
                    position:
                      Array.isArray(a.position) && a.position.length === 3
                        ? [Number(a.position[0]), Number(a.position[1]), Number(a.position[2])]
                        : [0, 0, 0],
                    endPosition:
                      Array.isArray(a.endPosition) && a.endPosition.length === 3
                        ? [Number(a.endPosition[0]), Number(a.endPosition[1]), Number(a.endPosition[2])]
                        : undefined,
                    rotationY: Number(a.rotationY ?? 0),
                    endRotationY:
                      a.endRotationY !== undefined ? Number(a.endRotationY) : undefined,
                    scale: Number(a.scale ?? 1),
                    expression: a.expression || 'worried',
                    pose: a.pose || 'idle',
                    endPose: a.endPose,
                    poseTransitionAt:
                      a.poseTransitionAt !== undefined ? Number(a.poseTransitionAt) : undefined,
                    poseTransitionDuration:
                      a.poseTransitionDuration !== undefined
                        ? Number(a.poseTransitionDuration)
                        : undefined,
                  }))
                : [],
            })
          );

          const nextProject: StoryProject = {
            id: `proj_${Date.now().toString(36)}`,
            title: sp.title || 'Untitled Horror Short',
            genre: sp.genre || 'Everyday-Rule Horror',
            totalDuration: Number(
              sp.totalDuration ??
                sanitizedScenes[sanitizedScenes.length - 1]?.endTime ??
                60
            ),
            narrationText: sp.narrationText || '',
            freeTTS: {
              voice: sp.freeTTS?.voice || 'en-US-JennyNeural',
              rate: sp.freeTTS?.rate || '-4%',
              pitch: sp.freeTTS?.pitch || '-2Hz',
              style: sp.freeTTS?.style || 'serious',
            },
            scenes: sanitizedScenes,
          };

          setProject(nextProject);
          setActiveSceneId(sanitizedScenes[0].id);
          setSelectedActorId(sanitizedScenes[0].actors[0]?.id ?? null);
          setCurrentTime(0);
          setIsPlaying(false);
          soundEngine.stopAll();
          soundEngine.clearSceneAudioSegments();
          jsonToDisplay = {
            title: nextProject.title,
            totalDuration: nextProject.totalDuration,
            narrationText: nextProject.narrationText,
            freeTTS: nextProject.freeTTS,
            scenes: nextProject.scenes,
          };
        }

        // 3. Active scene partial patch (e.g. "Change the hero character design to a girl with long hair")
        if (data.sceneUpdate) {
          const su = data.sceneUpdate;
          const scenePatch: Partial<StudioScene> = {};
          if (su.locationPresetId) scenePatch.locationPresetId = su.locationPresetId;
          if (su.lightingMode) scenePatch.lightingMode = su.lightingMode;
          if (su.cameraMove) scenePatch.cameraMove = su.cameraMove;
          if (Array.isArray(su.cameraPosition) && su.cameraPosition.length === 3) {
            scenePatch.cameraPosition = su.cameraPosition;
          }
          if (Array.isArray(su.cameraTarget) && su.cameraTarget.length === 3) {
            scenePatch.cameraTarget = su.cameraTarget;
          }
          if (su.cameraFov) scenePatch.cameraFov = su.cameraFov;
          if (su.caption) scenePatch.caption = su.caption;
          if (su.effect) scenePatch.effect = su.effect;
          if (su.voiceRole) scenePatch.voiceRole = su.voiceRole;
          if (su.soundCue) scenePatch.soundCue = su.soundCue;

          if (su.characterDesignPatch) {
            setProject((prev) => ({
              ...prev,
              scenes: prev.scenes.map((sc) => ({
                ...sc,
                ...scenePatch,
                actors: sc.actors.map((a) =>
                  a.category === 'character'
                    ? {
                        ...a,
                        characterOverrides: {
                          ...a.characterOverrides,
                          ...su.characterDesignPatch,
                        },
                      }
                    : a
                ),
              })),
            }));
          } else {
            handleUpdateScene(scenePatch);
          }
          jsonToDisplay = jsonToDisplay ?? su;
        }

        const aiMsg: DirectorMessage = {
          id: `msg_${Date.now()}_a`,
          role: 'assistant',
          content: data.reply || 'Updated studio state.',
          actionSummary: data.actionSummary,
          manualHandoffNote: data.manualHandoffNote,
          jsonPayload: jsonToDisplay,
          timestamp: nowTimeLabel(),
        };
        setMessages((prev) => [...prev, aiMsg]);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unable to reach AI Director.';
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_${Date.now()}_err`,
            role: 'assistant',
            content: `Could not execute command: ${message}`,
            timestamp: nowTimeLabel(),
          },
        ]);
      } finally {
        setIsGenerating(false);
      }
    },
    [project, activeSceneId, presets, messages, activeScene.actors, handleUpdateScene, directorProvider]
  );

  const handleUpdatePipeline = useCallback((patch: Partial<PipelineState>) => {
    setPipeline((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleRunStageAI = useCallback(
    async (stage: PipelineStageNumber, feedback?: string) => {
      setIsPipelineBusy(true);
      setStudioNotice(null);
      try {
        const res = await fetch('/api/director/pipeline', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            stage,
            pipelineState: {
              ...pipeline,
              stage5Frames: {},
            },
            currentProject: {
              ...project,
              freeTTS: { ...project.freeTTS, audioDataUrl: undefined },
            },
            feedback,
            presets,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Stage ${stage} AI execution failed.`);
        }

        if (Array.isArray(data.newPresets) && data.newPresets.length > 0) {
          setPresets((prev) => {
            const additions: StudioPreset[] = data.newPresets
              .filter(
                (np: Partial<StudioPreset>) => np && np.id && np.name && np.category
              )
              .map((np: Partial<StudioPreset>) => ({
                id: String(np.id),
                name: String(np.name),
                category: np.category as StudioPreset['category'],
                description: np.description || 'Pipeline-generated Roblox asset',
                createdAt: new Date().toISOString(),
                character: np.character,
                prop: np.prop,
              }));
            return additions.length > 0 ? mergePresetsWithCharacterCap(prev, additions) : prev;
          });
        }

        if (
          data.storyProject &&
          Array.isArray(data.storyProject.scenes) &&
          data.storyProject.scenes.length > 0
        ) {
          const sp = data.storyProject;
          const sanitizedScenes: StudioScene[] = sp.scenes.map(
            (sc: Partial<StudioScene>, idx: number) => ({
              id: sc.id || `scene_${idx + 1}`,
              title: sc.title || `Shot ${idx + 1}`,
              startTime: Number(sc.startTime ?? idx * 1.4),
              endTime: Number(sc.endTime ?? (idx + 1) * 1.4),
              locationPresetId: sc.locationPresetId || 'loc_town_square',
              lightingMode: (sc.lightingMode as LightingMode) || 'bright_toy_day',
              cameraMove: (sc.cameraMove as CameraMoveType) || 'slow_dolly_in',
              cameraPosition:
                Array.isArray(sc.cameraPosition) && sc.cameraPosition.length === 3
                  ? [
                      Number(sc.cameraPosition[0]),
                      Number(sc.cameraPosition[1]),
                      Number(sc.cameraPosition[2]),
                    ]
                  : [1.4, 2.6, 8.2],
              cameraTarget:
                Array.isArray(sc.cameraTarget) && sc.cameraTarget.length === 3
                  ? [
                      Number(sc.cameraTarget[0]),
                      Number(sc.cameraTarget[1]),
                      Number(sc.cameraTarget[2]),
                    ]
                  : [0, 1.4, -1.0],
              cameraFov: Number(sc.cameraFov ?? 58),
              caption: sc.caption || '',
              narrationSegment: sc.narrationSegment || '',
              effect: (sc.effect as SceneEffect) || 'none',
              voiceRole: (sc.voiceRole as VoiceRole) || 'narrator',
              soundCue: (sc.soundCue as SceneSoundCue) || 'none',
              shotType: sc.shotType,
              isBreather: Boolean(sc.isBreather),
              actors: Array.isArray(sc.actors)
                ? sc.actors.map((a, aIdx) => ({
                    id: a.id || `actor_${idx}_${aIdx}`,
                    presetId: a.presetId || 'char_marlin',
                    label: a.label || 'Actor',
                    category: a.category || 'character',
                    position:
                      Array.isArray(a.position) && a.position.length === 3
                        ? [Number(a.position[0]), Number(a.position[1]), Number(a.position[2])]
                        : [0, 0, -0.6],
                    endPosition:
                      Array.isArray(a.endPosition) && a.endPosition.length === 3
                        ? [
                            Number(a.endPosition[0]),
                            Number(a.endPosition[1]),
                            Number(a.endPosition[2]),
                          ]
                        : undefined,
                    rotationY: Number(a.rotationY ?? Math.PI),
                    endRotationY:
                      a.endRotationY !== undefined ? Number(a.endRotationY) : undefined,
                    scale: Number(a.scale ?? 1),
                    expression: a.expression || 'neutral',
                    pose: a.pose || 'idle',
                    endPose: a.endPose,
                    poseTransitionAt:
                      a.poseTransitionAt !== undefined ? Number(a.poseTransitionAt) : undefined,
                    poseTransitionDuration:
                      a.poseTransitionDuration !== undefined
                        ? Number(a.poseTransitionDuration)
                        : undefined,
                  }))
                : [],
            })
          );

          const nextProject: StoryProject = {
            id: `proj_${Date.now().toString(36)}`,
            title: sp.title || project.title,
            genre: sp.genre || 'Stylized Roblox Short',
            totalDuration: Number(
              sp.totalDuration ??
                sanitizedScenes[sanitizedScenes.length - 1]?.endTime ??
                20
            ),
            narrationText: sp.narrationText || project.narrationText,
            freeTTS: {
              voice: sp.freeTTS?.voice || 'en-US-JennyNeural',
              rate: sp.freeTTS?.rate || '-4%',
              pitch: sp.freeTTS?.pitch || '-2Hz',
              style: sp.freeTTS?.style || 'serious',
            },
            scenes: sanitizedScenes,
          };

          setProject(nextProject);
          setActiveSceneId(sanitizedScenes[0].id);
          setSelectedActorId(sanitizedScenes[0].actors[0]?.id ?? null);
          setCurrentTime(0);
          setIsPlaying(false);
          setSingleShotPlayId(null);
          soundEngine.stopAll();
          soundEngine.clearSceneAudioSegments();
        }

        const nextAutoStage = (stage < 8 ? stage + 1 : 8) as PipelineStageNumber;
        const autoSkip = Boolean(pipeline.autoMode);

        setPipeline((prev) => ({
          ...prev,
          currentStage: autoSkip ? nextAutoStage : stage,
          approvedStages: autoSkip
            ? Array.from(new Set([...prev.approvedStages, stage]))
            : prev.approvedStages,
          aiNote: data.aiNote || prev.aiNote,
          beats: Array.isArray(data.beats) && data.beats.length > 0 ? data.beats : prev.beats,
          shots: Array.isArray(data.shots) && data.shots.length > 0 ? data.shots : prev.shots,
          cast: Array.isArray(data.cast) && data.cast.length > 0 ? data.cast : prev.cast,
          sets: Array.isArray(data.sets) && data.sets.length > 0 ? data.sets : prev.sets,
        }));
        if (autoSkip) {
          setReviewModalStage(null);
          setStudioNotice(`Stage ${stage} completed & auto-approved (Auto Mode).`);
        } else {
          setReviewModalStage(stage);
          setStudioNotice(`Stage ${stage} ready for your inspection & approval.`);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : `Stage ${stage} error.`;
        setStudioNotice(msg);
      } finally {
        setIsPipelineBusy(false);
      }
    },
    [pipeline, project, presets]
  );

  const handleAutoProduceAll = useCallback(async () => {
    setIsPipelineBusy(true);
    setReviewModalStage(null);
    setStudioNotice('Auto-producing all 8 stages (story, shots, textures, sets, acting, FX, captions)...');
    try {
      const res = await fetch('/api/director/auto-produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pipelineState: {
            ...pipeline,
            stage5Frames: {},
          },
          presets,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Auto-produce pipeline failed.');
      }

      if (Array.isArray(data.newPresets) && data.newPresets.length > 0) {
        setPresets((prev) => {
          const additions: StudioPreset[] = data.newPresets
            .filter(
              (np: Partial<StudioPreset>) => np && np.id && np.name && np.category
            )
            .map((np: Partial<StudioPreset>) => ({
              id: String(np.id),
              name: String(np.name),
              category: np.category as StudioPreset['category'],
              description: np.description || 'Auto-produced Roblox asset',
              createdAt: new Date().toISOString(),
              character: np.character,
              prop: np.prop,
            }));
          return additions.length > 0 ? mergePresetsWithCharacterCap(prev, additions) : prev;
        });
      }

      if (
        data.storyProject &&
        Array.isArray(data.storyProject.scenes) &&
        data.storyProject.scenes.length > 0
      ) {
        const sp = data.storyProject;
        const sanitizedScenes: StudioScene[] = sp.scenes.map(
          (sc: Partial<StudioScene>, idx: number) => ({
            id: sc.id || `scene_${idx + 1}`,
            title: sc.title || `Shot ${idx + 1}`,
            startTime: Number(sc.startTime ?? idx * 1.4),
            endTime: Number(sc.endTime ?? (idx + 1) * 1.4),
            locationPresetId: sc.locationPresetId || 'loc_bedroom',
            lightingMode: (sc.lightingMode as LightingMode) || 'bright_toy_day',
            cameraMove: (sc.cameraMove as CameraMoveType) || 'slow_dolly_in',
            cameraPosition:
              Array.isArray(sc.cameraPosition) && sc.cameraPosition.length === 3
                ? [
                    Number(sc.cameraPosition[0]),
                    Number(sc.cameraPosition[1]),
                    Number(sc.cameraPosition[2]),
                  ]
                : [1.2, 2.5, 7.6],
            cameraTarget:
              Array.isArray(sc.cameraTarget) && sc.cameraTarget.length === 3
                ? [
                    Number(sc.cameraTarget[0]),
                    Number(sc.cameraTarget[1]),
                    Number(sc.cameraTarget[2]),
                  ]
                : [0, 1.3, -1.0],
            cameraFov: Number(sc.cameraFov ?? 56),
            caption: sc.caption || '',
            narrationSegment: sc.narrationSegment || '',
            effect: (sc.effect as SceneEffect) || 'none',
            voiceRole: (sc.voiceRole as VoiceRole) || 'narrator',
            soundCue: (sc.soundCue as SceneSoundCue) || 'none',
            shotType: sc.shotType,
            isBreather: Boolean(sc.isBreather),
            actors: Array.isArray(sc.actors)
              ? sc.actors.map((a, aIdx) => ({
                  id: a.id || `actor_${idx}_${aIdx}`,
                  presetId: a.presetId || 'char_leo_hoodie',
                  label: a.label || 'Actor',
                  category: a.category || 'character',
                  position:
                    Array.isArray(a.position) && a.position.length === 3
                      ? [Number(a.position[0]), Number(a.position[1]), Number(a.position[2])]
                      : [0, 0, -0.8],
                  endPosition:
                    Array.isArray(a.endPosition) && a.endPosition.length === 3
                      ? [
                          Number(a.endPosition[0]),
                          Number(a.endPosition[1]),
                          Number(a.endPosition[2]),
                        ]
                      : undefined,
                  rotationY: Number(a.rotationY ?? 0),
                  endRotationY:
                    a.endRotationY !== undefined ? Number(a.endRotationY) : undefined,
                  scale: Number(a.scale ?? 1),
                  expression: a.expression || 'neutral',
                  pose: a.pose || 'idle',
                  endPose: a.endPose,
                  poseTransitionAt:
                    a.poseTransitionAt !== undefined ? Number(a.poseTransitionAt) : undefined,
                  poseTransitionDuration:
                    a.poseTransitionDuration !== undefined
                      ? Number(a.poseTransitionDuration)
                      : undefined,
                }))
              : [],
          })
        );

        const nextProject: StoryProject = {
          id: `proj_${Date.now().toString(36)}`,
          title: sp.title || 'Auto-Produced Story',
          genre: sp.genre || 'Everyday-Rule Mystery',
          totalDuration: Number(
            sp.totalDuration ??
              sanitizedScenes[sanitizedScenes.length - 1]?.endTime ??
              35
          ),
          narrationText: sp.narrationText || '',
          freeTTS: {
            voice: sp.freeTTS?.voice || 'en-US-JennyNeural',
            rate: sp.freeTTS?.rate || '-2%',
            pitch: sp.freeTTS?.pitch || '-1Hz',
            style: sp.freeTTS?.style || 'serious',
          },
          scenes: sanitizedScenes,
        };

        setProject(nextProject);
        setActiveSceneId(sanitizedScenes[0].id);
        setSelectedActorId(sanitizedScenes[0].actors[0]?.id ?? null);
        setCurrentTime(0);
        setSingleShotPlayId(null);
        soundEngine.stopAll();
        soundEngine.clearSceneAudioSegments();
        soundEngine.preloadKitSfx(nextProject.scenes);
        soundEngine.startAmbienceAndNarration(0, nextProject.scenes);
        if (sanitizedScenes[0]?.soundCue && sanitizedScenes[0].soundCue !== 'none') {
          soundEngine.triggerSoundCue(sanitizedScenes[0].soundCue);
        }
        setIsPlaying(true);

        setPipeline((prev) => ({
          ...prev,
          currentStage: 8,
          approvedStages: [1, 2, 3, 4, 5, 6, 7, 8],
          approvedSceneGroups: [0, 1, 2, 3],
          aiNote:
            data.aiNote ||
            `Auto-produced "${nextProject.title}" (${nextProject.scenes.length} cuts, ${nextProject.totalDuration}s) with zero approval gates.`,
          beats: Array.isArray(data.beats) ? data.beats : prev.beats,
          shots: Array.isArray(data.shots) ? data.shots : prev.shots,
          cast: Array.isArray(data.cast) ? data.cast : prev.cast,
          sets: Array.isArray(data.sets) ? data.sets : prev.sets,
        }));
        setStudioNotice(
          `Auto-produced "${nextProject.title}" (${nextProject.scenes.length} shots · ${nextProject.totalDuration}s) — playing now.`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Auto-produce failed.';
      setStudioNotice(msg);
    } finally {
      setIsPipelineBusy(false);
    }
  }, [pipeline, presets]);

  const handleApproveStage = useCallback((stage: PipelineStageNumber) => {
    const nextStage = (stage < 8 ? stage + 1 : 8) as PipelineStageNumber;
    setPipeline((prev) => ({
      ...prev,
      approvedStages: Array.from(new Set([...prev.approvedStages, stage])),
      currentStage: nextStage,
    }));
    setReviewModalStage(null);
    setStudioNotice(
      stage < 8
        ? `Stage ${stage} approved. Proceed with Stage ${nextStage}.`
        : 'All 8 production stages approved. Ready to export 1080×1920 master.'
    );
  }, []);

  const handleTestCastLook = useCallback(
    (presetId: string, expression: FaceExpression, pose: ActorPose) => {
      const preset = presets.find((p) => p.id === presetId);
      const existing = activeScene.actors.find((a) => a.presetId === presetId);
      if (existing) {
        handleUpdateActor(existing.id, { expression, pose });
        setSelectedActorId(existing.id);
      } else {
        const cat =
          preset?.category === 'prop' ? ('prop' as const) : ('character' as const);
        const newId = `actor_preview_${Date.now().toString(36)}`;
        const spawned: SceneActorPlacement = {
          id: newId,
          presetId,
          label: preset?.name ?? presetId,
          category: cat,
          position: [0, 0, -0.6],
          rotationY: cat === 'character' ? Math.PI : 0,
          scale: 1,
          expression,
          pose,
        };
        handleUpdateScene({
          actors: [...activeScene.actors, spawned],
        });
        setSelectedActorId(newId);
      }
      setStudioNotice(
        `Previewing ${preset?.name ?? presetId} (${expression}, ${pose}) in viewport.`
      );
    },
    [presets, activeScene.actors, handleUpdateActor, handleUpdateScene]
  );

  const handleFocusSet = useCallback(
    (locationPresetId: string, lightingMode: LightingMode, fly?: boolean) => {
      handleUpdateScene({
        locationPresetId,
        lightingMode,
        cameraPosition: [1.4, 2.8, 8.6],
        cameraTarget: [0, 1.4, -1.2],
        cameraFov: 56,
      });
      if (fly) {
        setTimeout(() => {
          viewportRef.current?.startCameraFlyPreview();
        }, 120);
      }
    },
    [handleUpdateScene]
  );

  const handleCaptureHeroFrame = useCallback(
    (locationPresetId: string) => {
      const matchedSet = pipeline.sets.find(
        (s) => s.locationPresetId === locationPresetId
      );
      const targetLighting = matchedSet?.lightingMode ?? 'bright_toy_day';
      const matchingScene = project.scenes.find(
        (sc) => sc.locationPresetId === locationPresetId
      );

      if (matchingScene) {
        setActiveSceneId(matchingScene.id);
        setCurrentTime(matchingScene.startTime + 0.05);
      } else {
        handleUpdateScene({
          locationPresetId,
          lightingMode: targetLighting,
          cameraPosition: [1.4, 2.6, 7.6],
          cameraTarget: [0, 1.4, -0.8],
          cameraFov: 56,
        });
      }

      setTimeout(() => {
        const frameUrl = viewportRef.current?.captureVerticalFrameDataUrl(360, 640);
        if (frameUrl) {
          setPipeline((prev) => ({
            ...prev,
            stage5Frames: {
              ...prev.stage5Frames,
              [locationPresetId]: frameUrl,
            },
          }));
          setStudioNotice(`Captured 9:16 test frame for ${locationPresetId}.`);
        }
      }, 180);
    },
    [pipeline.sets, project.scenes, handleUpdateScene]
  );

  const handleJumpToScene = useCallback(
    (sceneId: string) => {
      const target = project.scenes.find((s) => s.id === sceneId);
      if (!target) return;
      setIsPlaying(false);
      setSingleShotPlayId(null);
      soundEngine.stopAll();
      soundEngine.stopBrowserFallback();
      setActiveSceneId(target.id);
      setCurrentTime(target.startTime + 0.04);
    },
    [project.scenes]
  );

  const handlePlaySingleShot = useCallback(
    (sceneId: string) => {
      const target = project.scenes.find((s) => s.id === sceneId);
      if (!target) return;
      setActiveSceneId(target.id);
      setCurrentTime(target.startTime);
      setSingleShotPlayId(target.id);
      soundEngine.preloadKitSfx([target]);
      soundEngine.startAmbienceAndNarration(target.startTime, project.scenes);
      if (target.soundCue && target.soundCue !== 'none') {
        soundEngine.triggerSoundCue(target.soundCue);
      }
      setIsPlaying(true);
    },
    [project.scenes]
  );

  const handleRetimeScene = useCallback((sceneId: string, newDuration: number) => {
    const clamped = Number(Math.max(0.4, Math.min(6, newDuration)).toFixed(2));
    setProject((prev) => {
      let cursor = 0;
      const updated = prev.scenes.map((sc) => {
        const span =
          sc.id === sceneId
            ? clamped
            : Number(Math.max(0.4, sc.endTime - sc.startTime).toFixed(2));
        const startTime = Number(cursor.toFixed(2));
        const endTime = Number((cursor + span).toFixed(2));
        cursor = endTime;
        return { ...sc, startTime, endTime };
      });
      return {
        ...prev,
        scenes: updated,
        totalDuration: Number(cursor.toFixed(2)),
      };
    });
    setPipeline((prev) => {
      let cursor = 0;
      const updatedShots = prev.shots.map((sh) => {
        const dur = sh.sceneId === sceneId ? clamped : sh.duration;
        const startTime = Number(cursor.toFixed(2));
        cursor += dur;
        return { ...sh, startTime, duration: dur };
      });
      return { ...prev, shots: updatedShots };
    });
  }, []);

  const handleUpdateSceneById = useCallback(
    (sceneId: string, patch: Partial<StudioScene>) => {
      setProject((prev) => ({
        ...prev,
        scenes: prev.scenes.map((sc) =>
          sc.id === sceneId ? { ...sc, ...patch } : sc
        ),
      }));
    },
    []
  );

  const handlePreviewFullVideo = useCallback(() => {
    setReviewModalStage(null);
    setSingleShotPlayId(null);
    setCurrentTime(0);
    if (project.scenes[0]) setActiveSceneId(project.scenes[0].id);
    soundEngine.preloadKitSfx(project.scenes);
    soundEngine.startAmbienceAndNarration(0, project.scenes);
    if (project.scenes[0]?.soundCue && project.scenes[0].soundCue !== 'none') {
      soundEngine.triggerSoundCue(project.scenes[0].soundCue);
    }
    const hasSynthAudio =
      Boolean(project.freeTTS.audioDataUrl) ||
      project.scenes.some((s) => Boolean(s.audioDataUrl));
    if (!hasSynthAudio && !isMuted) {
      soundEngine.speakBrowserFallback(project.narrationText, 0.96, 0.92);
    }
    setIsPlaying(true);
  }, [project.scenes, project.freeTTS.audioDataUrl, project.narrationText, isMuted]);

  const handleDownloadScriptJson = () => {
    const cleanExport = {
      title: project.title,
      genre: project.genre,
      totalDuration: project.totalDuration,
      narrationText: project.narrationText,
      freeTTS: {
        voice: project.freeTTS.voice,
        rate: project.freeTTS.rate,
        pitch: project.freeTTS.pitch,
        style: project.freeTTS.style,
      },
      scenes: project.scenes,
    };
    const blob = new Blob([JSON.stringify(cleanExport, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_script.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-[#0B0D11] text-zinc-100 overflow-hidden">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="h-13 shrink-0 flex items-center justify-between gap-8 px-5 border-b border-white/[0.08] bg-[#10131A]">
        {/* Zone 1: Single-line Wordmark */}
        <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          BlockStage Studio
        </span>

        {/* Zone 2: 4 Clean Single-Line Nav Actions */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => {
              setLeftTab('pipeline');
              setShowLeftRail(true);
            }}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showLeftRail && leftTab === 'pipeline'
                ? 'text-white underline underline-offset-4 decoration-rose-500'
                : 'hover:text-zinc-200'
            }`}
          >
            8-Stage Pipeline
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftTab('director');
              setShowLeftRail(true);
            }}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showLeftRail && leftTab === 'director'
                ? 'text-white underline underline-offset-4 decoration-rose-500'
                : 'hover:text-zinc-200'
            }`}
          >
            AI Director
          </button>
          <button
            type="button"
            onClick={() => {
              setLeftTab('presets');
              setShowLeftRail(true);
            }}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showLeftRail && leftTab === 'presets'
                ? 'text-white underline underline-offset-4 decoration-rose-500'
                : 'hover:text-zinc-200'
            }`}
          >
            Preset Library
          </button>
          <button
            type="button"
            onClick={() => setShowRightRail((v) => !v)}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showRightRail
                ? 'text-white underline underline-offset-4 decoration-rose-500'
                : 'hover:text-zinc-200'
            }`}
          >
            Manual Inspector
          </button>
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleToggleRecord}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isRecording
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-rose-600 hover:bg-rose-500 text-white'
            }`}
          >
            {isRecording ? 'Stop Recording' : 'Export 9:16 Video'}
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Left Collapsible Rail (8-Stage Pipeline / AI Director / Preset Library) */}
        {showLeftRail && (
          <aside className="w-[295px] shrink-0 h-full overflow-hidden flex flex-col">
            <div className="flex border-b border-white/[0.08] bg-[#141821]">
              <button
                type="button"
                onClick={() => setLeftTab('pipeline')}
                className={`flex-1 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  leftTab === 'pipeline'
                    ? 'bg-[#1D222E] text-white border-b-2 border-rose-500'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Pipeline ({pipeline.approvedStages.length}/8)
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('director')}
                className={`flex-1 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  leftTab === 'director'
                    ? 'bg-[#1D222E] text-white border-b-2 border-rose-500'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Director
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('presets')}
                className={`flex-1 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  leftTab === 'presets'
                    ? 'bg-[#1D222E] text-white border-b-2 border-rose-500'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Presets ({presets.length})
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-hidden">
              {leftTab === 'pipeline' ? (
                <PipelinePanel
                  pipeline={pipeline}
                  isBusy={isPipelineBusy}
                  onUpdatePipeline={handleUpdatePipeline}
                  onRunStageAI={handleRunStageAI}
                  onAutoProduceAll={handleAutoProduceAll}
                  onOpenStageReview={(stage) => setReviewModalStage(stage)}
                />
              ) : leftTab === 'director' ? (
                <DirectorPanel
                  messages={messages}
                  project={project}
                  isGenerating={isGenerating}
                  isSynthesizingAudio={isSynthesizingAudio}
                  activeProvider={directorProvider}
                  onSelectProvider={setDirectorProvider}
                  onOpenIntegrations={() => setShowIntegrationsModal(true)}
                  onSendCommand={handleSendCommand}
                  onGenerateTTS={handleGenerateTTS}
                  onAuditProject={() =>
                    void handleSendCommand(
                      'Audit and polish the current project using the Playbook standard: tighten pacing to ~17 fast-cut shots in ~20s (1.0-1.4s cuts unless longer requested), alternate shot scale every cut, place punchy WAV SFX cues (whoosh, poof, boom, gasp, ding, sparkle, bonk, rise) on impacts/whips/reveals while leaving calm shots as none, use expressive poses (hands_head, shrug, cheer, recoil, think, arms_up_panic), ensure clean 9:16 portrait framing with zero wall occlusion, verify multi-voice character roles, and enhance lighting contrast.'
                    )
                  }
                />
              ) : (
                <PresetLibraryPanel
                  presets={presets}
                  onSpawnPresetToScene={handleSpawnPresetToScene}
                  onSaveCurrentSceneAsPreset={handleSaveCurrentSceneAsPreset}
                  onSaveSelectedActorAsPreset={handleSaveSelectedActorAsPreset}
                  onDeletePreset={handleDeletePreset}
                  hasSelectedActor={Boolean(selectedActorId)}
                />
              )}
            </div>
          </aside>
        )}

        {/* Center 3D Viewport */}
        <main className="relative flex-1 min-w-0 h-full overflow-hidden">
          <StudioViewport
            ref={viewportRef}
            storyTitle={project.title}
            sceneData={activeScene}
            presets={presets}
            selectedActorId={selectedActorId}
            onSelectActor={(id) => {
              setSelectedActorId(id);
              if (id) setShowRightRail(true);
            }}
            onUpdateActorTransform={(actorId, patch) =>
              handleUpdateActor(actorId, patch)
            }
            onCaptureCamera={(pos, target, fov) => {
              handleUpdateScene({
                cameraPosition: pos,
                cameraTarget: target,
                cameraFov: fov,
              });
              setStudioNotice(`Captured manual orbit camera to "${activeScene.title}".`);
            }}
            transformMode={transformMode}
            isPlaying={isPlaying}
            currentTime={currentTime}
            showVerticalGuide={showVerticalGuide}
            collisionAvoidance={collisionAvoidance}
            styleBible={pipeline.styleBible}
            onRecordingComplete={(blobUrl, filename) => {
              setExportedVideo({ url: blobUrl, filename });
              setStudioNotice(`1080×1920 vertical video ready: ${filename}`);
            }}
          />

          {/* Compact Top-Left Viewport Tools (No Mid-Screen Occlusion) */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 bg-[#10131A]/90 border border-white/[0.08] rounded-md p-1">
            <button
              type="button"
              onClick={() => setShowLeftRail((v) => !v)}
              title="Toggle Left Panel"
              className="p-1.5 rounded text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-4 bg-white/[0.1]" />

            {(
              [
                { id: 'select', icon: MousePointer, label: 'Select' },
                { id: 'translate', icon: Move, label: 'Move' },
                { id: 'rotate', icon: RotateCw, label: 'Rotate' },
                { id: 'scale', icon: Scaling, label: 'Scale' },
              ] as const
            ).map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setTransformMode(tool.id)}
                  title={tool.label}
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    transformMode === tool.id
                      ? 'bg-rose-600 text-white'
                      : 'text-zinc-300 hover:bg-white/[0.08]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}

            <div className="w-px h-4 bg-white/[0.1]" />

            <button
              type="button"
              onClick={() => setShowVerticalGuide((v) => !v)}
              title="Toggle 9:16 Vertical Framing Guide"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showVerticalGuide
                  ? 'bg-[#222836] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {showVerticalGuide ? (
                <Eye className="w-3 h-3" />
              ) : (
                <EyeOff className="w-3 h-3" />
              )}
              9:16
            </button>

            <button
              type="button"
              onClick={() => setCollisionAvoidance((v) => !v)}
              title="Toggle Camera Collision Avoidance"
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                collisionAvoidance
                  ? 'bg-[#222836] text-emerald-300'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ShieldCheck className="w-3 h-3" />
              Cam Safe
            </button>

            <button
              type="button"
              onClick={() => {
                const zen = !showLeftRail && !showRightRail;
                setShowLeftRail(zen);
                setShowRightRail(zen);
              }}
              title="Toggle Zen Viewport"
              className="p-1.5 rounded text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowRightRail((v) => !v)}
              title="Toggle Right Inspector"
              className="p-1.5 rounded text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
            >
              <PanelRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Active Project Title & Episode Switcher (Top-Right of Viewport) */}
          <div className="absolute top-3 right-3 z-20 hidden sm:flex items-center gap-1.5 bg-[#10131A]/90 border border-white/[0.08] rounded-md px-2.5 py-1 text-xs">
            <button
              type="button"
              onClick={() => handleLoadEpisode(TWIN_ECHO_PROJECT)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                project.id === TWIN_ECHO_PROJECT.id
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Echo Twin
            </button>
            <button
              type="button"
              onClick={() => handleLoadEpisode(TWO_KEYS_PART_1_PROJECT)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                project.id === TWO_KEYS_PART_1_PROJECT.id
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Two Keys
            </button>
            <button
              type="button"
              onClick={() => handleLoadEpisode(USHER_PART_1_PROJECT)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                project.id === USHER_PART_1_PROJECT.id
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Usher P1
            </button>
            <button
              type="button"
              onClick={() => handleLoadEpisode(USHER_PART_2_PROJECT)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                project.id === USHER_PART_2_PROJECT.id
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Usher P2
            </button>
            <span className="text-zinc-600" aria-hidden="true">|</span>
            <span className="text-zinc-300 truncate max-w-[160px]">
              {activeScene.title}
            </span>
          </div>

          {/* Subtle Studio Action Notice */}
          {studioNotice && (
            <div className="absolute bottom-4 left-4 z-20 flex items-center gap-2 bg-[#141822] border border-white/[0.12] rounded-md px-3 py-2 text-xs text-zinc-200 max-w-md">
              <span className="truncate">{studioNotice}</span>
              <button
                type="button"
                onClick={() => setStudioNotice(null)}
                className="text-zinc-400 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Finished 9:16 Export Ready Card */}
          {exportedVideo && (
            <div className="absolute bottom-4 right-4 z-30 w-72 rounded-lg bg-[#141822] border border-white/[0.14] p-3 shadow-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  9:16 Video Ready
                </span>
                <button
                  type="button"
                  onClick={() => setExportedVideo(null)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <video
                src={exportedVideo.url}
                controls
                className="w-full aspect-[9/16] max-h-56 rounded bg-black object-contain"
              />
              <div className="flex items-center gap-2">
                <a
                  href={exportedVideo.url}
                  download={exportedVideo.filename}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download WebM
                </a>
                <button
                  type="button"
                  onClick={handleDownloadScriptJson}
                  className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded bg-[#202634] hover:bg-[#2B3345] text-xs font-medium text-zinc-200 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  JSON
                </button>
              </div>
            </div>
          )}
        </main>

        {/* Right Collapsible Inspector Rail */}
        {showRightRail && (
          <aside className="w-[275px] shrink-0 h-full overflow-hidden">
            <SceneInspector
              scene={activeScene}
              presets={presets}
              selectedActorId={selectedActorId}
              onSelectActor={setSelectedActorId}
              onUpdateActor={handleUpdateActor}
              onRemoveActor={handleRemoveActor}
              onUpdateScene={handleUpdateScene}
              onCaptureViewportCamera={() =>
                viewportRef.current?.captureCameraToScene()
              }
            />
          </aside>
        )}
      </div>

      {/* Bottom Timeline & Audio-First Scrubber Dock */}
      <TimelineDock
        project={project}
        activeSceneId={activeScene.id}
        currentTime={currentTime}
        isPlaying={isPlaying}
        loopEnabled={loopEnabled}
        isMuted={isMuted}
        isRecording={isRecording}
        isCollapsed={timelineCollapsed}
        onToggleCollapse={() => setTimelineCollapsed((c) => !c)}
        onTogglePlay={handleTogglePlay}
        onStop={handleStop}
        onToggleLoop={() => setLoopEnabled((l) => !l)}
        onToggleMute={handleToggleMute}
        onScrub={handleScrub}
        onSelectScene={(id) => setActiveSceneId(id)}
        onAddScene={handleAddScene}
        onDeleteScene={handleDeleteScene}
        onGenerateTTS={handleGenerateTTS}
        onToggleRecord={handleToggleRecord}
      />

      {/* Interactive 8-Stage Approval Modal */}
      {reviewModalStage !== null && (
        <StageReviewModal
          stage={reviewModalStage}
          pipeline={pipeline}
          project={project}
          presets={presets}
          activeSceneId={activeScene.id}
          isBusy={isPipelineBusy}
          isSynthesizingAudio={isSynthesizingAudio}
          loopSingleShot={loopSingleShot}
          onClose={() => setReviewModalStage(null)}
          onSelectStage={(nextStage) => {
            setPipeline((prev) => ({ ...prev, currentStage: nextStage }));
            setReviewModalStage(nextStage);
          }}
          onUpdatePipeline={handleUpdatePipeline}
          onRunStageAI={handleRunStageAI}
          onApproveStage={handleApproveStage}
          onTestCastLook={handleTestCastLook}
          onFocusSet={handleFocusSet}
          onCaptureHeroFrame={handleCaptureHeroFrame}
          onJumpToScene={handleJumpToScene}
          onPlaySingleShot={handlePlaySingleShot}
          onToggleLoopSingleShot={() => setLoopSingleShot((v) => !v)}
          onRetimeScene={handleRetimeScene}
          onUpdateSceneById={handleUpdateSceneById}
          onPreviewSoundCue={(cue) => soundEngine.previewSoundCue(cue)}
          onGenerateTTS={handleGenerateTTS}
          onPreviewFullVideo={handlePreviewFullVideo}
          onExportVideo={handleToggleRecord}
        />
      )}

      {/* MCP Server, AI Chatbots & Grok TTS Modal */}
      {showIntegrationsModal && (
        <AiIntegrationsModal
          activeProvider={directorProvider}
          onSelectProvider={setDirectorProvider}
          onClose={() => setShowIntegrationsModal(false)}
        />
      )}
    </div>
  );
}
