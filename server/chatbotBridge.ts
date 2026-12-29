import { getGrokApiKey } from './grokTts';
import {
  callExternalMcpTool,
  getExternalMcpServers,
  isMcpAuthConfigured,
} from './mcpStudio';
import { liveStudioStore } from './studioState';

export type ChatbotProviderId = 'gemini' | 'chatgpt' | 'grok';

export function getOpenAiApiKey(): string | null {
  const key = (process.env.OPENAI_API_KEY || '').trim();
  if (!key || key === 'MY_OPENAI_API_KEY') return null;
  return key;
}

export function getGeminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

export function getIntegrationStatusSnapshot() {
  return {
    providers: {
      gemini: {
        configured: Boolean(getGeminiApiKey()),
        label: 'Gemini (Built-in)',
        model: 'gemini-4-hydrogen',
      },
      chatgpt: {
        configured: Boolean(getOpenAiApiKey()),
        label: 'ChatGPT (OpenAI)',
        model: 'gpt-4o',
        envVar: 'OPENAI_API_KEY',
      },
      grok: {
        configured: Boolean(getGrokApiKey()),
        label: 'Grok (xAI)',
        model: 'grok-3',
        envVar: 'XAI_API_KEY',
      },
    },
    tts: {
      provider: 'grok-tts',
      configured: Boolean(getGrokApiKey()),
      envVar: 'XAI_API_KEY',
      voices: ['eve', 'ara', 'rex', 'sal', 'leo'],
    },
    mcp: {
      authRequired: isMcpAuthConfigured(),
      externalServers: getExternalMcpServers(),
      activityLog: liveStudioStore.activityLog,
      lastSyncedAt: liveStudioStore.lastSyncedAt,
    },
  };
}

interface OpenAiCompatToolDef {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
  _serverId: string;
  _rawName: string;
}

function buildExternalMcpToolDefinitions(): OpenAiCompatToolDef[] {
  const defs: OpenAiCompatToolDef[] = [];
  for (const server of getExternalMcpServers()) {
    if (server.status !== 'connected') continue;
    for (const tool of server.tools) {
      defs.push({
        type: 'function',
        function: {
          name: `mcp_${server.id}_${tool.name}`.slice(0, 64),
          description: `[External MCP: ${server.name}] ${tool.description || tool.name}`,
          parameters:
            tool.inputSchema && typeof tool.inputSchema === 'object'
              ? tool.inputSchema
              : { type: 'object', properties: {} },
        },
        _serverId: server.id,
        _rawName: tool.name,
      });
    }
  }
  return defs;
}

export async function runExternalChatbotDirector(params: {
  provider: 'chatgpt' | 'grok';
  systemInstruction: string;
  userContextPrompt: string;
}): Promise<Record<string, unknown>> {
  const isChatGpt = params.provider === 'chatgpt';
  const apiKey = isChatGpt ? getOpenAiApiKey() : getGrokApiKey();
  if (!apiKey) {
    throw new Error(
      isChatGpt
        ? 'OPENAI_API_KEY is not configured. Add your OpenAI API key in the AI Studio Secrets panel.'
        : 'XAI_API_KEY is not configured. Add your xAI Grok API key in the AI Studio Secrets panel.'
    );
  }

  const endpoint = isChatGpt
    ? 'https://api.openai.com/v1/chat/completions'
    : 'https://api.x.ai/v1/chat/completions';
  const model = isChatGpt ? 'gpt-4o' : 'grok-3';

  const mcpTools = buildExternalMcpToolDefinitions();
  const toolLookup = new Map(mcpTools.map((t) => [t.function.name, t]));

  const messages: Array<Record<string, unknown>> = [
    {
      role: 'system',
      content: `${params.systemInstruction}\n\nIMPORTANT: Respond with a valid JSON object matching the studio schema: { "actionType": "generate_story" | "edit_story" | "audit_and_polish" | "create_preset" | "update_active_scene" | "studio_advice", "reply": string, "manualHandoffNote"?: string, "actionSummary"?: string, "storyProject"?: object, "newPreset"?: object, "sceneUpdate"?: object }.`,
    },
    {
      role: 'user',
      content: params.userContextPrompt,
    },
  ];

  // Up to 2 tool-calling rounds if connected external MCP tools are invoked by ChatGPT/Grok
  for (let round = 0; round < 3; round++) {
    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: 0.7,
    };
    if (mcpTools.length > 0 && round < 2) {
      body.tools = mcpTools.map((t) => ({ type: t.type, function: t.function }));
    } else {
      body.response_format = { type: 'json_object' };
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = (await res.json().catch(() => ({}))) as {
      error?: { message?: string } | string;
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            function: { name: string; arguments: string };
          }>;
        };
      }>;
    };

    if (!res.ok) {
      const detail =
        typeof data.error === 'string'
          ? data.error
          : data.error?.message || `${model} API error (${res.status})`;
      throw new Error(detail);
    }

    const msg = data.choices?.[0]?.message;
    if (!msg) {
      throw new Error(`${model} returned an empty response.`);
    }

    if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0 && round < 2) {
      messages.push({
        role: 'assistant',
        content: msg.content ?? '',
        tool_calls: msg.tool_calls,
      });

      for (const tc of msg.tool_calls) {
        const mapped = toolLookup.get(tc.function.name);
        let toolOutput = '{"error":"Tool not found"}';
        if (mapped) {
          try {
            const parsedArgs = JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>;
            const result = await callExternalMcpTool(
              mapped._serverId,
              mapped._rawName,
              parsedArgs
            );
            toolOutput = JSON.stringify(result);
          } catch (err) {
            toolOutput = JSON.stringify({
              error: err instanceof Error ? err.message : 'MCP tool failed',
            });
          }
        }
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: toolOutput,
        });
      }
      continue;
    }

    const rawContent = String(msg.content || '{}').trim();
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawContent) as Record<string, unknown>;
    return parsed;
  }

  throw new Error(`${model} exceeded MCP tool call rounds without final JSON output.`);
}
