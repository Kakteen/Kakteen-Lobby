import * as THREE from 'three';

export const VALID_SKINS = [
  'classic',
  'golden',
  'marble',
  'obsidian',
  'emerald',
  'crimson',
  'cyber',
  'pastel',
] as const;

export const VALID_HATS = [
  'none',
  'crown',
  'wizard',
  'laurel',
  'visor',
  'astronaut',
] as const;

export const VALID_BACKS = [
  'none',
  'cape',
  'wings',
  'jetpack',
  'scrollpack',
] as const;

export type SkinId = (typeof VALID_SKINS)[number];
export type HatId = (typeof VALID_HATS)[number];
export type BackId = (typeof VALID_BACKS)[number];

export interface AvatarAppearance {
  skinId: SkinId;
  hatId: HatId;
  backId: BackId;
}

export interface SkinPreset {
  id: SkinId;
  label: string;
  swatch: string;
  tunicColor: number | null; // null = use player's session hue
  trimColor: number;
  trouserColor: number;
  bootColor: number;
  skinColor: number;
  visorEmissive: number;
  metalness: number;
  roughness: number;
}

export const SKIN_PRESETS: SkinPreset[] = [
  {
    id: 'classic',
    label: 'Explorer',
    swatch: '#38BDF8',
    tunicColor: null,
    trimColor: 0x0f172a,
    trouserColor: 0x1e293b,
    bootColor: 0x0f172a,
    skinColor: 0xffd7b5,
    visorEmissive: 0x22d3ee,
    metalness: 0.08,
    roughness: 0.62,
  },
  {
    id: 'golden',
    label: 'Gilded Paladin',
    swatch: '#F59E0B',
    tunicColor: 0xd99b26,
    trimColor: 0xfef08a,
    trouserColor: 0x451a03,
    bootColor: 0x92400e,
    skinColor: 0xffd7b5,
    visorEmissive: 0xfde047,
    metalness: 0.62,
    roughness: 0.34,
  },
  {
    id: 'marble',
    label: 'Atrium Marble',
    swatch: '#E7E5E4',
    tunicColor: 0xe7e2d8,
    trimColor: 0xc99e48,
    trouserColor: 0xd6cfc2,
    bootColor: 0x78716c,
    skinColor: 0xede8df,
    visorEmissive: 0xfbbf24,
    metalness: 0.14,
    roughness: 0.32,
  },
  {
    id: 'obsidian',
    label: 'Obsidian Knight',
    swatch: '#A855F7',
    tunicColor: 0x181c28,
    trimColor: 0xa855f7,
    trouserColor: 0x111827,
    bootColor: 0x090d16,
    skinColor: 0xe2e8f0,
    visorEmissive: 0xc084fc,
    metalness: 0.55,
    roughness: 0.42,
  },
  {
    id: 'emerald',
    label: 'Verdant Ranger',
    swatch: '#10B981',
    tunicColor: 0x15803d,
    trimColor: 0x6ee7b7,
    trouserColor: 0x3f2e21,
    bootColor: 0x291d14,
    skinColor: 0xf6c9a4,
    visorEmissive: 0x34d399,
    metalness: 0.12,
    roughness: 0.66,
  },
  {
    id: 'crimson',
    label: 'Crimson Duelist',
    swatch: '#F43F5E',
    tunicColor: 0xbe123c,
    trimColor: 0xfda4af,
    trouserColor: 0x1f2430,
    bootColor: 0x11131a,
    skinColor: 0xffd7b5,
    visorEmissive: 0xfb7185,
    metalness: 0.2,
    roughness: 0.52,
  },
  {
    id: 'cyber',
    label: 'Cyber Vanguard',
    swatch: '#22D3EE',
    tunicColor: 0x0f172a,
    trimColor: 0x22d3ee,
    trouserColor: 0x162033,
    bootColor: 0x090f1d,
    skinColor: 0xe2e8f0,
    visorEmissive: 0x00f0ff,
    metalness: 0.68,
    roughness: 0.28,
  },
  {
    id: 'pastel',
    label: 'Starlight Astral',
    swatch: '#818CF8',
    tunicColor: 0x6366f1,
    trimColor: 0xf472b6,
    trouserColor: 0x312e81,
    bootColor: 0x1e1b4b,
    skinColor: 0xffe4cc,
    visorEmissive: 0xf472b6,
    metalness: 0.24,
    roughness: 0.44,
  },
];

