import * as THREE from 'three';
import { FaceExpression } from '../types/studio';

export type FaceVariant = 'default' | 'blink' | 'talk';

const faceCache = new Map<string, THREE.CanvasTexture>();
const torsoEmblemCache = new Map<string, THREE.CanvasTexture>();
const kitTextureCache = new Map<string, THREE.Texture>();
const kitTextureLoader = new THREE.TextureLoader();

export function loadKitTexture(filename: string, maxAnisotropy = 4): THREE.Texture {
  const key = `${filename}_${maxAnisotropy}`;
  const cached = kitTextureCache.get(key);
  if (cached) return cached;

  const tex = kitTextureLoader.load(`/kit-assets/tex/${filename}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  kitTextureCache.set(key, tex);
  return tex;
}

export function createRobloxStudTexture(
  baseHex: string,
  maxAnisotropy = 4,
  repeatX = 4,
  repeatY = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.arc(64, 62, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.arc(64, 68, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = baseHex;
  ctx.beginPath();
  ctx.arc(64, 64, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(64, 64, 29, Math.PI * 0.9, Math.PI * 1.9);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createHairStrandTexture(
  baseHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `hair_${baseHex}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  for (let x = 0; x < 128; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, 0, 3, 128);
  }
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

function drawFivePointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawGrungeSigil(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#f8fafc';
  ctx.fillStyle = '#f8fafc';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Symmetrical cyber-gothic wings + distressed center sigil
  for (const s of [-1, 1]) {
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(s * 6, -4);
    ctx.bezierCurveTo(s * 26, -34, s * 52, -26, s * 58, -4);
    ctx.bezierCurveTo(s * 42, -8, s * 32, 4, s * 48, 22);
    ctx.bezierCurveTo(s * 30, 14, s * 22, 22, s * 28, 38);
    ctx.bezierCurveTo(s * 16, 20, s * 10, 14, s * 5, 6);
    ctx.stroke();

    // Inner filigree spikes
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(s * 12, -12);
    ctx.quadraticCurveTo(s * 34, -44, s * 46, -24);
    ctx.moveTo(s * 16, 8);
    ctx.lineTo(s * 42, 34);
    ctx.stroke();
  }

  // Center gothic star core
  drawFivePointStar(ctx, 0, -4, 14, 5);
  ctx.fillRect(-2.5, -36, 5, 72);
  ctx.fillRect(-16, -6, 32, 4);

  // Subtle distressed splatter speckles
  ctx.fillStyle = 'rgba(248,250,252,0.75)';
  const dots = [
    [-46, -26, 2.2], [44, -28, 2], [-52, 14, 1.8], [50, 16, 2.1],
    [-22, 42, 2], [24, 44, 1.8], [0, -44, 2.2], [-18, -36, 1.6], [20, -34, 1.7],
  ];
  for (const [dx, dy, dr] of dots) {
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function createTorsoEmblemTexture(
  baseHex: string,
  emblem?: string,
  maxAnisotropy = 4,
  skinHex = '#f1c27d'
): THREE.CanvasTexture {
  const key = `cloth_${baseHex}_${emblem ?? 'plain'}_${emblem === 'CROP_STAR' ? skinHex : 'std'}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Woven fabric sheen + Roblox avatar collar & hem shading (no Lego brick studs)
  const fabricGrad = ctx.createLinearGradient(0, 0, 0, 256);
  fabricGrad.addColorStop(0, 'rgba(255,255,255,0.08)');
  fabricGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
  fabricGrad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = fabricGrad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let y = 8; y < 256; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Subtle neckline & waist hem
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.arc(128, 6, 38, 0, Math.PI);
  ctx.fill();
  ctx.fillRect(0, 238, 256, 18);

  if (emblem === 'E') {
    ctx.fillStyle = '#ea580c';
    ctx.font = 'bold 148px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('E', 128, 134);
  } else if (emblem === 'ROBLOX') {
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ROBLOX', 128, 96);
  } else if (emblem === 'R') {
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('R', 176, 72);
  } else if (emblem === 'SUIT') {
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(92, 0);
    ctx.lineTo(164, 0);
    ctx.lineTo(128, 126);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(118, 12);
    ctx.lineTo(138, 12);
    ctx.lineTo(142, 165);
    ctx.lineTo(128, 190);
    ctx.lineTo(114, 165);
    ctx.closePath();
    ctx.fill();
    // Pocket square & buttons
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(172, 90, 28, 10);
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(128, 152, 5, 0, Math.PI * 2);
    ctx.arc(128, 200, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblem === 'DUKE') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(88, 52);
    ctx.lineTo(168, 52);
    ctx.lineTo(160, 145);
    ctx.lineTo(128, 175);
    ctx.lineTo(96, 145);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DUKE', 128, 112);
  } else if (emblem === 'SKATER_V') {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(128, 140);
    ctx.lineTo(192, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(46, 175, 164, 48);
  } else if (emblem === 'VEST') {
    ctx.fillStyle = '#f97316';
    ctx.fillRect(28, 0, 56, 256);
    ctx.fillRect(172, 0, 56, 256);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(28, 130, 56, 22);
    ctx.fillRect(172, 130, 56, 22);
  } else if (emblem === 'VARSITY') {
    // Classic Roblox varsity letterman jacket with central snap buttons & stripe trim
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(122, 0, 12, 256);
    for (let y = 32; y <= 216; y += 36) {
      ctx.beginPath();
      ctx.arc(128, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 232, 256, 12);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('16', 176, 98);
  } else if (emblem === 'TRENCH') {
    // Detective / Ceremonial double-breasted coat with buttons & sash
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(124, 0, 8, 256);
    ctx.fillStyle = '#facc15';
    for (const bx of [96, 160]) {
      for (const by of [62, 114, 166]) {
        ctx.beginPath();
        ctx.arc(bx, by, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 196, 256, 20);
  } else if (emblem === 'ROYAL') {
    // Luxury Sky District gold-trimmed tunic
    ctx.fillStyle = '#fde047';
    ctx.fillRect(114, 0, 28, 256);
    ctx.fillRect(0, 228, 256, 16);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(128, 52);
    ctx.lineTo(154, 84);
    ctx.lineTo(128, 116);
    ctx.lineTo(102, 84);
    ctx.closePath();
    ctx.fill();
  } else if (emblem === 'HOODIE') {
    // Marlin-style pullover hoodie with collar opening, drawstrings & kangaroo pocket
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(128, 8, 42, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(112, 34);
    ctx.lineTo(109, 108);
    ctx.moveTo(144, 34);
    ctx.lineTo(147, 108);
    ctx.stroke();
    // Kangaroo pocket & stitching
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.moveTo(64, 152);
    ctx.lineTo(192, 152);
    ctx.lineTo(212, 232);
    ctx.lineTo(44, 232);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (emblem === 'PLAID') {
    // Snow-town flannel plaid overshirt over light tee
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let x = 0; x < 256; x += 32) {
      ctx.fillRect(x, 0, 14, 256);
    }
    for (let y = 0; y < 256; y += 32) {
      ctx.fillRect(0, y, 256, 14);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let x = 14; x < 256; x += 32) {
      ctx.fillRect(x, 0, 4, 256);
    }
    for (let y = 14; y < 256; y += 32) {
      ctx.fillRect(0, y, 256, 4);
    }
    // Inner light grey undershirt strip down center
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(102, 0, 52, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(98, 0, 4, 256);
    ctx.fillRect(154, 0, 4, 256);
  } else if (emblem === 'STARS_PJ') {
    // Cozy star-patterned pajamas shirt with collar piping & crisp 5-pointed stars
    ctx.fillStyle = '#e0f2fe';
    const starCoords = [
      [36, 46, 13], [96, 36, 10], [176, 48, 14], [224, 34, 9],
      [62, 104, 15], [142, 96, 11], [208, 112, 13],
      [34, 168, 12], [102, 158, 14], [174, 172, 11], [228, 164, 13],
      [68, 218, 13], [156, 224, 15], [214, 216, 10],
    ];
    for (const [sx, sy, sr] of starCoords) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? sr : sr * 0.44;
        const px = sx + Math.cos(ang) * rad;
        const py = sy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 22);
    ctx.lineTo(128, 256);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    for (const by of [62, 116, 170, 222]) {
      ctx.beginPath();
      ctx.arc(128, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblem === 'FAIR_ISLE') {
    // Nordic Fair Isle knit sweater bands (cream/rust/navy wool pattern)
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(0, 32, 256, 38);
    ctx.fillRect(0, 144, 256, 34);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 74, 256, 26);
    ctx.fillRect(0, 182, 256, 26);
    ctx.fillStyle = '#fef3c7';
    for (let x = 16; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 38);
      ctx.lineTo(x + 12, 51);
      ctx.lineTo(x, 64);
      ctx.lineTo(x - 12, 51);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x, 148);
      ctx.lineTo(x + 10, 161);
      ctx.lineTo(x, 174);
      ctx.lineTo(x - 10, 161);
      ctx.closePath();
      ctx.fill();
    }
  } else if (emblem === 'ARGYLE') {
    // Cozy diamond argyle knit sweater vest over crisp white blouse
    ctx.fillStyle = '#d6c3a5';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#8b6f4e';
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const cx = col * 64 + (row % 2) * 32;
        const cy = row * 64 + 32;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 26);
        ctx.lineTo(cx + 22, cy);
        ctx.lineTo(cx, cy + 26);
        ctx.lineTo(cx - 22, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 2;
    for (let x = -256; x < 512; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 256, 256);
      ctx.moveTo(x + 256, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    // Crisp white blouse collar V-neck at top
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(86, 0);
    ctx.lineTo(170, 0);
    ctx.lineTo(128, 72);
    ctx.closePath();
    ctx.fill();
  } else if (emblem === 'LAB_COAT') {
    // White medical coat over pale dress shirt, tie, and pocket pens
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath();
    ctx.moveTo(92, 0);
    ctx.lineTo(164, 0);
    ctx.lineTo(128, 134);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6d28d9';
    ctx.beginPath();
    ctx.moveTo(120, 8);
    ctx.lineTo(136, 8);
    ctx.lineTo(140, 128);
    ctx.lineTo(128, 148);
    ctx.lineTo(116, 128);
    ctx.closePath();
    ctx.fill();
    // Coat lapels & pen pocket
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(166, 86, 44, 48);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(174, 72, 6, 20);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(184, 74, 6, 18);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(194, 70, 6, 22);
  } else if (emblem === 'RIBBED_KNIT') {
    // Vertical textured ribbed knit sweater with turtleneck collar
    for (let x = 0; x < 256; x += 12) {
      ctx.fillStyle = x % 24 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.2)';
      ctx.fillRect(x, 0, 6, 256);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, 0, 256, 26);
    ctx.fillRect(0, 224, 256, 32);
  } else if (emblem === 'OVERALLS') {
    // Crisp white tee with faded sky-blue denim overall bib & brass buckles
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(42, 66, 172, 190);
    ctx.fillRect(58, 0, 26, 72);
    ctx.fillRect(172, 0, 26, 72);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.strokeRect(86, 100, 84, 66);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(71, 78, 7, 0, Math.PI * 2);
    ctx.arc(185, 78, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblem === 'BATHROBE') {
    // Waffle robe weave + wide overlapping lapel & waist tie
    for (let y = 0; y < 256; y += 14) {
      for (let x = 0; x < 256; x += 14) {
        ctx.fillStyle = (x + y) % 28 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(x, y, 12, 12);
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(86, 0);
    ctx.lineTo(132, 138);
    ctx.lineTo(126, 256);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(0, 152, 256, 26);
  } else if (emblem === 'STAR_TEE') {
    // Crisp Jayden-style tee with sharp chest star + subtle fabric folds
    const isLight = baseHex.toLowerCase() === '#f8fafc' || baseHex.toLowerCase() === '#ffffff' || baseHex.toLowerCase() === '#f1f5f9';
    ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 6, 40, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    // Subtle drape folds near waist
    ctx.strokeStyle = isLight ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(62, 178);
    ctx.quadraticCurveTo(96, 194, 118, 212);
    ctx.moveTo(192, 182);
    ctx.quadraticCurveTo(160, 198, 138, 214);
    ctx.stroke();

    ctx.fillStyle = isLight ? '#09090b' : '#f8fafc';
    drawFivePointStar(ctx, 158, 92, 20, 8);
  } else if (emblem === 'CROP_STAR') {
    // Lily / Maya cropped tee with centered star & natural midriff skin strip at waist
    const isLight = baseHex.toLowerCase() === '#f8fafc' || baseHex.toLowerCase() === '#ffffff' || baseHex.toLowerCase() === '#f1f5f9';
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 182, 256, 74);

    // Subtle midriff shadow & belly button hint
    const midGrad = ctx.createLinearGradient(0, 182, 0, 240);
    midGrad.addColorStop(0, 'rgba(0,0,0,0.18)');
    midGrad.addColorStop(0.35, 'rgba(0,0,0,0.02)');
    midGrad.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = midGrad;
    ctx.fillRect(0, 182, 256, 74);

    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath();
    ctx.ellipse(128, 224, 4, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cropped shirt hem + star
    ctx.fillStyle = isLight ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 176, 256, 6);
    ctx.fillStyle = isLight ? '#09090b' : '#f8fafc';
    drawFivePointStar(ctx, 128, 102, 24, 9.5);
  } else if (emblem === 'GRUNGE_TEE') {
    // Dami distressed Y2K cyber-sigil graphic on dark short-sleeve tee
    drawGrungeSigil(ctx, 128, 118, 1.35);
  } else if (emblem === 'GRUNGE_HOODIE') {
    // Rex black hoodie with chest cyber-sigil, collar cords, & kangaroo pocket
    drawGrungeSigil(ctx, 128, 108, 1.25);
    ctx.strokeStyle = 'rgba(255,255,255,0.72)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(114, 24);
    ctx.lineTo(110, 82);
    ctx.moveTo(142, 24);
    ctx.lineTo(146, 82);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.moveTo(64, 164);
    ctx.lineTo(192, 164);
    ctx.lineTo(212, 236);
    ctx.lineTo(44, 236);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (emblem === 'ZIP_HOODIE') {
    // Dre / Zack open zip-up hoodie over crisp white tee + pocket & chest emblem
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(92, 0, 72, 256);

    // Subtle tee collar inside
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 10, 26, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    // Open zipper vertical trim edges
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fillRect(88, 0, 6, 256);
    ctx.fillRect(162, 0, 6, 256);

    // Split pockets & ribbing
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(26, 166, 62, 68);
    ctx.fillRect(168, 166, 62, 68);
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, 236, 90, 20);
    ctx.fillRect(166, 236, 90, 20);

    // Streetwear patch crest on left chest
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('R', 194, 78);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 62, 34, 28);
  } else if (emblem === 'WHITE_HOODIE') {
    // Tobi oversized pale-lilac/white zip hoodie with dark rib hem & minimal chest tag
    ctx.strokeStyle = 'rgba(15,23,42,0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.lineTo(128, 256);
    ctx.stroke();

    ctx.fillStyle = 'rgba(15,23,42,0.08)';
    ctx.beginPath();
    ctx.moveTo(64, 164);
    ctx.lineTo(192, 164);
    ctx.lineTo(208, 236);
    ctx.lineTo(48, 236);
    ctx.closePath();
    ctx.fill();

    // Tiny black chest tag crest
    ctx.fillStyle = '#18181b';
    ctx.fillRect(168, 86, 14, 18);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(172, 90, 6, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createLegsTexture(
  baseHex: string,
  pantsStyle:
    | 'plain'
    | 'jeans'
    | 'ripped_jeans'
    | 'cargo_jeans'
    | 'baggy_cargo'
    | 'stars_pj'
    | 'slacks' = 'plain',
  maxAnisotropy = 4,
  skinHex = '#eab676'
): THREE.CanvasTexture {
  const key = `legs_${baseHex}_${pantsStyle}_${pantsStyle === 'ripped_jeans' ? skinHex : 'std'}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (pantsStyle === 'stars_pj') {
    ctx.fillStyle = '#e0f2fe';
    const starCoords = [
      [48, 42, 14], [148, 36, 11], [216, 68, 12],
      [96, 108, 15], [188, 124, 13], [36, 154, 11],
      [132, 184, 14], [214, 198, 12], [68, 224, 13],
    ];
    for (const [sx, sy, sr] of starCoords) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? sr : sr * 0.44;
        const px = sx + Math.cos(ang) * rad;
        const py = sy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  } else if (pantsStyle === 'jeans' || pantsStyle === 'ripped_jeans' || pantsStyle === 'cargo_jeans') {
    // Diagonal denim twill + pocket stitching + washed knee fade
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    for (let x = -256; x < 512; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 256, 256);
      ctx.stroke();
    }
    const wash = ctx.createRadialGradient(128, 128, 14, 128, 128, 96);
    wash.addColorStop(0, 'rgba(255,255,255,0.16)');
    wash.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, 256, 256);

    const isDarkDenim = baseHex.toLowerCase() === '#18181b' || baseHex.toLowerCase() === '#09090b' || baseHex.toLowerCase() === '#1f2937';
    ctx.strokeStyle = isDarkDenim ? 'rgba(226,232,240,0.34)' : '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 14, 84, 48);
    ctx.strokeRect(152, 14, 84, 48);

    if (pantsStyle === 'cargo_jeans') {
      // Heavy double-stitched streetwear seams + pocket flaps + stacked hem creases
      ctx.strokeStyle = isDarkDenim ? 'rgba(226,232,240,0.28)' : 'rgba(254,240,138,0.45)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(40, 0);
      ctx.lineTo(40, 256);
      ctx.moveTo(216, 0);
      ctx.lineTo(216, 256);
      ctx.stroke();
      ctx.setLineDash([]);

      // Mid-thigh cargo patch + flap shadow
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(46, 108, 164, 56);
      ctx.strokeRect(46, 108, 164, 56);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(46, 108, 164, 18);

      // Stacked ankle fold shading
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, 224, 256, 32);
    } else if (pantsStyle === 'ripped_jeans') {
      // Lily-style blue distressed jeans with brown leather belt & torn knee skin
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, 0, 256, 22);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(108, 2, 40, 18);

      ctx.fillStyle = skinHex;
      ctx.fillRect(42, 106, 76, 44);
      ctx.fillRect(138, 134, 78, 38);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3.5;
      for (let ry = 112; ry <= 144; ry += 8) {
        ctx.beginPath();
        ctx.moveTo(40, ry);
        ctx.lineTo(120, ry + ((ry % 16) - 4) * 0.4);
        ctx.stroke();
      }
      for (let ry = 140; ry <= 168; ry += 7) {
        ctx.beginPath();
        ctx.moveTo(136, ry);
        ctx.lineTo(218, ry - ((ry % 14) - 4) * 0.4);
        ctx.stroke();
      }
    }
  } else if (pantsStyle === 'baggy_cargo') {
    // Maya / Tobi clean twill baggy cargo pants with pocket flaps & ankle stacks
    const isLightCargo = baseHex.toLowerCase() === '#f8fafc' || baseHex.toLowerCase() === '#f1f5f9' || baseHex.toLowerCase() === '#e2e8f0';
    ctx.strokeStyle = isLightCargo ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 16, 80, 44);
    ctx.strokeRect(152, 16, 80, 44);

    // Subtle fabric crease folds
    ctx.fillStyle = isLightCargo ? 'rgba(15,23,42,0.08)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(46, 104, 164, 62);
    ctx.strokeRect(46, 104, 164, 62);
    ctx.fillRect(46, 104, 164, 18);
    ctx.fillRect(0, 226, 256, 30);
  } else if (pantsStyle === 'slacks') {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(124, 0, 8, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, 232, 256, 24);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, 232, 256, 24);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createArmTexture(
  skinHex: string,
  armMark: 'none' | 'dolphin_tattoo' | 'bandage' = 'none',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `arm_${skinHex}_${armMark}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 128, 128);

  if (armMark === 'dolphin_tattoo') {
    // Stylized blue leaping dolphin decal
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(64, 62, 28, 14, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(60, 48);
    ctx.lineTo(66, 30);
    ctx.lineTo(74, 48);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(66, 68, 18, 6, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (armMark === 'bandage') {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-34, -14, 68, 28);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.strokeRect(-34, -14, 68, 28);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-14, -11, 28, 22);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createHandNoteTexture(
  message = 'STOP!\nNO. MIRA.',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `handnote_${message}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f5cfa0';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 476, 476);

  const lines = message.split('\n');
  ctx.fillStyle = '#581c87';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px sans-serif';
  lines.forEach((ln, idx) => {
    const y = 256 + (idx - (lines.length - 1) / 2) * 86;
    ctx.fillText(ln, 256, y, 440);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createGlobeTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const key = 'globe_map_v1';
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 0, 512, 256);

  // Clean stylized continents
  ctx.fillStyle = '#4ade80';
  const patches = [
    [90, 95, 52, 36], [135, 165, 36, 48],
    [255, 76, 62, 34], [285, 145, 44, 48],
    [390, 108, 68, 44], [430, 186, 38, 26],
  ];
  for (const [cx, cy, rx, ry] of patches) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createStopwatchTexture(label = '38', maxAnisotropy = 4): THREE.CanvasTexture {
  const key = `stopwatch_${label}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 88px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 112);

  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 144);
  ctx.lineTo(66, 186);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createStripedWallpaperTexture(
  colorA = '#58b7db',
  colorB = '#3b9cc2',
  maxAnisotropy = 4,
  repeatX = 5,
  repeatY = 1
): THREE.CanvasTexture {
  const key = `wallpaper_${colorA}_${colorB}_${repeatX}_${repeatY}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? colorA : colorB;
    ctx.fillRect(x, 0, 32, 256);
  }
  // Subtle baseboard trim at bottom
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 232, 256, 24);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 228, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createTileFloorTexture(
  colorA: string,
  colorB: string,
  maxAnisotropy = 4,
  repeat = 10
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);

  ctx.fillStyle = colorB;
  ctx.fillRect(128, 0, 128, 128);
  ctx.fillRect(0, 128, 128, 128);

  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createWallPanelTexture(
  baseHex: string,
  maxAnisotropy = 4,
  repeatX = 6,
  repeatY = 2
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, 180, 256, 76);

  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 3;
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(0, 176, 256, 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createBrickTexture(
  brickHex = '#7c2d12',
  mortarHex = '#3f3f46',
  maxAnisotropy = 4,
  repeatX = 4,
  repeatY = 3
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW / 2);
    for (let c = -1; c <= cols; c++) {
      const shade = ((r * 7 + c * 13) % 5) - 2;
      ctx.fillStyle = brickHex;
      ctx.fillRect(c * colW + offset + 3, r * rowH + 3, colW - 6, rowH - 6);
      ctx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(c * colW + offset + 3, r * rowH + 3, colW - 6, rowH - 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWoodPlankTexture(
  woodHex = '#8c5a32',
  maxAnisotropy = 4,
  repeatX = 4,
  repeatY = 4
): THREE.CanvasTexture {
  const key = `wood_${woodHex}_${repeatX}_${repeatY}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = woodHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    const tone = (y / 32) % 3;
    ctx.fillStyle =
      tone === 0
        ? 'rgba(255,255,255,0.08)'
        : tone === 1
          ? 'rgba(0,0,0,0.04)'
          : 'rgba(0,0,0,0.11)';
    ctx.fillRect(0, y, 256, 30);
    // Staggered vertical plank joints
    const jointX = ((y * 3 + 96) % 200) + 28;
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(0, y + 30, 256, 2);
    ctx.fillRect(jointX, y, 2, 30);
  }
  // Natural wood grain streaks + subtle timber knots
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 28; i++) {
    const gy = (i * 9) % 256;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.bezierCurveTo(85, gy + 5, 170, gy - 5, 256, gy);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  for (const [kx, ky] of [[68, 48], [184, 144], [112, 208]]) {
    ctx.beginPath();
    ctx.ellipse(kx, ky, 12, 5, 0.1, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createWoodSlatsTexture(
  woodHex = '#b88655',
  maxAnisotropy = 4,
  repeatX = 4,
  repeatY = 1
): THREE.CanvasTexture {
  const key = `woodslats_${woodHex}_${repeatX}_${repeatY}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = woodHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, 0, 30, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x + 30, 0, 2, 256);
  }
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 224, 256, 32);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 220, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createCobbleTexture(
  stoneHex = '#475569',
  maxAnisotropy = 4,
  repeat = 14
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);

  for (let r = 0; r < 4; r++) {
    const offset = (r % 2) * 32;
    for (let c = -1; c < 5; c++) {
      ctx.fillStyle = stoneHex;
      ctx.fillRect(c * 64 + offset + 3, r * 64 + 3, 58, 58);
      ctx.fillStyle = ((r + c) % 2 === 0) ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.1)';
      ctx.fillRect(c * 64 + offset + 3, r * 64 + 3, 58, 58);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createGrassTexture(
  baseHex = '#1e3a1e',
  maxAnisotropy = 4,
  repeat = 18
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 240; i++) {
    const x = (i * 47) % 256;
    const y = (i * 83) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.1)';
    ctx.fillRect(x, y, 6, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createShopSignTexture(
  label: string,
  bgHex = '#18181b',
  textHex = '#fef08a',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = textHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = textHex;
  let fontSize = 56;
  ctx.font = `bold ${fontSize}px sans-serif`;
  while (ctx.measureText(label).width > 464 && fontSize > 24) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66, 468);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createClapboardSidingTexture(
  baseHex = '#64748b',
  maxAnisotropy = 4,
  repeatX = 3,
  repeatY = 3
): THREE.CanvasTexture {
  const key = `clapboard_${baseHex}_${repeatX}_${repeatY}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const plankH = 32;
  for (let y = 0; y < 256; y += plankH) {
    const grad = ctx.createLinearGradient(0, y, 0, y + plankH);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)');
    grad.addColorStop(0.18, 'rgba(255,255,255,0.03)');
    grad.addColorStop(0.82, 'rgba(0,0,0,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 256, plankH);

    // Crisp bottom lap shadow line
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, y + plankH - 3, 256, 3);

    // Subtle board seam & horizontal grain
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y, 256, 2);
    const jointX = ((y * 5 + 64) % 192) + 32;
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(jointX, y, 2, plankH - 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createRoofShingleTexture(
  baseHex = '#1e293b',
  maxAnisotropy = 4,
  repeatX = 4,
  repeatY = 3
): THREE.CanvasTexture {
  const key = `shingle_${baseHex}_${repeatX}_${repeatY}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 6;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const tone = ((r * 11 + c * 7) % 5) - 2;
      const x = c * colW + offset;
      const y = r * rowH;
      ctx.fillStyle = tone > 0 ? 'rgba(255,255,255,0.06)' : tone < 0 ? 'rgba(0,0,0,0.11)' : 'rgba(0,0,0,0.02)';
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 3);

      // Shingle side & bottom overlap shadow
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(x, y + rowH - 3, colW, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, y, 2, rowH);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createStoneMasonryTexture(
  stoneHex = '#64748b',
  mortarHex = '#334155',
  maxAnisotropy = 4,
  repeatX = 4,
  repeatY = 1
): THREE.CanvasTexture {
  const key = `stone_${stoneHex}_${mortarHex}_${repeatX}_${repeatY}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 256, 128);

  const rows = 4;
  const rowH = 128 / rows;
  const widths = [52, 74, 44, 86];
  for (let r = 0; r < rows; r++) {
    let x = -((r * 28) % 48);
    let idx = r;
    while (x < 256) {
      const w = widths[idx % widths.length];
      const shade = ((r * 7 + idx * 13) % 5) - 2;
      ctx.fillStyle = stoneHex;
      ctx.fillRect(x + 3, r * rowH + 3, w - 6, rowH - 6);
      ctx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + 3, r * rowH + 3, w - 6, rowH - 6);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 3, r * rowH + 3, w - 6, 3);
      x += w;
      idx++;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createWindowGlassTexture(
  lit = true,
  curtainHex = '#334155',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const key = `win_glass_${lit ? 'lit' : 'dim'}_${curtainHex}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (lit) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.55, '#fde68a');
    grad.addColorStop(1, '#fef9c3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // Soft interior room silhouette (lamp glow & horizon)
    const lamp = ctx.createRadialGradient(64, 88, 6, 64, 88, 52);
    lamp.addColorStop(0, 'rgba(255,255,255,0.85)');
    lamp.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, 128, 128);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e293b');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }

  // Soft side curtains framing interior glass
  ctx.fillStyle = curtainHex;
  ctx.globalAlpha = lit ? 0.55 : 0.72;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(34, 0);
  ctx.quadraticCurveTo(18, 64, 28, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(94, 0);
  ctx.quadraticCurveTo(110, 64, 100, 128);
  ctx.lineTo(128, 128);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Crisp diagonal glass reflection highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(36, 0);
  ctx.lineTo(10, 96);
  ctx.lineTo(0, 96);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createStripedAwningTexture(
  stripeA = '#dc2626',
  stripeB = '#f8fafc',
  maxAnisotropy = 4,
  repeatX = 6
): THREE.CanvasTexture {
  const key = `awning_${stripeA}_${stripeB}_${repeatX}`;
  const cached = torsoEmblemCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = stripeA;
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = stripeB;
  ctx.fillRect(64, 0, 64, 128);
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.fillRect(0, 108, 128, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, 1);
  tex.anisotropy = maxAnisotropy;
  torsoEmblemCache.set(key, tex);
  return tex;
}

export function createStaticScreenTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 96);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() > 0.45 ? 190 + Math.random() * 65 : 20 + Math.random() * 40;
    img.data[i] = v * 0.85;
    img.data[i + 1] = v * 0.95;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.72)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function drawRobloxFace(
  ctx: CanvasRenderingContext2D,
  expression: FaceExpression,
  skinHex: string,
  eyeGlowHex = '#ef4444',
  transparentBg = false,
  faceVariant: FaceVariant = 'default'
) {
  if (transparentBg) {
    ctx.clearRect(0, 0, 256, 256);
  } else {
    ctx.fillStyle = skinHex;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, 214, 256, 42);
  }

  // Blank face mode: intentionally leaves face clean for transparent PNG expression overlays
  if (expression === 'blank' || expression === 'custom') {
    return;
  }

  const eyeY = 108;
  const leftEyeX = 82;
  const rightEyeX = 174;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (expression) {
    case 'neutral': {
      // Determined anime-Roblox expression (Jayden / Rex / Kevin / Maya turnaround style)
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY + 2, 13, 17, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY + 2, 13, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(leftEyeX - 4, eyeY - 4, 4.5, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 4, eyeY - 4, 4.5, 0, Math.PI * 2);
      ctx.fill();

      // Subtle determined eyebrows
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 7.5;
      ctx.beginPath();
      ctx.moveTo(60, 80);
      ctx.lineTo(100, 87);
      ctx.moveTo(196, 80);
      ctx.lineTo(156, 87);
      ctx.stroke();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(98, 172);
      ctx.quadraticCurveTo(128, 175, 158, 172);
      ctx.stroke();
      break;
    }

    case 'happy': {
      // Bright cheerful grin with shiny catchlights + upper teeth & tongue (Dre style)
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY - 2, 14, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY - 2, 14, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(leftEyeX - 4, eyeY - 7, 5, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 4, eyeY - 7, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(64, 78);
      ctx.quadraticCurveTo(leftEyeX, 68, 100, 78);
      ctx.moveTo(156, 78);
      ctx.quadraticCurveTo(rightEyeX, 68, 192, 78);
      ctx.stroke();

      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(128, 152, 30, 0.06 * Math.PI, 0.94 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(104, 154, 48, 8);
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.ellipse(128, 175, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'happy_squint': {
      // Joyful ^ ^ curved eyes + open laugh / rosy smile (Lily & Tobi turnaround style)
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(64, eyeY + 6);
      ctx.quadraticCurveTo(leftEyeX, eyeY - 14, leftEyeX + 18, eyeY + 6);
      ctx.moveTo(rightEyeX - 18, eyeY + 6);
      ctx.quadraticCurveTo(rightEyeX, eyeY - 14, 192, eyeY + 6);
      ctx.stroke();

      // Soft arched brows
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(64, 78);
      ctx.quadraticCurveTo(leftEyeX, 68, 100, 78);
      ctx.moveTo(156, 78);
      ctx.quadraticCurveTo(rightEyeX, 68, 192, 78);
      ctx.stroke();

      // Warm smile
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(128, 154, 26, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.ellipse(128, 172, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'smug': {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY + 3, 13, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY + 3, 13, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(leftEyeX + 3, eyeY, 3.5, 0, Math.PI * 2);
      ctx.arc(rightEyeX + 3, eyeY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(64, 80);
      ctx.lineTo(106, 86);
      ctx.moveTo(150, 82);
      ctx.quadraticCurveTo(172, 66, 194, 78);
      ctx.stroke();

      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(92, 168);
      ctx.quadraticCurveTo(138, 184, 166, 150);
      ctx.stroke();
      break;
    }

    case 'worried': {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY + 4, 13, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY + 4, 13, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(leftEyeX - 3, eyeY - 2, 4.5, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 3, eyeY - 2, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(64, 78);
      ctx.lineTo(104, 66);
      ctx.moveTo(192, 78);
      ctx.lineTo(152, 66);
      ctx.stroke();

      // Sweat drop on temple
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(208, 66);
      ctx.quadraticCurveTo(222, 88, 208, 96);
      ctx.quadraticCurveTo(194, 88, 208, 66);
      ctx.fill();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(96, 172);
      ctx.quadraticCurveTo(114, 162, 128, 170);
      ctx.quadraticCurveTo(142, 178, 160, 168);
      ctx.stroke();
      break;
    }

    case 'crying': {
      // Streaming cyan tear trails + quivering frown
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(leftEyeX - 10, eyeY + 8, 20, 74);
      ctx.fillRect(rightEyeX - 10, eyeY + 8, 20, 74);

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(66, 98);
      ctx.lineTo(104, 108);
      ctx.lineTo(66, 118);
      ctx.moveTo(190, 98);
      ctx.lineTo(152, 108);
      ctx.lineTo(190, 118);
      ctx.stroke();

      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(94, 184);
      ctx.quadraticCurveTo(128, 152, 162, 184);
      ctx.stroke();
      break;
    }

    case 'blush': {
      ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.beginPath();
      ctx.ellipse(68, 140, 22, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(188, 140, 22, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY + 2, 12, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY + 2, 12, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(leftEyeX - 3, eyeY - 3, 4.5, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 3, eyeY - 3, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(104, 166);
      ctx.quadraticCurveTo(128, 182, 152, 166);
      ctx.stroke();
      break;
    }

    case 'dizzy_spiral': {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 5;
      for (const cx of [leftEyeX, rightEyeX]) {
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 5; a += 0.3) {
          const r = (a / (Math.PI * 5)) * 22;
          const x = cx + Math.cos(a) * r;
          const y = eyeY + Math.sin(a) * r;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(92, 174);
      ctx.bezierCurveTo(110, 158, 122, 190, 138, 172);
      ctx.bezierCurveTo(148, 160, 158, 180, 166, 170);
      ctx.stroke();
      break;
    }

    case 'terrified': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY, 21, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rightEyeX, eyeY, 21, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY + 2, 6.5, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY + 2, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(62, 64);
      ctx.quadraticCurveTo(86, 52, 108, 62);
      ctx.moveTo(148, 62);
      ctx.quadraticCurveTo(170, 52, 194, 64);
      ctx.stroke();

      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(128, 174, 18, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'screaming': {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY - 4, 22, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rightEyeX, eyeY - 4, 22, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY - 4, 5, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY - 4, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#18090c';
      ctx.beginPath();
      ctx.ellipse(128, 182, 30, 38, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(108, 152, 40, 10);
      ctx.fillRect(110, 206, 36, 9);
      break;
    }

    case 'suspicious': {
      ctx.fillStyle = '#111827';
      ctx.fillRect(leftEyeX - 16, eyeY - 4, 32, 14);
      ctx.fillRect(rightEyeX - 16, eyeY - 4, 32, 14);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(leftEyeX + 2, eyeY - 2, 6, 8);
      ctx.fillRect(rightEyeX + 2, eyeY - 2, 6, 8);

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(62, 82);
      ctx.lineTo(108, 92);
      ctx.moveTo(148, 86);
      ctx.lineTo(196, 74);
      ctx.stroke();

      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(100, 174);
      ctx.lineTo(156, 168);
      ctx.stroke();
      break;
    }

    case 'smirk': {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY, 12, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY, 12, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(leftEyeX - 3, eyeY - 5, 4, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 3, eyeY - 5, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(92, 168);
      ctx.quadraticCurveTo(138, 186, 168, 152);
      ctx.stroke();
      break;
    }

    case 'hollow_eyes': {
      ctx.fillStyle = '#030305';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY, 22, 30, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY, 22, 30, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, 3.5, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#030305';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(94, 176);
      ctx.lineTo(162, 176);
      ctx.stroke();
      break;
    }

    case 'monster_grin': {
      ctx.fillStyle = '#020204';
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY - 4, 22, 24, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY - 4, 22, 24, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = eyeGlowHex;
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY - 4, 8, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY - 4, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#09090b';
      ctx.fillStyle = '#09090b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(56, 148);
      ctx.quadraticCurveTo(128, 222, 200, 148);
      ctx.quadraticCurveTo(128, 190, 56, 148);
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      for (let x = 74; x <= 182; x += 18) {
        const yMid = 168 + Math.sin(((x - 56) / 144) * Math.PI) * 20;
        ctx.beginPath();
        ctx.moveTo(x, yMid - 10);
        ctx.lineTo(x, yMid + 10);
        ctx.stroke();
      }
      break;
    }
  }

  // Dynamic blink & mouth lip-flap layer inspired by roblox-story-kit acting.py
  const canBlink =
    faceVariant === 'blink' &&
    expression !== 'crying' &&
    expression !== 'happy_squint' &&
    expression !== 'dizzy_spiral' &&
    expression !== 'screaming' &&
    expression !== 'hollow_eyes';
  if (canBlink) {
    if (transparentBg) {
      ctx.clearRect(54, 60, 148, 76);
    } else {
      ctx.fillStyle = skinHex;
      ctx.fillRect(54, 60, 148, 76);
    }
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 15, eyeY + 2);
    ctx.quadraticCurveTo(leftEyeX, eyeY + 12, leftEyeX + 15, eyeY + 2);
    ctx.moveTo(rightEyeX - 15, eyeY + 2);
    ctx.quadraticCurveTo(rightEyeX, eyeY + 12, rightEyeX + 15, eyeY + 2);
    ctx.stroke();
  }

  const canTalk =
    faceVariant === 'talk' &&
    expression !== 'screaming' &&
    expression !== 'monster_grin';
  if (canTalk) {
    if (transparentBg) {
      ctx.clearRect(82, 146, 92, 62);
    } else {
      ctx.fillStyle = skinHex;
      ctx.fillRect(82, 146, 92, 62);
    }
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(128, 174, 21, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(114, 160, 28, 5);
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.ellipse(128, 182, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function createFaceAtlasTexture(
  expression: FaceExpression,
  skinHex: string,
  eyeGlowHex = '#ef4444',
  maxAnisotropy = 4,
  customPngDataUrl?: string,
  transparentBg = false,
  faceVariant: FaceVariant = 'default'
): THREE.CanvasTexture {
  const key =
    expression === 'custom' && customPngDataUrl
      ? `custom_${transparentBg ? 'tr' : skinHex}_${customPngDataUrl.slice(-36)}`
      : `${expression}_${transparentBg ? 'tr' : skinHex}_${eyeGlowHex}_${faceVariant}`;
  const existing = faceCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  drawRobloxFace(ctx, expression, skinHex, eyeGlowHex, transparentBg, faceVariant);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  if (expression === 'custom' && customPngDataUrl) {
    const img = new Image();
    img.onload = () => {
      if (transparentBg) {
        ctx.clearRect(0, 0, 256, 256);
      } else {
        ctx.fillStyle = skinHex;
        ctx.fillRect(0, 0, 256, 256);
      }
      // Draw transparent expression PNG centered onto face surface
      const pad = 20;
      ctx.drawImage(img, pad, pad, 256 - pad * 2, 256 - pad * 2);
      texture.needsUpdate = true;
    };
    img.src = customPngDataUrl;
  }

  faceCache.set(key, texture);
  return texture;
}

const previewUrlCache = new Map<string, string>();
export function getFacePreviewDataUrl(expression: FaceExpression, skinHex = '#f1c27d'): string {
  const key = `${expression}_${skinHex}`;
  const cached = previewUrlCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(0.5, 0.5);
  drawRobloxFace(ctx, expression, skinHex, '#ef4444');
  const url = canvas.toDataURL('image/png');
  previewUrlCache.set(key, url);
  return url;
}
