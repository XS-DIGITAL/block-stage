import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import type { Express, Request, Response, NextFunction } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  enforceCameraFramingAndCues,
  liveStudioStore,
  normalizeStoryTiming,
} from './studioState';
import { resolveGrokVoiceId, synthesizeGrokTTSSegment } from './grokTts';

export interface ExternalMcpToolInfo {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface ExternalMcpServerEntry {
  id: string;
  name: string;
  url: string;
  status: 'connected' | 'error';
  tools: ExternalMcpToolInfo[];
  lastError?: string;
  connectedAt: string;
}

const externalMcpServers = new Map<string, ExternalMcpServerEntry>();

export function getExternalMcpServers(): ExternalMcpServerEntry[] {
  return Array.from(externalMcpServers.values());
}

function getConfiguredMcpToken(): string | null {
  const token = (process.env.MCP_AUTH_TOKEN || '').trim();
  if (!token || token === 'MY_MCP_AUTH_TOKEN') return null;
  return token;
}

export function isMcpAuthConfigured(): boolean {
  return Boolean(getConfiguredMcpToken());
}

function constantTimeTokenMatch(provided: string, expected: string): boolean {
  const hashA = crypto.createHash('sha256').update(provided).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function verifyMcpAuth(req: Request, res: Response, next: NextFunction) {
  const expected = getConfiguredMcpToken();
  if (!expected) {
    next();
    return;
  }
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearer || !constantTimeTokenMatch(bearer, expected)) {
    res.status(401).json({ error: 'Unauthorized: valid MCP_AUTH_TOKEN Bearer token required.' });
    return;
  }
  next();
}

function isPublicIpAddress(ip: string): boolean {
  const cleaned = ip.replace(/^::ffff:/i, '');
  if (net.isIPv4(cleaned)) {
    const parts = cleaned.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false; // link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a >= 224) return false; // multicast / reserved
    return true;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return false;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return false; // ULA
    if (lower.startsWith('fe80')) return false; // link-local
    if (lower.startsWith('ff')) return false; // multicast
    return true;
  }
  return false;
}

export async function validateSafePublicMcpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid MCP server URL.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('External MCP server URL must use https://.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or local hostnames are not permitted for external MCP servers.');
  }

  if (net.isIP(host)) {
    if (!isPublicIpAddress(host)) {
      throw new Error('Private or reserved IP addresses are not permitted.');
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (!records || records.length === 0) {
    throw new Error(`Could not resolve hostname "${host}".`);
  }
  for (const rec of records) {
    if (!isPublicIpAddress(rec.address)) {
      throw new Error(`Hostname "${host}" resolved to a non-public IP address.`);
    }
  }

  return parsed;
}

export async function connectExternalMcpServer(
  name: string,
  rawUrl: string
): Promise<ExternalMcpServerEntry> {
  const safeUrl = await validateSafePublicMcpUrl(rawUrl);
  const id = `mcp_${crypto.createHash('sha256').update(safeUrl.toString()).digest('hex').slice(0, 10)}`;

  const client = new Client(
    { name: 'blockstage-studio-client', version: '1.0.0' },
    { capabilities: {} }
  );
  const transport = new StreamableHTTPClientTransport(safeUrl);

  try {
    await Promise.race([
      client.connect(transport),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('External MCP connection timed out (10s).')), 10000)
      ),
    ]);

    const listed = await client.listTools();
    const tools: ExternalMcpToolInfo[] = (listed.tools || []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: (t.inputSchema ?? undefined) as Record<string, unknown> | undefined,
    }));

    const entry: ExternalMcpServerEntry = {
      id,
      name: name.trim() || safeUrl.hostname,
      url: safeUrl.toString(),
      status: 'connected',
      tools,
      connectedAt: new Date().toISOString(),
    };
    externalMcpServers.set(id, entry);
    liveStudioStore.recordActivity(
      'studio',
      'connect_external_mcp',
      `Connected "${entry.name}" (${tools.length} tools)`
    );
    return entry;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'MCP handshake failed.';
    const entry: ExternalMcpServerEntry = {
      id,
      name: name.trim() || safeUrl.hostname,
      url: safeUrl.toString(),
      status: 'error',
      tools: [],
      lastError: msg,
      connectedAt: new Date().toISOString(),
    };
    externalMcpServers.set(id, entry);
    throw new Error(msg);
  } finally {
    await transport.close().catch(() => {});
  }
}

