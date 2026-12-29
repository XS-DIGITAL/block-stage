import * as THREE from 'three';
import {
  AccessoryType,
  ActorPose,
  CharacterConfig,
  FaceExpression,
  LocationConfig,
  MonsterConfig,
  PropConfig,
  VehicleConfig,
} from '../types/studio';
import {
  FaceVariant,
  createArmTexture,
  createBrickTexture,
  createClapboardSidingTexture,
  createCobbleTexture,
  createContactShadowTexture,
  createFaceAtlasTexture,
  createGlobeTexture,
  createGrassTexture,
  createHairStrandTexture,
  createHandNoteTexture,
  createLegsTexture,
  createRobloxStudTexture,
  createRoofShingleTexture,
  createShopSignTexture,
  createStaticScreenTexture,
  createStoneMasonryTexture,
  createStopwatchTexture,
  createStripedAwningTexture,
  createStripedWallpaperTexture,
  createTileFloorTexture,
  createTorsoEmblemTexture,
  createWallPanelTexture,
  createWindowGlassTexture,
  createWoodPlankTexture,
  createWoodSlatsTexture,
  loadKitTexture,
} from './proceduralTextures';

export interface ArticulatedRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  faceMaterial?: THREE.MeshStandardMaterial;
  skinColor?: string;
  eyeGlowColor?: string;
  setExpression?: (
    expression: FaceExpression,
    customPngDataUrl?: string,
    variant?: FaceVariant
  ) => void;
}

const sharedContactShadowTex = createContactShadowTexture();

function addContactShadow(group: THREE.Group, radius = 0.75) {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: sharedContactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  shadow.renderOrder = 1;
  group.add(shadow);
}

// ============================================================================
// HIGH-POLY ROBLOX R15 GEOMETRY HELPERS (Smooth Bevels, Lathes, Zero Lego Studs)
// ============================================================================

const geoCache = new Map<string, THREE.BufferGeometry>();

function createBeveledLimbGeometry(
  width: number,
  height: number,
  depth: number,
  bevel = 0.045,
  taperTop = 1.0,
  normalizeFrontUV = false
): THREE.BufferGeometry {
  const key = `limb_${width}_${height}_${depth}_${bevel}_${taperTop}_${normalizeFrontUV}`;
  const cached = geoCache.get(key);
  if (cached) return cached;

  let geo: THREE.BufferGeometry;
  if (bevel <= 0.001) {
    geo = new THREE.BoxGeometry(width, height, depth);
  } else {
    const iw = Math.max(0.05, width - bevel * 2);
    const id = Math.max(0.05, depth - bevel * 2);
    const r = Math.min(bevel, iw * 0.35, id * 0.35);

    const shape = new THREE.Shape();
    const hw = iw / 2;
    const hd = id / 2;
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

    const extrudeH = Math.max(0.04, height - bevel * 2);
    geo = new THREE.ExtrudeGeometry(shape, {
      depth: extrudeH,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 2,
      bevelSize: bevel,
      bevelThickness: bevel,
      curveSegments: 8,
    });

    // Rotate so extrusion axis (+Z) becomes vertical (+Y), centered at origin
    geo.rotateX(-Math.PI / 2);
    geo.center();
  }

  const pos = geo.attributes.position;
  if (taperTop !== 1.0) {
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + height / 2) / height, 0, 1);
      const factor = THREE.MathUtils.lerp(1.0, taperTop, t);
      pos.setX(i, pos.getX(i) * factor);
      pos.setZ(i, pos.getZ(i) * factor);
    }
    geo.computeVertexNormals();
  }

  if (normalizeFrontUV) {
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = THREE.MathUtils.clamp((x + width * 0.48) / (width * 0.96), 0.01, 0.99);
      const v = THREE.MathUtils.clamp((y + height * 0.48) / (height * 0.96), 0.01, 0.99);
      uv.setXY(i, u, v);
    }
    uv.needsUpdate = true;
  }

  geoCache.set(key, geo);
  return geo;
}

function getRoundedRobloxHeadGeometry(radius = 0.34, height = 0.62): THREE.BufferGeometry {
  const key = `head_${radius}_${height}`;
  const cached = geoCache.get(key);
  if (cached) return cached;

  // Classic smooth rounded Roblox cylinder-pill head profile
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(radius * 0.55, 0.01),
    new THREE.Vector2(radius * 0.88, 0.05),
    new THREE.Vector2(radius * 0.99, 0.12),
    new THREE.Vector2(radius, 0.22),
    new THREE.Vector2(radius, height - 0.22),
    new THREE.Vector2(radius * 0.98, height - 0.11),
    new THREE.Vector2(radius * 0.82, height - 0.04),
    new THREE.Vector2(radius * 0.45, height - 0.008),
    new THREE.Vector2(0.0, height),
  ];

  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  geoCache.set(key, geo);
  return geo;
}

function getCurvedFaceDecalGeometry(radius = 0.345, height = 0.44): THREE.BufferGeometry {
  const key = `face_decal_${radius}_${height}`;
  const cached = geoCache.get(key);
  if (cached) return cached;

  // Cylinder arc centered cleanly at +Z (theta = 0 in Three.js)
  const geo = new THREE.CylinderGeometry(radius, radius, height, 24, 1, true, -0.62, 1.24);
  geoCache.set(key, geo);
  return geo;
}

function getTaperedHairLockGeometry(radius = 0.085, len = 0.36): THREE.BufferGeometry {
  const key = `hairlock_${radius}_${len}`;
  const cached = geoCache.get(key);
  if (cached) return cached;

  const pts = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(radius * 0.85, len * 0.12),
    new THREE.Vector2(radius, len * 0.38),
    new THREE.Vector2(radius * 0.68, len * 0.72),
    new THREE.Vector2(radius * 0.25, len * 0.94),
    new THREE.Vector2(0.0, len),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geoCache.set(key, geo);
  return geo;
}

function makeHairTube(
  points: [number, number, number][],
  radius: number,
  mat: THREE.Material,
  radialSegs = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geo = new THREE.TubeGeometry(curve, 14, radius, radialSegs, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function getSculptedHairBladeUnitGeometry(arch = 0.48): THREE.BufferGeometry {
  const key = `hair_blade_convex_${arch}`;
  const cached = geoCache.get(key);
  if (cached) return cached;

  const geo = new THREE.CylinderGeometry(0.035, 0.5, 1.0, 8, 6);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp(y, 0, 1);
    const bulge = 1.0 + Math.sin(t * Math.PI) * 0.28;
    pos.setX(i, pos.getX(i) * bulge);
    // Arch outward (+zAxis) through the mid-body so hair locks have thick 3D volume outside the skull
    pos.setZ(i, pos.getZ(i) * (1.0 - t * 0.2) + Math.sin(t * Math.PI) * arch);
  }
  geo.computeVertexNormals();
  geoCache.set(key, geo);
  return geo;
}

function addSculptedHairBlade(
  parent: THREE.Object3D,
  mat: THREE.Material,
  rootPos: [number, number, number],
  tipPos: [number, number, number],
  width = 0.16,
  thickness = 0.085,
  arch = 0.48
): THREE.Mesh {
  const root = new THREE.Vector3(rootPos[0], rootPos[1], rootPos[2]);
  const tip = new THREE.Vector3(tipPos[0], tipPos[1], tipPos[2]);
  const yAxis = tip.clone().sub(root);
  const len = Math.max(0.04, yAxis.length());
  yAxis.normalize();

  const mid = root.clone().add(tip).multiplyScalar(0.5);
  let radial = mid.sub(new THREE.Vector3(0, 0.34, 0));
  if (radial.lengthSq() < 1e-4) radial.set(0, 0, 1);
  radial.normalize();

  let xAxis = new THREE.Vector3().crossVectors(yAxis, radial);
  if (xAxis.lengthSq() < 1e-4) {
    xAxis = new THREE.Vector3().crossVectors(yAxis, new THREE.Vector3(0, 0, 1));
  }
  if (xAxis.lengthSq() < 1e-4) {
    xAxis = new THREE.Vector3(1, 0, 0);
  }
  xAxis.normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();

  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  const mesh = new THREE.Mesh(getSculptedHairBladeUnitGeometry(arch), mat);
  mesh.position.copy(root);
  mesh.quaternion.setFromRotationMatrix(basis);
  mesh.scale.set(width, len, thickness);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function addHeadHairBase(
  head: THREE.Group,
  hairMat: THREE.Material,
  options?: { backTheta?: number; radius?: number }
) {
  const radius = options?.radius ?? 0.38;
  const backTheta = options?.backTheta ?? Math.PI * 0.68;

  // Voluminous top crown dome tilted slightly back so front hairline stays at y >= 0.46 (clear of eyebrows)
  const topCap = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.43),
    hairMat
  );
  topCap.position.set(0, 0.33, -0.01);
  topCap.rotation.x = -0.14;
  topCap.castShadow = true;

  // Full back-and-sides skull hair wrap skipping the +Z face opening [0.14*PI .. 0.86*PI]
  const backShell = new THREE.Mesh(
    new THREE.SphereGeometry(radius + 0.004, 22, 14, Math.PI * 0.86, Math.PI * 1.28, 0, backTheta),
    hairMat
  );
  backShell.position.set(0, 0.33, -0.015);
  backShell.castShadow = true;

  head.add(topCap, backShell);
}

function addOpenHoodShell(
  head: THREE.Group,
  hoodColor: string | number,
  radius = 0.42
) {
  const hoodMat = new THREE.MeshStandardMaterial({
    color: hoodColor,
    roughness: 0.54,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  // Back + side hood shell leaving +Z face opening [0.22*PI .. 0.78*PI] completely open
  const hoodBack = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 16, Math.PI * 0.78, Math.PI * 1.44, 0, Math.PI * 0.72),
    hoodMat
  );
  hoodBack.position.set(0, 0.33, -0.035);
  hoodBack.castShadow = true;

  // Overhead hood visor arch tilted backward so front lip sits high at y=0.59, z=0.28
  const hoodTop = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.44),
    hoodMat
  );
  hoodTop.position.set(0, 0.35, -0.05);
  hoodTop.rotation.x = -0.45;
  hoodTop.castShadow = true;

  // Sculpted open hood rim framing the head cleanly without blocking the face
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.85, 0.062, 12, 26), hoodMat);
  hoodRim.position.set(0, 0.33, 0.19);
  hoodRim.rotation.x = 0.14;

  const hoodNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.94, radius * 1.0, 0.28, 18, 1, true, Math.PI * 0.55, Math.PI * 0.9),
    hoodMat
  );
  hoodNeck.position.set(0, 0.16, -0.04);

  head.add(hoodBack, hoodTop, hoodRim, hoodNeck);
}

function addSculptedSneaker(
  legGroup: THREE.Group,
  soleColor = '#f8fafc',
  upperColor = '#1e293b',
  accentColor = '#38bdf8',
  isDress = false
) {
  const soleMat = new THREE.MeshStandardMaterial({ color: soleColor, roughness: 0.55, metalness: 0.05 });
  const upperMat = new THREE.MeshStandardMaterial({
    color: upperColor,
    roughness: isDress ? 0.28 : 0.45,
    metalness: isDress ? 0.18 : 0.1,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.38, metalness: 0.12 });

  // Chunky midsole + beveled sneaker upper + rounded toe cap + tongue/stripes
  const midsole = new THREE.Mesh(
    createBeveledLimbGeometry(isDress ? 0.4 : 0.43, isDress ? 0.075 : 0.095, isDress ? 0.55 : 0.57, 0.025, 1.0),
    soleMat
  );
  midsole.position.set(0, -0.905, 0.055);
  midsole.castShadow = true;

  const upper = new THREE.Mesh(
    createBeveledLimbGeometry(isDress ? 0.38 : 0.41, isDress ? 0.13 : 0.15, isDress ? 0.49 : 0.5, 0.035, 0.94),
    upperMat
  );
  upper.position.set(0, -0.81, 0.045);
  upper.castShadow = true;

  const toeCap = new THREE.Mesh(
    new THREE.SphereGeometry(isDress ? 0.175 : 0.19, 12, 10),
    isDress ? upperMat : soleMat
  );
  toeCap.scale.set(1.02, 0.52, 0.92);
  toeCap.position.set(0, -0.855, 0.25);

  legGroup.add(midsole, upper, toeCap);

  if (!isDress) {
    const tongue = new THREE.Mesh(createBeveledLimbGeometry(0.21, 0.13, 0.08, 0.02, 1.0), accentMat);
    tongue.position.set(0, -0.73, 0.16);
    tongue.rotation.x = -0.35;
    const laces = new THREE.Mesh(createBeveledLimbGeometry(0.2, 0.04, 0.14, 0.01, 1.0), soleMat);
    laces.position.set(0, -0.76, 0.17);
    legGroup.add(tongue, laces);
  }
}

// ============================================================================
// HIGH-POLY ROBLOX R15 CHARACTER BUILDER
// ============================================================================