export const HAT_PRESETS: Array<{ id: HatId; label: string }> = [
  { id: 'none', label: 'Explorer Cap' },
  { id: 'crown', label: 'Royal Crown' },
  { id: 'wizard', label: 'Astral Hat' },
  { id: 'laurel', label: 'Gold Laurel' },
  { id: 'visor', label: 'Cyber Crest' },
  { id: 'astronaut', label: 'Astro Dome' },
];

export const BACK_PRESETS: Array<{ id: BackId; label: string }> = [
  { id: 'none', label: 'Field Pack' },
  { id: 'cape', label: 'Royal Cape' },
  { id: 'wings', label: 'Prism Wings' },
  { id: 'jetpack', label: 'Sky Jetpack' },
  { id: 'scrollpack', label: 'Scroll Satchel' },
];

export const DEFAULT_APPEARANCE: AvatarAppearance = {
  skinId: 'classic',
  hatId: 'none',
  backId: 'none',
};

const AVATAR_STORAGE_KEY = 'lobby_atrium_avatar_v1';

export function sanitizeSkinId(raw: unknown): SkinId {
  return typeof raw === 'string' && (VALID_SKINS as readonly string[]).includes(raw)
    ? (raw as SkinId)
    : 'classic';
}

export function sanitizeHatId(raw: unknown): HatId {
  return typeof raw === 'string' && (VALID_HATS as readonly string[]).includes(raw)
    ? (raw as HatId)
    : 'none';
}

export function sanitizeBackId(raw: unknown): BackId {
  return typeof raw === 'string' && (VALID_BACKS as readonly string[]).includes(raw)
    ? (raw as BackId)
    : 'none';
}

export function loadSavedAppearance(): AvatarAppearance {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APPEARANCE };
    const parsed = JSON.parse(raw) as Partial<AvatarAppearance>;
    return {
      skinId: sanitizeSkinId(parsed.skinId),
      hatId: sanitizeHatId(parsed.hatId),
      backId: sanitizeBackId(parsed.backId),
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveAppearance(appearance: AvatarAppearance): AvatarAppearance {
  const clean: AvatarAppearance = {
    skinId: sanitizeSkinId(appearance.skinId),
    hatId: sanitizeHatId(appearance.hatId),
    backId: sanitizeBackId(appearance.backId),
  };
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage write errors
  }
  return clean;
}

export interface AvatarRig {
  group: THREE.Group;
  bodyRoot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  auraGroup: THREE.Group;
  shadowMesh: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  tagTexture: THREE.CanvasTexture | null;
  skinId: SkinId;
  hatId: HatId;
  backId: BackId;
}

