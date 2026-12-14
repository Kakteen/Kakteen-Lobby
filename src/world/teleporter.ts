import * as THREE from 'three';
import type { TextureLibrary } from './textures';

export interface TeleporterInstance {
  group: THREE.Group;
  update: (elapsed: number, chargeProgress: number) => void;
}

const _dummy = new THREE.Object3D();

export function createTeleporterPad(
  accentHex: string,
  secondaryHex: string,
  textures: TextureLibrary,
  isLowEnd = false
): TeleporterInstance {
  const group = new THREE.Group();
  const accent = new THREE.Color(accentHex);
  const secondary = new THREE.Color(secondaryHex);

  // Soft contact shadow grounding the dais
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 5.4),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  // 1. Octagonal outer stone/alloy step
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e2538,
    roughness: 0.72,
    metalness: 0.25,
  });
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.42, 0.2, 8), baseMat);
  basePlinth.position.y = 0.1;
  basePlinth.receiveShadow = true;
  basePlinth.castShadow = true;
  group.add(basePlinth);

  // 2. Brushed metallic inner collar
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.22,
    metalness: 0.92,
  });
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.72, 1.88, 0.14, 16), metalMat);
  collar.position.y = 0.24;
  group.add(collar);

  // 3. Glowing energy pad disc
  const padMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.4,
    roughness: 0.15,
    metalness: 0.2,
  });
  const energyDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.48, 0.06, 24), padMat);
  energyDisc.position.y = 0.31;
  group.add(energyDisc);

  // 4. Four corner emitter pylons with crystal tips
  const crystalMat = new THREE.MeshStandardMaterial({
    color: secondary,
    emissive: secondary,
    emissiveIntensity: 1.6,
    roughness: 0.15,
    flatShading: true,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const pylon = new THREE.Group();
    pylon.position.set(Math.cos(a) * 1.98, 0.16, Math.sin(a) * 1.98);
    pylon.rotation.y = -a;

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, 0.24), baseMat);
    arm.position.y = 0.32;
    arm.rotation.z = 0.22;
    pylon.add(arm);

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), crystalMat);
    crystal.position.set(-0.08, 0.72, 0);
    pylon.add(crystal);

    group.add(pylon);
  }

  // 5. Three counter-rotating floating holographic rings
  const ringMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.8,
  });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.035, 8, 32), ringMat);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = 0.65;
  group.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.03, 8, 28), ringMat);
  ring2.rotation.x = Math.PI / 2;
  ring2.position.y = 1.35;
  group.add(ring2);

  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.028, 8, 24), crystalMat);
  ring3.rotation.x = Math.PI / 2;
  ring3.position.y = 2.05;
  group.add(ring3);

  // 6. Vertical translucent energy column
  const beamMat = new THREE.MeshBasicMaterial({
    color: accent,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.46, 4.2, 20, 1, true), beamMat);
  beam.position.y = 2.4;
  group.add(beam);

  // 7. Ambient + Charging Instanced Voxel Swarm (140 desktop / 64 mobile)
  const voxelCount = isLowEnd ? 64 : 140;
  const voxelGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  const voxelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: accent,
    emissiveIntensity: 1.45,
    roughness: 0.25,
    metalness: 0.3,
  });
  const voxels = new THREE.InstancedMesh(voxelGeo, voxelMat, voxelCount);
  voxels.frustumCulled = false;

  const seeds: Array<{ angle: number; radius: number; speed: number; phase: number; scale: number }> = [];
  for (let i = 0; i < voxelCount; i++) {
    seeds.push({
      angle: (i / voxelCount) * Math.PI * 2 * 3,
      radius: 0.55 + ((i * 19) % 100) * 0.011,
      speed: 0.5 + ((i * 13) % 10) * 0.12,
      phase: (i / voxelCount) * Math.PI * 2,
      scale: 0.65 + ((i * 7) % 10) * 0.08,
    });
    voxels.setColorAt(i, i % 3 === 0 ? secondary : accent);
  }
  if (voxels.instanceColor) {
    voxels.instanceColor.needsUpdate = true;
  }
  group.add(voxels);

  // Initialize initial voxel positions once so teleporters look populated even when far
  for (let i = 0; i < voxelCount; i++) {
    const s = seeds[i];
    const rise = (s.phase / (Math.PI * 2)) % 1;
    const r = s.radius + Math.sin(rise * Math.PI) * 0.25;
    _dummy.position.set(Math.cos(s.angle) * r, 0.35 + rise * 3.1, Math.sin(s.angle) * r);
    _dummy.rotation.set(s.angle, 0, rise * Math.PI);
    _dummy.scale.setScalar(Math.max(0.01, s.scale * Math.sin(rise * Math.PI)));
    _dummy.updateMatrix();
    voxels.setMatrixAt(i, _dummy.matrix);
  }
  voxels.instanceMatrix.needsUpdate = true;

  return {
    group,
    update: (elapsed: number, chargeProgress: number) => {
      const spinMult = 1 + chargeProgress * 5.5;
      ring1.rotation.z = elapsed * 0.8 * spinMult;
      ring1.position.y = 0.65 + Math.sin(elapsed * 2.1) * 0.08 + chargeProgress * 0.45;

      ring2.rotation.z = -elapsed * 1.15 * spinMult;
      ring2.rotation.y = Math.sin(elapsed * 1.1) * 0.18 + chargeProgress * 0.5;
      ring2.position.y = 1.35 + Math.cos(elapsed * 1.9) * 0.1 + chargeProgress * 0.55;

      ring3.rotation.z = elapsed * 1.5 * spinMult;
      ring3.rotation.x = Math.PI / 2 + Math.sin(elapsed * 1.6) * 0.25;
      ring3.position.y = 2.05 + Math.sin(elapsed * 2.5) * 0.12 + chargeProgress * 0.65;

      padMat.emissiveIntensity = 1.35 + chargeProgress * 2.8 + Math.sin(elapsed * 3.0) * 0.2;
      beamMat.opacity = 0.14 + chargeProgress * 0.4;

      for (let i = 0; i < voxelCount; i++) {
        const s = seeds[i];
        const t = (elapsed * s.speed * (1 + chargeProgress * 2.6) + s.phase) % (Math.PI * 2);
        const rise = t / (Math.PI * 2); // 0..1
        const r = s.radius * (1 - chargeProgress * 0.25) + Math.sin(rise * Math.PI) * 0.25;
        const a = s.angle + elapsed * (0.9 + chargeProgress * 3.5);
        _dummy.position.set(Math.cos(a) * r, 0.35 + rise * (3.1 + chargeProgress * 1.2), Math.sin(a) * r);
        _dummy.rotation.set(a, elapsed * 2.0, rise * Math.PI);
        const cubeScale = s.scale * (1 + chargeProgress * 0.85) * Math.sin(rise * Math.PI);
        _dummy.scale.setScalar(Math.max(0.01, cubeScale));
        _dummy.updateMatrix();
        voxels.setMatrixAt(i, _dummy.matrix);
      }
      voxels.instanceMatrix.needsUpdate = true;
    },
  };
}