export function buildRobloxCharacter(
  config: CharacterConfig,
  expression: FaceExpression,
  maxAnisotropy = 4,
  customPngDataUrl?: string
): ArticulatedRig {
  const root = new THREE.Group();
  const scale = config.heightScale ?? 1;
  root.scale.setScalar(scale);

  addContactShadow(root, 0.65);

  const skinMat = new THREE.MeshStandardMaterial({
    color: config.skinColor,
    roughness: 0.52,
    metalness: 0.03,
  });

  // Always use woven fabric + detailed outfit texture (ZERO Lego studs!)
  const torsoTex = createTorsoEmblemTexture(
    config.torsoColor,
    config.shirtLabel,
    maxAnisotropy,
    config.skinColor
  );
  const torsoMat = new THREE.MeshStandardMaterial({
    map: torsoTex,
    roughness: 0.44,
    metalness: 0.05,
  });

  const patternedSleeveLabels = new Set(['STARS_PJ', 'FAIR_ISLE', 'RIBBED_KNIT', 'PLAID', 'BATHROBE']);
  const sleeveMat =
    config.shirtLabel === 'ARGYLE'
      ? new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.48, metalness: 0.04 })
      : patternedSleeveLabels.has(config.shirtLabel || '')
        ? new THREE.MeshStandardMaterial({ map: torsoTex, roughness: 0.48, metalness: 0.04 })
        : new THREE.MeshStandardMaterial({ color: config.torsoColor, roughness: 0.46, metalness: 0.05 });

  const resolvedPantsStyle =
    config.pantsStyle ??
    (config.shirtLabel === 'STARS_PJ'
      ? 'stars_pj'
      : config.shirtLabel === 'SUIT' || config.shirtLabel === 'TRENCH' || config.shirtLabel === 'LAB_COAT'
        ? 'slacks'
        : config.shirtLabel === 'HOODIE' || config.shirtLabel === 'PLAID' || config.shirtLabel === 'SKATER_V' || config.shirtLabel === 'FAIR_ISLE'
          ? 'jeans'
          : 'plain');

  const legsTex = createLegsTexture(
    config.legsColor,
    resolvedPantsStyle,
    maxAnisotropy,
    config.skinColor
  );
  const legsMat = new THREE.MeshStandardMaterial({
    map: legsTex,
    roughness: 0.65,
    metalness: 0.04,
  });

  const hairTex = createHairStrandTexture(config.hairColor, maxAnisotropy);
  const hairMat = new THREE.MeshStandardMaterial({
    map: hairTex,
    roughness: 0.55,
    metalness: 0.08,
  });

  const activeAccessories = new Set<AccessoryType>(
    [config.accessory, ...(config.extraAccessories ?? [])].filter(
      (a): a is AccessoryType => Boolean(a && a !== 'none')
    )
  );

  const hips = new THREE.Group();
  hips.position.y = 0.95;
  hips.userData.baseY = 0.95;
  root.add(hips);

  // Pelvis waist connector so hip rotations never show hollow seams
  const pelvis = new THREE.Mesh(createBeveledLimbGeometry(0.84, 0.18, 0.44, 0.04, 1.0, true), legsMat);
  pelvis.position.set(0, -0.02, 0);
  pelvis.castShadow = true;
  hips.add(pelvis);

  const isBaggyStreetPants =
    resolvedPantsStyle === 'cargo_jeans' ||
    resolvedPantsStyle === 'baggy_cargo' ||
    resolvedPantsStyle === 'ripped_jeans';

  const shoePalette = (() => {
    switch (config.shoeStyle) {
      case 'white_chunky':
        return { sole: '#f8fafc', upper: '#f1f5f9', accent: '#e2e8f0', isDress: false };
      case 'black_white':
        return { sole: '#f8fafc', upper: '#18181b', accent: '#f8fafc', isDress: false };
      case 'green_white':
        return { sole: '#f8fafc', upper: '#15803d', accent: '#f8fafc', isDress: false };
      case 'red_white':
        return { sole: '#f8fafc', upper: '#dc2626', accent: '#f8fafc', isDress: false };
      case 'dress':
        return { sole: '#f8fafc', upper: '#09090b', accent: '#18181b', isDress: true };
      default:
        return { sole: '#f8fafc', upper: '#18181b', accent: config.torsoColor, isDress: false };
    }
  })();

  // Sculpted R15 Legs (Upper thigh + lower shin + optional baggy cargo pocket + detailed sneaker)
  const buildLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.21, 0, 0);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), legsMat);
    hipCap.scale.set(1.0, 0.85, 1.0);
    hipCap.position.set(0, -0.04, 0);

    const thigh = new THREE.Mesh(
      createBeveledLimbGeometry(
        isBaggyStreetPants ? 0.4 : 0.38,
        0.46,
        isBaggyStreetPants ? 0.44 : 0.42,
        0.05,
        1.05,
        true
      ),
      legsMat
    );
    thigh.position.y = -0.24;
    thigh.castShadow = true;
    thigh.receiveShadow = true;

    const shin = new THREE.Mesh(
      createBeveledLimbGeometry(
        isBaggyStreetPants ? 0.42 : 0.36,
        0.46,
        isBaggyStreetPants ? 0.45 : 0.4,
        0.05,
        isBaggyStreetPants ? 0.94 : 1.03,
        true
      ),
      legsMat
    );
    shin.position.y = -0.62;
    shin.castShadow = true;
    shin.receiveShadow = true;

    leg.add(hipCap, thigh, shin);

    if (resolvedPantsStyle === 'cargo_jeans' || resolvedPantsStyle === 'baggy_cargo') {
      const pocketColor = new THREE.Color(config.legsColor).offsetHSL(0, 0, -0.04);
      const pocketMat = new THREE.MeshStandardMaterial({
        color: pocketColor,
        roughness: 0.7,
        metalness: 0.04,
      });
      const cargoPocket = new THREE.Mesh(createBeveledLimbGeometry(0.08, 0.23, 0.24, 0.018, 1.0), pocketMat);
      cargoPocket.position.set(side * 0.21, -0.46, 0.01);
      cargoPocket.castShadow = true;
      const pocketFlap = new THREE.Mesh(createBeveledLimbGeometry(0.09, 0.065, 0.25, 0.012, 1.0), pocketMat);
      pocketFlap.position.set(side * 0.215, -0.355, 0.01);
      leg.add(cargoPocket, pocketFlap);
    }

    addSculptedSneaker(
      leg,
      shoePalette.sole,
      shoePalette.upper,
      shoePalette.accent,
      shoePalette.isDress
    );
    return leg;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg, rightLeg);

  // Sculpted Athletic R15 Torso + 3D Collar/Belt/Coat Detail
  const torso = new THREE.Group();
  torso.position.y = 0;
  const torsoMesh = new THREE.Mesh(
    createBeveledLimbGeometry(0.9, 0.94, 0.48, 0.055, 1.06, true),
    torsoMat
  );
  torsoMesh.position.y = 0.47;
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // 3D Neck + Shirt Collar Ring
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.14, 16), skinMat);
  neck.position.set(0, 0.96, 0);
  const collarColor =
    config.shirtLabel === 'SUIT' || config.shirtLabel === 'ROYAL' || config.shirtLabel === 'ZIP_HOODIE'
      ? '#f8fafc'
      : config.torsoColor;
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, config.shirtLabel === 'CROP_STAR' ? 0.025 : 0.042, 10, 20),
    new THREE.MeshStandardMaterial({
      color: collarColor,
      roughness: 0.45,
    })
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.set(0, 0.93, 0);
  torso.add(neck, collarRing);

  // Sculpted Belt & Metallic Buckle (omitted on untucked tees/hoodies & ripped jeans which draw their own crisp brown belt)
  const untuckedTop =
    config.shirtLabel === 'HOODIE' ||
    config.shirtLabel === 'GRUNGE_HOODIE' ||
    config.shirtLabel === 'ZIP_HOODIE' ||
    config.shirtLabel === 'WHITE_HOODIE' ||
    config.shirtLabel === 'STAR_TEE' ||
    config.shirtLabel === 'GRUNGE_TEE' ||
    resolvedPantsStyle === 'ripped_jeans';

  if (!untuckedTop) {
    const isCropBelt = config.shirtLabel === 'CROP_STAR';
    const beltMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.32, metalness: 0.42 });
    const belt = new THREE.Mesh(
      createBeveledLimbGeometry(0.91, isCropBelt ? 0.075 : 0.1, 0.5, 0.02, 1.0),
      beltMat
    );
    belt.position.y = isCropBelt ? 0.05 : 0.07;
    const buckle = new THREE.Mesh(
      createBeveledLimbGeometry(0.15, isCropBelt ? 0.085 : 0.11, 0.06, 0.015, 1.0),
      new THREE.MeshStandardMaterial({
        color: isCropBelt ? '#e2e8f0' : '#facc15',
        roughness: 0.22,
        metalness: 0.85,
      })
    );
    buckle.position.set(0, isCropBelt ? 0.05 : 0.07, 0.25);
    torso.add(belt, buckle);
  }

  // Layered 3D Clothing Geometry based on shirtLabel / hairStyle
  if (
    config.shirtLabel === 'SUIT' ||
    config.shirtLabel === 'TRENCH' ||
    config.shirtLabel === 'ROYAL' ||
    config.shirtLabel === 'LAB_COAT' ||
    config.shirtLabel === 'BATHROBE'
  ) {
    const lapelMat = new THREE.MeshStandardMaterial({
      color:
        config.shirtLabel === 'ROYAL'
          ? '#facc15'
          : config.shirtLabel === 'LAB_COAT'
            ? '#e2e8f0'
            : config.shirtLabel === 'BATHROBE'
              ? '#f1f5f9'
              : '#18181b',
      roughness: 0.35,
      metalness: config.shirtLabel === 'ROYAL' ? 0.65 : 0.08,
    });
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(createBeveledLimbGeometry(0.14, 0.48, 0.08, 0.02, 0.8), lapelMat);
      lapel.position.set(side * 0.16, 0.68, 0.24);
      lapel.rotation.z = side * -0.22;
      torso.add(lapel);
    }
    if (
      config.shirtLabel === 'TRENCH' ||
      config.shirtLabel === 'ROYAL' ||
      config.shirtLabel === 'LAB_COAT' ||
      config.shirtLabel === 'BATHROBE'
    ) {
      // Flared open-front coat/robe skirt panels
      const coatBack = new THREE.Mesh(createBeveledLimbGeometry(0.96, 0.42, 0.14, 0.03, 0.96), sleeveMat);
      coatBack.position.set(0, -0.14, -0.2);
      coatBack.castShadow = true;
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(createBeveledLimbGeometry(0.34, 0.42, 0.38, 0.03, 0.95), sleeveMat);
        panel.position.set(side * 0.31, -0.14, 0.03);
        panel.castShadow = true;
        torso.add(panel);
      }
      torso.add(coatBack);
    }
  } else if (config.shirtLabel === 'VARSITY') {
    // Contrasting white raglan trim + waist ribbing
    const trimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
    const waistTrim = new THREE.Mesh(createBeveledLimbGeometry(0.93, 0.09, 0.51, 0.02, 1.0), trimMat);
    waistTrim.position.y = 0.04;
    torso.add(waistTrim);
  } else if (config.shirtLabel === 'OVERALLS') {
    const buttonMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.75 });
    for (const side of [-1, 1]) {
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10), buttonMat);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(side * 0.2, 0.64, 0.25);
      torso.add(btn);
    }
  }

  const isHoodieTorso =
    config.hairStyle === 'hoodie' ||
    config.shirtLabel === 'HOODIE' ||
    config.shirtLabel === 'GRUNGE_HOODIE' ||
    config.shirtLabel === 'ZIP_HOODIE' ||
    config.shirtLabel === 'WHITE_HOODIE';

  if (
    isHoodieTorso &&
    config.hairStyle !== 'hoodie' &&
    config.hairStyle !== 'hood_up_mask'
  ) {
    // Sculpted resting hood folded behind the neck & upper shoulders
    const hoodMat = new THREE.MeshStandardMaterial({
      color: config.torsoColor,
      roughness: 0.52,
      metalness: 0.04,
    });
    const hoodDown = new THREE.Mesh(
      createBeveledLimbGeometry(0.68, 0.24, 0.28, 0.06, 0.92),
      hoodMat
    );
    hoodDown.position.set(0, 0.88, -0.24);
    hoodDown.rotation.x = 0.28;
    hoodDown.castShadow = true;
    const hoodCollarWrap = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.065, 10, 20), hoodMat);
    hoodCollarWrap.rotation.x = Math.PI / 2 + 0.18;
    hoodCollarWrap.position.set(0, 0.94, -0.04);
    torso.add(hoodDown, hoodCollarWrap);
  }

  if (
    config.hairStyle === 'hoodie' ||
    config.shirtLabel === 'HOODIE' ||
    config.shirtLabel === 'GRUNGE_HOODIE'
  ) {
    // Chest hoodie drawstrings
    const cordMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 });
    for (const side of [-1, 1]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.34, 8), cordMat);
      cord.position.set(side * 0.12, 0.72, 0.26);
      cord.rotation.z = side * 0.06;
      torso.add(cord);
    }
  }

  hips.add(torso);

  const armMarkMat =
    config.armMark && config.armMark !== 'none'
      ? new THREE.MeshStandardMaterial({
          map: createArmTexture(config.skinColor, config.armMark, maxAnisotropy),
          roughness: 0.5,
          metalness: 0.03,
        })
      : skinMat;

  const resolvedSleeveStyle =
    config.sleeveStyle ??
    (config.shirtLabel === 'STAR_TEE' ||
    config.shirtLabel === 'GRUNGE_TEE' ||
    config.shirtLabel === 'CROP_STAR'
      ? 'short'
      : config.shirtLabel === 'HOODIE' ||
          config.shirtLabel === 'GRUNGE_HOODIE' ||
          config.shirtLabel === 'ZIP_HOODIE' ||
          config.shirtLabel === 'WHITE_HOODIE'
        ? 'hoodie_zip'
        : 'long');

  const gloveMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.62, metalness: 0.05 });

  // Crisp Blocky Roblox Arms (Zero corner radius, flat shoulder top, flat boxy hands)
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.655, 0.91, 0);

    const upperBaseMat =
      config.shirtLabel === 'VARSITY'
        ? new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 })
        : resolvedSleeveStyle === 'sleeveless'
          ? skinMat
          : sleeveMat;

    if (resolvedSleeveStyle === 'short') {
      const topSleeve = new THREE.Mesh(
        createBeveledLimbGeometry(0.37, 0.3, 0.39, 0, 1.0),
        sleeveMat
      );
      topSleeve.position.y = -0.12;
      topSleeve.castShadow = true;
      const bareUpper = new THREE.Mesh(
        createBeveledLimbGeometry(0.34, 0.24, 0.36, 0, 1.0),
        skinMat
      );
      bareUpper.position.y = -0.39;
      bareUpper.castShadow = true;
      arm.add(topSleeve, bareUpper);
    } else if (resolvedSleeveStyle === 'sleeveless') {
      const bareUpper = new THREE.Mesh(
        createBeveledLimbGeometry(0.34, 0.54, 0.36, 0, 1.0),
        skinMat
      );
      bareUpper.position.y = -0.24;
      bareUpper.castShadow = true;
      arm.add(bareUpper);
    } else if (resolvedSleeveStyle === 'hoodie_zip') {
      const hoodieSleeve = new THREE.Mesh(
        createBeveledLimbGeometry(0.37, 0.65, 0.39, 0, 1.0),
        sleeveMat
      );
      hoodieSleeve.position.y = -0.295;
      hoodieSleeve.castShadow = true;
      const ribCuffColor =
        config.shirtLabel === 'WHITE_HOODIE' ? '#18181b' : config.torsoColor;
      const ribCuff = new THREE.Mesh(
        createBeveledLimbGeometry(0.355, 0.1, 0.375, 0, 1.0),
        new THREE.MeshStandardMaterial({ color: ribCuffColor, roughness: 0.55 })
      );
      ribCuff.position.y = -0.67;
      ribCuff.castShadow = true;
      arm.add(hoodieSleeve, ribCuff);
    } else {
      const upper = new THREE.Mesh(
        createBeveledLimbGeometry(0.36, 0.64, 0.38, 0, 1.0),
        upperBaseMat
      );
      upper.position.y = -0.29;
      upper.castShadow = true;
      const cuff = new THREE.Mesh(
        createBeveledLimbGeometry(0.35, 0.08, 0.37, 0, 1.0),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
      );
      cuff.position.y = -0.65;
      cuff.castShadow = true;
      arm.add(upper, cuff);
    }

    if (resolvedSleeveStyle === 'short' || resolvedSleeveStyle === 'sleeveless') {
      const forearm = new THREE.Mesh(
        createBeveledLimbGeometry(0.34, 0.22, 0.36, 0, 1.0),
        side === 1 ? armMarkMat : skinMat
      );
      forearm.position.y = -0.62;
      forearm.castShadow = true;
      const hand = new THREE.Mesh(
        createBeveledLimbGeometry(0.34, 0.16, 0.36, 0, 1.0),
        skinMat
      );
      hand.position.y = -0.81;
      hand.castShadow = true;
      arm.add(forearm, hand);
    } else if (resolvedSleeveStyle === 'hoodie_zip') {
      const hand = new THREE.Mesh(
        createBeveledLimbGeometry(0.34, 0.17, 0.36, 0, 1.0),
        side === 1 ? armMarkMat : skinMat
      );
      hand.position.y = -0.805;
      hand.castShadow = true;
      arm.add(hand);
    } else {
      const forearm = new THREE.Mesh(
        createBeveledLimbGeometry(0.34, 0.08, 0.36, 0, 1.0),
        side === 1 ? armMarkMat : skinMat
      );
      forearm.position.y = -0.73;
      forearm.castShadow = true;
      const hand = new THREE.Mesh(
        createBeveledLimbGeometry(0.34, 0.12, 0.36, 0, 1.0),
        skinMat
      );
      hand.position.y = -0.83;
      hand.castShadow = true;
      arm.add(forearm, hand);
    }

    if (activeAccessories.has('fingerless_gloves')) {
      const wristBand = new THREE.Mesh(
        createBeveledLimbGeometry(0.352, 0.09, 0.372, 0, 1.0),
        gloveMat
      );
      wristBand.position.y = -0.735;
      const palmWrap = new THREE.Mesh(
        createBeveledLimbGeometry(0.352, 0.08, 0.372, 0, 1.0),
        gloveMat
      );
      palmWrap.position.y = -0.81;
      arm.add(wristBand, palmWrap);
    }

    return arm;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torso.add(leftArm, rightArm);

  // Sculpted Body & Handheld Accessories (supports multi-accessory sets)
  if (activeAccessories.has('flashlight')) {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.25, metalness: 0.8 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fef08a',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const flash = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.34, 14), bodyMat);
    flash.rotation.x = Math.PI / 2;
    flash.position.set(0, -0.86, 0.24);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 14), bulbMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, -0.86, 0.42);
    const beamGeo = new THREE.ConeGeometry(0.65, 2.8, 16, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#fef9c3',
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, -0.86, 1.82);
    rightArm.add(flash, lens, beam);
  }
  if (activeAccessories.has('backpack')) {
    const packMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 });
    const pack = new THREE.Mesh(createBeveledLimbGeometry(0.66, 0.74, 0.32, 0.06, 0.95), packMat);
    pack.position.set(0, 0.5, -0.39);
    pack.castShadow = true;
    const pocket = new THREE.Mesh(createBeveledLimbGeometry(0.46, 0.32, 0.14, 0.04, 1.0), packMat);
    pocket.position.set(0, 0.34, -0.54);
    const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.04), trimMat);
    zipper.position.set(0, 0.45, -0.61);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(createBeveledLimbGeometry(0.1, 0.68, 0.52, 0.02, 1.0), packMat);
      strap.position.set(side * 0.24, 0.54, -0.02);
      torso.add(strap);
    }
    torso.add(pack, pocket, zipper);
  }
  if (activeAccessories.has('keycard')) {
    const lanyardMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.5 });
    const cardMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2, metalness: 0.25 });
    const card = new THREE.Mesh(createBeveledLimbGeometry(0.18, 0.24, 0.03, 0.01, 1.0), cardMat);
    card.position.set(0.24, 0.55, 0.26);
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.05, 0.035),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.4 })
    );
    badge.position.set(0.24, 0.61, 0.265);
    const strap = makeHairTube(
      [
        [-0.14, 0.92, 0.15],
        [0.12, 0.72, 0.25],
        [0.24, 0.65, 0.26],
      ],
      0.018,
      lanyardMat
    );
    torso.add(card, badge, strap);
  }
  if (activeAccessories.has('wings')) {
    const featherMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.55,
      metalness: 0.1,
    });
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.22, 0.74, -0.25);
      wing.rotation.y = side * -0.38;
      for (let i = 0; i < 6; i++) {
        const len = 0.88 - i * 0.1;
        const blade = new THREE.Mesh(createBeveledLimbGeometry(len, 0.17, 0.06, 0.02, 0.88), featherMat);
        blade.position.set(side * (len * 0.52), 0.24 - i * 0.14, -i * 0.01);
        blade.rotation.z = side * (0.38 - i * 0.12);
        blade.castShadow = true;
        wing.add(blade);
      }
      torso.add(wing);
    }
  }
  if (activeAccessories.has('sign_noob')) {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.75 });
    const signTex = createShopSignTexture('NOOB ->', '#f8fafc', '#18181b', maxAnisotropy);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.85, 10), poleMat);
    pole.position.set(0, -0.25, 0.28);
    const board = new THREE.Mesh(
      createBeveledLimbGeometry(0.98, 0.44, 0.08, 0.02, 1.0, true),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
    );
    board.position.set(0, 0.68, 0.28);
    board.castShadow = true;
    rightArm.add(pole, board);
  }
  if (activeAccessories.has('scarf')) {
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.72 });
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.11, 12, 24), scarfMat);
    wrap.rotation.x = Math.PI / 2;
    wrap.scale.set(1.18, 1.0, 0.95);
    wrap.position.set(0, 0.96, 0);
    wrap.castShadow = true;
    const tail = makeHairTube(
      [
        [0.18, 0.92, 0.24],
        [0.22, 0.66, 0.29],
        [0.25, 0.42, 0.28],
      ],
      0.085,
      scarfMat
    );
    torso.add(wrap, tail);
  }
  if (activeAccessories.has('clipboard')) {
    const boardMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 });
    const paperMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 });
    const board = new THREE.Mesh(createBeveledLimbGeometry(0.38, 0.5, 0.04, 0.01, 1.0), boardMat);
    board.position.set(0, -0.82, 0.24);
    board.rotation.x = -0.38;
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.02), paperMat);
    paper.position.set(0, -0.82, 0.265);
    paper.rotation.x = -0.38;
    const clip = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.06, 0.04),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.2 })
    );
    clip.position.set(0, -0.62, 0.34);
    clip.rotation.x = -0.38;
    rightArm.add(board, paper, clip);
  }
  if (activeAccessories.has('shoulder_pet')) {
    const petGroup = new THREE.Group();
    petGroup.position.set(-0.56, 1.08, 0.02);
    const petMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.2 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), petMat);
    body.scale.set(1.0, 0.9, 1.15);
    body.castShadow = true;
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 8), petMat);
    earL.position.set(-0.09, 0.14, -0.02);
    earL.rotation.z = 0.28;
    const earR = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 8), petMat);
    earR.position.set(0.09, 0.14, -0.02);
    earR.rotation.z = -0.28;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eyeL.position.set(-0.06, 0.03, 0.16);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eyeR.position.set(0.06, 0.03, 0.16);
    petGroup.add(body, earL, earR, eyeL, eyeR);
    torso.add(petGroup);
  }
  if (activeAccessories.has('katana_back')) {
    const scabbardMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.25, metalness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.2, metalness: 0.85 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 });
    const katana = new THREE.Group();
    katana.position.set(0, 0.56, -0.29);
    katana.rotation.z = -0.68;
    const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 1.32, 10), scabbardMat);
    sheath.castShadow = true;
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.03, 12), goldMat);
    guard.position.y = 0.42;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.34, 10), wrapMat);
    hilt.position.y = 0.6;
    katana.add(sheath, guard, hilt);
    torso.add(katana);
  }
  if (activeAccessories.has('gold_chain')) {
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.18, metalness: 0.92 });
    const gemMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.7,
      roughness: 0.1,
      metalness: 0.3,
    });
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 10, 22), goldMat);
    chain.rotation.x = Math.PI / 2 + 0.32;
    chain.position.set(0, 0.82, 0.11);
    const medallion = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
    medallion.scale.set(1.0, 1.15, 0.45);
    medallion.position.set(0, 0.63, 0.29);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), gemMat);
    gem.position.set(0, 0.63, 0.32);
    torso.add(chain, medallion, gem);
  }
  if (activeAccessories.has('cross_chain')) {
    const silverMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.92 });
    const chain = makeHairTube(
      [
        [-0.17, 0.92, 0.08],
        [-0.12, 0.77, 0.26],
        [0, 0.69, 0.27],
        [0.12, 0.77, 0.26],
        [0.17, 0.92, 0.08],
      ],
      0.015,
      silverMat,
      8
    );
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.025), silverMat);
    crossV.position.set(0, 0.59, 0.275);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.034, 0.025), silverMat);
    crossH.position.set(0, 0.63, 0.275);
    torso.add(chain, crossV, crossH);
  }
  if (activeAccessories.has('crossbody_bag')) {
    const bagMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55, metalness: 0.15 });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.85 });
    const strapFront = makeHairTube(
      [
        [-0.24, 0.93, 0.04],
        [0.02, 0.56, 0.265],
        [0.34, 0.16, 0.18],
        [0.45, 0.05, 0.02],
      ],
      0.028,
      bagMat,
      8
    );
    const strapBack = makeHairTube(
      [
        [-0.24, 0.93, -0.06],
        [0.04, 0.56, -0.26],
        [0.34, 0.16, -0.18],
        [0.45, 0.05, -0.02],
      ],
      0.028,
      bagMat,
      8
    );
    const bagBody = new THREE.Mesh(createBeveledLimbGeometry(0.14, 0.24, 0.26, 0.025, 1.0), bagMat);
    bagBody.position.set(0.49, 0.02, 0.01);
    bagBody.castShadow = true;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.05), metalMat);
    clasp.position.set(0.56, 0.06, 0.01);
    torso.add(strapFront, strapBack, bagBody, clasp);
  }
  if (activeAccessories.has('wallet_chain')) {
    const silverMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.22, metalness: 0.92 });
    const chain = makeHairTube(
      [
        [-0.3, 0.1, 0.23],
        [-0.44, -0.08, 0.14],
        [-0.45, -0.07, -0.08],
        [-0.3, 0.08, -0.22],
      ],
      0.016,
      silverMat,
      8
    );
    hips.add(chain);
  }
  if (activeAccessories.has('cape')) {
    const capeMat = new THREE.MeshStandardMaterial({
      color: config.torsoColor === '#18181b' ? '#7f1d1d' : '#991b1b',
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    const cape = new THREE.Mesh(createBeveledLimbGeometry(0.96, 1.38, 0.06, 0.02, 0.72), capeMat);
    cape.position.set(0, 0.25, -0.34);
    cape.rotation.x = 0.12;
    cape.castShadow = true;
    const claspMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.85, roughness: 0.2 });
    for (const side of [-1, 1]) {
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), claspMat);
      clasp.position.set(side * 0.28, 0.89, 0.22);
      torso.add(clasp);
    }
    torso.add(cape);
  }

  // Smooth Rounded Roblox R15 Head + Curved Transparent Face Decal (ZERO Lego top stud!)
  const head = new THREE.Group();
  head.position.set(0, 1.0, 0);

  const headMesh = new THREE.Mesh(getRoundedRobloxHeadGeometry(0.34, 0.62), skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  head.add(headMesh);

  const faceTex = createFaceAtlasTexture(
    expression,
    config.skinColor,
    '#ef4444',
    maxAnisotropy,
    customPngDataUrl,
    true
  );
  const faceMaterial = new THREE.MeshStandardMaterial({
    map: faceTex,
    transparent: true,
    alphaTest: 0.04,
    roughness: 0.35,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const faceDecal = new THREE.Mesh(getCurvedFaceDecalGeometry(0.345, 0.44), faceMaterial);
  faceDecal.position.y = 0.31;
  head.add(faceDecal);

  // Sculpted Hair / Headgear Styles (Layered Curves, Sculpted Blades, Open Hoods)
  if (config.hairStyle === 'hoodie') {
    addOpenHoodShell(head, config.torsoColor, 0.415);
  } else if (config.hairStyle === 'long_hair') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.68, radius: 0.37 });
    for (let i = -3; i <= 3; i++) {
      const sx = i * 0.1;
      const sz = -0.32 + Math.abs(i) * 0.05;
      head.add(
        makeHairTube(
          [
            [sx * 0.85, 0.55, sz * 0.6],
            [sx, 0.28, sz - 0.04],
            [sx * 1.12, -0.1, sz],
            [sx * 1.18, -0.38, sz + 0.06],
          ],
          0.095,
          hairMat
        )
      );
    }
    for (const side of [-1, 1]) {
      head.add(
        makeHairTube(
          [
            [side * 0.05, 0.58, 0.25],
            [side * 0.25, 0.52, 0.26],
            [side * 0.36, 0.26, 0.16],
            [side * 0.35, -0.14, 0.08],
          ],
          0.072,
          hairMat
        )
      );
    }
  } else if (config.hairStyle === 'short_spiky') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.66, radius: 0.378 });
    const blades: [[number, number, number], [number, number, number], number, number][] = [
      // Crown-to-forehead bridge
      [[-0.11, 0.68, 0.02], [-0.22, 0.55, 0.27], 0.19, 0.09],
      [[0.0, 0.69, 0.0], [0.0, 0.56, 0.34], 0.21, 0.095],
      [[0.11, 0.68, 0.02], [0.22, 0.55, 0.27], 0.19, 0.09],
      // Full forehead fringe cleanly outside head (y >= 0.43, r >= 0.37)
      [[-0.24, 0.54, 0.26], [-0.30, 0.435, 0.25], 0.16, 0.085],
      [[-0.13, 0.55, 0.33], [-0.18, 0.435, 0.34], 0.16, 0.085],
      [[-0.02, 0.56, 0.35], [-0.05, 0.43, 0.38], 0.15, 0.082],
      [[0.06, 0.56, 0.35], [0.10, 0.435, 0.37], 0.15, 0.082],
      [[0.17, 0.55, 0.32], [0.23, 0.435, 0.32], 0.16, 0.085],
      // Compact crown spikes
      [[-0.14, 0.65, 0.04], [-0.27, 0.74, 0.12], 0.17, 0.085],
      [[0.0, 0.68, 0.0], [0.01, 0.77, 0.09], 0.18, 0.09],
      [[0.14, 0.65, 0.04], [0.27, 0.74, 0.12], 0.17, 0.085],
      [[0.0, 0.66, -0.10], [0.0, 0.72, -0.29], 0.18, 0.09],
      // Side framing tufts
      [[-0.31, 0.52, 0.06], [-0.43, 0.33, 0.06], 0.16, 0.085],
      [[0.31, 0.52, 0.06], [0.43, 0.33, 0.06], 0.16, 0.085],
      // Back tufts
      [[-0.20, 0.55, -0.29], [-0.24, 0.30, -0.39], 0.18, 0.09],
      [[0.0, 0.56, -0.30], [0.0, 0.30, -0.41], 0.19, 0.09],
      [[0.20, 0.55, -0.29], [0.24, 0.30, -0.39], 0.18, 0.09],
    ];
    for (const [r, t, w, th] of blades) {
      addSculptedHairBlade(head, hairMat, r, t, w, th);
    }
  } else if (config.hairStyle === 'cap') {
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.375, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.45),
      hairMat
    );
    crown.position.set(0, 0.41, 0);
    crown.castShadow = true;
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), hairMat);
    button.position.set(0, 0.79, 0);
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.44, 0.045, 18, 1, false, -0.85, 1.7),
      hairMat
    );
    brim.position.set(0, 0.49, 0.17);
    brim.rotation.x = 0.08;
    brim.castShadow = true;
    head.add(crown, button, brim);
  } else if (config.hairStyle === 'bob') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.68, radius: 0.37 });
    for (let i = -3; i <= 3; i++) {
      const sx = i * 0.105;
      const sz = -0.32 + Math.abs(i) * 0.07;
      head.add(
        makeHairTube(
          [
            [sx * 0.85, 0.52, sz * 0.65],
            [sx * 1.04, 0.25, sz],
            [sx * 0.96, 0.04, sz + 0.06],
          ],
          0.095,
          hairMat
        )
      );
    }
    head.add(
      makeHairTube(
        [
          [-0.28, 0.52, 0.2],
          [0, 0.51, 0.35],
          [0.28, 0.52, 0.2],
        ],
        0.068,
        hairMat
      )
    );
  } else if (config.hairStyle === 'bacon_hair') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.64, radius: 0.365 });
    for (let i = -2; i <= 2; i++) {
      const sx = i * 0.125;
      head.add(
        makeHairTube(
          [
            [sx * 0.85, 0.55, -0.25],
            [sx * 0.95, 0.68, 0.05],
            [sx * 1.05, 0.56, 0.32],
            [sx * 1.1, 0.46, 0.37],
          ],
          0.072,
          hairMat
        )
      );
    }
    for (const side of [-1, 1]) {
      head.add(
        makeHairTube(
          [
            [side * 0.26, 0.52, -0.22],
            [side * 0.39, 0.34, -0.08],
            [side * 0.37, 0.14, 0.1],
          ],
          0.07,
          hairMat
        )
      );
    }
  } else if (config.hairStyle === 'pigtails') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.64, radius: 0.365 });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.45 });
    for (const side of [-1, 1]) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.03, 8, 16), bandMat);
      tie.position.set(side * 0.37, 0.46, -0.04);
      tie.rotation.y = Math.PI / 2;
      head.add(tie);
      head.add(
        makeHairTube(
          [
            [side * 0.38, 0.46, -0.04],
            [side * 0.49, 0.28, -0.06],
            [side * 0.52, 0.04, -0.03],
            [side * 0.46, -0.14, 0.02],
          ],
          0.09,
          hairMat
        )
      );
    }
    head.add(
      makeHairTube(
        [
          [-0.26, 0.52, 0.22],
          [0, 0.53, 0.34],
          [0.26, 0.52, 0.22],
        ],
        0.068,
        hairMat
      )
    );
  } else if (config.hairStyle === 'fedora') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.045, 24), hairMat);
    brim.scale.set(1.0, 1.0, 1.12);
    brim.position.set(0, 0.56, 0.02);
    brim.rotation.x = 0.06;
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.34, 20), hairMat);
    crown.scale.set(0.95, 1.0, 1.08);
    crown.position.set(0, 0.74, 0);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.365, 0.365, 0.065, 20),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.45 })
    );
    band.scale.set(0.95, 1.0, 1.08);
    band.position.set(0, 0.61, 0);
    head.add(brim, crown, band);
  } else if (config.hairStyle === 'top_hat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.56, 0.05, 24), hairMat);
    brim.position.set(0, 0.57, 0);
    brim.castShadow = true;
    const tall = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.31, 0.5, 22), hairMat);
    tall.position.set(0, 0.83, 0);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.325, 0.32, 0.07, 22),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.75 })
    );
    band.position.set(0, 0.63, 0);
    head.add(brim, tall, band);
  } else if (config.hairStyle === 'horned_helmet') {
    const helmMat = new THREE.MeshStandardMaterial({
      color: config.hairColor,
      roughness: 0.3,
      metalness: 0.75,
    });
    const hornMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35, metalness: 0.15 });
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.385, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.45),
      helmMat
    );
    helm.position.set(0, 0.42, 0);
    helm.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.038, 10, 24), helmMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.46, 0);
    head.add(helm, rim);
    for (const side of [-1, 1]) {
      head.add(
        makeHairTube(
          [
            [side * 0.33, 0.5, 0.0],
            [side * 0.52, 0.64, 0.06],
            [side * 0.48, 0.88, 0.14],
          ],
          0.055,
          hornMat
        )
      );
    }
  } else if (config.hairStyle === 'antlers') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.365, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
      hairMat
    );
    cap.position.set(0, 0.39, 0);
    head.add(cap);
    for (const side of [-1, 1]) {
      head.add(
        makeHairTube(
          [
            [side * 0.18, 0.58, 0],
            [side * 0.34, 0.82, -0.02],
            [side * 0.44, 1.06, 0.04],
          ],
          0.036,
          hairMat
        ),
        makeHairTube(
          [
            [side * 0.3, 0.76, 0],
            [side * 0.24, 0.94, 0.12],
          ],
          0.026,
          hairMat
        ),
        makeHairTube(
          [
            [side * 0.38, 0.92, 0.02],
            [side * 0.56, 0.98, 0.08],
          ],
          0.024,
          hairMat
        )
      );
    }
  } else if (config.hairStyle === 'snail_hood') {
    addOpenHoodShell(head, config.hairColor, 0.415);
    const shell = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.095, 12, 20),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45 })
    );
    shell.position.set(-0.36, 0.66, -0.06);
    shell.rotation.y = Math.PI / 3;
    head.add(shell);
  } else if (config.hairStyle === 'messy_curls') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.64, radius: 0.365 });
    const curls: [number, number, number, number][] = [
      [0, 0.68, 0.04, 0.16],
      [-0.2, 0.64, 0.12, 0.145],
      [0.2, 0.64, 0.12, 0.145],
      [-0.31, 0.53, 0.04, 0.135],
      [0.31, 0.53, 0.04, 0.135],
      [-0.14, 0.6, 0.23, 0.11],
      [0.12, 0.59, 0.24, 0.11],
      [0, 0.6, -0.22, 0.155],
      [-0.24, 0.54, -0.2, 0.14],
      [0.24, 0.54, -0.2, 0.14],
      [-0.28, 0.36, -0.24, 0.13],
      [0.28, 0.36, -0.24, 0.13],
    ];
    for (const [cx, cy, cz, cr] of curls) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(cr, 12, 10), hairMat);
      curl.position.set(cx, cy, cz);
      curl.castShadow = true;
      head.add(curl);
    }
  } else if (config.hairStyle === 'wolf_cut') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.68, radius: 0.37 });
    for (const side of [-1, 1]) {
      head.add(
        makeHairTube(
          [
            [side * 0.18, 0.56, 0.16],
            [side * 0.36, 0.38, 0.14],
            [side * 0.39, 0.14, 0.04],
          ],
          0.07,
          hairMat
        ),
        makeHairTube(
          [
            [side * 0.18, 0.52, -0.26],
            [side * 0.26, 0.24, -0.36],
            [side * 0.38, 0.02, -0.32],
          ],
          0.085,
          hairMat
        )
      );
      addSculptedHairBlade(
        head,
        hairMat,
        [side * 0.06, 0.59, 0.23],
        [side * 0.21, 0.45, 0.30],
        0.13,
        0.052
      );
    }
    addSculptedHairBlade(head, hairMat, [0, 0.36, -0.31], [0, 0.12, -0.39], 0.16, 0.065);
  } else if (config.hairStyle === 'high_ponytail') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.65, radius: 0.365 });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.4 });
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.035, 10, 18), bandMat);
    tie.position.set(0, 0.58, -0.3);
    tie.rotation.x = 0.7;
    head.add(tie);
    for (const offset of [-0.05, 0, 0.05]) {
      head.add(
        makeHairTube(
          [
            [offset * 0.4, 0.58, -0.3],
            [offset, 0.64, -0.48],
            [offset * 1.4, 0.35, -0.58],
            [offset * 1.8, -0.02, -0.5],
          ],
          0.085,
          hairMat
        )
      );
    }
    head.add(
      makeHairTube(
        [
          [-0.26, 0.52, 0.22],
          [0, 0.53, 0.34],
          [0.26, 0.52, 0.22],
        ],
        0.068,
        hairMat
      )
    );
  } else if (config.hairStyle === 'crown_tiara') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.62, radius: 0.365 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      roughness: 0.18,
      metalness: 0.9,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.8,
      roughness: 0.15,
    });
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 10, 24), goldMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.set(0, 0.62, 0);
    head.add(circlet);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 6), goldMat);
      spike.position.set(Math.sin(ang) * 0.32, 0.72, Math.cos(ang) * 0.32);
      head.add(spike);
      if (i % 2 === 0) {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), gemMat);
        gem.position.set(Math.sin(ang) * 0.35, 0.64, Math.cos(ang) * 0.35);
        head.add(gem);
      }
    }
  } else if (config.hairStyle === 'cyber_headphones') {
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.62, radius: 0.365 });
    const headCurls: [number, number, number, number][] = [
      [0, 0.67, 0.04, 0.145],
      [-0.16, 0.61, 0.2, 0.115],
      [0.02, 0.6, 0.24, 0.105],
      [0.18, 0.6, 0.19, 0.115],
      [-0.24, 0.55, -0.2, 0.13],
      [0.24, 0.55, -0.2, 0.13],
      [0, 0.58, -0.24, 0.15],
    ];
    for (const [cx, cy, cz, cr] of headCurls) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(cr, 10, 8), hairMat);
      curl.position.set(cx, cy, cz);
      curl.castShadow = true;
      head.add(curl);
    }
    const shellMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.25, metalness: 0.75 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.6,
    });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.045, 10, 24, Math.PI), shellMat);
    arch.position.set(0, 0.36, 0);
    head.add(arch);
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 16), shellMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.38, 0.34, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 8, 18), neonMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(side * 0.435, 0.34, 0);
      head.add(cup, ring);
    }
  } else if (config.hairStyle === 'fluffy_black') {
    // Jayden / Kevin / Rex / Dami full tousled Roblox UGC crop (outer crown + thick layered fringe + spiky sides)
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.68, radius: 0.382 });
    const blades: [[number, number, number], [number, number, number], number, number][] = [
      // Tier A: Crown-to-hairline sweeps bridging top dome seamlessly into forehead bangs
      [[-0.13, 0.68, 0.02], [-0.24, 0.55, 0.27], 0.20, 0.095],
      [[0.0, 0.69, 0.0], [0.0, 0.56, 0.35], 0.22, 0.10],
      [[0.13, 0.68, 0.02], [0.24, 0.55, 0.27], 0.20, 0.095],
      // Tier B: Continuous layered forehead fringe (completely outside skull, tips >= y=0.425 above brows)
      [[-0.25, 0.54, 0.27], [-0.32, 0.428, 0.25], 0.17, 0.09],
      [[-0.15, 0.55, 0.33], [-0.20, 0.428, 0.34], 0.17, 0.09],
      [[-0.04, 0.56, 0.36], [-0.07, 0.425, 0.385], 0.15, 0.085],
      [[0.05, 0.56, 0.36], [0.09, 0.428, 0.38], 0.15, 0.085],
      [[0.16, 0.55, 0.33], [0.22, 0.428, 0.33], 0.17, 0.09],
      [[0.26, 0.54, 0.26], [0.33, 0.428, 0.24], 0.17, 0.09],
      // Tousled crown tufts for spiky Roblox silhouette
      [[-0.14, 0.66, 0.04], [-0.28, 0.74, 0.14], 0.17, 0.085],
      [[0.0, 0.68, 0.0], [0.01, 0.78, 0.09], 0.18, 0.09],
      [[0.14, 0.66, 0.04], [0.28, 0.74, 0.14], 0.17, 0.085],
      [[-0.16, 0.65, -0.10], [-0.29, 0.71, -0.26], 0.18, 0.09],
      [[0.0, 0.67, -0.12], [0.0, 0.73, -0.31], 0.19, 0.095],
      [[0.16, 0.65, -0.10], [0.29, 0.71, -0.26], 0.18, 0.09],
      // Flared spiky side layers framing temples & cheeks
      [[-0.28, 0.58, 0.08], [-0.46, 0.48, 0.09], 0.18, 0.095],
      [[0.28, 0.58, 0.08], [0.46, 0.48, 0.09], 0.18, 0.095],
      [[-0.32, 0.49, 0.05], [-0.45, 0.32, 0.06], 0.18, 0.095],
      [[0.32, 0.49, 0.05], [0.45, 0.32, 0.06], 0.18, 0.095],
      [[-0.32, 0.44, -0.08], [-0.43, 0.20, -0.06], 0.18, 0.095],
      [[0.32, 0.44, -0.08], [0.43, 0.20, -0.06], 0.18, 0.095],
      // Layered back hair down the nape
      [[-0.24, 0.56, -0.30], [-0.28, 0.31, -0.41], 0.19, 0.095],
      [[0.0, 0.57, -0.32], [0.0, 0.31, -0.43], 0.20, 0.098],
      [[0.24, 0.56, -0.30], [0.28, 0.31, -0.41], 0.19, 0.095],
      [[-0.14, 0.48, -0.33], [-0.15, 0.20, -0.41], 0.18, 0.09],
      [[0.14, 0.48, -0.33], [0.15, 0.20, -0.41], 0.18, 0.09],
      [[-0.18, 0.36, -0.34], [-0.19, 0.12, -0.40], 0.17, 0.085],
      [[0.0, 0.37, -0.35], [0.0, 0.12, -0.41], 0.18, 0.085],
      [[0.18, 0.36, -0.34], [0.19, 0.12, -0.40], 0.17, 0.085],
    ];
    for (const [r, t, w, th] of blades) {
      addSculptedHairBlade(head, hairMat, r, t, w, th);
    }
  } else if (config.hairStyle === 'dreadlocks') {
    // Dre compact short brown dreadlocks fanned cleanly above eyebrows, on sides, and nape
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.64, radius: 0.375 });
    const dreadArcs: [[number, number, number], [number, number, number], [number, number, number]][] = [
      // Forehead dreads arcing cleanly outside forehead, tips at y >= 0.445
      [[-0.10, 0.65, 0.08], [-0.24, 0.59, 0.27], [-0.29, 0.45, 0.31]],
      [[-0.03, 0.66, 0.10], [-0.10, 0.60, 0.32], [-0.12, 0.445, 0.375]],
      [[0.04, 0.66, 0.10], [0.08, 0.60, 0.32], [0.10, 0.445, 0.375]],
      [[0.11, 0.65, 0.08], [0.23, 0.59, 0.27], [0.28, 0.45, 0.31]],
      // Side dreads
      [[-0.18, 0.63, 0.02], [-0.36, 0.54, 0.09], [-0.41, 0.34, 0.10]],
      [[0.18, 0.63, 0.02], [0.36, 0.54, 0.09], [0.41, 0.34, 0.10]],
      [[-0.18, 0.62, -0.06], [-0.37, 0.51, -0.10], [-0.41, 0.30, -0.11]],
      [[0.18, 0.62, -0.06], [0.37, 0.51, -0.10], [0.41, 0.30, -0.11]],
      // Back dreads
      [[-0.12, 0.62, -0.12], [-0.24, 0.54, -0.31], [-0.27, 0.32, -0.37]],
      [[0.0, 0.63, -0.14], [0.0, 0.55, -0.35], [0.0, 0.31, -0.40]],
      [[0.12, 0.62, -0.12], [0.24, 0.54, -0.31], [0.27, 0.32, -0.37]],
      // Top crown dreads
      [[-0.06, 0.67, -0.02], [-0.14, 0.72, 0.11], [-0.20, 0.59, 0.27]],
      [[0.06, 0.67, -0.02], [0.14, 0.72, 0.11], [0.20, 0.59, 0.27]],
    ];
    for (const [p0, p1, p2] of dreadArcs) {
      head.add(makeHairTube([p0, p1, p2], 0.04, hairMat, 7));
    }
  } else if (config.hairStyle === 'headband_spiky') {
    // Zack bright red headband cleanly above brows + voluminous spiky black hair erupting above & behind
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.66, radius: 0.378 });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.62 });
    const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.088, 24, 1, true), bandMat);
    headband.position.set(0, 0.47, 0);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), bandMat);
    knot.position.set(0, 0.47, -0.375);
    head.add(headband, knot);
    const blades: [[number, number, number], [number, number, number], number, number][] = [
      // Crown-to-headband overhang spikes peeking clearly over top of red band
      [[-0.14, 0.68, 0.03], [-0.25, 0.51, 0.29], 0.18, 0.09],
      [[0.0, 0.69, 0.02], [-0.04, 0.50, 0.37], 0.19, 0.095],
      [[0.08, 0.69, 0.02], [0.12, 0.50, 0.36], 0.18, 0.09],
      [[0.18, 0.67, 0.02], [0.27, 0.51, 0.28], 0.18, 0.09],
      // Crown spikes
      [[-0.15, 0.65, 0.02], [-0.28, 0.75, 0.10], 0.17, 0.088],
      [[0.0, 0.68, 0.0], [0.0, 0.78, 0.08], 0.18, 0.092],
      [[0.15, 0.65, 0.02], [0.28, 0.75, 0.10], 0.17, 0.088],
      [[-0.15, 0.64, -0.10], [-0.28, 0.71, -0.25], 0.18, 0.09],
      [[0.15, 0.64, -0.10], [0.28, 0.71, -0.25], 0.18, 0.09],
      // Flared sides & back hair
      [[-0.31, 0.52, 0.04], [-0.43, 0.32, 0.05], 0.17, 0.088],
      [[0.31, 0.52, 0.04], [0.43, 0.32, 0.05], 0.17, 0.088],
      [[-0.20, 0.55, -0.29], [-0.24, 0.29, -0.40], 0.18, 0.092],
      [[0.0, 0.56, -0.31], [0.0, 0.29, -0.42], 0.19, 0.095],
      [[0.20, 0.55, -0.29], [0.24, 0.29, -0.40], 0.18, 0.092],
    ];
    for (const [r, t, w, th] of blades) {
      addSculptedHairBlade(head, hairMat, r, t, w, th);
    }
  } else if (config.hairStyle === 'cap_curls') {
    // Marcus black flat-brim cap + white front logo patch + cohesive fluffy curl halo under cap sides & back
    const capMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.55 });
    const patchMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.382, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
      capMat
    );
    crown.position.set(0, 0.42, 0);
    crown.castShadow = true;
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), capMat);
    button.position.set(0, 0.80, 0);
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.44, 0.042, 20, 1, false, -0.85, 1.7),
      capMat
    );
    brim.position.set(0, 0.51, 0.18);
    brim.rotation.x = 0.06;
    brim.castShadow = true;
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.03), patchMat);
    patch.position.set(0, 0.59, 0.34);
    const patchInner = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.035), capMat);
    patchInner.position.set(0, 0.59, 0.342);
    head.add(crown, button, brim, patch, patchInner);

    // Back-and-sides curl wrap under cap rim (leaving face & shades unobstructed)
    const curlWrap = new THREE.Mesh(
      new THREE.SphereGeometry(0.368, 20, 12, Math.PI * 0.86, Math.PI * 1.28, Math.PI * 0.24, Math.PI * 0.38),
      hairMat
    );
    curlWrap.position.set(0, 0.34, -0.01);
    head.add(curlWrap);

    const curls: [number, number, number, number][] = [
      [-0.33, 0.47, 0.12, 0.082],
      [-0.35, 0.40, 0.08, 0.088],
      [-0.34, 0.33, 0.02, 0.085],
      [-0.34, 0.43, -0.06, 0.092],
      [-0.32, 0.33, -0.13, 0.095],
      [0.33, 0.47, 0.12, 0.082],
      [0.35, 0.40, 0.08, 0.088],
      [0.34, 0.33, 0.02, 0.085],
      [0.34, 0.43, -0.06, 0.092],
      [0.32, 0.33, -0.13, 0.095],
      [-0.23, 0.38, -0.27, 0.105],
      [-0.10, 0.36, -0.32, 0.105],
      [0.04, 0.36, -0.33, 0.105],
      [0.18, 0.37, -0.29, 0.105],
      [-0.18, 0.28, -0.29, 0.09],
      [0.0, 0.27, -0.33, 0.095],
      [0.18, 0.28, -0.29, 0.09],
    ];
    for (const [cx, cy, cz, cr] of curls) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(cr, 10, 8), hairMat);
      curl.position.set(cx, cy, cz);
      curl.castShadow = true;
      head.add(curl);
    }
  } else if (config.hairStyle === 'long_wavy_shades') {
    // Lily long wavy brunette hair with center part + white oval sunglasses perched on crown
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.68, radius: 0.37 });
    for (let i = -3; i <= 3; i++) {
      const sx = i * 0.105;
      const sz = -0.32 + Math.abs(i) * 0.055;
      head.add(
        makeHairTube(
          [
            [sx * 0.85, 0.56, sz * 0.6],
            [sx * 1.06, 0.25, sz - 0.04],
            [sx * 0.96, -0.08, sz + 0.04],
            [sx * 1.15, -0.44, sz - 0.02],
          ],
          0.096,
          hairMat
        )
      );
    }
    // Center-parted front framing waves sweeping cleanly OUTSIDE cheeks
    for (const side of [-1, 1]) {
      head.add(
        makeHairTube(
          [
            [side * 0.05, 0.60, 0.24],
            [side * 0.25, 0.54, 0.24],
            [side * 0.37, 0.28, 0.16],
            [side * 0.36, -0.18, 0.08],
          ],
          0.074,
          hairMat
        )
      );
    }
    const whiteFrameMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22 });
    const darkTintMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.15, metalness: 0.4 });
    for (const sx of [-0.14, 0.14]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.02, 8, 18), whiteFrameMat);
      rim.scale.set(1.25, 0.82, 1.0);
      rim.position.set(sx, 0.68, 0.16);
      rim.rotation.x = -0.78;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.078, 16), darkTintMat);
      lens.scale.set(1.25, 0.82, 1.0);
      lens.position.set(sx, 0.685, 0.162);
      lens.rotation.x = -0.78;
      head.add(rim, lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.024, 0.024), whiteFrameMat);
    bridge.position.set(0, 0.69, 0.17);
    bridge.rotation.x = -0.78;
    head.add(bridge);
  } else if (config.hairStyle === 'beanie_headphones') {
    // Maya long sleek black hair + fitted black star beanie (rim >= y=0.45) + white over-ear headphones
    addHeadHairBase(head, hairMat, { backTheta: Math.PI * 0.68, radius: 0.366 });
    for (let i = -3; i <= 3; i++) {
      const sx = i * 0.105;
      const sz = -0.32 + Math.abs(i) * 0.055;
      head.add(
        makeHairTube(
          [
            [sx * 0.85, 0.52, sz * 0.6],
            [sx * 1.04, 0.22, sz - 0.02],
            [sx * 1.08, -0.15, sz + 0.02],
            [sx * 1.12, -0.45, sz + 0.03],
          ],
          0.092,
          hairMat
        )
      );
    }
    for (const side of [-1, 1]) {
      head.add(
        makeHairTube(
          [
            [side * 0.12, 0.54, 0.26],
            [side * 0.29, 0.46, 0.23],
            [side * 0.37, 0.20, 0.15],
            [side * 0.35, -0.20, 0.10],
          ],
          0.068,
          hairMat
        )
      );
    }
    const beanieMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.75 });
    const beanieDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.388, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.45),
      beanieMat
    );
    beanieDome.position.set(0, 0.445, 0);
    beanieDome.castShadow = true;
    const beanieCuff = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.046, 10, 24), beanieMat);
    beanieCuff.rotation.x = Math.PI / 2;
    beanieCuff.position.set(0, 0.495, 0.01);
    const whiteStarBadge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.02, 5),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 })
    );
    whiteStarBadge.rotation.x = Math.PI / 2 - 0.28;
    whiteStarBadge.position.set(0, 0.65, 0.30);
    head.add(beanieDome, beanieCuff, whiteStarBadge);

    const hpMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.12 });
    const padMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.65 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.425, 0.042, 10, 24, Math.PI), hpMat);
    arch.position.set(0, 0.40, 0);
    head.add(arch);
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.1, 16), hpMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.4, 0.34, 0);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 16), padMat);
      pad.rotation.z = Math.PI / 2;
      pad.position.set(side * 0.35, 0.34, 0);
      head.add(cup, pad);
    }
  } else if (config.hairStyle === 'hood_up_mask') {
    // Tobi open-front oversized hood UP in torsoColor + dark sculpted front bangs clearly above eyes
    addOpenHoodShell(head, config.torsoColor, 0.425);
    const bangs: [[number, number, number], [number, number, number], number, number][] = [
      [[-0.19, 0.55, 0.27], [-0.24, 0.44, 0.30], 0.14, 0.07],
      [[-0.09, 0.56, 0.33], [-0.11, 0.438, 0.36], 0.14, 0.075],
      [[0.02, 0.56, 0.34], [0.02, 0.435, 0.37], 0.14, 0.075],
      [[0.13, 0.55, 0.32], [0.16, 0.44, 0.34], 0.14, 0.075],
      [[0.22, 0.54, 0.25], [0.26, 0.44, 0.28], 0.13, 0.07],
    ];
    for (const [r, t, w, th] of bangs) {
      addSculptedHairBlade(head, hairMat, r, t, w, th);
    }
  }

  // Head-mounted Accessories (Visor, Glasses, Sunglasses, Halo, Face Mask)
  if (activeAccessories.has('visor')) {
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.08,
      metalness: 0.9,
    });
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.365, 0.365, 0.19, 20, 1, false, -0.68, 1.36),
      visorMat
    );
    visor.position.set(0, 0.36, 0.01);
    const trim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.37, 0.37, 0.025, 20, 1, true, -0.66, 1.32),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.9 })
    );
    trim.position.set(0, 0.45, 0.01);
    head.add(visor, trim);
  }
  if (activeAccessories.has('glasses')) {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.22, metalness: 0.45 });
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.24,
      roughness: 0.06,
      metalness: 0.12,
    });
    for (const sx of [-0.095, 0.095]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(sx, 0.352, 0.344);
      eyeGroup.rotation.y = sx < 0 ? -0.22 : 0.22;

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.024, 0.022), frameMat);
      topBar.position.set(0, 0.052, 0);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.022, 0.022), frameMat);
      botBar.position.set(0, -0.052, 0);
      const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.125, 0.022), frameMat);
      leftBar.position.set(-0.068, 0, 0);
      const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.125, 0.022), frameMat);
      rightBar.position.set(0.068, 0, 0);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.088), lensMat);
      lens.position.set(0, 0, -0.002);
      eyeGroup.add(topBar, botBar, leftBar, rightBar, lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.32), frameMat);
      temple.position.set(sx < 0 ? -0.335 : 0.335, 0.37, 0.17);
      head.add(eyeGroup, temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.024, 0.022), frameMat);
    bridge.position.set(0, 0.382, 0.354);
    head.add(bridge);
  }
  if (activeAccessories.has('sunglasses')) {
    const shadeMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.16, metalness: 0.38 });
    const lensMat = new THREE.MeshStandardMaterial({ color: '#020617', roughness: 0.1, metalness: 0.65 });
    for (const sx of [-0.098, 0.098]) {
      const shadeGroup = new THREE.Group();
      shadeGroup.position.set(sx, 0.355, 0.344);
      shadeGroup.rotation.y = sx < 0 ? -0.2 : 0.2;

      const frame = new THREE.Mesh(createBeveledLimbGeometry(0.168, 0.115, 0.028, 0.01, 1.0), shadeMat);
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.084, 0.032), lensMat);
      lens.position.set(0, -0.002, 0.002);
      shadeGroup.add(frame, lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.03, 0.33), shadeMat);
      temple.position.set(sx < 0 ? -0.338 : 0.338, 0.375, 0.17);
      head.add(shadeGroup, temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.026), shadeMat);
    bridge.position.set(0, 0.388, 0.354);
    head.add(bridge);
  }
  if (activeAccessories.has('face_mask')) {
    const maskMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.68, metalness: 0.04 });
    const maskFront = new THREE.Mesh(
      new THREE.CylinderGeometry(0.358, 0.352, 0.205, 22, 1, false, -0.82, 1.64),
      maskMat
    );
    maskFront.position.set(0, 0.175, 0.01);
    maskFront.castShadow = true;
    const pleat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.361, 0.361, 0.016, 18, 1, true, -0.65, 1.3),
      new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.7 })
    );
    pleat.position.set(0, 0.175, 0.012);
    head.add(maskFront, pleat);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.24), maskMat);
      strap.position.set(side * 0.335, 0.21, 0.08);
      head.add(strap);
    }
  }
  if (activeAccessories.has('halo')) {
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.8,
      roughness: 0.15,
    });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.036, 12, 28), haloMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.86, 0);
    head.add(halo);
  }

  torso.add(head);

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    faceMaterial,
    skinColor: config.skinColor,
    setExpression: (
      nextExpr: FaceExpression,
      nextCustomUrl?: string,
      variant: FaceVariant = 'default'
    ) => {
      faceMaterial.map = createFaceAtlasTexture(
        nextExpr,
        config.skinColor,
        '#ef4444',
        maxAnisotropy,
        nextCustomUrl,
        true,
        variant
      );
      faceMaterial.needsUpdate = true;
    },
  };
}