export async function callExternalMcpTool(
  serverId: string,
  toolName: string,
  args: Record<string, unknown> = {}
): Promise<unknown> {
  const server = externalMcpServers.get(serverId);
  if (!server) {
    throw new Error(`External MCP server "${serverId}" is not registered.`);
  }
  const safeUrl = await validateSafePublicMcpUrl(server.url);
  const client = new Client(
    { name: 'blockstage-studio-client', version: '1.0.0' },
    { capabilities: {} }
  );
  const transport = new StreamableHTTPClientTransport(safeUrl);

  try {
    await Promise.race([
      client.connect(transport),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('External MCP tool call timed out (12s).')), 12000)
      ),
    ]);
    const result = await client.callTool({ name: toolName, arguments: args });
    liveStudioStore.recordActivity('studio', `${server.name}:${toolName}`, 'Invoked external MCP tool');
    return result;
  } finally {
    await transport.close().catch(() => {});
  }
}

// ============================================================================
// SHARED STUDIO MUTATION HANDLERS (USED BY MCP TOOLS & CHATGPT OPENAPI ACTIONS)
// ============================================================================

function handleGetStudioState() {
  const proj = liveStudioStore.project;
  const scenes = Array.isArray(proj.scenes) ? proj.scenes : [];
  return {
    title: proj.title || 'Untitled',
    genre: proj.genre || 'Everyday-Rule Mystery',
    totalDuration: proj.totalDuration || 0,
    activeSceneId: liveStudioStore.activeSceneId || (scenes[0] as Record<string, unknown> | undefined)?.id || '',
    narrationText: proj.narrationText || '',
    lastSyncedAt: liveStudioStore.lastSyncedAt,
    scenes: scenes.map((sc) => {
      const s = sc as Record<string, unknown>;
      const actors = Array.isArray(s.actors) ? s.actors : [];
      return {
        id: s.id,
        title: s.title,
        startTime: s.startTime,
        endTime: s.endTime,
        locationPresetId: s.locationPresetId,
        lightingMode: s.lightingMode,
        cameraMove: s.cameraMove,
        shotType: s.shotType,
        caption: s.caption,
        narrationSegment: s.narrationSegment,
        effect: s.effect,
        soundCue: s.soundCue,
        voiceRole: s.voiceRole,
        actors: actors.map((ac) => {
          const a = ac as Record<string, unknown>;
          return {
            id: a.id,
            presetId: a.presetId,
            label: a.label,
            pose: a.pose,
            endPose: a.endPose,
            expression: a.expression,
            position: a.position,
            endPosition: a.endPosition,
          };
        }),
      };
    }),
    availablePresetIds: liveStudioStore.presets.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
    })),
  };
}

