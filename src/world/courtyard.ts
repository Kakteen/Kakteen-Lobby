import * as THREE from 'three';
import type { WorldLayout } from './layout';
import type { TextureLibrary } from './textures';

export interface CourtyardUpdateContext {
  update: (elapsed: number) => void;
  lanternLights: THREE.PointLight[];
  updateLeaderboard: (highscore: number, bestTimeMs: number | null, clears: number) => void;
}

function addContactShadow(
  parent: THREE.Object3D,
  textures: TextureLibrary,
  radius: number,
  opacity = 0.45,
  y = 0.015
) {
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = y;
  parent.add(plane);
}

/** Builds a composite 6-part low-poly stylized cypress/pine tree pivoted at bottom-center. */
function buildLowPolyTree(
  textures: TextureLibrary,
  scale = 1,
  foliageHue = 0x26463b
): THREE.Group {
  const tree = new THREE.Group();

  addContactShadow(tree, textures, 1.3 * scale, 0.35);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x4b3324,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const leafMatA = new THREE.MeshStandardMaterial({
    color: foliageHue,
    roughness: 0.78,
    metalness: 0.02,
    flatShading: true,
  });
  const leafMatB = new THREE.MeshStandardMaterial({
    color: new THREE.Color(foliageHue).offsetHSL(0.02, 0.04, 0.06),
    roughness: 0.74,
    metalness: 0.02,
    flatShading: true,
  });

  // Stone planter collar
  const planter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.85, 0.42, 6),
    new THREE.MeshStandardMaterial({ color: 0x3b4154, roughness: 0.88, flatShading: true })
  );
  planter.position.y = 0.21;
  planter.castShadow = true;
  planter.receiveShadow = true;
  tree.add(planter);

  // Trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.4, 6), trunkMat);
  trunk.position.y = 0.95;
  trunk.castShadow = true;
  tree.add(trunk);

  // Three tiered low-poly foliage cones
  const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.8, 7), leafMatA);
  tier1.position.y = 2.05;
  tier1.castShadow = true;
  tree.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.5, 7), leafMatB);
  tier2.position.y = 2.95;
  tier2.rotation.y = 0.4;
  tier2.castShadow = true;
  tree.add(tier2);

  const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 7), leafMatA);
  tier3.position.y = 3.75;
  tier3.rotation.y = 0.9;
  tier3.castShadow = true;
  tree.add(tier3);

  tree.scale.setScalar(scale);
  return tree;
}

/** Builds a composite 5-part wrought-iron & warm glass courtyard lantern post. */
function buildLanternPost(textures: TextureLibrary): THREE.Group {
  const post = new THREE.Group();
  addContactShadow(post, textures, 0.75, 0.4);

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430,
    roughness: 0.42,
    metalness: 0.82,
    flatShading: true,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.88,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xff9f43,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.5, 6), ironMat);
  plinth.position.y = 0.25;
  plinth.castShadow = true;
  post.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.7, 6), ironMat);
  shaft.position.y = 1.65;
  shaft.castShadow = true;
  post.add(shaft);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.14, 0.16, 6), brassMat);
  collar.position.y = 3.05;
  post.add(collar);

  const lanternCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
  lanternCore.position.y = 3.35;
  post.add(lanternCore);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 6), ironMat);
  cap.position.y = 3.64;
  post.add(cap);

  return post;
}

/** Builds a composite 5-part low-poly timber courtyard bench. */
function buildBench(textures: TextureLibrary): THREE.Group {
  const bench = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    roughness: 0.82,
    metalness: 0.04,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b4254,
    roughness: 0.9,
    flatShading: true,
  });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.62), stoneMat);
  legL.position.set(-0.85, 0.22, 0);
  legL.castShadow = true;
  bench.add(legL);

  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.44, 0.62), stoneMat);
  legR.position.set(0.85, 0.22, 0);
  legR.castShadow = true;
  bench.add(legR);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.68), woodMat);
  seat.position.set(0, 0.49, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  bench.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.36, 0.08), woodMat);
  back.position.set(0, 0.78, -0.28);
  back.rotation.x = -0.14;
  back.castShadow = true;
  bench.add(back);

  return bench;
}

