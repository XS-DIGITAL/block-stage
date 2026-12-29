import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Link2,
  Mic,
  Plug,
  RefreshCw,
  Shield,
  Terminal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';

export type ChatbotProviderId = 'gemini' | 'chatgpt' | 'grok';

export interface IntegrationStatus {
  providers: Record<
    ChatbotProviderId,
    {
      configured: boolean;
      label: string;
      model: string;
      envVar?: string;
    }
  >;
  tts: {
    provider: string;
    configured: boolean;
    envVar: string;
    voices: string[];
  };
  mcp: {
    authRequired: boolean;
    externalServers: Array<{
      id: string;
      name: string;
      url: string;
      status: 'connected' | 'error';
      tools: Array<{
        name: string;
        description?: string;
        inputSchema?: Record<string, unknown>;
      }>;
      lastError?: string;
      connectedAt: string;
    }>;
    activityLog: Array<{
      id: string;
      source: 'mcp' | 'chatgpt' | 'studio';
      tool: string;
      summary: string;
      timestamp: string;
    }>;
    lastSyncedAt: string | null;
  };
}

interface AiIntegrationsModalProps {
  activeProvider: ChatbotProviderId;
  onSelectProvider: (provider: ChatbotProviderId) => void;
  onClose: () => void;
}

export const AiIntegrationsModal: React.FC<AiIntegrationsModalProps> = ({
  activeProvider,
  onSelectProvider,
  onClose,
}) => {
  const [tab, setTab] = useState<'connect_chatbots' | 'studio_connections'>('connect_chatbots');
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [mcpName, setMcpName] = useState('');
  const [mcpUrl, setMcpUrl] = useState('');
  const [mcpError, setMcpError] = useState<string | null>(null);
  const [connectingMcp, setConnectingMcp] = useState(false);

  const [testToolResult, setTestToolResult] = useState<string | null>(null);
  const [testingVoice, setTestingVoice] = useState<string | null>(null);
  const [voiceTestMessage, setVoiceTestMessage] = useState<string | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const mcpUrlEndpoint = `${origin}/mcp`;
  const sseUrlEndpoint = `${origin}/sse`;
  const openApiEndpoint = `${origin}/openapi.json`;

  const claudeConfigSnippet = JSON.stringify(
    {
      mcpServers: {
        blockstage_studio: {
          type: 'http',
          url: mcpUrlEndpoint,
        },
      },
    },
    null,
    2
  );

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/integrations/status');
      if (res.ok) {
        const data = (await res.json()) as IntegrationStatus;
        setStatus(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const handleCopy = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleConnectExternalMcp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpUrl.trim()) return;
    setConnectingMcp(true);
    setMcpError(null);
    try {
      const res = await fetch('/api/integrations/mcp/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: mcpName.trim() || 'External MCP', url: mcpUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to connect MCP server.');
      }
      setMcpName('');
      setMcpUrl('');
      await fetchStatus();
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : 'MCP connection failed.');
    } finally {
      setConnectingMcp(false);
    }
  };

  const handleRemoveExternalMcp = async (id: string) => {
    await fetch(`/api/integrations/mcp/servers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    await fetchStatus();
  };

  const handleCallTool = async (serverId: string, toolName: string) => {
    setTestToolResult('Running MCP tool...');
    try {
      const res = await fetch('/api/integrations/mcp/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, toolName, args: {} }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Tool call failed.');
      setTestToolResult(JSON.stringify(data.result, null, 2));
    } catch (err) {
      setTestToolResult(err instanceof Error ? err.message : 'Tool call error.');
    }
  };

  const handleTestGrokVoice = async (voiceId: string) => {
    setTestingVoice(voiceId);
    setVoiceTestMessage(null);
    try {
      const res = await fetch('/api/tts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `BlockStage Studio narration check on Grok voice ${voiceId}.`,
          voice: voiceId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Grok TTS error.');
      const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
      await audio.play();
      setVoiceTestMessage(`Playing Grok "${voiceId}" sample.`);
    } catch (err) {
      setVoiceTestMessage(err instanceof Error ? err.message : 'Could not test Grok TTS.');
    } finally {
      setTestingVoice(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-xl bg-[#11141B] border border-white/[0.12] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/[0.08] bg-[#151922] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Plug className="w-4 h-4 text-rose-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                MCP Server, AI Chatbots & Grok Voice
              </h2>
              <p className="text-[11px] text-zinc-400">
                Connect ChatGPT or Claude via MCP, switch Director chatbots, and manage Grok TTS
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void fetchStatus()}
              disabled={loading}
              title="Refresh connection status"
              className="p-1.5 rounded bg-[#1E2432] hover:bg-[#272F40] text-zinc-300 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded bg-[#1E2432] hover:bg-[#272F40] text-zinc-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/[0.08] bg-[#131720] px-4 gap-2">
          <button
            type="button"
            onClick={() => setTab('connect_chatbots')}
            className={`py-2.5 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'connect_chatbots'
                ? 'border-rose-500 text-white'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Connect ChatGPT / Claude → Studio (MCP)
          </button>
          <button
            type="button"
            onClick={() => setTab('studio_connections')}
            className={`py-2.5 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              tab === 'studio_connections'
                ? 'border-rose-500 text-white'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            AI Chatbots, Grok Voice & External MCP
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {tab === 'connect_chatbots' ? (
            <>
              {/* Security badge */}
              <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-medium text-zinc-100">
                    {status?.mcp.authRequired
                      ? 'MCP Endpoint Protected (Bearer MCP_AUTH_TOKEN Active)'
                      : 'Open Preview Mode (Set MCP_AUTH_TOKEN in Secrets before sharing)'}
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Commands sent from ChatGPT or Claude via MCP update this live 3D Studio in real
                    time ({status?.mcp.lastSyncedAt ? 'Live browser sync active' : 'Syncing...'}).
                  </p>
                </div>
              </div>

              {/* Endpoint URLs */}
              <div className="space-y-2.5">
                <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-rose-400" />
                      Streamable HTTP MCP URL (ChatGPT Connectors / Cursor / Claude)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('mcp', mcpUrlEndpoint)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#222836] hover:bg-[#2B3345] text-[11px] text-zinc-200 cursor-pointer"
                    >
                      {copiedKey === 'mcp' ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedKey === 'mcp' ? 'Copied' : 'Copy URL'}
                    </button>
                  </div>
                  <code className="block rounded bg-[#0B0D11] border border-white/[0.08] px-2.5 py-1.5 text-[11px] font-mono-tabular text-zinc-200 break-all">
                    {mcpUrlEndpoint}
                  </code>
                  <p className="text-[11px] text-zinc-400">
                    In ChatGPT: Open <span className="text-zinc-200">Settings → Connectors / Apps → Add custom MCP server</span>, paste this URL, and ask ChatGPT to inspect scenes, load stories, change poses, or run Grok Voice.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-zinc-200">Legacy MCP SSE URL</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('sse', sseUrlEndpoint)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#222836] hover:bg-[#2B3345] text-[10px] text-zinc-200 cursor-pointer"
                      >
                        {copiedKey === 'sse' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <code className="block rounded bg-[#0B0D11] border border-white/[0.06] px-2 py-1 text-[10px] font-mono-tabular text-zinc-300 break-all">
                      {sseUrlEndpoint}
                    </code>
                  </div>

                  <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-zinc-200">ChatGPT Custom GPT OpenAPI URL</span>
                      <button
                        type="button"
                        onClick={() => handleCopy('openapi', openApiEndpoint)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#222836] hover:bg-[#2B3345] text-[10px] text-zinc-200 cursor-pointer"
                      >
                        {copiedKey === 'openapi' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <code className="block rounded bg-[#0B0D11] border border-white/[0.06] px-2 py-1 text-[10px] font-mono-tabular text-zinc-300 break-all">
                      {openApiEndpoint}
                    </code>
                  </div>
                </div>

                <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-zinc-200 flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-zinc-400" />
                      MCP Client JSON Config (Claude / Cursor / VS Code)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('json', claudeConfigSnippet)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#222836] hover:bg-[#2B3345] text-[11px] text-zinc-200 cursor-pointer"
                    >
                      {copiedKey === 'json' ? 'Copied' : 'Copy JSON'}
                    </button>
                  </div>
                  <pre className="rounded bg-[#0B0D11] border border-white/[0.06] p-2 text-[10px] font-mono-tabular text-zinc-300 overflow-x-auto">
                    {claudeConfigSnippet}
                  </pre>
                </div>
              </div>

              {/* Exposed Tools + Live Log */}
              <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-2">
                <div className="font-semibold text-white">
                  Studio MCP Tools & Recent External Activity
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'get_studio_state',
                    'list_presets',
                    'create_story_project',
                    'update_scene',
                    'set_actor_pose',
                    'create_character_preset',
                    'generate_grok_voiceover',
                  ].map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded bg-[#0B0D11] border border-white/[0.08] text-[10px] font-mono-tabular text-zinc-300"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <div className="pt-1 space-y-1 max-h-32 overflow-y-auto">
                  {status?.mcp.activityLog && status.mcp.activityLog.length > 0 ? (
                    status.mcp.activityLog.map((act) => (
                      <div
                        key={act.id}
                        className="flex items-center justify-between text-[11px] bg-[#0B0D11] rounded px-2 py-1 border border-white/[0.05]"
                      >
                        <span className="text-zinc-200 truncate">
                          <span className="text-rose-400 font-mono-tabular mr-1.5">
                            [{act.source}]
                          </span>
                          {act.tool}: {act.summary}
                        </span>
                        <span className="text-[10px] text-zinc-500 font-mono-tabular shrink-0 ml-2">
                          {new Date(act.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-zinc-500">
                      No external MCP or ChatGPT calls received in this session yet.
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Narrative Voice: Grok TTS */}
              <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mic className="w-4 h-4 text-rose-400" />
                    <span className="font-semibold text-white">
                      Narrative Voice Engine: xAI Grok TTS (`grok-tts`)
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                      status?.tts.configured
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {status?.tts.configured ? 'XAI_API_KEY Ready' : 'Set XAI_API_KEY in Secrets'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  All scene narration voices automatically map to xAI Grok TTS voices: Narrator (
                  <code className="text-zinc-200">eve</code>), Whisper/Monster (
                  <code className="text-zinc-200">leo</code>), Authority (
                  <code className="text-zinc-200">rex</code>), Lead Female (
                  <code className="text-zinc-200">ara</code>), Peer (
                  <code className="text-zinc-200">sal</code>).
                </p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(['eve', 'ara', 'rex', 'sal', 'leo'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={testingVoice !== null}
                      onClick={() => void handleTestGrokVoice(v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#222836] hover:bg-[#2B3345] disabled:opacity-50 text-[11px] text-zinc-100 cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3 text-rose-400" />
                      {testingVoice === v ? `Testing ${v}...` : `Test "${v}"`}
                    </button>
                  ))}
                  {voiceTestMessage && (
                    <span className="text-[11px] text-zinc-300 ml-1">{voiceTestMessage}</span>
                  )}
                </div>
              </div>

              {/* Studio AI Chatbot Provider Selector */}
              <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-rose-400" />
                  <span className="font-semibold text-white">
                    Director AI Chatbot Connection
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Choose which AI chatbot directs scenes in the left Director panel. API keys remain
                  strictly on the server via AI Studio Secrets.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['gemini', 'chatgpt', 'grok'] as ChatbotProviderId[]).map((pid) => {
                    const info = status?.providers[pid];
                    const selected = activeProvider === pid;
                    const configured = info?.configured ?? pid === 'gemini';
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => onSelectProvider(pid)}
                        className={`rounded-lg p-2.5 border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-rose-600/20 border-rose-500 text-white'
                            : 'bg-[#0B0D11] border-white/[0.08] text-zinc-300 hover:border-white/[0.2]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-xs">
                            {info?.label ?? pid.toUpperCase()}
                          </span>
                          <span
                            className={`text-[10px] ${
                              configured ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {configured ? 'Ready' : `Needs ${info?.envVar}`}
                          </span>
                        </div>
                        <div className="text-[10px] text-zinc-400 mt-1 font-mono-tabular">
                          {info?.model ?? ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* External MCP Server Connections */}
              <div className="rounded-lg bg-[#161A23] border border-white/[0.08] p-3 space-y-2.5">
                <div className="font-semibold text-white">
                  Connect Studio to External MCP Tool Servers
                </div>
                <form onSubmit={handleConnectExternalMcp} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                  <input
                    type="text"
                    value={mcpName}
                    onChange={(e) => setMcpName(e.target.value)}
                    placeholder="Server name (e.g. StoryKB)"
                    className="sm:col-span-2 rounded bg-[#0B0D11] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
                  />
                  <input
                    type="url"
                    value={mcpUrl}
                    onChange={(e) => setMcpUrl(e.target.value)}
                    placeholder="https://your-mcp-server.example.com/mcp"
                    className="sm:col-span-2 rounded bg-[#0B0D11] border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-rose-500"
                  />
                  <button
                    type="submit"
                    disabled={connectingMcp || !mcpUrl.trim()}
                    className="rounded bg-rose-600 hover:bg-rose-500 disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    {connectingMcp ? 'Connecting...' : 'Connect MCP'}
                  </button>
                </form>
                {mcpError && <p className="text-[11px] text-rose-400">{mcpError}</p>}

                {status?.mcp.externalServers && status.mcp.externalServers.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    {status.mcp.externalServers.map((srv) => (
                      <div
                        key={srv.id}
                        className="rounded bg-[#0B0D11] border border-white/[0.08] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-semibold text-zinc-100">{srv.name}</span>
                            <span className="ml-2 text-[10px] font-mono-tabular text-zinc-400 truncate">
                              {srv.url}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRemoveExternalMcp(srv.id)}
                            aria-label={`Disconnect ${srv.name}`}
                            className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {srv.tools.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {srv.tools.map((t) => (
                              <button
                                key={t.name}
                                type="button"
                                onClick={() => void handleCallTool(srv.id, t.name)}
                                title={t.description || `Test ${t.name}`}
                                className="px-2 py-0.5 rounded bg-[#1B202C] hover:bg-[#262E40] text-[10px] font-mono-tabular text-zinc-200 cursor-pointer"
                              >
                                ▶ {t.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-500">
                    No external MCP servers connected yet. Connected tools are automatically made
                    available to ChatGPT and Grok when directing.
                  </p>
                )}

                {testToolResult && (
                  <pre className="rounded bg-[#090B10] border border-white/[0.08] p-2 text-[10px] font-mono-tabular text-zinc-300 max-h-36 overflow-auto">
                    {testToolResult}
                  </pre>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
