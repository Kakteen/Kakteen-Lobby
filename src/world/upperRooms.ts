import * as THREE from 'three';
import type { CircleCollider, WorldLayout } from './layout';
import type { TextureLibrary } from './textures';

interface AnimatedDoor {
  doorId: string;
  pivot: THREE.Object3D;
  kind: 'rotateY' | 'slideX';
  closedVal: number;
  openVal: number;
  currentVal: number;
  isOpen: boolean;
}

interface AnimatedSwitch {
  id: string;
  group: THREE.Group;
  indicatorMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
  activated: boolean;
  onAnimate: (progress: number, elapsed: number) => void;
}

interface CollectibleRelicMesh {
  id: string;
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  baseY: number;
  collected: boolean;
}

export interface UpperRoomsContext {
  propColliders: CircleCollider[];
  setActivatedSwitches: (switchIds: ReadonlySet<string>) => void;
  setCollectedRelics: (relicIds: ReadonlySet<string>) => void;
  update: (elapsed: number, dt: number, playerPos: THREE.Vector3) => void;
}

/**
 * Builds the 4 decorated 1st-floor chambers (Grand Library, Art Gallery, Celestial Observatory,
 * Treasury Vault + Inner Sanctum), secret connecting stone passages, interactive switches,
 * animated hidden doors, and 8 collectible relics.
 */
