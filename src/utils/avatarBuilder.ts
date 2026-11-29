import * as THREE from 'three';
import { BodyType, CucumberShape, FinishType, PropShape, StudioConfig } from '../types/studio';
import { AvatarTextureBundle } from './shirtTextures';

export interface PropRigSide {
  side: 'left' | 'right';
  anchorGroup: THREE.Group;
  swingGroup: THREE.Group;
  melonMesh: THREE.Mesh;
  basePositions: Float32Array;
  stemGroup: THREE.Group;
  gizmoGroup: THREE.Group;
  coneMesh: THREE.Mesh;
  tetherLine: THREE.Line;
  axisNeedle: THREE.Line;
  hitProxy: THREE.Mesh;
}

export interface CucumberRigHandle {
  anchorGroup: THREE.Group;
  swingGroup: THREE.Group;
  meshGroup: THREE.Group;
  cucumberMesh: THREE.Mesh;
  basePositions: Float32Array;
  outlineMesh: THREE.Mesh;
  calyxMesh: THREE.Mesh;
  gizmoGroup: THREE.Group;
  coneMesh: THREE.Mesh;
  tetherLine: THREE.Line;
  axisNeedle: THREE.Line;
  hitProxy: THREE.Mesh;
}

export interface AvatarRigHandles {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torsoGroup: THREE.Group;
  torsoMesh: THREE.Mesh;
  waistBeltMesh: THREE.Mesh;
  headGroup: THREE.Group;
  hairGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftProp: PropRigSide;
  rightProp: PropRigSide;
  cucumberProp: CucumberRigHandle;
  skirtMesh: THREE.Mesh;
  skirtMaterial: THREE.MeshStandardMaterial;
  propMaterial: THREE.MeshPhysicalMaterial;
  stemMaterial: THREE.MeshStandardMaterial;
  skinMaterial: THREE.MeshStandardMaterial;
  cucumberMaterial: THREE.MeshStandardMaterial;
  outlineMeshes: THREE.Mesh[];
  dispose: () => void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Applies smooth edge beveling to a normalized coordinate triple (nx, ny, nz in [-1, 1])
 * while preserving exact seam continuity at shared BoxGeometry vertices.
 */
function roundNormalizedBox(
  nx: number,
  ny: number,
  nz: number,
  roundXZ: number,
  roundY: number
): [number, number, number] {
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);

  const ex = Math.max(0, ax - (1 - roundXZ)) / Math.max(1e-4, roundXZ);
  const ez = Math.max(0, az - (1 - roundXZ)) / Math.max(1e-4, roundXZ);
  const rXZ = Math.hypot(ex, ez);
  let ox = nx;
  let oz = nz;
  if (rXZ > 1) {
    const scale = 1 / rXZ;
    ox = Math.sign(nx) * (1 - roundXZ + ex * scale * roundXZ);
    oz = Math.sign(nz) * (1 - roundXZ + ez * scale * roundXZ);
  }

  let oy = ny;
  if (roundY > 0 && ay > 1 - roundY) {
    const ey = (ay - (1 - roundY)) / roundY;
    const radial = Math.max(Math.abs(ox), Math.abs(oz));
    const capPull = 1 - Math.sqrt(Math.max(0, 1 - ey * ey));
    ox *= 1 - capPull * roundY * 0.42 * radial;
    oz *= 1 - capPull * roundY * 0.42 * radial;
    oy = Math.sign(ny) * (1 - roundY + Math.sin(ey * Math.PI * 0.5) * roundY);
  }

  return [ox, oy, oz];
}

