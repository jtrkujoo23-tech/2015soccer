import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { ClubJerseyPattern } from './match3dEngine';
import {
  FacialHairStyle,
  HairStyle,
  PlayerPortraitTraits,
  serializePlayerAppearanceSig,
} from './playerPortraits';
import { PlayerCustomAppearance } from './types';

export interface GlbBoneCache {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  parentRestInvWQ: THREE.Quaternion;
  boneRestWQ: THREE.Quaternion;
}

export interface GlbSkinnedBindData {
  hips: THREE.Object3D;
  spine: GlbBoneCache;
  spine1?: GlbBoneCache;
  spine2?: GlbBoneCache;
  neck?: GlbBoneCache;
  head: GlbBoneCache;
  leftShoulder?: GlbBoneCache;
  rightShoulder?: GlbBoneCache;
  leftArm: GlbBoneCache;
  leftForeArm: GlbBoneCache;
  leftHand?: GlbBoneCache;
  rightArm: GlbBoneCache;
  rightForeArm: GlbBoneCache;
  rightHand?: GlbBoneCache;
  leftUpLeg: GlbBoneCache;
  leftLeg: GlbBoneCache;
  leftFoot?: GlbBoneCache;
  leftToeBase?: GlbBoneCache;
  rightUpLeg: GlbBoneCache;
  rightLeg: GlbBoneCache;
  rightFoot?: GlbBoneCache;
  rightToeBase?: GlbBoneCache;
  leftFingers?: GlbBoneCache[];
  rightFingers?: GlbBoneCache[];
  leftThumbs?: GlbBoneCache[];
  rightThumbs?: GlbBoneCache[];
}

export interface ArticulatedRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Mesh;
  torsoMat: THREE.MeshStandardMaterial;
  jerseyMat: THREE.MeshStandardMaterial;
  shortsMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  bootMat: THREE.MeshStandardMaterial;
  headGroup: THREE.Group;
  headMesh: THREE.Mesh;
  headMat: THREE.MeshStandardMaterial;
  hairVariants: Record<string, THREE.Object3D>;
  skinMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  captainBand: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftGlove: THREE.Object3D;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightGlove: THREE.Object3D;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  shadowDisc: THREE.Mesh;
  cardOrFlagMesh?: THREE.Mesh;
  glbAvatarRoot?: THREE.Object3D;
  glbBones?: GlbSkinnedBindData;
  glbHeadMat?: THREE.MeshStandardMaterial;
  glbBodyMat?: THREE.MeshStandardMaterial;
  glbShoesMat?: THREE.MeshStandardMaterial;
  glbMorphMeshes?: THREE.Mesh[];
  glbMicroFacialMeshes?: THREE.Object3D[];
  glbHairAnchor?: THREE.Group;
  glbBeardMesh?: THREE.Mesh;
  glbHeadbandMesh?: THREE.Mesh;
  customAppearance?: PlayerCustomAppearance;
  lastAppliedTraits?: PlayerPortraitTraits;
  lastAppliedBootColor?: string;
  proceduralParts?: THREE.Object3D[];
  skipGlbUpgrade?: boolean;
  assignedPlayerId: string;
  assignedNumber: number;
  assignedName: string;
  assignedKitSig: string;
  assignedFaceSig: string;
  // Smooth interpolation state to prevent snapping, jitter & leg-buzzing
  initialized: boolean;
  smoothX: number;
  smoothZ: number;
  smoothYaw: number;
  smoothPelvisY: number;
  smoothGroundPitch: number;
  smoothGroundRoll: number;
  smoothTorsoPitch: number;
  smoothTorsoRoll: number;
  smoothTorsoYawOffset: number;
  smoothHeadPitch: number;
  smoothHeadYaw: number;
  smoothLSPitch: number;
  smoothLSRoll: number;
  smoothLElbow: number;
  smoothRSPitch: number;
  smoothRSRoll: number;
  smoothRElbow: number;
  smoothLHPitch: number;
  smoothLHRoll: number;
  smoothLKnee: number;
  smoothRHPitch: number;
  smoothRHRoll: number;
  smoothRKnee: number;
  animPhase: number;
  prevRawX: number;
  prevRawZ: number;
  smoothSpeed: number;
}

export interface ProfilePoint2D {
  r: number;
  y: number;
}

/**
 * Athletic V-tapered footballer torso profile (local Y from waist base 0.0 to neck opening 0.575).
 */
export function buildAnatomicalTorsoProfile(): ProfilePoint2D[] {
  return [
    { r: 0.015, y: 0.0 },
    { r: 0.168, y: 0.015 },
    { r: 0.172, y: 0.055 },
    { r: 0.184, y: 0.14 },
    { r: 0.212, y: 0.27 },
    { r: 0.236, y: 0.41 },
    { r: 0.228, y: 0.47 },
    { r: 0.198, y: 0.515 },
    { r: 0.138, y: 0.55 },
    { r: 0.076, y: 0.578 },
  ];
}

/**
 * Uniformly indexed anatomical cranial + jawline profile for LatheGeometry.
 * Uniform point spacing guarantees predictable V coordinates on the 2D face texture:
 *   index 0 (v=0.00): chin bottom
 *   index 2 (v=0.20): jawline
 *   index 4 (v=0.40): mouth / cheekbones
 *   index 6 (v=0.60): eyes / nose bridge
 *   index 8 (v=0.80): forehead / hairline
 *   index 10 (v=1.00): top of skull
 */
export function buildSculptedHeadProfile(): ProfilePoint2D[] {
  return [
    { r: 0.0, y: 0.072 },
    { r: 0.072, y: 0.098 },
    { r: 0.106, y: 0.124 },
    { r: 0.126, y: 0.15 },
    { r: 0.136, y: 0.176 },
    { r: 0.141, y: 0.202 },
    { r: 0.142, y: 0.228 },
    { r: 0.138, y: 0.254 },
    { r: 0.126, y: 0.28 },
    { r: 0.098, y: 0.306 },
    { r: 0.0, y: 0.332 },
  ];
}

/**
 * Muscular calf + slim ankle football sock profile (local Y below knee pivot: -0.072 to -0.376).
 */
export function buildCalfSockProfile(): ProfilePoint2D[] {
  return [
    { r: 0.064, y: -0.072 },
    { r: 0.072, y: -0.115 },
    { r: 0.076, y: -0.155 },
    { r: 0.068, y: -0.215 },
    { r: 0.055, y: -0.285 },
    { r: 0.047, y: -0.34 },
    { r: 0.046, y: -0.378 },
  ];
}

/**
 * Tapered athletic sleeve profile (shoulder pivot y=0 down to sleeve hem y=-0.225).
 */
export function buildSleeveProfile(): ProfilePoint2D[] {
  return [
    { r: 0.074, y: -0.01 },
    { r: 0.076, y: -0.08 },
    { r: 0.069, y: -0.165 },
    { r: 0.062, y: -0.222 },
    { r: 0.054, y: -0.224 },
  ];
}

/**
 * Tapered athletic forearm profile (elbow pivot y=0 down to wrist y=-0.23).
 */
export function buildForearmProfile(): ProfilePoint2D[] {
  return [
    { r: 0.052, y: 0.0 },
    { r: 0.055, y: -0.055 },
    { r: 0.047, y: -0.135 },
    { r: 0.036, y: -0.215 },
    { r: 0.033, y: -0.235 },
  ];
}

/**
 * Contoured athletic shorts thigh cuff profile (hip pivot y=0 down to -0.245).
 */
export function buildShortsThighProfile(): ProfilePoint2D[] {
  return [
    { r: 0.098, y: 0.0 },
    { r: 0.097, y: -0.09 },
    { r: 0.091, y: -0.185 },
    { r: 0.094, y: -0.242 },
    { r: 0.078, y: -0.246 },
  ];
}

export type HairVariantKey =
  | 'SHORT'
  | 'SWEPT'
  | 'BUZZ'
  | 'AFRO'
  | 'MOHAWK'
  | 'SPIKY'
  | 'TOP_KNOT'
  | 'LONG_WAVY';

export function resolveHairVariantKey(style: HairStyle): HairVariantKey | null {
  if (style === 'BALD') return null;
  if (style === 'AFRO' || style === 'CURLY_TOP') return 'AFRO';
  if (style === 'MOHAWK') return 'MOHAWK';
  if (style === 'SPIKY') return 'SPIKY';
  if (style === 'TOP_KNOT') return 'TOP_KNOT';
  if (style === 'LONG_WAVY') return 'LONG_WAVY';
  if (style === 'BUZZ') return 'BUZZ';
  if (style === 'SWEPT_SIDE' || style === 'UNDERCUT_FADE') return 'SWEPT';
  return 'SHORT';
}

export function setActive3DHairStyle(
  hairVariants: Record<string, THREE.Object3D>,
  style: HairStyle
) {
  Object.values(hairVariants).forEach((obj) => {
    obj.visible = false;
  });
  const key = resolveHairVariantKey(style);
  if (key && hairVariants[key]) {
    hairVariants[key].visible = true;
  } else if (key && hairVariants.SHORT) {
    hairVariants.SHORT.visible = true;
  }
}

export function extractLastNameUpper(fullName: string): string {
  const cleaned = (fullName || 'PLAYER').trim().toUpperCase();
  const parts = cleaned.split(/\s+/);
  const last = parts[parts.length - 1] || cleaned;
  return last.slice(0, 11);
}

function isLightColorHex(hex: string): boolean {
  const c = (hex || '').replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 175;
}

/**
 * Generates a 360-degree wrapped procedural torso jersey texture mapped seamlessly
 * onto the sculpted Lathe torso (rotated +PI/2 so u=0.25 is exact BACK
 * and u=0.75 is exact FRONT CHEST, with zero seam on either side!).
 */
