import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  ImagePlus,
  Mic,
  Plug,
  Send,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { DirectorMessage, StoryProject } from '../types/studio';
import { ChatbotProviderId } from './AiIntegrationsModal';

interface DirectorPanelProps {
  messages: DirectorMessage[];
  project: StoryProject;
  isGenerating: boolean;
  isSynthesizingAudio: boolean;
  activeProvider: ChatbotProviderId;
  onSelectProvider: (provider: ChatbotProviderId) => void;
  onOpenIntegrations: () => void;
  onSendCommand: (
    command: string,
    attachment?: { base64: string; mimeType: string; previewUrl: string }
  ) => void;
  onGenerateTTS: () => void;
  onAuditProject: () => void;
}

export const DirectorPanel: React.FC<DirectorPanelProps> = ({
  messages,
  project,
  isGenerating,
  isSynthesizingAudio,
  activeProvider,
  onSelectProvider,
  onOpenIntegrations,
  onSendCommand,
  onGenerateTTS,
  onAuditProject,
}) => {
  const [input, setInput] = useState('');
  const [expandedJsonId, setExpandedJsonId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasAudio = Boolean(
    project.freeTTS.audioDataUrl || project.scenes.some((s) => Boolean(s.audioDataUrl))
  );

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const [header, base64] = result.split(',');
      if (!base64) return;
      const mimeMatch = header.match(/data:([^;]+);/);
      setAttachment({
        base64,
        mimeType: mimeMatch?.[1] || file.type || 'image/png',
        previewUrl: result,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !attachment) || isGenerating) return;
    onSendCommand(trimmed || 'Create a Roblox character preset from this image', attachment ?? undefined);
    setInput('');
    setAttachment(null);
    setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, 80);
  };

  const handleCopy = (id: string, payload: unknown) => {
    void navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  return (
    <div className="flex flex-col h-full bg-[#11141B] border-r border-white/[0.08]">
      {/* Compact 1-Line Audio & QC Strip */}
      <div className="px-3 py-2 border-b border-white/[0.08] bg-[#151922] flex items-center justify-between gap-2">
        <div className="min-w-0 text-[11px] text-zinc-400 font-mono-tabular truncate">
          <span>{project.scenes.length} cuts</span>
          <span className="mx-1.5" aria-hidden="true">·</span>
          <span>{project.totalDuration.toFixed(0)}s</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onAuditProject}
            disabled={isGenerating}
            title="Director QC: audit audio, pacing, lighting & camera shots"
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-[#222836] hover:bg-[#2B3345] disabled:opacity-50 text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wand2 className="w-3 h-3" />
            QC
          </button>

          <button
            type="button"
            onClick={onGenerateTTS}
            disabled={isSynthesizingAudio}
            title="Synthesize scene narration with xAI Grok TTS"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasAudio ? (
              <Volume2 className="w-3 h-3" />
            ) : (
              <Mic className="w-3 h-3" />
            )}
            {isSynthesizingAudio
              ? 'Synthesizing...'
              : hasAudio
                ? 'Audio Ready'
                : 'Grok Voice'}
          </button>
        </div>
      </div>

      {/* Compact 1-Line AI Chatbot & MCP Bar */}
      <div className="px-3 py-1.5 border-b border-white/[0.08] bg-[#131720] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-0.5 bg-[#0B0D11] border border-white/[0.08] rounded p-0.5">
          {(
            [
              { id: 'gemini', label: 'Gemini' },
              { id: 'chatgpt', label: 'ChatGPT' },
              { id: 'grok', label: 'Grok' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectProvider(item.id)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors cursor-pointer ${
                activeProvider === item.id
                  ? 'bg-rose-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenIntegrations}
          title="Connect ChatGPT, Claude, or Cursor via MCP & configure Grok TTS"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium bg-[#1D222E] hover:bg-[#262E40] border border-white/[0.08] text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plug className="w-3 h-3 text-rose-400" />
          MCP & Chatbots
        </button>
      </div>

      {/* Minimal Chat Stream */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
              msg.role === 'user'
                ? 'bg-[#1D222E] text-zinc-100 ml-5 border border-white/[0.06]'
                : 'bg-[#151821] text-zinc-300 mr-2 border border-white/[0.06]'
            }`}
          >
            {msg.imageUrl && (
              <img
                src={msg.imageUrl}
                alt="Character reference"
                className="w-20 h-20 object-cover rounded mb-2 border border-white/10"
              />
            )}

            <p className="whitespace-pre-wrap text-zinc-200">{msg.content}</p>

            {msg.manualHandoffNote && (
              <p className="mt-1.5 text-[11px] text-amber-300/90">
                {msg.manualHandoffNote}
              </p>
            )}

            {msg.jsonPayload !== undefined && (
              <div className="mt-2 pt-1.5 border-t border-white/[0.06]">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedJsonId(expandedJsonId === msg.id ? null : msg.id)
                    }
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    {expandedJsonId === msg.id ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.jsonPayload)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedId === msg.id ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {expandedJsonId === msg.id && (
                  <pre className="mt-1.5 p-2 rounded bg-[#090B10] border border-white/[0.06] text-[10px] font-mono-tabular text-zinc-300 overflow-x-auto max-h-48">
                    {JSON.stringify(msg.jsonPayload, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>
        ))}

        {isGenerating && (
          <div className="rounded-lg px-3 py-2 bg-[#151821] border border-white/[0.06] text-xs text-zinc-400">
            Generating 17-shot fast-cut script & 3D scenes...
          </div>
        )}
      </div>

      {/* Compact Command Input + Image Upload */}
      <div className="p-2.5 border-t border-white/[0.08] bg-[#131720] space-y-2">
        {attachment && (
          <div className="flex items-center gap-2 bg-[#1B202C] rounded p-1.5 border border-white/[0.08]">
            <img
              src={attachment.previewUrl}
              alt="Upload preview"
              className="w-8 h-8 rounded object-cover"
            />
            <span className="text-[11px] text-zinc-300 flex-1 truncate">
              Character image attached
            </span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-end gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImagePick}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach Roblox character image"
            aria-label="Attach character image"
            className="h-9 w-9 inline-flex items-center justify-center rounded-md bg-[#1B202C] hover:bg-[#252C3B] text-zinc-300 transition-colors shrink-0 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            rows={2}
            placeholder="Story idea, edit, or attach character..."
            className="flex-1 resize-none rounded-md bg-[#0B0D11] border border-white/[0.1] px-2.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
          />

          <button
            type="submit"
            disabled={(!input.trim() && !attachment) || isGenerating}
            aria-label="Send command"
            className="h-9 w-9 inline-flex items-center justify-center rounded-md bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white transition-colors shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <Wand2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