export function createSkaterSkirtGeometry(): THREE.BufferGeometry {
  const topRadius = 1.06;
  const bottomRadius = 1.62;
  const height = 0.62;
  const radialSegments = 48;
  const heightSegments = 8;

  const geo = new THREE.CylinderGeometry(
    topRadius,
    bottomRadius,
    height,
    radialSegments,
    heightSegments,
    true
  );
  // Shift pivot so the top waistband rim is at y = 0, hanging downwards to y = -height
  geo.translate(0, -height * 0.5, 0);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const angle = Math.atan2(z, x);
    const yNorm = -y / height; // 0 at top, 1 at bottom hem

    // Elliptical scaling to match avatar hip aspect ratio
    const zRatio = 0.7;

    // Pleat displacement: 20 crisp knife / box pleats that expand toward hem
    const pleat = Math.sin(angle * 20) * 0.048 * (0.12 + 0.88 * yNorm);
    const r = Math.hypot(x, z) + pleat;

    const newX = Math.cos(angle) * r;
    const newZ = Math.sin(angle) * r * zRatio;

    pos.setXYZ(i, newX, y, newZ);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createTorsoGeometry(bodyType: BodyType): THREE.BufferGeometry {
  if (bodyType === 'blocky') {
    const halfW = 1.0;
    const halfH = 1.0;
    const halfD = 0.5;
    const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 12, 14, 8);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [rx, ry, rz] = roundNormalizedBox(
        pos.getX(i) / halfW,
        pos.getY(i) / halfH,
        pos.getZ(i) / halfD,
        0.1,
        0.06
      );
      pos.setXYZ(i, rx * halfW, ry * halfH, rz * halfD);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  if (bodyType === 'man') {
    const halfW = 1.04;
    const halfH = 1.0;
    const halfD = 0.54;
    const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 16, 20, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [rx, ry, rz] = roundNormalizedBox(
        pos.getX(i) / halfW,
        pos.getY(i) / halfH,
        pos.getZ(i) / halfD,
        0.2,
        0.1
      );
      // Softened V-taper from broad shoulders down to trim waist without prominent shoulder blades
      const vTaper = smoothstep(0.65, -0.75, ry) * 0.08;
      const chestPec = Math.exp(-Math.pow((ry - 0.32) / 0.48, 2)) * 0.04;
      const widthFactor = 1.0 - vTaper * 0.5;
      const depthFactor = 0.98 - vTaper * 0.35 + chestPec;
      pos.setXYZ(i, rx * halfW * widthFactor, ry * halfH, rz * halfD * depthFactor);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // 'woman': Sculpted Girl Torso (broad shoulders -> pinched waist -> hip flare)
  const halfW = 0.96;
  const halfH = 1.0;
  const halfD = 0.51;
  const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 16, 22, 12);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / halfW;
    const ny = pos.getY(i) / halfH;
    const nz = pos.getZ(i) / halfD;

    const [rx, ry, rz] = roundNormalizedBox(nx, ny, nz, 0.24, 0.12);
    const waistBell = Math.exp(-Math.pow((ry + 0.34) / 0.48, 2));
    const hipFlare = smoothstep(-0.35, -1.0, ry) * 0.14;
    const shoulderRound = smoothstep(0.65, 1.0, ry) * 0.04;

    const widthFactor = 1.0 - 0.23 * waistBell + hipFlare - shoulderRound;
    const chestFullness = Math.exp(-Math.pow((ry - 0.24) / 0.52, 2)) * 0.06;
    const depthFactor = 0.98 - 0.14 * waistBell + chestFullness + hipFlare * 0.65;

    pos.setXYZ(i, rx * halfW * widthFactor, ry * halfH, rz * halfD * depthFactor);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createLegGeometry(bodyType: BodyType, side: -1 | 1): THREE.BufferGeometry {
  if (bodyType === 'blocky') {
    const halfW = 0.49;
    const halfH = 1.0;
    const halfD = 0.49;
    const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 10, 12, 10);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / halfH;
      const [rx, ry, rz] = roundNormalizedBox(
        pos.getX(i) / halfW,
        ny,
        pos.getZ(i) / halfD,
        0.1,
        ny > 0 ? 0.05 : 0.02
      );
      const finalY = ny <= -0.999 ? -halfH : ry * halfH;
      pos.setXYZ(i, rx * halfW, finalY, rz * halfD);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  if (bodyType === 'man') {
    const halfW = 0.49;
    const halfH = 1.0;
    const halfD = 0.5;
    const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 12, 18, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / halfH;
      const [rx, ry, rz] = roundNormalizedBox(
        pos.getX(i) / halfW,
        ny,
        pos.getZ(i) / halfD,
        0.2,
        ny > 0 ? 0.08 : 0.03
      );
      const ankleTaper = smoothstep(0.2, -1.0, ry) * 0.12;
      const widthScale = 1.0 - ankleTaper;
      const depthScale = 1.0 - ankleTaper * 0.85;
      const finalY = ny <= -0.999 ? -halfH : ry * halfH;
      pos.setXYZ(i, rx * halfW * widthScale, finalY, rz * halfD * depthScale);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // 'woman': Thick curvy Plush legs
  const halfW = 0.54;
  const halfH = 1.0;
  const halfD = 0.54;
  const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 14, 22, 14);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / halfW;
    const ny = pos.getY(i) / halfH;
    const nz = pos.getZ(i) / halfD;

    const [rx, ry, rz] = roundNormalizedBox(nx, ny, nz, 0.28, ny > 0 ? 0.1 : 0.04);

    const thighCurve = Math.exp(-Math.pow((ry - 0.28) / 0.62, 2));
    const hipTuck = smoothstep(0.65, 1.0, ry) * 0.1;
    const ankleTaper = smoothstep(-0.2, -1.0, ry) * 0.06;

    const isOuter = rx * side > 0;
    const outerFlare = isOuter ? 0.22 * thighCurve - 0.06 * hipTuck : 0.02 * thighCurve;
    const widthScale = 0.96 + outerFlare - ankleTaper - hipTuck * 0.06;
    const depthScale = 0.98 + 0.14 * thighCurve - ankleTaper * 0.8 - hipTuck * 0.06;
    const finalY = ny <= -0.999 ? -halfH : ry * halfH;

    pos.setXYZ(i, rx * halfW * widthScale, finalY, rz * halfD * depthScale);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createArmGeometry(bodyType: BodyType): THREE.BufferGeometry {
  if (bodyType === 'blocky') {
    const halfW = 0.49;
    const halfH = 0.99;
    const halfD = 0.49;
    const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 10, 12, 10);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [rx, ry, rz] = roundNormalizedBox(
        pos.getX(i) / halfW,
        pos.getY(i) / halfH,
        pos.getZ(i) / halfD,
        0.1,
        0.06
      );
      pos.setXYZ(i, rx * halfW, ry * halfH, rz * halfD);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  if (bodyType === 'man') {
    const halfW = 0.47;
    const halfH = 0.99;
    const halfD = 0.49;
    const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 12, 18, 12);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const [rx, ry, rz] = roundNormalizedBox(
        pos.getX(i) / halfW,
        pos.getY(i) / halfH,
        pos.getZ(i) / halfD,
        0.22,
        0.12
      );
      const wristTaper = smoothstep(0.2, -1.0, ry) * 0.14;
      const shoulderCap = smoothstep(0.7, 1.0, ry) * 0.05;
      const scaleXZ = 1.0 - wristTaper - shoulderCap;
      pos.setXYZ(i, rx * halfW * scaleXZ, ry * halfH, rz * halfD * scaleXZ);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // 'woman': Soft-beveled blocky arm
  const halfW = 0.45;
  const halfH = 0.98;
  const halfD = 0.48;
  const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 10, 16, 10);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / halfW;
    const ny = pos.getY(i) / halfH;
    const nz = pos.getZ(i) / halfD;
    const [rx, ry, rz] = roundNormalizedBox(nx, ny, nz, 0.24, 0.14);
    pos.setXYZ(i, rx * halfW, ry * halfH, rz * halfD);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Classic rounded-cylinder Roblox head preserving planar front face UVs.
 */
function createClassicHeadGeometry(): THREE.BufferGeometry {
  const halfW = 0.58;
  const halfH = 0.56;
  const halfD = 0.58;
  const geo = new THREE.BoxGeometry(halfW * 2, halfH * 2, halfD * 2, 14, 14, 14);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / halfW;
    const ny = pos.getY(i) / halfH;
    const nz = pos.getZ(i) / halfD;

    // Blend square XZ cross-section smoothly into a cylinder
    const lenXZ = Math.hypot(nx, nz) || 1;
    const cylX = nx / lenXZ;
    const cylZ = nz / lenXZ;
    const cylBlend = 0.82;
    const bx = THREE.MathUtils.lerp(nx, cylX * Math.max(Math.abs(nx), Math.abs(nz)), cylBlend);
    const bz = THREE.MathUtils.lerp(nz, cylZ * Math.max(Math.abs(nx), Math.abs(nz)), cylBlend);

    const [rx, ry, rz] = roundNormalizedBox(bx, ny, bz, 0.25, 0.28);
    pos.setXYZ(i, rx * halfW, ry * halfH, rz * halfD);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a clean uniform BackSide silhouette outline mesh by averaging coincident
 * vertex normals so UV-split box edges never crack apart.
 */
export function createOutlineGeometry(
  sourceGeometry: THREE.BufferGeometry,
  thickness: number
): THREE.BufferGeometry {
  const clone = sourceGeometry.clone();
  const pos = clone.attributes.position;
  const norm = clone.attributes.normal;
  const accum = new Map<string, THREE.Vector3>();

  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    let v = accum.get(key);
    if (!v) {
      v = new THREE.Vector3();
      accum.set(key, v);
    }
    v.x += norm.getX(i);
    v.y += norm.getY(i);
    v.z += norm.getZ(i);
  }

  for (const v of accum.values()) {
    if (v.lengthSq() > 1e-6) v.normalize();
  }

  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const avg = accum.get(key)!;
    pos.setXYZ(
      i,
      pos.getX(i) + avg.x * thickness,
      pos.getY(i) + avg.y * thickness,
      pos.getZ(i) + avg.z * thickness
    );
  }

  pos.needsUpdate = true;
  return clone;
}

function createOutlineMesh(
  sourceGeometry: THREE.BufferGeometry,
  thickness: number,
  outlineMaterial: THREE.MeshBasicMaterial
): THREE.Mesh {
  return new THREE.Mesh(createOutlineGeometry(sourceGeometry, thickness), outlineMaterial);
}

function getFinishProperties(finish: FinishType): {
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
} {
  switch (finish) {
    case 'fabric':
      return { roughness: 0.84, metalness: 0.0, clearcoat: 0.0, clearcoatRoughness: 0.6, sheen: 0.55 };
    case 'smooth':
      return { roughness: 0.42, metalness: 0.04, clearcoat: 0.25, clearcoatRoughness: 0.28, sheen: 0.0 };
    case 'glossy':
      return { roughness: 0.14, metalness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.08, sheen: 0.0 };
    case 'chrome':
      return { roughness: 0.22, metalness: 0.72, clearcoat: 0.4, clearcoatRoughness: 0.15, sheen: 0.0 };
  }
}

function buildHairMeshGroup(
  hairStyle: StudioConfig['hairStyle'],
  hairMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();
  if (hairStyle === 'none') return group;

  if (hairStyle === 'bacon') {
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.34, 1.2), hairMat);
    crown.position.set(0, 0.46, -0.02);
    crown.castShadow = true;
    group.add(crown);

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.64, 0.28), hairMat);
    back.position.set(0, 0.16, -0.51);
    back.castShadow = true;
    group.add(back);

    const spikeOffsets = [
      { x: -0.34, y: 0.53, z: 0.46, rx: 0.34, rz: 0.18, s: [0.34, 0.36, 0.38] },
      { x: 0.0, y: 0.57, z: 0.48, rx: 0.28, rz: -0.06, s: [0.38, 0.38, 0.4] },
      { x: 0.34, y: 0.52, z: 0.44, rx: 0.36, rz: -0.2, s: [0.34, 0.35, 0.36] },
      { x: -0.55, y: 0.3, z: 0.06, rx: 0.1, rz: 0.28, s: [0.22, 0.56, 0.74] },
      { x: 0.55, y: 0.3, z: 0.06, rx: 0.1, rz: -0.28, s: [0.22, 0.56, 0.74] },
    ];
    for (const sp of spikeOffsets) {
      const lock = new THREE.Mesh(
        new THREE.BoxGeometry(sp.s[0], sp.s[1], sp.s[2]),
        hairMat
      );
      lock.position.set(sp.x, sp.y, sp.z);
      lock.rotation.set(sp.rx, 0, sp.rz);
      lock.castShadow = true;
      group.add(lock);
    }
  } else if (hairStyle === 'bob') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.34, 1.22), hairMat);
    cap.position.set(0, 0.45, 0);
    cap.castShadow = true;
    group.add(cap);

    const bangs = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.26, 0.22), hairMat);
    bangs.position.set(0, 0.36, 0.52);
    bangs.castShadow = true;
    group.add(bangs);

    const leftCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.84, 1.08), hairMat);
    leftCurtain.position.set(-0.56, 0.05, -0.04);
    leftCurtain.castShadow = true;
    group.add(leftCurtain);

    const rightCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.84, 1.08), hairMat);
    rightCurtain.position.set(0.56, 0.05, -0.04);
    rightCurtain.castShadow = true;
    group.add(rightCurtain);

    const rear = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.84, 0.22), hairMat);
    rear.position.set(0, 0.05, -0.52);
    rear.castShadow = true;
    group.add(rear);
  }

  return group;
}