export function makeWrappedJerseyTexture(
  num: number,
  playerName: string,
  primaryHex: string,
  secondaryHex: string,
  pattern: ClubJerseyPattern,
  clubInitials: string
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 192;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex || '#1d4ed8';
  ctx.fillRect(0, 0, w, h);

  const sec = secondaryHex || '#ffffff';

  if (pattern === 'VERTICAL_STRIPES') {
    ctx.fillStyle = sec;
    const stripeCount = 8;
    const stripeW = w / (stripeCount * 2);
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillRect(i * stripeW * 2 + stripeW * 0.5, 0, stripeW, h);
    }
    ctx.fillStyle = primaryHex;
    ctx.fillRect(w * 0.13, h * 0.16, w * 0.24, h * 0.68);
  } else if (pattern === 'HOOPS') {
    ctx.fillStyle = sec;
    for (let y = 18; y < h; y += 38) {
      ctx.fillRect(0, y, w, 19);
    }
    ctx.fillStyle = primaryHex;
    ctx.fillRect(w * 0.14, h * 0.18, w * 0.22, h * 0.64);
  } else if (pattern === 'SASH') {
    ctx.fillStyle = sec;
    ctx.fillRect(w * 0.69, 0, w * 0.12, h);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.25;
    ctx.fillRect(w * 0.68, 0, 2, h);
    ctx.fillRect(w * 0.81, 0, 2, h);
    ctx.globalAlpha = 1;
  } else if (pattern === 'SHOULDER_YOKE') {
    ctx.fillStyle = sec;
    ctx.fillRect(0, 0, w, 30);
    ctx.fillRect(0, h - 14, w, 14);
  } else {
    ctx.fillStyle = sec;
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(w * 0.475, 0, w * 0.05, h);
    ctx.fillRect(0, h - 10, w, 10);
  }

  // Subtle athletic chest/torso fabric crease shading
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0.09)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.02)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.06)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle athletic side-seam mesh ventilation strips at u=0.0 and u=0.5
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(w * 0.488, 22, w * 0.024, h - 32);
  ctx.fillRect(0, 22, w * 0.012, h - 32);
  ctx.fillRect(w * 0.988, 22, w * 0.012, h - 32);

  const inkCol = isLightColorHex(primaryHex) ? '#0f172a' : '#ffffff';
  const strokeCol = isLightColorHex(primaryHex)
    ? 'rgba(255,255,255,0.65)'
    : 'rgba(2,6,23,0.75)';

  // FRONT CHEST (centered at u = 0.75 -> x = 192)
  const frontX = w * 0.75;
  ctx.fillStyle = sec;
  ctx.beginPath();
  ctx.moveTo(frontX - 16, 0);
  ctx.lineTo(frontX + 16, 0);
  ctx.lineTo(frontX, 22);
  ctx.closePath();
  ctx.fill();

  const crestX = frontX + 15;
  const crestY = 48;
  ctx.fillStyle = sec;
  ctx.beginPath();
  ctx.arc(crestX, crestY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = isLightColorHex(sec) ? '#0f172a' : '#ffffff';
  ctx.font = '900 7px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((clubInitials || 'FC').slice(0, 3), crestX, crestY + 0.5);

  ctx.fillStyle = isLightColorHex(primaryHex)
    ? 'rgba(15, 23, 42, 0.82)'
    : 'rgba(255, 255, 255, 0.88)';
  ctx.fillRect(frontX - 26, 78, 52, 13);
  ctx.fillStyle = isLightColorHex(primaryHex) ? '#ffffff' : '#0f172a';
  ctx.font = '900 8px "Inter", system-ui, sans-serif';
  ctx.fillText('FM PRO', frontX, 85);

  // BACK JERSEY (centered at u = 0.25 -> x = 64)
  const backX = w * 0.25;
  const surname = extractLastNameUpper(playerName);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = strokeCol;
  ctx.fillStyle = inkCol;
  ctx.font = '900 13px "Inter", system-ui, sans-serif';
  ctx.strokeText(surname, backX, 46);
  ctx.fillText(surname, backX, 46);

  ctx.lineWidth = 4;
  ctx.font = '900 58px "Inter", system-ui, sans-serif';
  ctx.strokeText(String(num || 9), backX, 108);
  ctx.fillText(String(num || 9), backX, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates an anatomical 360-degree wrapped face texture calibrated to `buildSculptedHeadProfile`.
 * u = 0.50 (x = 128) is dead center front face; u = 0/1 is back of head.
 */
export function makePlayerFaceTexture(
  traits: Pick<
    PlayerPortraitTraits,
    'skinTone' | 'skinShadow' | 'hairColor' | 'eyeColor' | 'facialHair' | 'eyebrowWeight' | 'smileCurve'
  >
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = traits.skinTone || '#ecc2a7';
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5; // 128

  // Subtle cheekbone / temple / jaw contouring
  const jawShade = ctx.createLinearGradient(0, h * 0.62, 0, h);
  jawShade.addColorStop(0, 'rgba(0,0,0,0)');
  jawShade.addColorStop(1, traits.skinShadow || 'rgba(120,70,45,0.32)');
  ctx.globalAlpha = 0.36;
  ctx.fillStyle = jawShade;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);
  ctx.globalAlpha = 1;

  // Soft side temple shading
  const leftTemple = ctx.createRadialGradient(cx - 34, 134, 2, cx - 34, 134, 28);
  leftTemple.addColorStop(0, traits.skinShadow || '#b8805e');
  leftTemple.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = leftTemple;
  ctx.fillRect(cx - 64, 100, 56, 74);

  const rightTemple = ctx.createRadialGradient(cx + 34, 134, 2, cx + 34, 134, 28);
  rightTemple.addColorStop(0, traits.skinShadow || '#b8805e');
  rightTemple.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightTemple;
  ctx.fillRect(cx + 8, 100, 56, 74);
  ctx.globalAlpha = 1;

  // Cheekbone subtle warmth
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#e11d48';
  ctx.beginPath();
  ctx.ellipse(cx - 19, 150, 8, 4.2, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 19, 150, 8, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Eye socket ambient occlusion & realistic almond eyes (calibrated to v=0.50 -> y=128)
  const eyeY = 128;
  const eyeSep = 15.5;
  [-1, 1].forEach((side) => {
    const ex = cx + side * eyeSep;
    ctx.fillStyle = traits.skinShadow || 'rgba(0,0,0,0.2)';
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 9.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Sclera
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 6.2, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris
    ctx.fillStyle = traits.eyeColor || '#3b2416';
    ctx.beginPath();
    ctx.arc(ex, eyeY, 2.7, 0, Math.PI * 2);
    ctx.fill();

    // Pupil + catchlight
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.arc(ex, eyeY, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 0.8, eyeY - 0.9, 0.7, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid lash line
    ctx.strokeStyle = '#1e1b18';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - 6.5, eyeY + 0.3);
    ctx.quadraticCurveTo(ex, eyeY - 4.2, ex + 6.5, eyeY + 0.3);
    ctx.stroke();

    // Natural sculpted eyebrow
    ctx.strokeStyle = traits.hairColor || '#18181b';
    ctx.lineWidth = 2.0 + (traits.eyebrowWeight || 2) * 0.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 7.5 * side, eyeY - 9.5);
    ctx.quadraticCurveTo(ex, eyeY - 12.8, ex + 7.2 * side, eyeY - 8.5);
    ctx.stroke();
  });

  // Nose shadow base (under 3D sculpted nose at v=0.40 -> y=154)
  ctx.fillStyle = traits.skinShadow || 'rgba(0,0,0,0.22)';
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.ellipse(cx, 154, 5.5, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Facial hair (STUBBLE / GOATEE / FULL_BEARD / MUSTACHE) calibrated to jaw v=0.05..0.38
  const fh: FacialHairStyle = traits.facialHair || 'NONE';
  const beardColor = traits.hairColor || '#18181b';
  if (fh === 'FULL_BEARD') {
    ctx.fillStyle = beardColor;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(cx - 35, 148);
    ctx.quadraticCurveTo(cx - 36, 206, cx, 236);
    ctx.quadraticCurveTo(cx + 36, 206, cx + 35, 148);
    ctx.lineTo(cx + 25, 152);
    ctx.quadraticCurveTo(cx + 22, 174, cx, 176);
    ctx.quadraticCurveTo(cx - 22, 174, cx - 25, 152);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(cx - 40, 120, 9, 34);
    ctx.fillRect(cx + 31, 120, 9, 34);
    ctx.globalAlpha = 1;
  } else if (fh === 'STUBBLE') {
    ctx.fillStyle = beardColor;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.moveTo(cx - 33, 152);
    ctx.quadraticCurveTo(cx - 33, 204, cx, 232);
    ctx.quadraticCurveTo(cx + 33, 204, cx + 33, 152);
    ctx.lineTo(cx + 23, 156);
    ctx.quadraticCurveTo(cx, 178, cx - 23, 156);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (fh === 'GOATEE') {
    ctx.fillStyle = beardColor;
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.ellipse(cx, 196, 12, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (fh === 'MUSTACHE' || fh === 'GOATEE' || fh === 'FULL_BEARD') {
    ctx.fillStyle = beardColor;
    ctx.globalAlpha = fh === 'FULL_BEARD' ? 0.9 : 0.85;
    ctx.beginPath();
    ctx.moveTo(cx - 14, 172);
    ctx.quadraticCurveTo(cx, 166, cx + 14, 172);
    ctx.quadraticCurveTo(cx, 175, cx - 14, 172);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Subtle realistic mouth / lips (at v=0.30 -> y=179)
  const smile = (traits.smileCurve || 0) * 1.4;
  ctx.strokeStyle = fh === 'FULL_BEARD' ? '#7c3f38' : '#8c4a42';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 9.5, 179);
  ctx.quadraticCurveTo(cx, 180 + smile, cx + 9.5, 179);
  ctx.stroke();

  // Subtle nape hair trim on back of head (u near 0 and 1)
  ctx.fillStyle = beardColor;
  ctx.globalAlpha = 0.45;
  ctx.fillRect(0, 82, 48, 68);
  ctx.fillRect(w - 48, 82, 48, 68);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface SharedRigGeometries {
  torsoGeo: THREE.LatheGeometry;
  collarGeo: THREE.TorusGeometry;
  pelvisDomeGeo: THREE.SphereGeometry;
  hipCapGeo: THREE.SphereGeometry;
  shortsThighGeo: THREE.LatheGeometry;
  shortsStripeGeo: THREE.CapsuleGeometry;
  lowerThighGeo: THREE.CylinderGeometry;
  kneeCapGeo: THREE.SphereGeometry;
  sockTurnoverGeo: THREE.CylinderGeometry;
  calfSockGeo: THREE.LatheGeometry;
  bootUpperGeo: THREE.ExtrudeGeometry;
  bootSoleGeo: THREE.ExtrudeGeometry;
  neckGeo: THREE.CylinderGeometry;
  headGeo: THREE.LatheGeometry;
  noseGeo: THREE.CapsuleGeometry;
  earGeo: THREE.SphereGeometry;
  shoulderCapGeo: THREE.SphereGeometry;
  sleeveGeo: THREE.LatheGeometry;
  sleeveTrimGeo: THREE.TorusGeometry;
  captainBandGeo: THREE.CylinderGeometry;
  elbowCapGeo: THREE.SphereGeometry;
  forearmGeo: THREE.LatheGeometry;
  palmGeo: THREE.SphereGeometry;
  thumbGeo: THREE.CapsuleGeometry;
  gloveCuffGeo: THREE.CylinderGeometry;
  gloveMittGeo: THREE.CapsuleGeometry;
  gloveThumbGeo: THREE.CapsuleGeometry;
  shadowDiscGeo: THREE.PlaneGeometry;
}

let cachedGeometries: SharedRigGeometries | null = null;

function toVec2(pts: ProfilePoint2D[]): THREE.Vector2[] {
  return pts.map((p) => new THREE.Vector2(p.r, p.y));
}

function getSharedRigGeometries(): SharedRigGeometries {
  if (cachedGeometries) return cachedGeometries;

  const torsoGeo = new THREE.LatheGeometry(
    toVec2(buildAnatomicalTorsoProfile()),
    20
  );
  torsoGeo.computeVertexNormals();

  const collarGeo = new THREE.TorusGeometry(0.098, 0.017, 10, 20);

  const pelvisDomeGeo = new THREE.SphereGeometry(0.188, 16, 12);
  const hipCapGeo = new THREE.SphereGeometry(0.096, 12, 10);
  const shortsThighGeo = new THREE.LatheGeometry(
    toVec2(buildShortsThighProfile()),
    14
  );
  shortsThighGeo.computeVertexNormals();

  const shortsStripeGeo = new THREE.CapsuleGeometry(0.009, 0.17, 4, 6);
  const lowerThighGeo = new THREE.CylinderGeometry(0.077, 0.065, 0.16, 12);
  const kneeCapGeo = new THREE.SphereGeometry(0.064, 12, 10);
  const sockTurnoverGeo = new THREE.CylinderGeometry(0.071, 0.069, 0.048, 14);
  const calfSockGeo = new THREE.LatheGeometry(
    toVec2(buildCalfSockProfile()),
    14
  );
  calfSockGeo.computeVertexNormals();

  // Sculpted football cleat side profile (drawn in XY, rotated -PI/2 around Y so +X becomes +Z toe!)
  const bootShape = new THREE.Shape();
  bootShape.moveTo(-0.058, 0.0); // heel bottom
  bootShape.lineTo(0.138, 0.0); // sole front
  bootShape.quadraticCurveTo(0.172, 0.008, 0.17, 0.032); // sleek rounded toe tip
  bootShape.quadraticCurveTo(0.14, 0.056, 0.055, 0.074); // instep laces slope
  bootShape.lineTo(-0.015, 0.088); // ankle collar front
  bootShape.quadraticCurveTo(-0.045, 0.084, -0.058, 0.092); // Achilles heel tab
  bootShape.quadraticCurveTo(-0.07, 0.045, -0.058, 0.0); // heel curve

  const bootUpperGeo = new THREE.ExtrudeGeometry(bootShape, {
    depth: 0.062,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 8,
  });
  bootUpperGeo.translate(0, 0, -0.031);
  bootUpperGeo.rotateY(-Math.PI / 2);
  bootUpperGeo.computeVertexNormals();

  // Sleek outsole plate underneath boot
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.062, 0.0);
  soleShape.lineTo(0.155, 0.0);
  soleShape.quadraticCurveTo(0.174, 0.005, 0.168, 0.016);
  soleShape.lineTo(-0.058, 0.016);
  soleShape.closePath();

  const bootSoleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 6,
  });
  bootSoleGeo.translate(0, 0, -0.034);
  bootSoleGeo.rotateY(-Math.PI / 2);
  bootSoleGeo.computeVertexNormals();

  const neckGeo = new THREE.CylinderGeometry(0.064, 0.078, 0.125, 12);
  const headGeo = new THREE.LatheGeometry(
    toVec2(buildSculptedHeadProfile()),
    20
  );
  headGeo.computeVertexNormals();

  const noseGeo = new THREE.CapsuleGeometry(0.01, 0.022, 4, 8);
  const earGeo = new THREE.SphereGeometry(0.025, 8, 8);

  const shoulderCapGeo = new THREE.SphereGeometry(0.076, 12, 10);
  const sleeveGeo = new THREE.LatheGeometry(toVec2(buildSleeveProfile()), 12);
  sleeveGeo.computeVertexNormals();
  const sleeveTrimGeo = new THREE.TorusGeometry(0.061, 0.008, 6, 14);
  const captainBandGeo = new THREE.CylinderGeometry(0.074, 0.071, 0.055, 12);
  const elbowCapGeo = new THREE.SphereGeometry(0.051, 10, 10);
  const forearmGeo = new THREE.LatheGeometry(toVec2(buildForearmProfile()), 12);
  forearmGeo.computeVertexNormals();

  const palmGeo = new THREE.SphereGeometry(0.038, 10, 8);
  const thumbGeo = new THREE.CapsuleGeometry(0.011, 0.022, 4, 6);

  const gloveCuffGeo = new THREE.CylinderGeometry(0.044, 0.04, 0.052, 10);
  const gloveMittGeo = new THREE.CapsuleGeometry(0.046, 0.062, 6, 10);
  const gloveThumbGeo = new THREE.CapsuleGeometry(0.019, 0.038, 4, 8);

  const shadowDiscGeo = new THREE.PlaneGeometry(1.15, 1.15);

  cachedGeometries = {
    torsoGeo,
    collarGeo,
    pelvisDomeGeo,
    hipCapGeo,
    shortsThighGeo,
    shortsStripeGeo,
    lowerThighGeo,
    kneeCapGeo,
    sockTurnoverGeo,
    calfSockGeo,
    bootUpperGeo,
    bootSoleGeo,
    neckGeo,
    headGeo,
    noseGeo,
    earGeo,
    shoulderCapGeo,
    sleeveGeo,
    sleeveTrimGeo,
    captainBandGeo,
    elbowCapGeo,
    forearmGeo,
    palmGeo,
    thumbGeo,
    gloveCuffGeo,
    gloveMittGeo,
    gloveThumbGeo,
    shadowDiscGeo,
  };
  return cachedGeometries;
}

function buildSculptedHairVariants(
  hairMat: THREE.MeshStandardMaterial
): Record<string, THREE.Object3D> {
  // Base close cranial dome covering crown & back while keeping forehead/face open
  const makeCap = (radius: number, tiltX = -0.36) => {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(
        radius,
        16,
        12,
        0,
        Math.PI * 2,
        0,
        Math.PI * 0.52
      ),
      hairMat
    );
    cap.scale.set(0.92, 1.0, 1.03);
    cap.position.set(0, 0.204, -0.014);
    cap.rotation.x = tiltX;
    return cap;
  };

  // 1. SHORT (Short Crop)
  const shortGroup = new THREE.Group();
  shortGroup.add(makeCap(0.145, -0.34));
  const shortFringe = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 12, 8),
    hairMat
  );
  shortFringe.scale.set(1.02, 0.42, 0.72);
  shortFringe.position.set(0, 0.298, 0.042);
  shortGroup.add(shortFringe);

  // 2. SWEPT (Swept Side / Undercut Fade)
  const sweptGroup = new THREE.Group();
  sweptGroup.add(makeCap(0.144, -0.36));
  const quiff = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.058, 0.095, 6, 10),
    hairMat
  );
  quiff.rotation.set(1.18, 0.28, 0.35);
  quiff.scale.set(1.05, 1.0, 0.72);
  quiff.position.set(0.016, 0.316, 0.036);
  sweptGroup.add(quiff);
  sweptGroup.visible = false;

  // 3. BUZZ (Ultra-close shaved fade)
  const buzzGroup = new THREE.Group();
  buzzGroup.add(makeCap(0.142, -0.34));
  buzzGroup.visible = false;

  // 4. AFRO / CURLY_TOP (Organic multi-lobe curl cluster, not a single giant bowling ball)
  const afroGroup = new THREE.Group();
  afroGroup.add(makeCap(0.15, -0.3));
  const curlOffsets: [number, number, number, number][] = [
    [0, 0.325, 0.01, 0.088],
    [-0.072, 0.305, -0.01, 0.078],
    [0.072, 0.305, -0.01, 0.078],
    [-0.055, 0.285, 0.058, 0.068],
    [0.055, 0.285, 0.058, 0.068],
    [0, 0.3, 0.072, 0.07],
    [-0.068, 0.265, -0.078, 0.08],
    [0.068, 0.265, -0.078, 0.08],
    [0, 0.268, -0.096, 0.085],
  ];
  curlOffsets.forEach(([x, y, z, r]) => {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), hairMat);
    lobe.position.set(x, y, z);
    afroGroup.add(lobe);
  });
  afroGroup.visible = false;

  // 5. MOHAWK (Sculpted curved ridge of tapered cones/capsules, zero boxes!)
  const mohawkGroup = new THREE.Group();
  mohawkGroup.add(makeCap(0.141, -0.35));
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const angle = -0.35 + t * 1.45;
    const fin = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, 0.092 - Math.abs(t - 0.4) * 0.028, 8),
      hairMat
    );
    fin.scale.set(0.65, 1, 1.35);
    fin.position.set(
      0,
      0.215 + Math.cos(angle) * 0.148,
      Math.sin(angle) * -0.145 + 0.035
    );
    fin.rotation.x = -angle * 0.85;
    mohawkGroup.add(fin);
  }
  mohawkGroup.visible = false;

  // 6. SPIKY
  const spikyGroup = new THREE.Group();
  spikyGroup.add(makeCap(0.143, -0.34));
  const spikeCoords: [number, number, number, number, number][] = [
    [0, 0.345, 0.05, 0.32, 0],
    [-0.05, 0.332, 0.03, 0.25, 0.3],
    [0.05, 0.332, 0.03, 0.25, -0.3],
    [0, 0.342, -0.02, -0.1, 0],
    [-0.052, 0.325, -0.04, -0.15, 0.32],
    [0.052, 0.325, -0.04, -0.15, -0.32],
    [0, 0.315, -0.085, -0.45, 0],
  ];
  spikeCoords.forEach(([x, y, z, rx, rz]) => {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.082, 7), hairMat);
    sp.position.set(x, y, z);
    sp.rotation.set(rx, 0, rz);
    spikyGroup.add(sp);
  });
  spikyGroup.visible = false;

  // 7. TOP_KNOT (Pulled-back cap + sculpted tied bun)
  const topKnotGroup = new THREE.Group();
  topKnotGroup.add(makeCap(0.144, -0.35));
  const bun = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 12, 10),
    hairMat
  );
  bun.scale.set(0.92, 0.92, 1.15);
  bun.position.set(0, 0.288, -0.125);
  topKnotGroup.add(bun);
  topKnotGroup.visible = false;

  // 8. LONG_WAVY (Contoured top + layered flowing side/back wave locks, no cylinder bucket!)
  const longWavyGroup = new THREE.Group();
  longWavyGroup.add(makeCap(0.146, -0.34));
  const lockSpecs: [number, number, number, number, number][] = [
    [-0.095, 0.185, -0.05, 0.14, 0.2],
    [0.095, 0.185, -0.05, 0.14, -0.2],
    [-0.068, 0.165, -0.105, 0.12, 0.12],
    [0.068, 0.165, -0.105, 0.12, -0.12],
    [0, 0.16, -0.118, 0.08, 0],
  ];
  lockSpecs.forEach(([x, y, z, rx, rz]) => {
    const lock = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.044, 0.12, 6, 8),
      hairMat
    );
    lock.position.set(x, y, z);
    lock.rotation.set(rx, 0, rz);
    longWavyGroup.add(lock);
  });
  longWavyGroup.visible = false;

  return {
    SHORT: shortGroup,
    SWEPT: sweptGroup,
    BUZZ: buzzGroup,
    AFRO: afroGroup,
    MOHAWK: mohawkGroup,
    SPIKY: spikyGroup,
    TOP_KNOT: topKnotGroup,
    LONG_WAVY: longWavyGroup,
  };
}