function handleCreateStoryProject(
  input: {
    title: string;
    genre?: string;
    narrationText: string;
    scenes: Array<Record<string, unknown>>;
  },
  source: 'mcp' | 'chatgpt'
) {
  const sanitizedScenes = input.scenes.map((sc, idx) => {
    const rawActors = Array.isArray(sc.actors) ? sc.actors : [];
    return {
      id: String(sc.id || `scene_${idx + 1}`),
      title: String(sc.title || `Shot ${idx + 1}`),
      startTime: Number(sc.startTime ?? idx * 1.3),
      endTime: Number(sc.endTime ?? (idx + 1) * 1.3),
      locationPresetId: String(sc.locationPresetId || 'loc_bedroom'),
      lightingMode: String(sc.lightingMode || 'bright_toy_day'),
      cameraMove: String(sc.cameraMove || 'slow_dolly_in'),
      cameraPosition:
        Array.isArray(sc.cameraPosition) && sc.cameraPosition.length === 3
          ? sc.cameraPosition.map(Number)
          : [0.8, 1.9, 4.2],
      cameraTarget:
        Array.isArray(sc.cameraTarget) && sc.cameraTarget.length === 3
          ? sc.cameraTarget.map(Number)
          : [0, 1.25, -0.8],
      cameraFov: Number(sc.cameraFov ?? 54),
      caption: String(sc.caption || sc.narrationSegment || ''),
      narrationSegment: String(sc.narrationSegment || sc.caption || ''),
      effect: String(sc.effect || 'none'),
      voiceRole: String(sc.voiceRole || 'narrator'),
      soundCue: String(sc.soundCue || 'none'),
      shotType: String(sc.shotType || 'medium_shot'),
      isBreather: Boolean(sc.isBreather),
      actors: rawActors.map((a, aIdx) => {
        const actor = a as Record<string, unknown>;
        return {
          id: String(actor.id || `actor_${idx}_${aIdx}`),
          presetId: String(actor.presetId || 'char_itt_jayden'),
          label: String(actor.label || 'Actor'),
          category: String(actor.category || 'character'),
          position:
            Array.isArray(actor.position) && actor.position.length === 3
              ? actor.position.map(Number)
              : [0, 0, -0.8],
          endPosition:
            Array.isArray(actor.endPosition) && actor.endPosition.length === 3
              ? actor.endPosition.map(Number)
              : undefined,
          rotationY: Number(actor.rotationY ?? 0),
          endRotationY:
            actor.endRotationY !== undefined ? Number(actor.endRotationY) : undefined,
          scale: Number(actor.scale ?? 1),
          expression: String(actor.expression || 'neutral'),
          pose: String(actor.pose || 'idle'),
          endPose: actor.endPose ? String(actor.endPose) : undefined,
          poseTransitionAt:
            actor.poseTransitionAt !== undefined ? Number(actor.poseTransitionAt) : undefined,
          poseTransitionDuration:
            actor.poseTransitionDuration !== undefined
              ? Number(actor.poseTransitionDuration)
              : undefined,
        };
      }),
    };
  });

  const nextProject: Record<string, unknown> = {
    id: `proj_${Date.now().toString(36)}`,
    title: input.title,
    genre: input.genre || 'Everyday-Rule Mystery',
    totalDuration: 0,
    narrationText: input.narrationText,
    freeTTS: {
      voice: 'eve',
      rate: '-4%',
      pitch: '-2Hz',
      style: 'serious',
    },
    scenes: sanitizedScenes,
  };

  normalizeStoryTiming(nextProject);
  enforceCameraFramingAndCues(nextProject);

  liveStudioStore.project = nextProject;
  liveStudioStore.activeSceneId = String(sanitizedScenes[0]?.id || 'scene_1');
  liveStudioStore.broadcast({ type: 'project_updated', data: nextProject });
  liveStudioStore.recordActivity(
    source,
    'create_story_project',
    `Loaded "${input.title}" (${sanitizedScenes.length} cuts, ${nextProject.totalDuration}s)`
  );

  return {
    ok: true,
    title: nextProject.title,
    totalDuration: nextProject.totalDuration,
    sceneCount: sanitizedScenes.length,
  };
}

function handleUpdateScene(
  input: {
    sceneId: string;
    title?: string;
    caption?: string;
    narrationSegment?: string;
    locationPresetId?: string;
    lightingMode?: string;
    cameraMove?: string;
    cameraPosition?: number[];
    cameraTarget?: number[];
    cameraFov?: number;
    effect?: string;
    soundCue?: string;
    voiceRole?: string;
  },
  source: 'mcp' | 'chatgpt'
) {
  const scenes = Array.isArray(liveStudioStore.project.scenes)
    ? [...(liveStudioStore.project.scenes as Array<Record<string, unknown>>)]
    : [];
  const idx = scenes.findIndex((s) => s.id === input.sceneId);
  if (idx === -1) {
    throw new Error(`Scene "${input.sceneId}" not found.`);
  }

  const updated = { ...scenes[idx] };
  if (input.title !== undefined) updated.title = input.title;
  if (input.caption !== undefined) updated.caption = input.caption;
  if (input.narrationSegment !== undefined) updated.narrationSegment = input.narrationSegment;
  if (input.locationPresetId !== undefined) updated.locationPresetId = input.locationPresetId;
  if (input.lightingMode !== undefined) updated.lightingMode = input.lightingMode;
  if (input.cameraMove !== undefined) updated.cameraMove = input.cameraMove;
  if (input.cameraPosition && input.cameraPosition.length === 3) {
    updated.cameraPosition = input.cameraPosition;
  }
  if (input.cameraTarget && input.cameraTarget.length === 3) {
    updated.cameraTarget = input.cameraTarget;
  }
  if (input.cameraFov !== undefined) updated.cameraFov = input.cameraFov;
  if (input.effect !== undefined) updated.effect = input.effect;
  if (input.soundCue !== undefined) updated.soundCue = input.soundCue;
  if (input.voiceRole !== undefined) updated.voiceRole = input.voiceRole;

  scenes[idx] = updated;
  const nextProject = { ...liveStudioStore.project, scenes };
  enforceCameraFramingAndCues(nextProject);

  liveStudioStore.project = nextProject;
  liveStudioStore.activeSceneId = input.sceneId;
  liveStudioStore.broadcast({ type: 'project_updated', data: nextProject });
  liveStudioStore.broadcast({ type: 'select_scene', data: { sceneId: input.sceneId } });
  liveStudioStore.recordActivity(source, 'update_scene', `Updated scene "${updated.title}"`);

  return { ok: true, scene: scenes[idx] };
}