function buildStemGroup(stemMat: THREE.MeshStandardMaterial): THREE.Group {
  const stemGroup = new THREE.Group();

  const calyx = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.05, 14), stemMat);
  calyx.position.set(0, 0.02, 0);
  stemGroup.add(calyx);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.03, 0),
    new THREE.Vector3(0.02, 0.14, -0.01),
    new THREE.Vector3(0.08, 0.22, 0.02),
  ]);
  const stalk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.042, 8, false), stemMat);
  stalk.castShadow = true;
  stemGroup.add(stalk);

  return stemGroup;
}

export function sculptChestPropSag(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array,
  sag: number,
  shape: PropShape = 'sphere'
) {
  const pos = geometry.attributes.position;
  if (!pos || basePositions.length !== pos.count * 3) return;

  const clampedSag = THREE.MathUtils.clamp(sag, 0, 1);
  for (let i = 0; i < pos.count; i++) {
    let bx = basePositions[i * 3];
    let by = basePositions[i * 3 + 1];
    let bz = basePositions[i * 3 + 2];

    const ny = by / 0.5; // -1 bottom to +1 top
    const nz = bz / 0.5; // -1 back to +1 front

    if (shape === 'teardrop') {
      const topSlope = 1 - 0.24 * Math.max(0, ny);
      const bottomFull = 1 + 0.14 * Math.max(0, -ny);
      bx *= topSlope * bottomFull;
      bz *= topSlope * bottomFull;
      by *= 1.06;
    } else if (shape === 'wide') {
      bx *= 1.18;
      by *= 0.94;
      bz *= 0.88;
    } else if (shape === 'pointed') {
      const fwd = Math.max(0, nz);
      const coneNarrow = 1 - 0.24 * fwd;
      bx *= coneNarrow;
      by *= coneNarrow;
      bz += fwd * 0.08;
    } else if (shape === 'plump') {
      const belly = 1 + 0.12 * (1 - ny * ny);
      bx *= belly * 1.08;
      by *= 1.02;
      bz *= belly * 1.08;
    }

    if (clampedSag > 0.001) {
      const upperTaper = 1 - clampedSag * 0.25 * Math.max(0, ny);
      const lowerSwell = 1 + clampedSag * 0.16 * Math.max(0, -ny);
      const xzScale = upperTaper * lowerSwell;

      const stretchY = 1 + clampedSag * 0.26;
      const dropY = -clampedSag * 0.16 * (0.62 + 0.38 * (1 - ny));
      const droopZ = -clampedSag * 0.045 * Math.max(0, -ny);

      bx *= xzScale;
      by = by * stretchY + dropY;
      bz = bz * xzScale + droopZ;
    }

    pos.setXYZ(i, bx, by, bz);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

function buildPropSide(
  side: 'left' | 'right',
  propMaterial: THREE.MeshPhysicalMaterial,
  stemMaterial: THREE.MeshStandardMaterial
): PropRigSide {
  const anchorGroup = new THREE.Group();
  const swingGroup = new THREE.Group();
  anchorGroup.add(swingGroup);

  const sphereGeo = new THREE.SphereGeometry(0.5, 44, 32);
  const basePositions = new Float32Array(sphereGeo.attributes.position.array);
  const melonMesh = new THREE.Mesh(sphereGeo, propMaterial);
  melonMesh.castShadow = true;
  melonMesh.receiveShadow = true;
  melonMesh.userData.propSide = side;
  swingGroup.add(melonMesh);

  const hitProxy = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 16, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.layers.set(1);
  hitProxy.userData.propSide = side;
  swingGroup.add(hitProxy);

  const stemGroup = buildStemGroup(stemMaterial);
  melonMesh.add(stemGroup);

  const gizmoGroup = new THREE.Group();
  const anchorDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    })
  );
  anchorDot.renderOrder = 10;
  gizmoGroup.add(anchorDot);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.022, 10, 28),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    })
  );
  ring.renderOrder = 9;
  gizmoGroup.add(ring);

  const coneGeo = new THREE.ConeGeometry(1, 1, 24, 1, true);
  coneGeo.translate(0, -0.5, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMesh = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    })
  );
  coneMesh.renderOrder = 9;
  gizmoGroup.add(coneMesh);
  anchorGroup.add(gizmoGroup);

  const tetherGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
  ]);
  const tetherLine = new THREE.Line(
    tetherGeo,
    new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    })
  );
  tetherLine.renderOrder = 11;
  anchorGroup.add(tetherLine);

  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0.92),
    new THREE.Vector3(0, 0.16, 0.92),
  ]);
  const axisNeedle = new THREE.Line(
    axisGeo,
    new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    })
  );
  axisNeedle.renderOrder = 11;
  swingGroup.add(axisNeedle);

  return {
    side,
    anchorGroup,
    swingGroup,
    melonMesh,
    basePositions,
    stemGroup,
    gizmoGroup,
    coneMesh,
    tetherLine,
    axisNeedle,
    hitProxy,
  };
}