let sharedDefaultFaceTex: THREE.CanvasTexture | null = null;
let sharedBootSoleMat: THREE.MeshStandardMaterial | null = null;
let sharedGloveMat: THREE.MeshStandardMaterial | null = null;

function getSharedDefaultFaceTexture(): THREE.CanvasTexture | null {
  if (!sharedDefaultFaceTex) {
    sharedDefaultFaceTex = makePlayerFaceTexture({
      skinTone: '#ECC2A7',
      skinShadow: '#C99577',
      hairColor: '#18181B',
      eyeColor: '#3B2416',
      facialHair: 'NONE',
      eyebrowWeight: 2,
      smileCurve: 0.2,
    });
  }
  return sharedDefaultFaceTex;
}

/**
 * Builds a realistic, athletic articulated 3D footballer rig with sculpted Lathe anatomy,
 * seamless joint spheres, ExtrudeGeometry boots, rounded GK gloves, and UV-mapped facial features.
 * Pass `skipGlbUpgrade = true` for sideline LOD characters (bench subs, warm-up players, managers, linesmen)
 * to keep them on the ultra-fast procedural rig without 73-bone SkinnedMesh overhead.
 */
export function createArticulatedFootballerRig(
  jerseyColorHex: string,
  shortsColorHex: string,
  isReferee = false,
  sharedShadowTex?: THREE.CanvasTexture,
  skipGlbUpgrade = false
): ArticulatedRig {
  const geo = getSharedRigGeometries();
  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.92;
  root.add(pelvis);

  const castBodyShadow = !skipGlbUpgrade;

  const jerseyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(jerseyColorHex),
    roughness: 0.72,
    metalness: 0.04,
  });
  const shortsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(shortsColorHex),
    roughness: 0.74,
    metalness: 0.03,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(isReferee ? '#facc15' : shortsColorHex),
    roughness: 0.62,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xecc2a7,
    roughness: 0.52,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.78,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: isReferee ? 0x090d16 : 0xf8fafc,
    roughness: 0.28,
    metalness: 0.14,
  });
  if (!sharedBootSoleMat) {
    sharedBootSoleMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.68,
      metalness: 0.1,
    });
  }
  if (!sharedGloveMat) {
    sharedGloveMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.34,
      metalness: 0.06,
    });
  }
  const bootSoleMat = sharedBootSoleMat;
  const gloveMat = sharedGloveMat;

  const torsoMat = new THREE.MeshStandardMaterial({
    color: isReferee || skipGlbUpgrade
      ? new THREE.Color(jerseyColorHex)
      : new THREE.Color(0xffffff),
    map: null,
    roughness: 0.7,
    metalness: 0.04,
  });

  const headMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xffffff),
    map: getSharedDefaultFaceTexture(),
    roughness: 0.54,
    metalness: 0.02,
  });

  // 1. Sculpted Athletic Torso (Lathe rotated +PI/2 so back=u0.25, front=u0.75 seam-free)
  const torso = new THREE.Mesh(geo.torsoGeo, torsoMat);
  torso.rotation.y = Math.PI * 0.5;
  torso.scale.set(0.66, 1, 1.08);
  torso.position.y = 0.01;
  torso.castShadow = castBodyShadow;
  pelvis.add(torso);

  // Contoured Collar Trim
  const collar = new THREE.Mesh(geo.collarGeo, accentMat);
  collar.rotation.x = Math.PI / 2 + 0.15;
  collar.scale.set(1.06, 0.78, 1);
  collar.position.set(0, 0.565, 0.012);
  pelvis.add(collar);

  // 2. Sculpted Pelvis / Hip Dome (seamless blend between torso & thighs)
  const pelvisDome = new THREE.Mesh(geo.pelvisDomeGeo, shortsMat);
  pelvisDome.scale.set(1.04, 0.74, 0.7);
  pelvisDome.position.y = -0.02;
  pelvisDome.castShadow = castBodyShadow;
  pelvis.add(pelvisDome);

  // 3. Neck + Sculpted Head + 3D Nose + Ears + Multi-Variant Hair
  pelvis.rotation.order = 'YXZ';
  const headGroup = new THREE.Group();
  headGroup.rotation.order = 'YXZ';
  headGroup.position.set(0, 0.575, 0.005);
  pelvis.add(headGroup);

  const neckMesh = new THREE.Mesh(geo.neckGeo, skinMat);
  neckMesh.position.y = 0.04;
  headGroup.add(neckMesh);

  const headMesh = new THREE.Mesh(geo.headGeo, headMat);
  headMesh.rotation.y = Math.PI; // u=0.5 faces +Z directly!
  headMesh.scale.set(0.9, 1.0, 1.02);
  headMesh.position.y = 0.0;
  headMesh.castShadow = castBodyShadow;
  headGroup.add(headMesh);

  // Soft 3D sculpted nose (tapered capsule, no boxy brick!)
  const noseMesh = new THREE.Mesh(geo.noseGeo, skinMat);
  noseMesh.position.set(0, 0.184, 0.138);
  noseMesh.rotation.x = -0.24;
  headGroup.add(noseMesh);

  // Left & Right Sculpted Ears
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(geo.earGeo, skinMat);
    ear.scale.set(0.42, 1.1, 0.76);
    ear.position.set(side * 0.124, 0.194, -0.006);
    headGroup.add(ear);
  });

  const hairVariants = buildSculptedHairVariants(hairMat);
  Object.values(hairVariants).forEach((v) => headGroup.add(v));

  // 4. Articulated Muscle-Tapered Arms + Joint Caps + Sculpted Hands / GK Gloves
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.242, 0.47, 0);
    pelvis.add(shoulder);

    const shoulderCap = new THREE.Mesh(geo.shoulderCapGeo, jerseyMat);
    shoulderCap.scale.set(1.02, 1.06, 0.96);
    shoulder.add(shoulderCap);

    const sleeve = new THREE.Mesh(geo.sleeveGeo, jerseyMat);
    sleeve.castShadow = castBodyShadow;
    shoulder.add(sleeve);

    const sleeveTrim = new THREE.Mesh(geo.sleeveTrimGeo, accentMat);
    sleeveTrim.rotation.x = Math.PI / 2;
    sleeveTrim.position.y = -0.215;
    shoulder.add(sleeveTrim);

    let captainBand: THREE.Mesh | null = null;
    if (side === 1) {
      captainBand = new THREE.Mesh(
        geo.captainBandGeo,
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      captainBand.position.y = -0.155;
      captainBand.visible = false;
      shoulder.add(captainBand);
    }

    const elbow = new THREE.Group();
    elbow.position.y = -0.245;
    shoulder.add(elbow);

    const elbowCap = new THREE.Mesh(geo.elbowCapGeo, skinMat);
    elbow.add(elbowCap);

    const forearm = new THREE.Mesh(geo.forearmGeo, skinMat);
    forearm.castShadow = false;
    elbow.add(forearm);

    // Sculpted palm + thumb
    const handGroup = new THREE.Group();
    handGroup.position.y = -0.255;
    elbow.add(handGroup);

    const palm = new THREE.Mesh(geo.palmGeo, skinMat);
    palm.scale.set(0.58, 1.15, 0.88);
    handGroup.add(palm);

    const thumb = new THREE.Mesh(geo.thumbGeo, skinMat);
    thumb.position.set(-side * 0.016, 0.006, 0.025);
    thumb.rotation.set(0.45, 0, -side * 0.4);
    handGroup.add(thumb);

    // Contoured Multi-Part Padded 3D Goalkeeper Glove
    const gloveGroup = new THREE.Group();
    gloveGroup.position.set(0, -0.245, 0.01);
    gloveGroup.visible = false;

    const cuff = new THREE.Mesh(geo.gloveCuffGeo, accentMat);
    cuff.position.y = 0.04;
    gloveGroup.add(cuff);

    const mitt = new THREE.Mesh(geo.gloveMittGeo, gloveMat);
    mitt.scale.set(0.68, 1.04, 1.05);
    mitt.position.y = -0.018;
    gloveGroup.add(mitt);

    const gThumb = new THREE.Mesh(geo.gloveThumbGeo, gloveMat);
    gThumb.position.set(-side * 0.022, 0.005, 0.044);
    gThumb.rotation.set(0.55, 0, -side * 0.45);
    gloveGroup.add(gThumb);

    elbow.add(gloveGroup);

    return { shoulder, elbow, captainBand, glove: gloveGroup };
  };

  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);

  // 5. Articulated Legs: Hip Cap -> Shorts Cuff -> Thigh -> Knee Cap -> Sock Turnover -> Calf Sock -> Sculpted Cleat
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.114, -0.1, 0);
    pelvis.add(hip);

    const hipCap = new THREE.Mesh(geo.hipCapGeo, shortsMat);
    hip.add(hipCap);

    const shortsLeg = new THREE.Mesh(geo.shortsThighGeo, shortsMat);
    shortsLeg.castShadow = castBodyShadow;
    hip.add(shortsLeg);

    const shortsStripe = new THREE.Mesh(geo.shortsStripeGeo, accentMat);
    shortsStripe.position.set(side * 0.092, -0.13, 0);
    hip.add(shortsStripe);

    const lowerThigh = new THREE.Mesh(geo.lowerThighGeo, skinMat);
    lowerThigh.position.y = -0.31;
    hip.add(lowerThigh);

    const knee = new THREE.Group();
    knee.position.y = -0.38;
    hip.add(knee);

    const kneeCap = new THREE.Mesh(geo.kneeCapGeo, skinMat);
    kneeCap.scale.set(0.95, 1.05, 1.0);
    knee.add(kneeCap);

    const sockTop = new THREE.Mesh(geo.sockTurnoverGeo, accentMat);
    sockTop.position.y = -0.055;
    knee.add(sockTop);

    const shin = new THREE.Mesh(geo.calfSockGeo, jerseyMat);
    shin.castShadow = false;
    knee.add(shin);

    // Sculpted Football Cleat (ExtrudeGeometry upper + soleplate, bottom at y = -0.440 -> world y = 0.0)
    const bootUpper = new THREE.Mesh(geo.bootUpperGeo, bootMat);
    bootUpper.position.set(0, -0.428, 0.0);
    bootUpper.castShadow = false;
    knee.add(bootUpper);

    const bootSole = new THREE.Mesh(geo.bootSoleGeo, bootSoleMat);
    bootSole.position.set(0, -0.44, 0.0);
    knee.add(bootSole);

    return { hip, knee };
  };

  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  // Soft Radial Gradient Contact Shadow Disc
  const shadowDisc = new THREE.Mesh(
    geo.shadowDiscGeo,
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex || null,
      color: sharedShadowTex ? 0xffffff : 0x000000,
      transparent: true,
      opacity: sharedShadowTex ? 0.82 : 0.32,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  const proceduralParts: THREE.Object3D[] = [
    torso,
    collar,
    pelvisDome,
    headGroup,
    leftArm.shoulder,
    rightArm.shoulder,
    leftLeg.hip,
    rightLeg.hip,
  ];

  const rig: ArticulatedRig = {
    root,
    pelvis,
    torso,
    torsoMat,
    jerseyMat,
    shortsMat,
    accentMat,
    bootMat,
    headGroup,
    headMesh,
    headMat,
    hairVariants,
    skinMat,
    hairMat,
    captainBand: leftArm.captainBand!,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    leftGlove: leftArm.glove,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightGlove: rightArm.glove,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    shadowDisc,
    proceduralParts,
    skipGlbUpgrade,
    assignedPlayerId: '',
    assignedNumber: -1,
    assignedName: '',
    assignedKitSig: '',
    assignedFaceSig: '',
    initialized: false,
    smoothX: 0,
    smoothZ: 0,
    smoothYaw: 0,
    smoothPelvisY: 0.92,
    smoothGroundPitch: 0,
    smoothGroundRoll: 0,
    smoothTorsoPitch: 0,
    smoothTorsoRoll: 0,
    smoothTorsoYawOffset: 0,
    smoothHeadPitch: 0,
    smoothHeadYaw: 0,
    smoothLSPitch: 0,
    smoothLSRoll: 0,
    smoothLElbow: 0,
    smoothRSPitch: 0,
    smoothRSRoll: 0,
    smoothRElbow: 0,
    smoothLHPitch: 0,
    smoothLHRoll: 0,
    smoothLKnee: 0,
    smoothRHPitch: 0,
    smoothRHRoll: 0,
    smoothRKnee: 0,
    animPhase: 0,
    prevRawX: 0,
    prevRawZ: 0,
    smoothSpeed: 0,
  };

  if (!skipGlbUpgrade) {
    if (cachedAvatarGlbTemplate) {
      upgradeRigWithAvatarGlb(rig);
    } else {
      pendingRigsForGlbUpgrade.add(rig);
      preloadPlayerAvatarGlbTemplate();
    }
  }

  return rig;
}