// ============================================================================
// HIGH-POLY ROBLOX MONSTER BUILDER
// ============================================================================

export function buildRobloxMonster(
  config: MonsterConfig,
  expression: FaceExpression,
  maxAnisotropy = 4,
  customPngDataUrl?: string
): ArticulatedRig {
  const root = new THREE.Group();
  root.scale.setScalar(config.heightScale);
  addContactShadow(root, 0.8);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: config.bodyColor,
    roughness: 0.72,
    metalness: 0.15,
  });

  const ribMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.32,
    metalness: 0.55,
  });

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: config.eyeColor,
    emissive: config.eyeColor,
    emissiveIntensity: 2.5,
    roughness: 0.2,
  });

  const limbL = config.limbLength;
  const hips = new THREE.Group();
  hips.position.y = 1.05 * limbL;
  hips.userData.baseY = 1.05 * limbL;
  root.add(hips);

  const buildMonsterLeg = (side: -1 | 1) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.22, 0, 0);
    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), bodyMat);
    const mesh = new THREE.Mesh(
      createBeveledLimbGeometry(0.24, 1.05 * limbL, 0.25, 0.035, 1.15),
      bodyMat
    );
    mesh.position.y = -0.525 * limbL;
    mesh.castShadow = true;
    leg.add(hipCap, mesh);
    return leg;
  };

  const leftLeg = buildMonsterLeg(-1);
  const rightLeg = buildMonsterLeg(1);
  hips.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  const isUsher = config.style === 'usher';
  const torsoWidth = isUsher ? 0.64 : config.style === 'slender_grin' ? 0.66 : 0.78;
  const torsoHeight = isUsher ? 1.32 : config.style === 'slender_grin' ? 1.25 : 1.05;
  const torsoMesh = new THREE.Mesh(
    createBeveledLimbGeometry(torsoWidth, torsoHeight, 0.38, 0.045, 1.08),
    bodyMat
  );
  torsoMesh.position.y = torsoHeight / 2;
  torsoMesh.castShadow = true;
  torso.add(torsoMesh);

  if (isUsher) {
    // Sculpted long grey trench coat skirt, upturned collar & lapels
    const coatSkirt = new THREE.Mesh(
      createBeveledLimbGeometry(0.84, 0.96, 0.48, 0.04, 0.85),
      bodyMat
    );
    coatSkirt.position.y = -0.35;
    coatSkirt.castShadow = true;
    const collarMat = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.78 });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 10, 20), collarMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = torsoHeight - 0.02;
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(createBeveledLimbGeometry(0.14, 0.55, 0.08, 0.02, 0.75), collarMat);
      lapel.position.set(side * 0.16, torsoHeight - 0.32, 0.2);
      lapel.rotation.z = side * -0.22;
      torso.add(lapel);
    }
    torso.add(coatSkirt, collar);
  } else {
    // Beveled rib/spine plates for crawler, slender_grin, mimic, watcher
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(
        createBeveledLimbGeometry(torsoWidth + 0.08, 0.085, 0.44, 0.02, 1.0),
        ribMat
      );
      rib.position.y = 0.28 + i * 0.22;
      torso.add(rib);
    }
  }
  hips.add(torso);

  const buildMonsterArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * (torsoWidth / 2 + 0.15), torsoHeight - 0.1, 0);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), bodyMat);
    const mesh = new THREE.Mesh(
      createBeveledLimbGeometry(0.21, 1.18 * limbL, 0.23, 0.035, 1.15),
      bodyMat
    );
    mesh.position.y = -0.59 * limbL;
    mesh.castShadow = true;
    arm.add(cap, mesh);

    if (!isUsher) {
      for (const cx of [-0.055, 0, 0.055]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.26, 6), ribMat);
        claw.rotation.x = Math.PI;
        claw.position.set(cx, -1.24 * limbL, 0.03);
        arm.add(claw);
      }
    } else {
      const glove = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 })
      );
      glove.position.y = -1.2 * limbL;
      arm.add(glove);
    }
    return arm;
  };

  const leftArm = buildMonsterArm(-1);
  const rightArm = buildMonsterArm(1);
  torso.add(leftArm, rightArm);

  // Rounded Monster Head + Curved Transparent Face Decal + glowing eyes
  const head = new THREE.Group();
  head.position.set(0, torsoHeight + 0.04, 0.05);

  const headSkin = isUsher ? '#d4d4d8' : config.style === 'slender_grin' ? '#e5e7eb' : config.bodyColor;
  const faceExpr = expression === 'neutral' ? 'monster_grin' : expression;

  const headSkinMat = new THREE.MeshStandardMaterial({ color: headSkin, roughness: 0.55 });
  const headMesh = new THREE.Mesh(getRoundedRobloxHeadGeometry(0.32, 0.65), headSkinMat);
  headMesh.castShadow = true;
  head.add(headMesh);

  const faceTex = createFaceAtlasTexture(
    faceExpr,
    headSkin,
    config.eyeColor,
    maxAnisotropy,
    customPngDataUrl,
    true
  );
  const faceMaterial = new THREE.MeshStandardMaterial({
    map: faceTex,
    transparent: true,
    alphaTest: 0.04,
    roughness: 0.4,
    metalness: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const faceDecal = new THREE.Mesh(getCurvedFaceDecalGeometry(0.325, 0.46), faceMaterial);
  faceDecal.position.y = 0.33;
  head.add(faceDecal);

  if (isUsher) {
    const hatMat = new THREE.MeshStandardMaterial({
      color: '#18181b',
      roughness: 0.72,
      emissive: '#334155',
      emissiveIntensity: 0.16,
    });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.68, 0.05, 24), hatMat);
    brim.scale.set(1.0, 1.0, 1.1);
    brim.position.set(0, 0.6, 0.06);
    brim.rotation.x = 0.08;
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.36, 20), hatMat);
    crown.position.set(0, 0.79, 0.02);
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.365, 0.365, 0.055, 20),
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        emissive: '#94a3b8',
        emissiveIntensity: 0.32,
      })
    );
    band.position.set(0, 0.64, 0.02);
    head.add(brim, crown, band);
  }

  if (faceExpr !== 'blank' && !isUsher) {
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), eyeGlowMat);
    eyeL.position.set(-0.125, 0.39, 0.315);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), eyeGlowMat);
    eyeR.position.set(0.125, 0.39, 0.315);
    head.add(eyeL, eyeR);
  }

  torso.add(head);

  return {
    root,
    hips,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    faceMaterial,
    skinColor: headSkin,
    eyeGlowColor: config.eyeColor,
    setExpression: (
      nextExpr: FaceExpression,
      nextCustomUrl?: string,
      variant: FaceVariant = 'default'
    ) => {
      faceMaterial.map = createFaceAtlasTexture(
        nextExpr,
        headSkin,
        config.eyeColor,
        maxAnisotropy,
        nextCustomUrl,
        true,
        variant
      );
      faceMaterial.needsUpdate = true;
    },
  };
}

// ============================================================================
// ROBLOX VEHICLES & PROPS
// ============================================================================

export function buildRobloxVehicle(config: VehicleConfig, maxAnisotropy = 4): THREE.Group {
  const group = new THREE.Group();
  addContactShadow(group, 2.1);

  const primaryTex = createRobloxStudTexture(config.primaryColor, maxAnisotropy, 4, 2);
  const primaryMat = new THREE.MeshStandardMaterial({
    map: primaryTex,
    roughness: 0.28,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: config.accentColor,
    roughness: 0.4,
    metalness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.1,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.9, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.8 });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#fef08a',
    emissiveIntensity: 1.8,
  });

  const isBus = config.style === 'school_bus';
  const isLimo = config.style === 'limo';
  const length = isBus ? 5.6 : isLimo ? 6.2 : 3.8;
  const width = isBus ? 2.1 : isLimo ? 1.95 : 1.85;
  const bodyH = isBus ? 1.45 : isLimo ? 0.68 : 0.72;

  const chassis = new THREE.Mesh(
    createBeveledLimbGeometry(width, bodyH, length, 0.06, 1.0),
    primaryMat
  );
  chassis.position.y = 0.42 + bodyH / 2;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  const cabinLen = isBus ? 4.7 : isLimo ? 4.2 : 1.9;
  const cabinH = isBus ? 0.9 : isLimo ? 0.58 : 0.65;
  const cabin = new THREE.Mesh(
    createBeveledLimbGeometry(width - 0.14, cabinH, cabinLen, 0.05, 0.94),
    isBus || isLimo ? primaryMat : accentMat
  );
  cabin.position.set(0, 0.42 + bodyH + cabinH / 2 - 0.02, isBus ? -0.35 : isLimo ? -0.45 : -0.15);
  cabin.castShadow = true;
  group.add(cabin);

  if (isLimo) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.08, length - 0.2), accentMat);
    trim.position.set(0, 0.72, 0);
    const tintGlass = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, 0.34, 3.3), glassMat);
    tintGlass.position.set(0, 0.42 + bodyH + cabinH * 0.48, -0.55);
    group.add(trim, tintGlass);
  }

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(width - 0.24, cabinH - 0.16, 0.08), glassMat);
  windshield.position.set(0, 0.42 + bodyH + cabinH / 2 - 0.02, isBus ? 2.02 : isLimo ? 1.66 : 0.81);
  group.add(windshield);

  const wheelZ = isBus ? 1.85 : isLimo ? 2.1 : 1.15;
  const wheelPositions: [number, number][] = [
    [-width / 2 - 0.04, wheelZ],
    [width / 2 + 0.04, wheelZ],
    [-width / 2 - 0.04, -wheelZ],
    [width / 2 + 0.04, -wheelZ],
  ];
  for (const [wx, wz] of wheelPositions) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 18), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, 0.42, wz);
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 14), rimMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, 0.42, wz);
    group.add(tire, rim);
  }

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headlightMat);
  hlL.position.set(-width / 2 + 0.32, 0.72, length / 2 + 0.02);
  const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headlightMat);
  hlR.position.set(width / 2 - 0.32, 0.72, length / 2 + 0.02);
  group.add(hlL, hlR);

  if (config.style === 'cruiser') {
    const redBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.14, 0.28),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.8 })
    );
    redBar.position.set(-0.3, 0.42 + bodyH + cabinH + 0.06, -0.1);
    const blueBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.14, 0.28),
      new THREE.MeshStandardMaterial({ color: '#3b82f6', emissive: '#3b82f6', emissiveIntensity: 1.8 })
    );
    blueBar.position.set(0.3, 0.42 + bodyH + cabinH + 0.06, -0.1);
    group.add(redBar, blueBar);
  }

  return group;
}