export function sculptCucumberShape(
  geometry: THREE.BufferGeometry,
  basePositions: Float32Array,
  shape: CucumberShape = 'curved'
) {
  const pos = geometry.attributes.position;
  if (!pos || basePositions.length !== pos.count * 3) return;

  for (let i = 0; i < pos.count; i++) {
    const bx = basePositions[i * 3];
    const by = basePositions[i * 3 + 1];
    const bz = basePositions[i * 3 + 2];

    const t = THREE.MathUtils.clamp(bz / 0.92, 0, 1);
    let rxScale = 1.0;
    let ryScale = 1.0;
    let zScale = 1.0;
    let archY = 0;

    if (shape === 'curved') {
      archY = Math.sin(t * Math.PI) * 0.055;
      const taper = 1 - 0.14 * Math.pow(t, 2);
      rxScale = taper;
      ryScale = taper;
    } else if (shape === 'straight') {
      const taper = 1 - 0.08 * Math.pow(t, 2);
      rxScale = taper;
      ryScale = taper;
    } else if (shape === 'thick') {
      archY = Math.sin(t * Math.PI) * 0.032;
      const midSwell = 1.24 + 0.08 * Math.sin(t * Math.PI);
      rxScale = midSwell;
      ryScale = midSwell;
      zScale = 0.94;
    } else if (shape === 'tapered') {
      archY = Math.sin(t * Math.PI) * 0.04;
      const taper = 1.12 - 0.42 * Math.pow(t, 1.35);
      rxScale = taper;
      ryScale = taper;
    } else if (shape === 'bulbed') {
      archY = Math.sin(t * Math.PI) * 0.042;
      const neckPinch = 0.09 * Math.exp(-Math.pow((t - 0.62) / 0.16, 2));
      const tipSwell = 0.18 * Math.exp(-Math.pow((t - 0.86) / 0.12, 2));
      const profile = 1 - neckPinch + tipSwell;
      rxScale = profile;
      ryScale = profile;
    } else if (shape === 'long') {
      archY = Math.sin(t * Math.PI) * 0.068;
      const taper = 0.94 - 0.14 * Math.pow(t, 2);
      rxScale = taper;
      ryScale = taper;
      zScale = 1.25;
    }

    pos.setXYZ(i, bx * rxScale, by * ryScale + archY, bz * zScale);
  }

  pos.needsUpdate = true;
  geometry.computeVertexNormals();
}