function handleSetActorPose(
  input: {
    sceneId: string;
    actorId: string;
    pose?: string;
    endPose?: string;
    poseTransitionAt?: number;
    poseTransitionDuration?: number;
    expression?: string;
    position?: number[];
    endPosition?: number[];
    rotationY?: number;
  },
  source: 'mcp' | 'chatgpt'
) {
  const scenes = Array.isArray(liveStudioStore.project.scenes)
    ? [...(liveStudioStore.project.scenes as Array<Record<string, unknown>>)]
    : [];
  const sIdx = scenes.findIndex((s) => s.id === input.sceneId);
  if (sIdx === -1) {
    throw new Error(`Scene "${input.sceneId}" not found.`);
  }
  const scene = { ...scenes[sIdx] };
  const actors = Array.isArray(scene.actors)
    ? [...(scene.actors as Array<Record<string, unknown>>)]
    : [];
  const aIdx = actors.findIndex(
    (a) => a.id === input.actorId || String(a.label || '').toLowerCase() === input.actorId.toLowerCase()
  );
  if (aIdx === -1) {
    throw new Error(`Actor "${input.actorId}" not found in scene "${input.sceneId}".`);
  }

  const actor = { ...actors[aIdx] };
  if (input.pose !== undefined) actor.pose = input.pose;
  if (input.endPose !== undefined) actor.endPose = input.endPose || undefined;
  if (input.poseTransitionAt !== undefined) actor.poseTransitionAt = input.poseTransitionAt;
  if (input.poseTransitionDuration !== undefined) {
    actor.poseTransitionDuration = input.poseTransitionDuration;
  }
  if (input.expression !== undefined) actor.expression = input.expression;
  if (input.position && input.position.length === 3) actor.position = input.position;
  if (input.endPosition && input.endPosition.length === 3) actor.endPosition = input.endPosition;
  if (input.rotationY !== undefined) actor.rotationY = input.rotationY;

  actors[aIdx] = actor;
  scene.actors = actors;
  scenes[sIdx] = scene;
  const nextProject = { ...liveStudioStore.project, scenes };
  liveStudioStore.project = nextProject;
  liveStudioStore.broadcast({ type: 'project_updated', data: nextProject });
  liveStudioStore.recordActivity(
    source,
    'set_actor_pose',
    `${actor.label} in ${input.sceneId}: ${actor.pose}${actor.endPose ? ` -> ${actor.endPose}` : ''}`
  );

  return { ok: true, actor };
}

function handleCreateCharacterPreset(
  input: {
    name: string;
    description?: string;
    skinColor?: string;
    torsoColor?: string;
    legsColor?: string;
    hairStyle?: string;
    hairColor?: string;
    accessory?: string;
    shirtLabel?: string;
    pantsStyle?: string;
    defaultExpression?: string;
  },
  source: 'mcp' | 'chatgpt'
) {
  const preset = {
    id: `char_mcp_${Date.now().toString(36)}`,
    name: input.name,
    category: 'character',
    description: input.description || 'Created via MCP / AI Chatbot',
    createdAt: new Date().toISOString(),
    character: {
      skinColor: input.skinColor || '#f1c27d',
      torsoColor: input.torsoColor || '#1e293b',
      legsColor: input.legsColor || '#18181b',
      hairStyle: input.hairStyle || 'fluffy_black',
      hairColor: input.hairColor || '#18181b',
      accessory: input.accessory || 'none',
      shirtLabel: input.shirtLabel || 'STAR_TEE',
      pantsStyle: input.pantsStyle || 'cargo_jeans',
      defaultExpression: input.defaultExpression || 'neutral',
    },
  };
  liveStudioStore.presets = [preset, ...liveStudioStore.presets];
  liveStudioStore.broadcast({ type: 'preset_created', data: preset });
  liveStudioStore.recordActivity(source, 'create_character_preset', `Created character "${input.name}"`);
  return { ok: true, preset };
}

// ============================================================================
// MCP SERVER FACTORY
// ============================================================================