export function buildTwilightCourtyard(
  scene: THREE.Scene,
  layout: WorldLayout,
  textures: TextureLibrary
): CourtyardUpdateContext {
  const courtyardGroup = new THREE.Group();
  courtyardGroup.name = 'TwilightCourtyard';

  // 1. Procedural Twilight Sky Dome (deep indigo zenith -> plum dusk -> warm horizon glow + stars)
  const skyGeo = new THREE.SphereGeometry(220, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, -0.1, 1.0);

        vec3 horizonGlow = vec3(0.42, 0.21, 0.24);
        vec3 midDusk = vec3(0.11, 0.11, 0.24);
        vec3 zenith = vec3(0.03, 0.05, 0.12);

        vec3 col = mix(horizonGlow, midDusk, smoothstep(-0.02, 0.24, h));
        col = mix(col, zenith, smoothstep(0.22, 0.75, h));

        // Warm sunset remnant glow toward North-West
        float sunDot = max(0.0, dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(-0.6, 0.0, -0.8))));
        col += vec3(0.32, 0.13, 0.07) * pow(sunDot, 3.0) * (1.0 - smoothstep(0.0, 0.35, h));

        // Crisp procedural stars in upper sky
        vec3 starCell = floor(dir * 190.0);
        float starVal = hash(starCell);
        if (starVal > 0.994 && h > 0.08) {
          float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + starVal * 120.0);
          col += vec3(0.95, 0.94, 1.0) * twinkle * smoothstep(0.08, 0.3, h);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  courtyardGroup.add(skyDome);

  // 2. Extended Outdoor Terrain & Perimeter Silhouette Pines (prevents floating box void)
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x131926,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });
  const outerGround = new THREE.Mesh(new THREE.CircleGeometry(160, 40), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.08;
  outerGround.receiveShadow = true;
  courtyardGroup.add(outerGround);

  // Distant instanced low-poly pine ring beyond rooms
  const treeCount = 48;
  const pineConeGeo = new THREE.ConeGeometry(2.6, 9.5, 6);
  pineConeGeo.translate(0, 4.75, 0);
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0x182b2e,
    roughness: 0.88,
    flatShading: true,
  });
  const pineInstanced = new THREE.InstancedMesh(pineConeGeo, pineMat, treeCount);
  const dummy = new THREE.Object3D();
  const baseRingRadius = layout.apothem + layout.roomDepth + 14;
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2;
    const rad = baseRingRadius + (i % 3) * 7.5;
    dummy.position.set(Math.sin(a) * rad, -0.1, -Math.cos(a) * rad);
    dummy.rotation.y = a * 2.1;
    const sc = 0.85 + ((i * 37) % 10) * 0.04;
    dummy.scale.set(sc, sc * (0.9 + (i % 4) * 0.15), sc);
    dummy.updateMatrix();
    pineInstanced.setMatrixAt(i, dummy.matrix);
  }
  pineInstanced.computeBoundingSphere();
  courtyardGroup.add(pineInstanced);

  // 3. Courtyard Flagstone Floor (Polygonal)
  const floorRadius = layout.circumradius + 0.6;
  const courtyardFloorGeo = new THREE.CylinderGeometry(floorRadius, floorRadius, 0.16, layout.sides);
  const courtyardFloorMat = new THREE.MeshStandardMaterial({
    map: textures.courtyardStone,
    roughness: 0.84,
    metalness: 0.05,
  });
  const courtyardFloor = new THREE.Mesh(courtyardFloorGeo, courtyardFloorMat);
  // Align flat sides with bay normals
  courtyardFloor.rotation.y = Math.PI / layout.sides;
  courtyardFloor.position.y = -0.08;
  courtyardFloor.receiveShadow = true;
  courtyardGroup.add(courtyardFloor);

  // Subtle inlaid brass compass ring on plaza
  const compassRing = new THREE.Mesh(
    new THREE.RingGeometry(4.6, 4.88, 32),
    new THREE.MeshStandardMaterial({
      color: 0xc28a3a,
      roughness: 0.35,
      metalness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  compassRing.rotation.x = -Math.PI / 2;
  compassRing.position.y = 0.015;
  courtyardGroup.add(compassRing);

  // 4. Central Courtyard Fountain & Twilight Sundial Orb (Composite 7-part Group)
  const fountain = new THREE.Group();
  addContactShadow(fountain, textures, 3.1, 0.55);

  const basinStoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b4254,
    roughness: 0.86,
    metalness: 0.06,
    flatShading: true,
  });
  const trimBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd9943b,
    roughness: 0.28,
    metalness: 0.88,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x164e63,
    roughness: 0.1,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.55, 8), basinStoneMat);
  outerRim.position.y = 0.275;
  outerRim.castShadow = true;
  outerRim.receiveShadow = true;
  fountain.add(outerRim);

  const waterSurface = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 0.44, 8), waterMat);
  waterSurface.position.y = 0.28;
  fountain.add(waterSurface);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 1.35, 8), basinStoneMat);
  pedestal.position.y = 0.85;
  pedestal.castShadow = true;
  fountain.add(pedestal);

  const upperDish = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.45, 0.24, 8), trimBrassMat);
  upperDish.position.y = 1.56;
  upperDish.castShadow = true;
  fountain.add(upperDish);

  const spireRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.055, 8, 24), trimBrassMat);
  spireRing.position.y = 2.45;
  fountain.add(spireRing);

  const twilightOrb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.36, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
      flatShading: true,
    })
  );
  twilightOrb.position.y = 2.45;
  fountain.add(twilightOrb);

  courtyardGroup.add(fountain);

  // 5. Perimeter Bays (Doorway Portals vs. Stone Garden Alcoves)
  const stoneWallMat = new THREE.MeshStandardMaterial({
    map: textures.courtyardWall,
    roughness: 0.88,
    metalness: 0.04,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.timber,
    roughness: 0.8,
    metalness: 0.05,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0x454d63,
    roughness: 0.78,
    metalness: 0.1,
    flatShading: true,
  });

  const lanternLights: THREE.PointLight[] = [];
  const leaderboardSign = textures.createParkourLeaderboardTexture();

  for (const bay of layout.bays) {
    const bayGroup = new THREE.Group();
    bayGroup.position.set(bay.centerX, 0, bay.centerZ);
    bayGroup.rotation.y = -bay.angle;
    courtyardGroup.add(bayGroup);

    // Corner pergola column at left edge of each bay
    const col = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 4.4, 0.65),
      stoneTrimMat
    );
    col.position.set(-layout.sideWidth / 2, 2.2, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    bayGroup.add(col);

    // Pergola timber beam resting cleanly along top of the stone wall line
    const overhangBeam = new THREE.Mesh(
      new THREE.BoxGeometry(layout.sideWidth, 0.34, 0.55),
      timberMat
    );
    overhangBeam.position.set(0, 4.42, 0);
    overhangBeam.castShadow = true;
    bayGroup.add(overhangBeam);

    if (bay.room) {
      const game = bay.room.game;
      const accent = new THREE.Color(game.accentColor);
      const halfDoor = layout.doorOpeningWidth / 2;
      const sideSegWidth = layout.sideWidth / 2 - halfDoor;

      // Left and right portal facade walls
      const leftFacade = new THREE.Mesh(
        new THREE.BoxGeometry(sideSegWidth, 4.1, 0.55),
        stoneWallMat
      );
      leftFacade.position.set(-halfDoor - sideSegWidth / 2, 2.05, 0);
      leftFacade.castShadow = true;
      leftFacade.receiveShadow = true;
      bayGroup.add(leftFacade);

      const rightFacade = new THREE.Mesh(
        new THREE.BoxGeometry(sideSegWidth, 4.1, 0.55),
        stoneWallMat
      );
      rightFacade.position.set(halfDoor + sideSegWidth / 2, 2.05, 0);
      rightFacade.castShadow = true;
      rightFacade.receiveShadow = true;
      bayGroup.add(rightFacade);

      // Doorway lintel above the 3.6m wide x 3.25m high entrance
      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(layout.doorOpeningWidth + 0.5, 0.9, 0.72),
        stoneTrimMat
      );
      lintel.position.set(0, 3.7, 0);
      lintel.castShadow = true;
      bayGroup.add(lintel);

      // Glowing accent portal trim around doorway opening
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: accent,
        emissiveIntensity: 1.35,
        roughness: 0.3,
        metalness: 0.6,
      });
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.25, 0.66), frameMat);
      jambL.position.set(-halfDoor + 0.05, 1.625, 0);
      bayGroup.add(jambL);

      const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.25, 0.66), frameMat);
      jambR.position.set(halfDoor - 0.05, 1.625, 0);
      bayGroup.add(jambR);

      const headerBar = new THREE.Mesh(
        new THREE.BoxGeometry(layout.doorOpeningWidth, 0.16, 0.66),
        frameMat
      );
      headerBar.position.set(0, 3.25, 0);
      bayGroup.add(headerBar);

      // Illuminated Doorway Marquee Plaque mounted clearly in front of the beam & lintel
      const marqueeTex = textures.createMarqueeTexture(game);
      const marqueeGeo = new THREE.BoxGeometry(4.2, 1.28, 0.16);
      const marqueeFaceMat = new THREE.MeshStandardMaterial({
        map: marqueeTex,
        emissiveMap: marqueeTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.92,
        roughness: 0.3,
        metalness: 0.1,
      });
      const marqueeHousingMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.4,
        metalness: 0.7,
      });
      const marquee = new THREE.Mesh(marqueeGeo, [
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeFaceMat,
        marqueeHousingMat,
      ]);
      marquee.position.set(0, 4.05, 0.72);
      bayGroup.add(marquee);

      // Steel mounting brackets connecting marquee back to lintel/beam
      for (const bx of [-1.45, 1.45]) {
        const bracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.14, 0.45),
          marqueeHousingMat
        );
        bracket.position.set(bx, 4.05, 0.44);
        bayGroup.add(bracket);
      }

      // Subtle threshold stepping mat leading into the room
      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.03, 2.8),
        new THREE.MeshStandardMaterial({
          color: accent,
          roughness: 0.65,
          metalness: 0.2,
          emissive: accent,
          emissiveIntensity: 0.25,
        })
      );
      runner.position.set(0, 0.015, 0.9);
      bayGroup.add(runner);

      // Two warm lantern posts flanking the portal approach
      const lanternL = buildLanternPost(textures);
      lanternL.position.set(-halfDoor - 1.1, 0, 1.1);
      bayGroup.add(lanternL);

      const lanternR = buildLanternPost(textures);
      lanternR.position.set(halfDoor + 1.1, 0, 1.1);
      bayGroup.add(lanternR);

      // Single PointLight illuminating the doorway & plaque
      const doorLight = new THREE.PointLight(game.accentColor, 2.8, 12, 1.8);
      doorLight.position.set(0, 3.6, 1.8);
      bayGroup.add(doorLight);
      lanternLights.push(doorLight);
    } else if (bay.isParkour) {
      const accent = new THREE.Color('#FB7185');
      const halfDoor = layout.doorOpeningWidth / 2;
      const sideSegWidth = layout.sideWidth / 2 - halfDoor;

      const leftFacade = new THREE.Mesh(
        new THREE.BoxGeometry(sideSegWidth, 4.1, 0.55),
        stoneWallMat
      );
      leftFacade.position.set(-halfDoor - sideSegWidth / 2, 2.05, 0);
      leftFacade.castShadow = true;
      leftFacade.receiveShadow = true;
      bayGroup.add(leftFacade);

      const rightFacade = new THREE.Mesh(
        new THREE.BoxGeometry(sideSegWidth, 4.1, 0.55),
        stoneWallMat
      );
      rightFacade.position.set(halfDoor + sideSegWidth / 2, 2.05, 0);
      rightFacade.castShadow = true;
      rightFacade.receiveShadow = true;
      bayGroup.add(rightFacade);

      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(layout.doorOpeningWidth + 0.5, 0.9, 0.72),
        stoneTrimMat
      );
      lintel.position.set(0, 3.7, 0);
      lintel.castShadow = true;
      bayGroup.add(lintel);

      const frameMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: accent,
        emissiveIntensity: 1.35,
        roughness: 0.3,
        metalness: 0.6,
      });
      const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.25, 0.66), frameMat);
      jambL.position.set(-halfDoor + 0.05, 1.625, 0);
      bayGroup.add(jambL);

      const jambR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.25, 0.66), frameMat);
      jambR.position.set(halfDoor - 0.05, 1.625, 0);
      bayGroup.add(jambR);

      const headerBar = new THREE.Mesh(
        new THREE.BoxGeometry(layout.doorOpeningWidth, 0.16, 0.66),
        frameMat
      );
      headerBar.position.set(0, 3.25, 0);
      bayGroup.add(headerBar);

      const marqueeTex = textures.createParkourMarqueeTexture();
      const marqueeHousingMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.4,
        metalness: 0.7,
      });
      const marqueeFaceMat = new THREE.MeshStandardMaterial({
        map: marqueeTex,
        emissiveMap: marqueeTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.92,
        roughness: 0.3,
        metalness: 0.1,
      });
      const marquee = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.28, 0.16), [
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeFaceMat,
        marqueeHousingMat,
      ]);
      marquee.position.set(0, 4.05, 0.72);
      bayGroup.add(marquee);

      for (const bx of [-1.45, 1.45]) {
        const bracket = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.14, 0.45),
          marqueeHousingMat
        );
        bracket.position.set(bx, 4.05, 0.44);
        bayGroup.add(bracket);
      }

      const runner = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.03, 2.8),
        new THREE.MeshStandardMaterial({
          color: accent,
          roughness: 0.65,
          metalness: 0.2,
          emissive: accent,
          emissiveIntensity: 0.25,
        })
      );
      runner.position.set(0, 0.015, 0.9);
      bayGroup.add(runner);

      // Live 3D Highscore Monument Sign right beside the Parkour Archway
      const monument = new THREE.Group();
      monument.position.set(-3.8, 0, 1.35);
      monument.rotation.y = 0.32;
      addContactShadow(monument, textures, 1.2, 0.45);

      const monPlinth = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.75, 0.55),
        stoneTrimMat
      );
      monPlinth.position.y = 0.375;
      monPlinth.castShadow = true;
      monument.add(monPlinth);

      const boardFaceMat = new THREE.MeshStandardMaterial({
        map: leaderboardSign.texture,
        emissiveMap: leaderboardSign.texture,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.85,
        roughness: 0.3,
      });
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.48, 0.16), [
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeHousingMat,
        marqueeHousingMat,
        boardFaceMat,
        marqueeHousingMat,
      ]);
      board.position.y = 1.48;
      monument.add(board);
      bayGroup.add(monument);

      const lanternR = buildLanternPost(textures);
      lanternR.position.set(halfDoor + 1.1, 0, 1.1);
      bayGroup.add(lanternR);

      const doorLight = new THREE.PointLight('#FB7185', 2.8, 12, 1.8);
      doorLight.position.set(0, 3.6, 1.8);
      bayGroup.add(doorLight);
      lanternLights.push(doorLight);
    } else {
      // Closed scenic garden bay: ashlar wall + bench + low-poly cypress + warm lantern
      const solidWall = new THREE.Mesh(
        new THREE.BoxGeometry(layout.sideWidth, 4.0, 0.55),
        stoneWallMat
      );
      solidWall.position.set(0, 2.0, 0);
      solidWall.castShadow = true;
      solidWall.receiveShadow = true;
      bayGroup.add(solidWall);

      const coping = new THREE.Mesh(
        new THREE.BoxGeometry(layout.sideWidth, 0.22, 0.72),
        stoneTrimMat
      );
      coping.position.set(0, 4.08, 0);
      bayGroup.add(coping);

      const bench = buildBench(textures);
      bench.position.set(0, 0, 1.35);
      bayGroup.add(bench);

      const treeL = buildLowPolyTree(textures, 0.92, 0x24463c);
      treeL.position.set(-3.4, 0, 1.45);
      bayGroup.add(treeL);

      const treeR = buildLowPolyTree(textures, 0.78, 0x2d5142);
      treeR.position.set(3.4, 0, 1.45);
      bayGroup.add(treeR);

      if (bay.bayIndex % 2 === 0) {
        const lantern = buildLanternPost(textures);
        lantern.position.set(2.05, 0, 1.25);
        bayGroup.add(lantern);

        const warmGlow = new THREE.PointLight(0xffa94d, 3.0, 14, 1.8);
        warmGlow.position.set(2.05, 3.35, 1.25);
        bayGroup.add(warmGlow);
        lanternLights.push(warmGlow);
      }
    }
  }

  // 6. Drifting Twilight Fireflies (Instanced / Points)
  const fireflyCount = 72;
  const fireflyGeo = new THREE.BufferGeometry();
  const fireflyPositions = new Float32Array(fireflyCount * 3);
  const fireflySeeds = new Float32Array(fireflyCount);
  for (let i = 0; i < fireflyCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 3.2 + Math.random() * (layout.apothem - 4.2);
    fireflyPositions[i * 3] = Math.cos(a) * r;
    fireflyPositions[i * 3 + 1] = 0.8 + Math.random() * 3.4;
    fireflyPositions[i * 3 + 2] = Math.sin(a) * r;
    fireflySeeds[i] = Math.random() * Math.PI * 2;
  }
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPositions, 3));
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xfcd34d,
    size: 0.14,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  courtyardGroup.add(fireflies);

  scene.add(courtyardGroup);

  return {
    lanternLights,
    updateLeaderboard: leaderboardSign.update,
    update: (elapsed: number) => {
      skyMat.uniforms.uTime.value = elapsed;

      // Gentle fountain orb bob and ring rotation
      twilightOrb.position.y = 2.45 + Math.sin(elapsed * 1.6) * 0.12;
      twilightOrb.rotation.y = elapsed * 0.65;
      spireRing.rotation.y = -elapsed * 0.45;
      spireRing.rotation.x = Math.sin(elapsed * 0.7) * 0.25;

      // Drifting fireflies
      const posAttr = fireflyGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < fireflyCount; i++) {
        const seed = fireflySeeds[i];
        const baseY = 1.2 + (seed / (Math.PI * 2)) * 2.8;
        posAttr.setY(i, baseY + Math.sin(elapsed * 1.2 + seed * 3.0) * 0.35);
      }
      posAttr.needsUpdate = true;
    },
  };
}