function buildCucumberRig(
  cucumberMaterial: THREE.MeshStandardMaterial,
  stemMaterial: THREE.MeshStandardMaterial,
  attachOutline: (mesh: THREE.Mesh, thickness?: number) => THREE.Mesh,
  initialShape: CucumberShape,
  colorMode: StudioConfig['cucumberColorMode']
): CucumberRigHandle {
  const anchorGroup = new THREE.Group();
  const swingGroup = new THREE.Group();
  anchorGroup.add(swingGroup);

  const meshGroup = new THREE.Group();
  swingGroup.add(meshGroup);

  // Un-morphed capsule extending from root z=0 outward to z=+0.92
  const geo = new THREE.CapsuleGeometry(0.155, 0.62, 14, 24);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, 0.46);
  const basePositions = new Float32Array(geo.attributes.position.array);
  sculptCucumberShape(geo, basePositions, initialShape);

  const cucumberMesh = new THREE.Mesh(geo, cucumberMaterial);
  cucumberMesh.castShadow = true;
  cucumberMesh.receiveShadow = true;
  cucumberMesh.userData.propSide = 'cucumber';
  meshGroup.add(cucumberMesh);
  const outlineMesh = attachOutline(cucumberMesh, 0.022);

  // Small botanical stem nub at root (visible only in green botanical mode)
  const calyxMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.085, 0.06, 12),
    stemMaterial
  );
  calyxMesh.rotation.x = Math.PI / 2;
  calyxMesh.position.set(0, 0, 0.02);
  calyxMesh.visible = colorMode === 'green';
  meshGroup.add(calyxMesh);

  const hitProxy = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 0.7, 6, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.rotation.x = Math.PI / 2;
  hitProxy.position.set(0, 0, 0.46);
  hitProxy.layers.set(1);
  hitProxy.userData.propSide = 'cucumber';
  meshGroup.add(hitProxy);

  const gizmoGroup = new THREE.Group();
  const anchorDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 12, 10),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    })
  );
  anchorDot.renderOrder = 10;
  gizmoGroup.add(anchorDot);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.018, 10, 24),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    })
  );
  ring.renderOrder = 9;
  gizmoGroup.add(ring);

  const coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true);
  coneGeo.translate(0, -0.5, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMesh = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    })
  );
  coneMesh.renderOrder = 9;
  gizmoGroup.add(coneMesh);
  anchorGroup.add(gizmoGroup);

  const tetherGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 0),
  ]);
  const tetherLine = new THREE.Line(
    tetherGeo,
    new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    })
  );
  tetherLine.renderOrder = 11;
  anchorGroup.add(tetherLine);

  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 1.05),
    new THREE.Vector3(0, 0.14, 1.05),
  ]);
  const axisNeedle = new THREE.Line(
    axisGeo,
    new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    })
  );
  axisNeedle.renderOrder = 11;
  meshGroup.add(axisNeedle);

  return {
    anchorGroup,
    swingGroup,
    meshGroup,
    cucumberMesh,
    basePositions,
    outlineMesh,
    calyxMesh,
    gizmoGroup,
    coneMesh,
    tetherLine,
    axisNeedle,
    hitProxy,
  };
}