function createStudioMcpServer(): McpServer {
  const server = new McpServer({
    name: 'blockstage-studio-mcp',
    version: '1.0.0',
  });

  server.registerResource(
    'current-project',
    'studio://project/current',
    {
      title: 'Current BlockStage Studio Project',
      description: 'Live JSON snapshot of the active 3D story project, scenes, and actors.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          text: JSON.stringify(handleGetStudioState(), null, 2),
        },
      ],
    })
  );

  server.registerTool(
    'get_studio_state',
    {
      title: 'Get BlockStage Studio State',
      description:
        'Read the current 3D Roblox story project, active scene, actor poses/transitions, and available preset IDs.',
      inputSchema: z.object({}),
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(handleGetStudioState(), null, 2) }],
    })
  );

  server.registerTool(
    'list_presets',
    {
      title: 'List Studio Presets',
      description: 'List available character, monster, prop, vehicle, and location preset IDs.',
      inputSchema: z.object({
        category: z
          .enum(['character', 'monster', 'prop', 'vehicle', 'location', 'all'])
          .optional()
          .describe('Filter presets by category'),
      }),
    },
    async ({ category }) => {
      const items =
        !category || category === 'all'
          ? liveStudioStore.presets
          : liveStudioStore.presets.filter((p) => p.category === category);
      const compact = items.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        description: p.description,
      }));
      return {
        content: [{ type: 'text', text: JSON.stringify(compact, null, 2) }],
      };
    }
  );

  server.registerTool(
    'create_story_project',
    {
      title: 'Create & Load 3D Story Project',
      description:
        'Create a multi-scene Roblox 3D story project with camera moves, lighting, narration segments, and actor pose transitions, and load it live into BlockStage Studio.',
      inputSchema: z.object({
        title: z.string(),
        genre: z.string().optional(),
        narrationText: z.string(),
        scenes: z.array(
          z.object({
            id: z.string().optional(),
            title: z.string(),
            startTime: z.number().optional(),
            endTime: z.number().optional(),
            locationPresetId: z.string().describe('e.g. loc_bedroom, loc_school_hallway, loc_town_square, loc_snow_mountain'),
            lightingMode: z.string().optional().describe('bright_toy_day, golden_sun, overcast_dusk, snow_day, blood_moon, etc.'),
            cameraMove: z.string().optional().describe('static, slow_dolly_in, side_track, jump_cut_zoom, handheld_dread, low_angle_loom, whip_pan, orbit_reveal'),
            shotType: z.string().optional().describe('wide_establishing, medium_shot, low_angle_hero, over_shoulder, extreme_closeup_face, insert_macro, scale_gag'),
            cameraPosition: z.array(z.number()).optional(),
            cameraTarget: z.array(z.number()).optional(),
            cameraFov: z.number().optional(),
            caption: z.string().optional(),
            narrationSegment: z.string(),
            effect: z.string().optional(),
            voiceRole: z.string().optional().describe('narrator, usher_whisper, elder_male, doctor_female, friend_female'),
            soundCue: z.string().optional().describe('none, whoosh, poof, boom, gasp, bonk, ding, sparkle, rise, glitch'),
            actors: z.array(
              z.object({
                id: z.string().optional(),
                presetId: z.string().describe('Use ID from list_presets, e.g. char_itt_jayden'),
                label: z.string(),
                category: z.enum(['character', 'monster', 'vehicle', 'prop']).optional(),
                position: z.array(z.number()).optional(),
                endPosition: z.array(z.number()).optional(),
                rotationY: z.number().optional(),
                scale: z.number().optional(),
                expression: z.string().optional(),
                pose: z.string().optional(),
                endPose: z.string().optional(),
                poseTransitionAt: z.number().optional(),
                poseTransitionDuration: z.number().optional(),
              })
            ),
          })
        ),
      }),
    },
    async (args) => {
      const result = handleCreateStoryProject(args, 'mcp');
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'update_scene',
    {
      title: 'Update Scene Camera, Lighting & Narration',
      description: 'Update an existing scene in the live studio and jump the viewport to inspect it.',
      inputSchema: z.object({
        sceneId: z.string(),
        title: z.string().optional(),
        caption: z.string().optional(),
        narrationSegment: z.string().optional(),
        locationPresetId: z.string().optional(),
        lightingMode: z.string().optional(),
        cameraMove: z.string().optional(),
        cameraPosition: z.array(z.number()).optional(),
        cameraTarget: z.array(z.number()).optional(),
        cameraFov: z.number().optional(),
        effect: z.string().optional(),
        soundCue: z.string().optional(),
        voiceRole: z.string().optional(),
      }),
    },
    async (args) => {
      const result = handleUpdateScene(args, 'mcp');
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'set_actor_pose',
    {
      title: 'Set Actor Pose & Smooth Transition',
      description:
        'Change an actor pose, expression, movement, or smooth mid-shot pose transition (pose -> endPose e.g. walk -> run, idle -> crouch) in a scene.',
      inputSchema: z.object({
        sceneId: z.string(),
        actorId: z.string().describe('Actor ID or actor label in the scene'),
        pose: z.string().optional(),
        endPose: z.string().optional(),
        poseTransitionAt: z.number().optional().describe('0..1 normalized shot time to begin pose blend'),
        poseTransitionDuration: z.number().optional().describe('Blend duration in seconds (0.15..1.0)'),
        expression: z.string().optional(),
        position: z.array(z.number()).optional(),
        endPosition: z.array(z.number()).optional(),
        rotationY: z.number().optional(),
      }),
    },
    async (args) => {
      const result = handleSetActorPose(args, 'mcp');
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'create_character_preset',
    {
      title: 'Create Character Preset',
      description: 'Create a custom Roblox R15 character preset in the Studio library.',
      inputSchema: z.object({
        name: z.string(),
        description: z.string().optional(),
        skinColor: z.string().optional(),
        torsoColor: z.string().optional(),
        legsColor: z.string().optional(),
        hairStyle: z.string().optional(),
        hairColor: z.string().optional(),
        accessory: z.string().optional(),
        shirtLabel: z.string().optional(),
        pantsStyle: z.string().optional(),
        defaultExpression: z.string().optional(),
      }),
    },
    async (args) => {
      const result = handleCreateCharacterPreset(args, 'mcp');
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.registerTool(
    'generate_grok_voiceover',
    {
      title: 'Generate Grok TTS Narrative Voice',
      description:
        'Synthesize narrative voice audio using the xAI Grok TTS API (grok-tts, voices: eve, ara, rex, sal, leo) for a line of text or all current scenes.',
      inputSchema: z.object({
        text: z.string().optional().describe('Optional single line to synthesize; omit to synthesize all scenes in current project'),
        voiceId: z.enum(['eve', 'ara', 'rex', 'sal', 'leo']).optional(),
      }),
    },
    async ({ text, voiceId }) => {
      if (text && text.trim()) {
        const out = await synthesizeGrokTTSSegment(text, voiceId || 'eve');
        liveStudioStore.recordActivity('mcp', 'generate_grok_voiceover', `Grok TTS (${out.voiceId}) single line`);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                ok: true,
                provider: 'grok-tts',
                voiceId: out.voiceId,
                mimeType: out.mimeType,
                audioBytesBase64Length: out.audioBase64.length,
              }),
            },
          ],
        };
      }

      const scenes = Array.isArray(liveStudioStore.project.scenes)
        ? (liveStudioStore.project.scenes as Array<Record<string, unknown>>)
        : [];
      const segments: Array<{ sceneId: string; audioBase64: string; mimeType: string; voiceId: string }> = [];
      for (const sc of scenes) {
        const line = String(sc.narrationSegment || sc.caption || '').trim();
        if (!line) continue;
        const resolvedVoice = voiceId || resolveGrokVoiceId(String(sc.voiceRole || 'narrator'));
        const out = await synthesizeGrokTTSSegment(line, resolvedVoice);
        segments.push({
          sceneId: String(sc.id),
          audioBase64: out.audioBase64,
          mimeType: out.mimeType,
          voiceId: out.voiceId,
        });
      }
      liveStudioStore.broadcast({ type: 'tts_audio_ready', data: { segments, provider: 'grok-tts' } });
      liveStudioStore.recordActivity(
        'mcp',
        'generate_grok_voiceover',
        `Synthesized Grok TTS for ${segments.length} scenes`
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              ok: true,
              provider: 'grok-tts',
              synthesizedScenes: segments.length,
            }),
          },
        ],
      };
    }
  );

  return server;
}