export function buildRobloxProp(config: PropConfig, maxAnisotropy = 4): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: config.primaryColor,
    roughness: 0.65,
    metalness: 0.15,
  });

  switch (config.style) {
    case 'mirror': {
      addContactShadow(group, 0.75);
      const frameMat = new THREE.MeshStandardMaterial({ color: config.primaryColor, roughness: 0.55, metalness: 0.1 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.06,
        metalness: 0.94,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.55), frameMat);
      base.position.y = 0.06;
      const backBoard = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.35, 0.1), frameMat);
      backBoard.position.set(0, 1.25, -0.05);
      backBoard.castShadow = true;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.15, 0.04), glassMat);
      glass.position.set(0, 1.25, 0.02);
      const trimTop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.16), frameMat);
      trimTop.position.set(0, 2.45, -0.02);
      group.add(base, backBoard, glass, trimTop);
      break;
    }
    case 'locker': {
      addContactShadow(group, 0.6);
      const metalMat = new THREE.MeshStandardMaterial({ color: config.primaryColor, roughness: 0.42, metalness: 0.65 });
      const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.25, 0.75), metalMat);
      body.position.y = 1.125;
      body.castShadow = true;
      body.receiveShadow = true;
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.12, 0.04), metalMat);
      door.position.set(0, 1.12, 0.38);
      for (let i = 0; i < 3; i++) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.05), darkMat);
        vent.position.set(0, 1.85 - i * 0.12, 0.39);
        group.add(vent);
      }
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.08), darkMat);
      handle.position.set(0.28, 1.15, 0.42);
      group.add(body, door, handle);
      break;
    }
    case 'desk': {
      addContactShadow(group, 0.65);
      const woodMat = new THREE.MeshStandardMaterial({ color: config.primaryColor, roughness: 0.72, metalness: 0.04 });
      const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.75 });
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.75), woodMat);
      top.position.y = 0.82;
      top.castShadow = true;
      const offsets: [number, number][] = [
        [-0.52, -0.3],
        [0.52, -0.3],
        [-0.52, 0.3],
        [0.52, 0.3],
      ];
      for (const [lx, lz] of offsets) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.82, 8), legMat);
        leg.position.set(lx, 0.41, lz);
        group.add(leg);
      }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.52), woodMat);
      seat.position.set(0, 0.48, 0.72);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.07), woodMat);
      back.position.set(0, 0.76, 0.95);
      group.add(top, seat, back);
      break;
    }
    case 'streetlamp': {
      addContactShadow(group, 0.5);
      const ironMat = new THREE.MeshStandardMaterial({ color: config.primaryColor, roughness: 0.4, metalness: 0.7 });
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fde68a',
        emissive: '#f59e0b',
        emissiveIntensity: 2.2,
      });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.4, 10), ironMat);
      pole.position.y = 2.2;
      pole.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.1), ironMat);
      arm.position.set(0.42, 4.35, 0);
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.28), bulbMat);
      lantern.position.set(0.82, 4.22, 0);
      group.add(pole, arm, lantern);
      break;
    }
    case 'analog_tv': {
      addContactShadow(group, 0.6);
      const tvMat = new THREE.MeshStandardMaterial({ color: config.primaryColor, roughness: 0.55, metalness: 0.2 });
      const screenTex = loadKitTexture('tv_show.png', maxAnisotropy);
      const screenMat = new THREE.MeshStandardMaterial({
        map: screenTex,
        emissive: '#bfdbfe',
        emissiveMap: screenTex,
        emissiveIntensity: 0.72,
        roughness: 0.18,
      });
      const stand = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.65), baseMat);
      stand.position.y = 0.325;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.76, 0.68), tvMat);
      box.position.y = 1.03;
      box.castShadow = true;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.56), screenMat);
      screen.position.set(0, 1.04, 0.345);
      const antL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), tvMat);
      antL.rotation.z = 0.45;
      antL.position.set(-0.18, 1.58, 0);
      const antR = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 6), tvMat);
      antR.rotation.z = -0.45;
      antR.position.set(0.18, 1.58, 0);
      group.add(stand, box, screen, antL, antR);
      break;
    }
    case 'door': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.5, 0.18), baseMat);
      frame.position.y = 1.25;
      frame.castShadow = true;
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.2, metalness: 0.85 })
      );
      knob.position.set(0.42, 1.15, 0.12);
      group.add(frame, knob);
      break;
    }
    case 'glass_door': {
      addContactShadow(group, 1.0);
      const frameMat = new THREE.MeshStandardMaterial({ color: config.primaryColor || '#94a3b8', metalness: 0.7, roughness: 0.25 });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.38,
        roughness: 0.08,
        metalness: 0.15,
      });
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.2), frameMat);
      topBar.position.y = 2.65;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.7, 0.2), frameMat);
      postL.position.set(-1.25, 1.35, 0);
      const postR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.7, 0.2), frameMat);
      postR.position.set(1.25, 1.35, 0);
      const leafL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.48, 0.06), glassMat);
      leafL.position.set(-0.62, 1.26, 0);
      const leafRGroup = new THREE.Group();
      leafRGroup.position.set(1.16, 0, 0);
      leafRGroup.rotation.y = -0.95;
      const leafR = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.48, 0.06), glassMat);
      leafR.position.set(-0.55, 1.26, 0);
      const pushBar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.07, 0.1), frameMat);
      pushBar.position.set(-0.55, 1.15, 0.07);
      leafRGroup.add(leafR, pushBar);
      group.add(topBar, postL, postR, leafL, leafRGroup);
      break;
    }
    case 'stroller': {
      addContactShadow(group, 0.65);
      const fabricMat = new THREE.MeshStandardMaterial({ color: config.primaryColor || '#334155', roughness: 0.8 });
      const metalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.25 });
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.9 });
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 0.95), fabricMat);
      basket.position.set(0, 0.52, 0);
      basket.castShadow = true;
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.36, 0.48), fabricMat);
      hood.position.set(0, 0.88, -0.22);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.06), metalMat);
      handle.position.set(0, 1.05, -0.58);
      for (const [wx, wz] of [
        [-0.3, -0.35],
        [0.3, -0.35],
        [-0.3, 0.35],
        [0.3, 0.35],
      ]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 12), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.14, wz);
        group.add(w);
      }
      group.add(basket, hood, handle);
      break;
    }
    case 'ledger_desk': {
      addContactShadow(group, 0.85);
      const woodMat = new THREE.MeshStandardMaterial({ color: config.primaryColor || '#451a03', roughness: 0.75 });
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 1.0), woodMat);
      top.position.y = 0.85;
      top.castShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.85), woodMat);
      base.position.y = 0.4;
      base.castShadow = true;
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.08, 0.46),
        new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.9 })
      );
      book.position.set(-0.15, 0.94, 0.06);
      const lampStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.08, 0.42, 8),
        new THREE.MeshStandardMaterial({ color: '#b45309', metalness: 0.7, roughness: 0.3 })
      );
      lampStem.position.set(0.62, 1.12, -0.2);
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.18, 10),
        new THREE.MeshStandardMaterial({ color: '#15803d', emissive: '#fde047', emissiveIntensity: 0.45 })
      );
      shade.position.set(0.62, 1.35, -0.2);
      group.add(top, base, book, lampStem, shade);
      break;
    }
    case 'bus_stop': {
      addContactShadow(group, 1.2);
      const metalMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.35 });
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.12, 0.65),
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 })
      );
      bench.position.set(0, 0.48, 0);
      bench.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 1.25), metalMat);
      roof.position.set(0, 2.45, -0.15);
      roof.castShadow = true;
      const poleL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.45, 0.1), metalMat);
      poleL.position.set(-1.15, 1.22, -0.65);
      const poleR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.45, 0.1), metalMat);
      poleR.position.set(1.15, 1.22, -0.65);
      const signTex = createShopSignTexture('BUS STOP', '#0284c7', '#f8fafc', maxAnisotropy);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.42, 0.08),
        new THREE.MeshStandardMaterial({ map: signTex })
      );
      sign.position.set(1.5, 2.15, 0);
      const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 8), metalMat);
      signPost.position.set(1.5, 1.2, 0);
      group.add(bench, roof, poleL, poleR, sign, signPost);
      break;
    }
    case 'gold_pedestal':
    case 'shadow_pedestal': {
      const isGold = config.style === 'gold_pedestal';
      const glowHex = isGold ? '#facc15' : '#a855f7';
      const bodyHex = isGold ? '#fde047' : '#18181b';
      addContactShadow(group, 0.65);

      const standMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.7 });
      const ringMat = new THREE.MeshStandardMaterial({
        color: glowHex,
        emissive: glowHex,
        emissiveIntensity: 2.2,
      });
      const keyMat = new THREE.MeshStandardMaterial({
        color: bodyHex,
        emissive: isGold ? '#f59e0b' : '#7e22ce',
        emissiveIntensity: isGold ? 1.25 : 0.95,
        metalness: 0.8,
        roughness: 0.2,
      });

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.95, 16), standMat);
      pillar.position.y = 0.475;
      pillar.castShadow = true;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 10, 24), ringMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.98;

      const keyGroup = new THREE.Group();
      keyGroup.position.set(0, 1.48, 0);
      keyGroup.rotation.z = 0.35;
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 10, 18), keyMat);
      bow.position.set(-0.28, 0, 0);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.11, 0.09), keyMat);
      shaft.position.set(0.14, 0, 0);
      const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.18, 0.09), keyMat);
      tooth1.position.set(0.26, -0.12, 0);
      const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.09), keyMat);
      tooth2.position.set(0.4, -0.1, 0);
      keyGroup.add(bow, shaft, tooth1, tooth2);

      group.add(pillar, halo, keyGroup);
      break;
    }
    case 'warning_note': {
      addContactShadow(group, 0.7);
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 360;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fefce8';
      ctx.fillRect(0, 0, 512, 360);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3;
      for (let y = 70; y < 330; y += 54) {
        ctx.beginPath();
        ctx.moveTo(28, y);
        ctx.lineTo(484, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ELI,', 256, 72);
      ctx.fillText("DON'T TAKE GOLD.", 256, 150);
      ctx.fillText('TRUST ME.', 256, 224);
      ctx.fillStyle = '#b91c1c';
      ctx.fillText('- CLARA', 310, 298);

      const noteTex = new THREE.CanvasTexture(canvas);
      noteTex.colorSpace = THREE.SRGBColorSpace;
      noteTex.anisotropy = maxAnisotropy;

      const deskStand = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.14, 1.1),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 })
      );
      deskStand.position.y = 0.07;
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.04, 1.02),
        new THREE.MeshStandardMaterial({ map: noteTex, emissive: '#fefce8', emissiveIntensity: 0.18 })
      );
      card.position.set(0, 0.45, 0);
      card.rotation.x = 0.65;
      group.add(deskStand, card);
      break;
    }
    case 'countdown_screen': {
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 2.2, 0.24),
        new THREE.MeshStandardMaterial({ color: '#09090b', metalness: 0.6, roughness: 0.35 })
      );
      frame.position.y = 1.4;
      const tex = createShopSignTexture('00:10  MAKE YOUR CHOICE', '#991b1b', '#ffffff', maxAnisotropy);
      const face = new THREE.Mesh(
        new THREE.BoxGeometry(4.1, 1.9, 0.06),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ef4444', emissiveIntensity: 0.9 })
      );
      face.position.set(0, 1.4, 0.12);
      group.add(frame, face);
      break;
    }
    case 'notice_board': {
      addContactShadow(group, 1.1);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 3.2, 0.24),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.4, roughness: 0.5 })
      );
      board.position.y = 1.6;
      board.castShadow = true;
      const tex = createShopSignTexture('MISSING: CLARA, 16', '#f8fafc', '#dc2626', maxAnisotropy);
      const poster = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 1.2, 0.06),
        new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveIntensity: 0.25 })
      );
      poster.position.set(0, 2.1, 0.14);
      const subTex = createShopSignTexture('RAN AWAY', '#dc2626', '#ffffff', maxAnisotropy);
      const sub = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.55, 0.06),
        new THREE.MeshStandardMaterial({ map: subTex, emissive: '#ef4444', emissiveIntensity: 0.35 })
      );
      sub.position.set(0, 1.05, 0.14);
      group.add(board, poster, sub);
      break;
    }
    case 'restricted_door': {
      addContactShadow(group, 1.0);
      const steelMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.65, roughness: 0.35 });
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.0, 0.24), steelMat);
      door.position.y = 1.5;
      door.castShadow = true;
      const signTex = createShopSignTexture('RESTRICTED', '#09090b', '#ef4444', maxAnisotropy);
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.42, 0.06),
        new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ef4444', emissiveIntensity: 0.85 })
      );
      banner.position.set(0, 2.55, 0.14);
      const keypad = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.32, 0.08),
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 1.8 })
      );
      keypad.position.set(0.62, 1.35, 0.15);
      group.add(door, banner, keypad);
      break;
    }
    case 'mouse': {
      addContactShadow(group, 0.38);
      const furMat = new THREE.MeshStandardMaterial({ color: config.primaryColor || '#cbd5e1', roughness: 0.72 });
      const pinkMat = new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.55 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.25 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), furMat);
      body.scale.set(0.95, 0.78, 1.35);
      body.position.set(0, 0.22, 0);
      body.castShadow = true;

      const head = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.34, 10), furMat);
      head.rotation.x = Math.PI / 2;
      head.position.set(0, 0.24, 0.36);
      head.castShadow = true;

      const earL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), furMat);
      earL.rotation.x = Math.PI / 2;
      earL.rotation.z = 0.25;
      earL.position.set(-0.15, 0.41, 0.24);
      const earR = earL.clone();
      earR.rotation.z = -0.25;
      earR.position.x = 0.15;

      const innerL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), pinkMat);
      innerL.rotation.x = Math.PI / 2;
      innerL.position.set(-0.15, 0.41, 0.245);
      const innerR = innerL.clone();
      innerR.position.x = 0.15;

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), pinkMat);
      nose.position.set(0, 0.23, 0.53);

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
      eyeL.position.set(-0.08, 0.29, 0.36);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.08;

      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.52, 8), pinkMat);
      tail.rotation.x = -Math.PI * 0.42;
      tail.position.set(0, 0.16, -0.52);

      group.add(body, head, earL, earR, innerL, innerR, nose, eyeL, eyeR, tail);
      break;
    }
    case 'cat': {
      addContactShadow(group, 0.52);
      const furMat = new THREE.MeshStandardMaterial({ color: config.primaryColor || '#f97316', roughness: 0.72 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.75 });
      const noseMat = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.5 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.56), furMat);
      body.position.set(0, 0.34, 0);
      body.castShadow = true;

      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.05), bellyMat);
      belly.position.set(0, 0.32, 0.27);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.38), furMat);
      head.position.set(0, 0.72, 0.14);
      head.castShadow = true;

      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 4), furMat);
      earL.rotation.y = Math.PI / 4;
      earL.position.set(-0.14, 0.98, 0.14);
      const earR = earL.clone();
      earR.position.x = 0.14;

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeMat);
      eyeL.position.set(-0.1, 0.75, 0.34);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;

      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), noseMat);
      nose.position.set(0, 0.68, 0.35);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.1), furMat);
      tail.rotation.x = -0.35;
      tail.position.set(0, 0.48, -0.36);

      group.add(body, belly, head, earL, earR, eyeL, eyeR, nose, tail);
      break;
    }
    case 'pizza_tray': {
      addContactShadow(group, 0.48);
      const trayMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.25 });
      const crustMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.7 });
      const cheeseMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.5 });
      const pepMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 });

      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.5, 0.06, 16), trayMat);
      tray.position.y = 0.04;
      tray.castShadow = true;
      const pizza = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 16), crustMat);
      pizza.position.y = 0.09;
      const cheese = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 16), cheeseMat);
      cheese.position.y = 0.095;
      group.add(tray, pizza, cheese);
      for (const [px, pz] of [[-0.18, -0.1], [0.16, -0.14], [0.02, 0.18], [-0.14, 0.16], [0.2, 0.1]]) {
        const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.07, 10), pepMat);
        pep.position.set(px, 0.1, pz);
        group.add(pep);
      }
      break;
    }
    case 'bicycle': {
      addContactShadow(group, 0.95);
      const frameMat = new THREE.MeshStandardMaterial({
        color: config.primaryColor || '#dc2626',
        roughness: 0.28,
        metalness: 0.45,
      });
      const fenderMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
      const tireMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.88 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.18, metalness: 0.88 });
      const lampMat = new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fde047',
        emissiveIntensity: 1.8,
      });

      // Front & rear spoked wheels
      for (const wz of [-0.72, 0.72]) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.065, 10, 24), tireMat);
        tire.rotation.y = Math.PI / 2;
        tire.position.set(0, 0.46, wz);
        tire.castShadow = true;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.025, 8, 22), chromeMat);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(0, 0.46, wz);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 10), chromeMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(0, 0.46, wz);
        const fender = new THREE.Mesh(
          new THREE.TorusGeometry(0.47, 0.045, 8, 16, Math.PI * 0.75),
          fenderMat
        );
        fender.rotation.y = Math.PI / 2;
        fender.rotation.z = Math.PI * 0.15;
        fender.position.set(0, 0.46, wz);
        group.add(tire, rim, hub, fender);
        for (let i = 0; i < 4; i++) {
          const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 6), chromeMat);
          spoke.rotation.x = (i * Math.PI) / 4;
          spoke.position.set(0, 0.46, wz);
          group.add(spoke);
        }
      }

      // Red tubular frame + forks + handlebars + headlamp + saddle
      const topTube = makeHairTube([[0, 0.96, -0.34], [0, 1.0, 0.44]], 0.048, frameMat);
      const downTube = makeHairTube([[0, 0.48, -0.06], [0, 0.98, 0.44]], 0.052, frameMat);
      const seatTube = makeHairTube([[0, 0.48, -0.06], [0, 1.12, -0.34]], 0.048, frameMat);
      const rearStay = makeHairTube([[0, 0.46, -0.72], [0, 0.96, -0.34]], 0.04, frameMat);
      const frontFork = makeHairTube([[0, 0.46, 0.72], [0, 1.24, 0.4]], 0.046, frameMat);
      const handlebars = makeHairTube(
        [[-0.38, 1.28, 0.34], [-0.18, 1.32, 0.42], [0.18, 1.32, 0.42], [0.38, 1.28, 0.34]],
        0.036,
        chromeMat
      );
      const seat = new THREE.Mesh(createBeveledLimbGeometry(0.24, 0.1, 0.36, 0.03, 0.9), tireMat);
      seat.position.set(0, 1.16, -0.34);
      const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.14, 12), lampMat);
      headlamp.rotation.x = Math.PI / 2;
      headlamp.position.set(0, 1.12, 0.56);
      group.add(topTube, downTube, seatTube, rearStay, frontFork, handlebars, seat, headlamp);
      break;
    }
    case 'globe': {
      addContactShadow(group, 0.58);
      const woodMat = new THREE.MeshStandardMaterial({
        map: createWoodPlankTexture('#6b3f1d', maxAnisotropy, 1, 1),
        roughness: 0.55,
      });
      const brassMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.78, roughness: 0.25 });
      const globeMat = new THREE.MeshStandardMaterial({
        map: createGlobeTexture(maxAnisotropy),
        roughness: 0.35,
        metalness: 0.08,
      });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.14, 18), woodMat);
      base.position.y = 0.07;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.32, 12), brassMat);
      stem.position.y = 0.28;
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 10, 24, Math.PI * 1.15), brassMat);
      arc.rotation.z = -Math.PI * 0.58;
      arc.position.y = 0.96;
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.48, 22, 18), globeMat);
      sphere.position.y = 0.96;
      sphere.rotation.y = 0.7;
      sphere.castShadow = true;

      // Red push-pin marker on distant continent
      const pinStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 8), brassMat);
      pinStem.position.set(0.26, 1.16, 0.42);
      pinStem.rotation.set(0.55, 0, -0.45);
      const pinHead = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.65 })
      );
      pinHead.position.set(0.32, 1.22, 0.48);

      group.add(base, stem, arc, sphere, pinStem, pinHead);
      break;
    }
    case 'hand_note': {
      addContactShadow(group, 0.75);
      const skinTexMat = new THREE.MeshStandardMaterial({ color: '#e6b89c', roughness: 0.52 });
      const noteTex = createHandNoteTexture('STOP!\nNO.  MIRA.', maxAnisotropy);
      const palm = new THREE.Mesh(createBeveledLimbGeometry(1.15, 1.1, 0.24, 0.05, 0.96), skinTexMat);
      palm.position.set(0, 0.92, 0);
      palm.castShadow = true;
      const writingPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.85),
        new THREE.MeshStandardMaterial({ map: noteTex, roughness: 0.45 })
      );
      writingPlane.position.set(0, 0.94, 0.128);
      // Four chunky stylized Roblox fingers + thumb
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(createBeveledLimbGeometry(0.23, 0.48, 0.2, 0.04, 0.92), skinTexMat);
        finger.position.set(-0.38 + i * 0.255, 1.66, 0);
        finger.castShadow = true;
        group.add(finger);
      }
      const thumb = new THREE.Mesh(createBeveledLimbGeometry(0.24, 0.45, 0.2, 0.04, 0.92), skinTexMat);
      thumb.position.set(-0.7, 1.05, 0.04);
      thumb.rotation.z = 0.55;
      const wrist = new THREE.Mesh(createBeveledLimbGeometry(0.75, 0.45, 0.26, 0.04, 1.0), skinTexMat);
      wrist.position.set(0, 0.22, 0);
      group.add(palm, writingPlane, thumb, wrist);
      break;
    }
    case 'stopwatch': {
      addContactShadow(group, 0.65);
      const caseMat = new THREE.MeshStandardMaterial({
        color: config.primaryColor || '#f1f5f9',
        metalness: 0.55,
        roughness: 0.25,
      });
      const dialMat = new THREE.MeshStandardMaterial({
        map: createStopwatchTexture('38', maxAnisotropy),
        roughness: 0.3,
      });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.22, 24), caseMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.72, 0);
      ring.castShadow = true;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), dialMat);
      face.position.set(0, 0.72, 0.115);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 12), caseMat);
      crown.position.set(0, 1.38, 0);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 18), caseMat);
      loop.position.set(0, 1.56, 0);
      group.add(ring, face, crown, loop);
      break;
    }
    default: {
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 2.1), baseMat);
      box.position.y = 0.4;
      group.add(box);
      break;
    }
  }

  return group;
}

// ============================================================================
// ARCHITECTURAL HELPERS (Framed Windows, Front Porches, Suburban Houses)
// ============================================================================

interface DetailedWindowOptions {
  width?: number;
  height?: number;
  trimColor?: string;
  shutterColor?: string;
  lit?: boolean;
  curtainColor?: string;
  flowerBox?: boolean;
  panesX?: number;
  panesY?: number;
  emissiveIntensity?: number;
  maxAnisotropy?: number;
}

function buildDetailedWindowGroup(opts: DetailedWindowOptions = {}): THREE.Group {
  const {
    width = 1.24,
    height = 1.38,
    trimColor = '#f8fafc',
    shutterColor,
    lit = true,
    curtainColor = '#334155',
    flowerBox = false,
    panesX = 2,
    panesY = 2,
    emissiveIntensity = lit ? 0.68 : 0.08,
    maxAnisotropy = 4,
  } = opts;

  const win = new THREE.Group();
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.44, metalness: 0.05 });
  const glassTex = createWindowGlassTexture(lit, curtainColor, maxAnisotropy);
  const glassMat = new THREE.MeshStandardMaterial({
    map: glassTex,
    emissive: lit ? '#fbbf24' : '#38bdf8',
    emissiveMap: glassTex,
    emissiveIntensity,
    roughness: 0.14,
    metalness: 0.14,
  });

  // Recessed glass pane
  const pane = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, height - 0.12, 0.05), glassMat);
  pane.position.set(0, 0, 0.025);
  win.add(pane);

  // Outer casing jambs + lintel header + projecting sill
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.1, height + 0.06, 0.13), trimMat);
  jambL.position.set(-width / 2 + 0.03, 0, 0.045);
  const jambR = jambL.clone();
  jambR.position.x = width / 2 - 0.03;

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.18, 0.13, 0.17), trimMat);
  lintel.position.set(0, height / 2 + 0.035, 0.06);
  lintel.castShadow = true;

  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.1, 0.22), trimMat);
  sill.position.set(0, -height / 2 - 0.03, 0.08);
  sill.castShadow = true;

  const apron = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.06, 0.1), trimMat);
  apron.position.set(0, -height / 2 - 0.095, 0.035);
  win.add(jambL, jambR, lintel, sill, apron);

  // 3D Muntin / Mullion bars
  for (let ix = 1; ix < panesX; ix++) {
    const mx = -width / 2 + (ix / panesX) * width;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.045, height - 0.1, 0.055), trimMat);
    bar.position.set(mx, 0, 0.052);
    win.add(bar);
  }
  for (let iy = 1; iy < panesY; iy++) {
    const my = -height / 2 + (iy / panesY) * height;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.045, 0.055), trimMat);
    bar.position.set(0, my, 0.052);
    win.add(bar);
  }

  // Optional louvered side shutters
  if (shutterColor) {
    const shutterMat = new THREE.MeshStandardMaterial({ color: shutterColor, roughness: 0.62 });
    const louverMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78 });
    for (const side of [-1, 1]) {
      const sx = side * (width / 2 + 0.24);
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.34, height - 0.02, 0.08), shutterMat);
      shutter.position.set(sx, 0, 0.04);
      shutter.castShadow = true;
      win.add(shutter);
      for (let li = -2; li <= 2; li++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.095), louverMat);
        louver.position.set(sx, li * (height * 0.15), 0.045);
        win.add(louver);
      }
    }
  }

  // Optional window planter box with foliage & blooms
  if (flowerBox) {
    const cedarMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.22, 0.28), cedarMat);
    box.position.set(0, -height / 2 - 0.2, 0.14);
    box.castShadow = true;
    win.add(box);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
    const petalColors = ['#fb7185', '#facc15', '#f472b6', '#fb923c'];
    const count = Math.max(3, Math.round(width * 2.5));
    for (let i = 0; i < count; i++) {
      const fx = -width * 0.36 + (i / Math.max(1, count - 1)) * (width * 0.72);
      const bush = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), leafMat);
      bush.scale.set(1.1, 0.8, 0.9);
      bush.position.set(fx, -height / 2 - 0.05, 0.15);
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 6, 6),
        new THREE.MeshStandardMaterial({ color: petalColors[i % petalColors.length], roughness: 0.55 })
      );
      bloom.position.set(fx + (i % 2 === 0 ? 0.03 : -0.03), -height / 2 + 0.03, 0.2);
      win.add(bush, bloom);
    }
  }

  return win;
}