export function createAvatarRig(
  config: StudioConfig,
  textures: AvatarTextureBundle
): AvatarRigHandles {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.skinTone),
    roughness: 0.62,
    metalness: 0.02,
  });

  const hairColor = config.hairStyle === 'bacon' ? 0x7c4322 : 0x18181b;
  const hairMaterial = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.78,
    metalness: 0.02,
  });

  const outlineMaterial = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    side: THREE.BackSide,
  });
  const outlineMeshes: THREE.Mesh[] = [];
  const attachOutline = (mesh: THREE.Mesh, thickness = 0.028): THREE.Mesh => {
    const ol = createOutlineMesh(mesh.geometry, thickness, outlineMaterial);
    ol.visible = config.showOutline;
    mesh.add(ol);
    outlineMeshes.push(ol);
    return ol;
  };

  // Torso materials (+X char Left, -X char Right, +Y Top, -Y Bottom, +Z Front, -Z Back)
  const torsoMaterials = [
    new THREE.MeshStandardMaterial({ map: textures.torsoSideRightTex, roughness: 0.84, metalness: 0.0 }),
    new THREE.MeshStandardMaterial({ map: textures.torsoSideLeftTex, roughness: 0.84, metalness: 0.0 }),
    new THREE.MeshStandardMaterial({ map: textures.torsoTopTex, roughness: 0.84, metalness: 0.0 }),
    new THREE.MeshStandardMaterial({ map: textures.torsoBackTex, roughness: 0.84, metalness: 0.0 }),
    new THREE.MeshStandardMaterial({ map: textures.torsoFrontTex, roughness: 0.84, metalness: 0.0 }),
    new THREE.MeshStandardMaterial({ map: textures.torsoBackTex, roughness: 0.84, metalness: 0.0 }),
  ];

  const sleeveSideMat = new THREE.MeshStandardMaterial({
    map: textures.sleeveTex,
    roughness: 0.82,
    metalness: 0.0,
  });
  const sleeveTopMat = new THREE.MeshStandardMaterial({
    map: textures.sleeveTopTex,
    roughness: 0.82,
    metalness: 0.0,
  });
  const armMaterials = [
    sleeveSideMat,
    sleeveSideMat,
    sleeveTopMat,
    skinMaterial,
    sleeveSideMat,
    sleeveSideMat,
  ];

  const pantsMaterial = new THREE.MeshStandardMaterial({
    map: textures.pantsTex,
    roughness: 0.86,
    metalness: 0.02,
  });

  // Torso centered at y = 2.98 (legs 0..2.0, torso 1.98..3.98, head 4.0..5.14)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 2.98, 0);
  bodyGroup.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(createTorsoGeometry(config.bodyType), torsoMaterials);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);
  attachOutline(torsoMesh, 0.028);

  const waistBeltMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.1, 0.1),
    skinMaterial
  );
  waistBeltMesh.visible = false;
  torsoGroup.add(waistBeltMesh);

  const skirtMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(config.bottomBgColor || '#18181b'),
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const skirtMesh = new THREE.Mesh(createSkaterSkirtGeometry(), skirtMaterial);
  skirtMesh.position.set(0, -0.96, 0);
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  skirtMesh.visible = config.bottomPreset === 'pleatedSkirt';
  torsoGroup.add(skirtMesh);
  attachOutline(skirtMesh, 0.024);

  // Neck + Rounded Roblox Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.0, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.24, 18), skinMaterial);
  neck.position.set(0, 0.06, 0);
  headGroup.add(neck);

  const headFaceMaterials = [
    skinMaterial,
    skinMaterial,
    skinMaterial,
    skinMaterial,
    new THREE.MeshStandardMaterial({ map: textures.faceTex, roughness: 0.62, metalness: 0.02 }),
    skinMaterial,
  ];
  const headMesh = new THREE.Mesh(createClassicHeadGeometry(), headFaceMaterials);
  headMesh.position.set(0, 0.64, 0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);
  attachOutline(headMesh, 0.026);

  const hairGroup = buildHairMeshGroup(config.hairStyle, hairMaterial);
  hairGroup.position.set(0, 0.64, 0);
  headGroup.add(hairGroup);

  // Arms flush against upper torso shoulders
  const armGeo = createArmGeometry(config.bodyType);
  const armX =
    config.bodyType === 'woman' ? 1.38 : config.bodyType === 'man' ? 1.48 : 1.51;
  const armTilt = config.bodyType === 'blocky' ? 0.015 : 0.028;

  const buildUnifiedArm = (xPos: number, tiltZ: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xPos, 0.96, 0);
    torsoGroup.add(shoulder);

    const armMesh = new THREE.Mesh(armGeo, armMaterials);
    armMesh.position.set(0, -0.94, 0);
    armMesh.rotation.z = tiltZ;
    armMesh.castShadow = true;
    armMesh.receiveShadow = true;
    shoulder.add(armMesh);
    attachOutline(armMesh, 0.026);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.98, 0);
    shoulder.add(elbow);

    return { shoulder, elbow };
  };

  const leftArm = buildUnifiedArm(-armX, -armTilt);
  const rightArm = buildUnifiedArm(armX, armTilt);

  // Legs seated flush side-by-side from hip y=2.0 down to floor y=0.0
  const legX = config.bodyType === 'woman' ? 0.52 : 0.5;
  const buildLeg = (xPos: number, side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(xPos, 2.0, 0);
    bodyGroup.add(hip);

    const legGeo = createLegGeometry(config.bodyType, side);
    const legMesh = new THREE.Mesh(legGeo, pantsMaterial);
    legMesh.position.set(0, -1.0, 0);
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;
    hip.add(legMesh);
    attachOutline(legMesh, 0.028);

    const knee = new THREE.Group();
    knee.position.set(0, -1.0, 0);
    hip.add(knee);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-legX, -1);
  const rightLeg = buildLeg(legX, 1);

  // Chest physics props (MeshPhysicalMaterial)
  const finish = getFinishProperties(config.finish);
  const propMaterial = new THREE.MeshPhysicalMaterial({
    map: config.propMode === 'shirtSync' ? textures.torsoFrontTex : textures.melonRindTex,
    roughness: finish.roughness,
    metalness: finish.metalness,
    clearcoat: finish.clearcoat,
    clearcoatRoughness: finish.clearcoatRoughness,
    sheen: finish.sheen,
    sheenColor: new THREE.Color(0xffffff),
    envMapIntensity: 1.05,
  });

  const stemMaterial = new THREE.MeshStandardMaterial({
    color: 0x48662a,
    roughness: 0.72,
    metalness: 0.02,
  });

  const leftProp = buildPropSide('left', propMaterial, stemMaterial);
  const rightProp = buildPropSide('right', propMaterial, stemMaterial);
  torsoGroup.add(leftProp.anchorGroup);
  torsoGroup.add(rightProp.anchorGroup);

  const cucumberMaterial = new THREE.MeshStandardMaterial({
    map: config.cucumberColorMode === 'green' ? textures.cucumberTex : null,
    color:
      config.cucumberColorMode === 'green'
        ? new THREE.Color(0xffffff)
        : new THREE.Color(config.skinTone),
    roughness: config.cucumberColorMode === 'green' ? 0.45 : 0.62,
    metalness: config.cucumberColorMode === 'green' ? 0.04 : 0.02,
  });
  const cucumberProp = buildCucumberRig(
    cucumberMaterial,
    stemMaterial,
    attachOutline,
    config.cucumberShape,
    config.cucumberColorMode
  );
  torsoGroup.add(cucumberProp.anchorGroup);

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
        const renderable = obj as THREE.Mesh | THREE.Line;
        renderable.geometry.dispose();
        if (Array.isArray(renderable.material)) {
          renderable.material.forEach((m) => m.dispose());
        } else {
          renderable.material.dispose();
        }
      }
    });
  };

  return {
    root,
    bodyGroup,
    torsoGroup,
    torsoMesh,
    waistBeltMesh,
    headGroup,
    hairGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    leftProp,
    rightProp,
    cucumberProp,
    skirtMesh,
    skirtMaterial,
    propMaterial,
    stemMaterial,
    skinMaterial,
    cucumberMaterial,
    outlineMeshes,
    dispose,
  };
}