const AVATAR_GLB_URL = '/models/player_avatar.glb';
let cachedAvatarGlbTemplate: THREE.Object3D | null = null;
let avatarGlbLoadingPromise: Promise<THREE.Object3D | null> | null = null;
const pendingRigsForGlbUpgrade = new Set<ArticulatedRig>();
let sharedOutfitTopNormalMap: THREE.Texture | null = null;
let sharedOutfitTopRoughnessMap: THREE.Texture | null = null;
let sharedOutfitTopAoMap: THREE.Texture | null = null;

/**
 * Re-projects `outfit_top` torso UVs cylindrically around the chest/back so
 * `makeWrappedJerseyTexture` (back name & number at u=0.25, front crest & sponsor at u=0.75)
 * maps cleanly without mirroring, while preserving the original GLB UVs in `uv1`
 * for the GLB's native 1024x1024 cloth normalMap, roughnessMap, and fabric aoMap.
 */
export function prepareAvatarOutfitTopGeometry(geo: THREE.BufferGeometry) {
  const posAttr = geo.getAttribute('position');
  const uvAttr = geo.getAttribute('uv');
  if (!posAttr || !uvAttr) return;

  // Preserve original GLB UVs in uv1 (channel 1) so normalMap, roughnessMap, and aoMap align 1:1
  if (!geo.getAttribute('uv1')) {
    geo.setAttribute('uv1', uvAttr.clone());
  }

  // 1. Remove floating breast-pocket patch triangles (UVs in u > 0.54, v > 0.75 on front chest z > 0.05)
  const indexAttr = geo.getIndex();
  if (indexAttr) {
    const pocketVerts = new Set<number>();
    for (let i = 0; i < posAttr.count; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      const z = posAttr.getZ(i);
      if (u > 0.54 && v > 0.75 && z > 0.05) {
        pocketVerts.add(i);
      }
    }
    if (pocketVerts.size > 0) {
      const oldIdx = indexAttr.array;
      const newIdx: number[] = [];
      for (let t = 0; t < oldIdx.length; t += 3) {
        const a = oldIdx[t];
        const b = oldIdx[t + 1];
        const c = oldIdx[t + 2];
        if (!pocketVerts.has(a) && !pocketVerts.has(b) && !pocketVerts.has(c)) {
          newIdx.push(a, b, c);
        }
      }
      geo.setIndex(newIdx);
    }
  }

  // 2. Cylindrical UV projection matching Lathe torso (u=0.25 exact back, u=0.75 exact front chest)
  const minY = 0.93;
  const maxY = 1.525;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);

    if (Math.abs(x) <= 0.175) {
      const angle = Math.atan2(z, x);
      const u = ((-angle / (Math.PI * 2)) + 1) % 1;
      const v = Math.max(0.02, Math.min(0.98, (y - minY) / (maxY - minY)));
      uvAttr.setXY(i, u, v);
    } else {
      // Sleeves sample clean primary kit zone avoiding front/back text & badges
      const v = Math.max(0.15, Math.min(0.85, (y - minY) / (maxY - minY)));
      uvAttr.setXY(i, 0.03, v);
    }
  }
  uvAttr.needsUpdate = true;
}

