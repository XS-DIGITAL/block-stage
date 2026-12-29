import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Film,
  Mic,
  Pause,
  Play,
  Plus,
  Repeat,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StoryProject } from '../types/studio';

interface TimelineDockProps {
  project: StoryProject;
  activeSceneId: string;
  currentTime: number;
  isPlaying: boolean;
  loopEnabled: boolean;
  isMuted: boolean;
  isRecording: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onToggleMute: () => void;
  onScrub: (time: number) => void;
  onSelectScene: (sceneId: string) => void;
  onAddScene: () => void;
  onDeleteScene: (sceneId: string) => void;
  onGenerateTTS: () => void;
  onToggleRecord: () => void;
}

function formatTimecode(sec: number): string {
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  const tenths = Math.floor((sec % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export const TimelineDock: React.FC<TimelineDockProps> = ({
  project,
  activeSceneId,
  currentTime,
  isPlaying,
  loopEnabled,
  isMuted,
  isRecording,
  isCollapsed,
  onToggleCollapse,
  onTogglePlay,
  onStop,
  onToggleLoop,
  onToggleMute,
  onScrub,
  onSelectScene,
  onAddScene,
  onDeleteScene,
  onGenerateTTS,
  onToggleRecord,
}) => {
  const duration = Math.max(project.totalDuration, 1);
  const playheadPercent = Math.min(100, Math.max(0, (currentTime / duration) * 100));

  return (
    <div className="bg-[#11141B] border-t border-white/[0.08] select-none">
      {/* Compact Transport Bar */}
      <div className="flex items-center justify-between gap-4 px-3 py-1.5 border-b border-white/[0.06] bg-[#141821]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button
            type="button"
            onClick={onStop}
            aria-label="Stop"
            className="p-1.5 rounded bg-[#1C212D] hover:bg-[#252C3B] text-zinc-200 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            aria-label="Loop"
            className={`p-1.5 rounded cursor-pointer ${
              loopEnabled
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-[#1C212D] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label="Mute"
            className="p-1.5 rounded bg-[#1C212D] hover:bg-[#252C3B] text-zinc-300 cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <span className="ml-2 text-xs font-mono-tabular text-zinc-200 whitespace-nowrap shrink-0">
            {formatTimecode(currentTime)} / {formatTimecode(duration)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onGenerateTTS}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1B202C] hover:bg-[#232938] text-[11px] font-medium text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-3 h-3 text-rose-400" />
            {project.freeTTS.audioDataUrl ? 'Audio Ready' : 'Grok Voice'}
          </button>

          <button
            type="button"
            onClick={onToggleRecord}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              isRecording
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-[#1E2432] hover:bg-[#283042] text-zinc-100'
            }`}
          >
            <Film className="w-3 h-3" />
            {isRecording ? 'Stop 9:16' : 'Record 9:16'}
          </button>

          <button
            type="button"
            onClick={onAddScene}
            title="Add Scene"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#1B202C] hover:bg-[#232938] text-[11px] text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Scene
          </button>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? 'Expand timeline' : 'Collapse timeline'}
            className="p-1.5 rounded bg-[#1B202C] hover:bg-[#232938] text-zinc-300 cursor-pointer"
          >
            {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Minimal Scene Scrubber */}
      {!isCollapsed && (
        <div className="px-3 py-2 space-y-1.5">
          <input
            type="range"
            min={0}
            max={duration}
            step={0.05}
            value={currentTime}
            onChange={(e) => onScrub(Number(e.target.value))}
            aria-label="Timeline scrubber"
            className="w-full accent-rose-500 cursor-pointer h-1.5"
          />

          <div className="relative h-9 flex items-stretch gap-1">
            {project.scenes.map((scene, idx) => {
              const span = Math.max(0.5, scene.endTime - scene.startTime);
              const widthPct = (span / duration) * 100;
              const isActive = scene.id === activeSceneId;

              return (
                <div
                  key={scene.id}
                  style={{ width: `${widthPct}%` }}
                  title={`${scene.title} (${scene.startTime}s–${scene.endTime}s)`}
                  className={`group relative rounded border px-1.5 py-1 flex items-center justify-between overflow-hidden transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#231922] border-rose-500/70 text-white'
                      : 'bg-[#171B24] border-white/[0.07] text-zinc-300 hover:border-white/[0.18]'
                  }`}
                  onClick={() => {
                    onSelectScene(scene.id);
                    onScrub(scene.startTime + 0.05);
                  }}
                >
                  <span className="text-[11px] font-medium truncate">
                    {idx + 1}. {scene.title.replace(/^\d+\.\s*/, '')}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] font-mono-tabular text-zinc-500">
                      {Math.round(span)}s
                    </span>
                    {project.scenes.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteScene(scene.id);
                        }}
                        aria-label={`Delete ${scene.title}`}
                        className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-amber-400 pointer-events-none z-10"
              style={{ left: `${playheadPercent}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