function buildShrubCluster(scale = 1, leafHex = '#166534'): THREE.Group {
  const shrub = new THREE.Group();
  const matA = new THREE.MeshStandardMaterial({ color: leafHex, roughness: 0.86 });
  const matB = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.84 });
  const blobs: [number, number, number, number, boolean][] = [
    [0, 0.28, 0, 0.34, false],
    [-0.26, 0.22, 0.08, 0.26, true],
    [0.25, 0.24, -0.05, 0.27, false],
    [0.05, 0.38, 0.12, 0.22, true],
  ];
  for (const [bx, by, bz, r, alt] of blobs) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r * scale, 10, 8), alt ? matB : matA);
    m.position.set(bx * scale, by * scale, bz * scale);
    m.castShadow = true;
    m.receiveShadow = true;
    shrub.add(m);
  }
  return shrub;
}

function buildLayeredTree(radius = 2.0, snowCap = false, maxAnisotropy = 4): THREE.Group {
  const tree = new THREE.Group();
  const barkMat = new THREE.MeshStandardMaterial({
    map: createWoodPlankTexture('#5c3419', maxAnisotropy, 1, 2),
    roughness: 0.9,
  });
  const trunkH = 2.5 + radius * 0.25;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26 * (radius / 2), 0.38 * (radius / 2), trunkH, 10),
    barkMat
  );
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const leafA = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.84 });
  const leafB = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.82 });
  const crowns: [number, number, number, number, boolean][] = [
    [0, trunkH + radius * 0.45, 0, radius * 0.9, false],
    [-radius * 0.42, trunkH + radius * 0.2, radius * 0.24, radius * 0.62, true],
    [radius * 0.44, trunkH + radius * 0.25, -radius * 0.2, radius * 0.6, false],
    [0.08, trunkH + radius * 0.88, 0.08, radius * 0.56, true],
  ];
  for (const [cx, cy, cz, cr, alt] of crowns) {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(cr, 12, 10), alt ? leafB : leafA);
    lobe.position.set(cx, cy, cz);
    lobe.castShadow = true;
    lobe.receiveShadow = true;
    tree.add(lobe);
  }

  if (snowCap) {
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.88 });
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.62, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      snowMat
    );
    cap.position.set(0.06, trunkH + radius * 0.94, 0.06);
    tree.add(cap);
  }
  return tree;
}

interface FrontPorchOptions {
  porchWidth?: number;
  porchDepth?: number;
  deckHeight?: number;
  trimColor?: string;
  roofColor?: string;
  deckColor?: string;
  stoneColor?: string;
  doorColor?: string;
  snowOnRoof?: boolean;
  maxAnisotropy?: number;
}

function buildFrontPorchGroup(opts: FrontPorchOptions = {}): THREE.Group {
  const {
    porchWidth = 4.6,
    porchDepth = 1.9,
    deckHeight = 0.48,
    trimColor = '#f8fafc',
    roofColor = '#1e293b',
    deckColor = '#7c4d2b',
    stoneColor = '#64748b',
    doorColor = '#7c2d12',
    snowOnRoof = false,
    maxAnisotropy = 4,
  } = opts;

  const porch = new THREE.Group();
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.45 });
  const deckMat = new THREE.MeshStandardMaterial({
    map: createWoodPlankTexture(deckColor, maxAnisotropy, 3, 2),
    roughness: 0.68,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: createStoneMasonryTexture(stoneColor, '#334155', maxAnisotropy, 3, 1),
    roughness: 0.9,
  });
  const shingleMat = new THREE.MeshStandardMaterial({
    map: createRoofShingleTexture(roofColor, maxAnisotropy, 4, 2),
    roughness: 0.78,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.56 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.8, roughness: 0.24 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.55, roughness: 0.42 });

  // Stone skirt foundation + wood plank deck
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(porchWidth - 0.12, deckHeight - 0.08, porchDepth - 0.1),
    stoneMat
  );
  skirt.position.set(0, (deckHeight - 0.08) / 2, porchDepth / 2 - 0.03);
  skirt.castShadow = true;
  skirt.receiveShadow = true;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(porchWidth, 0.1, porchDepth), deckMat);
  deck.position.set(0, deckHeight - 0.04, porchDepth / 2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  porch.add(skirt, deck);

  // 3 wide steps descending cleanly from porch front (+Z) down to y = 0
  const stairW = 1.65;
  const stepSpecs: [number, number, number][] = [
    [0.34, 0.18, porchDepth + 0.15],
    [0.2, 0.2, porchDepth + 0.45],
    [0.07, 0.14, porchDepth + 0.75],
  ];
  for (const [sy, sh, sz] of stepSpecs) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW, sh, 0.34), deckMat);
    tread.position.set(0, sy, sz);
    tread.castShadow = true;
    tread.receiveShadow = true;
    porch.add(tread);
  }
  for (const sx of [-stairW / 2 - 0.08, stairW / 2 + 0.08]) {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.92), trimMat);
    stringer.position.set(sx, 0.18, porchDepth + 0.44);
    stringer.rotation.x = 0.32;
    porch.add(stringer);
  }

  // 4 porch columns with stone bases + capitals
  const colFrontZ = porchDepth - 0.18;
  const colXs = [-(porchWidth / 2 - 0.22), -0.94, 0.94, porchWidth / 2 - 0.22];
  for (const cx of colXs) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.48, 0.28), stoneMat);
    pier.position.set(cx, deckHeight + 0.24, colFrontZ);
    pier.castShadow = true;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.92, 0.16), trimMat);
    shaft.position.set(cx, deckHeight + 1.44, colFrontZ);
    shaft.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.26), trimMat);
    cap.position.set(cx, deckHeight + 2.42, colFrontZ);
    porch.add(pier, shaft, cap);
  }

  // Spindle railings flanking the central steps + side return rails
  const spanOuter = Math.abs(colXs[1] - colXs[0]) - 0.18;
  for (const side of [-1, 1]) {
    const midX = side * ((Math.abs(colXs[0]) + 0.94) / 2);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(spanOuter, 0.09, 0.11), trimMat);
    topRail.position.set(midX, deckHeight + 0.84, colFrontZ);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(spanOuter, 0.07, 0.09), trimMat);
    botRail.position.set(midX, deckHeight + 0.16, colFrontZ);
    porch.add(topRail, botRail);

    const picketCount = 5;
    for (let i = 0; i < picketCount; i++) {
      const px = midX - spanOuter * 0.4 + (i / (picketCount - 1)) * (spanOuter * 0.8);
      const picket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.66, 0.055), trimMat);
      picket.position.set(px, deckHeight + 0.5, colFrontZ);
      porch.add(picket);
    }

    // Side return railing back toward house wall
    const sideX = side * (porchWidth / 2 - 0.22);
    const sideSpan = porchDepth - 0.36;
    const sideTop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, sideSpan), trimMat);
    sideTop.position.set(sideX, deckHeight + 0.84, sideSpan / 2 + 0.06);
    const sideBot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, sideSpan), trimMat);
    sideBot.position.set(sideX, deckHeight + 0.16, sideSpan / 2 + 0.06);
    porch.add(sideTop, sideBot);
    for (let sz = 0.32; sz <= sideSpan - 0.15; sz += 0.28) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.66, 0.055), trimMat);
      sp.position.set(sideX, deckHeight + 0.5, sz);
      porch.add(sp);
    }
  }

  // Porch header beam + sloped shingled overhang roof + pediment gable over steps
  const beam = new THREE.Mesh(new THREE.BoxGeometry(porchWidth + 0.18, 0.22, 0.22), trimMat);
  beam.position.set(0, deckHeight + 2.54, colFrontZ);
  beam.castShadow = true;

  const pRoof = new THREE.Mesh(new THREE.BoxGeometry(porchWidth + 0.52, 0.16, porchDepth + 0.44), shingleMat);
  pRoof.position.set(0, deckHeight + 2.86, porchDepth / 2 + 0.12);
  pRoof.rotation.x = 0.22;
  pRoof.castShadow = true;

  const fasciaFront = new THREE.Mesh(new THREE.BoxGeometry(porchWidth + 0.56, 0.14, 0.08), trimMat);
  fasciaFront.position.set(0, deckHeight + 2.63, porchDepth + 0.32);

  // Gable pediment above the center stairs
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.05, 0);
  gableShape.lineTo(1.05, 0);
  gableShape.lineTo(0, 0.72);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.42, bevelEnabled: false });
  const pediment = new THREE.Mesh(gableGeo, trimMat);
  pediment.position.set(0, deckHeight + 2.64, porchDepth - 0.22);
  pediment.castShadow = true;
  porch.add(beam, pRoof, fasciaFront, pediment);

  if (snowOnRoof) {
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.88 });
    const snowSlope = new THREE.Mesh(new THREE.BoxGeometry(porchWidth + 0.56, 0.1, porchDepth + 0.46), snowMat);
    snowSlope.position.set(0, deckHeight + 2.96, porchDepth / 2 + 0.12);
    snowSlope.rotation.x = 0.22;
    porch.add(snowSlope);
  }

  // Paneled front door + transom window + brass knob + kickplate at z = 0.04
  const doorCasing = new THREE.Mesh(new THREE.BoxGeometry(1.44, 2.38, 0.12), trimMat);
  doorCasing.position.set(0, deckHeight + 1.19, 0.04);
  const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.92, 0.14), doorMat);
  doorSlab.position.set(0, deckHeight + 0.96, 0.05);
  const transomGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.28, 0.15),
    new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
      roughness: 0.15,
    })
  );
  transomGlass.position.set(0, deckHeight + 2.12, 0.05);

  // Raised door panels + brass hardware
  for (const py of [deckHeight + 0.54, deckHeight + 1.42]) {
    for (const px of [-0.24, 0.24]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.58, 0.04), doorMat);
      panel.position.set(px, py, 0.12);
      porch.add(panel);
    }
  }
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), brassMat);
  knob.position.set(0.4, deckHeight + 0.96, 0.16);
  const kickplate = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 0.03), brassMat);
  kickplate.position.set(0, deckHeight + 0.12, 0.12);
  porch.add(doorCasing, doorSlab, transomGlass, knob, kickplate);

  // Wall-mounted warm porch lantern beside front door (emissive only to preserve PointLight budget)
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.18), ironMat);
  bracket.position.set(0.96, deckHeight + 1.88, 0.1);
  const lanternGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.24, 0.16),
    new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fbbf24',
      emissiveIntensity: 1.75,
      roughness: 0.2,
    })
  );
  lanternGlass.position.set(0.96, deckHeight + 1.74, 0.18);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.11, 4), ironMat);
  lanternCap.rotation.y = Math.PI / 4;
  lanternCap.position.set(0.96, deckHeight + 1.91, 0.18);
  porch.add(bracket, lanternGlass, lanternCap);

  // Welcome mat + flanking potted porch planters
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.03, 0.56),
    new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.94 })
  );
  mat.position.set(0, deckHeight + 0.02, 0.52);
  porch.add(mat);

  const potMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.72 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
  for (const px of [-1.42, 1.42]) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.28, 10), potMat);
    pot.position.set(px, deckHeight + 0.15, 0.48);
    pot.castShadow = true;
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), leafMat);
    bush.position.set(px, deckHeight + 0.4, 0.48);
    bush.castShadow = true;
    porch.add(pot, bush);
  }

  return porch;
}

interface SuburbanHouseOptions {
  wallColor?: string;
  roofColor?: string;
  shutterColor?: string;
  doorColor?: string;
  trimColor?: string;
  litUpper?: boolean;
  snowOnRoof?: boolean;
  bodyW?: number;
  bodyH?: number;
  bodyD?: number;
  withMailbox?: boolean;
  withWalkway?: boolean;
  maxAnisotropy?: number;
}

function buildDetailedSuburbanHouse(opts: SuburbanHouseOptions = {}): THREE.Group {
  const {
    wallColor = '#475569',
    roofColor = '#1e293b',
    shutterColor = '#1e3a5f',
    doorColor = '#7c2d12',
    trimColor = '#f8fafc',
    litUpper = true,
    snowOnRoof = false,
    bodyW = 7.4,
    bodyH = 4.6,
    bodyD = 5.4,
    withMailbox = true,
    withWalkway = true,
    maxAnisotropy = 4,
  } = opts;

  const house = new THREE.Group();
  const foundationH = 0.48;
  const eaveY = foundationH + bodyH;
  const ridgeRaise = 2.15;

  const sidingMat = new THREE.MeshStandardMaterial({
    map: createClapboardSidingTexture(wallColor, maxAnisotropy, 3, 3),
    roughness: 0.78,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: createStoneMasonryTexture('#64748b', '#334155', maxAnisotropy, 4, 1),
    roughness: 0.9,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.45 });
  const shingleMat = new THREE.MeshStandardMaterial({
    map: createRoofShingleTexture(roofColor, maxAnisotropy, 5, 3),
    roughness: 0.76,
  });

  // Stone foundation plinth
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(bodyW + 0.16, foundationH, bodyD + 0.16),
    stoneMat
  );
  foundation.position.set(0, foundationH / 2, 0);
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  house.add(foundation);

  // Main clapboard siding body
  const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyD), sidingMat);
  body.position.set(0, foundationH + bodyH / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  house.add(body);

  // Corner vertical trim boards + mid-floor horizontal belt trim
  for (const cx of [-bodyW / 2 + 0.04, bodyW / 2 - 0.04]) {
    for (const cz of [-bodyD / 2 + 0.04, bodyD / 2 - 0.04]) {
      const corner = new THREE.Mesh(new THREE.BoxGeometry(0.18, bodyH, 0.18), trimMat);
      corner.position.set(cx, foundationH + bodyH / 2, cz);
      house.add(corner);
    }
  }
  const belt = new THREE.Mesh(new THREE.BoxGeometry(bodyW + 0.1, 0.14, bodyD + 0.1), trimMat);
  belt.position.set(0, foundationH + bodyH * 0.52, 0);
  house.add(belt);

  // Gable end triangular wall prisms (along X)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-bodyD / 2, 0);
  gableShape.lineTo(bodyD / 2, 0);
  gableShape.lineTo(0, ridgeRaise);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW, bevelEnabled: false });
  const gables = new THREE.Mesh(gableGeo, sidingMat);
  gables.rotation.y = Math.PI / 2;
  gables.position.set(-bodyW / 2, eaveY, 0);
  gables.castShadow = true;
  house.add(gables);

  // Overhanging pitched roof slabs + ridge cap + eave soffit trim
  const overhangZ = 0.44;
  const overhangX = 0.46;
  const pitch = Math.atan2(ridgeRaise, bodyD / 2);
  const slopeHalfRun = bodyD / 2 + overhangZ;
  const slopeLen = Math.hypot(ridgeRaise * (slopeHalfRun / (bodyD / 2)), slopeHalfRun);

  for (const side of [-1, 1]) {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW + overhangX * 2, 0.18, slopeLen),
      shingleMat
    );
    const midRun = slopeHalfRun * 0.5;
    const midDrop = (midRun / (bodyD / 2)) * ridgeRaise;
    slab.position.set(0, eaveY + ridgeRaise - midDrop + 0.04, side * midRun);
    slab.rotation.x = side * pitch;
    slab.castShadow = true;
    slab.receiveShadow = true;
    house.add(slab);

    if (snowOnRoof) {
      const snowMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.88 });
      const snowSlab = new THREE.Mesh(
        new THREE.BoxGeometry(bodyW + overhangX * 2 + 0.06, 0.1, slopeLen + 0.04),
        snowMat
      );
      snowSlab.position.set(0, eaveY + ridgeRaise - midDrop + 0.16, side * midRun);
      snowSlab.rotation.x = side * pitch;
      house.add(snowSlab);
    }
  }

  const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(bodyW + overhangX * 2 + 0.04, 0.16, 0.24), trimMat);
  ridgeCap.position.set(0, eaveY + ridgeRaise + 0.08, 0);
  house.add(ridgeCap);

  // Gabled front dormer on upper roof slope
  const dormer = new THREE.Group();
  dormer.position.set(0, eaveY + 0.35, bodyD * 0.25);
  const dormerBox = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.1, 1.25), sidingMat);
  dormerBox.castShadow = true;
  const dRoofL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 1.5), shingleMat);
  dRoofL.position.set(-0.4, 0.72, 0.04);
  dRoofL.rotation.z = 0.56;
  const dRoofR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 1.5), shingleMat);
  dRoofR.position.set(0.4, 0.72, 0.04);
  dRoofR.rotation.z = -0.56;
  const dormerWin = buildDetailedWindowGroup({
    width: 0.96,
    height: 0.86,
    trimColor,
    lit: litUpper,
    panesX: 2,
    panesY: 2,
    maxAnisotropy,
  });
  dormerWin.position.set(0, -0.02, 0.62);
  dormer.add(dormerBox, dRoofL, dRoofR, dormerWin);
  house.add(dormer);

  // Stone chimney rising through right roof slope
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.86, 3.0, 0.86), stoneMat);
  chimney.position.set(bodyW / 2 - 1.1, eaveY + 1.25, -0.55);
  chimney.castShadow = true;
  const chCap = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.16, 1.04), trimMat);
  chCap.position.set(bodyW / 2 - 1.1, eaveY + 2.8, -0.55);
  const flue = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.2, 0.32, 10),
    new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.82 })
  );
  flue.position.set(bodyW / 2 - 1.1, eaveY + 3.02, -0.55);
  house.add(chimney, chCap, flue);

  // Covered front porch at front wall (z = bodyD / 2)
  const porch = buildFrontPorchGroup({
    porchWidth: Math.min(4.4, bodyW * 0.56),
    porchDepth: 1.75,
    deckHeight: foundationH,
    trimColor,
    roofColor,
    doorColor,
    snowOnRoof,
    maxAnisotropy,
  });
  porch.position.set(0, 0, bodyD / 2);
  house.add(porch);

  // Front facade framed windows (flanking porch on 1st & 2nd floor)
  const frontWinX = bodyW * 0.34;
  for (const side of [-1, 1]) {
    const winLower = buildDetailedWindowGroup({
      width: 1.18,
      height: 1.34,
      trimColor,
      shutterColor,
      lit: true,
      flowerBox: true,
      panesX: 2,
      panesY: 2,
      maxAnisotropy,
    });
    winLower.position.set(side * frontWinX, foundationH + 1.35, bodyD / 2);
    house.add(winLower);

    const winUpper = buildDetailedWindowGroup({
      width: 1.08,
      height: 1.14,
      trimColor,
      shutterColor,
      lit: litUpper,
      panesX: 2,
      panesY: 2,
      maxAnisotropy,
    });
    winUpper.position.set(side * frontWinX, foundationH + 3.5, bodyD / 2);
    house.add(winUpper);

    // Shrubs tucked beneath front windows beside porch
    const shrub = buildShrubCluster(0.95, snowOnRoof ? '#14532d' : '#166534');
    shrub.position.set(side * frontWinX, 0, bodyD / 2 + 0.52);
    house.add(shrub);
  }

  // Side wall windows (2 per side so side camera shots look rich)
  for (const side of [-1, 1]) {
    for (const wy of [foundationH + 1.4, foundationH + 3.5]) {
      const sideWin = buildDetailedWindowGroup({
        width: 1.16,
        height: 1.18,
        trimColor,
        shutterColor,
        lit: wy < 3 || litUpper,
        panesX: 2,
        panesY: 2,
        maxAnisotropy,
      });
      sideWin.rotation.y = side * (Math.PI / 2);
      sideWin.position.set(side * (bodyW / 2), wy, 0.3);
      house.add(sideWin);
    }
  }

  // Front stepping-stone walkway leading straight from porch steps toward sidewalk gate
  if (withWalkway) {
    const paverMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.82 });
    for (let i = 0; i < 3; i++) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.05, 0.44), paverMat);
      stone.position.set(0, 0.025, bodyD / 2 + 2.85 + i * 0.56);
      stone.receiveShadow = true;
      house.add(stone);
    }
  }

  // Yard mailbox near the front walkway (inside yard behind fence)
  if (withMailbox) {
    const postMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const boxMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.35 });
    const mPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.05, 0.11), postMat);
    mPost.position.set(1.26, 0.525, bodyD / 2 + 2.95);
    mPost.castShadow = true;
    const mBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.44), boxMat);
    mBox.position.set(1.26, 1.1, bodyD / 2 + 2.95);
    const mFlag = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.18, 0.06),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 })
    );
    mFlag.position.set(1.39, 1.18, bodyD / 2 + 3.03);
    house.add(mPost, mBox, mFlag);
  }

  return house;
}

// ============================================================================
// UNIFIED CONNECTED TOWN WORLD (Single Continuous 3D Map With All Districts)
// ============================================================================

export const WORLD_ZONES: Record<string, [number, number, number]> = {
  loc_full_town: [0, 0, 0],
  loc_town_square: [0, 0, 0],
  loc_bakery: [-18, 0, -4],
  loc_hospital_entrance: [18, 0, -4],
  loc_town_hall: [0, 0, -26],
  loc_midnight_bathroom: [-20, 0, -26],
  loc_basement_stairs: [-34, 0, -26],
  loc_suburban_street: [0, 0, 26],
  loc_playground: [-22, 0, 26],
  loc_school_hallway: [20, 0, 24],
  loc_dark_classroom: [32, 0, 24],
  loc_industrial_slum: [0, 0, -58],
  loc_selection_hall: [32, 0, -54],
  loc_neon_corridor: [32, 0, -82],
  loc_sky_island: [0, 22, -56],
  loc_bedroom: [-36, 0, -4],
  loc_cafeteria: [36, 0, -4],
  loc_snow_town: [-36, 0, -56],
  loc_snow_mountain: [36, 0, -56],
  loc_boardroom: [36, 0, -26],
};

export function getZoneOrigin(locationPresetId?: string): [number, number, number] {
  if (!locationPresetId) return [0, 0, 0];
  return WORLD_ZONES[locationPresetId] ?? [0, 0, 0];
}

export interface StageBuildResult {
  group: THREE.Group;
  colliders: THREE.Object3D[];
  flickerLights: THREE.PointLight[];
}

export function buildUnifiedTownWorld(maxAnisotropy = 4): StageBuildResult {
  const world = new THREE.Group();
  const colliders: THREE.Object3D[] = [];
  const flickerLights: THREE.PointLight[] = [];

  // 1. Continuous 240x240 Base Terrain + Connected Arterial Road Network
  const grassTex = createGrassTexture('#254d26', maxAnisotropy, 44);
  const terrain = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94 })
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.set(0, -0.02, -20);
  terrain.receiveShadow = true;
  world.add(terrain);

  const roadMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 });
  const swMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78 });
  const dashMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 });

  // Main North-South Avenue (connects Suburban Street z=+48 -> Town Square z=0 -> Lower Grid z=-88)
  const mainRoad = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.04, 150), roadMat);
  mainRoad.position.set(0, 0.005, -22);
  mainRoad.receiveShadow = true;
  world.add(mainRoad);

  for (let z = -88; z <= 46; z += 4.5) {
    // Keep Town Hall doorway & Town Square crosswalk clear
    if (z > -34 && z < -18) continue;
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 2.0), dashMat);
    dash.position.set(0, 0.015, z);
    world.add(dash);
  }

  // East-West Cross Streets (z = +10 connecting Bakery / Square / Hospital, and z = -14 north avenue)
  const crossSouth = new THREE.Mesh(new THREE.BoxGeometry(84, 0.04, 5.2), roadMat);
  crossSouth.position.set(0, 0.005, 11);
  crossSouth.receiveShadow = true;
  const crossNorth = new THREE.Mesh(new THREE.BoxGeometry(92, 0.04, 5.2), roadMat);
  crossNorth.position.set(0, 0.005, -14);
  crossNorth.receiveShadow = true;
  const crossFarNorth = new THREE.Mesh(new THREE.BoxGeometry(92, 0.04, 5.2), roadMat);
  crossFarNorth.position.set(14, 0.005, -39);
  crossFarNorth.receiveShadow = true;
  world.add(crossSouth, crossNorth, crossFarNorth);

  // Connecting Sidewalk Strips
  for (const sx of [-4.4, 4.4]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 140), swMat);
    sw.position.set(sx, 0.04, -22);
    sw.receiveShadow = true;
    world.add(sw);
  }

  // Perimeter Town Trees along avenues
  const treeCoords: [number, number][] = [
    [-12, 16],
    [12, 16],
    [-14, -10],
    [14, -10],
    [-28, 8],
    [28, 8],
    [-28, -18],
    [28, -18],
    [-15, -36],
    [15, -36],
  ];
  for (const [tx, tz] of treeCoords) {
    const tree = buildLayeredTree(1.85, false, maxAnisotropy);
    tree.position.set(tx, 0, tz);
    world.add(tree);
  }

  const mountZone = (presetId: string, config: LocationConfig) => {
    const built = buildLocationStage(config, maxAnisotropy, true);
    const [zx, zy, zz] = getZoneOrigin(presetId);
    built.group.position.set(zx, zy, zz);
    world.add(built.group);
    colliders.push(...built.colliders);
    flickerLights.push(...built.flickerLights);
  };

  // Mount every single district into the unified connected world
  mountZone('loc_town_square', {
    template: 'town_square',
    wallColor: '#7c2d12',
    floorColor: '#475569',
    fogColor: '#1e293b',
    fogDensity: 0.015,
  });
  mountZone('loc_bakery', {
    template: 'bakery',
    wallColor: '#78350f',
    floorColor: '#e7e5e4',
    fogColor: '#1c1917',
    fogDensity: 0.02,
  });
  mountZone('loc_hospital_entrance', {
    template: 'hospital_entrance',
    wallColor: '#f1f5f9',
    floorColor: '#cbd5e1',
    fogColor: '#0f172a',
    fogDensity: 0.016,
  });
  mountZone('loc_town_hall', {
    template: 'town_hall',
    wallColor: '#334155',
    floorColor: '#451a03',
    fogColor: '#09090d',
    fogDensity: 0.025,
  });
  mountZone('loc_midnight_bathroom', {
    template: 'midnight_bathroom',
    wallColor: '#1e293b',
    floorColor: '#334155',
    fogColor: '#080b10',
    fogDensity: 0.045,
  });
  mountZone('loc_basement_stairs', {
    template: 'basement_stairs',
    wallColor: '#292524',
    floorColor: '#1c1917',
    fogColor: '#070606',
    fogDensity: 0.055,
  });
  mountZone('loc_suburban_street', {
    template: 'suburban_street',
    wallColor: '#1f2937',
    floorColor: '#111827',
    fogColor: '#07090f',
    fogDensity: 0.035,
  });
  mountZone('loc_playground', {
    template: 'playground',
    wallColor: '#92400e',
    floorColor: '#234d20',
    fogColor: '#1e293b',
    fogDensity: 0.014,
  });
  mountZone('loc_school_hallway', {
    template: 'school_hallway',
    wallColor: '#27272a',
    floorColor: '#18181b',
    fogColor: '#09090d',
    fogDensity: 0.04,
  });
  mountZone('loc_dark_classroom', {
    template: 'dark_classroom',
    wallColor: '#1e242b',
    floorColor: '#3f2e21',
    fogColor: '#090d14',
    fogDensity: 0.038,
  });
  mountZone('loc_industrial_slum', {
    template: 'industrial_slum',
    wallColor: '#7c2d12',
    floorColor: '#334155',
    fogColor: '#1e293b',
    fogDensity: 0.01,
  });
  mountZone('loc_selection_hall', {
    template: 'selection_hall',
    wallColor: '#1e1b4b',
    floorColor: '#111827',
    fogColor: '#0f172a',
    fogDensity: 0.012,
  });
  mountZone('loc_neon_corridor', {
    template: 'neon_corridor',
    wallColor: '#1e1b4b',
    floorColor: '#09090b',
    fogColor: '#09090d',
    fogDensity: 0.018,
  });
  mountZone('loc_sky_island', {
    template: 'sky_island',
    wallColor: '#f8fafc',
    floorColor: '#4ade80',
    fogColor: '#93c5fd',
    fogDensity: 0.006,
  });
  mountZone('loc_bedroom', {
    template: 'bedroom',
    wallColor: '#4bb3db',
    floorColor: '#a16207',
    fogColor: '#7dd3fc',
    fogDensity: 0.004,
  });
  mountZone('loc_cafeteria', {
    template: 'cafeteria',
    wallColor: '#fef3c7',
    floorColor: '#e2e8f0',
    fogColor: '#fef3c7',
    fogDensity: 0.005,
  });
  mountZone('loc_snow_town', {
    template: 'snow_town',
    wallColor: '#f8fafc',
    floorColor: '#e0f2fe',
    fogColor: '#bae6fd',
    fogDensity: 0.008,
  });
  mountZone('loc_snow_mountain', {
    template: 'snow_mountain',
    wallColor: '#cbd5e1',
    floorColor: '#e2e8f0',
    fogColor: '#bae6fd',
    fogDensity: 0.01,
  });
  mountZone('loc_boardroom', {
    template: 'boardroom',
    wallColor: '#f1f5f9',
    floorColor: '#78350f',
    fogColor: '#cbd5e1',
    fogDensity: 0.006,
  });

  return { group: world, colliders, flickerLights };
}