/**
 * Calibrates a gentle multiplicative tint for `AvatarHead` and `AvatarBody` so their
 * photorealistic 1024x1024 MetaPerson textures (`map`) remain sharp and natural across skin tones.
 */
export function computeGlbSkinTintColor(
  skinColorInput: THREE.Color | string | number
): THREE.Color {
  const target = new THREE.Color(skinColorInput);
  // Base MetaPerson skin albedo averages ~ (#ecc2a7); normalize against it and blend with white
  const baseR = 0.925;
  const baseG = 0.761;
  const baseB = 0.655;
  const r = Math.min(1.0, Math.max(0.45, (target.r / baseR) * 0.65 + 0.35));
  const g = Math.min(1.0, Math.max(0.42, (target.g / baseG) * 0.65 + 0.35));
  const b = Math.min(1.0, Math.max(0.38, (target.b / baseB) * 0.65 + 0.35));
  return new THREE.Color(r, g, b);
}

export function getCachedPlayerAvatarGlbTemplate(): THREE.Object3D | null {
  return cachedAvatarGlbTemplate;
}

export function preloadPlayerAvatarGlbTemplate(): Promise<THREE.Object3D | null> {
  if (cachedAvatarGlbTemplate) {
    return Promise.resolve(cachedAvatarGlbTemplate);
  }
  if (avatarGlbLoadingPromise) {
    return avatarGlbLoadingPromise;
  }
  // Skip network loading in headless Node unit tests where window/document fetch is absent
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  avatarGlbLoadingPromise = new Promise((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      AVATAR_GLB_URL,
      (gltf) => {
        const template = gltf.scene;
        template.updateMatrixWorld(true);
        template.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh && mesh.name === 'outfit_top' && mesh.geometry) {
            mesh.geometry = mesh.geometry.clone();
            prepareAvatarOutfitTopGeometry(mesh.geometry);
          }
        });
        cachedAvatarGlbTemplate = template;
        pendingRigsForGlbUpgrade.forEach((rig) => {
          upgradeRigWithAvatarGlb(rig);
        });
        pendingRigsForGlbUpgrade.clear();
        resolve(template);
      },
      undefined,
      () => {
        // Graceful fallback to procedural Lathe rig if GLB fails to load
        resolve(null);
      }
    );
  });

  return avatarGlbLoadingPromise;
}

// Eagerly start loading `/models/player_avatar.glb` on module import in the browser
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  preloadPlayerAvatarGlbTemplate();
}

function buildBoneCache(bone: THREE.Object3D): GlbBoneCache {
  const parentWQ = new THREE.Quaternion();
  if (bone.parent) {
    bone.parent.getWorldQuaternion(parentWQ);
  }
  const boneWQ = new THREE.Quaternion();
  bone.getWorldQuaternion(boneWQ);
  return {
    bone,
    restQuat: bone.quaternion.clone(),
    parentRestInvWQ: parentWQ.invert(),
    boneRestWQ: boneWQ,
  };
}

/**
 * Upgrades an `ArticulatedRig` instance in-place with a cloned `SkinnedMesh` human avatar
 * from `player_avatar.glb`, preserving its photorealistic MetaPerson face, hair, skin,
 * and shoe textures + 51 ARKit facial morph targets while wiring dynamic kit colors and props.
 */
