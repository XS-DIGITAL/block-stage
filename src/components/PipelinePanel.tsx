import React from 'react';
import {
  CheckCircle2,
  Circle,
  Eye,
  Play,
  Sparkles,
} from 'lucide-react';
import { STAGE_META } from '../data/pipelineDefaults';
import { PipelineStageNumber, PipelineState } from '../types/studio';

interface PipelinePanelProps {
  pipeline: PipelineState;
  isBusy: boolean;
  onUpdatePipeline: (patch: Partial<PipelineState>) => void;
  onRunStageAI: (stage: PipelineStageNumber, feedback?: string) => void;
  onAutoProduceAll: () => void;
  onOpenStageReview: (stage: PipelineStageNumber) => void;
}

export const PipelinePanel: React.FC<PipelinePanelProps> = ({
  pipeline,
  isBusy,
  onUpdatePipeline,
  onRunStageAI,
  onAutoProduceAll,
  onOpenStageReview,
}) => {
  const activeMeta =
    STAGE_META.find((s) => s.stage === pipeline.currentStage) ?? STAGE_META[0];
  const autoOn = pipeline.autoMode ?? true;

  return (
    <div className="flex flex-col h-full bg-[#11141B] border-r border-white/[0.08]">
      {/* Premise & Timing Inputs */}
      <div className="p-3 border-b border-white/[0.08] bg-[#151922] space-y-2.5">
        <label className="block">
          <span className="text-[11px] font-medium text-zinc-400 block mb-1">
            Story Premise (Stage 1)
          </span>
          <textarea
            rows={2}
            value={pipeline.premise}
            onChange={(e) => onUpdatePipeline({ premise: e.target.value })}
            placeholder="In this town, whatever happens to your twin happens to you..."
            className="w-full resize-none rounded bg-[#0B0D11] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] text-zinc-400 block mb-1">
              Target Runtime
            </span>
            <select
              value={pipeline.targetRuntime}
              onChange={(e) =>
                onUpdatePipeline({ targetRuntime: Number(e.target.value) })
              }
              className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1 text-xs text-zinc-100"
            >
              <option value={20}>20s (17 shots)</option>
              <option value={35}>35s (~90w)</option>
              <option value={42}>42s (~105w)</option>
              <option value={55}>55s (~140w)</option>
            </select>
          </label>

          <label className="block">
            <span className="text-[11px] text-zinc-400 block mb-1">
              Cut Pacing
            </span>
            <select
              value={pipeline.avgShotTarget}
              onChange={(e) =>
                onUpdatePipeline({
                  avgShotTarget: Number(e.target.value) as 0.8 | 1.4,
                })
              }
              className="w-full rounded bg-[#0B0D11] border border-white/[0.1] px-2 py-1 text-xs text-zinc-100"
            >
              <option value={0.8}>0.8s Chaotic</option>
              <option value={1.4}>1.4s Story</option>
            </select>
          </label>
        </div>

        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
          <span className="text-[11px] font-medium text-zinc-300">
            Auto Mode (Skip Approval Gates)
          </span>
          <input
            type="checkbox"
            checked={autoOn}
            onChange={(e) => onUpdatePipeline({ autoMode: e.target.checked })}
            className="w-3.5 h-3.5 accent-rose-500 cursor-pointer"
          />
        </label>
      </div>

      {/* 8-Stage Production Stepper */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {STAGE_META.map((item) => {
          const isApproved = pipeline.approvedStages.includes(item.stage);
          const isCurrent = pipeline.currentStage === item.stage;
          return (
            <button
              key={item.stage}
              type="button"
              onClick={() => {
                onUpdatePipeline({ currentStage: item.stage });
                onOpenStageReview(item.stage);
              }}
              className={`w-full text-left rounded-md px-2.5 py-2 border transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-[#1D222E] border-rose-500/60 text-white'
                  : 'bg-[#151821] border-white/[0.06] text-zinc-300 hover:border-white/[0.16]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {isApproved ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isCurrent ? 'text-rose-400' : 'text-zinc-600'
                      }`}
                    />
                  )}
                  <span className="text-xs font-medium truncate">
                    {item.stage}. {item.title}
                  </span>
                </div>
                <span className="text-[10px] font-mono-tabular text-zinc-400 shrink-0">
                  {isApproved ? 'Done' : isCurrent ? 'Active' : ''}
                </span>
              </div>
            </button>
          );
        })}

        {pipeline.aiNote && (
          <div className="mt-2 rounded-md bg-[#151922] border border-white/[0.08] p-2.5 text-[11px] leading-relaxed text-zinc-300">
            {pipeline.aiNote}
          </div>
        )}
      </div>

      {/* Active Stage Actions */}
      <div className="p-2.5 border-t border-white/[0.08] bg-[#131720] space-y-1.5">
        <button
          type="button"
          onClick={onAutoProduceAll}
          disabled={isBusy}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
          {isBusy
            ? 'Producing Full Story...'
            : 'Auto-Produce Full Story (1→8)'}
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onRunStageAI(pipeline.currentStage)}
            disabled={isBusy}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-[#1E2432] hover:bg-[#272F40] disabled:opacity-50 border border-white/[0.08] text-[11px] font-medium text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Run Stage {pipeline.currentStage}
          </button>

          <button
            type="button"
            onClick={() => onOpenStageReview(pipeline.currentStage)}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md bg-[#1E2432] hover:bg-[#272F40] border border-white/[0.08] text-[11px] font-medium text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {pipeline.currentStage === 6 ? (
              <Play className="w-3 h-3" />
            ) : (
              <Eye className="w-3 h-3" />
            )}
            Inspect {activeMeta.stage}
          </button>
        </div>
      </div>
    </div>
  );
};