export function buildLocationStage(
  config: LocationConfig,
  maxAnisotropy = 4,
  unifiedMode = false
): StageBuildResult {
  if (config.template === 'full_town') {
    return buildUnifiedTownWorld(maxAnisotropy);
  }

  const group = new THREE.Group();
  const colliders: THREE.Object3D[] = [];
  const flickerLights: THREE.PointLight[] = [];

  const wallTex = createWallPanelTexture(config.wallColor, maxAnisotropy);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.82,
    metalness: 0.05,
  });

  if (config.template === 'suburban_street') {
    if (!unifiedMode) {
      const groundGeo = new THREE.PlaneGeometry(140, 140);
      const grassTex = createGrassTexture('#2e6f31', maxAnisotropy, 28);
      const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 });
      const ground = new THREE.Mesh(groundGeo, grassMat);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      group.add(ground);
    }

    const spanZ = unifiedMode ? 28 : 140;
    const roadMat = new THREE.MeshStandardMaterial({ color: config.floorColor || '#1e293b', roughness: 0.86 });
    const road = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.05, spanZ), roadMat);
    road.position.y = 0.025;
    road.receiveShadow = true;
    group.add(road);

    const lineMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 });
    const startZ = unifiedMode ? -12 : -50;
    const endZ = unifiedMode ? 12 : 50;
    for (let z = startZ; z <= endZ; z += 4.5) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 2.2), lineMat);
      dash.position.set(0, 0.03, z);
      group.add(dash);
    }

    const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78 });
    const swL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, spanZ), sidewalkMat);
    swL.position.set(-4.6, 0.07, 0);
    swL.receiveShadow = true;
    const swR = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, spanZ), sidewalkMat);
    swR.position.set(4.6, 0.07, 0);
    swR.receiveShadow = true;
    group.add(swL, swR);

    const houseZs = unifiedMode ? [-7, 7] : [-28, -14, 0, 14];
    const picketMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.52 });
    const fStart = unifiedMode ? -12 : -32;
    const fEnd = unifiedMode ? 12 : 20;
    for (const side of [-1, 1]) {
      const fx = side * 6.05;
      // Split fence rails cleanly around every house walkway gate
      let segStart = fStart;
      const gateHalfW = 1.05;
      for (const hz of [...houseZs, fEnd + gateHalfW + 0.1]) {
        const segEnd = Math.min(fEnd, hz - gateHalfW);
        if (segEnd - segStart > 0.2) {
          const segLen = segEnd - segStart;
          const midZ = (segStart + segEnd) / 2;
          const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, segLen), picketMat);
          railTop.position.set(fx, 0.68, midZ);
          const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, segLen), picketMat);
          railBot.position.set(fx, 0.28, midZ);
          group.add(railTop, railBot);
        }
        segStart = hz + gateHalfW;
      }
      for (let z = fStart; z <= fEnd; z += 0.62) {
        if (houseZs.some((hz) => Math.abs(z - hz) < 1.0)) continue;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 0.14), picketMat);
        post.position.set(fx, 0.425, z);
        post.castShadow = true;
        group.add(post);
      }
      // Chunky gate posts framing each walkway opening
      for (const hz of houseZs) {
        for (const gz of [hz - 1.05, hz + 1.05]) {
          const gatePost = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.02, 0.18), picketMat);
          gatePost.position.set(fx, 0.51, gz);
          gatePost.castShadow = true;
          group.add(gatePost);
        }
      }
    }

    for (let z = -10; z <= 10; z += 10) {
      const lamp = buildRobloxProp({ style: 'streetlamp', primaryColor: '#18181b' }, maxAnisotropy);
      lamp.position.set(-4.1, 0.14, z);
      group.add(lamp);
      colliders.push(lamp);

      const light = new THREE.PointLight('#fde68a', 4.6, 14, 2);
      light.position.set(-3.3, 4.1, z);
      group.add(light);
      if (z === -10) flickerLights.push(light);
    }

    const housePalettes = [
      { wall: '#475569', roof: '#0f172a', shutter: '#1e3a8a', door: '#7c2d12' },
      { wall: '#64748b', roof: '#1e293b', shutter: '#14532d', door: '#991b1b' },
      { wall: '#78716c', roof: '#27272a', shutter: '#7c2d12', door: '#1e3a8a' },
      { wall: '#3f5f6b', roof: '#18181b', shutter: '#334155', door: '#92400e' },
    ];

    let houseIdx = 0;
    for (const side of [-1, 1]) {
      for (const z of houseZs) {
        const pal = housePalettes[houseIdx % housePalettes.length];
        const house = buildDetailedSuburbanHouse({
          wallColor: pal.wall,
          roofColor: pal.roof,
          shutterColor: pal.shutter,
          doorColor: pal.door,
          litUpper: houseIdx % 2 === 0,
          bodyW: 7.4,
          bodyH: 4.5,
          bodyD: 5.4,
          maxAnisotropy,
        });
        house.position.set(side * 12.2, 0, z);
        house.rotation.y = -side * (Math.PI / 2);
        group.add(house);
        colliders.push(house);
        houseIdx++;
      }

      // Lush yard trees nestled between suburban houses
      const treeZs = unifiedMode ? [0] : [-21, -7, 7];
      for (const tz of treeZs) {
        const tree = buildLayeredTree(1.85, false, maxAnisotropy);
        tree.position.set(side * 9.8, 0, tz);
        group.add(tree);
      }
    }

    const stopPost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.7, 8),
      new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.35 })
    );
    stopPost.position.set(5.3, 1.35, -3.5);
    const stopSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('stop_sign.png', maxAnisotropy),
        transparent: true,
        alphaTest: 0.1,
        side: THREE.DoubleSide,
      })
    );
    stopSign.position.set(5.3, 2.45, -3.44);
    group.add(stopPost, stopSign);

    return { group, colliders, flickerLights };
  }

  if (config.template === 'town_square') {
    if (!unifiedMode) {
      const grassTex = createGrassTexture('#1f3b22', maxAnisotropy, 24);
      const grass = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92 })
      );
      grass.rotation.x = -Math.PI / 2;
      grass.receiveShadow = true;
      group.add(grass);
    }

    const cobbleTex = createCobbleTexture(config.floorColor, maxAnisotropy, 10);
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.08, 22),
      new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.8 })
    );
    plaza.position.set(0, 0.04, -2);
    plaza.receiveShadow = true;
    group.add(plaza);

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.09, unifiedMode ? 24 : 120),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 })
    );
    road.position.set(0, 0.045, -1);
    road.receiveShadow = true;
    group.add(road);

    const stripeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.7 });
    for (let x = -2.2; x <= 2.2; x += 0.9) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.02, 1.8), stripeMat);
      bar.position.set(x, 0.095, 1.5);
      group.add(bar);
    }

    const brickTexA = createBrickTexture('#7c2d12', '#27272a', maxAnisotropy, 4, 3);
    const brickTexB = createBrickTexture('#334155', '#18181b', maxAnisotropy, 4, 3);
    const stoneTrimMat = new THREE.MeshStandardMaterial({
      map: createStoneMasonryTexture('#64748b', '#334155', maxAnisotropy, 4, 1),
      roughness: 0.85,
    });
    const corniceMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 });
    const darkDoorMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.25 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.8, roughness: 0.25 });

    const shopSpecs = [
      { x: -7.5, z: -7, label: 'BOOKSTORE', tex: brickTexA, awning: '#dc2626' },
      { x: -7.5, z: 2, label: 'MARKET', tex: brickTexB, awning: '#0284c7' },
      { x: 7.5, z: -7, label: 'CAFE', tex: brickTexB, awning: '#d97706' },
      { x: 7.5, z: 2, label: 'DINER', tex: brickTexA, awning: '#059669' },
    ];
    for (const shop of shopSpecs) {
      const shopGroup = new THREE.Group();
      shopGroup.position.set(shop.x, 0, shop.z);
      shopGroup.rotation.y = shop.x < 0 ? Math.PI / 2 : -Math.PI / 2;

      const brickMat = new THREE.MeshStandardMaterial({ map: shop.tex, roughness: 0.8 });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.16, 0.38, 5.36), stoneTrimMat);
      plinth.position.set(0, 0.19, 0);
      plinth.receiveShadow = true;

      const building = new THREE.Mesh(new THREE.BoxGeometry(7.0, 5.3, 5.2), brickMat);
      building.position.set(0, 2.85, 0);
      building.castShadow = true;
      building.receiveShadow = true;

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(7.36, 0.34, 5.56), corniceMat);
      cornice.position.set(0, 5.55, 0);
      cornice.castShadow = true;

      // Brick pilasters framing facade bays
      for (const px of [-3.35, -1.05, 1.05, 3.35]) {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.26, 5.1, 0.18), corniceMat);
        pilaster.position.set(px, 2.8, 2.62);
        shopGroup.add(pilaster);
      }

      // Recessed center shop doorway + glass panels + brass handles
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 2.45, 0.14), corniceMat);
      doorFrame.position.set(0, 1.32, 2.62);
      const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.18, 0.16), darkDoorMat);
      doorLeaf.position.set(0, 1.24, 2.64);
      const doorGlass = new THREE.Mesh(
        new THREE.BoxGeometry(1.06, 1.48, 0.18),
        new THREE.MeshStandardMaterial({
          map: createWindowGlassTexture(true, '#1e293b', maxAnisotropy),
          emissive: '#fbbf24',
          emissiveIntensity: 0.5,
          roughness: 0.14,
        })
      );
      doorGlass.position.set(0, 1.38, 2.65);
      for (const hx of [-0.12, 0.12]) {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.08), brassMat);
        handle.position.set(hx, 1.15, 2.75);
        shopGroup.add(handle);
      }
      shopGroup.add(plinth, building, cornice, doorFrame, doorLeaf, doorGlass);

      // Ground-floor wide storefront display windows (left & right of shop door)
      for (const wx of [-2.2, 2.2]) {
        const displayWin = buildDetailedWindowGroup({
          width: 1.75,
          height: 1.65,
          trimColor: '#e2e8f0',
          lit: true,
          panesX: 3,
          panesY: 2,
          emissiveIntensity: 0.78,
          maxAnisotropy,
        });
        displayWin.position.set(wx, 1.5, 2.62);
        shopGroup.add(displayWin);
      }

      // Striped pitched canvas awning + wrought-iron brackets
      const awningTex = createStripedAwningTexture(shop.awning, '#f8fafc', maxAnisotropy, 7);
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(6.6, 0.14, 1.45),
        new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.55 })
      );
      awning.position.set(0, 2.78, 3.22);
      awning.rotation.x = 0.32;
      awning.castShadow = true;
      shopGroup.add(awning);

      // Shop sign above awning
      const signTex = createShopSignTexture(shop.label, '#09090b', '#fde68a', maxAnisotropy);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(3.5, 0.72, 0.14),
        new THREE.MeshStandardMaterial({ map: signTex, emissive: '#fef08a', emissiveIntensity: 0.3 })
      );
      sign.position.set(0, 3.55, 2.7);
      shopGroup.add(sign);

      // Second-floor paired framed windows
      for (const wx of [-2.2, 0, 2.2]) {
        const upperWin = buildDetailedWindowGroup({
          width: 1.05,
          height: 1.15,
          trimColor: '#e2e8f0',
          lit: wx !== 0,
          panesX: 2,
          panesY: 2,
          maxAnisotropy,
        });
        upperWin.position.set(wx, 4.55, 2.62);
        shopGroup.add(upperWin);
      }

      // Flanking storefront potted planters
      for (const px of [-1.05, 1.05]) {
        const planter = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.42, 0.42),
          new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.75 })
        );
        planter.position.set(px, 0.25, 2.92);
        const shrub = buildShrubCluster(0.65);
        shrub.position.set(px, 0.44, 2.92);
        shopGroup.add(planter, shrub);
      }

      group.add(shopGroup);
      colliders.push(building);
    }

    const woodTex = createWoodPlankTexture('#78350f', maxAnisotropy, 2, 1);
    const ironMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.65, roughness: 0.35 });
    for (const z of [-9, 4]) {
      const lampL = buildRobloxProp({ style: 'streetlamp', primaryColor: '#18181b' }, maxAnisotropy);
      lampL.position.set(-3.6, 0.08, z);

      const benchGroup = new THREE.Group();
      benchGroup.position.set(3.8, 0.08, z);
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.1, 2.1),
        new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 })
      );
      seat.position.y = 0.42;
      seat.castShadow = true;
      const backrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.5, 2.1),
        new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 })
      );
      backrest.position.set(0.28, 0.72, 0);
      for (const lz of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.42, 0.1), ironMat);
        leg.position.set(0, 0.21, lz);
        benchGroup.add(leg);
      }
      benchGroup.add(seat, backrest);
      group.add(lampL, benchGroup);
      colliders.push(lampL, benchGroup);
    }

    return { group, colliders, flickerLights };
  }

  if (config.template === 'bakery') {
    const roomW = 9.4;
    const roomD = 11.0;
    const roomH = 4.4;

    const tileTex = createTileFloorTexture('#e7e5e4', '#78350f', maxAnisotropy, 9);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.38, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.02;
    floor.receiveShadow = true;
    group.add(floor);

    const brickTex = createBrickTexture(config.wallColor, '#27272a', maxAnisotropy, 5, 3);
    const bWallMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.78 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), bWallMat);
    backWall.position.set(0, roomH / 2, -roomD / 2);
    backWall.receiveShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), bWallMat);
    leftWall.position.set(-roomW / 2, roomH / 2, 0);
    leftWall.receiveShadow = true;
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), bWallMat);
    rightWall.position.set(roomW / 2, roomH / 2, 0);
    rightWall.receiveShadow = true;
    group.add(backWall, leftWall, rightWall);
    colliders.push(backWall, leftWall, rightWall);

    // Bakery Striped Awning, Cornice Trim, and Side Framed Bay Windows
    const bakeryAwningTex = createStripedAwningTexture('#ec4899', '#fdf2f8', maxAnisotropy, 9);
    const extAwning = new THREE.Mesh(
      new THREE.BoxGeometry(roomW + 0.5, 0.16, 1.5),
      new THREE.MeshStandardMaterial({ map: bakeryAwningTex, roughness: 0.48 })
    );
    extAwning.position.set(0, roomH - 0.35, roomD / 2 + 0.52);
    extAwning.rotation.x = 0.28;
    extAwning.castShadow = true;
    const cornice = new THREE.Mesh(
      new THREE.BoxGeometry(roomW + 0.3, 0.26, roomD + 0.3),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.55 })
    );
    cornice.position.set(0, roomH + 0.1, 0);
    group.add(extAwning, cornice);

    for (const side of [-1, 1]) {
      for (const wz of [-2.4, 2.0]) {
        const bayWin = buildDetailedWindowGroup({
          width: 2.0,
          height: 1.65,
          trimColor: '#fef3c7',
          lit: true,
          curtainColor: '#be185d',
          flowerBox: true,
          panesX: 3,
          panesY: 2,
          maxAnisotropy,
        });
        bayWin.rotation.y = -side * (Math.PI / 2);
        bayWin.position.set(side * (roomW / 2 - 0.16), 2.25, wz);
        group.add(bayWin);
      }
    }

    const woodTex = createWoodPlankTexture('#92400e', maxAnisotropy, 3, 2);
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.05, 1.05),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65 })
    );
    counter.position.set(-0.6, 0.525, -2.5);
    counter.castShadow = true;
    counter.receiveShadow = true;

    const glassCase = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.72, 0.85),
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.38,
        roughness: 0.1,
        metalness: 0.1,
      })
    );
    glassCase.position.set(-1.3, 1.41, -2.5);
    group.add(counter, glassCase);
    colliders.push(counter);

    const pastryColors = ['#f59e0b', '#ec4899', '#d97706', '#fef08a', '#78350f'];
    for (let i = 0; i < 5; i++) {
      const pastry = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: pastryColors[i], roughness: 0.55 })
      );
      pastry.position.set(-2.3 + i * 0.5, 1.15, -2.5);
      pastry.castShadow = true;
      group.add(pastry);
    }

    const shelfMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 });
    for (const sy of [1.4, 2.2]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.1, 0.5), shelfMat);
      shelf.position.set(0, sy, -5.05);
      group.add(shelf);
    }
    const signTex = createShopSignTexture('SWEET BAKERY', '#451a03', '#fde68a', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.85, 0.12),
      new THREE.MeshStandardMaterial({ map: signTex, emissive: '#fde68a', emissiveIntensity: 0.35 })
    );
    sign.position.set(0, 3.35, -5.28);

    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 12), shelfMat);
    tableTop.position.set(2.5, 0.82, 0.8);
    tableTop.castShadow = true;
    const tableLeg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, 0.8, 10),
      new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.6, roughness: 0.3 })
    );
    tableLeg.position.set(2.5, 0.4, 0.8);
    const warmLight = new THREE.PointLight('#fde68a', 4.8, 14, 2);
    warmLight.position.set(0, 3.8, -1.5);
    flickerLights.push(warmLight);
    group.add(sign, tableTop, tableLeg, warmLight);
    colliders.push(tableTop);

    return { group, colliders, flickerLights };
  }

  if (config.template === 'playground') {
    if (!unifiedMode) {
      const grassTex = createGrassTexture('#234d20', maxAnisotropy, 22);
      const grass = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94 })
      );
      grass.rotation.x = -Math.PI / 2;
      grass.receiveShadow = true;
      group.add(grass);
    }

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(11.5, 0.08, 11.5),
      new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.9 })
    );
    pad.position.set(0, 0.04, -1.5);
    pad.receiveShadow = true;
    group.add(pad);

    const woodTex = createWoodPlankTexture('#92400e', maxAnisotropy, 2, 2);
    const towerMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.75 });
    const slideMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25, metalness: 0.1 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.45 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.18, 1.9), towerMat);
    deck.position.set(-2.4, 1.8, -3.0);
    deck.castShadow = true;
    for (const [px, pz] of [
      [-3.25, -3.85],
      [-1.55, -3.85],
      [-3.25, -2.15],
      [-1.55, -2.15],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.4, 0.18), towerMat);
      post.position.set(px, 1.7, pz);
      post.castShadow = true;
      group.add(post);
    }
    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.1, 4), roofMat);
    towerRoof.rotation.y = Math.PI / 4;
    towerRoof.position.set(-2.4, 3.9, -3.0);
    towerRoof.castShadow = true;

    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 3.0), slideMat);
    chute.position.set(-2.4, 0.95, -0.8);
    chute.rotation.x = 0.56;
    chute.castShadow = true;
    group.add(deck, towerRoof, chute);
    colliders.push(deck, chute);

    const metalMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35, metalness: 0.5 });
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.8, 10), metalMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(2.6, 3.1, -3.2);
    topBar.castShadow = true;
    for (const sx of [0.8, 4.4]) {
      const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 8), metalMat);
      legF.position.set(sx, 1.55, -2.5);
      legF.rotation.x = -0.22;
      legF.castShadow = true;
      const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 8), metalMat);
      legB.position.set(sx, 1.55, -3.9);
      legB.rotation.x = 0.22;
      legB.castShadow = true;
      group.add(legF, legB);
    }
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.08, 0.34),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.8 })
    );
    seat.position.set(2.0, 0.72, -3.2);
    seat.castShadow = true;
    group.add(topBar, seat);
    colliders.push(topBar);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });
    for (const [tx, tz] of [
      [-7.2, -8.2],
      [7.2, -7.8],
      [-7.2, 3],
      [7.2, 3.5],
    ]) {
      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.8, 0.65), trunkMat);
      trunk.position.set(tx, 1.4, tz);
      trunk.castShadow = true;
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.6), leafMat);
      canopy.position.set(tx, 3.8, tz);
      canopy.castShadow = true;
      group.add(trunk, canopy);
      colliders.push(trunk);
    }

    return { group, colliders, flickerLights };
  }

  if (config.template === 'hospital_entrance') {
    if (!unifiedMode) {
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      group.add(ground);
    }

    const tileTex = createTileFloorTexture('#e2e8f0', '#cbd5e1', maxAnisotropy, 8);
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.1, 10),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.35 })
    );
    patio.position.set(0, 0.05, -2.5);
    patio.receiveShadow = true;
    group.add(patio);

    const wallMatClean = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.62 });
    const trimMatHosp = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45 });
    const facadeL = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 0.5), wallMatClean);
    facadeL.position.set(-3.3, 2.6, -2.2);
    facadeL.castShadow = true;
    facadeL.receiveShadow = true;
    const facadeR = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 0.5), wallMatClean);
    facadeR.position.set(3.3, 2.6, -2.2);
    facadeR.castShadow = true;
    facadeR.receiveShadow = true;
    const clinicBack = new THREE.Mesh(new THREE.BoxGeometry(10.6, 5.2, 4.5), wallMatClean);
    clinicBack.position.set(0, 2.6, -4.8);
    clinicBack.castShadow = true;

    const hospCornice = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.34, 5.2), trimMatHosp);
    hospCornice.position.set(0, 5.3, -4.5);

    // Framed multi-pane clinic windows on left & right facade wings + portico columns
    for (const wx of [-3.3, 3.3]) {
      const hospWin = buildDetailedWindowGroup({
        width: 2.3,
        height: 1.8,
        trimColor: '#cbd5e1',
        curtainColor: '#0284c7',
        lit: true,
        panesX: 3,
        panesY: 2,
        maxAnisotropy,
      });
      hospWin.position.set(wx, 2.6, -1.94);
      const hedge = buildShrubCluster(0.85, '#15803d');
      hedge.position.set(wx, 0.1, -1.45);
      group.add(hospWin, hedge);
    }

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.32, 2.4),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 })
    );
    canopy.position.set(0, 3.3, -1.1);
    canopy.castShadow = true;
    for (const px of [-2.05, 2.05]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.15, 12), trimMatHosp);
      col.position.set(px, 1.65, -0.15);
      col.castShadow = true;
      group.add(col);
    }

    const signTex = createShopSignTexture('HOSPITAL +', '#f8fafc', '#dc2626', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.72, 0.14),
      new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveIntensity: 0.3 })
    );
    sign.position.set(0, 4.15, -1.9);

    const glassDoors = buildRobloxProp({ style: 'glass_door', primaryColor: '#64748b' }, maxAnisotropy);
    glassDoors.position.set(0, 0.1, -2.2);

    const clinicLight = new THREE.PointLight('#f8fafc', 4.6, 16, 2);
    clinicLight.position.set(0, 3.0, -0.6);
    flickerLights.push(clinicLight);
    group.add(facadeL, facadeR, clinicBack, hospCornice, canopy, sign, glassDoors, clinicLight);
    colliders.push(facadeL, facadeR);
    return { group, colliders, flickerLights };
  }

  if (config.template === 'town_hall') {
    const roomW = 11.4;
    const roomD = 18.0;
    const roomZCenter = 2.5;
    const backZ = roomZCenter - roomD / 2;
    const frontZ = roomZCenter + roomD / 2;
    const roomH = 5.8;
    const woodTex = createWoodPlankTexture('#451a03', maxAnisotropy, 6, 8);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.65 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.025, roomZCenter);
    floor.receiveShadow = true;
    group.add(floor);

    const brickTex = createBrickTexture(config.wallColor || '#334155', '#18181b', maxAnisotropy, 6, 3);
    const thWallMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.8 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.35), thWallMat);
    backWall.position.set(0, roomH / 2, backZ);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.35), thWallMat);
    frontWall.position.set(0, roomH / 2, frontZ);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, roomH, roomD), thWallMat);
    leftWall.position.set(-roomW / 2, roomH / 2, roomZCenter);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, roomH, roomD), thWallMat);
    rightWall.position.set(roomW / 2, roomH / 2, roomZCenter);
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, side: THREE.FrontSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, roomH, roomZCenter);
    const signTex = createShopSignTexture('TOWN HALL', '#1e293b', '#fde68a', maxAnisotropy);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.65, 0.12),
      new THREE.MeshStandardMaterial({ map: signTex })
    );
    sign.position.set(0, 3.6, backZ + 0.22);
    const grandDoor = buildRobloxProp({ style: 'door', primaryColor: '#451a03' }, maxAnisotropy);
    grandDoor.position.set(0, 0, backZ + 0.25);
    grandDoor.scale.set(1.4, 1.25, 1);

    // Wood wainscoting + civic side windows with warm curtains & columns
    const thWainMat = new THREE.MeshStandardMaterial({
      map: createWoodSlatsTexture('#78350f', maxAnisotropy, 6, 1),
      roughness: 0.62,
    });
    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.1, 1.35, 0.4), thWainMat);
    wainBack.position.set(0, 0.675, backZ + 0.04);
    group.add(wainBack);

    const pilMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.45 });
    for (const px of [-2.4, 2.4]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.32, roomH, 0.35), pilMat);
      pil.position.set(px, roomH / 2, backZ + 0.2);
      group.add(pil);
    }
    for (const side of [-1, 1]) {
      for (const wz of [-3.2, 1.8]) {
        const hallWin = buildDetailedWindowGroup({
          width: 1.5,
          height: 2.2,
          trimColor: '#e2e8f0',
          curtainColor: '#7f1d1d',
          lit: true,
          panesX: 2,
          panesY: 3,
          maxAnisotropy,
        });
        hallWin.rotation.y = -side * (Math.PI / 2);
        hallWin.position.set(side * (roomW / 2 - 0.18), 3.0, wz);
        group.add(hallWin);
      }
    }

    const desk = buildRobloxProp({ style: 'ledger_desk', primaryColor: '#451a03' }, maxAnisotropy);
    desk.position.set(-1.9, 0, -2.2);
    const lampLight = new THREE.PointLight('#fde68a', 2.8, 16, 1.8);
    lampLight.position.set(-1.3, 2.4, -2.2);
    flickerLights.push(lampLight);

    group.add(backWall, frontWall, leftWall, rightWall, ceiling, sign, grandDoor, desk, lampLight);
    colliders.push(backWall, leftWall, rightWall, desk);
    return { group, colliders, flickerLights };
  }

  if (config.template === 'selection_hall') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.22, metalness: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.02;
    floor.receiveShadow = true;
    group.add(floor);

    const hallWallMat = new THREE.MeshStandardMaterial({ color: config.wallColor || '#1e1b4b', roughness: 0.5 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 9.5, 0.4), hallWallMat);
    backWall.position.set(0, 4.75, -10.5);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9.5, 24), hallWallMat);
    leftWall.position.set(-12, 4.75, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9.5, 24), hallWallMat);
    rightWall.position.set(12, 4.75, 0);
    group.add(backWall, leftWall, rightWall);
    colliders.push(backWall, leftWall, rightWall);

    const stageMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.25, metalness: 0.45 });
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.2, 0.26, 32), stageMat);
    stage.position.set(0, 0.13, -2.5);
    stage.receiveShadow = true;
    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.85, 0.08, 10, 40),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#facc15', emissiveIntensity: 1.5 })
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.set(0, 0.27, -2.5);
    group.add(stage, goldRing);

    const colMat = new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.35, metalness: 0.3 });
    const stripMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#fbbf24', emissiveIntensity: 1.6 });
    for (const cx of [-6.8, 6.8]) {
      for (const cz of [-7.5, -1.5]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 9, 14), colMat);
        col.position.set(cx, 4.5, cz);
        const strip = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.06, 8, 20), stripMat);
        strip.rotation.x = Math.PI / 2;
        strip.position.set(cx, 2.2, cz);
        group.add(col, strip);
      }
    }

    const bannerTex = createShopSignTexture('KEY SELECTION CENTER', '#1e1b4b', '#fde047', maxAnisotropy);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 1.9, 0.18),
      new THREE.MeshStandardMaterial({ map: bannerTex, emissive: '#fde047', emissiveIntensity: 0.28 })
    );
    banner.position.set(0, 4.6, -10.2);

    const restDoor = buildRobloxProp({ style: 'restricted_door', primaryColor: '#111827' }, maxAnisotropy);
    restDoor.position.set(-4.6, 0, -9.9);
    const luxFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 3.6, 0.3),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.2 })
    );
    luxFrame.position.set(4.8, 1.8, -10.1);
    const luxDoors = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 3.2, 0.34),
      new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.7, roughness: 0.2 })
    );
    luxDoors.position.set(4.8, 1.6, -10.05);
    const luxTex = createShopSignTexture('LUXURY DISTRICT', '#18181b', '#facc15', maxAnisotropy);
    const luxSign = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.55, 0.14),
      new THREE.MeshStandardMaterial({ map: luxTex, emissive: '#facc15', emissiveIntensity: 0.65 })
    );
    luxSign.position.set(4.8, 3.95, -9.95);

    const stageLight = new THREE.PointLight('#fef08a', 5.2, 22, 1.5);
    stageLight.position.set(0, 6.2, -2.0);
    const purpleLight = new THREE.PointLight('#a855f7', 3.4, 18, 1.6);
    purpleLight.position.set(2.5, 4.5, -5.5);

    group.add(banner, restDoor, luxFrame, luxDoors, luxSign, stageLight, purpleLight);
    return { group, colliders, flickerLights };
  }

  if (config.template === 'sky_island') {
    const islandTop = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 8.8, 0.65, 24),
      new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.75 })
    );
    islandTop.position.set(0, -0.32, 0);
    islandTop.receiveShadow = true;

    const islandCone = new THREE.Mesh(
      new THREE.ConeGeometry(8.8, 6.5, 10),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 })
    );
    islandCone.rotation.x = Math.PI;
    islandCone.position.set(0, -3.9, 0);

    const goldBelt = new THREE.Mesh(
      new THREE.TorusGeometry(9.2, 0.16, 10, 32),
      new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#facc15', emissiveIntensity: 1.4 })
    );
    goldBelt.rotation.x = Math.PI / 2;
    goldBelt.position.set(0, -0.5, 0);

    const marbleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 });
    const trimGoldMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.72, roughness: 0.24 });
    const mansion = new THREE.Mesh(new THREE.BoxGeometry(6.6, 3.2, 4.4), marbleMat);
    mansion.position.set(0, 1.78, -4.1);
    mansion.castShadow = true;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.36, 6.2), marbleMat);
    plinth.position.set(0, 0.18, -3.2);
    plinth.receiveShadow = true;

    // Covered marble veranda porch + columns + railings + pool steps
    const verandaRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.26, 6.6), marbleMat);
    verandaRoof.position.set(0, 3.5, -3.3);
    verandaRoof.castShadow = true;
    const goldFascia = new THREE.Mesh(new THREE.BoxGeometry(7.28, 0.08, 6.68), trimGoldMat);
    goldFascia.position.set(0, 3.64, -3.3);

    for (const cx of [-3.1, -1.05, 1.05, 3.1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 3.05, 12), marbleMat);
      col.position.set(cx, 1.86, -0.3);
      col.castShadow = true;
      group.add(col);
    }
    for (const side of [-1, 1]) {
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.1), marbleMat);
      railTop.position.set(side * 2.08, 1.05, -0.3);
      group.add(railTop);
      for (let bi = -2; bi <= 2; bi++) {
        const bal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.68, 8), marbleMat);
        bal.position.set(side * 2.08 + bi * 0.38, 0.68, -0.3);
        group.add(bal);
      }
    }
    const vStep1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 0.42), marbleMat);
    vStep1.position.set(0, 0.18, -0.02);
    const vStep2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.42), marbleMat);
    vStep2.position.set(0, 0.06, 0.32);

    // Framed panoramic multi-pane windows + center glass doors
    for (const wx of [-2.05, 2.05]) {
      const villaWin = buildDetailedWindowGroup({
        width: 1.7,
        height: 1.9,
        trimColor: '#e2e8f0',
        curtainColor: '#0284c7',
        lit: true,
        panesX: 3,
        panesY: 2,
        maxAnisotropy,
      });
      villaWin.position.set(wx, 1.82, -1.89);
      group.add(villaWin);
    }
    const villaDoor = buildDetailedWindowGroup({
      width: 1.5,
      height: 2.35,
      trimColor: '#fef08a',
      curtainColor: '#0369a1',
      lit: true,
      panesX: 2,
      panesY: 3,
      maxAnisotropy,
    });
    villaDoor.position.set(0, 1.56, -1.89);

    const poolFrame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.14, 3.0), marbleMat);
    poolFrame.position.set(0, 0.07, 1.9);
    const poolWater = new THREE.Mesh(
      new THREE.BoxGeometry(4.1, 0.16, 2.5),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.45, roughness: 0.1 })
    );
    poolWater.position.set(0, 0.08, 1.9);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    const palmMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.7 });
    for (const [px, pz] of [[-5.6, -2.2], [5.6, -2.0], [-5.2, 3.2], [5.2, 3.2]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 3.2, 8), trunkMat);
      trunk.position.set(px, 1.6, pz);
      trunk.castShadow = true;
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.0, 6), palmMat);
      leaves.position.set(px, 3.3, pz);
      group.add(trunk, leaves);
    }

    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 });
    for (const [cx, cy, cz] of [[-12, -2.5, -10], [11, -1.8, -12], [0, -4.5, -16], [-13, 1.5, -18]]) {
      const cloud = new THREE.Mesh(new THREE.SphereGeometry(3.0, 12, 10), cloudMat);
      cloud.scale.set(1.8, 0.55, 1.2);
      cloud.position.set(cx, cy, cz);
      group.add(cloud);
    }

    group.add(
      islandTop,
      islandCone,
      goldBelt,
      plinth,
      mansion,
      verandaRoof,
      goldFascia,
      vStep1,
      vStep2,
      villaDoor,
      poolFrame,
      poolWater
    );
    colliders.push(mansion);
    return { group, colliders, flickerLights };
  }

  if (config.template === 'industrial_slum') {
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(unifiedMode ? 28 : 140, unifiedMode ? 52 : 140),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.88 })
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(0, 0.01, -10);
    asphalt.receiveShadow = true;
    group.add(asphalt);

    const dashMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    for (let z = -28; z <= 14; z += 4.2) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 2.0), dashMat);
      dash.position.set(0, 0.025, z);
      group.add(dash);
    }

    const swMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.8 });
    const swL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 48), swMat);
    swL.position.set(-5.6, 0.08, -8);
    const swR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 48), swMat);
    swR.position.set(5.6, 0.08, -8);
    group.add(swL, swR);

    const brickTex = createBrickTexture('#7c2d12', '#1e293b', maxAnisotropy, 5, 4);
    const bMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.82 });
    const ledgeMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78 });
    const ironEscapeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.65, roughness: 0.42 });

    for (const side of [-1, 1]) {
      for (let z = -20; z <= 10; z += 10) {
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(6.2, 9.2, 8.6), bMat);
        bldg.position.set(side * 11.6, 4.6, z);
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.34, 8.9), ledgeMat);
        cornice.position.set(side * 11.6, 9.3, z);
        group.add(bldg, cornice);
        colliders.push(bldg);

        const winX = side * 8.48;
        // Ground-floor recessed doorway + framed tenement windows + fire-escape landings
        const entryTrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 1.5), ledgeMat);
        entryTrim.position.set(winX, 1.15, z);
        const entryDoor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.05, 1.1), ironEscapeMat);
        entryDoor.position.set(winX, 1.025, z);
        group.add(entryTrim, entryDoor);

        for (const wy of [2.6, 5.1, 7.5]) {
          for (const wz of [-2.2, 2.2]) {
            const w = buildDetailedWindowGroup({
              width: 1.35,
              height: 1.38,
              trimColor: '#334155',
              lit: Math.abs(Math.round(wy + wz + z)) % 2 === 0,
              panesX: 2,
              panesY: 2,
              maxAnisotropy,
            });
            w.rotation.y = -side * (Math.PI / 2);
            w.position.set(winX, wy, z + wz);
            group.add(w);
          }
          if (wy > 3) {
            const balcony = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 3.8), ironEscapeMat);
            balcony.position.set(winX - side * 0.48, wy - 0.85, z);
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 3.8), ironEscapeMat);
            rail.position.set(winX - side * 0.92, wy - 0.5, z);
            group.add(balcony, rail);
          }
        }
      }
    }

    const factory = new THREE.Mesh(
      new THREE.BoxGeometry(14, 7.5, 6),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 })
    );
    factory.position.set(0, 3.75, -28);
    group.add(factory);
    for (const sx of [-4.0, 0, 4.0]) {
      for (let seg = 0; seg < 6; seg++) {
        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55 - seg * 0.04, 0.58 - seg * 0.04, 2.4, 12),
          new THREE.MeshStandardMaterial({ color: seg % 2 === 0 ? '#ef4444' : '#f8fafc', roughness: 0.7 })
        );
        stripe.position.set(sx, 8.2 + seg * 2.35, -28);
        group.add(stripe);
      }
    }

    return { group, colliders, flickerLights };
  }

  if (config.template === 'neon_corridor') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 22),
      new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.14, metalness: 0.6 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.02, -2);
    floor.receiveShadow = true;
    const cWallMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.45 });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 22), cWallMat);
    leftWall.position.set(-3.6, 2.3, -2);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.6, 22), cWallMat);
    rightWall.position.set(3.6, 2.3, -2);
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.6, 0.3), cWallMat);
    backWall.position.set(0, 2.3, -12);
    group.add(floor, leftWall, rightWall, backWall);
    colliders.push(leftWall, rightWall, backWall);

    const tubeMat = new THREE.MeshStandardMaterial({
      color: '#d946ef',
      emissive: '#a855f7',
      emissiveIntensity: 2.2,
    });
    for (let z = -10; z <= 4; z += 2.8) {
      const tubeL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 8), tubeMat);
      tubeL.position.set(-3.35, 2.1, z);
      const tubeR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 8), tubeMat);
      tubeR.position.set(3.35, 2.1, z);
      group.add(tubeL, tubeR);
    }

    const restDoor = buildRobloxProp({ style: 'restricted_door', primaryColor: '#111827' }, maxAnisotropy);
    restDoor.position.set(0, 0, -11.7);
    const neonLight = new THREE.PointLight('#c084fc', 4.6, 16, 1.6);
    neonLight.position.set(0, 3.6, -4);
    group.add(restDoor, neonLight);

    return { group, colliders, flickerLights };
  }

  if (config.template === 'bedroom') {
    const roomW = 11.4;
    const roomD = 18.0;
    const roomZCenter = 2.5; // spans z = -6.5 to +11.5 cleanly between cross-streets
    const backZ = roomZCenter - roomD / 2;
    const frontZ = roomZCenter + roomD / 2;
    const roomH = 6.0;

    const woodTex = createWoodPlankTexture(config.floorColor || '#9a6b3e', maxAnisotropy, 7, 10);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.58 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.025, roomZCenter);
    floor.receiveShadow = true;
    group.add(floor);

    const stripeTex = createStripedWallpaperTexture('#54b9df', '#389dc4', maxAnisotropy, 8, 1);
    const wallStripeMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.72 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), wallStripeMat);
    backWall.position.set(0, roomH / 2, backZ);
    backWall.receiveShadow = true;
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), wallStripeMat);
    frontWall.position.set(0, roomH / 2, frontZ);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), wallStripeMat);
    leftWall.position.set(-roomW / 2, roomH / 2, roomZCenter);
    leftWall.receiveShadow = true;
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), wallStripeMat);
    rightWall.position.set(roomW / 2, roomH / 2, roomZCenter);
    rightWall.receiveShadow = true;

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.85, side: THREE.FrontSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, roomH, roomZCenter);

    // Glowing ceiling stars matching Marlin bedroom screenshot
    const starMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffffff',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    for (const [sx, sz] of [[-1.9, -2.6], [1.6, -2.2], [-0.4, -0.8], [2.4, 0.5], [-2.5, 1.1]]) {
      const star = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 5), starMat);
      star.position.set(sx, roomH - 0.03, sz);
      group.add(star);
    }

    // Round colorful bedroom rug
    const rugOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.1, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.9 })
    );
    rugOuter.position.set(0, 0.045, 0.1);
    const rugInner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.05, 24),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.9 })
    );
    rugInner.position.set(0, 0.05, 0.1);

    // Horizontal lower wood wainscoting slats & framed wall poster + window with curtains
    const slatMat = new THREE.MeshStandardMaterial({
      map: createWoodSlatsTexture('#b88655', maxAnisotropy, 5, 1),
      roughness: 0.58,
    });
    const wainscotBack = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.1, 1.45, 0.34), slatMat);
    wainscotBack.position.set(0, 0.725, backZ + 0.02);
    const wainscotLeft = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.45, roomD - 0.1), slatMat);
    wainscotLeft.position.set(-roomW / 2 + 0.02, 0.725, roomZCenter);
    const wainscotRight = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.45, roomD - 0.1), slatMat);
    wainscotRight.position.set(roomW / 2 - 0.02, 0.725, roomZCenter);
    group.add(wainscotBack, wainscotLeft, wainscotRight);

    const posterTex = loadKitTexture('poster.png', maxAnisotropy);
    const poster = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.85, 0.06),
      new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.45 })
    );
    poster.position.set(-2.6, 2.75, backZ + 0.18);

    const clockMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.85, 0.85),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('clock_1159.png', maxAnisotropy),
        transparent: true,
        alphaTest: 0.1,
        roughness: 0.4,
      })
    );
    clockMesh.position.set(2.4, 3.05, backZ + 0.19);

    // Framed recessed bedroom window + 3D muntin cross-bars + sill + starry night sky + curtain rod
    const winTrimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
    const winW = 2.2;
    const winH = 1.65;
    const winX = 0.5;
    const winY = 2.95;
    const winZ = backZ + 0.16;

    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.12, winH + 0.08, 0.14), winTrimMat);
    jambL.position.set(winX - winW / 2, winY, winZ);
    const jambR = jambL.clone();
    jambR.position.x = winX + winW / 2;
    const header = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.24, 0.14, 0.18), winTrimMat);
    header.position.set(winX, winY + winH / 2 + 0.04, winZ + 0.01);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + 0.34, 0.12, 0.28), winTrimMat);
    sill.position.set(winX, winY - winH / 2 - 0.03, winZ + 0.06);

    const starSkyTex = loadKitTexture('space_stars.png', maxAnisotropy);
    const winGlass = new THREE.Mesh(
      new THREE.BoxGeometry(winW - 0.12, winH - 0.1, 0.08),
      new THREE.MeshStandardMaterial({
        map: starSkyTex,
        emissive: '#38bdf8',
        emissiveMap: starSkyTex,
        emissiveIntensity: 0.52,
        roughness: 0.16,
      })
    );
    winGlass.position.set(winX, winY, winZ - 0.01);

    // 3D Muntin crossbars + brass curtain rod
    const vMuntin = new THREE.Mesh(new THREE.BoxGeometry(0.055, winH - 0.08, 0.06), winTrimMat);
    vMuntin.position.set(winX, winY, winZ + 0.04);
    const hMuntin = new THREE.Mesh(new THREE.BoxGeometry(winW - 0.08, 0.055, 0.06), winTrimMat);
    hMuntin.position.set(winX, winY, winZ + 0.04);
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, winW + 0.9, 8),
      new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.75, roughness: 0.25 })
    );
    rod.rotation.z = Math.PI / 2;
    rod.position.set(winX, winY + winH / 2 + 0.24, winZ + 0.1);

    const curtainMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.75 });
    for (const cx of [winX - winW / 2 - 0.1, winX + winW / 2 + 0.1]) {
      const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 2.08, 10), curtainMat);
      curtain.scale.set(1.0, 1.0, 0.55);
      curtain.position.set(cx, winY + 0.02, winZ + 0.09);
      group.add(curtain);
    }
    group.add(poster, clockMesh, jambL, jambR, header, sill, winGlass, vMuntin, hMuntin, rod);

    // Cozy bed on left wall + starry blanket + pillow
    const woodBedMat = new THREE.MeshStandardMaterial({
      map: createWoodPlankTexture('#78350f', maxAnisotropy, 2, 2),
      roughness: 0.65,
    });
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.48, 3.2), woodBedMat);
    bedFrame.position.set(-3.4, 0.24, -3.4);
    bedFrame.castShadow = true;
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.26, 2.35),
      new THREE.MeshStandardMaterial({
        map: createTorsoEmblemTexture('#54b4eb', 'STARS_PJ', maxAnisotropy),
        roughness: 0.78,
      })
    );
    blanket.position.set(-3.4, 0.58, -3.0);
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.22, 0.65),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 })
    );
    pillow.position.set(-3.4, 0.64, -4.55);

    // Warm wood nightstand + blue lamp on right
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.85, 1.1),
      new THREE.MeshStandardMaterial({
        map: createWoodPlankTexture('#b45309', maxAnisotropy, 1, 1),
        roughness: 0.62,
      })
    );
    stand.position.set(2.4, 0.425, -3.8);
    stand.castShadow = true;
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.34, 0.45, 14),
      new THREE.MeshStandardMaterial({ color: '#2563eb', emissive: '#3b82f6', emissiveIntensity: 0.45 })
    );
    lampShade.position.set(2.4, 1.18, -3.8);

    const roomLight = new THREE.PointLight('#e0f2fe', 2.35, 18, 1.6);
    roomLight.position.set(0, 4.4, -0.5);

    group.add(backWall, frontWall, leftWall, rightWall, ceiling, rugOuter, rugInner, bedFrame, blanket, pillow, stand, lampShade, roomLight);
    colliders.push(backWall, leftWall, rightWall, bedFrame, stand);
    return { group, colliders, flickerLights };
  }

  if (config.template === 'cafeteria') {
    const roomW = 14.0;
    const roomD = 18.0;
    const roomZCenter = 2.5;
    const backZ = roomZCenter - roomD / 2;
    const frontZ = roomZCenter + roomD / 2;
    const roomH = 6.0;

    const tileTex = createTileFloorTexture('#e2e8f0', '#cbd5e1', maxAnisotropy, 12);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.58 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.025, roomZCenter);
    floor.receiveShadow = true;

    const warmWallMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.8 });
    const wainscotMat = new THREE.MeshStandardMaterial({
      map: createWoodSlatsTexture('#b45309', maxAnisotropy, 6, 1),
      roughness: 0.65,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), warmWallMat);
    backWall.position.set(0, roomH / 2, backZ);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), warmWallMat);
    frontWall.position.set(0, roomH / 2, frontZ);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), warmWallMat);
    leftWall.position.set(-roomW / 2, roomH / 2, roomZCenter);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), warmWallMat);
    rightWall.position.set(roomW / 2, roomH / 2, roomZCenter);

    const wainBack = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.1, 1.35, 0.34), wainscotMat);
    wainBack.position.set(0, 0.675, backZ + 0.02);
    group.add(wainBack);

    // Tall sunlit cafeteria side windows
    for (const side of [-1, 1]) {
      for (const wz of [-3.4, 1.6]) {
        const cafWin = buildDetailedWindowGroup({
          width: 2.2,
          height: 2.0,
          trimColor: '#f8fafc',
          curtainColor: '#d97706',
          lit: true,
          panesX: 3,
          panesY: 2,
          maxAnisotropy,
        });
        cafWin.rotation.y = -side * (Math.PI / 2);
        cafWin.position.set(side * (roomW / 2 - 0.16), 3.1, wz);
        group.add(cafWin);
      }
    }

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.88, side: THREE.FrontSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, roomH, roomZCenter);

    // Ceiling light panels
    const panelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fef9c3', emissiveIntensity: 0.85 });
    for (const lx of [-3.0, 3.0]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 4.2), panelMat);
      panel.position.set(lx, roomH - 0.05, -1.5);
      group.add(panel);
    }

    // Hero center breakfast/dining table + flanking tables
    const tableMat = new THREE.MeshStandardMaterial({
      map: createWoodPlankTexture('#b45309', maxAnisotropy, 3, 2),
      roughness: 0.62,
    });
    const benchMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.55 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 });

    const heroTop = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 1.45), tableMat);
    heroTop.position.set(0, 0.82, -1.2);
    heroTop.castShadow = true;
    heroTop.receiveShadow = true;
    for (const lx of [-1.8, 1.8]) {
      const tLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.9), legMat);
      tLeg.position.set(lx, 0.39, -1.2);
      group.add(tLeg);
    }
    const heroBenchBack = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.09, 0.44), benchMat);
    heroBenchBack.position.set(0, 0.45, -2.18);
    const heroBenchFront = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.09, 0.44), benchMat);
    heroBenchFront.position.set(0, 0.45, -0.22);
    group.add(heroTop, heroBenchBack, heroBenchFront);
    colliders.push(heroTop);

    // Breakfast plates + orange juice cup on the hero table
    const plateMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 });
    const foodMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.6 });
    for (const px of [-1.2, 0, 1.2]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.04, 14), plateMat);
      plate.position.set(px, 0.9, -1.2);
      const pancake = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12), foodMat);
      pancake.position.set(px, 0.94, -1.2);
      group.add(plate, pancake);
    }

    for (const [tx, tz] of [[-4.8, -3.5], [4.8, -3.5], [-4.8, 1.5], [4.8, 1.5]]) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 1.2), tableMat);
      top.position.set(tx, 0.82, tz);
      top.castShadow = true;
      const benchL = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.38), benchMat);
      benchL.position.set(tx, 0.45, tz - 0.88);
      const benchR = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.38), benchMat);
      benchR.position.set(tx, 0.45, tz + 0.88);
      group.add(top, benchL, benchR);
      colliders.push(top);
    }

    const bannerCard = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.1),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('banner.png', maxAnisotropy),
        roughness: 0.5,
      })
    );
    bannerCard.position.set(0, 3.6, backZ + 0.18);
    const cafClock = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 0.95),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('clock_1200.png', maxAnisotropy),
        transparent: true,
        alphaTest: 0.1,
      })
    );
    cafClock.position.set(3.4, 3.6, backZ + 0.18);

    const cafLight = new THREE.PointLight('#fffbeb', 2.15, 18, 1.6);
    cafLight.position.set(0, 4.4, -0.8);
    group.add(floor, backWall, frontWall, leftWall, rightWall, ceiling, bannerCard, cafClock, cafLight);
    colliders.push(backWall, leftWall, rightWall);
    return { group, colliders, flickerLights };
  }

  if (config.template === 'snow_town') {
    // Bright snowy plaza matching snow town screenshot
    const snowMat = new THREE.MeshStandardMaterial({ color: '#e8f4fc', roughness: 0.92 });
    const snowPad = new THREE.Mesh(
      new THREE.PlaneGeometry(unifiedMode ? 32 : 140, unifiedMode ? 32 : 140),
      snowMat
    );
    snowPad.rotation.x = -Math.PI / 2;
    snowPad.position.set(0, 0.02, -2);
    snowPad.receiveShadow = true;
    group.add(snowPad);

    // White picket fences with walkway gate gaps aligned to snow town homes
    const picketMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.48 });
    const snowHouseZ = -4.5;
    for (const side of [-1, 1]) {
      const fx = side * 7.8;
      for (const [rStart, rEnd] of [[-9.5, snowHouseZ - 1.1], [snowHouseZ + 1.1, 5.2]]) {
        const railLen = rEnd - rStart;
        const railMid = (rStart + rEnd) / 2;
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, railLen), picketMat);
        rail.position.set(fx, 0.62, railMid);
        const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, railLen), picketMat);
        railBot.position.set(fx, 0.24, railMid);
        group.add(rail, railBot);
      }
      for (let z = -9.2; z <= 5.2; z += 0.72) {
        if (Math.abs(z - snowHouseZ) < 1.05) continue;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.16), picketMat);
        post.position.set(fx, 0.45, z);
        post.castShadow = true;
        group.add(post);
      }
      for (const gz of [snowHouseZ - 1.1, snowHouseZ + 1.1]) {
        const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.06, 0.2), picketMat);
        gPost.position.set(fx, 0.53, gz);
        gPost.castShadow = true;
        group.add(gPost);
      }
    }

    // Layered snow-dusted trees framing the snow plaza
    for (const [tx, tz, r] of [
      [-4.2, -8.2, 2.05],
      [4.5, -8.8, 1.85],
      [-6.5, 2.0, 1.9],
      [6.5, 2.2, 1.95],
      [0.4, -11.4, 2.25],
    ]) {
      const tree = buildLayeredTree(r, true, maxAnisotropy);
      tree.position.set(tx, 0, tz);
      group.add(tree);
    }

    // Cozy snow-capped town houses with timber porches, chimneys, and glowing mullioned windows
    const snowHouseSpecs = [
      { x: -13.2, z: snowHouseZ, side: -1, wall: '#fef3c7', roof: '#c2410c', shutter: '#9a3412', door: '#78350f' },
      { x: 13.2, z: snowHouseZ, side: 1, wall: '#dbeafe', roof: '#1d4ed8', shutter: '#1e3a8a', door: '#451a03' },
    ];
    for (const hs of snowHouseSpecs) {
      const house = buildDetailedSuburbanHouse({
        wallColor: hs.wall,
        roofColor: hs.roof,
        shutterColor: hs.shutter,
        doorColor: hs.door,
        snowOnRoof: true,
        litUpper: true,
        bodyW: 6.4,
        bodyH: 4.1,
        bodyD: 5.0,
        withMailbox: true,
        withWalkway: true,
        maxAnisotropy,
      });
      house.position.set(hs.x, 0, hs.z);
      house.rotation.y = -hs.side * (Math.PI / 2);
      group.add(house);
      colliders.push(house);
    }

    return { group, colliders, flickerLights };
  }

  if (config.template === 'snow_mountain') {
    const snowMat = new THREE.MeshStandardMaterial({ color: '#e8f4fc', roughness: 0.9 });
    const rockMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.82 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });

    const ridgeFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(unifiedMode ? 30 : 120, unifiedMode ? 30 : 120),
      snowMat
    );
    ridgeFloor.rotation.x = -Math.PI / 2;
    ridgeFloor.position.set(0, 0.02, -2);
    ridgeFloor.receiveShadow = true;
    group.add(ridgeFloor);

    // Jagged snow-capped mountain peaks in backdrop
    for (const [px, py, pz, r, h] of [
      [-6.5, 4.6, -10.5, 5.2, 9.6],
      [0.4, 5.8, -12.0, 6.2, 11.8],
      [7.2, 4.2, -10.0, 4.8, 8.8],
    ]) {
      const rock = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      rock.position.set(px, py, pz);
      rock.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.46, h * 0.45, 7), snowMat);
      cap.position.set(px, py + h * 0.28, pz);
      group.add(rock, cap);
    }

    // Layered pine trees along ridge edges
    for (const [tx, tz] of [[-5.6, -5.2], [-7.2, -1.8], [5.8, -5.0], [7.0, -1.4], [-3.8, -7.8], [4.2, -7.6]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.5, 8), trunkMat);
      trunk.position.set(tx, 0.75, tz);
      const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.35, 2.2, 7), pineMat);
      tier1.position.set(tx, 2.1, tz);
      tier1.castShadow = true;
      const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.8, 7), pineMat);
      tier2.position.set(tx, 3.2, tz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.9, 7), snowMat);
      cap.position.set(tx, 3.95, tz);
      group.add(trunk, tier1, tier2, cap);
    }

    const drift = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 4.0, 0.5, 16),
      snowMat
    );
    drift.position.set(-4.2, 0.25, -4.0);
    group.add(drift);

    return { group, colliders, flickerLights };
  }

  if (config.template === 'boardroom') {
    const roomW = 12.0;
    const roomD = 18.0;
    const roomZCenter = 2.5;
    const backZ = roomZCenter - roomD / 2;
    const frontZ = roomZCenter + roomD / 2;
    const roomH = 5.8;

    const woodFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ map: createWoodPlankTexture('#78350f', maxAnisotropy, 6, 8), roughness: 0.52 })
    );
    woodFloor.rotation.x = -Math.PI / 2;
    woodFloor.position.set(0, 0.025, roomZCenter);
    woodFloor.receiveShadow = true;

    const neutralWallMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), neutralWallMat);
    backWall.position.set(0, roomH / 2, backZ);
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), neutralWallMat);
    frontWall.position.set(0, roomH / 2, frontZ);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), neutralWallMat);
    leftWall.position.set(-roomW / 2, roomH / 2, roomZCenter);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), neutralWallMat);
    rightWall.position.set(roomW / 2, roomH / 2, roomZCenter);
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(roomW, roomD),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85, side: THREE.FrontSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, roomH, roomZCenter);

    // Long conference table + dark executive chairs
    const confTable = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.12, 2.1),
      new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.4 })
    );
    confTable.position.set(0, 0.84, -1.6);
    confTable.castShadow = true;
    const tableBase = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.78, 1.1),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 })
    );
    tableBase.position.set(0, 0.39, -1.6);

    const chairMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.65 });
    for (const cx of [-1.8, 0, 1.8]) {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.9, 0.62), chairMat);
      chair.position.set(cx, 0.55, -3.1);
      group.add(chair);
    }

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.08, 1.8),
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e0f2fe', emissiveIntensity: 0.9 })
    );
    panel.position.set(0, roomH - 0.05, -1.6);

    const boardLight = new THREE.PointLight('#f8fafc', 2.4, 18, 1.5);
    boardLight.position.set(0, 4.4, -1.2);

    group.add(woodFloor, backWall, frontWall, leftWall, rightWall, ceiling, confTable, tableBase, panel, boardLight);
    colliders.push(backWall, leftWall, rightWall, confTable);
    return { group, colliders, flickerLights };
  }

  // Indoor architectural stages (Bathroom, Hallway, Classroom, Basement)
  const roomW = config.template === 'school_hallway' ? 6.4 : 10.6;
  const roomD = config.template === 'school_hallway' ? 22.0 : 18.0;
  const roomZCenter = config.template === 'school_hallway' ? 0 : 2.5;
  const backZ = roomZCenter - roomD / 2;
  const frontZ = roomZCenter + roomD / 2;
  const roomH = 5.6;

  const floorTex = createTileFloorTexture(
    config.floorColor,
    config.template === 'midnight_bathroom' ? '#1e293b' : '#0f172a',
    maxAnisotropy,
    config.template === 'school_hallway' ? 14 : 10
  );
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.45,
    metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.025, roomZCenter);
  floor.receiveShadow = true;
  group.add(floor);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), wallMat);
  backWall.position.set(0, roomH / 2, backZ);
  backWall.receiveShadow = true;

  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.3), wallMat);
  frontWall.position.set(0, roomH / 2, frontZ);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), wallMat);
  leftWall.position.set(-roomW / 2, roomH / 2, roomZCenter);
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, roomH, roomD), wallMat);
  rightWall.position.set(roomW / 2, roomH / 2, roomZCenter);
  rightWall.receiveShadow = true;

  // FrontSide ceiling facing downward so inside shots see a ceiling while top-down town overviews see inside rooms!
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(roomW, roomD),
    new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.9, side: THREE.FrontSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, roomH, roomZCenter);

  group.add(backWall, frontWall, leftWall, rightWall, ceiling);
  colliders.push(backWall, leftWall, rightWall);

  if (config.template === 'midnight_bathroom') {
    const porcelainMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.1 });
    const sinkCounter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 0.8), porcelainMat);
    sinkCounter.position.set(-2.4, 0.475, backZ + 0.55);
    sinkCounter.castShadow = true;
    const faucet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.2, metalness: 0.85 })
    );
    faucet.position.set(-2.4, 1.05, backZ + 0.35);
    const door = buildRobloxProp({ style: 'door', primaryColor: '#451a03' }, maxAnisotropy);
    door.position.set(2.4, 0, backZ + 0.22);

    const overheadLight = new THREE.PointLight('#bae6fd', 2.6, 14, 2);
    overheadLight.position.set(0, 4.2, -1.5);
    flickerLights.push(overheadLight);
    group.add(sinkCounter, faucet, door, overheadLight);
    colliders.push(sinkCounter);
  } else if (config.template === 'school_hallway') {
    for (let z = -9.0; z <= 6; z += 2.2) {
      const lockerL = buildRobloxProp({ style: 'locker', primaryColor: '#334155' }, maxAnisotropy);
      lockerL.position.set(-2.65, 0, z);
      lockerL.rotation.y = Math.PI / 2;
      const lockerR = buildRobloxProp({ style: 'locker', primaryColor: '#334155' }, maxAnisotropy);
      lockerR.position.set(2.65, 0, z);
      lockerR.rotation.y = -Math.PI / 2;
      group.add(lockerL, lockerR);
      colliders.push(lockerL, lockerR);
    }
    const exitMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ef4444',
      emissiveIntensity: 2.0,
    });
    const exitSign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.14), exitMat);
    exitSign.position.set(0, 3.85, backZ + 0.25);
    const exitGlow = new THREE.PointLight('#ef4444', 2.4, 10, 2);
    exitGlow.position.set(0, 3.5, backZ + 0.8);
    const hallFlicker = new THREE.PointLight('#cbd5e1', 2.8, 16, 2);
    hallFlicker.position.set(0, 4.3, -2.5);
    flickerLights.push(hallFlicker);
    const schoolBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.85),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('school_sign.png', maxAnisotropy),
        roughness: 0.45,
      })
    );
    schoolBanner.position.set(0, 2.85, backZ + 0.22);
    const wetSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('wet_floor.png', maxAnisotropy),
        transparent: true,
        alphaTest: 0.1,
        side: THREE.DoubleSide,
      })
    );
    wetSign.position.set(-1.1, 0.55, 1.2);
    wetSign.rotation.y = 0.45;
    group.add(exitSign, exitGlow, hallFlicker, schoolBanner, wetSign);
  } else if (config.template === 'dark_classroom') {
    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.8, 0.12),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 })
    );
    boardFrame.position.set(0, 2.3, backZ + 0.22);
    const slate = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 1.55, 0.14),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('chalk_cat.png', maxAnisotropy),
        roughness: 0.88,
      })
    );
    slate.position.set(0, 2.3, backZ + 0.24);
    const classPoster = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.45),
      new THREE.MeshStandardMaterial({ map: loadKitTexture('poster.png', maxAnisotropy), roughness: 0.5 })
    );
    classPoster.position.set(-3.4, 2.45, backZ + 0.2);
    const classClock = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.8),
      new THREE.MeshStandardMaterial({
        map: loadKitTexture('clock_1159.png', maxAnisotropy),
        transparent: true,
        alphaTest: 0.1,
      })
    );
    classClock.position.set(3.2, 2.95, backZ + 0.2);
    group.add(boardFrame, slate, classPoster, classClock);

    // Moonlit classroom side windows with sills & cross mullions
    for (const side of [-1, 1]) {
      for (const wz of [-3.0, 1.6]) {
        const cWin = buildDetailedWindowGroup({
          width: 1.9,
          height: 1.85,
          trimColor: '#475569',
          curtainColor: '#0f172a',
          lit: false,
          panesX: 3,
          panesY: 2,
          emissiveIntensity: 0.22,
          maxAnisotropy,
        });
        cWin.rotation.y = -side * (Math.PI / 2);
        cWin.position.set(side * (roomW / 2 - 0.16), 2.85, wz);
        group.add(cWin);
      }
    }

    for (let x = -2.2; x <= 2.2; x += 2.2) {
      for (let z = -2.5; z <= 1.5; z += 2.2) {
        const desk = buildRobloxProp({ style: 'desk', primaryColor: '#78350f' }, maxAnisotropy);
        desk.position.set(x, 0, z);
        group.add(desk);
        colliders.push(desk);
      }
    }
    const classLight = new THREE.PointLight('#93c5fd', 4.0, 14, 2);
    classLight.position.set(0, 3.8, -1.5);
    flickerLights.push(classLight);
    group.add(classLight);
  } else if (config.template === 'basement_stairs') {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 0.55), woodMat);
      step.position.set(-2.2, 0.12 + i * 0.35, -4.8 + i * 0.5);
      step.castShadow = true;
      step.receiveShadow = true;
      group.add(step);
      colliders.push(step);
    }
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6),
      new THREE.MeshStandardMaterial({ color: '#09090b' })
    );
    cord.position.set(0, 3.5, -1.2);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#f59e0b', emissiveIntensity: 2.4 })
    );
    bulb.position.set(0, 2.8, -1.2);
    const bulbLight = new THREE.PointLight('#fbbf24', 5.0, 13, 2);
    bulbLight.position.set(0, 2.75, -1.2);
    flickerLights.push(bulbLight);
    group.add(cord, bulb, bulbLight);
  }

  return { group, colliders, flickerLights };
}