export function upgradeRigWithAvatarGlb(
  rig: ArticulatedRig,
  templateOverride?: THREE.Object3D
): boolean {
  const template = templateOverride || cachedAvatarGlbTemplate;
  if (!template || rig.glbBones) return false;

  const avatarRoot = SkeletonUtils.clone(template);
  // Save current root transform before computing rest-pose world quaternions
  const savedRootPos = rig.root.position.clone();
  const savedRootScale = rig.root.scale.clone();
  rig.root.position.set(0, 0, 0);
  rig.root.scale.set(1, 1, 1);
  avatarRoot.position.set(0, 0, 0);
  avatarRoot.rotation.set(0, 0, 0);
  avatarRoot.scale.set(1, 1, 1);
  avatarRoot.updateMatrixWorld(true);

  const byName: Record<string, THREE.Object3D> = {};
  avatarRoot.traverse((node) => {
    if (node.name) {
      byName[node.name] = node;
    }
  });

  const hips = byName.Hips;
  const spine = byName.Spine;
  const spine1 = byName.Spine1;
  const spine2 = byName.Spine2;
  const neck = byName.Neck;
  const head = byName.Head;
  const leftShoulderBone = byName.LeftShoulder;
  const rightShoulderBone = byName.RightShoulder;
  const leftArm = byName.LeftArm;
  const leftForeArm = byName.LeftForeArm;
  const leftHandBone = byName.LeftHand;
  const rightArm = byName.RightArm;
  const rightForeArm = byName.RightForeArm;
  const rightHandBone = byName.RightHand;
  const leftUpLeg = byName.LeftUpLeg;
  const leftLeg = byName.LeftLeg;
  const leftFootBone = byName.LeftFoot;
  const rightUpLeg = byName.RightUpLeg;
  const rightLeg = byName.RightLeg;
  const rightFootBone = byName.RightFoot;

  if (
    !hips ||
    !spine ||
    !head ||
    !leftArm ||
    !leftForeArm ||
    !rightArm ||
    !rightForeArm ||
    !leftUpLeg ||
    !leftLeg ||
    !rightUpLeg ||
    !rightLeg
  ) {
    rig.root.position.copy(savedRootPos);
    rig.root.scale.copy(savedRootScale);
    return false;
  }

  hips.rotation.order = 'YXZ';

  const collectBones = (names: string[]): GlbBoneCache[] => {
    const out: GlbBoneCache[] = [];
    for (let i = 0; i < names.length; i++) {
      const node = byName[names[i]];
      if (node) out.push(buildBoneCache(node));
    }
    return out;
  };

  const leftFingerNames = [
    'LeftHandIndex1', 'LeftHandIndex2', 'LeftHandIndex3',
    'LeftHandMiddle1', 'LeftHandMiddle2', 'LeftHandMiddle3',
    'LeftHandRing1', 'LeftHandRing2', 'LeftHandRing3',
    'LeftHandPinky1', 'LeftHandPinky2', 'LeftHandPinky3',
  ];
  const rightFingerNames = [
    'RightHandIndex1', 'RightHandIndex2', 'RightHandIndex3',
    'RightHandMiddle1', 'RightHandMiddle2', 'RightHandMiddle3',
    'RightHandRing1', 'RightHandRing2', 'RightHandRing3',
    'RightHandPinky1', 'RightHandPinky2', 'RightHandPinky3',
  ];

  const glbBones: GlbSkinnedBindData = {
    hips,
    spine: buildBoneCache(spine),
    spine1: spine1 ? buildBoneCache(spine1) : undefined,
    spine2: spine2 ? buildBoneCache(spine2) : undefined,
    neck: neck ? buildBoneCache(neck) : undefined,
    head: buildBoneCache(head),
    leftShoulder: leftShoulderBone ? buildBoneCache(leftShoulderBone) : undefined,
    rightShoulder: rightShoulderBone ? buildBoneCache(rightShoulderBone) : undefined,
    leftArm: buildBoneCache(leftArm),
    leftForeArm: buildBoneCache(leftForeArm),
    leftHand: leftHandBone ? buildBoneCache(leftHandBone) : undefined,
    rightArm: buildBoneCache(rightArm),
    rightForeArm: buildBoneCache(rightForeArm),
    rightHand: rightHandBone ? buildBoneCache(rightHandBone) : undefined,
    leftUpLeg: buildBoneCache(leftUpLeg),
    leftLeg: buildBoneCache(leftLeg),
    leftFoot: leftFootBone ? buildBoneCache(leftFootBone) : undefined,
    leftToeBase: byName.LeftToeBase ? buildBoneCache(byName.LeftToeBase) : undefined,
    rightUpLeg: buildBoneCache(rightUpLeg),
    rightLeg: buildBoneCache(rightLeg),
    rightFoot: rightFootBone ? buildBoneCache(rightFootBone) : undefined,
    rightToeBase: byName.RightToeBase ? buildBoneCache(byName.RightToeBase) : undefined,
    leftFingers: collectBones(leftFingerNames),
    rightFingers: collectBones(rightFingerNames),
    leftThumbs: collectBones(['LeftHandThumb1', 'LeftHandThumb2', 'LeftHandThumb3']),
    rightThumbs: collectBones(['RightHandThumb1', 'RightHandThumb2', 'RightHandThumb3']),
  };

  const morphMeshes: THREE.Mesh[] = [];
  const microFacialMeshes: THREE.Object3D[] = [];
  const skinTint = computeGlbSkinTintColor(rig.skinMat.color);

  // Bind PBR materials onto the SkinnedMeshes while sharing channel-1 PBR maps across all rigs (zero redundant 1024x1024 texture clones!)
  avatarRoot.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;

    const isMicroFacialMesh =
      mesh.name === 'AvatarLeftCornea' ||
      mesh.name === 'AvatarRightCornea' ||
      mesh.name === 'AvatarEyelashes' ||
      mesh.name === 'AvatarTeethLower' ||
      mesh.name === 'AvatarTeethUpper';
    const isEyeBallMesh =
      mesh.name === 'AvatarLeftEye' ||
      mesh.name === 'AvatarRightEye';
    const isPrimarySilhouette =
      mesh.name === 'outfit_top' ||
      mesh.name === 'outfit_bottom' ||
      mesh.name === 'AvatarBody' ||
      mesh.name === 'AvatarHead';

    // Only primary body silhouette casts shadows (saves ~70% of ShadowMap SkinnedMesh draw calls)
    mesh.castShadow = isPrimarySilhouette;
    mesh.receiveShadow = !isMicroFacialMesh && !isEyeBallMesh;
    mesh.frustumCulled = false;

    if (isMicroFacialMesh) {
      microFacialMeshes.push(mesh);
    }

    if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
      morphMeshes.push(mesh);
    }

    const oldMat = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (mesh.name === 'outfit_top') {
      if (oldMat?.normalMap) {
        if (!sharedOutfitTopNormalMap) {
          sharedOutfitTopNormalMap = oldMat.normalMap.clone();
          sharedOutfitTopNormalMap.channel = 1;
          sharedOutfitTopNormalMap.needsUpdate = true;
        }
        rig.torsoMat.normalMap = sharedOutfitTopNormalMap;
        rig.torsoMat.normalScale.set(0.65, 0.65);
      }
      if (oldMat?.roughnessMap) {
        if (!sharedOutfitTopRoughnessMap) {
          sharedOutfitTopRoughnessMap = oldMat.roughnessMap.clone();
          sharedOutfitTopRoughnessMap.channel = 1;
          sharedOutfitTopRoughnessMap.needsUpdate = true;
        }
        rig.torsoMat.roughnessMap = sharedOutfitTopRoughnessMap;
      }
      if (oldMat?.map) {
        if (!sharedOutfitTopAoMap) {
          sharedOutfitTopAoMap = oldMat.map.clone();
          sharedOutfitTopAoMap.channel = 1;
          sharedOutfitTopAoMap.needsUpdate = true;
        }
        rig.torsoMat.aoMap = sharedOutfitTopAoMap;
        rig.torsoMat.aoMapIntensity = 0.55;
      }
      rig.torsoMat.needsUpdate = true;
      mesh.material = rig.torsoMat;
    } else if (mesh.name === 'outfit_bottom') {
      if (oldMat?.normalMap) {
        rig.shortsMat.normalMap = oldMat.normalMap;
        rig.shortsMat.normalScale.set(0.6, 0.6);
      }
      if (oldMat?.roughnessMap) {
        rig.shortsMat.roughnessMap = oldMat.roughnessMap;
      }
      rig.shortsMat.needsUpdate = true;
      mesh.material = rig.shortsMat;
    } else if (mesh.name === 'outfit_shoes') {
      if (oldMat && typeof oldMat.clone === 'function') {
        const shoesMat = oldMat.clone();
        shoesMat.color.copy(rig.bootMat.color);
        mesh.material = shoesMat;
        rig.glbShoesMat = shoesMat;
      } else {
        mesh.material = rig.bootMat;
      }
    } else if (mesh.name === 'AvatarHead') {
      if (oldMat && typeof oldMat.clone === 'function') {
        const headMat = oldMat.clone();
        headMat.color.copy(skinTint);
        mesh.material = headMat;
        rig.glbHeadMat = headMat;
      }
    } else if (mesh.name === 'AvatarBody') {
      if (oldMat && typeof oldMat.clone === 'function') {
        const bodyMat = oldMat.clone();
        bodyMat.color.copy(skinTint);
        mesh.material = bodyMat;
        rig.glbBodyMat = bodyMat;
      }
    } else if (
      mesh.name === 'AvatarLeftCornea' ||
      mesh.name === 'AvatarRightCornea' ||
      mesh.name === 'AvatarEyelashes'
    ) {
      if (oldMat) {
        oldMat.depthWrite = false;
      }
    }
  });

  // Hide procedural Lathe body parts & procedural geometric hair by default so pure MetaPerson GLB is shown
  if (rig.proceduralParts) {
    rig.proceduralParts.forEach((part) => {
      part.visible = false;
    });
  }
  Object.values(rig.hairVariants).forEach((variant) => {
    variant.visible = false;
  });

  // Create a dedicated hair/headband/beard anchor on the GLB Head bone for custom 3D hairstyles & accessories
  const glbHairAnchor = new THREE.Group();
  glbHairAnchor.position.set(0, -0.105, 0.014);
  glbHairAnchor.scale.set(0.75, 0.77, 0.77);
  Object.values(rig.hairVariants).forEach((variant) => {
    glbHairAnchor.add(variant);
  });

  const glbHeadbandMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.142, 0.013, 8, 24),
    rig.accentMat
  );
  glbHeadbandMesh.rotation.x = Math.PI / 2 - 0.08;
  glbHeadbandMesh.position.set(0, 0.258, 0.004);
  glbHeadbandMesh.visible = false;
  glbHairAnchor.add(glbHeadbandMesh);

  const glbBeardMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.52),
    rig.hairMat
  );
  glbBeardMesh.position.set(0, 0.165, 0.036);
  glbBeardMesh.scale.set(0.95, 0.92, 0.95);
  glbBeardMesh.visible = false;
  glbHairAnchor.add(glbBeardMesh);

  head.add(glbHairAnchor);
  rig.glbHairAnchor = glbHairAnchor;
  rig.glbHeadbandMesh = glbHeadbandMesh;
  rig.glbBeardMesh = glbBeardMesh;

  // Re-parent Captain Armband onto LeftArm bone (+Y points from shoulder toward elbow)
  leftArm.add(rig.captainBand);
  rig.captainBand.position.set(0, 0.14, 0);
  rig.captainBand.scale.set(0.84, 1.0, 0.84);

  // Re-parent Goalkeeper Gloves onto LeftHand / RightHand (or ForeArm tips)
  const leftHand = byName.LeftHand || leftForeArm;
  const rightHand = byName.RightHand || rightForeArm;
  leftHand.add(rig.leftGlove);
  rig.leftGlove.position.set(0, 0.04, 0.005);
  rig.leftGlove.rotation.set(Math.PI, 0, 0);
  rig.leftGlove.scale.setScalar(1.08);

  rightHand.add(rig.rightGlove);
  rig.rightGlove.position.set(0, 0.04, 0.005);
  rig.rightGlove.rotation.set(Math.PI, 0, 0);
  rig.rightGlove.scale.setScalar(1.08);

  // Re-parent Referee card, Linesman flag, or 4th Official LED board if attached
  if (rig.cardOrFlagMesh) {
    const parentWasPelvis = rig.cardOrFlagMesh.parent === rig.pelvis;
    if (parentWasPelvis) {
      spine.add(rig.cardOrFlagMesh);
      rig.cardOrFlagMesh.position.set(0, 0.68, 0.26);
    } else {
      rightHand.add(rig.cardOrFlagMesh);
      rig.cardOrFlagMesh.position.set(0, 0.08, 0.05);
    }
  }

  rig.root.add(avatarRoot);
  rig.root.position.copy(savedRootPos);
  rig.root.scale.copy(savedRootScale);

  rig.glbAvatarRoot = avatarRoot;
  rig.glbBones = glbBones;
  rig.glbMorphMeshes = morphMeshes;
  rig.glbMicroFacialMeshes = microFacialMeshes;

  // Re-apply any custom appearance / hair / skin / beard / boot color that was configured before async GLB load finished
  if (rig.lastAppliedTraits) {
    applyPlayerTraitsToRig(
      rig,
      rig.lastAppliedTraits,
      rig.lastAppliedBootColor,
      rig.customAppearance
    );
  }

  syncGlbSkeletonFromRigState(rig, true);
  return true;
}

const _axisX = new THREE.Vector3(1, 0, 0);
const _axisY = new THREE.Vector3(0, 1, 0);
const _axisZ = new THREE.Vector3(0, 0, 1);
const _qPitch = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const _eulerTemp = new THREE.Euler(0, 0, 0, 'YXZ');

function setGlbMorphValue(
  meshes: THREE.Mesh[] | undefined,
  morphName: string,
  value: number
) {
  if (!meshes) return;
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    const dict = m.morphTargetDictionary;
    const inf = m.morphTargetInfluences;
    if (dict && inf && dict[morphName] !== undefined) {
      inf[dict[morphName]] = value;
    }
  }
}

/**
 * Synchronizes procedural fallback rig joints (used for sideline LOD characters
 * and brief instant rendering before async GLB avatar loads).
 */
export function syncProceduralPartsFromRigState(rig: ArticulatedRig) {
  rig.pelvis.rotation.set(
    rig.smoothTorsoPitch + rig.smoothGroundPitch,
    rig.smoothYaw + rig.smoothTorsoYawOffset,
    rig.smoothTorsoRoll + rig.smoothGroundRoll,
    'YXZ'
  );
  rig.pelvis.position.y = Math.max(0.24, rig.smoothPelvisY);
  rig.headGroup.rotation.set(rig.smoothHeadPitch, -rig.smoothHeadYaw, 0);
  rig.leftShoulder.rotation.set(rig.smoothLSPitch, 0, rig.smoothLSRoll);
  rig.leftElbow.rotation.x = rig.smoothLElbow;
  rig.rightShoulder.rotation.set(rig.smoothRSPitch, 0, rig.smoothRSRoll);
  rig.rightElbow.rotation.x = rig.smoothRElbow;
  rig.leftHip.rotation.set(rig.smoothLHPitch, 0, rig.smoothLHRoll);
  rig.leftKnee.rotation.x = rig.smoothLKnee;
  rig.rightHip.rotation.set(rig.smoothRHPitch, 0, rig.smoothRHRoll);
  rig.rightKnee.rotation.x = rig.smoothRKnee;
}

/**
 * Synchronizes the 73-joint GLB human skeleton bones and 51 ARKit facial morph targets
 * from the smoothed `ArticulatedRig` joint angles.
 *
 * Pass `updateFacialDetail = false` during wide Broadcast camera views to cull micro facial sub-meshes
 * (corneas, eyelashes, inner teeth — saving 5 SkinnedMesh draw calls per player) and skip 51-morph dictionary updates.
 */