export function createAvatarRig(options: {
  name?: string;
  baseColor: number;
  appearance: AvatarAppearance;
  aura?: boolean;
  showNameplate?: boolean;
}): AvatarRig {
  const group = new THREE.Group();
  const preset =
    SKIN_PRESETS.find((s) => s.id === options.appearance.skinId) ?? SKIN_PRESETS[0];

  const tunicHex = preset.tunicColor ?? options.baseColor;
  const tunicColor = new THREE.Color(tunicHex);
  const tunicMat = new THREE.MeshStandardMaterial({
    color: tunicColor,
    emissive: tunicColor,
    emissiveIntensity: preset.id === 'cyber' || preset.id === 'obsidian' ? 0.08 : 0.14,
    roughness: preset.roughness,
    metalness: preset.metalness,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: preset.trimColor,
    emissive: preset.trimColor,
    emissiveIntensity: preset.id === 'cyber' || preset.id === 'obsidian' ? 0.55 : 0.12,
    roughness: 0.34,
    metalness: 0.65,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: preset.skinColor,
    roughness: 0.78,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: preset.trouserColor,
    roughness: 0.74,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: preset.bootColor,
    roughness: 0.82,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1222,
    emissive: preset.visorEmissive,
    emissiveIntensity: 0.55,
    roughness: 0.26,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.18,
    roughness: 0.25,
    metalness: 0.88,
  });

  // Contact shadow
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x050812,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowMesh = new THREE.Mesh(new THREE.CircleGeometry(0.38, 16), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  group.add(shadowMesh);

  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  // Legs (hip pivot at y = 0.68)
  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.68, 0);
    const trousers = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.22), trouserMat);
    trousers.position.set(0, -0.23, 0);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.22, 0.25), bootMat);
    boot.position.set(0, -0.57, -0.015);
    pivot.add(trousers, boot);
    bodyRoot.add(pivot);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.12);
  const rightLegPivot = makeLeg(0.12);

  // Torso + Trim Belt
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.26), tunicMat);
  torso.position.set(0, 1.0, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.09, 0.275), trimMat);
  belt.position.set(0, 0.74, 0);
  const collarTrim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.275), trimMat);
  collarTrim.position.set(0, 1.29, 0);
  bodyRoot.add(torso, belt, collarTrim);

  // Back Accessory (mounted on torso back +Z)
  const backId = options.appearance.backId;
  if (backId === 'none') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.4, 0.12), trouserMat);
    pack.position.set(0, 1.02, 0.18);
    bodyRoot.add(pack);
  } else if (backId === 'cape') {
    const capeMat = new THREE.MeshStandardMaterial({
      color: preset.trimColor,
      emissive: preset.trimColor,
      emissiveIntensity: 0.1,
      roughness: 0.78,
    });
    const claspL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), goldMat);
    claspL.position.set(-0.2, 1.28, 0.14);
    const claspR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), goldMat);
    claspR.position.set(0.2, 1.28, 0.14);
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.92, 0.05), capeMat);
    drape.position.set(0, 0.85, 0.21);
    drape.rotation.x = -0.14;
    bodyRoot.add(claspL, claspR, drape);
  } else if (backId === 'wings') {
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: preset.visorEmissive,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.3,
    });
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.04), wingMat);
      wing.position.set(side * 0.38, 1.18, 0.22);
      wing.rotation.z = side * 0.38;
      wing.rotation.y = -side * 0.35;
      const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.04), wingMat);
      lowerWing.position.set(side * 0.31, 0.94, 0.22);
      lowerWing.rotation.z = side * 0.18;
      lowerWing.rotation.y = -side * 0.35;
      bodyRoot.add(wing, lowerWing);
    }
  } else if (backId === 'jetpack') {
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.3,
      metalness: 0.85,
    });
    const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.1), trimMat);
    bridge.position.set(0, 1.06, 0.17);
    bodyRoot.add(bridge);
    for (const side of [-1, 1]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.44, 10), tankMat);
      tank.position.set(side * 0.13, 1.04, 0.22);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.12, 8), bootMat);
      nozzle.position.set(side * 0.13, 0.78, 0.22);
      const glow = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 8), flameMat);
      glow.rotation.x = Math.PI;
      glow.position.set(side * 0.13, 0.66, 0.22);
      bodyRoot.add(tank, nozzle, glow);
    }
  } else if (backId === 'scrollpack') {
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.78 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.12), leatherMat);
    satchel.position.set(0, 0.98, 0.18);
    const scrollA = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.48, 10), paperMat);
    scrollA.rotation.z = Math.PI / 2 - 0.22;
    scrollA.position.set(0, 1.2, 0.2);
    const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 8), goldMat);
    capL.rotation.z = Math.PI / 2 - 0.22;
    capL.position.set(-0.23, 1.25, 0.2);
    const capR = capL.clone();
    capR.position.set(0.23, 1.15, 0.2);
    bodyRoot.add(satchel, scrollA, capL, capR);
  }

  // Arms (shoulder pivot at y = 1.26)
  const makeArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.26, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.34, 0.18), tunicMat);
    sleeve.position.set(0, -0.14, 0);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.24, 0.165), skinMat);
    hand.position.set(0, -0.42, 0);
    pivot.add(sleeve, hand);
    bodyRoot.add(pivot);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.33);
  const rightArmPivot = makeArm(0.33);

  // Head + Visor/Eyes facing -Z
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.position.set(0, 1.52, 0);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.04), visorMat);
  visor.position.set(0, 1.54, -0.19);
  const eyeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), eyeMat);
  eyeLeft.position.set(-0.08, 1.54, -0.205);
  const eyeRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.02), eyeMat);
  eyeRight.position.set(0.08, 1.54, -0.205);
  bodyRoot.add(head, visor, eyeLeft, eyeRight);

  // Hat / Head Accessory
  const hatId = options.appearance.hatId;
  if (hatId === 'none') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.12, 0.41), trouserMat);
    cap.position.set(0, 1.68, 0);
    bodyRoot.add(cap);
  } else if (hatId === 'crown') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.11, 12), goldMat);
    band.position.set(0, 1.75, 0);
    bodyRoot.add(band);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 4), goldMat);
      point.position.set(Math.cos(a) * 0.16, 1.86, Math.sin(a) * 0.16);
      bodyRoot.add(point);
    }
  } else if (hatId === 'wizard') {
    const wizMat = new THREE.MeshStandardMaterial({
      color: 0x312e81,
      roughness: 0.65,
    });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.05, 16), wizMat);
    brim.position.set(0, 1.71, 0);
    const starBand = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.07, 14), goldMat);
    starBand.position.set(0, 1.76, 0);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 14), wizMat);
    cone.position.set(0, 2.0, 0.04);
    cone.rotation.x = 0.14;
    bodyRoot.add(brim, starBand, cone);
  } else if (hatId === 'laurel') {
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.038, 8, 18), goldMat);
    wreath.rotation.x = Math.PI / 2 - 0.18;
    wreath.position.set(0, 1.69, 0);
    bodyRoot.add(wreath);
  } else if (hatId === 'visor') {
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.43), trouserMat);
    helm.position.set(0, 1.68, 0);
    const cyberBeam = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.08), visorMat);
    cyberBeam.position.set(0, 1.56, -0.2);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.34), trimMat);
    fin.position.set(0, 1.8, 0.02);
    bodyRoot.add(helm, cyberBeam, fin);
  } else if (hatId === 'astronaut') {
    const domeMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.48,
      roughness: 0.1,
    });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.045, 8, 18), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.33, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 12), domeMat);
    dome.position.set(0, 1.54, 0);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), goldMat);
    ant.position.set(0.2, 1.85, 0.05);
    bodyRoot.add(collar, dome, ant);
  }

  // Nameplate sprite
  let tagTexture: THREE.CanvasTexture | null = null;
  if (options.showNameplate !== false && options.name) {
    const tagCanvas = document.createElement('canvas');
    tagCanvas.width = 256;
    tagCanvas.height = 64;
    const context = tagCanvas.getContext('2d');
    if (context) {
      context.fillStyle = 'rgba(7, 12, 25, 0.84)';
      context.fillRect(4, 8, 248, 48);
      context.fillStyle = `#${tunicColor.getHexString()}`;
      context.fillRect(4, 8, 6, 48);
      context.fillStyle = '#ffffff';
      context.font = '600 26px sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(options.name.slice(0, 20), 132, 33, 222);
    }
    tagTexture = new THREE.CanvasTexture(tagCanvas);
    const tag = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tagTexture, transparent: true, depthWrite: false })
    );
    tag.position.y = 2.16;
    tag.scale.set(1.65, 0.41, 1);
    group.add(tag);
  }

  // Golden Aura Halo
  const auraGroup = new THREE.Group();
  auraGroup.position.y = 1.98;
  const auraRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.025, 6, 20),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.88 })
  );
  auraRing.rotation.x = Math.PI / 2;
  auraGroup.add(auraRing);
  const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  for (let s = 0; s < 4; s++) {
    const a = (s / 4) * Math.PI * 2;
    const spark = new THREE.Mesh(sparkGeo, sparkMat);
    spark.position.set(Math.cos(a) * 0.48, -0.35 + (s % 2) * 0.25, Math.sin(a) * 0.48);
    auraGroup.add(spark);
  }
  auraGroup.visible = Boolean(options.aura);
  group.add(auraGroup);

  return {
    group,
    bodyRoot,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    auraGroup,
    shadowMesh,
    shadowMat,
    tagTexture,
    skinId: options.appearance.skinId,
    hatId: options.appearance.hatId,
    backId: options.appearance.backId,
  };
}

export function disposeAvatarRig(rig: AvatarRig): void {
  const materials = new Set<THREE.Material>();
  rig.group.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh && !(object as THREE.Sprite).isSprite) return;
    const renderable = object as THREE.Mesh | THREE.Sprite;
    if ('geometry' in renderable && renderable.geometry) {
      renderable.geometry.dispose();
    }
    const material = renderable.material;
    if (Array.isArray(material)) {
      material.forEach((entry) => materials.add(entry));
    } else if (material) {
      materials.add(material);
    }
  });
  for (const material of materials) {
    material.dispose();
  }
  rig.tagTexture?.dispose();
}
