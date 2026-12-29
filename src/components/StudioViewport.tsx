import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  animateActorRig,
  ArticulatedRig,
  buildRobloxCharacter,
  buildRobloxMonster,
  buildRobloxProp,
  buildRobloxVehicle,
  buildUnifiedTownWorld,
  getZoneOrigin,
} from '../engine/assetBuilder';
import { FaceVariant } from '../engine/proceduralTextures';
import { soundEngine } from '../engine/soundEngine';
import {
  CaptionStyle,
  CustomFaceAsset,
  LightingMode,
  SceneActorPlacement,
  StudioPreset,
  StudioScene,
  StyleBibleConfig,
  TransformToolMode,
} from '../types/studio';

export interface StudioViewportHandle {
  captureCameraToScene: () => void;
  captureVerticalFrameDataUrl: (width?: number, height?: number) => string | null;
  startCameraFlyPreview: () => void;
  startVerticalRecording: (width?: number, height?: number) => void;
  stopVerticalRecording: () => void;
}

interface StudioViewportProps {
  storyTitle?: string;
  sceneData: StudioScene;
  presets: StudioPreset[];
  customFaces?: CustomFaceAsset[];
  selectedActorId: string | null;
  onSelectActor: (actorId: string | null) => void;
  onUpdateActorTransform: (
    actorId: string,
    patch: Partial<Pick<SceneActorPlacement, 'position' | 'rotationY' | 'scale'>>
  ) => void;
  onCaptureCamera: (pos: [number, number, number], target: [number, number, number], fov: number) => void;
  transformMode: TransformToolMode;
  isPlaying: boolean;
  currentTime: number;
  showVerticalGuide: boolean;
  collisionAvoidance: boolean;
  styleBible?: StyleBibleConfig;
  captionStyleOverride?: CaptionStyle;
  onRecordingComplete: (blobUrl: string, filename: string) => void;
}

// Pre-allocated math helpers (zero GC inside render loop)
const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _box = new THREE.Box3();
const _actorBox = new THREE.Box3();
const _boxCenter = new THREE.Vector3();
const _boxSize = new THREE.Vector3();
const _candDir = new THREE.Vector3();
const _candPos = new THREE.Vector3();

function getLightingPalette(mode: LightingMode) {
  switch (mode) {
    case 'bright_toy_day':
      return {
        bg: 0x38bdf8,
        skyTop: 0x0284c7,
        skyMid: 0x38bdf8,
        skyHorizon: 0xbae6fd,
        fog: 0x7dd3fc,
        fogDensity: 0.004,
        hemiSky: 0xbae6fd,
        hemiGround: 0x4d7c0f,
        hemiInt: 0.92,
        keyColor: 0xfffbeb,
        keyInt: 1.92,
        keyPos: [10, 18, 9] as [number, number, number],
        rimColor: 0xe0f2fe,
        rimInt: 0.65,
        showSun: true,
        sunColor: 0xfef08a,
      };
    case 'snow_day':
      return {
        bg: 0x7dd3fc,
        skyTop: 0x0ea5e9,
        skyMid: 0x7dd3fc,
        skyHorizon: 0xe0f2fe,
        fog: 0xbae6fd,
        fogDensity: 0.011,
        hemiSky: 0xe0f2fe,
        hemiGround: 0x94a3b8,
        hemiInt: 0.95,
        keyColor: 0xf8fafc,
        keyInt: 1.85,
        keyPos: [9, 15, 8] as [number, number, number],
        rimColor: 0xbae6fd,
        rimInt: 0.7,
        showSun: true,
        sunColor: 0xffffff,
      };
    case 'daylight_clear':
      return {
        bg: 0x60a5fa,
        skyTop: 0x2563eb,
        skyMid: 0x60a5fa,
        skyHorizon: 0xbae6fd,
        fog: 0x93c5fd,
        fogDensity: 0.006,
        hemiSky: 0xbae6fd,
        hemiGround: 0x3f6212,
        hemiInt: 0.88,
        keyColor: 0xfffbeb,
        keyInt: 1.85,
        keyPos: [10, 16, 8] as [number, number, number],
        rimColor: 0xe0f2fe,
        rimInt: 0.65,
        showSun: true,
        sunColor: 0xfef08a,
      };
    case 'golden_sun':
      return {
        bg: 0xfb923c,
        skyTop: 0x4f46e5,
        skyMid: 0xf472b6,
        skyHorizon: 0xfdba74,
        fog: 0xfb7185,
        fogDensity: 0.007,
        hemiSky: 0xfbcfe8,
        hemiGround: 0x3f2e21,
        hemiInt: 0.85,
        keyColor: 0xfde047,
        keyInt: 1.85,
        keyPos: [14, 7.5, -14] as [number, number, number],
        rimColor: 0xf472b6,
        rimInt: 0.85,
        showSun: true,
        sunColor: 0xfef08a,
      };
    case 'overcast_dusk':
      return {
        bg: 0x1e3a8a,
        skyTop: 0x0f172a,
        skyMid: 0x1e3a8a,
        skyHorizon: 0x312e81,
        fog: 0x1e1b4b,
        fogDensity: 0.011,
        hemiSky: 0x93c5fd,
        hemiGround: 0x18181b,
        hemiInt: 0.88,
        keyColor: 0xbfdbfe,
        keyInt: 1.85,
        keyPos: [-11, 10, -14] as [number, number, number],
        rimColor: 0x818cf8,
        rimInt: 1.15,
        showSun: true,
        sunColor: 0xe2e8f0,
      };
    case 'blood_moon':
      return {
        bg: 0x0c0507,
        skyTop: 0x050204,
        skyMid: 0x1e070c,
        skyHorizon: 0x450a0a,
        fog: 0x0c0507,
        fogDensity: 0.032,
        hemiSky: 0x4c1d24,
        hemiGround: 0x090507,
        hemiInt: 0.72,
        keyColor: 0xf43f5e,
        keyInt: 1.6,
        keyPos: [4.5, 7, 5] as [number, number, number],
        rimColor: 0xfb7185,
        rimInt: 1.35,
        showSun: true,
        sunColor: 0xf43f5e,
      };
    case 'flickering_classroom':
      return {
        bg: 0x090d14,
        skyTop: 0x090d14,
        skyMid: 0x0f172a,
        skyHorizon: 0x1e293b,
        fog: 0x090d14,
        fogDensity: 0.026,
        hemiSky: 0x475569,
        hemiGround: 0x0f172a,
        hemiInt: 0.85,
        keyColor: 0xbae6fd,
        keyInt: 1.5,
        keyPos: [4.5, 7, 5] as [number, number, number],
        rimColor: 0x38bdf8,
        rimInt: 0.95,
        showSun: false,
        sunColor: 0xbae6fd,
      };
    case 'basement_bulb':
      return {
        bg: 0x070606,
        skyTop: 0x070606,
        skyMid: 0x14110f,
        skyHorizon: 0x1c1917,
        fog: 0x070606,
        fogDensity: 0.04,
        hemiSky: 0x44403c,
        hemiGround: 0x0c0a09,
        hemiInt: 0.65,
        keyColor: 0xfbbf24,
        keyInt: 1.45,
        keyPos: [3, 6.5, 3] as [number, number, number],
        rimColor: 0xd97706,
        rimInt: 0.95,
        showSun: false,
        sunColor: 0xfbbf24,
      };
    case 'foggy_street':
      return {
        bg: 0x0f172a,
        skyTop: 0x090d16,
        skyMid: 0x1e293b,
        skyHorizon: 0x334155,
        fog: 0x0f172a,
        fogDensity: 0.02,
        hemiSky: 0x334155,
        hemiGround: 0x090d14,
        hemiInt: 0.85,
        keyColor: 0x93c5fd,
        keyInt: 1.4,
        keyPos: [5, 8, 6] as [number, number, number],
        rimColor: 0xf59e0b,
        rimInt: 1.05,
        showSun: true,
        sunColor: 0xcbd5e1,
      };
    default:
      return {
        bg: 0x080a0f,
        skyTop: 0x080a0f,
        skyMid: 0x0f172a,
        skyHorizon: 0x1e293b,
        fog: 0x080a0f,
        fogDensity: 0.03,
        hemiSky: 0x475569,
        hemiGround: 0x0f172a,
        hemiInt: 0.8,
        keyColor: 0x93c5fd,
        keyInt: 1.5,
        keyPos: [4.5, 7, 5] as [number, number, number],
        rimColor: 0xe11d48,
        rimInt: 1.15,
        showSun: false,
        sunColor: 0x93c5fd,
      };
  }
}