// ============================================================================
// EXPRESS ROUTE REGISTRATION
// ============================================================================

export function registerMcpRoutes(app: Express) {
  const streamableTransports = new Map<string, StreamableHTTPServerTransport>();
  const sseTransports = new Map<string, SSEServerTransport>();

  // 1. Live Studio <-> Server Sync & SSE Event Stream
  app.get('/api/studio/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    liveStudioStore.addClient(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      liveStudioStore.removeClient(res);
    });
  });

  app.post('/api/studio/sync', (req, res) => {
    const { project, presets, activeSceneId } = req.body ?? {};
    liveStudioStore.syncFromBrowser({ project, presets, activeSceneId });
    res.json({ ok: true, syncedAt: liveStudioStore.lastSyncedAt });
  });

  // 2. Official Streamable HTTP MCP Endpoint (/mcp) — ChatGPT, Claude, Cursor, Windsurf
  app.post('/mcp', verifyMcpAuth, async (req, res) => {
    try {
      const sessionIdHeader = req.headers['mcp-session-id'];
      const sessionId = Array.isArray(sessionIdHeader) ? sessionIdHeader[0] : sessionIdHeader;

      let transport: StreamableHTTPServerTransport;
      if (sessionId && streamableTransports.has(sessionId)) {
        transport = streamableTransports.get(sessionId)!;
      } else if (!sessionId && isInitializeRequest(req.body)) {
        transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => crypto.randomUUID(),
          onsessioninitialized: (sid) => {
            streamableTransports.set(sid, transport);
          },
          onsessionclosed: (sid) => {
            streamableTransports.delete(sid);
          },
        });
        transport.onclose = () => {
          if (transport.sessionId) {
            streamableTransports.delete(transport.sessionId);
          }
        };
        const mcpServer = createStudioMcpServer();
        await mcpServer.connect(transport);
      } else {
        // Stateless fallback so one-shot MCP clients without session headers still work cleanly
        const statelessTransport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
        });
        const mcpServer = createStudioMcpServer();
        await mcpServer.connect(statelessTransport);
        await statelessTransport.handleRequest(req, res, req.body);
        res.on('close', () => {
          void statelessTransport.close();
          void mcpServer.close();
        });
        return;
      }

      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MCP POST error';
      console.error('MCP /mcp POST error:', msg);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: msg },
          id: null,
        });
      }
    }
  });

  app.get('/mcp', verifyMcpAuth, async (req, res) => {
    const sessionIdHeader = req.headers['mcp-session-id'];
    const sessionId = Array.isArray(sessionIdHeader) ? sessionIdHeader[0] : sessionIdHeader;
    if (!sessionId || !streamableTransports.has(sessionId)) {
      res.status(400).json({ error: 'Missing or unknown mcp-session-id header.' });
      return;
    }
    await streamableTransports.get(sessionId)!.handleRequest(req, res);
  });

  app.delete('/mcp', verifyMcpAuth, async (req, res) => {
    const sessionIdHeader = req.headers['mcp-session-id'];
    const sessionId = Array.isArray(sessionIdHeader) ? sessionIdHeader[0] : sessionIdHeader;
    if (!sessionId || !streamableTransports.has(sessionId)) {
      res.status(404).json({ error: 'MCP session not found.' });
      return;
    }
    const transport = streamableTransports.get(sessionId)!;
    await transport.handleRequest(req, res);
    streamableTransports.delete(sessionId);
  });

  // 3. Legacy MCP HTTP/SSE Endpoints (/sse + /messages)
  app.get('/sse', verifyMcpAuth, async (_req, res) => {
    try {
      const transport = new SSEServerTransport('/messages', res);
      sseTransports.set(transport.sessionId, transport);
      res.on('close', () => {
        sseTransports.delete(transport.sessionId);
      });
      const mcpServer = createStudioMcpServer();
      await mcpServer.connect(transport);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SSE MCP init error';
      if (!res.headersSent) res.status(500).json({ error: msg });
    }
  });

  app.post('/messages', verifyMcpAuth, async (req, res) => {
    const sessionId = String(req.query.sessionId || '');
    const transport = sseTransports.get(sessionId);
    if (!transport) {
      res.status(400).json({ error: 'Invalid or expired SSE sessionId.' });
      return;
    }
    await transport.handlePostMessage(req, res, req.body);
  });

  // 4. ChatGPT Custom GPT Actions OpenAPI 3.1.0 Schema + REST Endpoints
  app.get('/openapi.json', (req, res) => {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
    const baseUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/$/, '')
      : `${proto}://${host}`;

    res.json({
      openapi: '3.1.0',
      info: {
        title: 'BlockStage Studio Action API',
        version: '1.0.0',
        description:
          'Direct Roblox-style 3D animated shorts inside BlockStage Studio from ChatGPT.',
      },
      servers: [{ url: baseUrl }],
      paths: {
        '/api/chatgpt/state': {
          get: {
            operationId: 'getStudioState',
            summary: 'Inspect the current 3D project, scenes, actor poses, and presets',
            responses: { '200': { description: 'Current studio state' } },
          },
        },
        '/api/chatgpt/story': {
          post: {
            operationId: 'createStoryProject',
            summary: 'Create and load a complete multi-scene 3D story into BlockStage Studio',
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['title', 'narrationText', 'scenes'],
                    properties: {
                      title: { type: 'string' },
                      genre: { type: 'string' },
                      narrationText: { type: 'string' },
                      scenes: { type: 'array', items: { type: 'object' } },
                    },
                  },
                },
              },
            },
            responses: { '200': { description: 'Story loaded into studio' } },
          },
        },
        '/api/chatgpt/scene': {
          post: {
            operationId: 'updateScene',
            summary: 'Update a scene camera, lighting, caption, or effect',
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['sceneId'],
                    properties: {
                      sceneId: { type: 'string' },
                      title: { type: 'string' },
                      caption: { type: 'string' },
                      narrationSegment: { type: 'string' },
                      locationPresetId: { type: 'string' },
                      lightingMode: { type: 'string' },
                      cameraMove: { type: 'string' },
                      effect: { type: 'string' },
                      soundCue: { type: 'string' },
                    },
                  },
                },
              },
            },
            responses: { '200': { description: 'Scene updated' } },
          },
        },
        '/api/chatgpt/pose': {
          post: {
            operationId: 'setActorPose',
            summary: 'Set actor pose, expression, or smooth mid-shot pose transition',
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    required: ['sceneId', 'actorId'],
                    properties: {
                      sceneId: { type: 'string' },
                      actorId: { type: 'string' },
                      pose: { type: 'string' },
                      endPose: { type: 'string' },
                      poseTransitionAt: { type: 'number' },
                      poseTransitionDuration: { type: 'number' },
                      expression: { type: 'string' },
                    },
                  },
                },
              },
            },
            responses: { '200': { description: 'Actor updated' } },
          },
        },
      },
    });
  });

  app.get('/api/chatgpt/state', verifyMcpAuth, (_req, res) => {
    res.json(handleGetStudioState());
  });

  app.post('/api/chatgpt/story', verifyMcpAuth, (req, res) => {
    try {
      const { title, genre, narrationText, scenes } = req.body ?? {};
      if (!title || !narrationText || !Array.isArray(scenes)) {
        res.status(400).json({ error: 'title, narrationText, and scenes[] are required.' });
        return;
      }
      res.json(handleCreateStoryProject({ title, genre, narrationText, scenes }, 'chatgpt'));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid story payload.' });
    }
  });

  app.post('/api/chatgpt/scene', verifyMcpAuth, (req, res) => {
    try {
      res.json(handleUpdateScene(req.body ?? {}, 'chatgpt'));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Scene update failed.' });
    }
  });

  app.post('/api/chatgpt/pose', verifyMcpAuth, (req, res) => {
    try {
      res.json(handleSetActorPose(req.body ?? {}, 'chatgpt'));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pose update failed.' });
    }
  });

  app.post('/api/chatgpt/preset', verifyMcpAuth, (req, res) => {
    try {
      res.json(handleCreateCharacterPreset(req.body ?? {}, 'chatgpt'));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Preset creation failed.' });
    }
  });

  // 5. External MCP Client Management (Connect BlockStage Studio TO external AI/MCP servers)
  app.get('/api/integrations/mcp/servers', (_req, res) => {
    res.json({ servers: getExternalMcpServers() });
  });

  app.post('/api/integrations/mcp/connect', async (req, res) => {
    try {
      const { name, url } = req.body ?? {};
      if (typeof url !== 'string' || !url.trim()) {
        res.status(400).json({ error: 'An https:// MCP server URL is required.' });
        return;
      }
      const entry = await connectExternalMcpServer(String(name || ''), url);
      res.json({ server: entry });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not connect to external MCP server.',
      });
    }
  });

  app.post('/api/integrations/mcp/call', async (req, res) => {
    try {
      const { serverId, toolName, args } = req.body ?? {};
      if (!serverId || !toolName) {
        res.status(400).json({ error: 'serverId and toolName are required.' });
        return;
      }
      const result = await callExternalMcpTool(
        String(serverId),
        String(toolName),
        args && typeof args === 'object' ? (args as Record<string, unknown>) : {}
      );
      res.json({ result });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'External MCP tool invocation failed.',
      });
    }
  });

  app.delete('/api/integrations/mcp/servers/:id', (req, res) => {
    externalMcpServers.delete(req.params.id);
    res.json({ ok: true });
  });
}
