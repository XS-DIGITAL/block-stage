import type { Response } from 'express';

export const VALID_SOUND_CUES = new Set([
  'none',
  'whoosh',
  'poof',
  'boom',
  'gasp',
  'bonk',
  'ding',
  'sparkle',
  'rise',
  'glitch',
  'sneeze',
  'door_slam',
  'knock',
  'stinger',
  'footsteps',
  'pause_freeze',
  'pop_poof',
  'impact_thud',
  'ambient_loop',
]);

export function normalizeStoryTiming(storyProject: Record<string, unknown>) {
  const scenes = Array.isArray(storyProject.scenes) ? storyProject.scenes : [];
  if (scenes.length === 0) return;

  let cursor = 0;
  scenes.forEach((sc) => {
    const s = sc as Record<string, unknown>;
    const rawSpan = Number(s.endTime ?? 0) - Number(s.startTime ?? 0);
    const span = Number.isFinite(rawSpan) && rawSpan >= 0.7 ? rawSpan : 1.18;
    s.startTime = Number(cursor.toFixed(2));
    s.endTime = Number((cursor + span).toFixed(2));
    cursor = Number(s.endTime);
  });
  storyProject.totalDuration = Number(cursor.toFixed(2));
}

export function enforceCameraFramingAndCues(storyProject: Record<string, unknown>) {
  const scenes = Array.isArray(storyProject.scenes) ? storyProject.scenes : [];
  for (const sc of scenes) {
    const s = sc as Record<string, unknown>;
    const rawCue = String(s.soundCue ?? 'none');
    s.soundCue = VALID_SOUND_CUES.has(rawCue) ? rawCue : 'none';

    const shotType = String(s.shotType ?? 'medium_shot');
    const isCloseupOrMacro =
      shotType === 'extreme_closeup_face' ||
      shotType === 'insert_macro' ||
      shotType === 'scale_gag';
    const isMediumOrHero = shotType === 'medium_shot' || shotType === 'low_angle_hero';
    const isLowAngle = shotType === 'low_angle_hero';

    const rawFov = Number(s.cameraFov ?? (isCloseupOrMacro ? 46 : 54));
    const minFov = isCloseupOrMacro ? 42 : 48;
    s.cameraFov = Math.max(minFov, Math.min(64, Number.isFinite(rawFov) ? rawFov : 52));

    const pos =
      Array.isArray(s.cameraPosition) && s.cameraPosition.length === 3
        ? [Number(s.cameraPosition[0]), Number(s.cameraPosition[1]), Number(s.cameraPosition[2])]
        : [0.8, isLowAngle ? 1.05 : 1.9, isCloseupOrMacro ? 2.1 : isMediumOrHero ? 3.5 : 6.4];
    const tgt =
      Array.isArray(s.cameraTarget) && s.cameraTarget.length === 3
        ? [Number(s.cameraTarget[0]), Number(s.cameraTarget[1]), Number(s.cameraTarget[2])]
        : [0, isCloseupOrMacro ? 1.35 : 1.2, -0.8];

    const locId = String(s.locationPresetId ?? '');
    const isStreetOrCorridor =
      locId === 'loc_industrial_slum' ||
      locId === 'loc_suburban_street' ||
      locId === 'loc_neon_corridor' ||
      locId === 'loc_school_hallway';
    const isInterior =
      locId === 'loc_bedroom' ||
      locId === 'loc_cafeteria' ||
      locId === 'loc_boardroom' ||
      locId === 'loc_town_hall' ||
      locId === 'loc_dark_classroom' ||
      locId === 'loc_midnight_bathroom' ||
      locId === 'loc_basement_stairs' ||
      locId === 'loc_school_hallway' ||
      locId === 'loc_bakery';

    let dx = pos[0] - tgt[0];
    const dy = pos[1] - tgt[1];
    let dz = pos[2] - tgt[2];

    if (isStreetOrCorridor && Math.abs(dx) > 2.4) {
      dx = Math.sign(dx) * 2.2;
      if (dz < 2.8 && dz >= 0) dz = isCloseupOrMacro ? 2.4 : 3.6;
    }

    const minDist = isCloseupOrMacro ? 2.0 : isMediumOrHero ? 3.1 : 4.8;
    const minY = isLowAngle ? 0.75 : isCloseupOrMacro ? 1.0 : 1.35;
    const dist = Math.hypot(dx, dy, dz);

    let outX = tgt[0] + dx;
    let outY = Math.max(minY, tgt[1] + dy);
    let outZ = tgt[2] + dz;

    if (dist < minDist) {
      if (dist > 0.001) {
        const scale = minDist / dist;
        outX = tgt[0] + dx * scale;
        outY = Math.max(minY, tgt[1] + dy * scale);
        outZ = tgt[2] + dz * scale;
      } else {
        outX = tgt[0] + 0.5;
        outY = Math.max(minY, tgt[1] + 0.35);
        outZ = tgt[2] + minDist;
      }
    }

    if (isInterior) {
      outX = Math.max(-4.6, Math.min(4.6, outX));
      outY = Math.max(0.75, Math.min(4.7, outY));
      outZ = Math.max(-5.2, Math.min(8.4, outZ));
    }

    s.cameraPosition = [
      Number(outX.toFixed(2)),
      Number(outY.toFixed(2)),
      Number(outZ.toFixed(2)),
    ];
    s.cameraTarget = tgt;
  }
}

export interface McpActivityEntry {
  id: string;
  source: 'mcp' | 'chatgpt' | 'studio';
  tool: string;
  summary: string;
  timestamp: string;
}

export interface StudioEventPayload {
  type: 'project_updated' | 'preset_created' | 'select_scene' | 'tts_audio_ready' | 'activity';
  data: unknown;
}

class LiveStudioStore {
  public project: Record<string, unknown> = {
    id: 'proj_initial',
    title: 'BlockStage Studio Project',
    genre: 'Everyday-Rule Mystery',
    totalDuration: 0,
    narrationText: '',
    scenes: [],
  };
  public presets: Array<Record<string, unknown>> = [];
  public activeSceneId = '';
  public lastSyncedAt: string | null = null;
  public activityLog: McpActivityEntry[] = [];
  private sseClients = new Set<Response>();

  public addClient(res: Response) {
    this.sseClients.add(res);
  }

  public removeClient(res: Response) {
    this.sseClients.delete(res);
  }

  public broadcast(event: StudioEventPayload) {
    const serialized = `event: studio_update\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of this.sseClients) {
      try {
        client.write(serialized);
      } catch {
        this.sseClients.delete(client);
      }
    }
  }

  public recordActivity(source: McpActivityEntry['source'], tool: string, summary: string) {
    const entry: McpActivityEntry = {
      id: `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      source,
      tool,
      summary,
      timestamp: new Date().toISOString(),
    };
    this.activityLog = [entry, ...this.activityLog].slice(0, 25);
    this.broadcast({ type: 'activity', data: entry });
  }

  public syncFromBrowser(payload: {
    project?: Record<string, unknown>;
    presets?: Array<Record<string, unknown>>;
    activeSceneId?: string;
  }) {
    if (payload.project && typeof payload.project === 'object') {
      this.project = payload.project;
    }
    if (Array.isArray(payload.presets)) {
      this.presets = payload.presets;
    }
    if (typeof payload.activeSceneId === 'string') {
      this.activeSceneId = payload.activeSceneId;
    }
    this.lastSyncedAt = new Date().toISOString();
  }
}

export const liveStudioStore = new LiveStudioStore();