export function syncGlbSkeletonFromRigState(
  rig: ArticulatedRig,
  updateFacialDetail = true
) {
  const b = rig.glbBones;
  if (!b) return;

  const gPitch = rig.smoothGroundPitch || 0;
  const gRoll = rig.smoothGroundRoll || 0;
  const tPitch = rig.smoothTorsoPitch || 0;
  const tRoll = rig.smoothTorsoRoll || 0;
  const tYaw = rig.smoothTorsoYawOffset || 0;

  // Subtle biomechanic upper-body counter-sway & lateral weight shift during upright motion
  const isUpright = Math.abs(gPitch) < 0.25 && Math.abs(gRoll) < 0.25;
  const strideDelta = rig.smoothLHPitch - rig.smoothRHPitch;
  const strideTorsoRoll = isUpright ? strideDelta * 0.042 : 0;
  const strideTorsoYaw = isUpright ? -strideDelta * 0.052 : 0;
  const pelvisShiftX = isUpright
    ? Math.max(-0.032, Math.min(0.032, -tRoll * 0.28 + strideDelta * 0.012))
    : 0;

  // 1. Hips (Root translation + facing yaw + ground dive/slide orientation)
  b.hips.position.set(pelvisShiftX, Math.max(0.18, rig.smoothPelvisY), -0.003);
  b.hips.rotation.set(
    gPitch,
    rig.smoothYaw,
    gRoll,
    'YXZ'
  );

  // 2. Multi-vertebra Spine chain (Spine 36%, Spine1 36%, Spine2 28%) with organic breathing & counter-torsion
  const effYaw = tYaw + strideTorsoYaw;
  const effRoll = tRoll + strideTorsoRoll;
  const hasUpperSpine = Boolean(b.spine1 && b.spine2);
  const s0Share = hasUpperSpine ? 0.36 : 1.0;
  _eulerTemp.set(tPitch * s0Share, effYaw * s0Share, effRoll * s0Share, 'YXZ');
  _qPitch.setFromEuler(_eulerTemp);
  b.spine.bone.quaternion.copy(b.spine.restQuat).multiply(_qPitch);
  b.spine.bone.rotation.setFromQuaternion(b.spine.bone.quaternion, 'YXZ');

  if (b.spine1) {
    _eulerTemp.set(tPitch * 0.36, effYaw * 0.36, effRoll * 0.36, 'YXZ');
    _qPitch.setFromEuler(_eulerTemp);
    b.spine1.bone.quaternion.copy(b.spine1.restQuat).multiply(_qPitch);
    b.spine1.bone.rotation.setFromQuaternion(b.spine1.bone.quaternion, 'YXZ');
  }
  if (b.spine2) {
    _eulerTemp.set(tPitch * 0.28, effYaw * 0.28, effRoll * 0.28, 'YXZ');
    _qPitch.setFromEuler(_eulerTemp);
    b.spine2.bone.quaternion.copy(b.spine2.restQuat).multiply(_qPitch);
    b.spine2.bone.rotation.setFromQuaternion(b.spine2.bone.quaternion, 'YXZ');
  }

  // 3. Neck (38%) & Head (62%) with natural counter-tilt so head stays horizon-balanced
  const headCounterPitch = isUpright ? -tPitch * 0.42 : 0;
  const headCounterRoll = isUpright ? -effRoll * 0.35 : 0;
  const totalHeadPitch = rig.smoothHeadPitch + headCounterPitch;
  const totalHeadYaw = -rig.smoothHeadYaw;

  if (b.neck) {
    _eulerTemp.set(totalHeadPitch * 0.38, totalHeadYaw * 0.38, headCounterRoll * 0.45, 'YXZ');
    _qPitch.setFromEuler(_eulerTemp);
    b.neck.bone.quaternion.copy(b.neck.restQuat).multiply(_qPitch);

    _eulerTemp.set(totalHeadPitch * 0.62, totalHeadYaw * 0.62, headCounterRoll * 0.55, 'YXZ');
    _qPitch.setFromEuler(_eulerTemp);
    b.head.bone.quaternion.copy(b.head.restQuat).multiply(_qPitch);
  } else {
    _eulerTemp.set(totalHeadPitch, totalHeadYaw, headCounterRoll, 'YXZ');
    _qPitch.setFromEuler(_eulerTemp);
    b.head.bone.quaternion.copy(b.head.restQuat).multiply(_qPitch);
  }

  // 4. Clavicle / Shoulder natural drop at rest + dynamic shrug/protraction with arm swing
  if (b.leftShoulder) {
    const lRaise = Math.max(0, -rig.smoothLSPitch - 0.35) * 0.18;
    const lNaturalDrop = Math.max(0, 1 - Math.abs(rig.smoothLSPitch) * 0.8) * 0.055;
    const lSwingProtract = Math.max(-0.1, Math.min(0.1, -rig.smoothLSPitch * 0.07));
    _qRoll.setFromAxisAngle(_axisZ, -lRaise + lNaturalDrop);
    _qPitch.setFromAxisAngle(_axisX, lSwingProtract);
    b.leftShoulder.bone.quaternion
      .copy(b.leftShoulder.restQuat)
      .multiply(_qRoll)
      .multiply(_qPitch);
  }
  if (b.rightShoulder) {
    const rRaise = Math.max(0, -rig.smoothRSPitch - 0.35) * 0.18;
    const rNaturalDrop = Math.max(0, 1 - Math.abs(rig.smoothRSPitch) * 0.8) * 0.055;
    const rSwingProtract = Math.max(-0.1, Math.min(0.1, -rig.smoothRSPitch * 0.07));
    _qRoll.setFromAxisAngle(_axisZ, rRaise - rNaturalDrop);
    _qPitch.setFromAxisAngle(_axisX, rSwingProtract);
    b.rightShoulder.bone.quaternion
      .copy(b.rightShoulder.restQuat)
      .multiply(_qRoll)
      .multiply(_qPitch);
  }

  // 5. Left Upper Arm, Forearm & Relaxed Wrist (natural downward hang with clean hip clearance, never stiff A-pose)
  const leftAdductX = Math.max(-0.55, Math.min(1.52, 1.39 - rig.smoothLSRoll * 0.9));
  const leftPronateY = 0.14 * Math.max(0, Math.min(1, leftAdductX / 1.35));
  _qRoll.setFromAxisAngle(_axisX, leftAdductX);
  _qPitch.setFromAxisAngle(_axisZ, -rig.smoothLSPitch);
  _qYaw.setFromAxisAngle(_axisY, leftPronateY);
  b.leftArm.bone.quaternion
    .copy(b.leftArm.restQuat)
    .multiply(_qRoll)
    .multiply(_qPitch)
    .multiply(_qYaw);

  // Left Forearm (rig.smoothLElbow <= 0 when bent; natural elbow bend forward/inward)
  const leftElbowAngle = Math.max(0.06, -rig.smoothLElbow);
  _qPitch.setFromAxisAngle(_axisZ, leftElbowAngle);
  b.leftForeArm.bone.quaternion
    .copy(b.leftForeArm.restQuat)
    .multiply(_qPitch);

  if (b.leftHand) {
    const lWristFlex = 0.08 + Math.min(0.16, leftElbowAngle * 0.09);
    _qPitch.setFromAxisAngle(_axisX, lWristFlex);
    _qRoll.setFromAxisAngle(_axisZ, -0.05);
    b.leftHand.bone.quaternion
      .copy(b.leftHand.restQuat)
      .multiply(_qPitch)
      .multiply(_qRoll);
  }

  // 6. Right Upper Arm, Forearm & Relaxed Wrist
  const rightAdductX = Math.max(-0.55, Math.min(1.52, 1.39 + rig.smoothRSRoll * 0.9));
  const rightPronateY = -0.14 * Math.max(0, Math.min(1, rightAdductX / 1.35));
  _qRoll.setFromAxisAngle(_axisX, rightAdductX);
  _qPitch.setFromAxisAngle(_axisZ, rig.smoothRSPitch);
  _qYaw.setFromAxisAngle(_axisY, rightPronateY);
  b.rightArm.bone.quaternion
    .copy(b.rightArm.restQuat)
    .multiply(_qRoll)
    .multiply(_qPitch)
    .multiply(_qYaw);

  const rightElbowAngle = Math.max(0.06, -rig.smoothRElbow);
  _qPitch.setFromAxisAngle(_axisZ, -rightElbowAngle);
  b.rightForeArm.bone.quaternion
    .copy(b.rightForeArm.restQuat)
    .multiply(_qPitch);

  if (b.rightHand) {
    const rWristFlex = 0.08 + Math.min(0.16, rightElbowAngle * 0.09);
    _qPitch.setFromAxisAngle(_axisX, rWristFlex);
    _qRoll.setFromAxisAngle(_axisZ, 0.05);
    b.rightHand.bone.quaternion
      .copy(b.rightHand.restQuat)
      .multiply(_qPitch)
      .multiply(_qRoll);
  }

  // 6b. Natural Finger & Thumb Curl (eliminates frozen flat mannequin palms — relaxed curve at idle, closed athletic fist on sprint!)
  const isGloved = rig.leftGlove.visible || rig.rightGlove.visible;
  const speedRatio = Math.max(0, Math.min(1, (rig.smoothSpeed || 0) / 5.2));
  const fingerCurl = isGloved ? 0.22 : 0.34 + speedRatio * 0.48;
  if (b.leftFingers && b.leftFingers.length > 0) {
    _qPitch.setFromAxisAngle(_axisX, fingerCurl);
    for (let i = 0; i < b.leftFingers.length; i++) {
      b.leftFingers[i].bone.quaternion
        .copy(b.leftFingers[i].restQuat)
        .multiply(_qPitch);
    }
  }
  if (b.rightFingers && b.rightFingers.length > 0) {
    _qPitch.setFromAxisAngle(_axisX, fingerCurl);
    for (let i = 0; i < b.rightFingers.length; i++) {
      b.rightFingers[i].bone.quaternion
        .copy(b.rightFingers[i].restQuat)
        .multiply(_qPitch);
    }
  }
  const thumbInwardZ = isGloved ? 0.14 : 0.26 + speedRatio * 0.34;
  const thumbOpposeX = isGloved ? 0.08 : 0.14 + speedRatio * 0.16;
  if (b.leftThumbs && b.leftThumbs.length > 0) {
    _qRoll.setFromAxisAngle(_axisZ, -thumbInwardZ);
    _qPitch.setFromAxisAngle(_axisX, thumbOpposeX);
    for (let i = 0; i < b.leftThumbs.length; i++) {
      b.leftThumbs[i].bone.quaternion
        .copy(b.leftThumbs[i].restQuat)
        .multiply(_qRoll)
        .multiply(_qPitch);
    }
  }
  if (b.rightThumbs && b.rightThumbs.length > 0) {
    _qRoll.setFromAxisAngle(_axisZ, thumbInwardZ);
    _qPitch.setFromAxisAngle(_axisX, thumbOpposeX);
    for (let i = 0; i < b.rightThumbs.length; i++) {
      b.rightThumbs[i].bone.quaternion
        .copy(b.rightThumbs[i].restQuat)
        .multiply(_qRoll)
        .multiply(_qPitch);
    }
  }

  // 7. Left Upper Leg, Knee, Continuous Ankle Roll & Toe Push-Off (subtle external turnout when standing/walking)
  const hipTurnout = (1 - speedRatio * 0.75) * 0.065;
  _qPitch.setFromAxisAngle(_axisX, -rig.smoothLHPitch);
  _qRoll.setFromAxisAngle(_axisZ, rig.smoothLHRoll);
  _qYaw.setFromAxisAngle(_axisY, -hipTurnout);
  b.leftUpLeg.bone.quaternion
    .copy(b.leftUpLeg.restQuat)
    .multiply(_qPitch)
    .multiply(_qRoll)
    .multiply(_qYaw);

  const lKneeClamped = Math.max(0, rig.smoothLKnee);
  _qPitch.setFromAxisAngle(_axisX, -lKneeClamped);
  b.leftLeg.bone.quaternion.copy(b.leftLeg.restQuat).multiply(_qPitch);

  if (b.leftFoot) {
    // Smooth continuous plantar/dorsiflexion (zero discrete snapping!)
    const lAnkleFlex = Math.max(
      -0.28,
      Math.min(0.36, rig.smoothLHPitch * 0.22 + lKneeClamped * 0.2 - 0.02)
    );
    _qPitch.setFromAxisAngle(_axisX, lAnkleFlex);
    b.leftFoot.bone.quaternion.copy(b.leftFoot.restQuat).multiply(_qPitch);
  }
  if (b.leftToeBase) {
    const lToePush = Math.max(0, rig.smoothLHPitch - 0.1) * -0.34;
    _qPitch.setFromAxisAngle(_axisX, lToePush);
    b.leftToeBase.bone.quaternion.copy(b.leftToeBase.restQuat).multiply(_qPitch);
  }

  // 8. Right Upper Leg, Knee, Continuous Ankle Roll & Toe Push-Off
  _qPitch.setFromAxisAngle(_axisX, -rig.smoothRHPitch);
  _qRoll.setFromAxisAngle(_axisZ, rig.smoothRHRoll);
  _qYaw.setFromAxisAngle(_axisY, hipTurnout);
  b.rightUpLeg.bone.quaternion
    .copy(b.rightUpLeg.restQuat)
    .multiply(_qPitch)
    .multiply(_qRoll)
    .multiply(_qYaw);

  const rKneeClamped = Math.max(0, rig.smoothRKnee);
  _qPitch.setFromAxisAngle(_axisX, -rKneeClamped);
  b.rightLeg.bone.quaternion.copy(b.rightLeg.restQuat).multiply(_qPitch);

  if (b.rightFoot) {
    const rAnkleFlex = Math.max(
      -0.28,
      Math.min(0.36, rig.smoothRHPitch * 0.22 + rKneeClamped * 0.2 - 0.02)
    );
    _qPitch.setFromAxisAngle(_axisX, rAnkleFlex);
    b.rightFoot.bone.quaternion.copy(b.rightFoot.restQuat).multiply(_qPitch);
  }
  if (b.rightToeBase) {
    const rToePush = Math.max(0, rig.smoothRHPitch - 0.1) * -0.34;
    _qPitch.setFromAxisAngle(_axisX, rToePush);
    b.rightToeBase.bone.quaternion.copy(b.rightToeBase.restQuat).multiply(_qPitch);
  }

  // 8b. Apply custom anatomical bone proportions (Head/Jaw, Shoulders/Chest, Waist, Thighs) when customized
  const custom = rig.customAppearance;
  if (custom) {
    const jawW = Math.max(0.85, Math.min(1.18, custom.jawWidth ?? 1.0));
    const cheekW = Math.max(0.85, Math.min(1.18, custom.cheekboneWidth ?? 1.0));
    const chinL = Math.max(-0.5, Math.min(0.5, custom.chinLength ?? 0));
    const headSX = jawW * 0.55 + cheekW * 0.45;
    const headSY = 1 + chinL * 0.08;
    const headSZ = 1 + (custom.noseSize ? (custom.noseSize - 1) * 0.18 : 0);
    b.head.bone.scale.set(headSX, headSY, headSZ);

    const shoulderW = Math.max(0.85, Math.min(1.2, custom.shoulderWidth ?? 1.0));
    const chestM = Math.max(0.85, Math.min(1.22, custom.chestMass ?? 1.0));
    const waistW = Math.max(0.85, Math.min(1.18, custom.waistWidth ?? 1.0));
    const legM = Math.max(0.85, Math.min(1.2, custom.legMuscle ?? 1.0));

    b.spine.bone.scale.set(waistW, 1, waistW * 0.5 + 0.5);
    if (b.spine2) {
      b.spine2.bone.scale.set(
        shoulderW / waistW,
        1,
        chestM / (waistW * 0.5 + 0.5)
      );
    }
    b.leftUpLeg.bone.scale.set(legM, 1, legM);
    b.rightUpLeg.bone.scale.set(legM, 1, legM);
  } else {
    b.head.bone.scale.set(1, 1, 1);
    b.spine.bone.scale.set(1, 1, 1);
    if (b.spine2) b.spine2.bone.scale.set(1, 1, 1);
    b.leftUpLeg.bone.scale.set(1, 1, 1);
    b.rightUpLeg.bone.scale.set(1, 1, 1);
  }

  // 9. Cull micro facial sub-meshes (corneas, eyelashes, inner teeth) & skip 51 ARKit morph target dictionary updates when camera is in wide broadcast view
  if (rig.glbMicroFacialMeshes && rig.glbMicroFacialMeshes.length > 0) {
    for (let i = 0; i < rig.glbMicroFacialMeshes.length; i++) {
      if (rig.glbMicroFacialMeshes[i].visible !== updateFacialDetail) {
        rig.glbMicroFacialMeshes[i].visible = updateFacialDetail;
      }
    }
  }

  if (updateFacialDetail && rig.glbMorphMeshes && rig.glbMorphMeshes.length > 0) {
    const blinkCycle = ((rig.animPhase * 0.45 + Math.abs(rig.assignedNumber) * 1.37) % 4.2);
    const blinkVal =
      blinkCycle < 0.16 ? Math.sin((blinkCycle / 0.16) * Math.PI) : 0;
    setGlbMorphValue(rig.glbMorphMeshes, 'eyeBlinkLeft', blinkVal);
    setGlbMorphValue(rig.glbMorphMeshes, 'eyeBlinkRight', blinkVal);

    // Hands raised cheering / celebration -> big smile & open mouth
    const armsRaised =
      rig.smoothLSPitch < -1.15 || rig.smoothRSPitch < -1.15;
    const isSprinting = rig.smoothSpeed > 4.2;
    const customSmile =
      typeof custom?.mouthExpression === 'number' ? custom.mouthExpression : 0.18;
    const smileVal = armsRaised
      ? 0.88
      : Math.max(0, Math.min(1, customSmile));
    const frownVal =
      !armsRaised && customSmile < 0
        ? Math.min(0.8, Math.abs(customSmile))
        : 0;
    const jawVal = armsRaised
      ? 0.48 + 0.22 * Math.sin(rig.animPhase * 4.5)
      : isSprinting
        ? 0.18
        : 0.02;
    const customBrow =
      typeof custom?.browAngle === 'number' ? custom.browAngle : 0;
    const browDownVal =
      isSprinting && !armsRaised
        ? 0.55
        : customBrow < 0
          ? Math.min(0.85, Math.abs(customBrow))
          : 0.0;
    const browUpVal =
      !isSprinting && customBrow > 0 ? Math.min(0.85, customBrow) : 0.0;

    setGlbMorphValue(rig.glbMorphMeshes, 'mouthSmileLeft', smileVal);
    setGlbMorphValue(rig.glbMorphMeshes, 'mouthSmileRight', smileVal);
    setGlbMorphValue(rig.glbMorphMeshes, 'mouthFrownLeft', frownVal);
    setGlbMorphValue(rig.glbMorphMeshes, 'mouthFrownRight', frownVal);
    setGlbMorphValue(rig.glbMorphMeshes, 'jawOpen', Math.max(0, jawVal));
    setGlbMorphValue(rig.glbMorphMeshes, 'browDownLeft', browDownVal);
    setGlbMorphValue(rig.glbMorphMeshes, 'browDownRight', browDownVal);
    setGlbMorphValue(rig.glbMorphMeshes, 'browInnerUp', browUpVal);

    if (custom) {
      const cheekPuff =
        typeof custom.cheekboneWidth === 'number' && custom.cheekboneWidth > 1
          ? Math.min(0.75, (custom.cheekboneWidth - 1) * 2.8)
          : 0;
      const eyeWide =
        typeof custom.eyeSize === 'number' && custom.eyeSize > 1
          ? Math.min(0.8, (custom.eyeSize - 1) * 3.0)
          : 0;
      const chinForward =
        typeof custom.chinLength === 'number' && custom.chinLength > 0
          ? Math.min(0.7, custom.chinLength * 1.1)
          : 0;
      setGlbMorphValue(rig.glbMorphMeshes, 'cheekPuff', cheekPuff);
      setGlbMorphValue(rig.glbMorphMeshes, 'eyeWideLeft', eyeWide);
      setGlbMorphValue(rig.glbMorphMeshes, 'eyeWideRight', eyeWide);
      setGlbMorphValue(rig.glbMorphMeshes, 'jawForward', chinForward);
    }
  }
}