interface HighlightWord {
  text: string;
  active: boolean;
}

function easeInOut(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function getWordHighlightChunk(
  scene: StudioScene,
  currentTime: number,
  captionStyle: CaptionStyle
): HighlightWord[] {
  const raw = (scene.narrationSegment || scene.caption || '').trim();
  if (!raw) return [];
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const dur = Math.max(0.35, scene.endTime - scene.startTime);
  const progress = THREE.MathUtils.clamp((currentTime - scene.startTime) / dur, 0, 0.999);
  const activeIdx = Math.min(words.length - 1, Math.floor(progress * words.length));

  if (captionStyle === 'word_lower_mid') {
    // Style A (PLAYBOOK lower-third pop): uppercase focal word
    return [{ text: words[activeIdx].toUpperCase(), active: true }];
  }

  // Style B: 2-5 word phrase chunk at top 15-20%, key words emphasized in CAPS
  const chunkSize = 4;
  const chunkStart = Math.floor(activeIdx / chunkSize) * chunkSize;
  const chunkEnd = Math.min(words.length, chunkStart + chunkSize);
  return words.slice(chunkStart, chunkEnd).map((w, i) => ({
    text: chunkStart + i === activeIdx && w.length >= 4 ? w.toUpperCase() : w,
    active: chunkStart + i === activeIdx,
  }));
}

export const StudioViewport = forwardRef<StudioViewportHandle, StudioViewportProps>(
  (
    {
      storyTitle,
      sceneData,
      presets,
      customFaces = [],
      selectedActorId,
      onSelectActor,
      onUpdateActorTransform,
      onCaptureCamera,
      transformMode,
      isPlaying,
      currentTime,
      showVerticalGuide,
      collisionAvoidance,
      styleBible,
      captionStyleOverride,
      onRecordingComplete,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    const activeCaptionStyle: CaptionStyle =
      captionStyleOverride ?? styleBible?.captionStyle ?? 'word_lower_mid';

    const styleFilterCss = styleBible
      ? `saturate(${styleBible.saturation.toFixed(2)}) brightness(${(1 + styleBible.warmth * 0.14).toFixed(2)}) contrast(${(1 + styleBible.bloomGlow * 0.06).toFixed(2)})${
          sceneData.effect === 'freeze_pause' ? ' grayscale(0.75) brightness(1.12)' : ''
        }`
      : sceneData.effect === 'freeze_pause'
        ? 'grayscale(0.75) brightness(1.12)'
        : 'saturate(1.08)';

    // Keep latest props in refs so WebGL loop never tears down
    const propsRef = useRef({
      storyTitle,
      sceneData,
      presets,
      customFaces,
      selectedActorId,
      transformMode,
      isPlaying,
      currentTime,
      collisionAvoidance,
      styleBible,
      activeCaptionStyle,
      styleFilterCss,
      onSelectActor,
      onUpdateActorTransform,
      onCaptureCamera,
      onRecordingComplete,
    });
    propsRef.current = {
      storyTitle,
      sceneData,
      presets,
      customFaces,
      selectedActorId,
      transformMode,
      isPlaying,
      currentTime,
      collisionAvoidance,
      styleBible,
      activeCaptionStyle,
      styleFilterCss,
      onSelectActor,
      onUpdateActorTransform,
      onCaptureCamera,
      onRecordingComplete,
    };

    const threeRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      orbit: OrbitControls;
      transform: TransformControls;
      transformHelper: THREE.Object3D;
      stageGroup: THREE.Group;
      actorsGroup: THREE.Group;
      snowPoints: THREE.Points;
      snowPositions: Float32Array;
      colliders: THREE.Object3D[];
      flickerLights: THREE.PointLight[];
      actorRigs: Map<
        string,
        {
          root: THREE.Group;
          rig?: ArticulatedRig;
          isMonster: boolean;
          pose: SceneActorPlacement['pose'];
          endPose?: SceneActorPlacement['endPose'];
          poseTransitionAt?: number;
          poseTransitionDuration?: number;
          expression: SceneActorPlacement['expression'];
          customFaceId?: string;
          faceVariant?: FaceVariant;
        }
      >;
      hemiLight: THREE.HemisphereLight;
      keyLight: THREE.DirectionalLight;
      rimLight: THREE.DirectionalLight;
      sunGroup: THREE.Group;
      sunCoreMat: THREE.MeshBasicMaterial;
      sunHaloMat: THREE.MeshBasicMaterial;
      skyUniforms: {
        uTopColor: { value: THREE.Color };
        uMidColor: { value: THREE.Color };
        uHorizonColor: { value: THREE.Color };
      };
      manualOverride: boolean;
      flyPreviewUntil: number;
      lastShotId: string;
      syncedSceneId: string;
      frameBounds: {
        center: THREE.Vector3;
        halfW: number;
        halfH: number;
        halfD: number;
        hasActors: boolean;
      };
      recorder: MediaRecorder | null;
      recordCanvas: HTMLCanvasElement | null;
      recordRaf: number;
      recordLastFrameAt: number;
    } | null>(null);

    const lastActorsKeyRef = useRef<string>('');
    const lastZoneIdRef = useRef<string>('');

    const compositeVerticalFrame = (
      ctx: NonNullable<typeof threeRef.current>,
      targetCanvas: HTMLCanvasElement,
      includeOverlays = true
    ) => {
      const w = targetCanvas.width;
      const h = targetCanvas.height;
      const out = targetCanvas.getContext('2d')!;
      const src = ctx.renderer.domElement;
      const sw = src.width;
      const sh = src.height;
      const targetAspect = 9 / 16;
      let cropW = sh * targetAspect;
      let cropH = sh;
      if (cropW > sw) {
        cropW = sw;
        cropH = sw / targetAspect;
      }
      const sx = (sw - cropW) / 2;
      const sy = (sh - cropH) / 2;

      out.save();
      out.fillStyle = '#050608';
      out.fillRect(0, 0, w, h);
      // Fast hardware-accelerated 2D copy without full-frame software CSS filter passes
      out.drawImage(src, sx, sy, cropW, cropH, 0, 0, w, h);

      if (propsRef.current.sceneData.effect === 'cut_to_black') {
        out.fillStyle = 'rgba(0,0,0,0.88)';
        out.fillRect(0, 0, w, h);
      } else if (propsRef.current.sceneData.effect === 'freeze_pause') {
        out.fillStyle = 'rgba(226,232,240,0.28)';
        out.fillRect(0, 0, w, h);
        const cx = w * 0.5;
        const cy = h * 0.44;
        const barW = Math.round(w * 0.042);
        const barH = Math.round(h * 0.085);
        out.fillStyle = 'rgba(255,255,255,0.92)';
        out.fillRect(cx - barW * 1.35, cy - barH * 0.5, barW, barH);
        out.fillRect(cx + barW * 0.35, cy - barH * 0.5, barW, barH);
      }

      if (includeOverlays) {
        const vigAlpha = propsRef.current.styleBible
          ? 0.24 + propsRef.current.styleBible.dofStrength * 0.22
          : 0.32;
        const grad = out.createRadialGradient(w * 0.5, h * 0.5, w * 0.34, w * 0.5, h * 0.5, h * 0.62);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${vigAlpha.toFixed(2)})`);
        out.fillStyle = grad;
        out.fillRect(0, 0, w, h);

        const capStyle = propsRef.current.activeCaptionStyle;
        const chunk = getWordHighlightChunk(
          propsRef.current.sceneData,
          propsRef.current.currentTime,
          capStyle
        );
        if (chunk.length > 0) {
          out.font = `800 ${Math.round(w * 0.064)}px "Outfit", sans-serif`;
          out.textBaseline = 'middle';
          out.lineJoin = 'round';
          const spaceW = out.measureText(' ').width;
          const widths = chunk.map((item) => out.measureText(item.text).width);
          const totalW =
            widths.reduce((sum, itemW) => sum + itemW, 0) +
            spaceW * Math.max(0, chunk.length - 1);
          let curX = w * 0.5 - totalW * 0.5;
          const y = capStyle === 'phrase_top' ? h * 0.17 : h * 0.76;

          chunk.forEach((word, idx) => {
            const wordW = widths[idx];
            out.textAlign = 'left';
            out.lineWidth = Math.max(6, Math.round(w * 0.013));
            out.strokeStyle = 'rgba(0,0,0,0.96)';
            out.strokeText(word.text, curX, y);
            out.fillStyle =
              capStyle === 'word_lower_mid'
                ? '#fde047'
                : word.active
                  ? '#fde047'
                  : '#ffffff';
            out.fillText(word.text, curX, y);
            curX += wordW + spaceW;
          });
        }
      }
      out.restore();
    };

    useImperativeHandle(ref, () => ({
      captureCameraToScene: () => {
        const ctx = threeRef.current;
        if (!ctx) return;
        const [zx, zy, zz] = getZoneOrigin(propsRef.current.sceneData.locationPresetId);
        const p = ctx.camera.position;
        const t = ctx.orbit.target;
        propsRef.current.onCaptureCamera(
          [
            Number((p.x - zx).toFixed(2)),
            Number((p.y - zy).toFixed(2)),
            Number((p.z - zz).toFixed(2)),
          ],
          [
            Number((t.x - zx).toFixed(2)),
            Number((t.y - zy).toFixed(2)),
            Number((t.z - zz).toFixed(2)),
          ],
          Math.round(ctx.camera.fov)
        );
      },
      captureVerticalFrameDataUrl: (width = 360, height = 640) => {
        const ctx = threeRef.current;
        if (!ctx) return null;
        const prevHelper = ctx.transformHelper.visible;
        ctx.transformHelper.visible = false;
        ctx.renderer.render(ctx.scene, ctx.camera);
        const snap = document.createElement('canvas');
        snap.width = width;
        snap.height = height;
        compositeVerticalFrame(ctx, snap, true);
        ctx.transformHelper.visible = prevHelper;
        return snap.toDataURL('image/png');
      },
      startCameraFlyPreview: () => {
        const ctx = threeRef.current;
        if (!ctx) return;
        ctx.manualOverride = false;
        ctx.flyPreviewUntil = performance.now() + 4500;
      },
      startVerticalRecording: (width = 1080, height = 1920) => {
        const ctx = threeRef.current;
        if (!ctx || ctx.recorder) return;

        ctx.transformHelper.visible = false;
        ctx.transform.detach();
        ctx.renderer.render(ctx.scene, ctx.camera);

        const recCanvas = document.createElement('canvas');
        recCanvas.width = width;
        recCanvas.height = height;
        ctx.recordCanvas = recCanvas;
        ctx.recordLastFrameAt = performance.now();
        compositeVerticalFrame(ctx, recCanvas, true);

        const videoStream = recCanvas.captureStream(30);
        const audioStream = soundEngine.getRecordingAudioStream();
        const combined = new MediaStream([
          ...videoStream.getVideoTracks(),
          ...(audioStream ? audioStream.getAudioTracks() : []),
        ]);

        const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : 'video/webm';

        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(combined, {
          mimeType: mime,
          videoBitsPerSecond: width >= 1080 ? 7_000_000 : 4_500_000,
        });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          cancelAnimationFrame(ctx.recordRaf);
          const blob = new Blob(chunks, { type: 'video/webm' });
          const url = URL.createObjectURL(blob);
          const titleRaw = propsRef.current.storyTitle || propsRef.current.sceneData.title;
          const safeName = titleRaw
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_+|_+$/g, '');
          propsRef.current.onRecordingComplete(url, `${safeName}_${width}x${height}.webm`);
          ctx.recorder = null;
          ctx.recordCanvas = null;
        };
        recorder.start(250);
        ctx.recorder = recorder;
      },
      stopVerticalRecording: () => {
        const ctx = threeRef.current;
        if (ctx?.recorder && ctx.recorder.state !== 'inactive') {
          ctx.recorder.stop();
        }
      },
    }));

    // Initialize Three.js WebGL scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);

      const onLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => setContextLost(false);
      renderer.domElement.addEventListener('webglcontextlost', onLost);
      renderer.domElement.addEventListener('webglcontextrestored', onRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080a0f);
      scene.fog = new THREE.FogExp2(0x080a0f, 0.042);

      // Mandatory RoomEnvironment studio reflections
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        54,
        Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
        0.15,
        400
      );
      camera.position.set(1.8, 3.2, 8.8);

      const orbit = new OrbitControls(camera, renderer.domElement);
      orbit.enableDamping = !isSoftwareGl;
      orbit.dampingFactor = 0.07;
      orbit.maxPolarAngle = Math.PI * 0.49;
      orbit.minDistance = 2.5;
      orbit.maxDistance = 150;
      orbit.target.set(0, 1.4, -1.2);

      const transform = new TransformControls(camera, renderer.domElement);
      transform.setSize(0.85);
      const transformHelper = transform.getHelper();
      scene.add(transformHelper);

      // 3-point horror lighting rig (<= 3 shadow casters)
      const hemiLight = new THREE.HemisphereLight(0x334155, 0x0f172a, 0.7);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0x93c5fd, 1.4);
      keyLight.position.set(4.5, 7, 5);
      keyLight.castShadow = !isSoftwareGl;
      const shadowRes = isSoftwareGl ? 1024 : 2048;
      keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      keyLight.shadow.camera.left = -24;
      keyLight.shadow.camera.right = 24;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);
      scene.add(keyLight.target);

      const rimLight = new THREE.DirectionalLight(0xe11d48, 1.15);
      rimLight.position.set(-4, 5, -6);
      scene.add(rimLight);

      // Gradient Sky Dome (Pastel Pink/Peach Sunset, Cobalt Twilight, or Night Horizon)
      const skyUniforms = {
        uTopColor: { value: new THREE.Color(0x080a0f) },
        uMidColor: { value: new THREE.Color(0x0f172a) },
        uHorizonColor: { value: new THREE.Color(0x1e293b) },
      };
      const skyDome = new THREE.Mesh(
        new THREE.SphereGeometry(260, 24, 16),
        new THREE.ShaderMaterial({
          uniforms: skyUniforms,
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          vertexShader: `
            varying vec3 vWorldPos;
            void main() {
              vec4 worldPosition = modelMatrix * vec4(position, 1.0);
              vWorldPos = worldPosition.xyz;
              gl_Position = projectionMatrix * viewMatrix * worldPosition;
            }
          `,
          fragmentShader: `
            uniform vec3 uTopColor;
            uniform vec3 uMidColor;
            uniform vec3 uHorizonColor;
            varying vec3 vWorldPos;
            void main() {
              float h = clamp(normalize(vWorldPos).y * 1.4 + 0.1, 0.0, 1.0);
              vec3 lowToMid = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.42, h));
              vec3 col = mix(lowToMid, uTopColor, smoothstep(0.42, 1.0, h));
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        })
      );
      scene.add(skyDome);

      // Visible Sun / Moon Disc + Atmospheric Halo
      const sunGroup = new THREE.Group();
      const sunCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false });
      const sunCore = new THREE.Mesh(new THREE.SphereGeometry(3.8, 20, 20), sunCoreMat);
      const sunHaloMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.28,
        fog: false,
      });
      const sunHalo = new THREE.Mesh(new THREE.SphereGeometry(6.8, 20, 20), sunHaloMat);
      sunGroup.add(sunCore, sunHalo);
      sunGroup.visible = false;
      scene.add(sunGroup);

      // Build the single unified connected 3D town world ONCE
      const stageGroup = new THREE.Group();
      const actorsGroup = new THREE.Group();
      const unifiedWorld = buildUnifiedTownWorld(renderer.capabilities.getMaxAnisotropy());
      stageGroup.add(unifiedWorld.group);
      scene.add(stageGroup, actorsGroup);

      // Pre-allocated falling snow particle system (zero per-frame allocations)
      const snowCount = 240;
      const snowPositions = new Float32Array(snowCount * 3);
      for (let i = 0; i < snowCount; i++) {
        snowPositions[i * 3] = (Math.random() - 0.5) * 26;
        snowPositions[i * 3 + 1] = Math.random() * 14;
        snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
      }
      const snowGeo = new THREE.BufferGeometry();
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
      const snowPoints = new THREE.Points(
        snowGeo,
        new THREE.PointsMaterial({
          color: '#ffffff',
          size: 0.18,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      snowPoints.visible = false;
      scene.add(snowPoints);

      threeRef.current = {
        renderer,
        scene,
        camera,
        orbit,
        transform,
        transformHelper,
        stageGroup,
        actorsGroup,
        snowPoints,
        snowPositions,
        colliders: unifiedWorld.colliders,
        flickerLights: unifiedWorld.flickerLights,
        actorRigs: new Map(),
        hemiLight,
        keyLight,
        rimLight,
        sunGroup,
        sunCoreMat,
        sunHaloMat,
        skyUniforms,
        manualOverride: false,
        flyPreviewUntil: 0,
        lastShotId: '',
        syncedSceneId: '',
        frameBounds: {
          center: new THREE.Vector3(0, 1.2, 0),
          halfW: 1.5,
          halfH: 1.2,
          halfD: 1.5,
          hasActors: false,
        },
        recorder: null,
        recordCanvas: null,
        recordRaf: 0,
        recordLastFrameAt: 0,
      };

      // Orbit manual interaction cancels scripted lock until playback resumes
      orbit.addEventListener('start', () => {
        if (threeRef.current) {
          threeRef.current.manualOverride = true;
        }
      });

      transform.addEventListener('dragging-changed', (event) => {
        orbit.enabled = !event.value;
      });

      transform.addEventListener('objectChange', () => {
        const obj = transform.object;
        if (!obj || !obj.userData.actorId) return;
        propsRef.current.onUpdateActorTransform(obj.userData.actorId, {
          position: [
            Number(obj.position.x.toFixed(2)),
            Number(Math.max(0, obj.position.y).toFixed(2)),
            Number(obj.position.z.toFixed(2)),
          ],
          rotationY: Number(obj.rotation.y.toFixed(2)),
          scale: Number(obj.scale.x.toFixed(2)),
        });
      });

      // Click raycasting for selecting actors in viewport
      let downPos = { x: 0, y: 0 };
      const onPointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };
      const onPointerUp = (e: PointerEvent) => {
        if (transform.dragging) return;
        const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (dist > 6) return;

        const rect = renderer.domElement.getBoundingClientRect();
        _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        _raycaster.setFromCamera(_pointer, camera);
        const hits = _raycaster.intersectObjects(actorsGroup.children, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          while (curr && !curr.userData.actorId) {
            curr = curr.parent;
          }
          if (curr?.userData.actorId) {
            propsRef.current.onSelectActor(curr.userData.actorId);
            return;
          }
        }
        propsRef.current.onSelectActor(null);
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onResize = () => {
        if (!container) return;
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const clock = new THREE.Clock();
      let frameId = 0;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 25);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function tick() {
        const ctx = threeRef.current;
        if (!ctx) return;
        const dt = Math.min(clock.getDelta(), 0.1);
        const elapsed = clock.elapsedTime;
        const { sceneData: sd, isPlaying: playing, collisionAvoidance: avoid } = propsRef.current;

        // Animate articulated characters & monsters with smooth pose cross-fades, shot-entry pop, auto-blinks & word-synced lip-flaps
        const shotTime = Math.max(0, propsRef.current.currentTime - sd.startTime);
        const sceneDuration = Math.max(0.5, sd.endTime - sd.startTime);
        const hasSpokenLine = Boolean(sd.narrationSegment && sd.narrationSegment.trim().length > 0);
        let actorIdx = 0;
        ctx.actorRigs.forEach((entry) => {
          if (entry.rig) {
            animateActorRig(entry.rig, entry.pose, elapsed, entry.isMonster, shotTime, {
              dt,
              endPose: entry.endPose,
              poseTransitionAt: entry.poseTransitionAt,
              poseTransitionDuration: entry.poseTransitionDuration,
              sceneDuration,
            });
            let desiredVariant: FaceVariant = 'default';
            if (!entry.isMonster && entry.pose !== 'frozen' && entry.pose !== 'fall_over') {
              const blinkCycle = (elapsed + actorIdx * 0.9) % 2.8;
              const isBlinking = blinkCycle < 0.11;
              const isTalking =
                playing &&
                hasSpokenLine &&
                actorIdx === 0 &&
                Math.sin(shotTime * 16 + actorIdx) > 0.05;
              desiredVariant = isBlinking ? 'blink' : isTalking ? 'talk' : 'default';
            }
            if ((entry.faceVariant ?? 'default') !== desiredVariant) {
              const customUrl = propsRef.current.customFaces?.find(
                (f) => f.id === entry.customFaceId
              )?.dataUrl;
              entry.rig.setExpression?.(entry.expression, customUrl, desiredVariant);
              entry.faceVariant = desiredVariant;
            }
          }
          actorIdx += 1;
        });

        // Flickering horror lights & scene effects
        const hasFlicker = sd.effect === 'flicker_lights' || sd.lightingMode === 'basement_bulb';
        ctx.flickerLights.forEach((light, i) => {
          if (hasFlicker) {
            const pulse = Math.sin(elapsed * 21 + i * 3.1) * Math.cos(elapsed * 7.3);
            light.intensity = pulse > 0.35 ? 0.9 : 3.4;
          } else {
            light.intensity = 2.4;
          }
        });

        if (sd.effect === 'red_flash') {
          ctx.rimLight.intensity = 1.4 + Math.max(0, Math.sin(elapsed * 14)) * 2.4;
        }

        // Scripted camera choreography (yields if user manually orbited while paused)
        const localT = THREE.MathUtils.clamp((propsRef.current.currentTime - sd.startTime) / sceneDuration, 0, 1);

        // Keyframed actor motion interpolation (endPosition / endRotationY) when not dragging gizmo
        if (!ctx.transform.dragging) {
          for (const actor of sd.actors) {
            if (!actor.endPosition && actor.endRotationY === undefined) continue;
            const entry = ctx.actorRigs.get(actor.id);
            if (!entry) continue;
            if (actor.endPosition) {
              entry.root.position.set(
                THREE.MathUtils.lerp(actor.position[0], actor.endPosition[0], localT),
                THREE.MathUtils.lerp(actor.position[1], actor.endPosition[1], localT),
                THREE.MathUtils.lerp(actor.position[2], actor.endPosition[2], localT)
              );
            }
            if (actor.endRotationY !== undefined) {
              entry.root.rotation.y = THREE.MathUtils.lerp(
                actor.rotationY,
                actor.endRotationY,
                localT
              );
            }
          }
        }

        if (playing || !ctx.manualOverride) {
          const [zx, zy, zz] = getZoneOrigin(sd.locationPresetId);
          ctx.actorsGroup.position.set(zx, zy, zz);

          // Update zero-GC snow particles if snow biome or snow_particles effect
          const showSnow =
            sd.locationPresetId === 'loc_snow_town' ||
            sd.locationPresetId === 'loc_snow_mountain' ||
            sd.lightingMode === 'snow_day' ||
            sd.effect === 'snow_particles';
          ctx.snowPoints.visible = showSnow;
          if (showSnow) {
            ctx.snowPoints.position.set(zx, zy, zz);
            const attr = ctx.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
            for (let i = 0; i < ctx.snowPositions.length; i += 3) {
              ctx.snowPositions[i + 1] -= dt * 3.1;
              ctx.snowPositions[i] += Math.sin(elapsed * 1.4 + i) * dt * 0.45;
              if (ctx.snowPositions[i + 1] < 0) ctx.snowPositions[i + 1] = 13.5;
            }
            attr.needsUpdate = true;
          }

          _desiredPos.set(
            sd.cameraPosition[0] + zx,
            sd.cameraPosition[1] + zy,
            sd.cameraPosition[2] + zz
          );
          _desiredTarget.set(
            sd.cameraTarget[0] + zx,
            sd.cameraTarget[1] + zy,
            sd.cameraTarget[2] + zz
          );

          const eT = easeInOut(localT);
          let fovOverride = 0;
          const isFlyPreview = performance.now() < ctx.flyPreviewUntil;
          if (isFlyPreview) {
            const flyT = 1 - (ctx.flyPreviewUntil - performance.now()) / 4500;
            const flyAngle = (flyT - 0.5) * 1.35;
            _desiredPos.set(
              zx + Math.sin(flyAngle) * 12.5,
              zy + 4.8 - Math.sin(flyT * Math.PI) * 1.2,
              zz + Math.cos(flyAngle) * 12.5
            );
            _desiredTarget.set(zx, zy + 1.5, zz - 1.2);
          } else {
            switch (sd.cameraMove) {
              case 'slow_dolly_in': {
                _desiredPos.lerp(_desiredTarget, eT * 0.12);
                break;
              }
              case 'side_track': {
                _desiredPos.x += (eT - 0.5) * 2.1;
                _desiredTarget.x += (eT - 0.5) * 1.6;
                break;
              }
              case 'jump_cut_zoom': {
                const punch = localT > 0.42 ? 0.24 : 0;
                _desiredPos.lerp(_desiredTarget, punch);
                if (shotTime < 0.18) {
                  fovOverride = -Math.sin((shotTime / 0.18) * Math.PI) * 9;
                }
                break;
              }
              case 'handheld_dread': {
                _desiredPos.x += Math.sin(elapsed * 2.4) * 0.08;
                _desiredPos.y += Math.cos(elapsed * 3.1) * 0.05;
                break;
              }
              case 'whip_pan': {
                const sweep = easeInOut(Math.min(1, shotTime / 0.22));
                _desiredTarget.x += (sweep - 0.5) * 1.65;
                break;
              }
              case 'orbit_reveal': {
                const angle = eT * 0.55;
                const dx = _desiredPos.x - _desiredTarget.x;
                const dz = _desiredPos.z - _desiredTarget.z;
                _desiredPos.x = _desiredTarget.x + dx * Math.cos(angle) - dz * Math.sin(angle);
                _desiredPos.z = _desiredTarget.z + dx * Math.sin(angle) + dz * Math.cos(angle);
                break;
              }
              case 'low_angle_loom': {
                _desiredPos.y = Math.max(zy + 0.85, _desiredPos.y - eT * 0.14);
                break;
              }
              default:
                break;
            }
          }

          // Subtle multi-frequency handheld organic drift on active shots unless static freeze
          if (playing && sd.effect !== 'freeze_pause') {
            _desiredPos.x += Math.sin(elapsed * 1.9) * 0.03 + Math.sin(elapsed * 3.7) * 0.015;
            _desiredPos.y += Math.cos(elapsed * 2.3) * 0.022 + Math.cos(elapsed * 4.1) * 0.01;
          }

          // Stage 7 impact shake (3-4 frame fast exponential decay)
          if (sd.effect === 'impact_shake' && localT < 0.28) {
            const decay = Math.exp(-localT * 14);
            _desiredPos.x += Math.sin(elapsed * 55) * 0.34 * decay;
            _desiredPos.y += Math.cos(elapsed * 62) * 0.28 * decay;
          }

          const shotType = sd.shotType;
          const isExtremeCloseup = shotType === 'extreme_closeup_face';
          const isInsertMacro = shotType === 'insert_macro' || shotType === 'scale_gag';
          const isMediumOrHero = shotType === 'medium_shot' || shotType === 'low_angle_hero';

          const minFov = isExtremeCloseup || isInsertMacro ? 42 : 48;
          const safeFov = avoid ? Math.max(minFov, sd.cameraFov) : sd.cameraFov;
          const targetFov = THREE.MathUtils.clamp(safeFov + fovOverride, 36, 72);

          // Center target & calibrate shot framing according to shotType (close-up vs medium vs wide)
          if (avoid && ctx.frameBounds.hasActors) {
            const fb = ctx.frameBounds;
            if (isExtremeCloseup) {
              const faceY = zy + Math.max(1.38, fb.center.y + fb.halfH * 0.42);
              _desiredTarget.x = THREE.MathUtils.lerp(_desiredTarget.x, zx + fb.center.x, 0.35);
              _desiredTarget.z = THREE.MathUtils.lerp(_desiredTarget.z, zz + fb.center.z, 0.35);
              _desiredTarget.y = THREE.MathUtils.lerp(_desiredTarget.y, faceY, 0.5);
            } else {
              _desiredTarget.x = THREE.MathUtils.lerp(_desiredTarget.x, zx + fb.center.x, 0.42);
              _desiredTarget.z = THREE.MathUtils.lerp(_desiredTarget.z, zz + fb.center.z, 0.42);
              const clampedY = THREE.MathUtils.clamp(
                _desiredTarget.y,
                zy + 0.65,
                zy + Math.max(1.45, fb.center.y + 0.15)
              );
              _desiredTarget.y = THREE.MathUtils.lerp(_desiredTarget.y, clampedY, 0.5);
            }
          }

          // Keep TransformControls hidden & detached while playing/recording
          ctx.transformHelper.visible = !playing;
          if (playing && ctx.transform.object) {
            ctx.transform.detach();
          }

          // Shot-type-aware camera distance + 9:16 subject fit + unobstructed line-of-sight guard
          _rayDir.subVectors(_desiredPos, _desiredTarget);
          let targetDist = _rayDir.length();
          if (targetDist > 0.05) {
            _rayDir.normalize();
            const isSmallProp =
              ctx.frameBounds.hasActors &&
              ctx.frameBounds.halfW <= 0.85 &&
              ctx.frameBounds.halfH <= 0.9;

            const baseMinDist = !avoid
              ? 0.5
              : isExtremeCloseup
                ? 2.05
                : isInsertMacro || isSmallProp
                  ? 1.9
                  : isMediumOrHero
                    ? 3.1
                    : 4.6;

            let minRequiredDist = baseMinDist;
            if (avoid && ctx.frameBounds.hasActors && !isExtremeCloseup) {
              const fb = ctx.frameBounds;
              const horizLen = Math.hypot(_rayDir.x, _rayDir.z);
              const nx = horizLen > 0.001 ? Math.abs(_rayDir.x / horizLen) : 0;
              const nz = horizLen > 0.001 ? Math.abs(_rayDir.z / horizLen) : 1;
              const projHalfW = fb.halfW * nz + fb.halfD * nx;
              const projHalfDepth = fb.halfD * nz + fb.halfW * nx;
              const offX = Math.abs(zx + fb.center.x - _desiredTarget.x);
              const offZ = Math.abs(zz + fb.center.z - _desiredTarget.z);
              const effHalfW = projHalfW + offX * nz + offZ * nx;

              const tanHalfY = Math.tan(THREE.MathUtils.degToRad(safeFov * 0.5));
              // 9:16 guide occupies 88% height & 9/16 aspect -> half-width at unit distance ≈ 0.495 * tanHalfY
              const halfGuideW = 0.495 * tanHalfY;
              const halfGuideH = 0.88 * tanHalfY;
              const fillW = isInsertMacro ? 0.82 : isMediumOrHero ? 0.8 : 0.76;
              const fillH = isInsertMacro ? 0.82 : isMediumOrHero ? 0.82 : 0.74;
              const effHalfH = isMediumOrHero ? Math.min(fb.halfH, 1.05) : fb.halfH;
              const padW = isInsertMacro ? 0.24 : 0.36;
              const padH = isInsertMacro ? 0.22 : 0.38;
              const minFitW = (effHalfW + padW) / (fillW * halfGuideW) + projHalfDepth * 0.35;
              const minFitH = (effHalfH + padH) / (fillH * halfGuideH) + projHalfDepth * 0.25;
              minRequiredDist = THREE.MathUtils.clamp(
                Math.max(baseMinDist, minFitW, minFitH),
                baseMinDist,
                16.0
              );
            }

            if (targetDist < minRequiredDist) {
              targetDist = minRequiredDist;
              _desiredPos.copy(_desiredTarget).addScaledVector(_rayDir, targetDist);
            }

            if (avoid && ctx.colliders.length > 0) {
              _raycaster.set(_desiredTarget, _rayDir);
              _raycaster.far = targetDist;
              const hits = _raycaster.intersectObjects(ctx.colliders, true);
              if (hits.length > 0 && hits[0].distance < targetDist - 0.15) {
                const clearDist = hits[0].distance - 0.45;
                if (clearDist >= minRequiredDist) {
                  _desiredPos.copy(_desiredTarget).addScaledVector(_rayDir, clearDist);
                } else {
                  let resolved = false;
                  const yawOffsets = [0.38, -0.38, 0.72, -0.72, 1.05, -1.05];
                  for (const yaw of yawOffsets) {
                    const cosY = Math.cos(yaw);
                    const sinY = Math.sin(yaw);
                    _candDir.set(
                      _rayDir.x * cosY - _rayDir.z * sinY,
                      _rayDir.y,
                      _rayDir.x * sinY + _rayDir.z * cosY
                    ).normalize();
                    _raycaster.set(_desiredTarget, _candDir);
                    _raycaster.far = targetDist;
                    const altHits = _raycaster.intersectObjects(ctx.colliders, true);
                    if (altHits.length === 0 || altHits[0].distance >= targetDist - 0.15) {
                      _desiredPos.copy(_desiredTarget).addScaledVector(_candDir, targetDist);
                      resolved = true;
                      break;
                    }
                  }
                  if (!resolved) {
                    _candPos.set(zx, Math.max(_desiredPos.y, zy + 2.4), zz + targetDist);
                    _candDir.subVectors(_candPos, _desiredTarget).normalize();
                    _raycaster.set(_desiredTarget, _candDir);
                    _raycaster.far = targetDist;
                    const frontHits = _raycaster.intersectObjects(ctx.colliders, true);
                    if (frontHits.length === 0 || frontHits[0].distance >= targetDist - 0.15) {
                      _desiredPos.copy(_desiredTarget).addScaledVector(_candDir, targetDist);
                    } else {
                      _desiredPos.y += 1.6;
                    }
                  }
                }
              }
            }
          }

          // Keep interior cameras strictly inside enclosed rooms so grass/sky never bleed in
          const interiorRooms = new Set([
            'loc_bedroom',
            'loc_cafeteria',
            'loc_boardroom',
            'loc_town_hall',
            'loc_school_hallway',
            'loc_dark_classroom',
            'loc_midnight_bathroom',
            'loc_basement_stairs',
            'loc_bakery',
          ]);
          if (interiorRooms.has(sd.locationPresetId)) {
            const halfRoomX = sd.locationPresetId === 'loc_school_hallway' ? 2.4 : 4.6;
            _desiredPos.x = THREE.MathUtils.clamp(_desiredPos.x, zx - halfRoomX, zx + halfRoomX);
            _desiredPos.z = THREE.MathUtils.clamp(_desiredPos.z, zz - 5.2, zz + 8.8);
            _desiredPos.y = THREE.MathUtils.clamp(_desiredPos.y, zy + 0.7, zy + 4.8);
          } else if (_desiredPos.y < zy + 0.65) {
            _desiredPos.y = zy + 0.65;
          }

          // Hard-cut immediately when switching shots (vital for 17-shots-in-20s pacing); smooth within a shot
          const isShotCut = ctx.lastShotId !== sd.id;
          ctx.lastShotId = sd.id;
          if (isShotCut || camera.position.distanceTo(_desiredPos) > 16) {
            camera.position.copy(_desiredPos);
            orbit.target.copy(_desiredTarget);
            if (Math.abs(camera.fov - targetFov) > 0.1) {
              camera.fov = targetFov;
              camera.updateProjectionMatrix();
            }
          } else {
            const dampLambda = playing ? 6.5 : 8.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredPos.x, dampLambda, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredPos.y, dampLambda, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredPos.z, dampLambda, dt);
            orbit.target.x = THREE.MathUtils.damp(orbit.target.x, _desiredTarget.x, dampLambda, dt);
            orbit.target.y = THREE.MathUtils.damp(orbit.target.y, _desiredTarget.y, dampLambda, dt);
            orbit.target.z = THREE.MathUtils.damp(orbit.target.z, _desiredTarget.z, dampLambda, dt);
            if (Math.abs(camera.fov - targetFov) > 0.2) {
              camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 10, dt);
              camera.updateProjectionMatrix();
            }
          }
        }

        orbit.update();
        if (ctx.syncedSceneId === sd.id) {
          renderer.render(scene, camera);
          if (ctx.recordCanvas) {
            const nowMs = performance.now();
            if (nowMs - ctx.recordLastFrameAt >= 30) {
              ctx.recordLastFrameAt = nowMs;
              compositeVerticalFrame(ctx, ctx.recordCanvas, true);
            }
          }
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }

      if (isSoftwareGl) {
        renderer.render(scene, camera);
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
        orbit.dispose();
        transform.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    // Reset manualOverride when playback starts or scene changes
    useEffect(() => {
      if (threeRef.current) {
        threeRef.current.manualOverride = false;
      }
    }, [sceneData.id, isPlaying]);

    // Sync Zone Origin, Lighting & Fog (world stays persistently built in stageGroup!)
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;

      const [zx, zy, zz] = getZoneOrigin(sceneData.locationPresetId);
      ctx.actorsGroup.position.set(zx, zy, zz);

      const palette = getLightingPalette(sceneData.lightingMode);
      const fogScale = sceneData.locationPresetId === 'loc_full_town' ? 0.35 : 0.72;
      ctx.scene.background = new THREE.Color(palette.bg);
      ctx.scene.fog = new THREE.FogExp2(palette.fog, palette.fogDensity * fogScale);
      ctx.skyUniforms.uTopColor.value.setHex(palette.skyTop);
      ctx.skyUniforms.uMidColor.value.setHex(palette.skyMid);
      ctx.skyUniforms.uHorizonColor.value.setHex(palette.skyHorizon);
      ctx.hemiLight.color.setHex(palette.hemiSky);
      ctx.hemiLight.groundColor.setHex(palette.hemiGround);
      ctx.hemiLight.intensity = palette.hemiInt;
      ctx.keyLight.color.setHex(palette.keyColor);
      ctx.keyLight.intensity = palette.keyInt;
      ctx.keyLight.target.position.set(zx, zy, zz);
      ctx.keyLight.position.set(zx + palette.keyPos[0], zy + palette.keyPos[1], zz + palette.keyPos[2]);
      ctx.rimLight.color.setHex(palette.rimColor);
      ctx.rimLight.intensity = palette.rimInt;
      ctx.rimLight.position.set(zx - 6, zy + 8, zz - 8);
      ctx.sunGroup.visible = palette.showSun;
      ctx.sunGroup.position.set(
        zx + palette.keyPos[0] * 6.5,
        zy + Math.max(palette.keyPos[1] * 4.2, 28),
        zz + palette.keyPos[2] * 6.5
      );
      ctx.sunCoreMat.color.setHex(palette.sunColor);
      ctx.sunHaloMat.color.setHex(palette.sunColor);

      if (lastZoneIdRef.current !== sceneData.locationPresetId) {
        lastZoneIdRef.current = sceneData.locationPresetId;
        ctx.manualOverride = false;
      }
    }, [sceneData.locationPresetId, sceneData.lightingMode]);

    // Sync Actors in the Scene
    useEffect(() => {
      const ctx = threeRef.current;
      if (!ctx) return;
      const maxAniso = ctx.renderer.capabilities.getMaxAnisotropy();

      // Build signature of structural actor list (id, presetId, overrides)
      const structuralKey = sceneData.actors
        .map((a) => `${a.id}:${a.presetId}:${JSON.stringify(a.characterOverrides ?? {})}`)
        .join('|');

      if (lastActorsKeyRef.current !== structuralKey) {
        lastActorsKeyRef.current = structuralKey;
        ctx.transform.detach();
        ctx.actorsGroup.clear();
        ctx.actorRigs.clear();

        for (const actor of sceneData.actors) {
          const preset = presets.find((p) => p.id === actor.presetId);
          const customFaceUrl = customFaces.find((f) => f.id === actor.customFaceId)?.dataUrl;
          let root: THREE.Group;
          let rig: ArticulatedRig | undefined;
          let isMonster = false;

          if (actor.category === 'monster' || preset?.category === 'monster') {
            isMonster = true;
            rig = buildRobloxMonster(
              preset?.monster ?? {
                style: 'crawler',
                bodyColor: '#09090b',
                eyeColor: '#ef4444',
                heightScale: 1.18,
                limbLength: 1.35,
              },
              actor.expression,
              maxAniso,
              customFaceUrl
            );
            root = rig.root;
          } else if (actor.category === 'vehicle' || preset?.category === 'vehicle') {
            root = buildRobloxVehicle(
              preset?.vehicle ?? {
                style: 'cruiser',
                primaryColor: '#111827',
                accentColor: '#f8fafc',
              },
              maxAniso
            );
          } else if (actor.category === 'prop' || preset?.category === 'prop') {
            root = buildRobloxProp(
              preset?.prop ?? {
                style: 'mirror',
                primaryColor: '#3f2e21',
              },
              maxAniso
            );
          } else {
            const baseChar = preset?.character ?? {
              skinColor: '#f1c27d',
              torsoColor: '#334155',
              legsColor: '#1e293b',
              hairStyle: 'hoodie',
              hairColor: '#1e293b',
              accessory: 'flashlight',
              defaultExpression: 'blank',
              heightScale: 1,
            };
            rig = buildRobloxCharacter(
              { ...baseChar, ...actor.characterOverrides },
              actor.expression,
              maxAniso,
              customFaceUrl
            );
            root = rig.root;
          }

          root.userData.actorId = actor.id;
          root.position.set(actor.position[0], actor.position[1], actor.position[2]);
          root.rotation.y = actor.rotationY;
          root.scale.setScalar(actor.scale);

          ctx.actorsGroup.add(root);
          ctx.actorRigs.set(actor.id, {
            root,
            rig,
            isMonster,
            pose: actor.pose,
            endPose: actor.endPose,
            poseTransitionAt: actor.poseTransitionAt,
            poseTransitionDuration: actor.poseTransitionDuration,
            expression: actor.expression,
            customFaceId: actor.customFaceId,
            faceVariant: 'default',
          });
        }
      } else {
        // Fast property update (transforms, poses, face overlays) without rebuilding meshes
        for (const actor of sceneData.actors) {
          const entry = ctx.actorRigs.get(actor.id);
          if (!entry) continue;
          if (!ctx.transform.dragging) {
            entry.root.position.set(actor.position[0], actor.position[1], actor.position[2]);
            entry.root.rotation.y = actor.rotationY;
            entry.root.scale.setScalar(actor.scale);
          }
          entry.pose = actor.pose;
          entry.endPose = actor.endPose;
          entry.poseTransitionAt = actor.poseTransitionAt;
          entry.poseTransitionDuration = actor.poseTransitionDuration;
          if (entry.expression !== actor.expression || entry.customFaceId !== actor.customFaceId) {
            entry.expression = actor.expression;
            entry.customFaceId = actor.customFaceId;
            entry.faceVariant = 'default';
            const customUrl = customFaces.find((f) => f.id === actor.customFaceId)?.dataUrl;
            entry.rig?.setExpression?.(actor.expression, customUrl, 'default');
          }
        }
      }

      // Recompute zone-local bounding box of all scene actors/items for 9:16 auto-framing
      ctx.actorsGroup.updateMatrixWorld(true);
      const [zx, zy, zz] = getZoneOrigin(sceneData.locationPresetId);
      _box.makeEmpty();
      for (const actor of sceneData.actors) {
        const entry = ctx.actorRigs.get(actor.id);
        if (!entry) continue;
        _actorBox.setFromObject(entry.root);
        if (!_actorBox.isEmpty()) {
          _actorBox.min.x -= zx;
          _actorBox.max.x -= zx;
          _actorBox.min.y -= zy;
          _actorBox.max.y -= zy;
          _actorBox.min.z -= zz;
          _actorBox.max.z -= zz;
          _box.union(_actorBox);
          if (actor.endPosition) {
            const dx = actor.endPosition[0] - actor.position[0];
            const dy = actor.endPosition[1] - actor.position[1];
            const dz = actor.endPosition[2] - actor.position[2];
            _actorBox.min.x += dx;
            _actorBox.max.x += dx;
            _actorBox.min.y += dy;
            _actorBox.max.y += dy;
            _actorBox.min.z += dz;
            _actorBox.max.z += dz;
            _box.union(_actorBox);
          }
        }
      }
      if (_box.isEmpty()) {
        ctx.frameBounds.hasActors = false;
        ctx.frameBounds.center.set(0, 1.2, 0);
        ctx.frameBounds.halfW = 1.5;
        ctx.frameBounds.halfH = 1.2;
        ctx.frameBounds.halfD = 1.5;
      } else {
        _box.getCenter(_boxCenter);
        _box.getSize(_boxSize);
        ctx.frameBounds.hasActors = true;
        ctx.frameBounds.center.copy(_boxCenter);
        ctx.frameBounds.halfW = Math.max(0.55, _boxSize.x * 0.5);
        ctx.frameBounds.halfH = Math.max(0.95, _boxSize.y * 0.5);
        ctx.frameBounds.halfD = Math.max(0.55, _boxSize.z * 0.5);
      }

      ctx.syncedSceneId = sceneData.id;

      // Attach TransformControls to selected actor only when paused & editing
      ctx.transformHelper.visible = !isPlaying;
      if (!isPlaying && selectedActorId && transformMode !== 'select') {
        const entry = ctx.actorRigs.get(selectedActorId);
        if (entry) {
          ctx.transform.attach(entry.root);
          ctx.transform.setMode(transformMode);
        } else {
          ctx.transform.detach();
        }
      } else {
        ctx.transform.detach();
      }
    }, [sceneData.actors, sceneData.locationPresetId, presets, customFaces, selectedActorId, transformMode, isPlaying]);

    return (
      <div className="relative w-full h-full overflow-hidden bg-[#080a0f]">
        <div
          ref={mountRef}
          className="w-full h-full transition-[filter] duration-150"
          style={{ filter: styleFilterCss }}
        />

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0B0D11]/95 text-center p-6 z-20">
            <div>
              <p className="font-display text-lg font-semibold text-zinc-100">
                3D Viewport Paused
              </p>
              <p className="text-sm text-zinc-400 mt-1">
                WebGL context was interrupted. Restoring scene automatically.
              </p>
            </div>
          </div>
        )}

        {/* Vertical 9:16 Safe-Frame Reticle & Live Burned-In Caption Preview */}
        {showVerticalGuide && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
            <div
              className="relative h-[88%] max-h-[640px] aspect-[9/16] border border-white/25 shadow-[0_0_0_9999px_rgba(7,9,13,0.58)] rounded-sm flex flex-col justify-between p-4"
            >
              <div className="flex items-center justify-between text-[11px] font-mono-tabular text-zinc-300/80">
                <span>9:16 VERTICAL FRAME</span>
              </div>

              {(() => {
                const chunk = getWordHighlightChunk(sceneData, currentTime, activeCaptionStyle);
                if (chunk.length === 0) return null;
                const isTop = activeCaptionStyle === 'phrase_top';
                return (
                  <div
                    className={`px-2 text-center ${
                      isTop ? 'mt-4 mb-auto' : 'mt-auto mb-[22%]'
                    }`}
                  >
                    <p
                      className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-tight flex flex-wrap items-center justify-center gap-x-1.5"
                      style={{
                        textShadow:
                          '0 2px 0 #000, 0 -2px 0 #000, 2px 0 0 #000, -2px 0 0 #000, 2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000',
                      }}
                    >
                      {chunk.map((word, idx) => (
                        <span
                          key={`${word.text}_${idx}`}
                          className={
                            activeCaptionStyle === 'word_lower_mid' || word.active
                              ? 'text-[#fde047]'
                              : 'text-white'
                          }
                        >
                          {word.text}
                        </span>
                      ))}
                    </p>
                  </div>
                );
              })()}
            </div>
          </div>
        )}

        {/* Scene Transition / Stage 7 FX Overlays */}
        {sceneData.effect === 'freeze_pause' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/15 z-10">
            <div className="flex items-center gap-3">
              <div className="w-4 h-12 rounded-sm bg-white shadow-lg" />
              <div className="w-4 h-12 rounded-sm bg-white shadow-lg" />
            </div>
          </div>
        )}
        {sceneData.effect === 'star_burst' && (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center z-10"
            style={{
              background:
                'radial-gradient(circle at center, rgba(250,204,21,0.34) 0%, rgba(250,204,21,0) 44%)',
            }}
          />
        )}
        {sceneData.effect === 'smoke_puff' && (
          <div
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                'radial-gradient(circle at 50% 58%, rgba(248,250,252,0.48) 0%, rgba(248,250,252,0.18) 28%, rgba(248,250,252,0) 58%)',
            }}
          />
        )}
        {sceneData.effect === 'red_flash' && (
          <div className="pointer-events-none absolute inset-0 bg-rose-700/15 mix-blend-screen z-10" />
        )}
        {sceneData.effect === 'cut_to_black' && (
          <div className="pointer-events-none absolute inset-0 bg-black/88 z-[5]" />
        )}
        {(sceneData.effect === 'vignette_pulse' || (styleBible && styleBible.dofStrength > 0.35)) && (
          <div
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                sceneData.effect === 'vignette_pulse'
                  ? 'radial-gradient(circle at center, transparent 42%, rgba(0,0,0,0.72) 100%)'
                  : `radial-gradient(circle at center, transparent 58%, rgba(0,0,0,${(styleBible?.dofStrength ?? 0.3) * 0.38}) 100%)`,
            }}
          />
        )}
      </div>
    );
  }
);

StudioViewport.displayName = 'StudioViewport';