export interface ActorTransitionOptions {
  dt?: number;
  endPose?: ActorPose;
  poseTransitionAt?: number;
  poseTransitionDuration?: number;
  sceneDuration?: number;
}

interface PoseJoints {
  hipOffsetY: number;
  hipsRotX: number;
  hipsRotZ: number;
  torsoRotX: number;
  torsoRotZ: number;
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  leftArmX: number;
  leftArmZ: number;
  rightArmX: number;
  rightArmZ: number;
  leftLegX: number;
  rightLegX: number;
}

interface RigAnimState {
  initialized: boolean;
  currentPose: ActorPose;
  fromPose: ActorPose | null;
  blendElapsed: number;
  blendDuration: number;
  stridePhase: number;
  currentFreq: number;
  fromJoints: PoseJoints;
  toJoints: PoseJoints;
  outJoints: PoseJoints;
}

function createPoseJoints(): PoseJoints {
  return {
    hipOffsetY: 0,
    hipsRotX: 0,
    hipsRotZ: 0,
    torsoRotX: 0,
    torsoRotZ: 0,
    headRotX: 0,
    headRotY: 0,
    headRotZ: 0,
    leftArmX: 0,
    leftArmZ: 0.06,
    rightArmX: 0,
    rightArmZ: -0.06,
    leftLegX: 0,
    rightLegX: 0,
  };
}