export function buildUpperRooms(
  scene: THREE.Scene,
  layout: WorldLayout,
  textures: TextureLibrary,
  isLowEnd: boolean
): UpperRoomsContext {
  const root = new THREE.Group();
  root.name = 'UpperFloorChambers';

  const propColliders: CircleCollider[] = [];
  const animatedDoors: AnimatedDoor[] = [];
  const animatedSwitches = new Map<string, AnimatedSwitch>();
  const relicMeshes = new Map<string, CollectibleRelicMesh>();

  const Y0 = layout.upperGalleryY; // 5.0
  const CEIL_Y = Y0 + 4.55; // 9.55

  // Shared materials
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.atriumUpperStone,
    roughness: 0.72,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.atriumMarble,
    roughness: 0.36,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89a3c,
    roughness: 0.3,
    metalness: 0.85,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.48,
    metalness: 0.76,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    map: textures.libraryWood,
    roughness: 0.62,
    metalness: 0.05,
  });
  const booksMat = new THREE.MeshStandardMaterial({
    map: textures.libraryBooks,
    roughness: 0.7,
    metalness: 0.06,
  });
  const damaskMat = new THREE.MeshStandardMaterial({
    map: textures.galleryDamask,
    roughness: 0.76,
    metalness: 0.04,
  });
  const velvetRedMat = new THREE.MeshStandardMaterial({
    color: 0x6b1623,
    roughness: 0.86,
  });
  const velvetEmeraldMat = new THREE.MeshStandardMaterial({
    color: 0x114232,
    roughness: 0.84,
  });
  const slateFloorMat = new THREE.MeshStandardMaterial({
    color: 0x171d29,
    roughness: 0.45,
    metalness: 0.14,
  });
  const observatoryWallMat = new THREE.MeshStandardMaterial({
    color: 0x131d36,
    roughness: 0.68,
    metalness: 0.12,
  });
  const observatoryDomeMat = new THREE.MeshStandardMaterial({
    map: textures.observatoryDome,
    emissiveMap: textures.observatoryDome,
    emissive: new THREE.Color(0x93c5fd),
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });
  const vaultFloorMat = new THREE.MeshStandardMaterial({
    map: textures.vaultFloor,
    roughness: 0.36,
    metalness: 0.22,
  });
  const vaultWallMat = new THREE.MeshStandardMaterial({
    color: 0x182028,
    roughness: 0.52,
    metalness: 0.48,
  });
  const glowWarmMat = new THREE.MeshStandardMaterial({
    color: 0xffe8ba,
    emissive: 0xffb347,
    emissiveIntensity: 1.25,
    roughness: 0.25,
  });
  const floorPolygonMat = (mat: THREE.MeshStandardMaterial) => {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
    return mat;
  };

  // Single dynamic chamber accent PointLight moved to whichever chamber the player visits
  const dynamicUpperLight = new THREE.PointLight(0xffcb7a, isLowEnd ? 1.15 : 1.55, 19, 1.35);
  dynamicUpperLight.position.set(-21.0, Y0 + 3.6, -6.2);
  root.add(dynamicUpperLight);

  const addWallBox = (
    x: number,
    yCenter: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, yCenter, z);
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  const addThresholdSill = (x: number, z: number, accentHex: string) => {
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.03, 3.0),
      floorPolygonMat(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(accentHex),
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.16,
          roughness: 0.4,
          metalness: 0.35,
        })
      )
    );
    sill.position.set(x, Y0 + 0.015, z);
    root.add(sill);
  };

  const addChamberLantern = (x: number, y: number, z: number, tint = 0xffc66d) => {
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: tint,
      emissiveIntensity: 1.2,
      roughness: 0.22,
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lanternMat);
    orb.position.set(x, y, z);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.08, 8), brassMat);
    cap.position.set(x, y + 0.15, z);
    root.add(orb, cap);
  };

  // ============================================================================
  // 1. GRAND LIBRARY (West North: x = -28.0..-14.2, z = -11.5..-0.9)
  // ============================================================================
  {
    const libFloor = new THREE.Mesh(
      new THREE.BoxGeometry(13.78, 0.26, 10.64),
      floorPolygonMat(walnutMat.clone())
    );
    libFloor.position.set(-21.29, Y0 - 0.13, -6.2);
    libFloor.receiveShadow = true;
    root.add(libFloor);

    // Ceiling
    addWallBox(-21.22, CEIL_Y + 0.14, -6.2, 13.84, 0.28, 10.64, walnutMat);
    addThresholdSill(-14.2, -6.2, '#F59E0B');

    // Perimeter walls
    addWallBox(-21.1, Y0 + 2.28, -11.5, 13.8, 4.56, 0.32, walnutMat); // North
    addWallBox(-28.0, Y0 + 2.28, -6.2, 0.34, 4.56, 10.6, walnutMat); // West back
    // South wall split around West secret passage opening (x = -23.0 .. -20.8)
    addWallBox(-17.6, Y0 + 2.28, -0.9, 6.4, 4.56, 0.28, walnutMat);
    addWallBox(-25.5, Y0 + 2.28, -0.9, 5.0, 4.56, 0.28, walnutMat);
    addWallBox(-21.9, Y0 + 3.9, -0.9, 2.2, 1.32, 0.28, walnutMat); // Lintel over bookcase door

    // Crimson woven carpet runner
    const rug = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.025, 3.2), velvetRedMat);
    rug.position.set(-20.4, Y0 + 0.015, -6.2);
    root.add(rug);

    // Tall Gilt Bookshelves lining North, West, and South walls
    const shelfSpecs: Array<{ x: number; z: number; w: number; d: number; rotY: number }> = [
      { x: -18.2, z: -11.15, w: 4.8, d: 0.42, rotY: 0 },
      { x: -24.4, z: -11.15, w: 4.8, d: 0.42, rotY: 0 },
      { x: -27.62, z: -4.2, w: 5.2, d: 0.42, rotY: Math.PI / 2 },
      { x: -17.6, z: -1.24, w: 5.2, d: 0.42, rotY: 0 },
      { x: -25.5, z: -1.24, w: 4.2, d: 0.42, rotY: 0 },
    ];
    for (const sh of shelfSpecs) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(sh.w, 3.6, sh.d), booksMat);
      shelf.position.set(sh.x, Y0 + 1.8, sh.z);
      shelf.rotation.y = sh.rotY;
      root.add(shelf);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(sh.w + 0.16, 0.18, sh.d + 0.12), walnutMat);
      crown.position.set(sh.x, Y0 + 3.68, sh.z);
      crown.rotation.y = sh.rotY;
      root.add(crown);
    }

    // Brass rolling library ladder on North shelf
    const ladder = new THREE.Group();
    ladder.position.set(-22.2, Y0, -10.75);
    ladder.rotation.x = 0.18;
    const railL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 8), brassMat);
    railL.position.set(-0.24, 1.65, 0);
    const railR = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 8), brassMat);
    railR.position.set(0.24, 1.65, 0);
    ladder.add(railL, railR);
    for (let r = 0; r < 8; r++) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.08), walnutMat);
      rung.position.set(0, 0.35 + r * 0.4, 0);
      ladder.add(rung);
    }
    root.add(ladder);

    // Warm Stone Fireplace Hearth in NW Alcove (-27.4, Y0, -9.7)
    const hearth = new THREE.Group();
    hearth.position.set(-27.45, Y0, -9.7);
    const mantel = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 2.3), marbleMat);
    mantel.position.set(0, 1.1, 0);
    const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.0, 1.25), darkIronMat);
    firebox.position.set(0.24, 0.55, 0);
    const embers = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({
        color: 0xff6b2b,
        emissive: 0xff4500,
        emissiveIntensity: 1.8,
        roughness: 0.4,
      })
    );
    embers.scale.set(0.7, 0.5, 1.6);
    embers.position.set(0.28, 0.25, 0);
    hearth.add(mantel, firebox, embers);
    root.add(hearth);
    propColliders.push({ x: -27.45, z: -9.7, radius: 0.85, minY: 4.5, maxY: 8.5 });

    // Central Reading Desk below relic_quill (-21.2, 6.15, -6.2)
    const readingDesk = new THREE.Group();
    readingDesk.position.set(-21.2, Y0, -6.2);
    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.74, 0.8), walnutMat);
    deskBase.position.y = 0.37;
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.08, 0.96), marbleMat);
    deskTop.position.y = 0.78;
    const brassLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.22, 10), brassMat);
    brassLamp.position.set(0.36, 0.96, -0.24);
    readingDesk.add(deskBase, deskTop, brassLamp);
    root.add(readingDesk);
    propColliders.push({ x: -21.2, z: -6.2, radius: 0.58, minY: 4.5, maxY: 7.2 });

    // Relic pedestal near Hearth (-26.2, Y0, -9.7)
    const lexPed = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.72, 12), marbleMat);
    lexPed.position.set(-26.2, Y0 + 0.36, -9.7);
    root.add(lexPed);
    propColliders.push({ x: -26.2, z: -9.7, radius: 0.44, minY: 4.5, maxY: 7.0 });

    addChamberLantern(-18.2, Y0 + 3.4, -8.8);
    addChamberLantern(-24.2, Y0 + 3.4, -3.6);

    // SECRET BOOKCASE DOOR (door_library_bookcase: z = -0.9, x = -23.0..-20.8)
    const bookcasePivot = new THREE.Group();
    bookcasePivot.position.set(-23.0, Y0, -0.9);
    const bookcaseLeaf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.22, 0.34), booksMat);
    bookcaseLeaf.position.set(1.1, 1.61, 0);
    const bookcaseTrim = new THREE.Mesh(new THREE.BoxGeometry(2.24, 3.26, 0.14), walnutMat);
    bookcaseTrim.position.set(1.1, 1.63, -0.14);
    bookcasePivot.add(bookcaseLeaf, bookcaseTrim);
    root.add(bookcasePivot);
    animatedDoors.push({
      doorId: 'door_library_bookcase',
      pivot: bookcasePivot,
      kind: 'rotateY',
      closedVal: 0,
      openVal: Math.PI * 0.48,
      currentVal: 0,
      isOpen: false,
    });

    // HIDDEN SWITCH: Tilted Emerald Codex (-19.6, 6.25, -1.45)
    const codexGroup = new THREE.Group();
    codexGroup.position.set(-19.6, Y0 + 1.25, -1.26);
    const codexMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x34d399,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    });
    const codexBook = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 0.28), codexMat);
    codexBook.rotation.x = 0.42;
    codexGroup.add(codexBook);
    const codexHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.24, 18),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    codexHalo.position.set(0, 0.26, -0.12);
    codexGroup.add(codexHalo);
    root.add(codexGroup);
    animatedSwitches.set('switch_library', {
      id: 'switch_library',
      group: codexGroup,
      indicatorMat: codexMat,
      haloMesh: codexHalo,
      activated: false,
      onAnimate: (prog, elapsed) => {
        codexBook.rotation.x = THREE.MathUtils.lerp(0.42, 0.0, prog);
        codexBook.position.z = THREE.MathUtils.lerp(-0.1, 0.02, prog);
        codexHalo.rotation.z = elapsed * 1.4;
      },
    });
  }

  // ============================================================================
  // 2. ART GALLERY (West South: x = -28.0..-14.2, z = +0.9..+11.5)
  // ============================================================================
  {
    const galFloor = new THREE.Mesh(
      new THREE.BoxGeometry(13.78, 0.26, 10.64),
      floorPolygonMat(slateFloorMat.clone())
    );
    galFloor.position.set(-21.29, Y0 - 0.13, 6.2);
    galFloor.receiveShadow = true;
    root.add(galFloor);

    addWallBox(-21.22, CEIL_Y + 0.14, 6.2, 13.84, 0.28, 10.64, stoneMat);
    addThresholdSill(-14.2, 6.2, '#FB7185');

    // Perimeter damask walls
    addWallBox(-21.1, Y0 + 2.28, 11.5, 13.8, 4.56, 0.32, damaskMat); // South
    addWallBox(-28.0, Y0 + 2.28, 6.2, 0.34, 4.56, 10.6, damaskMat); // West back
    // North wall split around West Secret Passage opening (x = -23.0 .. -20.8)
    addWallBox(-17.6, Y0 + 2.28, 0.9, 6.4, 4.56, 0.28, damaskMat);
    addWallBox(-25.5, Y0 + 2.28, 0.9, 5.0, 4.56, 0.28, damaskMat);
    addWallBox(-21.9, Y0 + 3.9, 0.9, 2.2, 1.32, 0.28, damaskMat);

    // Plush Crimson Gallery Carpet
    const galRug = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.025, 3.6), velvetRedMat);
    galRug.position.set(-20.6, Y0 + 0.015, 6.2);
    root.add(galRug);

    // Framed Curated Gallery Paintings
    const placePainting = (
      variant: number,
      x: number,
      y: number,
      z: number,
      rotY: number,
      w = 2.6,
      h = 1.9
    ) => {
      const tex = textures.createGalleryPaintingTexture(variant);
      const canvasMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.24,
        roughness: 0.42,
      });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.12), [
        brassMat,
        brassMat,
        brassMat,
        brassMat,
        canvasMat,
        brassMat,
      ]);
      frame.position.set(x, y, z);
      frame.rotation.y = rotY;
      root.add(frame);

      const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.16), brassMat);
      lightBar.position.set(x, y + h / 2 + 0.22, z);
      lightBar.rotation.y = rotY;
      root.add(lightBar);
    };

    // West Back Wall trio of framed canvases
    placePainting(1, -27.76, Y0 + 2.2, 3.4, Math.PI / 2, 2.6, 1.9);
    placePainting(2, -27.76, Y0 + 2.2, 6.2, Math.PI / 2, 2.8, 2.0);
    placePainting(3, -27.76, Y0 + 2.2, 9.0, Math.PI / 2, 2.6, 1.9);
    // South wall paintings
    placePainting(4, -18.5, Y0 + 2.2, 11.26, Math.PI, 2.8, 1.95);
    placePainting(1, -24.5, Y0 + 2.2, 11.26, Math.PI, 2.8, 1.95);

    // Center Velvet Viewing Bench (-20.4, Y0, 6.2)
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.52, 0.85), velvetRedMat);
    bench.position.set(-20.4, Y0 + 0.42, 6.2);
    const benchLegs = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.65), brassMat);
    benchLegs.position.set(-20.4, Y0 + 0.12, 6.2);
    root.add(bench, benchLegs);
    propColliders.push({ x: -20.4, z: 6.2, radius: 0.72, minY: 4.5, maxY: 7.0 });

    // Marble Sculptor Pedestal for Royal Brush Relic (-25.8, Y0, 9.6)
    const brushPed = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.82, 12), marbleMat);
    brushPed.position.set(-25.8, Y0 + 0.41, 9.6);
    root.add(brushPed);
    propColliders.push({ x: -25.8, z: 9.6, radius: 0.48, minY: 4.5, maxY: 7.0 });

    addChamberLantern(-18.2, Y0 + 3.4, 3.4);
    addChamberLantern(-24.2, Y0 + 3.4, 9.0);

    // SECRET HINGED MURAL DOOR (door_gallery_painting: z = +0.9, x = -23.0..-20.8)
    const muralPivot = new THREE.Group();
    muralPivot.position.set(-23.0, Y0, 0.9);
    const muralWall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.22, 0.26), damaskMat);
    muralWall.position.set(1.1, 1.61, 0);
    const muralTex = textures.createGalleryPaintingTexture(4);
    const muralArt = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 2.35, 0.08),
      [
        brassMat,
        brassMat,
        brassMat,
        brassMat,
        new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.4 }),
        brassMat,
      ]
    );
    muralArt.position.set(1.1, 1.72, 0.15);
    muralPivot.add(muralWall, muralArt);
    root.add(muralPivot);
    animatedDoors.push({
      doorId: 'door_gallery_painting',
      pivot: muralPivot,
      kind: 'rotateY',
      closedVal: 0,
      openVal: -Math.PI * 0.48,
      currentVal: 0,
      isOpen: false,
    });

    // HIDDEN SWITCH: Crooked Atrium Blueprint Painting (-24.1, 6.4, 1.45)
    const bpGroup = new THREE.Group();
    bpGroup.position.set(-24.1, Y0 + 1.55, 1.12);
    const bpTex = textures.createGalleryPaintingTexture(0);
    const bpMat = new THREE.MeshStandardMaterial({
      map: bpTex,
      emissiveMap: bpTex,
      emissive: new THREE.Color(0x93c5fd),
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const bpFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.06, 0.12), [
      brassMat,
      brassMat,
      brassMat,
      brassMat,
      bpMat,
      brassMat,
    ]);
    bpFrame.rotation.z = -0.18;
    bpGroup.add(bpFrame);
    const bpHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.22, 18),
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })
    );
    bpHalo.position.set(0.66, -0.45, 0.1);
    bpGroup.add(bpHalo);
    root.add(bpGroup);
    animatedSwitches.set('switch_gallery', {
      id: 'switch_gallery',
      group: bpGroup,
      indicatorMat: bpMat,
      haloMesh: bpHalo,
      activated: false,
      onAnimate: (prog, elapsed) => {
        bpFrame.rotation.z = THREE.MathUtils.lerp(-0.18, 0.0, prog);
        bpHalo.rotation.z = elapsed * 1.4;
      },
    });
  }

  // ============================================================================
  // 3. CELESTIAL OBSERVATORY (East North: x = +14.2..+28.0, z = -11.5..-0.9)
  // ============================================================================
  {
    const obsFloor = new THREE.Mesh(
      new THREE.BoxGeometry(13.78, 0.26, 10.64),
      floorPolygonMat(slateFloorMat.clone())
    );
    obsFloor.position.set(21.29, Y0 - 0.13, -6.2);
    obsFloor.receiveShadow = true;
    root.add(obsFloor);

    // Night-sky Meridian Dome Ceiling
    const obsCeiling = new THREE.Mesh(new THREE.BoxGeometry(13.84, 0.28, 10.64), observatoryDomeMat);
    obsCeiling.position.set(21.22, CEIL_Y + 0.14, -6.2);
    root.add(obsCeiling);
    addThresholdSill(14.2, -6.2, '#60A5FA');

    // Perimeter walls
    addWallBox(21.1, Y0 + 2.28, -11.5, 13.8, 4.56, 0.32, observatoryWallMat); // North
    addWallBox(28.0, Y0 + 2.28, -6.2, 0.34, 4.56, 10.6, observatoryWallMat); // East back
    // South wall split around East Secret Passage opening (x = +20.8 .. +23.0)
    addWallBox(17.6, Y0 + 2.28, -0.9, 6.4, 4.56, 0.28, observatoryWallMat);
    addWallBox(25.5, Y0 + 2.28, -0.9, 5.0, 4.56, 0.28, observatoryWallMat);
    addWallBox(21.9, Y0 + 3.9, -0.9, 2.2, 1.32, 0.28, observatoryWallMat);

    // Brass Meridian Floor Inlay Ring
    const meridianRing = new THREE.Mesh(new THREE.RingGeometry(2.9, 3.12, 36), brassMat);
    meridianRing.rotation.x = -Math.PI / 2;
    meridianRing.position.set(21.0, Y0 + 0.015, -6.2);
    root.add(meridianRing);

    // Central Spinning Brass Orrery / Armillary Sphere (21.0, Y0, -6.2)
    const orreryBase = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.92, 0.72, 16), marbleMat);
    orreryBase.position.set(21.0, Y0 + 0.36, -6.2);
    root.add(orreryBase);
    propColliders.push({ x: 21.0, z: -6.2, radius: 0.92, minY: 4.5, maxY: 8.5 });

    const orreryGroup = new THREE.Group();
    orreryGroup.position.set(21.0, Y0 + 2.05, -6.2);
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 14, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.045, 8, 28), brassMat);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.045, 8, 28), brassMat);
    ringB.rotation.x = Math.PI / 3;
    const ringC = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.035, 8, 28), brassMat);
    ringC.rotation.y = Math.PI / 3;
    orreryGroup.add(sunCore, ringA, ringB, ringC);
    root.add(orreryGroup);

    // Brass Refractor Telescope on Tripod near NE Corner (26.4, Y0, -10.1)
    const teleGroup = new THREE.Group();
    teleGroup.position.set(26.4, Y0, -10.1);
    teleGroup.rotation.y = -Math.PI * 0.72;
    const tripodHub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.3, 8), walnutMat);
    tripodHub.position.y = 0.65;
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.55, 12), brassMat);
    scopeTube.position.set(0, 1.48, 0.15);
    scopeTube.rotation.x = Math.PI / 2 - 0.42;
    teleGroup.add(tripodHub, scopeTube);
    root.add(teleGroup);
    propColliders.push({ x: 26.4, z: -10.1, radius: 0.55, minY: 4.5, maxY: 7.2 });

    // Low plinth for Star Astrolabe Relic (25.4, Y0, -9.5)
    const astroPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.7, 12), marbleMat);
    astroPed.position.set(25.4, Y0 + 0.35, -9.5);
    root.add(astroPed);
    propColliders.push({ x: 25.4, z: -9.5, radius: 0.42, minY: 4.5, maxY: 7.0 });

    addChamberLantern(17.5, Y0 + 3.4, -3.2, 0x93c5fd);
    addChamberLantern(24.5, Y0 + 3.4, -8.8, 0x93c5fd);

    // SECRET SLIDING STAR-CHART HATCH (door_observatory_hatch: z = -0.9, x = +20.8..+23.0)
    const hatchPivot = new THREE.Group();
    hatchPivot.position.set(20.8, Y0, -0.9);
    const hatchLeaf = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.22, 0.28), darkIronMat);
    hatchLeaf.position.set(1.1, 1.61, 0);
    const hatchStar = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.05, 8, 22), brassMat);
    hatchStar.position.set(1.1, 1.65, -0.15);
    hatchPivot.add(hatchLeaf, hatchStar);
    root.add(hatchPivot);
    animatedDoors.push({
      doorId: 'door_observatory_hatch',
      pivot: hatchPivot,
      kind: 'slideX',
      closedVal: 20.8,
      openVal: 23.15,
      currentVal: 20.8,
      isOpen: false,
    });

    // HIDDEN SWITCH: Brass Orrery Lever Pedestal (21.9, 6.15, -3.25)
    const leverBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.96, 12), marbleMat);
    leverBase.position.set(21.9, Y0 + 0.48, -3.25);
    root.add(leverBase);
    propColliders.push({ x: 21.9, z: -3.25, radius: 0.42, minY: 4.5, maxY: 7.0 });

    const leverGroup = new THREE.Group();
    leverGroup.position.set(21.9, Y0 + 1.0, -3.25);
    const leverRod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.54, 8), brassMat);
    leverRod.position.set(0, 0.22, 0);
    leverRod.rotation.x = -0.45;
    const leverMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x60a5fa,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const leverOrb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), leverMat);
    leverOrb.position.set(0, 0.45, -0.2);
    const leverHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.27, 18),
      new THREE.MeshBasicMaterial({ color: 0x60a5fa, side: THREE.DoubleSide })
    );
    leverHalo.rotation.x = Math.PI / 2;
    leverHalo.position.set(0, 0.04, 0);
    leverGroup.add(leverRod, leverOrb, leverHalo);
    root.add(leverGroup);
    animatedSwitches.set('switch_observatory', {
      id: 'switch_observatory',
      group: leverGroup,
      indicatorMat: leverMat,
      haloMesh: leverHalo,
      activated: false,
      onAnimate: (prog, elapsed) => {
        leverRod.rotation.x = THREE.MathUtils.lerp(-0.45, 0.48, prog);
        leverOrb.position.z = THREE.MathUtils.lerp(-0.2, 0.2, prog);
        leverHalo.rotation.z = elapsed * 1.4;
      },
    });
  }

  // ============================================================================
  // 4. TREASURY VAULT & INNER SANCTUM (East South: x = +14.2..+28.0..+32.2, z = +0.9..+11.5)
  // ============================================================================
  {
    const vFloor = new THREE.Mesh(
      new THREE.BoxGeometry(13.78, 0.26, 10.64),
      floorPolygonMat(vaultFloorMat.clone())
    );
    vFloor.position.set(21.29, Y0 - 0.13, 6.2);
    vFloor.receiveShadow = true;
    root.add(vFloor);

    addWallBox(21.22, CEIL_Y + 0.14, 6.2, 13.84, 0.28, 10.64, vaultWallMat);
    addThresholdSill(14.2, 6.2, '#34D399');

    // Perimeter walls
    addWallBox(21.1, Y0 + 2.28, 11.5, 13.8, 4.56, 0.32, vaultWallMat); // South
    // North wall split around East Secret Passage opening (x = +20.8 .. +23.0)
    addWallBox(17.6, Y0 + 2.28, 0.9, 6.4, 4.56, 0.28, vaultWallMat);
    addWallBox(25.5, Y0 + 2.28, 0.9, 5.0, 4.56, 0.28, vaultWallMat);
    addWallBox(21.9, Y0 + 3.9, 0.9, 2.2, 1.32, 0.28, vaultWallMat);

    // Back wall at x = +28.0 split around Inner Strongroom Safe Door (z = +5.1 .. +7.3)
    addWallBox(28.0, Y0 + 2.28, 3.0, 0.34, 4.56, 4.2, vaultWallMat);
    addWallBox(28.0, Y0 + 2.28, 9.4, 0.34, 4.56, 4.2, vaultWallMat);
    addWallBox(28.0, Y0 + 3.9, 6.2, 0.34, 1.32, 2.2, vaultWallMat);

    // Brass Wall Rib Pilasters inside Vault
    for (const vx of [17.5, 22.0, 26.5]) {
      addWallBox(vx, Y0 + 2.25, 11.3, 0.24, 4.45, 0.16, brassMat);
    }

    // Gold Ingot Stack & Sovereign Goblet Plinth (18.6, Y0, 9.7)
    const chalicePed = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.95), velvetEmeraldMat);
    chalicePed.position.set(18.6, Y0 + 0.36, 9.7);
    root.add(chalicePed);
    propColliders.push({ x: 18.6, z: 9.7, radius: 0.55, minY: 4.5, maxY: 7.0 });

    // Decorative Gold Bullion Stacks (23.2, Y0, 9.8)
    for (let row = 0; row < 3; row++) {
      for (let b = 0; b < 3 - row; b++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.22), brassMat);
        bar.position.set(22.9 + b * 0.46 + row * 0.23, Y0 + 0.09 + row * 0.18, 9.9);
        root.add(bar);
      }
    }
    propColliders.push({ x: 23.35, z: 9.9, radius: 0.72, minY: 4.5, maxY: 6.5 });

    // Vault Inner Sanctum Strongroom (x = 28.0..32.2, z = 3.9..8.5)
    const sanctumFloor = new THREE.Mesh(
      new THREE.BoxGeometry(4.24, 0.26, 4.64),
      floorPolygonMat(vaultFloorMat.clone())
    );
    sanctumFloor.position.set(30.12, Y0 - 0.13, 6.2);
    root.add(sanctumFloor);
    addWallBox(30.12, CEIL_Y + 0.14, 6.2, 4.24, 0.28, 4.64, darkIronMat);
    addWallBox(30.1, Y0 + 2.28, 3.9, 4.2, 4.56, 0.28, darkIronMat);
    addWallBox(30.1, Y0 + 2.28, 8.5, 4.2, 4.56, 0.28, darkIronMat);
    addWallBox(32.2, Y0 + 2.28, 6.2, 0.32, 4.56, 4.6, darkIronMat);

    const sanctumCarpet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.025, 2.2), velvetEmeraldMat);
    sanctumCarpet.position.set(30.1, Y0 + 0.015, 6.2);
    root.add(sanctumCarpet);

    // Gilded Sanctum Altar Pedestal under Crown of Sol (30.2, Y0, 6.2)
    const altar = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.56, 0.85, 12), marbleMat);
    altar.position.set(30.2, Y0 + 0.425, 6.2);
    const altarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 8, 18), brassMat);
    altarTrim.rotation.x = Math.PI / 2;
    altarTrim.position.set(30.2, Y0 + 0.84, 6.2);
    root.add(altar, altarTrim);
    propColliders.push({ x: 30.2, z: 6.2, radius: 0.48, minY: 4.5, maxY: 7.0 });

    addChamberLantern(18.4, Y0 + 3.4, 3.4, 0x34d399);
    addChamberLantern(24.5, Y0 + 3.4, 8.8, 0x34d399);
    addChamberLantern(30.2, Y0 + 3.4, 6.2, 0xfde047);

    // SECRET CIRCULAR BANK VAULT DOOR (door_vault_safe: x = 28.0, z = 5.1..7.3)
    const safePivot = new THREE.Group();
    safePivot.position.set(28.0, Y0, 7.3);
    const safeSlab = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.22, 2.2), darkIronMat);
    safeSlab.position.set(0, 1.61, -1.1);
    const safeWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.42, 20), brassMat);
    safeWheel.rotation.z = Math.PI / 2;
    safeWheel.position.set(-0.08, 1.65, -1.1);
    const safeInner = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 8, 16), darkIronMat);
    safeInner.rotation.y = Math.PI / 2;
    safeInner.position.set(-0.31, 1.65, -1.1);
    safePivot.add(safeSlab, safeWheel, safeInner);
    root.add(safePivot);
    animatedDoors.push({
      doorId: 'door_vault_safe',
      pivot: safePivot,
      kind: 'rotateY',
      closedVal: 0,
      openVal: -Math.PI * 0.52,
      currentVal: 0,
      isOpen: false,
    });

    // SECRET PASSAGE GATE (door_vault_passage: z = +0.9, x = +20.8..+23.0)
    const gatePivot = new THREE.Group();
    gatePivot.position.set(20.8, Y0, 0.9);
    const gateSlab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.22, 0.26), darkIronMat);
    gateSlab.position.set(1.1, 1.61, 0);
    const gateBar = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 0.32), brassMat);
    gateBar.position.set(1.1, 1.6, 0);
    gatePivot.add(gateSlab, gateBar);
    root.add(gatePivot);
    animatedDoors.push({
      doorId: 'door_vault_passage',
      pivot: gatePivot,
      kind: 'slideX',
      closedVal: 20.8,
      openVal: 23.15,
      currentVal: 20.8,
      isOpen: false,
    });

    // HIDDEN SWITCH: Twin Brass Vault Gear Dial (27.3, 6.3, 3.95)
    const dialGroup = new THREE.Group();
    dialGroup.position.set(27.76, Y0 + 1.35, 3.95);
    const dialPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.85, 0.85), darkIronMat);
    const dialGear = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 10), brassMat);
    dialGear.rotation.z = Math.PI / 2;
    dialGear.position.x = -0.1;
    const dialMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x34d399,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });
    const dialGem = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), dialMat);
    dialGem.position.x = -0.18;
    const dialHalo = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.36, 18),
      new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide })
    );
    dialHalo.rotation.y = Math.PI / 2;
    dialHalo.position.x = -0.11;
    dialGroup.add(dialPlate, dialGear, dialGem, dialHalo);
    root.add(dialGroup);
    animatedSwitches.set('switch_vault', {
      id: 'switch_vault',
      group: dialGroup,
      indicatorMat: dialMat,
      haloMesh: dialHalo,
      activated: false,
      onAnimate: (prog, elapsed) => {
        dialGear.rotation.x = prog * Math.PI * 1.5;
        dialHalo.rotation.z = elapsed * 1.4;
      },
    });
  }

  // ============================================================================
  // 5. SECRET CONNECTING PASSAGES (West: x=-23.6..-20.2, East: x=+20.2..+23.6, z=-0.9..+0.9)
  // ============================================================================
  for (const centerX of [-21.9, 21.9]) {
    const pFloor = new THREE.Mesh(
      new THREE.BoxGeometry(3.44, 0.26, 1.84),
      floorPolygonMat(stoneMat.clone())
    );
    pFloor.position.set(centerX, Y0 - 0.13, 0);
    root.add(pFloor);
    addWallBox(centerX, Y0 + 3.45, 0, 3.44, 0.28, 1.84, stoneMat);
    addWallBox(centerX - 1.7, Y0 + 1.7, 0, 0.24, 3.4, 1.84, stoneMat);
    addWallBox(centerX + 1.7, Y0 + 1.7, 0, 0.24, 3.4, 1.84, stoneMat);
    addChamberLantern(centerX, Y0 + 2.85, 0, 0xfde68a);
  }

  // ============================================================================
  // 6. 8 COLLECTIBLE RELICS
  // ============================================================================
  layout.relics.forEach((relic, idx) => {
    const rGroup = new THREE.Group();
    rGroup.position.set(relic.x, relic.y, relic.z);

    const rColor = new THREE.Color(relic.color);
    const relicMat = new THREE.MeshStandardMaterial({
      color: rColor,
      emissive: rColor,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.65,
    });

    const core =
      idx === 7
        ? new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.08, 10, 18), relicMat) // Crown of Sol
        : idx % 2 === 0
        ? new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), relicMat)
        : new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), relicMat);

    if (idx === 7) {
      core.rotation.x = Math.PI / 2 - 0.2;
    }

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.4, 0.025, 6, 24),
      new THREE.MeshBasicMaterial({ color: rColor, transparent: true, opacity: 0.78 })
    );
    haloRing.rotation.x = Math.PI / 2;

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.24, 1.1, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: rColor,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beacon.position.y = 0.25;

    rGroup.add(core, haloRing, beacon);
    root.add(rGroup);

    relicMeshes.set(relic.id, {
      id: relic.id,
      group: rGroup,
      ringMesh: haloRing,
      baseY: relic.y,
      collected: false,
    });
  });

  // Switch animation progress cache
  const switchProg = new Map<string, number>();
  for (const sw of layout.secretSwitches) {
    switchProg.set(sw.id, 0);
  }

  scene.add(root);

  const setActivatedSwitches = (switchIds: ReadonlySet<string>) => {
    const openDoors = new Set<string>();
    for (const swSpec of layout.secretSwitches) {
      const active = switchIds.has(swSpec.id);
      const sw = animatedSwitches.get(swSpec.id);
      if (sw) {
        sw.activated = active;
        sw.haloMesh.visible = !active;
        sw.indicatorMat.emissiveIntensity = active ? 0.25 : 0.95;
      }
      if (active) {
        for (const d of swSpec.doorIds) {
          openDoors.add(d);
        }
      }
    }
    for (const door of animatedDoors) {
      door.isOpen = openDoors.has(door.doorId);
    }
  };

  const setCollectedRelics = (relicIds: ReadonlySet<string>) => {
    for (const [id, item] of relicMeshes) {
      const collected = relicIds.has(id);
      item.collected = collected;
      item.group.visible = !collected;
    }
  };

  const chamberCenters: Array<{ x: number; z: number; color: number }> = [
    { x: -21.2, z: -6.2, color: 0xffc66d },
    { x: -21.2, z: 6.2, color: 0xffb3c1 },
    { x: 21.2, z: -6.2, color: 0x93c5fd },
    { x: 21.2, z: 6.2, color: 0x6ee7b7 },
    { x: 30.1, z: 6.2, color: 0xfde047 },
  ];

  const update = (elapsed: number, dt: number, playerPos: THREE.Vector3) => {
    // Rotate observatory brass orrery sphere
    // (find via direct group reference captured above)
    // Note: orreryGroup, ringA, ringB, ringC live in closure below via local hook
    // Let's animate doors, switches, relics, and chamber accent light cleanly:
    for (const door of animatedDoors) {
      const target = door.isOpen ? door.openVal : door.closedVal;
      door.currentVal = THREE.MathUtils.damp(door.currentVal, target, 5.2, dt);
      if (door.kind === 'rotateY') {
        door.pivot.rotation.y = door.currentVal;
      } else {
        door.pivot.position.x = door.currentVal;
      }
    }

    for (const [id, sw] of animatedSwitches) {
      const target = sw.activated ? 1 : 0;
      const cur = THREE.MathUtils.damp(switchProg.get(id) ?? 0, target, 6.5, dt);
      switchProg.set(id, cur);
      sw.onAnimate(cur, elapsed);
    }

    let idx = 0;
    for (const item of relicMeshes.values()) {
      if (!item.collected) {
        item.group.position.y = item.baseY + Math.sin(elapsed * 2.4 + idx * 0.9) * 0.12;
        item.group.rotation.y = elapsed * 1.45 + idx;
        item.ringMesh.rotation.z = -elapsed * 1.8;
      }
      idx++;
    }

    // Track nearest 1st-floor chamber with our single dynamicUpperLight
    if (playerPos.y >= 4.0) {
      let bestDist = Infinity;
      let bestChamber = chamberCenters[0];
      for (const c of chamberCenters) {
        const d = Math.hypot(playerPos.x - c.x, playerPos.z - c.z);
        if (d < bestDist) {
          bestDist = d;
          bestChamber = c;
        }
      }
      dynamicUpperLight.position.set(bestChamber.x, Y0 + 3.6, bestChamber.z);
      dynamicUpperLight.color.setHex(bestChamber.color);
      dynamicUpperLight.intensity = isLowEnd ? 1.15 : 1.55;
    } else {
      dynamicUpperLight.intensity = 0;
    }
  };

  // Capture Observatory Orrery animation inside update wrapper cleanly
  const observatoryObj = root.children.find(
    (c) => c instanceof THREE.Group && Math.abs(c.position.x - 21.0) < 0.05 && Math.abs(c.position.z + 6.2) < 0.05
  ) as THREE.Group | undefined;

  return {
    propColliders,
    setActivatedSwitches,
    setCollectedRelics,
    update: (elapsed: number, dt: number, playerPos: THREE.Vector3) => {
      update(elapsed, dt, playerPos);
      if (observatoryObj) {
        observatoryObj.rotation.y = elapsed * 0.35;
        if (observatoryObj.children[1]) observatoryObj.children[1].rotation.x = elapsed * 0.52;
        if (observatoryObj.children[2]) observatoryObj.children[2].rotation.y = -elapsed * 0.44;
        if (observatoryObj.children[3]) observatoryObj.children[3].rotation.z = elapsed * 0.38;
      }
    },
  };
}