export function applyPlayerTraitsToRig(
  rig: ArticulatedRig,
  traits: PlayerPortraitTraits,
  bootColorHex?: string,
  customAppearance?: PlayerCustomAppearance
) {
  rig.customAppearance = customAppearance;
  rig.lastAppliedTraits = traits;
  rig.lastAppliedBootColor = bootColorHex;
  rig.skinMat.color.set(traits.skinTone);
  rig.hairMat.color.set(traits.hairColor);
  const skinTint = computeGlbSkinTintColor(traits.skinTone);
  if (rig.glbHeadMat) {
    rig.glbHeadMat.color.copy(skinTint);
  }
  if (rig.glbBodyMat) {
    rig.glbBodyMat.color.copy(skinTint);
  }
  if (bootColorHex) {
    rig.bootMat.color.set(bootColorHex);
    if (rig.glbShoesMat) {
      rig.glbShoesMat.color.set(bootColorHex);
    }
  }
  if (!rig.glbBones) {
    setActive3DHairStyle(rig.hairVariants, traits.hairStyle);
    const customSig = serializePlayerAppearanceSig(customAppearance);
    const faceSig = `${traits.skinTone}:${traits.hairColor}:${traits.eyeColor}:${traits.facialHair}:${traits.eyebrowWeight}:${customSig}`;
    if (rig.assignedFaceSig !== faceSig) {
      rig.assignedFaceSig = faceSig;
      const oldFace = rig.headMat.map;
      rig.headMat.map = makePlayerFaceTexture(traits);
      rig.headMat.needsUpdate = true;
      if (oldFace && oldFace !== sharedDefaultFaceTex) {
        oldFace.dispose();
      }
    }
  } else {
    // When GLB avatar is active, show 3D sculpted hair / beard / headband if customized by user
    const hasCustomHair = Boolean(
      customAppearance?.hairStyle || customAppearance?.useCustomFace
    );
    if (hasCustomHair) {
      setActive3DHairStyle(rig.hairVariants, traits.hairStyle);
    } else {
      Object.values(rig.hairVariants).forEach((v) => {
        v.visible = false;
      });
    }
    if (rig.glbHeadbandMesh) {
      rig.glbHeadbandMesh.visible = Boolean(traits.headband);
    }
    if (rig.glbBeardMesh) {
      const showBeard =
        Boolean(customAppearance?.facialHair || customAppearance?.useCustomFace) &&
        (traits.facialHair === 'FULL_BEARD' || traits.facialHair === 'GOATEE');
      rig.glbBeardMesh.visible = showBeard;
      if (showBeard) {
        rig.glbBeardMesh.scale.set(
          traits.facialHair === 'GOATEE' ? 0.48 : 0.95,
          traits.facialHair === 'GOATEE' ? 0.65 : 0.92,
          0.95
        );
      }
    }
  }
}

export function disposeArticulatedRigTextures(rig: ArticulatedRig) {
  pendingRigsForGlbUpgrade.delete(rig);
  rig.torsoMat.map?.dispose();
  if (rig.headMat.map && rig.headMat.map !== sharedDefaultFaceTex) {
    rig.headMat.map.dispose();
  }
  rig.torsoMat.dispose();
  rig.headMat.dispose();
  rig.jerseyMat.dispose();
  rig.shortsMat.dispose();
  rig.accentMat.dispose();
  rig.bootMat.dispose();
  rig.skinMat.dispose();
  rig.hairMat.dispose();
  rig.glbHeadMat?.dispose();
  rig.glbBodyMat?.dispose();
  rig.glbShoesMat?.dispose();
}