function copyPoseJoints(src: PoseJoints, dst: PoseJoints): void {
  dst.hipOffsetY = src.hipOffsetY;
  dst.hipsRotX = src.hipsRotX;
  dst.hipsRotZ = src.hipsRotZ;
  dst.torsoRotX = src.torsoRotX;
  dst.torsoRotZ = src.torsoRotZ;
  dst.headRotX = src.headRotX;
  dst.headRotY = src.headRotY;
  dst.headRotZ = src.headRotZ;
  dst.leftArmX = src.leftArmX;
  dst.leftArmZ = src.leftArmZ;
  dst.rightArmX = src.rightArmX;
  dst.rightArmZ = src.rightArmZ;
  dst.leftLegX = src.leftLegX;
  dst.rightLegX = src.rightLegX;
}

function lerpPoseJoints(a: PoseJoints, b: PoseJoints, t: number, dst: PoseJoints): void {
  const u = 1 - t;
  dst.hipOffsetY = a.hipOffsetY * u + b.hipOffsetY * t;
  dst.hipsRotX = a.hipsRotX * u + b.hipsRotX * t;
  dst.hipsRotZ = a.hipsRotZ * u + b.hipsRotZ * t;
  dst.torsoRotX = a.torsoRotX * u + b.torsoRotX * t;
  dst.torsoRotZ = a.torsoRotZ * u + b.torsoRotZ * t;
  dst.headRotX = a.headRotX * u + b.headRotX * t;
  dst.headRotY = a.headRotY * u + b.headRotY * t;
  dst.headRotZ = a.headRotZ * u + b.headRotZ * t;
  dst.leftArmX = a.leftArmX * u + b.leftArmX * t;
  dst.leftArmZ = a.leftArmZ * u + b.leftArmZ * t;
  dst.rightArmX = a.rightArmX * u + b.rightArmX * t;
  dst.rightArmZ = a.rightArmZ * u + b.rightArmZ * t;
  dst.leftLegX = a.leftLegX * u + b.leftLegX * t;
  dst.rightLegX = a.rightLegX * u + b.rightLegX * t;
}

function getPoseStrideFreq(pose: ActorPose): number {
  switch (pose) {
    case 'walk':
      return 5.2;
    case 'run':
      return 10.5;
    case 'arms_up_panic':
      return 12.0;
    default:
      return 0;
  }
}

function getPoseTransitionDuration(fromPose: ActorPose, toPose: ActorPose): number {
  if (toPose === 'frozen') return 0.08;
  if (toPose === 'recoil' || toPose === 'lunge' || toPose === 'arms_up_panic' || toPose === 'hands_head') {
    return 0.18;
  }
  if (
    (fromPose === 'walk' && toPose === 'run') ||
    (fromPose === 'run' && toPose === 'walk')
  ) {
    return 0.42;
  }
  if (
    toPose === 'crouch' ||
    toPose === 'sit' ||
    toPose === 'fall_over' ||
    fromPose === 'crouch' ||
    fromPose === 'sit' ||
    fromPose === 'fall_over'
  ) {
    return 0.36;
  }
  return 0.3;
}

function samplePoseJoints(
  pose: ActorPose,
  elapsed: number,
  stridePhase: number,
  isMonster: boolean,
  baseHipsY: number,
  shotTime: number | undefined,
  out: PoseJoints
): void {
  let torsoRotX = 0;
  let torsoRotZ = 0;
  let hipsRotX = 0;
  let hipsRotZ = 0;
  let headRotX = 0;
  let headRotY = 0;
  let headRotZ = 0;
  let leftArmX = 0;
  let rightArmX = 0;
  let leftArmZ = 0.06;
  let rightArmZ = -0.06;
  let leftLegX = 0;
  let rightLegX = 0;
  let hipOffsetY = 0;

  switch (pose) {
    case 'idle': {
      hipOffsetY = Math.sin(elapsed * 2.1) * 0.025;
      leftArmX = Math.sin(elapsed * 2.1) * 0.05;
      rightArmX = -Math.sin(elapsed * 2.1) * 0.05;
      if (isMonster) {
        headRotZ = Math.sin(elapsed * 1.4) * 0.25 + 0.18;
        torsoRotX = 0.14;
      }
      break;
    }
    case 'walk': {
      const s = Math.sin(stridePhase);
      hipOffsetY = Math.abs(Math.cos(stridePhase)) * 0.05;
      leftLegX = s * 0.55;
      rightLegX = -s * 0.55;
      leftArmX = -s * 0.45;
      rightArmX = s * 0.35;
      break;
    }
    case 'run': {
      const s = Math.sin(stridePhase);
      hipOffsetY = Math.abs(Math.cos(stridePhase)) * 0.1;
      torsoRotX = 0.25;
      leftLegX = s * 0.95;
      rightLegX = -s * 0.95;
      leftArmX = -s * 0.85;
      rightArmX = s * 0.85;
      break;
    }
    case 'tremble': {
      torsoRotZ = Math.sin(elapsed * 32) * 0.04;
      headRotY = Math.sin(elapsed * 22) * 0.08;
      leftArmX = -0.55 + Math.sin(elapsed * 28) * 0.06;
      rightArmX = -0.65 + Math.cos(elapsed * 28) * 0.06;
      break;
    }
    case 'look_back': {
      torsoRotX = -0.08;
      headRotY = Math.PI * 0.42 + Math.sin(elapsed * 2.5) * 0.08;
      rightArmX = -0.7;
      break;
    }
    case 'point': {
      rightArmX = -Math.PI * 0.48;
      leftArmX = 0.15;
      headRotY = -0.15;
      break;
    }
    case 'hands_head': {
      torsoRotX = -0.07;
      headRotX = 0.08 + Math.sin(elapsed * 10) * 0.04;
      leftArmX = -2.45;
      rightArmX = -2.45;
      leftArmZ = -0.34;
      rightArmZ = 0.34;
      hipOffsetY = Math.abs(Math.sin(elapsed * 7)) * 0.025;
      break;
    }
    case 'shrug': {
      headRotZ = 0.22;
      torsoRotZ = 0.05;
      leftArmX = -0.62;
      rightArmX = -0.62;
      leftArmZ = 0.62;
      rightArmZ = -0.62;
      break;
    }
    case 'cheer': {
      hipOffsetY = Math.abs(Math.sin(elapsed * 8.2)) * 0.18;
      torsoRotX = -0.1;
      headRotX = -0.24;
      leftArmX = -Math.PI * 0.92 + Math.sin(elapsed * 11) * 0.12;
      rightArmX = -Math.PI * 0.92 - Math.sin(elapsed * 11) * 0.12;
      leftArmZ = 0.45;
      rightArmZ = -0.45;
      break;
    }
    case 'recoil': {
      torsoRotX = -0.24;
      headRotX = -0.18;
      leftArmX = -1.05;
      rightArmX = -1.05;
      leftArmZ = 0.42;
      rightArmZ = -0.42;
      leftLegX = -0.28;
      rightLegX = 0.22;
      break;
    }
    case 'think': {
      headRotZ = 0.14;
      headRotY = 0.18;
      rightArmX = -2.05;
      rightArmZ = 0.42;
      leftArmX = -0.55;
      leftArmZ = -0.35;
      break;
    }
    case 'lunge': {
      const twitch = Math.sin(elapsed * 18) * 0.07;
      torsoRotX = 0.38;
      headRotZ = 0.22 + twitch;
      leftArmX = -1.35 + Math.sin(elapsed * 7) * 0.15;
      rightArmX = -1.35 - Math.sin(elapsed * 7) * 0.15;
      leftArmZ = 0.35;
      rightArmZ = -0.35;
      hipOffsetY = Math.sin(elapsed * 9) * 0.06;
      break;
    }
    case 'crouch': {
      hipOffsetY = -0.26;
      torsoRotX = 0.34;
      leftLegX = -0.68;
      rightLegX = 0.42;
      leftArmX = -0.95;
      rightArmX = -0.95;
      headRotX = -0.22;
      break;
    }
    case 'arms_up_panic': {
      hipOffsetY = Math.abs(Math.sin(elapsed * 14)) * 0.04;
      torsoRotZ = Math.sin(elapsed * 22) * 0.04;
      leftArmX = -Math.PI * 0.88 + Math.sin(elapsed * 18) * 0.08;
      rightArmX = -Math.PI * 0.88 - Math.sin(elapsed * 18) * 0.08;
      leftArmZ = 0.22;
      rightArmZ = -0.22;
      leftLegX = Math.sin(stridePhase) * 0.28;
      rightLegX = -Math.sin(stridePhase) * 0.28;
      headRotX = -0.14;
      break;
    }
    case 'sit': {
      hipOffsetY = -0.36;
      torsoRotX = -0.04;
      leftLegX = -Math.PI * 0.48;
      rightLegX = -Math.PI * 0.48;
      leftArmX = -0.45;
      rightArmX = -0.45;
      break;
    }
    case 'fall_over': {
      hipsRotX = -Math.PI * 0.47;
      hipsRotZ = 0.16;
      hipOffsetY = -(baseHipsY - 0.25);
      torsoRotX = 0.08;
      leftArmX = -0.75;
      rightArmX = 0.45;
      leftArmZ = 0.48;
      rightArmZ = -0.48;
      leftLegX = 0.18;
      rightLegX = -0.14;
      break;
    }
    case 'frozen': {
      break;
    }
  }

  let popK = 1.0;
  if (shotTime !== undefined && shotTime >= 0 && shotTime < 0.22 && pose !== 'frozen' && pose !== 'idle') {
    const u = shotTime / 0.22;
    popK = u < 0.45 ? 0.84 + (0.34 * u) / 0.45 : 1.18 - (0.18 * (u - 0.45)) / 0.55;
  }

  if (pose !== 'frozen') {
    hipOffsetY += Math.sin(elapsed * 2.2) * 0.012;
    headRotY += Math.sin(elapsed * 1.15) * 0.032;
    torsoRotX *= popK;
    leftArmX *= popK;
    rightArmX *= popK;
  }

  out.hipOffsetY = hipOffsetY;
  out.hipsRotX = hipsRotX;
  out.hipsRotZ = hipsRotZ;
  out.torsoRotX = torsoRotX;
  out.torsoRotZ = torsoRotZ;
  out.headRotX = headRotX;
  out.headRotY = headRotY;
  out.headRotZ = headRotZ;
  out.leftArmX = leftArmX;
  out.leftArmZ = leftArmZ;
  out.rightArmX = rightArmX;
  out.rightArmZ = rightArmZ;
  out.leftLegX = leftLegX;
  out.rightLegX = rightLegX;
}

export function animateActorRig(
  rig: ArticulatedRig,
  pose: ActorPose,
  elapsed: number,
  isMonster = false,
  shotTime?: number,
  options?: ActorTransitionOptions
) {
  const baseHipsY =
    typeof rig.hips.userData.baseY === 'number'
      ? rig.hips.userData.baseY
      : isMonster
        ? 1.4
        : 0.95;

  let state = rig.hips.userData._animState as RigAnimState | undefined;
  if (!state) {
    state = {
      initialized: false,
      currentPose: pose,
      fromPose: null,
      blendElapsed: 1,
      blendDuration: 0.3,
      stridePhase: elapsed * getPoseStrideFreq(pose),
      currentFreq: getPoseStrideFreq(pose),
      fromJoints: createPoseJoints(),
      toJoints: createPoseJoints(),
      outJoints: createPoseJoints(),
    };
    rig.hips.userData._animState = state;
  }

  const dt = Math.max(0, Math.min(options?.dt ?? 1 / 60, 0.1));
  const endPose = options?.endPose;
  const hasScriptedTransition = Boolean(endPose && endPose !== pose);

  if (hasScriptedTransition && endPose) {
    const sceneDuration = Math.max(0.5, options?.sceneDuration ?? 1.5);
    const startNorm = THREE.MathUtils.clamp(options?.poseTransitionAt ?? 0.45, 0, 0.95);
    const startSec = startNorm * sceneDuration;
    const durSec = Math.max(0.08, options?.poseTransitionDuration ?? 0.35);
    const sTime = shotTime ?? 0;
    const rawAlpha = THREE.MathUtils.clamp((sTime - startSec) / durSec, 0, 1);
    const alpha = rawAlpha * rawAlpha * (3 - 2 * rawAlpha);

    const desiredFreq = THREE.MathUtils.lerp(
      getPoseStrideFreq(pose),
      getPoseStrideFreq(endPose),
      alpha
    );
    state.currentFreq = dt > 0 ? THREE.MathUtils.damp(state.currentFreq, desiredFreq, 8.5, dt) : desiredFreq;
    if (dt > 0) {
      state.stridePhase += dt * state.currentFreq;
    } else {
      state.stridePhase = elapsed * desiredFreq;
    }

    samplePoseJoints(pose, elapsed, state.stridePhase, isMonster, baseHipsY, shotTime, state.fromJoints);
    samplePoseJoints(endPose, elapsed, state.stridePhase, isMonster, baseHipsY, shotTime, state.toJoints);
    lerpPoseJoints(state.fromJoints, state.toJoints, alpha, state.outJoints);

    if (alpha > 0 && alpha < 1 && (endPose === 'crouch' || endPose === 'cheer' || endPose === 'lunge')) {
      state.outJoints.hipOffsetY -= Math.sin(alpha * Math.PI) * 0.03;
    }

    state.initialized = true;
    state.currentPose = alpha >= 0.99 ? endPose : pose;
    state.fromPose = null;
    state.blendElapsed = 1;
    state.blendDuration = durSec;
  } else if (!state.initialized) {
    state.initialized = true;
    state.currentPose = pose;
    state.fromPose = null;
    state.blendElapsed = 1;
    state.blendDuration = 0.001;
    state.currentFreq = getPoseStrideFreq(pose);
    state.stridePhase = elapsed * state.currentFreq;
    samplePoseJoints(pose, elapsed, state.stridePhase, isMonster, baseHipsY, shotTime, state.outJoints);
    copyPoseJoints(state.outJoints, state.fromJoints);
  } else {
    if (pose !== state.currentPose) {
      const prevFinished = state.blendDuration <= 0 || state.blendElapsed >= state.blendDuration * 0.96;
      state.fromPose = prevFinished ? state.currentPose : null;
      copyPoseJoints(state.outJoints, state.fromJoints);
      state.blendDuration = getPoseTransitionDuration(state.currentPose, pose);
      state.blendElapsed = 0;
      state.currentPose = pose;
    }

    state.blendElapsed = Math.min(state.blendDuration, state.blendElapsed + dt);
    const rawAlpha =
      state.blendDuration > 0
        ? THREE.MathUtils.clamp(state.blendElapsed / state.blendDuration, 0, 1)
        : 1;
    const alpha = rawAlpha * rawAlpha * (3 - 2 * rawAlpha);

    const desiredFreq = getPoseStrideFreq(pose);
    state.currentFreq = dt > 0 ? THREE.MathUtils.damp(state.currentFreq, desiredFreq, 7.5, dt) : desiredFreq;
    if (dt > 0) {
      state.stridePhase += dt * state.currentFreq;
    } else {
      state.stridePhase = elapsed * desiredFreq;
    }

    samplePoseJoints(pose, elapsed, state.stridePhase, isMonster, baseHipsY, shotTime, state.toJoints);

    if (alpha >= 0.999) {
      copyPoseJoints(state.toJoints, state.outJoints);
      state.fromPose = null;
    } else {
      if (state.fromPose !== null) {
        samplePoseJoints(
          state.fromPose,
          elapsed,
          state.stridePhase,
          isMonster,
          baseHipsY,
          shotTime,
          state.fromJoints
        );
      }
      lerpPoseJoints(state.fromJoints, state.toJoints, alpha, state.outJoints);
      if (pose === 'crouch' || pose === 'cheer' || pose === 'lunge') {
        state.outJoints.hipOffsetY -= Math.sin(alpha * Math.PI) * 0.03;
      }
    }
  }

  const o = state.outJoints;
  rig.hips.position.y = baseHipsY + o.hipOffsetY;
  rig.hips.rotation.set(o.hipsRotX, 0, o.hipsRotZ);
  rig.torso.position.y = 0;
  rig.torso.rotation.set(o.torsoRotX, 0, o.torsoRotZ);
  rig.head.rotation.set(o.headRotX, o.headRotY, o.headRotZ);
  rig.leftArm.rotation.set(o.leftArmX, 0, o.leftArmZ);
  rig.rightArm.rotation.set(o.rightArmX, 0, o.rightArmZ);
  rig.leftLeg.rotation.set(o.leftLegX, 0, 0);
  rig.rightLeg.rotation.set(o.rightLegX, 0, 0);
}
