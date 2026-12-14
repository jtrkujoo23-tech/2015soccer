import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera3DPreset,
  ClubJerseyPattern,
  FMHighlightDirectorMode,
  FM_HIGHLIGHT_DIRECTOR_MODES,
  FreeOrbitCameraParams,
  GoalCelebrationStyle,
  GoalReplayFrame,
  LED_ADBOARD_CAMPAIGNS,
  Live3DActorSnapshot,
  Live3DMatchSnapshot,
  Player3DActionState,
  RESOLUTION_3D_PRESETS,
  Resolution3DPreset,
  STADIUM_3D_PRESETS,
  Stadium3DArchitectureId,
  Stadium3DLightingId,
  Trophy3DArchetypeId,
  Turf3DPatternId,
  computeCamera3DTransform,
  computeCornerFlagDeflection,
  computeCrowdJumpWave,
  computeDirectionalShadowOffset,
  computeFreeKickWallTransform,
  computeGoalNetDeformation,
  computePenaltyShootoutSpectatorPosition,
  computePlayerBody3DScaleVector,
  computePlayerHeightScale,
  computePowerShotCometState,
  computeWoodworkShakeOffset,
  estimatePlayerHeightCm,
  evaluateGoalSequencePhase,
  evaluateManagerReactionMode,
  evaluatePlayer3DPose,
  evaluateSubstitutionAnimation,
  loadMatch3DPreferences,
  resolveAuthenticTrophy3DSpec,
  resolveClubJerseyPattern,
  resolveCrowdSpectatorColorRole,
  resolveEffective3DPixelRatio,
  resolvePlayerBootColor,
  sampleGoalReplayFrame,
  saveMatch3DPreferences,
} from '../game/match3dEngine';
import {
  ArticulatedRig,
  applyPlayerTraitsToRig,
  createArticulatedFootballerRig,
  disposeArticulatedRigTextures,
  extractLastNameUpper,
  makeWrappedJerseyTexture,
  syncGlbSkeletonFromRigState,
  syncProceduralPartsFromRigState,
} from '../game/player3dRig';
import {
  resolvePlayerPortraitTraits,
  serializePlayerAppearanceSig,
} from '../game/playerPortraits';

interface MatchPitch3DCanvasProps {
  snapshotRef: React.MutableRefObject<Live3DMatchSnapshot>;
  cameraPreset: Camera3DPreset;
  onChangeCameraPreset: (preset: Camera3DPreset) => void;
  stadiumArch: Stadium3DArchitectureId;
  onChangeStadiumArch: (arch: Stadium3DArchitectureId) => void;
  turfPattern: Turf3DPatternId;
  onChangeTurfPattern: (pattern: Turf3DPatternId) => void;
  lightingMode: Stadium3DLightingId;
  onChangeLightingMode: (lighting: Stadium3DLightingId) => void;
  onTriggerWalkout?: () => void;
  onTriggerVarCheck?: () => void;
  onTriggerTrophyCeremony?: () => void;
  showMiniRadar?: boolean;
  onToggleMiniRadar?: () => void;
  fmDirectorMode?: FMHighlightDirectorMode;
  onChangeFmDirectorMode?: (mode: FMHighlightDirectorMode) => void;
  fmHighlightReasonLabel?: string | null;
  isVisible?: boolean;
  onWebGLUnavailable?: () => void;
}



interface DeformableGoalNet {
  mesh: THREE.Mesh;
  basePositions: Float32Array;
  side: 'LEFT' | 'RIGHT';
  settled: boolean;
}

interface CornerFlagRig {
  pivot: THREE.Group;
  cloth: THREE.Mesh;
  clothMat: THREE.MeshStandardMaterial;
  side: 'HOME' | 'AWAY';
  worldX: number;
  worldZ: number;
}

function createCornerFlagTexture(
  primaryHex: string,
  secondaryHex: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = primaryHex || '#ef4444';
  ctx.fillRect(0, 0, 128, 96);
  // Authentic club-themed diagonal chevron & horizontal band pennant
  ctx.fillStyle = secondaryHex || '#ffffff';
  ctx.fillRect(0, 34, 128, 28);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(44, 48);
  ctx.lineTo(0, 96);
  ctx.closePath();
  ctx.fillStyle = primaryHex || '#ef4444';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 92);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CrowdSpectatorSlot {
  x: number;
  baseY: number;
  z: number;
  rotY: number;
}

function makeUltrasBannerTexture(
  clubName: string,
  primaryHex: string,
  secondaryHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primaryHex || '#1d4ed8';
  ctx.fillRect(0, 0, 512, 64);

  // Diagonal ultras stripes at ends
  ctx.fillStyle = secondaryHex || '#ffffff';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(14 + i * 18, 0, 9, 64);
    ctx.fillRect(512 - 23 - i * 18, 0, 9, 64);
  }
  ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  ctx.fillRect(96, 8, 320, 48);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.strokeRect(96, 8, 320, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`★ ${(clubName || 'CHAMPIONS').toUpperCase().slice(0, 18)} ★`, 256, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePatternedMatchBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Crisp pearl white leather base
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Gold & Champions Navy seams
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  for (let x = 0; x < 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 256);
    ctx.stroke();
  }

  // Classic Pentagon / Starball panels
  const drawPanel = (cx: number, cy: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 3;
    ctx.stroke();
  };

  const panelCoords = [
    [64, 64],
    [192, 64],
    [320, 64],
    [448, 64],
    [128, 188],
    [256, 188],
    [384, 188],
  ];
  panelCoords.forEach(([px, py], idx) => {
    drawPanel(px, py, 28, idx % 2 === 0 ? '#0f172a' : '#1e3a8a');
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeFourthOfficialLedTexture(
  numOut: number,
  numIn: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 124, 60);

  ctx.font = '900 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ef4444';
  ctx.fillText(String(numOut || 10), 34, 34);
  ctx.fillStyle = '#22c55e';
  ctx.fillText(String(numIn || 14), 94, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.58)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkyDomeTexture(mode: Stadium3DLightingId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);

  if (mode === 'SUNNY_DAY') {
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.42, '#38bdf8');
    grad.addColorStop(0.68, '#bae6fd');
    grad.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    // Soft painted high cumulus clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    for (let i = 0; i < 16; i++) {
      const cx = ((i * 79) % 480) + 16;
      const cy = 58 + ((i * 29) % 72);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 42 + (i % 3) * 18, 11 + (i % 2) * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mode === 'GOLDEN_DUSK') {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.32, '#312e81');
    grad.addColorStop(0.56, '#7c2d12');
    grad.addColorStop(0.76, '#ea580c');
    grad.addColorStop(1, '#fed7aa');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    // Warm golden glow band along horizon
    const glow = ctx.createRadialGradient(256, 175, 10, 256, 175, 190);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.52)');
    glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 80, 512, 176);
  } else {
    // UCL Night Floodlights: deep starry sky + soft stadium light pollution near horizon
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.46, '#081229');
    grad.addColorStop(0.75, '#10254b');
    grad.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    for (let i = 0; i < 90; i++) {
      const sx = (i * 97 + 13) % 512;
      const sy = (i * 53 + 7) % 128;
      const r = i % 5 === 0 ? 1.4 : 0.8;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStadiumStandTexture(
  seatHex: string,
  homeHex: string,
  awayHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark architectural concrete bowl base
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.5, '#1e293b');
  grad.addColorStop(1, '#0b1120');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Horizontal concrete terrace steps + densely packed seated crowd dots
  const rows = 16;
  const rowH = 220 / rows;
  const fanPalette = [
    homeHex || '#1d4ed8',
    homeHex || '#1d4ed8',
    seatHex || '#334155',
    '#e2e8f0',
    '#475569',
    awayHex || '#dc2626',
    '#0f172a',
  ];
  for (let r = 0; r < rows; r++) {
    const y = 12 + r * rowH;
    // Concrete step ledge
    ctx.fillStyle = r % 2 === 0 ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.55)';
    ctx.fillRect(0, y, 512, rowH);
    // Seated fans along the terrace
    for (let c = 0; c < 64; c++) {
      // Leave clean vertical concrete stairway aisles every 16 seats
      if (c % 16 === 0 || c % 16 === 15) continue;
      const sx = c * 8 + 1;
      const hash = (r * 37 + c * 17) % fanPalette.length;
      ctx.fillStyle = fanPalette[hash];
      ctx.fillRect(sx, y + 3, 6, rowH - 5);
      // Tiny head silhouette
      ctx.fillStyle = (r + c) % 3 === 0 ? '#d6a384' : '#f1c2a0';
      ctx.fillRect(sx + 1.5, y + 1, 3, 3);
    }
  }

  // Concrete aisle stairs highlights
  ctx.fillStyle = 'rgba(203, 213, 225, 0.25)';
  for (let a = 0; a < 512; a += 128) {
    ctx.fillRect(a, 12, 10, 220);
  }

  // Dark metallic balcony fascia & subtle glowing accent strip along bottom edge
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 232, 512, 24);
  ctx.fillStyle = homeHex || '#38bdf8';
  ctx.globalAlpha = 0.75;
  ctx.fillRect(0, 236, 512, 4);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(6, 1);
  return tex;
}

function createTurfCanvasTexture(
  pattern: Turf3DPatternId,
  maxAnisotropy = 8
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1326;
  const ctx = canvas.getContext('2d')!;

  const w = canvas.width;
  const h = canvas.height;
  // Rich natural broadcast pitch greens (deep emerald contrast under daylight & floodlights)
  const grassDark = '#116332';
  const grassLight = '#187d40';

  ctx.fillStyle = grassDark;
  ctx.fillRect(0, 0, w, h);

  if (pattern === 'CLASSIC_STRIPES') {
    const stripes = 18;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? grassLight : grassDark;
      ctx.fillRect(i * sw, 0, sw, h);
    }
  } else if (pattern === 'CHECKERED_GRID') {
    const cols = 18;
    const rows = 12;
    const cw = w / cols;
    const rh = h / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = (c + r) % 2 === 0 ? grassLight : grassDark;
        ctx.fillRect(c * cw, r * rh, cw, rh);
      }
    }
  } else if (pattern === 'CONCENTRIC_CIRCLES') {
    const stripes = 18;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? grassLight : grassDark;
      ctx.fillRect(i * sw, 0, sw, h);
    }
    for (let r = 900; r > 60; r -= 95) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.fillStyle =
        Math.round(r / 95) % 2 === 0
          ? 'rgba(34, 197, 94, 0.24)'
          : 'rgba(15, 72, 38, 0.24)';
      ctx.fill();
    }
  }

  // Subtle mowed grass blade micro-grain & organic tonal depth
  ctx.fillStyle = 'rgba(255,255,255,0.032)';
  for (let y = 0; y < h; y += 5) {
    ctx.fillRect(0, y, w, 1.5);
  }
  for (let i = 0; i < 1800; i++) {
    const gx = (i * 397) % w;
    const gy = (i * 613) % h;
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(6, 46, 22, 0.05)';
    ctx.fillRect(gx, gy, 4, 2);
  }

  const padX = 56;
  const padY = 56;
  const pw = w - padX * 2;
  const ph = h - padY * 2;
  const sx = pw / 105;
  const sy = ph / 68;

  // Realistic subtle goalkeeper box & center spot turf wear
  const drawWearSpot = (cx: number, cy: number, rx: number, ry: number) => {
    const wearGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    wearGrad.addColorStop(0, 'rgba(133, 108, 66, 0.22)');
    wearGrad.addColorStop(1, 'rgba(133, 108, 66, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = wearGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  drawWearSpot(padX + 2.5 * sx, h / 2, 4.5 * sx, 8.5 * sy);
  drawWearSpot(padX + pw - 2.5 * sx, h / 2, 4.5 * sx, 8.5 * sy);
  drawWearSpot(w / 2, h / 2, 3.2 * sx, 3.2 * sy);

  // Subtle dark green touchline outer border framing the crisp white pitch lines
  ctx.fillStyle = 'rgba(10, 56, 28, 0.35)';
  ctx.fillRect(0, 0, w, padY);
  ctx.fillRect(0, padY + ph, w, padY);
  ctx.fillRect(0, padY, padX, ph);
  ctx.fillRect(padX + pw, padY, padX, ph);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.lineWidth = 8;

  ctx.strokeRect(padX, padY, pw, ph);

  ctx.beginPath();
  ctx.moveTo(w / 2, padY);
  ctx.lineTo(w / 2, padY + ph);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 9.15 * sx, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 10, 0, Math.PI * 2);
  ctx.fill();

  const boxW = 16.5 * sx;
  const boxH = 40.32 * sy;
  const boxTop = h / 2 - boxH / 2;
  ctx.strokeRect(padX, boxTop, boxW, boxH);
  ctx.strokeRect(padX + pw - boxW, boxTop, boxW, boxH);

  const sixW = 5.5 * sx;
  const sixH = 18.32 * sy;
  const sixTop = h / 2 - sixH / 2;
  ctx.strokeRect(padX, sixTop, sixW, sixH);
  ctx.strokeRect(padX + pw - sixW, sixTop, sixW, sixH);

  const penLeftX = padX + 11 * sx;
  const penRightX = padX + pw - 11 * sx;
  ctx.beginPath();
  ctx.arc(penLeftX, h / 2, 9, 0, Math.PI * 2);
  ctx.arc(penRightX, h / 2, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(penLeftX, h / 2, 9.15 * sx, -0.92, 0.92);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(penRightX, h / 2, 9.15 * sx, Math.PI - 0.92, Math.PI + 0.92);
  ctx.stroke();

  // 4 Corner quarter-circle arcs
  const cornerR = 1.5 * sx;
  ctx.beginPath();
  ctx.arc(padX, padY, cornerR, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + pw, padY, cornerR, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX, padY + ph, cornerR, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(padX + pw, padY + ph, cornerR, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, Math.max(4, maxAnisotropy));
  return tex;
}

function buildAuthenticTrophy3DGroup(
  archetype: Trophy3DArchetypeId,
  primaryHex: string,
  secondaryHex: string,
  ribbonA: string,
  ribbonB: string
): THREE.Group {
  const group = new THREE.Group();
  const metalPrimary = new THREE.MeshStandardMaterial({
    color: new THREE.Color(primaryHex),
    metalness: 0.92,
    roughness: 0.14,
  });
  const metalSecondary = new THREE.MeshStandardMaterial({
    color: new THREE.Color(secondaryHex),
    metalness: 0.85,
    roughness: 0.2,
  });
  const darkBaseMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.4,
    roughness: 0.4,
  });
  const ribbonMatA = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ribbonA),
    roughness: 0.5,
  });
  const ribbonMatB = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ribbonB),
    roughness: 0.5,
  });

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.14, 24),
    darkBaseMat
  );
  base.position.y = 0.07;
  group.add(base);

  if (archetype === 'FIFA_WORLD_CUP_GOLD') {
    const greenMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      metalness: 0.3,
      roughness: 0.3,
    });
    const ring1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.21, 0.05, 24),
      greenMat
    );
    ring1.position.y = 0.17;
    group.add(ring1);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.11, 0.52, 20),
      metalPrimary
    );
    stem.position.y = 0.44;
    group.add(stem);

    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 24, 24),
      metalPrimary
    );
    globe.position.y = 0.78;
    group.add(globe);
  } else if (archetype === 'MEISTERSCHALE_SHIELD') {
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.3, 0.15),
      darkBaseMat
    );
    stand.position.y = 0.2;
    group.add(stand);

    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.44, 0.07, 32),
      metalPrimary
    );
    shield.rotation.x = Math.PI / 2 - 0.18;
    shield.position.set(0, 0.52, 0.04);
    group.add(shield);

    const jewelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.03, 12, 24),
      metalSecondary
    );
    jewelRing.position.set(0, 0.52, 0.08);
    group.add(jewelRing);
  } else {
    const lowerStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.19, 0.25, 24),
      metalSecondary
    );
    lowerStem.position.y = 0.26;
    group.add(lowerStem);

    const cupBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.12, 0.48, 28),
      metalPrimary
    );
    cupBody.position.y = 0.62;
    group.add(cupBody);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.025, 12, 28),
      metalSecondary
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.86;
    group.add(rim);

    const earRadius = archetype === 'UCL_BIG_EARS' ? 0.21 : 0.15;
    const leftHandle = new THREE.Mesh(
      new THREE.TorusGeometry(earRadius, 0.025, 12, 24, Math.PI * 1.15),
      metalPrimary
    );
    leftHandle.position.set(-0.23, 0.68, 0);
    leftHandle.rotation.z = Math.PI / 2;
    group.add(leftHandle);

    const rightHandle = new THREE.Mesh(
      new THREE.TorusGeometry(earRadius, 0.025, 12, 24, Math.PI * 1.15),
      metalPrimary
    );
    rightHandle.position.set(0.23, 0.68, 0);
    rightHandle.rotation.z = -Math.PI / 2;
    group.add(rightHandle);

    if (archetype === 'PREMIER_LEAGUE_CROWN') {
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.18, 8),
        metalSecondary
      );
      crown.position.y = 0.96;
      group.add(crown);
    }

    const ribL = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.36, 0.02),
      ribbonMatA
    );
    ribL.position.set(-0.34, 0.52, 0.03);
    ribL.rotation.z = 0.18;
    group.add(ribL);

    const ribR = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.36, 0.02),
      ribbonMatB
    );
    ribR.position.set(0.34, 0.52, 0.03);
    ribR.rotation.z = -0.18;
    group.add(ribR);
  }

  return group;
}



function dampAngleShortest(
  current: number,
  target: number,
  alpha: number
): number {
  const diff = Math.atan2(
    Math.sin(target - current),
    Math.cos(target - current)
  );
  return current + diff * alpha;
}

function applyPoseToRig(
  rig: ArticulatedRig,
  pose: ReturnType<typeof evaluatePlayer3DPose>,
  worldX: number,
  worldZ: number,
  facingAngleRad: number,
  dt: number,
  snapImmediateOverride = false,
  shadowCfg?: { dx: number; dz: number; scaleX: number; scaleZ: number; opacity: number },
  updateFacialDetail = false
) {
  const targetYaw = Math.PI / 2 - facingAngleRad;
  const targetPelvisY = 0.92 + pose.verticalOffset;
  const targetGroundPitch = pose.groundPitch;
  const targetGroundRoll = pose.groundRoll;
  const targetTorsoPitch = pose.torsoPitch;
  const targetTorsoRoll = pose.torsoRoll;
  const targetTorsoYawOffset = pose.torsoYawOffset;

  const jumpDist = Math.hypot(worldX - rig.smoothX, worldZ - rig.smoothZ);
  const snapImmediate = snapImmediateOverride || !rig.initialized || jumpDist > 8.0;

  if (snapImmediate) {
    rig.initialized = true;
    rig.smoothX = worldX;
    rig.smoothZ = worldZ;
    rig.smoothYaw = targetYaw;
    rig.smoothPelvisY = targetPelvisY;
    rig.smoothGroundPitch = targetGroundPitch;
    rig.smoothGroundRoll = targetGroundRoll;
    rig.smoothTorsoPitch = targetTorsoPitch;
    rig.smoothTorsoRoll = targetTorsoRoll;
    rig.smoothTorsoYawOffset = targetTorsoYawOffset;
    rig.smoothHeadPitch = pose.headPitch;
    rig.smoothHeadYaw = pose.headYaw;
    rig.smoothLSPitch = pose.leftShoulderPitch;
    rig.smoothLSRoll = pose.leftShoulderRoll;
    rig.smoothLElbow = -pose.leftElbowBend;
    rig.smoothRSPitch = pose.rightShoulderPitch;
    rig.smoothRSRoll = pose.rightShoulderRoll;
    rig.smoothRElbow = -pose.rightElbowBend;
    rig.smoothLHPitch = pose.leftHipPitch;
    rig.smoothLHRoll = pose.leftHipRoll;
    rig.smoothLKnee = pose.leftKneeBend;
    rig.smoothRHPitch = pose.rightHipPitch;
    rig.smoothRHRoll = pose.rightHipRoll;
    rig.smoothRKnee = pose.rightKneeBend;
  } else {
    const posAlpha = 1 - Math.exp(-16 * dt);
    const yawAlpha = 1 - Math.exp(-13 * dt);
    const legAlpha = 1 - Math.exp(-18 * dt);
    const armAlpha = 1 - Math.exp(-14.5 * dt);
    const torsoAlpha = 1 - Math.exp(-12 * dt);
    const headAlpha = 1 - Math.exp(-13 * dt);

    const prevYaw = rig.smoothYaw;
    rig.smoothX += (worldX - rig.smoothX) * posAlpha;
    rig.smoothZ += (worldZ - rig.smoothZ) * posAlpha;
    rig.smoothYaw = dampAngleShortest(rig.smoothYaw, targetYaw, yawAlpha);

    // Subtle natural cornering bank lean when turning at running speed (zero robotic upright-pivot turning!)
    const yawDelta = Math.atan2(
      Math.sin(rig.smoothYaw - prevYaw),
      Math.cos(rig.smoothYaw - prevYaw)
    );
    const turnRate = dt > 0.001 ? yawDelta / dt : 0;
    const isUprightTurn =
      Math.abs(targetGroundPitch) < 0.2 && Math.abs(targetGroundRoll) < 0.2;
    const speedFactor = Math.min(1, Math.max(0, (rig.smoothSpeed - 1.2) / 4.2));
    const turnBankRoll = isUprightTurn
      ? Math.max(-0.22, Math.min(0.22, -turnRate * 0.045 * speedFactor))
      : 0;

    rig.smoothPelvisY += (targetPelvisY - rig.smoothPelvisY) * legAlpha;
    rig.smoothGroundPitch +=
      (targetGroundPitch - rig.smoothGroundPitch) * torsoAlpha;
    rig.smoothGroundRoll +=
      (targetGroundRoll - rig.smoothGroundRoll) * torsoAlpha;
    rig.smoothTorsoPitch +=
      (targetTorsoPitch - rig.smoothTorsoPitch) * torsoAlpha;
    rig.smoothTorsoRoll +=
      (targetTorsoRoll + turnBankRoll - rig.smoothTorsoRoll) * torsoAlpha;
    rig.smoothTorsoYawOffset +=
      (targetTorsoYawOffset - rig.smoothTorsoYawOffset) * torsoAlpha;
    rig.smoothHeadPitch +=
      (pose.headPitch - rig.smoothHeadPitch) * headAlpha;
    rig.smoothHeadYaw += (pose.headYaw - rig.smoothHeadYaw) * headAlpha;

    rig.smoothLSPitch +=
      (pose.leftShoulderPitch - rig.smoothLSPitch) * armAlpha;
    rig.smoothLSRoll +=
      (pose.leftShoulderRoll - rig.smoothLSRoll) * armAlpha;
    rig.smoothLElbow += (-pose.leftElbowBend - rig.smoothLElbow) * armAlpha;

    rig.smoothRSPitch +=
      (pose.rightShoulderPitch - rig.smoothRSPitch) * armAlpha;
    rig.smoothRSRoll +=
      (pose.rightShoulderRoll - rig.smoothRSRoll) * armAlpha;
    rig.smoothRElbow += (-pose.rightElbowBend - rig.smoothRElbow) * armAlpha;

    rig.smoothLHPitch += (pose.leftHipPitch - rig.smoothLHPitch) * legAlpha;
    rig.smoothLHRoll += (pose.leftHipRoll - rig.smoothLHRoll) * legAlpha;
    rig.smoothLKnee += (pose.leftKneeBend - rig.smoothLKnee) * legAlpha;

    rig.smoothRHPitch += (pose.rightHipPitch - rig.smoothRHPitch) * legAlpha;
    rig.smoothRHRoll += (pose.rightHipRoll - rig.smoothRHRoll) * legAlpha;
    rig.smoothRKnee += (pose.rightKneeBend - rig.smoothRKnee) * legAlpha;
  }

  rig.root.position.set(rig.smoothX, 0, rig.smoothZ);
  if (rig.glbBones) {
    syncGlbSkeletonFromRigState(rig, updateFacialDetail);
  } else {
    syncProceduralPartsFromRigState(rig);
  }

  // Shrink contact shadow when airborne & apply lighting-aware directional ground shadow offset
  const shadowScale = Math.max(0.52, 1 - Math.max(0, pose.verticalOffset) * 0.28);
  if (shadowCfg) {
    rig.shadowDisc.position.set(shadowCfg.dx, 0.02, shadowCfg.dz);
    rig.shadowDisc.scale.set(
      shadowScale * shadowCfg.scaleX,
      shadowScale * shadowCfg.scaleZ,
      1
    );
    (rig.shadowDisc.material as THREE.MeshBasicMaterial).opacity = shadowCfg.opacity;
  } else {
    rig.shadowDisc.position.set(0, 0.02, 0);
    rig.shadowDisc.scale.setScalar(shadowScale);
  }
}

const ACTION_BADGE_LABELS: Partial<Record<Player3DActionState, string>> = {
  SPRINT: '⚡ SPRINT',
  DRIBBLE: '👟 DRIBBLE',
  ROULETTE_SKILL: '🌀 SKILL SPIN',
  SHIELD_BALL: '🛡️ SHIELD BALL',
  CALL_FOR_BALL: '🙋‍♂️ MINTA BOLA',
  KICK_SHOT: '🚀 SHOT!',
  CHIP_SHOT: '🎯 CHIP SHOT',
  HEADER_JUMP: '🦅 HEADER!',
  DIVING_HEADER: '🦅 DIVING HEADER!',
  VOLLEY_KICK: '🤸 VOLLEY!',
  BICYCLE_KICK: '🤸‍♂️ SALTO BICYCLE!',
  SLIDE_TACKLE: '💥 SLIDE TACKLE',
  TACKLED_FALL: '⚠️ JATUH DITEKEL',
  GK_DIVE: '🧤 GK SAVE DIVE',
  GK_HOLD: '🧤 GK HOLD',
  GK_PUNCH: '🥊 GK PUNCH!',
  GK_DROP_KICK: '🧤 GK DIST',
  THROW_IN: '✋ THROW-IN',
  PENALTY_RUNUP: '🎯 PENALTI',
  CELEBRATE_SLIDE: '🔥 KNEE SLIDE!',
  CELEBRATE_BACKFLIP: '🤸‍♂️ BACKFLIP SALTO!',
  CELEBRATE_DANCE: '💃 CORNER DANCE!',
  CELEBRATE_ZEN: '🧘‍♂️ ZEN CELEBRATION!',
  CELEBRATE_ARCHER: '🏹 ARCHER BOW!',
};

export const MatchPitch3DCanvas: React.FC<MatchPitch3DCanvasProps> = ({
  snapshotRef,
  cameraPreset,
  onChangeCameraPreset,
  stadiumArch,
  onChangeStadiumArch,
  turfPattern,
  onChangeTurfPattern,
  lightingMode,
  onChangeLightingMode,
  onTriggerWalkout,
  onTriggerVarCheck,
  onTriggerTrophyCeremony,
  showMiniRadar = false,
  onToggleMiniRadar,
  fmDirectorMode,
  onChangeFmDirectorMode,
  fmHighlightReasonLabel,
  isVisible = true,
  onWebGLUnavailable,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onWebGLUnavailableRef = useRef(onWebGLUnavailable);
  onWebGLUnavailableRef.current = onWebGLUnavailable;
  const carrierLabelRef = useRef<HTMLDivElement | null>(null);
  const [activeAdCampaignIdx, setActiveAdCampaignIdx] = useState(0);
  const [liveActionCallout, setLiveActionCallout] = useState<string>('');
  const [showControlsMenu, setShowControlsMenu] = useState(false);
  const [showStadiumCustomizer, setShowStadiumCustomizer] = useState(false);
  const [autoGoalReplayEnabled, setAutoGoalReplayEnabled] = useState<boolean>(
    () => loadMatch3DPreferences().autoGoalReplay
  );
  const [showTacticalOverlay3D, setShowTacticalOverlay3D] = useState<boolean>(
    () => Boolean(loadMatch3DPreferences().tacticalOverlay3D)
  );
  const [resolution3D, setResolution3D] = useState<Resolution3DPreset>(
    () => loadMatch3DPreferences().resolution3D || 'HIGH'
  );
  const [isInstantGoalReplayActive, setIsInstantGoalReplayActive] =
    useState(false);
  const [subBroadcast3D, setSubBroadcast3D] = useState<{
    team: 'HOME' | 'AWAY';
    clubColor: string;
    clubName: string;
    inNum: number;
    inName: string;
    outNum: number;
    outName: string;
  } | null>(null);
  const [cardBroadcast3D, setCardBroadcast3D] = useState<{
    color: 'YELLOW' | 'RED';
    text: string;
  } | null>(null);

  const isVisibleRef = useRef(isVisible);
  isVisibleRef.current = isVisible;
  const wakeRenderLoopRef = useRef<(() => void) | null>(null);
  const applyResolution3DRef = useRef<((preset: Resolution3DPreset) => void) | null>(null);

  useEffect(() => {
    if (isVisible) {
      wakeRenderLoopRef.current?.();
    }
  }, [isVisible]);

  const cameraPresetRef = useRef(cameraPreset);
  cameraPresetRef.current = cameraPreset;
  const stadiumArchRef = useRef(stadiumArch);
  stadiumArchRef.current = stadiumArch;
  const turfPatternRef = useRef(turfPattern);
  turfPatternRef.current = turfPattern;
  const lightingModeRef = useRef(lightingMode);
  lightingModeRef.current = lightingMode;
  const autoGoalReplayRef = useRef(autoGoalReplayEnabled);
  autoGoalReplayRef.current = autoGoalReplayEnabled;
  const showTacticalOverlay3DRef = useRef(showTacticalOverlay3D);
  showTacticalOverlay3DRef.current = showTacticalOverlay3D;
  const resolution3DRef = useRef<Resolution3DPreset>(resolution3D);
  resolution3DRef.current = resolution3D;

  const handleSelectResolution3D = (nextPreset: Resolution3DPreset) => {
    setResolution3D(nextPreset);
    resolution3DRef.current = nextPreset;
    saveMatch3DPreferences({ resolution3D: nextPreset });
    applyResolution3DRef.current?.(nextPreset);
  };

  // Interactive 3D Animation Showcase Trigger so user can test any new 3D animation live on the pitch
  const triggerShowcaseAnimation = (
    kind:
      | 'BICYCLE_KICK'
      | 'DIVING_HEADER'
      | 'ROULETTE_SKILL'
      | 'SLIDE_TACKLE'
      | 'GK_DIVE'
      | 'KICK_SHOT'
      | GoalCelebrationStyle
  ) => {
    const snap = snapshotRef.current;
    const carrier =
      snap.actors.find((a) => a.id === snap.ball.carrierId && a.role !== 'GK') ||
      snap.actors.find((a) => a.team === 'HOME' && a.role === 'FWD') ||
      snap.actors.find((a) => a.role !== 'GK') ||
      snap.actors[0];
    if (!carrier) return;

    if (kind === 'BICYCLE_KICK') {
      snap.goalCelebrationTimer = 0;
      carrier.aerialAction = 'BICYCLE';
      carrier.z = 1.25;
      carrier.kickSwing = 1.0;
      snap.ball.z = 1.35;
      snap.ball.inFlight = true;
      setLiveActionCallout(
        `${carrier.player.name} (#${carrier.shirtNumber}) · 🤸‍♂️ SALTO BICYCLE KICK!`
      );
    } else if (kind === 'DIVING_HEADER') {
      snap.goalCelebrationTimer = 0;
      carrier.aerialAction = 'DIVING_HEADER';
      carrier.z = 0.72;
      snap.ball.z = 0.85;
      snap.ball.inFlight = true;
      setLiveActionCallout(
        `${carrier.player.name} (#${carrier.shirtNumber}) · 🦅 DIVING HEADER!`
      );
    } else if (kind === 'ROULETTE_SKILL') {
      snap.goalCelebrationTimer = 0;
      snap.ball.carrierId = carrier.id;
      snap.ball.inFlight = false;
      carrier.vx = (carrier.facingX || 1) * 5.2;
      carrier.vy = (carrier.facingY || 0) * 5.2;
      setLiveActionCallout(
        `${carrier.player.name} (#${carrier.shirtNumber}) · 🌀 MARSEILLE ROULETTE SPIN!`
      );
    } else if (kind === 'SLIDE_TACKLE') {
      snap.goalCelebrationTimer = 0;
      carrier.slideTackleTimer = 0.75;
      setLiveActionCallout(
        `${carrier.player.name} (#${carrier.shirtNumber}) · 💥 SLIDE TACKLE!`
      );
    } else if (kind === 'GK_DIVE') {
      snap.goalCelebrationTimer = 0;
      const gk = snap.actors.find((a) => a.role === 'GK') || carrier;
      gk.gkDiveTimer = 0.85;
      gk.diveDirY = Math.random() < 0.5 ? -1 : 1;
      gk.diveBallZ = 1.35;
      setLiveActionCallout(
        `${gk.player.name} (#${gk.shirtNumber}) · 🧤 GK FULL-STRETCH SAVE DIVE!`
      );
    } else if (kind === 'KICK_SHOT') {
      snap.goalCelebrationTimer = 0;
      carrier.kickSwing = 1.0;
      snap.ball.inFlight = true;
      snap.ball.vx = (carrier.team === 'HOME' ? 1 : -1) * 24;
      snap.ball.z = 0.9;
      setLiveActionCallout(
        `${carrier.player.name} (#${carrier.shirtNumber}) · 🚀 POWER VOLLEY SHOT!`
      );
    } else {
      // Trigger Goal Celebration Showcase (jumps directly to Close-Up Celebration phase 3.7s!)
      snap.lastScorerId = carrier.id;
      snap.lastScorerName = carrier.player.name;
      snap.lastScorerNumber = carrier.shirtNumber;
      snap.celebratingTeam = carrier.team;
      snap.celebrationStyle = kind;
      snap.goalCelebrationTimer = 3.75;
      snap.lastGoalBadge = `⚽ SELEBRASI ${kind.replace(/_/g, ' ')}`;
    }
  };

  // Interactive Free Orbit Drag / Wheel Zoom state
  const freeOrbitRef = useRef<FreeOrbitCameraParams>({
    azimuthRad: 0.15,
    polarRad: 0.92,
    distance: 46,
  });
  const dragStateRef = useRef<{
    dragging: boolean;
    lastX: number;
    lastY: number;
  }>({
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(200, container.clientWidth || 360);
    const height = Math.max(160, container.clientHeight || 260);

    let renderer: THREE.WebGLRenderer | null = null;
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    let isSoftwareGl = false;
    let pmrem: THREE.PMREMGenerator | null = null;
    let stadiumEnvTex: THREE.Texture | null = null;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });

      gl = renderer.getContext();
      if (!gl || gl.isContextLost()) {
        throw new Error('WebGL context unavailable');
      }
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
        : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software/i.test(unmasked);

      // IMPORTANT: Call setPixelRatio BEFORE setSize so Three.js allocates the WebGL drawing buffer at full target resolution!
      const initialPixelRatio = resolveEffective3DPixelRatio(
        resolution3DRef.current,
        window.devicePixelRatio || 1,
        isSoftwareGl
      );
      renderer.setPixelRatio(initialPixelRatio);
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      if (!isSoftwareGl) {
        renderer.shadowMap.enabled = resolution3DRef.current !== 'LOW';
        renderer.shadowMap.type = THREE.PCFShadowMap;
      }

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
    } catch {
      try {
        renderer?.dispose();
      } catch {
        // ignore
      }
      onWebGLUnavailableRef.current?.();
      return;
    }

    const scene = new THREE.Scene();
    const sceneBgColor = new THREE.Color(0x060b16);
    scene.background = sceneBgColor;
    scene.fog = new THREE.FogExp2(0x060b16, 0.0036);

    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      stadiumEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment =
        resolution3DRef.current === 'LOW' ? null : stadiumEnvTex;
    } catch {
      stadiumEnvTex = null;
      scene.environment = null;
    }

    const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const sharedContactShadowTex = createSoftContactShadowTexture();

    // Procedural Atmospheric Sky Dome (Night UCL / Golden Dusk / Sunny Day)
    let activeSkyTex = createSkyDomeTexture(lightingModeRef.current);
    const skyDomeMat = new THREE.MeshBasicMaterial({
      map: activeSkyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(225, 24, 16),
      skyDomeMat
    );
    scene.add(skyDome);

    // 3D Sky Celestial Disc (Glowing Sun / Sunset Disc / Night Moon synced with lightingMode!)
    const celestialGroup = new THREE.Group();
    const celestialCoreMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      fog: false,
    });
    const celestialCore = new THREE.Mesh(
      new THREE.SphereGeometry(5.2, 20, 20),
      celestialCoreMat
    );
    celestialGroup.add(celestialCore);
    const celestialHaloMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const celestialHalo = new THREE.Mesh(
      new THREE.SphereGeometry(9.6, 18, 18),
      celestialHaloMat
    );
    celestialGroup.add(celestialHalo);
    celestialGroup.position.set(-68, 82, -96);
    scene.add(celestialGroup);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 360);
    camera.position.set(0, 25, 50);
    camera.lookAt(0, 0, 0);

    // Broadcast Stadium Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x14532d, 0.88);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffffff, 1.75);
    sunLight.position.set(36, 58, 30);
    if (!isSoftwareGl) {
      const initPreset = resolution3DRef.current;
      const initShadowRes =
        initPreset === 'ULTRA' ? 2048 : initPreset === 'HIGH' ? 1536 : 1024;
      sunLight.castShadow = initPreset !== 'LOW';
      sunLight.shadow.mapSize.set(initShadowRes, initShadowRes);
      sunLight.shadow.camera.left = -58;
      sunLight.shadow.camera.right = 58;
      sunLight.shadow.camera.top = 38;
      sunLight.shadow.camera.bottom = -38;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.025;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.55);
    rimLight.position.set(-42, 36, -38);
    scene.add(rimLight);

    // 1. PITCH TURF MESH & TECHNICAL SURROUND APRON
    let currentBuiltTurf: Turf3DPatternId = turfPatternRef.current;
    const pitchMat = new THREE.MeshStandardMaterial({
      map: createTurfCanvasTexture(currentBuiltTurf, maxAnisotropy),
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    const pitchMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(114, 76),
      pitchMat
    );
    pitchMesh.rotation.x = -Math.PI / 2;
    pitchMesh.receiveShadow = true;
    scene.add(pitchMesh);

    const innerGrassApron = new THREE.Mesh(
      new THREE.PlaneGeometry(128, 88),
      new THREE.MeshStandardMaterial({
        color: 0x0e5229,
        roughness: 0.94,
        envMapIntensity: 0.2,
      })
    );
    innerGrassApron.rotation.x = -Math.PI / 2;
    innerGrassApron.position.y = -0.015;
    innerGrassApron.receiveShadow = true;
    scene.add(innerGrassApron);

    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.92,
    });
    const apronMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(185, 145),
      apronMat
    );
    apronMesh.rotation.x = -Math.PI / 2;
    apronMesh.position.y = -0.035;
    scene.add(apronMesh);

    // 1B. 4 FLEXIBLE 3D CORNER FLAGS WITH CLUB-COLORED WAVING CLOTH PENNANTS
    const cornerFlags: CornerFlagRig[] = [];
    let activeHomeCornerTex = createCornerFlagTexture('#1d4ed8', '#ffffff');
    let activeAwayCornerTex = createCornerFlagTexture('#dc2626', '#ffffff');
    let lastCornerFlagColorsKey = '';
    const cornerCoords: [number, number, 'HOME' | 'AWAY'][] = [
      [-52.5, -34, 'HOME'],
      [52.5, -34, 'AWAY'],
      [-52.5, 34, 'HOME'],
      [52.5, 34, 'AWAY'],
    ];
    cornerCoords.forEach(([cx, cz, side]) => {
      const pivot = new THREE.Group();
      pivot.position.set(cx, 0, cz);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.04, 1.55, 8),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
      );
      pole.position.y = 0.775;
      pivot.add(pole);

      const clothMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: side === 'HOME' ? activeHomeCornerTex : activeAwayCornerTex,
        side: THREE.DoubleSide,
        roughness: 0.5,
      });
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.48, 0.34),
        clothMat
      );
      cloth.position.set(0.24, 1.38, 0);
      pivot.add(cloth);
      scene.add(pivot);
      cornerFlags.push({ pivot, cloth, clothMat, side, worldX: cx, worldZ: cz });
    });

    // 2. ANIMATED VIDEO LED PERIMETER ADBOARDS
    const adCanvas = document.createElement('canvas');
    adCanvas.width = 1024;
    adCanvas.height = 128;
    const adCtx = adCanvas.getContext('2d')!;
    const adTexture = new THREE.CanvasTexture(adCanvas);
    adTexture.colorSpace = THREE.SRGBColorSpace;
    adTexture.wrapS = THREE.RepeatWrapping;
    adTexture.repeat.set(3, 1);

    const adBoardMat = new THREE.MeshBasicMaterial({
      map: adTexture,
      side: THREE.DoubleSide,
    });

    const adGroup = new THREE.Group();
    const northAd = new THREE.Mesh(
      new THREE.BoxGeometry(106, 1.35, 0.25),
      adBoardMat
    );
    northAd.position.set(0, 0.68, -36.2);
    adGroup.add(northAd);

    const westAd = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 1.35, 68),
      adBoardMat
    );
    westAd.position.set(-55.2, 0.68, 0);
    adGroup.add(westAd);

    const eastAd = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 1.35, 68),
      adBoardMat
    );
    eastAd.position.set(55.2, 0.68, 0);
    adGroup.add(eastAd);
    scene.add(adGroup);

    const drawVideoAdboardFrame = (timeSec: number) => {
      const idx =
        Math.floor(timeSec / 5.5) % LED_ADBOARD_CAMPAIGNS.length;
      const camp = LED_ADBOARD_CAMPAIGNS[idx];

      const grad = adCtx.createLinearGradient(0, 0, 1024, 128);
      grad.addColorStop(0, camp.bgPrimary);
      grad.addColorStop(0.5, camp.bgSecondary);
      grad.addColorStop(1, camp.bgPrimary);
      adCtx.fillStyle = grad;
      adCtx.fillRect(0, 0, 1024, 128);

      const scroll = (timeSec * 140) % 1024;
      adCtx.strokeStyle = camp.accentColor;
      adCtx.lineWidth = 4;
      for (let x = -256; x < 1280; x += 128) {
        const sx = x + (scroll % 128);
        adCtx.beginPath();
        if (camp.pattern === 'DIAGONAL_SPEED') {
          adCtx.moveTo(sx, 128);
          adCtx.lineTo(sx + 56, 0);
        } else if (camp.pattern === 'STARBALL_PULSE') {
          const r = 24 + Math.sin(timeSec * 5 + x) * 10;
          adCtx.arc(sx, 64, r, 0, Math.PI * 2);
        } else {
          adCtx.moveTo(sx, 0);
          adCtx.lineTo(sx, 128);
        }
        adCtx.stroke();
      }

      adCtx.fillStyle = camp.accentColor;
      adCtx.fillRect(24, 24, 190, 80);
      adCtx.fillStyle = '#020617';
      adCtx.font = '900 24px "Inter", system-ui, sans-serif';
      adCtx.textAlign = 'center';
      adCtx.textBaseline = 'middle';
      adCtx.fillText(camp.badgeText, 119, 64);

      const pulse = 1 + Math.sin(timeSec * 6) * 0.03;
      adCtx.save();
      adCtx.translate(580, 46);
      adCtx.scale(pulse, pulse);
      adCtx.fillStyle = camp.textColor;
      adCtx.font = '900 36px "Inter", system-ui, sans-serif';
      adCtx.fillText(`${camp.brand} — ${camp.headline}`, 0, 0);
      adCtx.restore();

      adCtx.fillStyle = camp.accentColor;
      adCtx.font = '700 20px monospace';
      adCtx.fillText(camp.subline, 580, 96);

      adCtx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < 128; y += 6) {
        adCtx.fillRect(0, y, 1024, 2);
      }

      adTexture.needsUpdate = true;
      return idx;
    };

    // 2B. GIANT 3D STADIUM JUMBOTRON SCOREBOARDS (WEST & EAST ROOF SCREENS)
    const jumboCanvas = document.createElement('canvas');
    jumboCanvas.width = 512;
    jumboCanvas.height = 192;
    const jumboCtx = jumboCanvas.getContext('2d')!;
    const jumboTex = new THREE.CanvasTexture(jumboCanvas);
    jumboTex.colorSpace = THREE.SRGBColorSpace;
    const jumboScreenMat = new THREE.MeshBasicMaterial({
      map: jumboTex,
      side: THREE.DoubleSide,
    });
    let lastJumboKey = '';

    const updateJumbotronTexture = (snap: Live3DMatchSnapshot) => {
      const ps = snap.penaltyShootout;
      const psKey = ps?.active
        ? `PS:${ps.round}:${ps.homeScore}:${ps.awayScore}:${ps.homeDots.join('')}:${ps.awayDots.join('')}`
        : '';
      const clockText = snap.stoppageDisplay
        ? snap.stoppageDisplay
        : (snap.officials.stoppageMin || 0) > 0
          ? `${snap.minute}+${snap.officials.stoppageMin}'`
          : `${snap.minute}' LIVE`;
      const key = `${snap.homeName}:${snap.homeScore}:${snap.awayScore}:${snap.awayName}:${clockText}:${snap.goalCelebrationTimer > 0}:${snap.varActive}:${psKey}`;
      if (key === lastJumboKey) return;
      lastJumboKey = key;

      jumboCtx.fillStyle = '#020617';
      jumboCtx.fillRect(0, 0, 512, 192);
      jumboCtx.strokeStyle = ps?.active ? '#f59e0b' : '#38bdf8';
      jumboCtx.lineWidth = 6;
      jumboCtx.strokeRect(4, 4, 504, 184);

      // Competition Header
      jumboCtx.fillStyle = '#0f172a';
      jumboCtx.fillRect(10, 10, 492, 36);
      jumboCtx.fillStyle = ps?.active ? '#fbbf24' : '#38bdf8';
      jumboCtx.font = '900 18px "Inter", system-ui, sans-serif';
      jumboCtx.textAlign = 'center';
      jumboCtx.textBaseline = 'middle';
      jumboCtx.fillText(
        ps?.active
          ? `PENALTY SHOOTOUT · ROUND ${ps.round}`
          : `${snap.competitionName || 'OFFICIAL MATCH'} · ${snap.stageLabel || 'LIVE 3D'}`,
        256,
        28
      );

      if (ps?.active) {
        jumboCtx.fillStyle = snap.homeColorPrimary || '#1d4ed8';
        jumboCtx.fillRect(22, 60, 16, 62);
        jumboCtx.fillStyle = '#f8fafc';
        jumboCtx.font = '900 24px "Inter", system-ui, sans-serif';
        jumboCtx.textAlign = 'left';
        jumboCtx.fillText(snap.homeName.slice(0, 10).toUpperCase(), 48, 86);

        jumboCtx.fillStyle = snap.awayColorPrimary || '#dc2626';
        jumboCtx.fillRect(474, 60, 16, 62);
        jumboCtx.fillStyle = '#f8fafc';
        jumboCtx.textAlign = 'right';
        jumboCtx.fillText(snap.awayName.slice(0, 10).toUpperCase(), 464, 86);

        jumboCtx.fillStyle = '#facc15';
        jumboCtx.font = '900 44px monospace';
        jumboCtx.textAlign = 'center';
        jumboCtx.fillText(`${ps.homeScore} - ${ps.awayScore}`, 256, 88);

        // Penalty Shootout Dots Row
        const totalSlots = Math.max(5, ps.homeDots.length, ps.awayDots.length);
        for (let i = 0; i < Math.min(8, totalSlots); i++) {
          const hd = ps.homeDots[i];
          jumboCtx.fillStyle =
            hd === 'GOAL' ? '#22c55e' : hd === 'MISS' ? '#ef4444' : '#334155';
          jumboCtx.beginPath();
          jumboCtx.arc(62 + i * 24, 152, 8, 0, Math.PI * 2);
          jumboCtx.fill();

          const ad = ps.awayDots[i];
          jumboCtx.fillStyle =
            ad === 'GOAL' ? '#22c55e' : ad === 'MISS' ? '#ef4444' : '#334155';
          jumboCtx.beginPath();
          jumboCtx.arc(450 - i * 24, 152, 8, 0, Math.PI * 2);
          jumboCtx.fill();
        }
        jumboCtx.fillStyle = '#e2e8f0';
        jumboCtx.font = '800 15px monospace';
        jumboCtx.fillText(`FT ${snap.homeScore}-${snap.awayScore}`, 256, 152);
      } else if (snap.goalCelebrationTimer > 0) {
        jumboCtx.fillStyle = '#facc15';
        jumboCtx.font = '900 44px "Inter", system-ui, sans-serif';
        jumboCtx.fillText('⚽ GOOOAAALLL!!!', 256, 96);
        jumboCtx.fillStyle = '#ffffff';
        jumboCtx.font = '800 24px "Inter", system-ui, sans-serif';
        jumboCtx.fillText(
          `${snap.homeName.slice(0, 12)}  ${snap.homeScore} - ${snap.awayScore}  ${snap.awayName.slice(0, 12)}`,
          256,
          150
        );
      } else if (snap.varActive) {
        jumboCtx.fillStyle = '#a855f7';
        jumboCtx.font = '900 40px "Inter", system-ui, sans-serif';
        jumboCtx.fillText('📺 VAR CHECK IN PROGRESS', 256, 104);
      } else {
        // Home Club Block
        jumboCtx.fillStyle = snap.homeColorPrimary || '#1d4ed8';
        jumboCtx.fillRect(22, 62, 16, 68);
        jumboCtx.fillStyle = '#f8fafc';
        jumboCtx.font = '900 26px "Inter", system-ui, sans-serif';
        jumboCtx.textAlign = 'left';
        jumboCtx.fillText(snap.homeName.slice(0, 10).toUpperCase(), 48, 96);

        // Away Club Block
        jumboCtx.fillStyle = snap.awayColorPrimary || '#dc2626';
        jumboCtx.fillRect(474, 62, 16, 68);
        jumboCtx.fillStyle = '#f8fafc';
        jumboCtx.textAlign = 'right';
        jumboCtx.fillText(snap.awayName.slice(0, 10).toUpperCase(), 464, 96);

        // Score & Clock Center (including Injury/Stoppage Time!)
        jumboCtx.fillStyle = '#10b981';
        jumboCtx.font = '900 48px monospace';
        jumboCtx.textAlign = 'center';
        jumboCtx.fillText(`${snap.homeScore} - ${snap.awayScore}`, 256, 94);

        jumboCtx.fillStyle = clockText.includes('+') ? '#fb923c' : '#facc15';
        jumboCtx.font = '900 24px monospace';
        jumboCtx.fillText(clockText, 256, 154);
      }

      jumboTex.needsUpdate = true;
    };

    // 3. DEFORMABLE 3D GOALS
    const deformableNets: DeformableGoalNet[] = [];
    const buildGoal3D = (side: 'LEFT' | 'RIGHT') => {
      const sign = side === 'LEFT' ? -1 : 1;
      const goalX = sign * 52.5;
      const goalWidth = 7.32;
      const goalHeight = 2.44;
      const goalDepth = 2.1;

      const postMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.2,
        metalness: 0.4,
      });

      const goalGroup = new THREE.Group();
      const postGeo = new THREE.CylinderGeometry(0.08, 0.08, goalHeight, 12);
      const postA = new THREE.Mesh(postGeo, postMat);
      postA.position.set(goalX, goalHeight / 2, -goalWidth / 2);
      postA.castShadow = true;
      goalGroup.add(postA);

      const postB = new THREE.Mesh(postGeo, postMat);
      postB.position.set(goalX, goalHeight / 2, goalWidth / 2);
      postB.castShadow = true;
      goalGroup.add(postB);

      const crossbar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, goalWidth + 0.16, 12),
        postMat
      );
      crossbar.rotation.x = Math.PI / 2;
      crossbar.position.set(goalX, goalHeight, 0);
      crossbar.castShadow = true;
      goalGroup.add(crossbar);

      const stanchionMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.65,
        roughness: 0.35,
      });
      const backBar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, goalWidth, 8),
        stanchionMat
      );
      backBar.rotation.x = Math.PI / 2;
      backBar.position.set(goalX + sign * goalDepth, 0.06, 0);
      goalGroup.add(backBar);

      // Angled Rear Goal Stanchion Struts (authentic stadium goal frame)
      [-goalWidth / 2, goalWidth / 2].forEach((zEnd) => {
        const topSupport = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, goalDepth * 0.85, 8),
          stanchionMat
        );
        topSupport.rotation.z = Math.PI / 2;
        topSupport.position.set(goalX + sign * (goalDepth * 0.42), goalHeight - 0.04, zEnd);
        goalGroup.add(topSupport);

        const rearDrop = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, goalHeight * 1.05, 8),
          stanchionMat
        );
        rearDrop.position.set(goalX + sign * (goalDepth * 0.92), goalHeight / 2, zEnd);
        rearDrop.rotation.z = sign * 0.18;
        goalGroup.add(rearDrop);
      });

      const netGeo = new THREE.BoxGeometry(
        goalDepth,
        goalHeight,
        goalWidth,
        8,
        8,
        14
      );
      const netMat = new THREE.MeshBasicMaterial({
        color: 0xf1f5f9,
        wireframe: true,
        transparent: true,
        opacity: 0.56,
      });
      // Hide the open front goal mouth face and the bottom grass floor face so shots enter a truly open goal!
      // BoxGeometry material indices: 0:+X, 1:-X, 2:+Y(top), 3:-Y(bottom), 4:+Z(side), 5:-Z(side)
      const invisibleNetMat = new THREE.MeshBasicMaterial({ visible: false });
      const frontMouthFaceIdx = side === 'RIGHT' ? 1 : 0;
      const netMaterials = [
        frontMouthFaceIdx === 0 ? invisibleNetMat : netMat,
        frontMouthFaceIdx === 1 ? invisibleNetMat : netMat,
        netMat,
        invisibleNetMat,
        netMat,
        netMat,
      ];
      const netMesh = new THREE.Mesh(netGeo, netMaterials);
      netMesh.position.set(
        goalX + (sign * goalDepth) / 2,
        goalHeight / 2,
        0
      );
      goalGroup.add(netMesh);

      const posAttr = netGeo.attributes.position as THREE.BufferAttribute;
      deformableNets.push({
        mesh: netMesh,
        basePositions: Float32Array.from(posAttr.array as ArrayLike<number>),
        side,
        settled: true,
      });

      scene.add(goalGroup);
      return goalGroup;
    };
    const leftGoalGroup = buildGoal3D('LEFT');
    const rightGoalGroup = buildGoal3D('RIGHT');

    // 4. CUSTOMIZABLE 3D STADIUM ARCHITECTURE BOWL, DYNAMIC CROWD, JUMBOTRONS & DUGOUTS
    const stadiumGroup = new THREE.Group();
    scene.add(stadiumGroup);
    let currentBuiltStadiumKey: string | null = null;
    let activeCrowdInst: THREE.InstancedMesh | null = null;
    let activeCrowdHeadInst: THREE.InstancedMesh | null = null;
    const crowdSlots: CrowdSpectatorSlot[] = [];

    let activeStandTexA: THREE.CanvasTexture | null = null;
    let activeStandTexB: THREE.CanvasTexture | null = null;
    let activeUltrasTexHome: THREE.CanvasTexture | null = null;
    let activeUltrasTexAway: THREE.CanvasTexture | null = null;

    const disposeGroupChildren = (root: THREE.Object3D) => {
      const disposedMats = new Set<THREE.Material>();
      while (root.children.length > 0) {
        const child = root.children[0];
        root.remove(child);
        child.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
            mesh.geometry.dispose();
          }
          const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
          if (Array.isArray(mat)) {
            for (let i = 0; i < mat.length; i++) {
              if (mat[i] && !disposedMats.has(mat[i])) {
                disposedMats.add(mat[i]);
                mat[i].dispose();
              }
            }
          } else if (mat && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose();
          }
        });
      }
    };

    const rebuildStadiumArchitecture = (
      archId: Stadium3DArchitectureId,
      homeClubColor: string,
      homeClubSecondary: string,
      awayClubColor: string,
      awayClubSecondary: string,
      homeClubName = 'HOME',
      awayClubName = 'AWAY'
    ) => {
      const prevBenchSubs = (stadiumGroup.userData.benchSubs || []) as {
        rig: ArticulatedRig;
        team: 'HOME' | 'AWAY';
        seatIdx: number;
      }[];
      prevBenchSubs.forEach((b) => disposeArticulatedRigTextures(b.rig));
      stadiumGroup.userData.benchSubs = [];
      disposeGroupChildren(stadiumGroup);
      crowdSlots.length = 0;
      activeStandTexA?.dispose();
      activeStandTexB?.dispose();
      activeUltrasTexHome?.dispose();
      activeUltrasTexAway?.dispose();

      const spec =
        STADIUM_3D_PRESETS.find((p) => p.id === archId) ||
        STADIUM_3D_PRESETS[0];

      activeStandTexA = createStadiumStandTexture(
        spec.seatPrimary,
        homeClubColor || spec.seatPrimary,
        awayClubColor || '#dc2626'
      );
      activeStandTexB = createStadiumStandTexture(
        spec.seatSecondary,
        homeClubColor || spec.seatPrimary,
        homeClubSecondary || '#e2e8f0'
      );
      activeUltrasTexHome = makeUltrasBannerTexture(
        homeClubName,
        homeClubColor || spec.seatPrimary,
        homeClubSecondary || '#ffffff'
      );
      activeUltrasTexAway = makeUltrasBannerTexture(
        awayClubName,
        awayClubColor || '#dc2626',
        awayClubSecondary || '#ffffff'
      );

      const standMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(spec.facadeColor),
        roughness: 0.82,
        envMapIntensity: 0.28,
      });
      const fasciaMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.55,
        metalness: 0.35,
      });
      const tierSeatMatA = new THREE.MeshStandardMaterial({
        map: activeStandTexA,
        color: 0xffffff,
        roughness: 0.92,
        envMapIntensity: 0.2,
      });
      const tierSeatMatB = new THREE.MeshStandardMaterial({
        map: activeStandTexB,
        color: 0xe2e8f0,
        roughness: 0.92,
        envMapIntensity: 0.2,
      });

      if (spec.hasRunningTrack) {
        const trackMesh = new THREE.Mesh(
          new THREE.RingGeometry(42, 54, 48),
          new THREE.MeshStandardMaterial({
            color: 0x991b1b,
            roughness: 0.85,
          })
        );
        trackMesh.rotation.x = -Math.PI / 2;
        trackMesh.scale.set(1.38, 0.92, 1);
        trackMesh.position.y = -0.015;
        stadiumGroup.add(trackMesh);
      }

      // Stepped / Raked Multi-Tier Stadium Bowl (replaces flat single cubes with authentic terraced seating + angled corner bowls!)
      for (let tier = 0; tier < spec.tiers; tier++) {
        const distOffset = tier * 8.2;
        const baseElev = tier * 5.8;
        const mat = tier % 2 === 0 ? tierSeatMatA : tierSeatMatB;

        // Build 3 raked riser steps per tier for unmistakable stadium terracing
        for (let step = 0; step < 3; step++) {
          const stepH = 1.95;
          const stepY = baseElev + step * 1.85 + stepH * 0.5;
          const stepDepth = 3.1;
          const stepInset = distOffset + step * 2.7;

          if (tier === 0 && step < 2) {
            const leftN = new THREE.Mesh(
              new THREE.BoxGeometry(52, stepH, stepDepth),
              mat
            );
            leftN.position.set(-30, stepY, -40.8 - stepInset);
            stadiumGroup.add(leftN);

            const rightN = new THREE.Mesh(
              new THREE.BoxGeometry(52, stepH, stepDepth),
              mat
            );
            rightN.position.set(30, stepY, -40.8 - stepInset);
            stadiumGroup.add(rightN);
          } else {
            const northStep = new THREE.Mesh(
              new THREE.BoxGeometry(116 + stepInset * 0.8, stepH, stepDepth),
              mat
            );
            northStep.position.set(0, stepY, -40.8 - stepInset);
            stadiumGroup.add(northStep);
          }

          const westStep = new THREE.Mesh(
            new THREE.BoxGeometry(stepDepth, stepH, 80 + stepInset * 0.7),
            mat
          );
          westStep.position.set(-60.8 - stepInset, stepY, 0);
          stadiumGroup.add(westStep);

          const eastStep = new THREE.Mesh(
            new THREE.BoxGeometry(stepDepth, stepH, 80 + stepInset * 0.7),
            mat
          );
          eastStep.position.set(60.8 + stepInset, stepY, 0);
          stadiumGroup.add(eastStep);

          // Low-profile terraced South Stand (max ~3.6m high so elevated broadcast camera at y=22..24.5 NEVER clips!)
          if (tier === 0 && step < 2) {
            const southStep = new THREE.Mesh(
              new THREE.BoxGeometry(112, 1.65, 2.8),
              mat
            );
            southStep.position.set(0, 0.85 + step * 1.35, 41.2 + step * 2.5);
            stadiumGroup.add(southStep);
          }
        }

        // Angled 45-degree Corner Bowl Stands connecting North/West/East/South into a complete cauldron!
        const cornerHeight = 5.4;
        const cornerY = baseElev + cornerHeight * 0.5;
        const cornerDistX = 59.5 + distOffset;
        const cornerDistZ = 40.5 + distOffset;
        const cornerPositions: [number, number, number][] = [
          [-cornerDistX, -cornerDistZ, Math.PI / 4],
          [cornerDistX, -cornerDistZ, -Math.PI / 4],
          [-cornerDistX, cornerDistZ, -Math.PI / 4],
          [cornerDistX, cornerDistZ, Math.PI / 4],
        ];
        cornerPositions.forEach(([cx, cz, rot]) => {
          // Keep south corners lower on upper tiers so camera sightlines stay wide open
          if (cz > 0 && tier > 0) return;
          const cornerBowl = new THREE.Mesh(
            new THREE.BoxGeometry(14.5, cz > 0 ? 3.2 : cornerHeight, 8.2),
            mat
          );
          cornerBowl.position.set(cx, cz > 0 ? 1.6 : cornerY, cz);
          cornerBowl.rotation.y = rot;
          stadiumGroup.add(cornerBowl);
        });

        // Tier Divider Fascia + Club-Colored Ultras Banners
        if (tier > 0) {
          const fasciaN = new THREE.Mesh(
            new THREE.BoxGeometry(118 + distOffset * 0.6, 1.15, 0.5),
            fasciaMat
          );
          fasciaN.position.set(0, baseElev + 0.4, -39.2 - distOffset);
          stadiumGroup.add(fasciaN);

          const bannerN = new THREE.Mesh(
            new THREE.PlaneGeometry(24, 1.1),
            new THREE.MeshBasicMaterial({ map: activeUltrasTexHome })
          );
          bannerN.position.set(-28, baseElev + 0.4, -38.9 - distOffset);
          stadiumGroup.add(bannerN);

          const bannerN2 = new THREE.Mesh(
            new THREE.PlaneGeometry(24, 1.1),
            new THREE.MeshBasicMaterial({ map: activeUltrasTexHome })
          );
          bannerN2.position.set(28, baseElev + 0.4, -38.9 - distOffset);
          stadiumGroup.add(bannerN2);

          // West (Home End) & East (Away End) Ultras Tifo Fascia Banners
          const bannerW = new THREE.Mesh(
            new THREE.PlaneGeometry(26, 1.2),
            new THREE.MeshBasicMaterial({ map: activeUltrasTexHome })
          );
          bannerW.position.set(-59.1 - distOffset, baseElev + 0.45, 0);
          bannerW.rotation.y = Math.PI / 2;
          stadiumGroup.add(bannerW);

          const bannerE = new THREE.Mesh(
            new THREE.PlaneGeometry(26, 1.2),
            new THREE.MeshBasicMaterial({ map: activeUltrasTexAway })
          );
          bannerE.position.set(59.1 + distOffset, baseElev + 0.45, 0);
          bannerE.rotation.y = -Math.PI / 2;
          stadiumGroup.add(bannerE);
        }

        if (tier === 0) {
          const tunnelFrame = new THREE.Mesh(
            new THREE.BoxGeometry(8.5, 4.8, 10),
            standMat
          );
          tunnelFrame.position.set(0, 2.4, -44);
          stadiumGroup.add(tunnelFrame);

          const tunnelDark = new THREE.Mesh(
            new THREE.PlaneGeometry(6.2, 3.8),
            new THREE.MeshBasicMaterial({ color: 0x020617 })
          );
          tunnelDark.position.set(0, 1.9, -38.9);
          stadiumGroup.add(tunnelDark);
        }
      }

      // Composite 3D Pitchside TV Broadcast Cameramen & Photographers behind both goals!
      const camBodyMat = new THREE.MeshStandardMaterial({
        color: 0x090d16,
        roughness: 0.4,
        metalness: 0.55,
      });
      const camLensMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.2,
        metalness: 0.85,
      });
      const tallyRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const opVestMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b, // Hi-vis media photographer vest
        roughness: 0.72,
      });
      const opSkinMat = new THREE.MeshStandardMaterial({
        color: 0xe0b291,
        roughness: 0.55,
      });
      const cameraRigPositions: [number, number, number][] = [
        [-56.8, -11.5, Math.PI / 2 - 0.18],
        [-56.8, 11.5, Math.PI / 2 + 0.18],
        [56.8, -11.5, -Math.PI / 2 + 0.18],
        [56.8, 11.5, -Math.PI / 2 - 0.18],
        [-22, -36.8, 0],
        [22, -36.8, 0],
      ];
      const photographerFlashes: THREE.Mesh[] = [];
      const flashStrobeMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flashStrobeGeo = new THREE.SphereGeometry(0.42, 8, 8);
      cameraRigPositions.forEach(([px, pz, rotY]) => {
        const rigGrp = new THREE.Group();
        rigGrp.position.set(px, 0, pz);
        rigGrp.rotation.y = rotY;

        // Tripod column + 3 legs
        const triStem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.08, 1.15, 6),
          camBodyMat
        );
        triStem.position.y = 0.58;
        rigGrp.add(triStem);

        // Broadcast TV Camera housing + telephoto hood + glowing red ON-AIR tally light
        const camBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.28, 0.54),
          camBodyMat
        );
        camBox.position.set(0, 1.24, 0.04);
        rigGrp.add(camBox);

        const camLens = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.075, 0.42, 10),
          camLensMat
        );
        camLens.rotation.x = Math.PI / 2;
        camLens.position.set(0, 1.24, 0.44);
        rigGrp.add(camLens);

        const flashBulb = new THREE.Mesh(flashStrobeGeo, flashStrobeMat);
        flashBulb.position.set(0, 1.36, 0.62);
        flashBulb.visible = false;
        rigGrp.add(flashBulb);
        photographerFlashes.push(flashBulb);

        const tally = new THREE.Mesh(
          new THREE.SphereGeometry(0.032, 6, 6),
          tallyRedMat
        );
        tally.position.set(0, 1.41, 0.18);
        rigGrp.add(tally);

        // Seated cameraman / photojournalist in hi-vis media bib
        const opTorso = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.16, 0.52, 8),
          opVestMat
        );
        opTorso.position.set(0, 0.78, -0.45);
        rigGrp.add(opTorso);

        const opHead = new THREE.Mesh(
          new THREE.SphereGeometry(0.135, 8, 8),
          opSkinMat
        );
        opHead.position.set(0, 1.18, -0.42);
        rigGrp.add(opHead);

        stadiumGroup.add(rigGrp);
      });
      stadiumGroup.userData.photographerFlashes = photographerFlashes;

      // Dynamic Jumping Two-Part Humanoid 3D Crowd Spectators (Torso + Head InstancedMeshes!)
      const crowdCount = 760;
      const crowdTorsoGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.56, 6);
      const crowdTorsoMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const crowdInst = new THREE.InstancedMesh(
        crowdTorsoGeo,
        crowdTorsoMat,
        crowdCount
      );
      const crowdHeadGeo = new THREE.SphereGeometry(0.155, 6, 6);
      const crowdHeadMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const crowdHeadInst = new THREE.InstancedMesh(
        crowdHeadGeo,
        crowdHeadMat,
        crowdCount
      );
      const dummy = new THREE.Object3D();
      const headDummy = new THREE.Object3D();
      const cColor = new THREE.Color();
      const headPalette = [
        new THREE.Color('#f1c29b'),
        new THREE.Color('#d9a077'),
        new THREE.Color('#a46c49'),
        new THREE.Color('#5a3925'),
        new THREE.Color('#18181b'),
      ];
      const homePrimaryCol = new THREE.Color(homeClubColor || spec.seatPrimary);
      const homeSecondaryCol = new THREE.Color(homeClubSecondary || '#f8fafc');
      const awayPrimaryCol = new THREE.Color(awayClubColor || '#dc2626');
      const awaySecondaryCol = new THREE.Color(awayClubSecondary || '#f8fafc');

      for (let i = 0; i < crowdCount; i++) {
        const tier = i % spec.tiers;
        const step = (i >> 2) % 3;
        const stepInset = tier * 8.2 + step * 2.7;
        const y = tier * 5.8 + step * 1.85 + 2.25;
        let x = 0;
        let z = 0;
        let rotY = 0;
        if (i < 340) {
          x = (i / 340 - 0.5) * 108;
          if (tier === 0 && Math.abs(x) < 5.5) x += x >= 0 ? 6.5 : -6.5;
          z = -40.8 - stepInset;
          rotY = 0;
        } else if (i < 530) {
          x = -60.8 - stepInset;
          z = ((i - 340) / 190 - 0.5) * 74;
          rotY = Math.PI / 2;
        } else if (i < 720) {
          x = 60.8 + stepInset;
          z = ((i - 530) / 190 - 0.5) * 74;
          rotY = -Math.PI / 2;
        } else {
          // Corner bowl ultras spectators
          const cIdx = i - 720;
          const isLeft = cIdx % 2 === 0;
          const frac = (Math.floor(cIdx / 2) / 20) - 0.5;
          x = (isLeft ? -57.5 : 57.5) + frac * 7.5;
          z = -39.5 - step * 1.8;
          rotY = isLeft ? Math.PI / 4 : -Math.PI / 4;
        }
        crowdSlots.push({ x, baseY: y, z, rotY });
        dummy.position.set(x, y, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.updateMatrix();
        crowdInst.setMatrixAt(i, dummy.matrix);

        headDummy.position.set(x, y + 0.42, z);
        headDummy.updateMatrix();
        crowdHeadInst.setMatrixAt(i, headDummy.matrix);
        crowdHeadInst.setColorAt(i, headPalette[i % headPalette.length]);

        const crowdRole = resolveCrowdSpectatorColorRole(i, crowdCount);
        if (crowdRole === 'AWAY_PRIMARY') {
          crowdInst.setColorAt(i, awayPrimaryCol);
        } else if (crowdRole === 'AWAY_SECONDARY') {
          crowdInst.setColorAt(i, awaySecondaryCol);
        } else if (crowdRole === 'HOME_PRIMARY') {
          crowdInst.setColorAt(i, homePrimaryCol);
        } else if (crowdRole === 'HOME_SECONDARY') {
          crowdInst.setColorAt(i, homeSecondaryCol);
        } else {
          crowdInst.setColorAt(i, cColor.set(spec.seatPrimary));
        }
      }
      crowdInst.instanceMatrix.needsUpdate = true;
      if (crowdInst.instanceColor) crowdInst.instanceColor.needsUpdate = true;
      crowdHeadInst.instanceMatrix.needsUpdate = true;
      if (crowdHeadInst.instanceColor) crowdHeadInst.instanceColor.needsUpdate = true;
      stadiumGroup.add(crowdInst);
      stadiumGroup.add(crowdHeadInst);
      activeCrowdInst = crowdInst;
      activeCrowdHeadInst = crowdHeadInst;

      const roofY = 7 + spec.tiers * 6.2;
      const roofBaseCol = new THREE.Color(spec.roofColor).lerp(
        new THREE.Color(0x0f172a),
        0.72
      );
      const roofMat = new THREE.MeshStandardMaterial({
        color: roofBaseCol,
        metalness: 0.42,
        roughness: 0.58,
        envMapIntensity: 0.32,
        transparent: spec.hasGlowingDome,
        opacity: spec.hasGlowingDome ? 0.86 : 1,
      });
      const trussMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        metalness: 0.72,
        roughness: 0.34,
      });
      const roofLedMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
      });

      const northDepth = 18 * spec.roofCoverage;
      const northRoof = new THREE.Mesh(
        new THREE.BoxGeometry(144, 1.15, northDepth),
        roofMat
      );
      northRoof.position.set(0, roofY, -46);
      stadiumGroup.add(northRoof);
      // Angled cantilevered leading canopy + underside floodlight LED strip + steel truss ribs (North)
      const northCantilever = new THREE.Mesh(
        new THREE.BoxGeometry(144, 0.55, 4.6),
        trussMat
      );
      northCantilever.position.set(0, roofY - 0.55, -46 + northDepth * 0.5 + 1.9);
      northCantilever.rotation.x = 0.14;
      stadiumGroup.add(northCantilever);
      const northLedStrip = new THREE.Mesh(
        new THREE.BoxGeometry(138, 0.24, 0.36),
        roofLedMat
      );
      northLedStrip.position.set(0, roofY - 0.95, -46 + northDepth * 0.5 + 3.4);
      stadiumGroup.add(northLedStrip);
      const northTrussGeo = new THREE.BoxGeometry(0.7, 1.15, northDepth + 4.4);
      for (let tx = -60; tx <= 60; tx += 15) {
        const rib = new THREE.Mesh(northTrussGeo, trussMat);
        rib.position.set(tx, roofY + 0.78, -44.2);
        stadiumGroup.add(rib);
      }

      const sideDepth = 18 * spec.roofCoverage;
      const westRoof = new THREE.Mesh(
        new THREE.BoxGeometry(sideDepth, 1.15, 104),
        roofMat
      );
      westRoof.position.set(-66, roofY, 0);
      stadiumGroup.add(westRoof);
      const westCantilever = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.55, 104),
        trussMat
      );
      westCantilever.position.set(-66 + sideDepth * 0.5 + 1.8, roofY - 0.55, 0);
      westCantilever.rotation.z = -0.14;
      stadiumGroup.add(westCantilever);
      const westLedStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.24, 98),
        roofLedMat
      );
      westLedStrip.position.set(-66 + sideDepth * 0.5 + 3.2, roofY - 0.95, 0);
      stadiumGroup.add(westLedStrip);

      const eastRoof = new THREE.Mesh(
        new THREE.BoxGeometry(sideDepth, 1.15, 104),
        roofMat
      );
      eastRoof.position.set(66, roofY, 0);
      stadiumGroup.add(eastRoof);
      const eastCantilever = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 0.55, 104),
        trussMat
      );
      eastCantilever.position.set(66 - sideDepth * 0.5 - 1.8, roofY - 0.55, 0);
      eastCantilever.rotation.z = 0.14;
      stadiumGroup.add(eastCantilever);
      const eastLedStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.24, 98),
        roofLedMat
      );
      eastLedStrip.position.set(66 - sideDepth * 0.5 - 3.2, roofY - 0.95, 0);
      stadiumGroup.add(eastLedStrip);

      const sideTrussGeo = new THREE.BoxGeometry(sideDepth + 4.0, 1.15, 0.7);
      for (let tz = -42; tz <= 42; tz += 14) {
        const wRib = new THREE.Mesh(sideTrussGeo, trussMat);
        wRib.position.set(-64.2, roofY + 0.78, tz);
        stadiumGroup.add(wRib);
        const eRib = new THREE.Mesh(sideTrussGeo, trussMat);
        eRib.position.set(64.2, roofY + 0.78, tz);
        stadiumGroup.add(eRib);
      }

      // Giant Hanging 3D Stadium Jumbotron Scoreboards (North-West & North-East Corners)
      const makeJumboBoard = (jx: number, jz: number, rotY: number) => {
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(14.5, 5.6, 0.7),
          standMat
        );
        frame.position.set(jx, roofY - 3.6, jz);
        frame.rotation.y = rotY;
        const screen = new THREE.Mesh(
          new THREE.PlaneGeometry(13.8, 5.0),
          jumboScreenMat
        );
        screen.position.z = 0.38;
        frame.add(screen);
        stadiumGroup.add(frame);
      };
      makeJumboBoard(-44, -38, 0.38);
      makeJumboBoard(44, -38, -0.38);

      if (spec.hasIconicArch) {
        const archMesh = new THREE.Mesh(
          new THREE.TorusGeometry(76, 1.45, 16, 64, Math.PI),
          new THREE.MeshStandardMaterial({
            color: 0xf8fafc,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.45,
            metalness: 0.85,
            roughness: 0.2,
          })
        );
        archMesh.position.set(0, 12, -22);
        archMesh.rotation.x = -0.22;
        stadiumGroup.add(archMesh);
      }

      if (spec.hasGlowingDome) {
        const domeRing = new THREE.Mesh(
          new THREE.TorusGeometry(78, 3.8, 16, 64),
          new THREE.MeshStandardMaterial({
            color: homePrimaryCol,
            emissive: homePrimaryCol,
            emissiveIntensity: 0.65,
            roughness: 0.25,
          })
        );
        domeRing.rotation.x = Math.PI / 2;
        domeRing.scale.set(1.12, 0.78, 1);
        domeRing.position.y = roofY - 1.5;
        stadiumGroup.add(domeRing);
      }

      const floodlightBeamMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.055,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const floodlightBeams: THREE.Mesh[] = [];
      const corners = [
        [-64, -44],
        [64, -44],
        [-64, 44],
        [64, 44],
      ];
      corners.forEach(([cx, cz]) => {
        const mast = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.95, 36, 10),
          standMat
        );
        mast.position.set(cx, 18, cz);
        stadiumGroup.add(mast);

        const lightBank = new THREE.Mesh(
          new THREE.BoxGeometry(5.8, 3.0, 1.2),
          new THREE.MeshBasicMaterial({ color: 0xfefce8 })
        );
        lightBank.position.set(cx, 36, cz);
        lightBank.lookAt(0, 0, 0);
        stadiumGroup.add(lightBank);

        // Volumetric Stadium Floodlight Haze Cone pointing toward pitch center
        const beamGeo = new THREE.ConeGeometry(16, 48, 16, 1, true);
        beamGeo.translate(0, -24, 0);
        const beamMesh = new THREE.Mesh(beamGeo, floodlightBeamMat);
        beamMesh.position.set(cx, 35.5, cz);
        beamMesh.lookAt(cx * 0.25, 0, cz * 0.2);
        beamMesh.rotateX(-Math.PI / 2);
        beamMesh.name = 'FLOODLIGHT_BEAM';
        stadiumGroup.add(beamMesh);
        floodlightBeams.push(beamMesh);
      });
      stadiumGroup.userData.floodlightBeams = floodlightBeams;
      stadiumGroup.userData.floodlightBeamMat = floodlightBeamMat;

      // Home & Away Technical Area Modern Tinted-Glass Dugouts + Seated 3D Bench Substitutes
      const benchSubsList: {
        rig: ArticulatedRig;
        team: 'HOME' | 'AWAY';
        seatIdx: number;
        baseX: number;
      }[] = [];
      const buildDugoutWithBenchSubs = (
        xPos: number,
        teamCol: string,
        teamId: 'HOME' | 'AWAY'
      ) => {
        const dugout = new THREE.Group();
        const frameMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.5,
          metalness: 0.4,
        });
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          transparent: true,
          opacity: 0.36,
          roughness: 0.18,
          metalness: 0.2,
        });
        // Rear dark dugout wall
        const rearWall = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, 2.0, 0.12),
          frameMat
        );
        rearWall.position.set(xPos, 1.0, -36.1);
        dugout.add(rearWall);

        // Tinted glass shelter roof + side panels
        const roofGlass = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, 0.12, 1.85),
          glassMat
        );
        roofGlass.position.set(xPos, 2.05, -35.25);
        dugout.add(roofGlass);

        // Crisp club-colored header bar along dugout front roof edge
        const teamHeader = new THREE.Mesh(
          new THREE.BoxGeometry(7.25, 0.22, 0.14),
          new THREE.MeshStandardMaterial({
            color: new THREE.Color(teamCol),
            roughness: 0.45,
          })
        );
        teamHeader.position.set(xPos, 2.08, -34.35);
        dugout.add(teamHeader);

        // Bench seat row
        const bench = new THREE.Mesh(
          new THREE.BoxGeometry(6.6, 0.38, 0.55),
          frameMat
        );
        bench.position.set(xPos, 0.32, -35.4);
        dugout.add(bench);

        // 5 Seated Bench Substitute Figures inside each Dugout (lightweight procedural LOD — skips 73-bone GLB overhead!)
        for (let b = 0; b < 5; b++) {
          const bx = xPos - 2.4 + b * 1.2;
          const benchRig = createArticulatedFootballerRig(
            teamCol,
            '#0f172a',
            true,
            undefined,
            true
          );
          benchRig.assignedNumber = 12 + b;
          benchRig.shadowDisc.visible = false;
          benchRig.root.position.set(bx, 0.04, -35.28);
          benchRig.smoothPelvisY = 0.56;
          benchRig.smoothYaw = (b - 2) * 0.06;
          benchRig.smoothTorsoPitch = -0.06;
          benchRig.smoothHeadPitch = 0.05;
          benchRig.smoothHeadYaw = (2 - b) * 0.08;
          benchRig.smoothLSPitch = -0.38;
          benchRig.smoothLSRoll = 0.12;
          benchRig.smoothLElbow = -0.55;
          benchRig.smoothRSPitch = -0.38;
          benchRig.smoothRSRoll = -0.12;
          benchRig.smoothRElbow = -0.55;
          benchRig.smoothLHPitch = -1.42;
          benchRig.smoothLHRoll = 0.06;
          benchRig.smoothLKnee = 1.42;
          benchRig.smoothRHPitch = -1.42;
          benchRig.smoothRHRoll = -0.06;
          benchRig.smoothRKnee = 1.42;

          benchRig.pelvis.position.y = 0.56;
          benchRig.pelvis.rotation.set(-0.06, (b - 2) * 0.06, 0, 'YXZ');
          benchRig.leftShoulder.rotation.set(-0.38, 0, 0.12);
          benchRig.leftElbow.rotation.x = -0.55;
          benchRig.rightShoulder.rotation.set(-0.38, 0, -0.12);
          benchRig.rightElbow.rotation.x = -0.55;
          benchRig.leftHip.rotation.set(-1.42, 0, 0.06);
          benchRig.leftKnee.rotation.x = 1.42;
          benchRig.rightHip.rotation.set(-1.42, 0, -0.06);
          benchRig.rightKnee.rotation.x = 1.42;

          dugout.add(benchRig.root);
          benchSubsList.push({
            rig: benchRig,
            team: teamId,
            seatIdx: b,
            baseX: bx,
          });
        }

        stadiumGroup.add(dugout);
      };
      buildDugoutWithBenchSubs(-12, homeClubColor || '#1d4ed8', 'HOME');
      buildDugoutWithBenchSubs(12, awayClubColor || '#dc2626', 'AWAY');
      stadiumGroup.userData.benchSubs = benchSubsList;
    };

    // 4B. 2 ARTICULATED 3D TOUCHLINE MANAGERS (sideline procedural LOD for high FPS)
    const homeManagerRig = createArticulatedFootballerRig(
      '#1e293b',
      '#0f172a',
      true,
      sharedContactShadowTex,
      true
    );
    const awayManagerRig = createArticulatedFootballerRig(
      '#27272a',
      '#090d16',
      true,
      sharedContactShadowTex,
      true
    );
    scene.add(homeManagerRig.root);
    scene.add(awayManagerRig.root);

    // 4C. SUBSTITUTION WALK-ON / WALK-OFF PLAYERS AT HALFWAY TOUCHLINE
    const subOutRig = createArticulatedFootballerRig(
      '#1d4ed8',
      '#ffffff',
      false,
      sharedContactShadowTex
    );
    const subInRig = createArticulatedFootballerRig(
      '#1d4ed8',
      '#ffffff',
      false,
      sharedContactShadowTex
    );
    subOutRig.root.visible = false;
    subInRig.root.visible = false;
    scene.add(subOutRig.root);
    scene.add(subInRig.root);

    // 4D. 2 ANIMATED PITCHSIDE WARM-UP SUBSTITUTES IN NEON TRAINING BIBS BESIDE DUGOUTS (sideline procedural LOD)
    const homeWarmupRig = createArticulatedFootballerRig(
      '#a3e635',
      '#0f172a',
      true,
      sharedContactShadowTex,
      true
    );
    homeWarmupRig.bootMat.color.set('#38bdf8');
    const awayWarmupRig = createArticulatedFootballerRig(
      '#fb923c',
      '#0f172a',
      true,
      sharedContactShadowTex,
      true
    );
    awayWarmupRig.bootMat.color.set('#facc15');
    scene.add(homeWarmupRig.root);
    scene.add(awayWarmupRig.root);

    // 5. SIDELINE 3D VAR MONITOR BOOTH (North touchline at x=4.2, clear of center tunnel & trophy plinth, facing pitch)
    const varBoothGroup = new THREE.Group();
    varBoothGroup.position.set(4.2, 0, -35.0);
    const varPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 1.35, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6 })
    );
    varPedestal.position.y = 0.68;
    varBoothGroup.add(varPedestal);

    const varHood = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.75, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    varHood.position.set(0, 1.45, 0);
    varBoothGroup.add(varHood);

    const varScreenMat = new THREE.MeshBasicMaterial({ color: 0x0284c7 });
    const varScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.58),
      varScreenMat
    );
    varScreen.position.set(0, 1.45, 0.235);
    varScreen.rotation.y = 0;
    varBoothGroup.add(varScreen);

    const varTopSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.22, 0.15),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    varTopSign.position.set(0, 1.92, 0);
    varBoothGroup.add(varTopSign);
    scene.add(varBoothGroup);

    // 6. 22 ARTICULATED 3D PLAYERS + 4 MATCH OFFICIALS
    const playerRigs = new Map<string, ArticulatedRig>();

    const refereeRig = createArticulatedFootballerRig(
      '#111827',
      '#030712',
      true,
      sharedContactShadowTex
    );
    const refCardMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const refCardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.18, 0.02),
      refCardMat
    );
    refCardMesh.position.set(0, -0.28, 0.06);
    refCardMesh.visible = false;
    refereeRig.rightElbow.add(refCardMesh);
    refereeRig.cardOrFlagMesh = refCardMesh;
    scene.add(refereeRig.root);

    const createLinesmanRig = () => {
      const rig = createArticulatedFootballerRig(
        '#0f172a',
        '#020617',
        true,
        sharedContactShadowTex,
        true
      );
      const flagGroup = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.48, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      flagGroup.position.set(0, -0.35, 0.12);
      rig.rightElbow.add(flagGroup);
      rig.cardOrFlagMesh = flagGroup;
      scene.add(rig.root);
      return rig;
    };
    const linesmanTopRig = createLinesmanRig();
    const linesmanBotRig = createLinesmanRig();

    const fourthOfficialRig = createArticulatedFootballerRig(
      '#1e293b',
      '#090d16',
      true,
      sharedContactShadowTex,
      true
    );
    const subBoardMat = new THREE.MeshBasicMaterial({
      map: makeFourthOfficialLedTexture(10, 14),
    });
    const subBoardMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.34, 0.05),
      subBoardMat
    );
    subBoardMesh.position.set(0, 0.92, 0.24);
    subBoardMesh.visible = false;
    fourthOfficialRig.pelvis.add(subBoardMesh);
    fourthOfficialRig.cardOrFlagMesh = subBoardMesh;
    scene.add(fourthOfficialRig.root);
    let lastSubBoardKey = '10:14';

    // 7. PATTERNED 3D MATCH BALL (FIFA Size 5 proportional radius 0.135m) + SOFT GROUND SHADOW + CLEAN FLIGHT TRAIL
    const BALL_RADIUS = 0.135;
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 24),
      new THREE.MeshStandardMaterial({
        map: makePatternedMatchBallTexture(),
        roughness: 0.22,
        metalness: 0.08,
      })
    );
    ballMesh.castShadow = true;
    scene.add(ballMesh);

    const ballShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.46),
      new THREE.MeshBasicMaterial({
        map: sharedContactShadowTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.y = 0.025;
    scene.add(ballShadow);

    // 8-segment Subtle Translucent 3D Ball Motion Trail (clears automatically on teleports)
    const BALL_TRAIL_LEN = 8;
    const ballTrailMeshes = Array.from({ length: BALL_TRAIL_LEN }, (_, idx) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.095 * (1 - idx / BALL_TRAIL_LEN), 10, 10),
        new THREE.MeshBasicMaterial({
          color: 0xfef3c7,
          transparent: true,
          opacity: 0.28 * (1 - idx / BALL_TRAIL_LEN),
          depthWrite: false,
        })
      );
      m.visible = false;
      scene.add(m);
      return m;
    });
    const ballTrailHistory: { x: number; y: number; z: number }[] = [];
    const smoothBallPos = new THREE.Vector3(0, BALL_RADIUS, 0);
    let ballPosInitialized = false;

    // 7B. 3D REFEREE VANISHING SPRAY FOAM (GOAL-AIMED CURVED WALL ARC) & LANDING DUST RING
    const vanishingSprayGroup = new THREE.Group();
    const sprayBallRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.58, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    sprayBallRing.rotation.x = -Math.PI / 2;
    sprayBallRing.position.y = 0.03;
    vanishingSprayGroup.add(sprayBallRing);

    const sprayWallPivot = new THREE.Group();
    const sprayFoamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    // Slightly curved 3-segment referee vanishing spray foam arc perpendicular to the goal vector
    const sprayCenterSeg = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 2.2), sprayFoamMat);
    sprayCenterSeg.rotation.x = -Math.PI / 2;
    sprayCenterSeg.position.set(0, 0.032, 0);
    sprayWallPivot.add(sprayCenterSeg);
    const sprayWingA = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.45), sprayFoamMat);
    sprayWingA.rotation.x = -Math.PI / 2;
    sprayWingA.rotation.z = 0.16;
    sprayWingA.position.set(-0.14, 0.032, -1.78);
    sprayWallPivot.add(sprayWingA);
    const sprayWingB = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 1.45), sprayFoamMat);
    sprayWingB.rotation.x = -Math.PI / 2;
    sprayWingB.rotation.z = -0.16;
    sprayWingB.position.set(-0.14, 0.032, 1.78);
    sprayWallPivot.add(sprayWingB);
    vanishingSprayGroup.add(sprayWallPivot);
    vanishingSprayGroup.visible = false;
    scene.add(vanishingSprayGroup);

    // Lofted Ball Touchdown Turf Dust Ring
    const ballLandingRingMat = new THREE.MeshBasicMaterial({
      color: 0xd1fae5,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const ballLandingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.44, 24),
      ballLandingRingMat
    );
    ballLandingRing.rotation.x = -Math.PI / 2;
    ballLandingRing.position.y = 0.034;
    ballLandingRing.visible = false;
    scene.add(ballLandingRing);
    let wasBallHighInAir = false;
    let ballLandingRingTimer = 0;

    // Pre-Match Walkout Official Match Ball Plinth (Composite 4-part pedestal beside center lineup!)
    const walkoutBallPlinthGroup = new THREE.Group();
    const plinthBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.34, 0.88, 18),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        metalness: 0.65,
        roughness: 0.28,
      })
    );
    plinthBase.position.y = 0.44;
    walkoutBallPlinthGroup.add(plinthBase);
    const plinthBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.255, 0.27, 0.1, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    plinthBand.position.y = 0.62;
    walkoutBallPlinthGroup.add(plinthBand);
    const plinthCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.032, 10, 24),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        metalness: 0.9,
        roughness: 0.18,
      })
    );
    plinthCollar.rotation.x = Math.PI / 2;
    plinthCollar.position.y = 0.89;
    walkoutBallPlinthGroup.add(plinthCollar);
    const plinthBall = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 20, 20),
      ballMesh.material
    );
    plinthBall.position.y = 1.04;
    walkoutBallPlinthGroup.add(plinthBall);
    walkoutBallPlinthGroup.position.set(0, 0, -8.2);
    walkoutBallPlinthGroup.visible = false;
    scene.add(walkoutBallPlinthGroup);

    // 7B-2. 3D TACTICAL AR OVERLAYS (Defensive Line Ribbons + Color-Coded Player Stamina Rings)
    const tacticalArGroup = new THREE.Group();
    const homeDefLineMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const homeDefLineRibbon = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 68),
      homeDefLineMat
    );
    homeDefLineRibbon.rotation.x = -Math.PI / 2;
    homeDefLineRibbon.position.y = 0.038;
    tacticalArGroup.add(homeDefLineRibbon);

    const awayDefLineMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const awayDefLineRibbon = new THREE.Mesh(
      new THREE.PlaneGeometry(0.32, 68),
      awayDefLineMat
    );
    awayDefLineRibbon.rotation.x = -Math.PI / 2;
    awayDefLineRibbon.position.y = 0.038;
    tacticalArGroup.add(awayDefLineRibbon);

    const STAMINA_RING_MAX = 24;
    const staminaRingGeo = new THREE.RingGeometry(0.46, 0.57, 20);
    staminaRingGeo.rotateX(-Math.PI / 2);
    const staminaRingInst = new THREE.InstancedMesh(
      staminaRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
      STAMINA_RING_MAX
    );
    staminaRingInst.frustumCulled = false;
    tacticalArGroup.add(staminaRingInst);
    tacticalArGroup.visible = false;
    scene.add(tacticalArGroup);
    const staminaColorScratch = new THREE.Color();
    const staminaDummy = new THREE.Object3D();

    // Pass / Cross Target Landing Ring on Turf
    const targetLandingRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.85, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
      })
    );
    targetLandingRing.rotation.x = -Math.PI / 2;
    targetLandingRing.position.y = 0.03;
    targetLandingRing.visible = false;
    scene.add(targetLandingRing);

    // Active Ball Carrier Turf Halo Ring
    const carrierHaloRing = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.68, 24),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    carrierHaloRing.rotation.x = -Math.PI / 2;
    carrierHaloRing.position.y = 0.03;
    carrierHaloRing.visible = false;
    scene.add(carrierHaloRing);

    // 7C. 3D VIRTUAL BROADCAST OFFSIDE LASER LINE (Red Attacker Line + Cyan Defender Line during Offside/VAR!)
    const offsideLineGroup = new THREE.Group();
    const offsideRedMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const offsideRedPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 68),
      offsideRedMat
    );
    offsideRedPlane.rotation.x = -Math.PI / 2;
    offsideRedPlane.position.y = 0.048;
    offsideLineGroup.add(offsideRedPlane);

    const offsideCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const offsideCyanPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 68),
      offsideCyanMat
    );
    offsideCyanPlane.rotation.x = -Math.PI / 2;
    offsideCyanPlane.position.set(0.36, 0.046, 0);
    offsideLineGroup.add(offsideCyanPlane);
    offsideLineGroup.visible = false;
    scene.add(offsideLineGroup);

    // 7D. ROLLING ~3.8s GOAL ACTION REPLAY RING BUFFER (Records real build-up, shot, GK dive & net impact!)
    const MAX_REPLAY_FRAMES = 95;
    const goalReplayBuffer: GoalReplayFrame[] = [];
    let frozenGoalReplayFrames: GoalReplayFrame[] = [];
    let lastReplaySampleSec = -1;
    let replayFrozenForCurrentGoal = false;
    let postGoalCaptureElapsed = 0;

    // 8. TURF / SLIDE-TACKLE PARTICLE POOL
    const turfParticlesCount = 60;
    const turfGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    const turfMat = new THREE.MeshBasicMaterial({ color: 0x15803d });
    const turfInst = new THREE.InstancedMesh(
      turfGeo,
      turfMat,
      turfParticlesCount
    );
    const turfPositions = Array.from({ length: turfParticlesCount }, () => ({
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
    }));
    scene.add(turfInst);
    let turfCursor = 0;

    const spawnTurfSpray = (wx: number, wz: number) => {
      for (let k = 0; k < 2; k++) {
        const p = turfPositions[turfCursor];
        turfCursor = (turfCursor + 1) % turfParticlesCount;
        p.x = wx + (Math.random() - 0.5) * 0.4;
        p.y = 0.12;
        p.z = wz + (Math.random() - 0.5) * 0.4;
        p.vx = (Math.random() - 0.5) * 2.5;
        p.vy = 1.4 + Math.random() * 1.8;
        p.vz = (Math.random() - 0.5) * 2.5;
        p.life = 0.45;
      }
    };

    // 8A-2. GOALPOST WOODWORK METALLIC SPARK BURST POOL + ZERO-GC SCRATCH VECTORS
    const SPARK_COUNT = 32;
    const sparkInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.18),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      SPARK_COUNT
    );
    const sparkParticles = Array.from({ length: SPARK_COUNT }, () => ({
      x: 0,
      y: -10,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
    }));
    scene.add(sparkInst);
    let sparkCursor = 0;
    let lastWoodworkSparkTime = -1;
    const spawnWoodworkSparks = (wx: number, wy: number, wz: number) => {
      for (let k = 0; k < 14; k++) {
        const sp = sparkParticles[sparkCursor];
        sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
        sp.x = wx;
        sp.y = wy;
        sp.z = wz;
        sp.vx = (wx > 0 ? -1 : 1) * (2.2 + Math.random() * 4.5);
        sp.vy = 1.5 + Math.random() * 4.2;
        sp.vz = (Math.random() - 0.5) * 6.0;
        sp.life = 0.35 + Math.random() * 0.25;
      }
    };
    const _gloveL = new THREE.Vector3();
    const _gloveR = new THREE.Vector3();
    let wasReplayActiveLastFrame = false;

    // 8B. 3D WEATHER PARTICLES (3D RAIN STREAKS & 3D SNOWFLAKES) + ULTRAS PYRO FLARE SMOKE
    const WEATHER_COUNT = 260;
    const rainInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.015, 0.015, 1.35, 4),
      new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.45,
      }),
      WEATHER_COUNT
    );
    rainInst.visible = false;
    scene.add(rainInst);

    const snowInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.09, 6, 6),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
      }),
      WEATHER_COUNT
    );
    snowInst.visible = false;
    scene.add(snowInst);

    const weatherDrops = Array.from({ length: WEATHER_COUNT }, (_, idx) => ({
      x: ((idx * 17) % 120) - 60,
      y: (idx * 7) % 28,
      z: ((idx * 23) % 80) - 40,
      speed: 18 + (idx % 5) * 3,
    }));

    // Ultras Goal Pyro Flares & Smoke Plumes behind both goals
    const PYRO_COUNT = 36;
    const pyroSmokeInst = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.65, 10, 10),
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.42,
      }),
      PYRO_COUNT
    );
    pyroSmokeInst.visible = false;
    scene.add(pyroSmokeInst);

    // 9. AUTHENTIC 3D TROPHY PODIUM CEREMONY & SIDELINE TROPHY PEDESTAL
    const trophyStageGroup = new THREE.Group();
    scene.add(trophyStageGroup);
    let currentBuiltTrophyKey = '';
    let activeTrophyMeshGroup: THREE.Group | null = null;
    let sidelineTrophyGroup: THREE.Group | null = null;

    const confettiCount = 220;
    const confettiInst = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.18, 0.12),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
      }),
      confettiCount
    );
    confettiInst.visible = false;
    scene.add(confettiInst);

    const ensureAuthenticTrophyBuilt = (snap: Live3DMatchSnapshot) => {
      const spec = resolveAuthenticTrophy3DSpec(
        snap.competitionName,
        snap.stageLabel
      );
      const key = `${spec.archetype}:${snap.homeColorPrimary}:${snap.awayColorPrimary}`;
      if (key === currentBuiltTrophyKey) return;
      currentBuiltTrophyKey = key;

      disposeGroupChildren(trophyStageGroup);

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.38, 1.1, 20),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.5,
          roughness: 0.3,
        })
      );
      pedestal.position.set(0, 0.55, -33.2);
      trophyStageGroup.add(pedestal);

      sidelineTrophyGroup = buildAuthenticTrophy3DGroup(
        spec.archetype,
        spec.primaryMetal,
        spec.secondaryMetal,
        spec.ribbonColorA,
        spec.ribbonColorB
      );
      sidelineTrophyGroup.position.set(0, 1.1, -33.2);
      sidelineTrophyGroup.scale.setScalar(spec.heightScale);
      trophyStageGroup.add(sidelineTrophyGroup);

      const ceremonyStage = new THREE.Group();
      ceremonyStage.name = 'CEREMONY_PODIUM';
      const podiumBase = new THREE.Mesh(
        new THREE.BoxGeometry(9.5, 0.42, 4.2),
        new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          metalness: 0.6,
          roughness: 0.3,
        })
      );
      podiumBase.position.y = 0.21;
      ceremonyStage.add(podiumBase);

      const goldTrim = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.08, 4.3),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          metalness: 0.9,
          roughness: 0.2,
        })
      );
      goldTrim.position.y = 0.43;
      ceremonyStage.add(goldTrim);

      const championsArch = new THREE.Mesh(
        new THREE.TorusGeometry(4.4, 0.18, 12, 36, Math.PI),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xd97706,
          emissiveIntensity: 0.35,
          metalness: 0.9,
          roughness: 0.2,
        })
      );
      championsArch.position.set(0, 0.4, -1.6);
      ceremonyStage.add(championsArch);

      activeTrophyMeshGroup = buildAuthenticTrophy3DGroup(
        spec.archetype,
        spec.primaryMetal,
        spec.secondaryMetal,
        spec.ribbonColorA,
        spec.ribbonColorB
      );
      activeTrophyMeshGroup.scale.setScalar(spec.heightScale * 1.25);
      activeTrophyMeshGroup.position.set(0, 2.35, 0.35);
      ceremonyStage.add(activeTrophyMeshGroup);

      ceremonyStage.visible = false;
      trophyStageGroup.add(ceremonyStage);
    };

    // Pre-allocate helpers outside render loop
    const camTargetPos = new THREE.Vector3(0, 25, 50);
    const camTargetLook = new THREE.Vector3(0, 0, 0);
    const currentLookAt = new THREE.Vector3(0, 0, 0);
    const projVec = new THREE.Vector3();
    const particleDummy = new THREE.Object3D();
    const confettiDummy = new THREE.Object3D();
    const crowdDummy = new THREE.Object3D();
    const weatherDummy = new THREE.Object3D();

    let lastTimeMs = performance.now();
    let lastAdIdx = -1;
    let lastAdDrawMs = 0;
    let frameCounter = 0;
    let turfParticlesWereActive = false;
    let lastActionLabel = '';
    let lastActionUpdateMs = 0;
    let lastReplayBannerState = false;
    let lastSubOverlayKey = '';
    let lastCardOverlayKey = '';
    let wasGoalCloseUpLastFrame = false;
    let lastAppliedWeather = '';
    let lastCameraPhase: 'NORMAL' | 'GOAL_IMPACT' | 'GOAL_CLOSEUP' | 'GOAL_REPLAY' = 'NORMAL';
    let lastAppliedLighting: Stadium3DLightingId | null = null;
    let wasVisibleLastFrame = false;
    let simAnimSec = 0;
    let disposed = false;
    let rafId = 0;

    const afterDraw = isSoftwareGl
      ? (cb: () => void) => {
          const sync = (gl as WebGL2RenderingContext).fenceSync(
            (gl as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
            0
          );
          if (!sync) {
            setTimeout(cb, 80);
            return;
          }
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const r = (gl as WebGL2RenderingContext).clientWaitSync(
              sync,
              0,
              0
            );
            if (
              r === (gl as WebGL2RenderingContext).CONDITION_SATISFIED ||
              r === (gl as WebGL2RenderingContext).ALREADY_SIGNALED
            ) {
              (gl as WebGL2RenderingContext).deleteSync(sync);
              setTimeout(cb, 80);
            } else {
              setTimeout(poll, 16);
            }
          };
          setTimeout(poll, 16);
        }
      : (cb: () => void) => {
          rafId = requestAnimationFrame(cb);
        };

    let idleTimeoutId: number | null = null;
    const tick = () => {
      if (disposed) return;
      if (!isVisibleRef.current) {
        wasVisibleLastFrame = false;
        // Zero-Lag WebGL Keep-Alive: stay warm in GPU memory at ~0% render cost while in 2D mode
        idleTimeoutId = window.setTimeout(tick, 120);
        return;
      }
      const justBecameVisible = !wasVisibleLastFrame;
      wasVisibleLastFrame = true;
      idleTimeoutId = null;
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.004, (nowMs - lastTimeMs) / 1000));
      lastTimeMs = nowMs;
      const timeSec = nowMs / 1000;

      const snap = snapshotRef.current;

      const stadiumKey = `${stadiumArchRef.current}:${snap.homeColorPrimary || '#1d4ed8'}:${snap.homeColorSecondary || '#ffffff'}:${snap.awayColorPrimary || '#dc2626'}:${snap.awayColorSecondary || '#ffffff'}:${snap.homeName || 'HOME'}:${snap.awayName || 'AWAY'}`;
      if (currentBuiltStadiumKey !== stadiumKey) {
        currentBuiltStadiumKey = stadiumKey;
        rebuildStadiumArchitecture(
          stadiumArchRef.current,
          snap.homeColorPrimary || '#1d4ed8',
          snap.homeColorSecondary || '#ffffff',
          snap.awayColorPrimary || '#dc2626',
          snap.awayColorSecondary || '#ffffff',
          snap.homeName || 'HOME',
          snap.awayName || 'AWAY'
        );
        lastAppliedLighting = null; // Re-apply floodlight beam visibility on rebuild
      }

      if (currentBuiltTurf !== turfPatternRef.current) {
        currentBuiltTurf = turfPatternRef.current;
        const oldMap = pitchMat.map;
        pitchMat.map = createTurfCanvasTexture(currentBuiltTurf, maxAnisotropy);
        pitchMat.needsUpdate = true;
        oldMap?.dispose();
      }

      // Apply Lighting Preset + Sky Dome + Volumetric Floodlights ONLY when changed (zero per-frame GC!)
      if (lastAppliedLighting !== lightingModeRef.current) {
        lastAppliedLighting = lightingModeRef.current;
        const nextSkyTex = createSkyDomeTexture(lastAppliedLighting);
        skyDomeMat.map = nextSkyTex;
        skyDomeMat.needsUpdate = true;
        activeSkyTex.dispose();
        activeSkyTex = nextSkyTex;

        const beams = (stadiumGroup.userData.floodlightBeams || []) as THREE.Mesh[];
        const beamMat = stadiumGroup.userData.floodlightBeamMat as THREE.MeshBasicMaterial | undefined;

        if (lastAppliedLighting === 'SUNNY_DAY') {
          sceneBgColor.setHex(0x38bdf8);
          if (scene.fog instanceof THREE.FogExp2) {
            scene.fog.color.setHex(0xbae6fd);
            scene.fog.density = 0.0014;
          }
          hemiLight.color.setHex(0xe0f2fe);
          hemiLight.groundColor.setHex(0x14532d);
          hemiLight.intensity = 0.64;
          sunLight.intensity = 1.42;
          sunLight.color.setHex(0xfffbeb);
          rimLight.intensity = 0.28;
          celestialGroup.position.set(72, 92, -88);
          celestialCoreMat.color.setHex(0xfffbeb);
          celestialHaloMat.color.setHex(0xfef08a);
          celestialHaloMat.opacity = 0.36;
          beams.forEach((b) => {
            b.visible = false;
          });
        } else if (lastAppliedLighting === 'GOLDEN_DUSK') {
          sceneBgColor.setHex(0x1e1b4b);
          if (scene.fog instanceof THREE.FogExp2) {
            scene.fog.color.setHex(0x431407);
            scene.fog.density = 0.0024;
          }
          hemiLight.color.setHex(0xfed7aa);
          hemiLight.groundColor.setHex(0x14532d);
          hemiLight.intensity = 0.68;
          sunLight.intensity = 1.48;
          sunLight.color.setHex(0xfdba74);
          rimLight.intensity = 0.42;
          celestialGroup.position.set(94, 24, -80);
          celestialCoreMat.color.setHex(0xfb923c);
          celestialHaloMat.color.setHex(0xf97316);
          celestialHaloMat.opacity = 0.44;
          if (beamMat) {
            beamMat.color.setHex(0xfef3c7);
            beamMat.opacity = 0.045;
          }
          beams.forEach((b) => {
            b.visible = true;
          });
        } else {
          sceneBgColor.setHex(0x030712);
          if (scene.fog instanceof THREE.FogExp2) {
            scene.fog.color.setHex(0x040916);
            scene.fog.density = 0.003;
          }
          hemiLight.color.setHex(0x64748b);
          hemiLight.groundColor.setHex(0x062115);
          hemiLight.intensity = 0.34;
          sunLight.intensity = 1.18;
          sunLight.color.setHex(0xe0f2fe);
          rimLight.intensity = 0.65;
          celestialGroup.position.set(-68, 82, -96);
          celestialCoreMat.color.setHex(0xe2e8f0);
          celestialHaloMat.color.setHex(0x94a3b8);
          celestialHaloMat.opacity = 0.24;
          if (beamMat) {
            beamMat.color.setHex(0xe0f2fe);
            beamMat.opacity = 0.085;
          }
          beams.forEach((b) => {
            b.visible = true;
          });
        }
      }

      // Update Rotating Video LED Adboards (throttled to ~12 FPS to avoid 60/sec 1024x128 GPU texture uploads) & Giant Stadium Jumbotrons
      frameCounter++;
      if (nowMs - lastAdDrawMs >= 85 || lastAdDrawMs === 0) {
        lastAdDrawMs = nowMs;
        const adIdx = drawVideoAdboardFrame(timeSec);
        if (adIdx !== lastAdIdx) {
          lastAdIdx = adIdx;
          setActiveAdCampaignIdx(adIdx);
        }
      }
      updateJumbotronTexture(snap);

      // Update Dynamic Jumping Two-Part Humanoid 3D Crowd (throttled to every 3rd frame in normal play, every 2nd in goal celebrations)
      const bWx = snap.ball.x - 52.5;
      const bWz = snap.ball.y - 34;
      const crowdStep =
        snap.goalCelebrationTimer > 0 || snap.trophyCeremonyActive ? 2 : 3;
      if (
        activeCrowdInst &&
        crowdSlots.length > 0 &&
        (frameCounter % crowdStep === 0 || justBecameVisible)
      ) {
        for (let i = 0; i < crowdSlots.length; i++) {
          const slot = crowdSlots[i];
          const wave = computeCrowdJumpWave(
            i,
            snap.goalCelebrationTimer,
            snap.trophyCeremonyActive,
            bWx,
            timeSec
          );
          const cy = slot.baseY + wave.jumpY;
          crowdDummy.position.set(slot.x, cy, slot.z);
          crowdDummy.rotation.set(0, slot.rotY, wave.waveArmTilt * 0.35);
          crowdDummy.updateMatrix();
          activeCrowdInst.setMatrixAt(i, crowdDummy.matrix);
          if (activeCrowdHeadInst) {
            crowdDummy.position.set(slot.x, cy + 0.42, slot.z);
            crowdDummy.rotation.set(0, slot.rotY, 0);
            crowdDummy.updateMatrix();
            activeCrowdHeadInst.setMatrixAt(i, crowdDummy.matrix);
          }
        }
        activeCrowdInst.instanceMatrix.needsUpdate = true;
        if (activeCrowdHeadInst) {
          activeCrowdHeadInst.instanceMatrix.needsUpdate = true;
        }
      }

      // Record Fallback Rolling Goal Replay Ring Buffer only when simulation-clock buffer isn't supplied & match isn't paused
      const hasExternalReplay = Boolean(
        snap.goalReplayFrames && snap.goalReplayFrames.length >= 4
      );
      const isGoalNow = snap.goalCelebrationTimer > 0 && !snap.trophyCeremonyActive;
      if (!hasExternalReplay) {
        if (!isGoalNow) {
          replayFrozenForCurrentGoal = false;
          postGoalCaptureElapsed = 0;
          if (
            !snap.isMatchPaused &&
            !snap.trophyCeremonyActive &&
            snap.walkoutTimer <= 0 &&
            timeSec - lastReplaySampleSec >= 0.04
          ) {
            lastReplaySampleSec = timeSec;
            goalReplayBuffer.push({
              timestampSec: timeSec,
              ball: {
                x: snap.ball.x,
                y: snap.ball.y,
                z: snap.ball.z,
                vx: snap.ball.vx,
                vy: snap.ball.vy,
                vz: snap.ball.vz,
                spinAngle: snap.ball.spinAngle,
                carrierId: snap.ball.carrierId,
                inFlight: Boolean(snap.ball.inFlight),
              },
              goalNetRipple: { ...snap.goalNetRipple },
              actors: snap.actors.map((a) => ({
                id: a.id,
                x: a.x,
                y: a.y,
                z: a.z,
                vx: a.vx,
                vy: a.vy,
                facingX: a.facingX,
                facingY: a.facingY,
                stridePhase: a.stridePhase,
                kickSwing: a.kickSwing,
                gkDiveTimer: a.gkDiveTimer,
                gkPunchTimer: a.gkPunchTimer || 0,
                diveDirY: a.diveDirY,
                diveBallZ: a.diveBallZ,
                slideTackleTimer: a.slideTackleTimer,
                knockedDownTimer: a.knockedDownTimer,
                aerialAction: a.aerialAction,
              })),
            });
            if (goalReplayBuffer.length > MAX_REPLAY_FRAMES) {
              goalReplayBuffer.shift();
            }
          }
        } else if (!replayFrozenForCurrentGoal && !snap.isMatchPaused) {
          postGoalCaptureElapsed += dt;
          if (timeSec - lastReplaySampleSec >= 0.035) {
            lastReplaySampleSec = timeSec;
            goalReplayBuffer.push({
              timestampSec: timeSec,
              ball: {
                x: snap.ball.x,
                y: snap.ball.y,
                z: snap.ball.z,
                vx: snap.ball.vx,
                vy: snap.ball.vy,
                vz: snap.ball.vz,
                spinAngle: snap.ball.spinAngle,
                carrierId: snap.ball.carrierId,
                inFlight: Boolean(snap.ball.inFlight),
              },
              goalNetRipple: { ...snap.goalNetRipple },
              actors: snap.actors.map((a) => ({
                id: a.id,
                x: a.x,
                y: a.y,
                z: a.z,
                vx: a.vx,
                vy: a.vy,
                facingX: a.facingX,
                facingY: a.facingY,
                stridePhase: a.stridePhase,
                kickSwing: a.kickSwing,
                gkDiveTimer: a.gkDiveTimer,
                gkPunchTimer: a.gkPunchTimer || 0,
                diveDirY: a.diveDirY,
                diveBallZ: a.diveBallZ,
                slideTackleTimer: a.slideTackleTimer,
                knockedDownTimer: a.knockedDownTimer,
                aerialAction: a.aerialAction,
              })),
            });
            if (goalReplayBuffer.length > MAX_REPLAY_FRAMES) {
              goalReplayBuffer.shift();
            }
          }
          if (postGoalCaptureElapsed >= 0.28) {
            frozenGoalReplayFrames = goalReplayBuffer.slice();
            replayFrozenForCurrentGoal = true;
          }
        }
      } else {
        replayFrozenForCurrentGoal = false;
        postGoalCaptureElapsed = 0;
      }

      // Compute unified 3-act Goal Sequence phase & Slow-Motion 3D Goal Action Replay state
      const effectiveReplayFrames = hasExternalReplay
        ? (snap.goalReplayFrames as GoalReplayFrame[])
        : frozenGoalReplayFrames;
      const goalSideForReplay: 'LEFT' | 'RIGHT' =
        snap.goalNetRipple.side ||
        (snap.celebratingTeam === 'HOME' ? 'RIGHT' : 'LEFT');
      const goalSeq = evaluateGoalSequencePhase(
        snap.trophyCeremonyActive ? 0 : snap.goalCelebrationTimer,
        autoGoalReplayRef.current,
        effectiveReplayFrames.length >= 4
      );
      const isSlowMoReplayNow = goalSeq.isGoalReplay;
      const slowMoReplayProgress = goalSeq.replayProgress;
      const activeReplayFrame = isSlowMoReplayNow
        ? sampleGoalReplayFrame(effectiveReplayFrames, slowMoReplayProgress)
        : null;
      const didReplayTransition = Boolean(activeReplayFrame) !== wasReplayActiveLastFrame;
      wasReplayActiveLastFrame = Boolean(activeReplayFrame);
      if (!snap.isMatchPaused || isSlowMoReplayNow || snap.walkoutTimer > 0 || snap.trophyCeremonyActive) {
        simAnimSec += isSlowMoReplayNow ? dt * 0.5 : dt;
      }
      const replayActorMap = new Map<string, GoalReplayFrame['actors'][number]>();
      if (activeReplayFrame) {
        for (let r = 0; r < activeReplayFrame.actors.length; r++) {
          replayActorMap.set(activeReplayFrame.actors[r].id, activeReplayFrame.actors[r]);
        }
      }
      const effBall = activeReplayFrame ? activeReplayFrame.ball : snap.ball;
      const effNetRipple = activeReplayFrame
        ? activeReplayFrame.goalNetRipple
        : snap.goalNetRipple;
      const effBallWx = effBall.x - 52.5;
      const effBallWz = effBall.y - 34;

      // Ultras Pyro Flare Smoke behind goals on Goal Scored or Trophy Ceremony (cleanly hidden during Replay!)
      if (!activeReplayFrame && (snap.goalCelebrationTimer > 0 || snap.trophyCeremonyActive)) {
        pyroSmokeInst.visible = true;
        for (let i = 0; i < PYRO_COUNT; i++) {
          const sideSign = i % 2 === 0 ? -1 : 1;
          const px = sideSign * 58 + Math.sin(timeSec * 3 + i) * 1.2;
          const py = 1.5 + ((timeSec * 3.5 + i * 0.4) % 9.5);
          const pz = ((i % 18) - 9) * 3.2;
          weatherDummy.position.set(px, py, pz);
          weatherDummy.scale.setScalar(0.6 + (py / 9.5) * 1.6);
          weatherDummy.updateMatrix();
          pyroSmokeInst.setMatrixAt(i, weatherDummy.matrix);
        }
        pyroSmokeInst.instanceMatrix.needsUpdate = true;
      } else {
        pyroSmokeInst.visible = false;
      }

      // Update 3D Weather Particles (3D Rain Streaks & 3D Snowflakes) + Dynamic Wet Rain Specular Sheen
      const isRain3D = snap.weather === 'RAINY_STORM';
      const isSnow3D = snap.weather === 'SNOW_WINTER';
      if (lastAppliedWeather !== snap.weather) {
        lastAppliedWeather = snap.weather;
        pitchMat.roughness = isRain3D ? 0.36 : isSnow3D ? 0.96 : 0.9;
        pitchMat.envMapIntensity = isRain3D ? 0.88 : 0.22;
        pitchMat.needsUpdate = true;
        (innerGrassApron.material as THREE.MeshStandardMaterial).roughness = isRain3D
          ? 0.42
          : 0.94;
      }
      turfMat.color.setHex(
        isRain3D ? 0xbae6fd : isSnow3D ? 0xf8fafc : 0x15803d
      );
      rainInst.visible = isRain3D;
      snowInst.visible = isSnow3D;
      if (isRain3D || isSnow3D) {
        const targetInst = isRain3D ? rainInst : snowInst;
        const weatherDt = !snap.isMatchPaused || isSlowMoReplayNow ? (isSlowMoReplayNow ? dt * 0.5 : dt) : 0;
        for (let i = 0; i < WEATHER_COUNT; i++) {
          const drop = weatherDrops[i];
          drop.y -= weatherDt * (isRain3D ? drop.speed : drop.speed * 0.25);
          if (drop.y < 0) drop.y = 26;
          const swayX = isSnow3D ? Math.sin(simAnimSec * 2 + i) * 0.8 : 0;
          weatherDummy.position.set(drop.x + swayX, drop.y, drop.z);
          weatherDummy.rotation.set(0, 0, isRain3D ? 0.18 : 0);
          weatherDummy.scale.setScalar(1);
          weatherDummy.updateMatrix();
          targetInst.setMatrixAt(i, weatherDummy.matrix);
        }
        targetInst.instanceMatrix.needsUpdate = true;
      }

      // Sync Club-Colored Corner Flag Textures & Flexible Bend/Flutter
      const cornerColorsKey = `${snap.homeColorPrimary}:${snap.homeColorSecondary}:${snap.awayColorPrimary}:${snap.awayColorSecondary}`;
      if (cornerColorsKey !== lastCornerFlagColorsKey) {
        lastCornerFlagColorsKey = cornerColorsKey;
        const nextHomeTex = createCornerFlagTexture(
          snap.homeColorPrimary || '#1d4ed8',
          snap.homeColorSecondary || '#ffffff'
        );
        const nextAwayTex = createCornerFlagTexture(
          snap.awayColorPrimary || '#dc2626',
          snap.awayColorSecondary || '#ffffff'
        );
        cornerFlags.forEach((cf) => {
          cf.clothMat.map = cf.side === 'HOME' ? nextHomeTex : nextAwayTex;
          cf.clothMat.needsUpdate = true;
        });
        activeHomeCornerTex.dispose();
        activeAwayCornerTex.dispose();
        activeHomeCornerTex = nextHomeTex;
        activeAwayCornerTex = nextAwayTex;
      }
      cornerFlags.forEach((cf) => {
        const celebratingHere =
          !activeReplayFrame &&
          snap.goalCelebrationTimer > 0 &&
          ((cf.worldX > 0 && snap.celebratingTeam === 'HOME') ||
            (cf.worldX < 0 && snap.celebratingTeam === 'AWAY'));
        const def = computeCornerFlagDeflection(
          cf.worldX,
          cf.worldZ,
          effBallWx,
          effBallWz,
          celebratingHere,
          simAnimSec
        );
        cf.pivot.rotation.set(def.bendPitch, 0, def.bendRoll);
        cf.cloth.rotation.y = def.clothFlutter;
      });

      // Pre-Match Walkout Match Ball Plinth visibility & subtle ceremonial spin
      const showWalkoutPlinth =
        snap.walkoutTimer > 0 && !snap.trophyCeremonyActive && !activeReplayFrame;
      walkoutBallPlinthGroup.visible = showWalkoutPlinth;
      if (showWalkoutPlinth) {
        plinthBall.rotation.y = timeSec * 1.1;
      }

      // Pitchside Photographer Camera Flash Strobes during Goals, Penalties & Trophy Ceremony
      const photoFlashes = (stadiumGroup.userData.photographerFlashes || []) as THREE.Mesh[];
      const flashMomentActive =
        !activeReplayFrame &&
        (snap.goalCelebrationTimer > 0 ||
          Boolean(snap.penaltyShootout?.active) ||
          (snap.setPieceType === 'PENALTY' && snap.setPieceTimer > 0) ||
          snap.trophyCeremonyActive);
      for (let i = 0; i < photoFlashes.length; i++) {
        const pulse = Math.sin(timeSec * (23 + i * 7.3) + i * 2.1);
        photoFlashes[i].visible = flashMomentActive && pulse > 0.86;
      }

      // Ensure authentic competition trophy is built
      ensureAuthenticTrophyBuilt(snap);
      const ceremonyPodium = trophyStageGroup.getObjectByName(
        'CEREMONY_PODIUM'
      );
      if (ceremonyPodium) {
        ceremonyPodium.visible = snap.trophyCeremonyActive;
      }

      // Elastic Deforming Goal Nets on Goal Scored (also replays real net impact during Slow-Mo Goal Replay!)
      deformableNets.forEach((netObj) => {
        const isRippling =
          effNetRipple.timer > 0 &&
          effNetRipple.side === netObj.side;

        if (!isRippling && netObj.settled) {
          return;
        }

        const posAttr = netObj.mesh.geometry.attributes
          .position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const base = netObj.basePositions;

        if (!isRippling) {
          let maxDelta = 0;
          const relaxAlpha = 1 - Math.exp(-10 * dt);
          for (let i = 0; i < arr.length; i++) {
            const d = base[i] - arr[i];
            if (Math.abs(d) > maxDelta) maxDelta = Math.abs(d);
            arr[i] += d * relaxAlpha;
          }
          if (maxDelta < 0.002) {
            arr.set(base);
            netObj.settled = true;
          }
          posAttr.needsUpdate = true;
          return;
        }

        netObj.settled = false;
        const sign = netObj.side === 'LEFT' ? -1 : 1;
        for (let i = 0; i < arr.length; i += 3) {
          const bx = base[i];
          const by = base[i + 1];
          const bz = base[i + 2];
          const depthRatio = Math.max(
            0,
            Math.min(1, (bx * sign + 1.05) / 2.1)
          );
          const def = computeGoalNetDeformation(
            depthRatio,
            by + 1.22,
            bz,
            effNetRipple.impactY,
            effNetRipple.impactZ,
            effNetRipple.timer
          );
          arr[i] = bx + sign * def.dx;
          arr[i + 1] = by + def.dy;
          arr[i + 2] = bz + def.dz;
        }
        posAttr.needsUpdate = true;
      });

      // Goalpost Woodwork Metallic Shake & Spark Burst on Post/Crossbar Impact
      const ww = snap.woodworkImpact;
      if (ww && ww.side && ww.timer > 0 && !activeReplayFrame) {
        const shake = computeWoodworkShakeOffset(ww.timer);
        if (ww.side === 'LEFT') {
          leftGoalGroup.position.set(shake.dx, shake.dy, shake.dz);
          rightGoalGroup.position.set(0, 0, 0);
        } else {
          rightGoalGroup.position.set(shake.dx, shake.dy, shake.dz);
          leftGoalGroup.position.set(0, 0, 0);
        }
        if (shake.sparkActive && timeSec - lastWoodworkSparkTime > 0.35) {
          lastWoodworkSparkTime = timeSec;
          const postX = ww.side === 'LEFT' ? -52.5 : 52.5;
          const postY = Math.max(0.6, Math.min(2.44, ww.impactZ > 0 ? ww.impactZ : 2.38));
          const postZ = postY >= 2.25 ? (Math.random() - 0.5) * 4.5 : (Math.random() < 0.5 ? -3.66 : 3.66);
          spawnWoodworkSparks(postX, postY, postZ);
        }
      } else {
        leftGoalGroup.position.set(0, 0, 0);
        rightGoalGroup.position.set(0, 0, 0);
      }

      // Lighting-aware directional ground contact shadow vector for all players
      const shadowCfg = computeDirectionalShadowOffset(lightingModeRef.current);

      // Update 22 Articulated 3D Players
      let featuredCallout = '';
      const activeIds = new Set<string>();
      let carrierWorldPos = null as {
        x: number;
        z: number;
        text: string;
        color: string;
      } | null;
      let carrierFootTarget = null as {
        x: number;
        z: number;
        fx: number;
        fz: number;
        animPhase: number;
        mode: 'DRIBBLE' | 'GK_HOLD' | 'THROW_IN';
        rig?: ArticulatedRig;
      } | null;
      let scorerHeroTarget = null as {
        wx: number;
        wz: number;
        fx: number;
        fz: number;
      } | null;
      let fallbackHeroTarget = null as {
        wx: number;
        wz: number;
        fx: number;
        fz: number;
      } | null;

      const isGoalCloseUpNow = !activeReplayFrame && goalSeq.isGoalCloseUp;
      const didCloseUpTransition = isGoalCloseUpNow && !wasGoalCloseUpLastFrame;
      wasGoalCloseUpLastFrame = isGoalCloseUpNow;

      const showTacticalArNow =
        showTacticalOverlay3DRef.current &&
        !activeReplayFrame &&
        !snap.trophyCeremonyActive &&
        snap.walkoutTimer <= 0 &&
        snap.goalCelebrationTimer <= 0;
      let homeDeepDefWx = 52.5;
      let awayDeepDefWx = -52.5;
      let hasHomeOutfield = false;
      let hasAwayOutfield = false;
      let staminaRingIdx = 0;

      snap.actors.forEach((actor: Live3DActorSnapshot, idx: number) => {
        activeIds.add(actor.id);
        let rig = playerRigs.get(actor.id);
        const isGk = actor.role === 'GK';
        const primaryHex = isGk
          ? actor.team === 'HOME'
            ? '#eab308'
            : '#10b981'
          : actor.team === 'HOME'
          ? snap.homeColorPrimary
          : snap.awayColorPrimary;
        const secondaryHex =
          actor.team === 'HOME'
            ? snap.homeColorSecondary
            : snap.awayColorSecondary;

        if (!rig) {
          rig = createArticulatedFootballerRig(
            primaryHex,
            secondaryHex,
            false,
            sharedContactShadowTex
          );
          playerRigs.set(actor.id, rig);
          scene.add(rig.root);
        }

        rig.jerseyMat.color.set(primaryHex);
        rig.shortsMat.color.set(secondaryHex);
        rig.accentMat.color.set(secondaryHex);
        const wetKitRoughness = isRain3D ? 0.36 : 0.78;
        if (rig.torsoMat.roughness !== wetKitRoughness) {
          rig.torsoMat.roughness = wetKitRoughness;
          rig.jerseyMat.roughness = wetKitRoughness;
        }
        rig.captainBand.visible = Boolean(actor.isCaptain);
        const wearsGloves = isGk || Boolean(actor.player.customAppearance?.gloves);
        rig.leftGlove.visible = wearsGloves;
        rig.rightGlove.visible = wearsGloves;

        // Realistic height & body-build 3D scaling (heightCm, weightKg, shoulderWidth, chestMass, legMuscle)
        const bodyScale = computePlayerBody3DScaleVector(actor.player);
        rig.root.scale.set(
          bodyScale.rootScaleX,
          bodyScale.rootScaleY,
          bodyScale.rootScaleZ
        );

        // Hide live actor while their 3D substitution walk-on handoff is playing so there's zero duplicate player
        const isCurrentlySubbingIn =
          snap.officials.fourthOfficialBoardTimer > 0 &&
          snap.officials.subInId === actor.id &&
          (snap.officials.subProgress ?? 1) < 0.96 &&
          !activeReplayFrame;
        rig.root.visible = !isCurrentlySubbingIn;

        const clubDisplayName = actor.team === 'HOME' ? snap.homeName : snap.awayName;
        const kitPattern: ClubJerseyPattern = isGk
          ? 'CLASSIC_TRIM'
          : resolveClubJerseyPattern(clubDisplayName);
        const customAppearanceSig = serializePlayerAppearanceSig(
          actor.player.customAppearance
        );
        const kitSig = `${primaryHex}:${secondaryHex}:${kitPattern}:${customAppearanceSig}`;

        if (
          rig.assignedPlayerId !== actor.player.id ||
          rig.assignedNumber !== actor.shirtNumber ||
          rig.assignedName !== actor.player.name ||
          rig.assignedKitSig !== kitSig
        ) {
          rig.assignedPlayerId = actor.player.id;
          rig.assignedNumber = actor.shirtNumber;
          rig.assignedName = actor.player.name;
          rig.assignedKitSig = kitSig;
          const traits = resolvePlayerPortraitTraits(actor.player);
          applyPlayerTraitsToRig(
            rig,
            traits,
            resolvePlayerBootColor(actor.player),
            actor.player.customAppearance
          );
          const oldTex = rig.torsoMat.map;
          const initials = (clubDisplayName || 'FC')
            .replace(/[^A-Za-z]/g, '')
            .slice(0, 3)
            .toUpperCase();
          rig.torsoMat.map = makeWrappedJerseyTexture(
            actor.shirtNumber || actor.player.number || 9,
            actor.player.name,
            primaryHex,
            secondaryHex,
            kitPattern,
            initials
          );
          rig.torsoMat.needsUpdate = true;
          oldTex?.dispose();
        }

        const replayActor = activeReplayFrame ? replayActorMap.get(actor.id) : undefined;
        let wx = (replayActor ? replayActor.x : actor.x) - 52.5;
        let wz = (replayActor ? replayActor.y : actor.y) - 34;
        let facingX = replayActor ? replayActor.facingX : actor.facingX;
        let facingY = replayActor ? replayActor.facingY : actor.facingY;
        let virtualVx = replayActor ? replayActor.vx : actor.vx;
        let virtualVy = replayActor ? replayActor.vy : actor.vy;

        if (snap.trophyCeremonyActive) {
          const isWinner = actor.team === snap.trophyWinnerTeam;
          if (isWinner) {
            const slot = idx % 11;
            const offsetX = (slot - 5) * 0.72;
            const offsetZ = slot === 0 || actor.isCaptain ? 0.35 : -0.35;
            wx = offsetX;
            wz = offsetZ;
            facingX = 0;
            facingY = 1;
          } else {
            const slot = idx % 11;
            wx = (slot - 5) * 1.1;
            wz = 5.5;
            facingX = 0;
            facingY = -1;
          }
          virtualVx = 0;
          virtualVy = 0;
        } else if (snap.walkoutTimer > 0) {
          const slot = idx % 11;
          const sideSign = actor.team === 'HOME' ? -1 : 1;
          const lineupX = sideSign * (2.2 + slot * 1.35);
          const lineupZ = -8.5;

          if (snap.walkoutTimer > 3.2) {
            const p = Math.max(0, Math.min(1, (7.0 - snap.walkoutTimer) / 3.8));
            wx = sideSign * 1.2 * (1 - p) + lineupX * p;
            wz = -36 * (1 - p) + lineupZ * p;
            facingX = 0;
            facingY = 1;
            virtualVx = 0;
            virtualVy = 1.4;
          } else if (snap.walkoutTimer > 1.2) {
            wx = lineupX;
            wz = lineupZ;
            facingX = 0;
            facingY = 1;
            virtualVx = 0;
            virtualVy = 0;
          } else {
            const p = Math.max(0, Math.min(1, (1.2 - snap.walkoutTimer) / 1.2));
            const targetWx = actor.x - 52.5;
            const targetWz = actor.y - 34;
            wx = lineupX * (1 - p) + targetWx * p;
            wz = lineupZ * (1 - p) + targetWz * p;
            facingX = targetWx - lineupX;
            facingY = targetWz - lineupZ;
            virtualVx = 2.6;
            virtualVy = 2.6;
          }
        } else if (
          snap.penaltyShootout?.active &&
          actor.id !== snap.penaltyShootout.takerId &&
          actor.id !== snap.penaltyShootout.gkId
        ) {
          // 3D Penalty Shootout Center-Circle Lineup Choreography (both squads watching the kick)
          const waitPos = computePenaltyShootoutSpectatorPosition(
            actor.team,
            idx % 11
          );
          wx = waitPos.wx;
          wz = waitPos.wz;
          facingX = waitPos.facingX;
          facingY = waitPos.facingY;
          virtualVx = 0;
          virtualVy = 0;
        }

        // Compute real 3D ground velocity & speed-synced footfall phase (zero frantic buzzing / foot-sliding!)
        if (!rig.initialized || justBecameVisible || didReplayTransition) {
          rig.prevRawX = wx;
          rig.prevRawZ = wz;
          rig.smoothSpeed = Math.hypot(virtualVx, virtualVy);
        } else {
          const frameMove = Math.hypot(wx - rig.prevRawX, wz - rig.prevRawZ);
          const instantSpeed = frameMove > 6 ? 0 : Math.min(12, frameMove / dt);
          rig.prevRawX = wx;
          rig.prevRawZ = wz;
          const speedAlpha = 1 - Math.exp(-10 * dt);
          rig.smoothSpeed += (instantSpeed - rig.smoothSpeed) * speedAlpha;
        }

        const effectiveSpeed = Math.max(
          rig.smoothSpeed,
          Math.min(rig.smoothSpeed * 1.4 + 0.15, Math.hypot(virtualVx, virtualVy))
        );
        if (effectiveSpeed > 0.28) {
          rig.animPhase += effectiveSpeed * dt * 2.15;
        }

        // Scale virtual velocity to match actual 3D motion so paused/idle players stand naturally
        const simMag = Math.hypot(virtualVx, virtualVy);
        const velRatio =
          simMag > 0.05 ? Math.min(1, effectiveSpeed / simMag) : 0;
        const syncedVx = virtualVx * velRatio;
        const syncedVy = virtualVy * velRatio;

        // Only treat actor as active carrier when the ball is NOT in flight (prevents distant receiver ghost-dribbling & premature halo jump!)
        const isActiveCarrier =
          effBall.carrierId === actor.id &&
          !effBall.inFlight &&
          (activeReplayFrame ? true : snap.goalCelebrationTimer <= 0);
        const isBallCarrierInPlay =
          isActiveCarrier && (activeReplayFrame ? true : snap.setPieceType === 'NONE');
        const isThrowInHolder =
          isActiveCarrier && !activeReplayFrame && snap.setPieceType === 'THROW_IN';
        const pose = evaluatePlayer3DPose(
          {
            id: actor.id,
            team: actor.team,
            role: actor.role,
            x: wx + 52.5,
            y: wz + 34,
            vx: syncedVx,
            vy: syncedVy,
            z: replayActor ? replayActor.z : actor.z,
            vz: actor.vz,
            facingX,
            facingY,
            stamina: actor.stamina,
            stridePhase: replayActor ? replayActor.stridePhase : rig.animPhase,
            kickSwing: replayActor ? replayActor.kickSwing : actor.kickSwing,
            gkDiveTimer: replayActor ? replayActor.gkDiveTimer : actor.gkDiveTimer,
            gkPunchTimer: replayActor
              ? (replayActor.gkPunchTimer ?? 0)
              : (actor.gkPunchTimer ?? 0),
            diveDirY: replayActor ? replayActor.diveDirY : actor.diveDirY,
            diveBallZ: replayActor ? replayActor.diveBallZ : actor.diveBallZ,
            slideTackleTimer: replayActor
              ? replayActor.slideTackleTimer
              : actor.slideTackleTimer,
            knockedDownTimer: replayActor
              ? replayActor.knockedDownTimer
              : actor.knockedDownTimer,
            aerialAction: replayActor ? replayActor.aerialAction : actor.aerialAction,
            isCarrier: isBallCarrierInPlay || isThrowInHolder,
            isPenaltyTaker: actor.isPenaltyTaker,
            setPieceType: activeReplayFrame ? 'NONE' : snap.setPieceType,
            setPieceTimer: activeReplayFrame ? 0 : snap.setPieceTimer,
            goalCelebrationTimer: activeReplayFrame
              ? 0
              : snap.trophyCeremonyActive
                ? 2.5
                : snap.goalCelebrationTimer,
            isGoalScorer:
              !activeReplayFrame &&
              !snap.trophyCeremonyActive &&
              snap.lastScorerId === actor.id,
            isCelebratingTeam: activeReplayFrame
              ? false
              : snap.trophyCeremonyActive
                ? actor.team === snap.trophyWinnerTeam
                : snap.celebratingTeam === actor.team,
            celebrationStyle: snap.celebrationStyle,
          },
          effBall.x,
          effBall.y,
          timeSec
        );

        const isExactGoalScorer =
          !activeReplayFrame &&
          snap.goalCelebrationTimer > 0 &&
          !snap.trophyCeremonyActive &&
          snap.lastScorerId === actor.id;

        // Only turn scorer toward open pitch & hero camera AFTER sprint-to-corner completes (no mid-sprint 180-deg teleport!)
        if (isExactGoalScorer && goalSeq.isGoalCloseUp && !goalSeq.isSprintToCorner) {
          facingX = -Math.sign(wx || 1) * 0.68;
          facingY = -Math.sign(wz || 1) * 0.73;
        }

        const facingAngle = Math.atan2(facingY || 0, facingX || 1);
        const camDx = wx - camera.position.x;
        const camDz = wz - camera.position.z;
        const camDistSq = camDx * camDx + camDz * camDz;
        const showCloseFacialDetail =
          isGoalCloseUpNow ||
          snap.walkoutTimer > 0 ||
          snap.trophyCeremonyActive ||
          camDistSq < 289; // Within ~17m of camera (Free Orbit close-up / Goal Replay / Celebration)

        applyPoseToRig(
          rig,
          pose,
          wx,
          wz,
          facingAngle,
          dt,
          didReplayTransition,
          shadowCfg,
          showCloseFacialDetail
        );

        // Populate 3D Tactical AR Defensive Line Extremes & Underfoot Stamina Rings
        if (showTacticalArNow && rig.root.visible) {
          if (!isGk) {
            if (actor.team === 'HOME') {
              hasHomeOutfield = true;
              if (rig.smoothX < homeDeepDefWx) homeDeepDefWx = rig.smoothX;
            } else {
              hasAwayOutfield = true;
              if (rig.smoothX > awayDeepDefWx) awayDeepDefWx = rig.smoothX;
            }
          }
          if (staminaRingIdx < STAMINA_RING_MAX) {
            staminaDummy.position.set(rig.smoothX, 0.028, rig.smoothZ);
            staminaDummy.rotation.set(0, 0, 0);
            staminaDummy.scale.setScalar(1);
            staminaDummy.updateMatrix();
            staminaRingInst.setMatrixAt(staminaRingIdx, staminaDummy.matrix);
            if (actor.stamina >= 65) {
              staminaColorScratch.setHex(0x10b981);
            } else if (actor.stamina >= 35) {
              staminaColorScratch.setHex(0xf59e0b);
            } else {
              staminaColorScratch.setHex(0xf43f5e);
            }
            staminaRingInst.setColorAt(staminaRingIdx, staminaColorScratch);
            staminaRingIdx++;
          }
        }

        if (snap.trophyCeremonyActive && actor.team === snap.trophyWinnerTeam) {
          rig.root.position.y = 0.44;
        }

        if (
          (pose.emitTurfParticles || pose.actionState === 'CELEBRATE_SLIDE') &&
          !snap.trophyCeremonyActive
        ) {
          spawnTurfSpray(rig.smoothX, rig.smoothZ);
        }

        if (snap.goalCelebrationTimer > 0 && !snap.trophyCeremonyActive) {
          if (isExactGoalScorer) {
            scorerHeroTarget = {
              wx: rig.smoothX,
              wz: rig.smoothZ,
              fx: facingX,
              fz: facingY,
            };
          } else if (
            !fallbackHeroTarget &&
            snap.celebratingTeam === actor.team &&
            actor.role !== 'GK'
          ) {
            fallbackHeroTarget = {
              wx: rig.smoothX,
              wz: rig.smoothZ,
              fx: facingX,
              fz: facingY,
            };
          }
        }

        const badge = ACTION_BADGE_LABELS[pose.actionState];
        if (isActiveCarrier) {
          carrierWorldPos = {
            x: rig.smoothX,
            z: rig.smoothZ,
            text: `#${actor.shirtNumber} ${extractLastNameUpper(actor.player.name)}${badge ? ` · ${badge}` : ''}`,
            color:
              actor.team === 'HOME'
                ? snap.homeColorPrimary
                : snap.awayColorPrimary,
          };
          if (isThrowInHolder) {
            carrierFootTarget = {
              x: rig.smoothX,
              z: rig.smoothZ,
              fx: facingX,
              fz: facingY,
              animPhase: rig.animPhase,
              mode: 'THROW_IN',
              rig,
            };
          } else if (isBallCarrierInPlay) {
            carrierFootTarget = {
              x: rig.smoothX,
              z: rig.smoothZ,
              fx: facingX,
              fz: facingY,
              animPhase: rig.animPhase,
              mode: isGk ? 'GK_HOLD' : 'DRIBBLE',
              rig,
            };
          }
        }

        if (
          badge &&
          (pose.actionState === 'KICK_SHOT' ||
            pose.actionState === 'CHIP_SHOT' ||
            pose.actionState === 'HEADER_JUMP' ||
            pose.actionState === 'DIVING_HEADER' ||
            pose.actionState === 'VOLLEY_KICK' ||
            pose.actionState === 'BICYCLE_KICK' ||
            pose.actionState === 'ROULETTE_SKILL' ||
            pose.actionState === 'SLIDE_TACKLE' ||
            pose.actionState === 'TACKLED_FALL' ||
            pose.actionState === 'GK_DIVE' ||
            pose.actionState === 'GK_PUNCH' ||
            pose.actionState === 'CELEBRATE_SLIDE' ||
            pose.actionState === 'CELEBRATE_BACKFLIP' ||
            pose.actionState === 'CELEBRATE_DANCE' ||
            pose.actionState === 'CELEBRATE_ZEN' ||
            pose.actionState === 'CELEBRATE_ARCHER')
        ) {
          featuredCallout = `${actor.player.name} (#${actor.shirtNumber}) · ${badge}`;
        }
      });

      if (!scorerHeroTarget && fallbackHeroTarget) {
        scorerHeroTarget = fallbackHeroTarget;
      }

      playerRigs.forEach((rig, id) => {
        if (!activeIds.has(id)) {
          scene.remove(rig.root);
          disposeArticulatedRigTextures(rig);
          playerRigs.delete(id);
        }
      });

      // Finalize 3D Tactical AR Overlays (Defensive Lines + Stamina Rings)
      tacticalArGroup.visible = showTacticalArNow;
      if (showTacticalArNow) {
        homeDefLineRibbon.visible = hasHomeOutfield;
        if (hasHomeOutfield) {
          homeDefLineRibbon.position.x = Math.max(-50, Math.min(50, homeDeepDefWx));
        }
        awayDefLineRibbon.visible = hasAwayOutfield;
        if (hasAwayOutfield) {
          awayDefLineRibbon.position.x = Math.max(-50, Math.min(50, awayDeepDefWx));
        }
        staminaRingInst.count = staminaRingIdx;
        staminaRingInst.instanceMatrix.needsUpdate = true;
        if (staminaRingInst.instanceColor) {
          staminaRingInst.instanceColor.needsUpdate = true;
        }
      }

      // Update Carrier Turf Halo Ring & 3D Projected Overhead Nametag Pill (hidden during goal celebration zoom!)
      if (
        carrierWorldPos &&
        !snap.trophyCeremonyActive &&
        snap.walkoutTimer <= 0 &&
        snap.goalCelebrationTimer <= 0
      ) {
        carrierHaloRing.visible = true;
        carrierHaloRing.position.set(
          carrierWorldPos.x,
          0.03,
          carrierWorldPos.z
        );
        if (carrierLabelRef.current && container) {
          projVec.set(carrierWorldPos.x, 2.25, carrierWorldPos.z);
          projVec.project(camera);
          if (projVec.z < 1) {
            const sx = (projVec.x * 0.5 + 0.5) * container.clientWidth;
            const sy = (-projVec.y * 0.5 + 0.5) * container.clientHeight;
            carrierLabelRef.current.style.display = 'block';
            carrierLabelRef.current.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
            carrierLabelRef.current.textContent = carrierWorldPos.text;
          } else {
            carrierLabelRef.current.style.display = 'none';
          }
        }
      } else {
        carrierHaloRing.visible = false;
        if (carrierLabelRef.current) {
          carrierLabelRef.current.style.display = 'none';
        }
      }

      // Update 2 Articulated Touchline Managers with Contextual Sideline Reactions (Celebrate / Despair / Woodwork Shock / Tactical)
      const updateTouchlineManager = (
        rig: ArticulatedRig,
        baseX: number,
        team: 'HOME' | 'AWAY'
      ) => {
        const reaction = evaluateManagerReactionMode(
          team,
          activeReplayFrame ? 0 : snap.goalCelebrationTimer,
          snap.celebratingTeam,
          activeReplayFrame ? 0 : (snap.woodworkImpact?.timer || 0)
        );
        const isFrozenByEmotion =
          snap.isMatchPaused ||
          reaction === 'CONCEDED_DESPAIR' ||
          reaction === 'WOODWORK_SHOCK';
        const paceX = isFrozenByEmotion
          ? baseX
          : baseX + Math.sin(simAnimSec * (reaction === 'CELEBRATE' ? 2.4 : 1.1) + baseX) * (reaction === 'CELEBRATE' ? 1.8 : 1.4);
        const mgrPose = evaluatePlayer3DPose(
          {
            id: `MGR_${team}`,
            team,
            role: 'MID',
            x: paceX + 52.5,
            y: 0.5,
            vx: isFrozenByEmotion ? 0 : Math.cos(simAnimSec * 1.1 + baseX) * 0.9,
            vy: 0,
            z: 0,
            vz: 0,
            facingX: 0,
            facingY: 1,
            stamina: 100,
            stridePhase: simAnimSec * 4.5,
            kickSwing: 0,
            gkDiveTimer: 0,
            diveDirY: 0,
            slideTackleTimer: 0,
            knockedDownTimer: 0,
            aerialAction: 'NONE',
            isCarrier: false,
          },
          effBall.x,
          effBall.y,
          simAnimSec
        );
        if (reaction === 'CELEBRATE') {
          const pump = Math.sin(timeSec * 10.5);
          mgrPose.verticalOffset = Math.max(0, Math.sin(timeSec * 8.5)) * 0.28;
          mgrPose.leftShoulderPitch = -2.35 + pump * 0.35;
          mgrPose.rightShoulderPitch = -2.35 - pump * 0.35;
          mgrPose.leftShoulderRoll = 0.52;
          mgrPose.rightShoulderRoll = -0.52;
          mgrPose.leftElbowBend = 0.72;
          mgrPose.rightElbowBend = 0.72;
          mgrPose.torsoPitch = -0.18;
        } else if (reaction === 'CONCEDED_DESPAIR') {
          mgrPose.leftShoulderPitch = -2.18;
          mgrPose.rightShoulderPitch = -2.18;
          mgrPose.leftShoulderRoll = 0.58;
          mgrPose.rightShoulderRoll = -0.58;
          mgrPose.leftElbowBend = 1.68;
          mgrPose.rightElbowBend = 1.68;
          mgrPose.torsoPitch = 0.24;
          mgrPose.headPitch = 0.32;
        } else if (reaction === 'WOODWORK_SHOCK') {
          mgrPose.leftShoulderPitch = -2.42;
          mgrPose.rightShoulderPitch = -2.42;
          mgrPose.leftShoulderRoll = 0.65;
          mgrPose.rightShoulderRoll = -0.65;
          mgrPose.leftElbowBend = 1.45;
          mgrPose.rightElbowBend = 1.45;
          mgrPose.headPitch = -0.25;
        } else {
          // Tactical shouting arm gesture
          mgrPose.rightShoulderPitch = -1.25 + Math.sin(timeSec * 3.2) * 0.3;
          mgrPose.rightElbowBend = 0.65;
        }
        applyPoseToRig(
          rig,
          mgrPose,
          paceX,
          -34.2,
          Math.PI / 2,
          dt,
          didReplayTransition,
          shadowCfg
        );
      };
      updateTouchlineManager(homeManagerRig, -9.5, 'HOME');
      updateTouchlineManager(awayManagerRig, 9.5, 'AWAY');

      // Update Physical 3D Substitution Walk-Off / Handshake / Sprint-On Choreography synced with 2D!
      if (snap.officials.fourthOfficialBoardTimer > 0 && !activeReplayFrame) {
        const subKey = `${snap.officials.subNumberOut || 10}:${snap.officials.subNumberIn || 14}:${snap.officials.subTeam || 'HOME'}`;
        if (subKey !== lastSubBoardKey) {
          lastSubBoardKey = subKey;
          const oldMap = subBoardMat.map;
          subBoardMat.map = makeFourthOfficialLedTexture(
            snap.officials.subNumberOut || 10,
            snap.officials.subNumberIn || 14
          );
          subBoardMat.needsUpdate = true;
          oldMap?.dispose();

          const subIsAway = snap.officials.subTeam === 'AWAY';
          const subPri = subIsAway ? snap.awayColorPrimary : snap.homeColorPrimary;
          const subSec = subIsAway ? snap.awayColorSecondary : snap.homeColorSecondary;
          const subClubName = subIsAway ? snap.awayName : snap.homeName;
          const subPat = resolveClubJerseyPattern(subClubName);
          const subInit = (subClubName || 'FC').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();

          const applySubAppearance = (
            rig: ArticulatedRig,
            playerObj: typeof snap.officials.subOutPlayer,
            shirtNum: number,
            fallbackName: string
          ) => {
            rig.jerseyMat.color.set(subPri);
            rig.shortsMat.color.set(subSec);
            rig.accentMat.color.set(subSec);
            if (playerObj) {
              const traits = resolvePlayerPortraitTraits(playerObj);
              applyPlayerTraitsToRig(
                rig,
                traits,
                resolvePlayerBootColor(playerObj),
                playerObj.customAppearance
              );
              const subScale = computePlayerBody3DScaleVector(playerObj);
              rig.root.scale.set(
                subScale.rootScaleX,
                subScale.rootScaleY,
                subScale.rootScaleZ
              );
            }
            const oldT = rig.torsoMat.map;
            rig.torsoMat.map = makeWrappedJerseyTexture(
              shirtNum,
              playerObj?.name || fallbackName,
              subPri,
              subSec,
              subPat,
              subInit
            );
            rig.torsoMat.needsUpdate = true;
            oldT?.dispose();
          };
          applySubAppearance(
            subOutRig,
            snap.officials.subOutPlayer,
            snap.officials.subNumberOut || 10,
            snap.officials.subPlayerOutName || 'OUT'
          );
          applySubAppearance(
            subInRig,
            snap.officials.subInPlayer,
            snap.officials.subNumberIn || 14,
            snap.officials.subPlayerInName || 'IN'
          );
        }

        const subProgress =
          typeof snap.officials.subProgress === 'number'
            ? snap.officials.subProgress
            : Math.max(0, Math.min(1, 1 - snap.officials.fourthOfficialBoardTimer / 3.6));
        const subPose = evaluateSubstitutionAnimation(
          subProgress,
          {
            x: snap.officials.subOutStartX ?? 0.48,
            y: snap.officials.subOutStartY ?? 0.25,
          },
          {
            x: snap.officials.subInTargetX ?? 0.52,
            y: snap.officials.subInTargetY ?? 0.35,
          },
          { x: 0.47, y: 0.005 }
        );

        subOutRig.root.visible = subPose.outVisible;
        subInRig.root.visible = subPose.inVisible;

        const outWx = subPose.outPos.x * 105 - 52.5;
        const outWz = subPose.outPos.y * 68 - 34;
        const outHeading = Math.atan2(-34.2 - outWz, -3.2 - outWx);
        const outPose = evaluatePlayer3DPose(
          {
            id: 'SUB_OUT',
            team: snap.officials.subTeam || 'HOME',
            role: 'MID',
            x: subPose.outPos.x * 105,
            y: subPose.outPos.y * 68,
            vx: Math.cos(outHeading) * subPose.outSpeed,
            vy: Math.sin(outHeading) * subPose.outSpeed,
            z: 0,
            vz: 0,
            facingX: Math.cos(outHeading),
            facingY: Math.sin(outHeading),
            stamina: 55,
            stridePhase: timeSec * 5.2,
            kickSwing: 0,
            gkDiveTimer: 0,
            diveDirY: 0,
            slideTackleTimer: 0,
            knockedDownTimer: 0,
            aerialAction: 'NONE',
            isCarrier: false,
          },
          snap.ball.x,
          snap.ball.y,
          timeSec
        );
        if (subPose.handshakeActive) {
          outPose.rightShoulderPitch = -1.95;
          outPose.rightElbowBend = 0.25;
        }
        applyPoseToRig(
          subOutRig,
          outPose,
          outWx,
          outWz,
          outHeading,
          dt,
          didReplayTransition,
          shadowCfg
        );

        const inWx = subPose.inPos.x * 105 - 52.5;
        const inWz = subPose.inPos.y * 68 - 34;
        const targetInWx = (snap.officials.subInTargetX ?? 0.52) * 105 - 52.5;
        const targetInWz = (snap.officials.subInTargetY ?? 0.35) * 68 - 34;
        const inHeading =
          subPose.phase === 'RUN_ON'
            ? Math.atan2(targetInWz - inWz, targetInWx - inWx)
            : Math.PI / 2;
        const inPose = evaluatePlayer3DPose(
          {
            id: 'SUB_IN',
            team: snap.officials.subTeam || 'HOME',
            role: 'MID',
            x: subPose.inPos.x * 105,
            y: subPose.inPos.y * 68,
            vx: Math.cos(inHeading) * subPose.inSpeed,
            vy: Math.sin(inHeading) * subPose.inSpeed,
            z: 0,
            vz: 0,
            facingX: Math.cos(inHeading),
            facingY: Math.sin(inHeading),
            stamina: 100,
            stridePhase: timeSec * 6.8,
            kickSwing: 0,
            gkDiveTimer: 0,
            diveDirY: 0,
            slideTackleTimer: 0,
            knockedDownTimer: 0,
            aerialAction: 'NONE',
            isCarrier: false,
          },
          snap.ball.x,
          snap.ball.y,
          timeSec
        );
        if (subPose.handshakeActive) {
          inPose.leftShoulderPitch = -1.95;
          inPose.leftElbowBend = 0.25;
        }
        applyPoseToRig(
          subInRig,
          inPose,
          inWx,
          inWz,
          inHeading,
          dt,
          didReplayTransition,
          shadowCfg
        );
      } else {
        subOutRig.root.visible = false;
        subInRig.root.visible = false;
      }

      // Sync 3D Broadcast Lower-Third Banners for Substitutions & Cards (strictly change-gated!)
      const showSubOverlayNow =
        snap.officials.fourthOfficialBoardTimer > 0 &&
        !activeReplayFrame &&
        (Boolean(snap.officials.subPlayerInName) || Boolean(snap.officials.subNumberIn));
      const nextSubKey = showSubOverlayNow
        ? `${snap.officials.subTeam}:${snap.officials.subNumberIn}:${snap.officials.subNumberOut}:${snap.officials.subPlayerInName}:${snap.officials.subPlayerOutName}`
        : '';
      if (nextSubKey !== lastSubOverlayKey) {
        lastSubOverlayKey = nextSubKey;
        if (showSubOverlayNow) {
          const isAwaySub = snap.officials.subTeam === 'AWAY';
          setSubBroadcast3D({
            team: isAwaySub ? 'AWAY' : 'HOME',
            clubColor: isAwaySub ? snap.awayColorPrimary : snap.homeColorPrimary,
            clubName: isAwaySub ? snap.awayName : snap.homeName,
            inNum: snap.officials.subNumberIn || 14,
            inName: snap.officials.subPlayerInName || 'PEMAIN MASUK',
            outNum: snap.officials.subNumberOut || 10,
            outName: snap.officials.subPlayerOutName || 'PEMAIN KELUAR',
          });
        } else {
          setSubBroadcast3D(null);
        }
      }

      const showCardOverlayNow =
        snap.officials.cardColor !== 'NONE' && !activeReplayFrame;
      const nextCardKey = showCardOverlayNow
        ? `${snap.officials.cardColor}:${snap.officials.cardText || ''}`
        : '';
      if (nextCardKey !== lastCardOverlayKey) {
        lastCardOverlayKey = nextCardKey;
        if (showCardOverlayNow && snap.officials.cardColor !== 'NONE') {
          setCardBroadcast3D({
            color: snap.officials.cardColor,
            text:
              snap.officials.cardText ||
              (snap.officials.cardColor === 'RED'
                ? 'KARTU MERAH · PELANGGARAN KERAS'
                : 'KARTU KUNING · PERINGATAN WASIT'),
          });
        } else {
          setCardBroadcast3D(null);
        }
      }

      // Animate 10 Dugout Bench Substitutes (procedural LOD; throttled to every 3rd frame in normal play)
      const benchSubs = (stadiumGroup.userData.benchSubs || []) as {
        rig: ArticulatedRig;
        team: 'HOME' | 'AWAY';
        seatIdx: number;
        baseX: number;
      }[];
      const benchCelebratingNow =
        !activeReplayFrame &&
        (snap.goalCelebrationTimer > 0 || snap.trophyCeremonyActive);
      if (benchCelebratingNow || frameCounter % 3 === 0 || justBecameVisible) {
        for (let i = 0; i < benchSubs.length; i++) {
          const bs = benchSubs[i];
          const bRig = bs.rig;
          bRig.animPhase = simAnimSec + bs.seatIdx * 0.9;
          const isTeamCelebrating =
            !activeReplayFrame &&
            ((snap.goalCelebrationTimer > 0 && snap.celebratingTeam === bs.team) ||
              (snap.trophyCeremonyActive && snap.trophyWinnerTeam === bs.team));
          const lookAngle = Math.max(
            -0.62,
            Math.min(0.62, Math.atan2(effBallWx - bs.baseX, effBallWz + 35.28) * 0.45)
          );
          if (isTeamCelebrating) {
            const jump = Math.max(0, Math.sin(timeSec * 8.5 + bs.seatIdx * 1.3)) * 0.14;
            const wave = Math.sin(timeSec * 10 + bs.seatIdx);
            bRig.pelvis.position.y = 0.88 + jump;
            bRig.pelvis.rotation.set(-0.14, (bs.seatIdx - 2) * 0.06, 0, 'YXZ');
            bRig.headGroup.rotation.set(-0.18, -lookAngle * 0.5, 0);
            bRig.leftShoulder.rotation.set(-2.35 + wave * 0.28, 0, 0.38);
            bRig.rightShoulder.rotation.set(-2.35 - wave * 0.28, 0, -0.38);
            bRig.leftElbow.rotation.x = -0.45;
            bRig.rightElbow.rotation.x = -0.45;
            bRig.leftHip.rotation.set(-0.12, 0, 0.06);
            bRig.rightHip.rotation.set(-0.12, 0, -0.06);
            bRig.leftKnee.rotation.x = 0.18;
            bRig.rightKnee.rotation.x = 0.18;
          } else {
            const breath = Math.sin(simAnimSec * 2.4 + bs.seatIdx * 1.1) * 0.03;
            const legTap = Math.sin(simAnimSec * 3.1 + bs.seatIdx * 1.7) * 0.06;
            bRig.pelvis.position.y = 0.56;
            bRig.pelvis.rotation.set(-0.06 + breath, (bs.seatIdx - 2) * 0.06, 0, 'YXZ');
            bRig.headGroup.rotation.set(0.04, -lookAngle, 0);
            bRig.leftShoulder.rotation.set(-0.38 + breath, 0, 0.12);
            bRig.rightShoulder.rotation.set(-0.38 + breath, 0, -0.12);
            bRig.leftElbow.rotation.x = -0.55;
            bRig.rightElbow.rotation.x = -0.55;
            bRig.leftHip.rotation.set(-1.42, 0, 0.06);
            bRig.rightHip.rotation.set(-1.42, 0, -0.06);
            bRig.leftKnee.rotation.x = 1.42 + legTap;
            bRig.rightKnee.rotation.x = 1.42 - legTap;
          }
        }
      }

      // Animate 2 Pitchside Warm-Up Substitutes cycling through 4 drills (Shuttle Jog, High-Knees, Jumping Jacks, Dynamic Stretch)
      const showWarmupSubs = !snap.trophyCeremonyActive && snap.walkoutTimer <= 0;
      homeWarmupRig.root.visible = showWarmupSubs;
      awayWarmupRig.root.visible = showWarmupSubs;
      if (showWarmupSubs) {
        const updateWarmupSub = (
          wRig: ArticulatedRig,
          centerX: number,
          phaseOffset: number,
          team: 'HOME' | 'AWAY'
        ) => {
          const drillIdx = Math.floor((simAnimSec * 0.18 + phaseOffset) % 4);
          const cycle = simAnimSec * 0.55 + phaseOffset;
          const isStationaryDrill = drillIdx === 2 || drillIdx === 3;
          const jogOffset = isStationaryDrill ? 0 : Math.sin(cycle) * 2.6;
          const dirX = Math.cos(cycle) >= 0 ? 1 : -1;
          const isHighKnees = drillIdx === 1 || (!isStationaryDrill && Math.abs(Math.cos(cycle)) < 0.28);
          const wx = centerX + jogOffset;
          const wz = -34.65;
          const isWarmupPaused = Boolean(snap.isMatchPaused && !isSlowMoReplayNow);
          const wPose = evaluatePlayer3DPose(
            {
              id: `WARMUP_${team}`,
              team,
              role: 'MID',
              x: wx + 52.5,
              y: wz + 34,
              vx: isWarmupPaused || isStationaryDrill ? 0 : isHighKnees ? 0.5 * dirX : 2.3 * dirX,
              vy: 0,
              z: 0,
              vz: 0,
              facingX: isStationaryDrill || isHighKnees ? 0 : dirX,
              facingY: isStationaryDrill || isHighKnees ? 1 : 0,
              stamina: 100,
              stridePhase: simAnimSec * (isHighKnees ? 8.5 : 5.4) + phaseOffset,
              kickSwing: 0,
              gkDiveTimer: 0,
              diveDirY: 0,
              slideTackleTimer: 0,
              knockedDownTimer: 0,
              aerialAction: 'NONE',
              isCarrier: false,
            },
            effBall.x,
            effBall.y,
            simAnimSec
          );
          if (!isWarmupPaused) {
            if (drillIdx === 2) {
              // Drill 2: Jumping Jacks (Star Jumps)
              const jack = Math.max(0, Math.sin(simAnimSec * 7.5 + phaseOffset));
              wPose.verticalOffset = jack * 0.18;
              wPose.leftShoulderPitch = -0.35 - jack * 2.15;
              wPose.rightShoulderPitch = -0.35 - jack * 2.15;
              wPose.leftShoulderRoll = 0.15 + jack * 0.85;
              wPose.rightShoulderRoll = -0.15 - jack * 0.85;
              wPose.leftElbowBend = 0.25;
              wPose.rightElbowBend = 0.25;
              wPose.leftHipRoll = 0.05 + jack * 0.36;
              wPose.rightHipRoll = -0.05 - jack * 0.36;
            } else if (drillIdx === 3) {
              // Drill 3: Dynamic Hamstring / Lunge Stretch
              const stretch = Math.sin(simAnimSec * 3.2 + phaseOffset);
              wPose.torsoPitch = 0.42 + Math.abs(stretch) * 0.35;
              wPose.leftHipPitch = stretch > 0 ? -0.65 : 0.25;
              wPose.rightHipPitch = stretch > 0 ? 0.25 : -0.65;
              wPose.leftKneeBend = stretch > 0 ? 0.72 : 0.15;
              wPose.rightKneeBend = stretch > 0 ? 0.15 : 0.72;
              wPose.leftShoulderPitch = -1.15;
              wPose.rightShoulderPitch = -1.15;
            } else if (isHighKnees) {
              // Drill 1: High-Knee Agility Sprints
              const lift = Math.sin(simAnimSec * 9.5 + phaseOffset);
              wPose.leftHipPitch = lift > 0 ? -1.25 * lift : 0.15;
              wPose.leftKneeBend = lift > 0 ? 1.45 * lift : 0.25;
              wPose.rightHipPitch = lift < 0 ? 1.25 * lift : 0.15;
              wPose.rightKneeBend = lift < 0 ? -1.45 * lift : 0.25;
            }
          }
          applyPoseToRig(
            wRig,
            wPose,
            wx,
            wz,
            isStationaryDrill || isHighKnees ? Math.PI / 2 : dirX > 0 ? 0 : Math.PI,
            dt,
            didReplayTransition,
            shadowCfg
          );
        };
        updateWarmupSub(homeWarmupRig, -20.5, 0, 'HOME');
        updateWarmupSub(awayWarmupRig, 20.5, 1.9, 'AWAY');
      }

      if (
        featuredCallout &&
        (featuredCallout !== lastActionLabel ||
          nowMs - lastActionUpdateMs > 600)
      ) {
        lastActionLabel = featuredCallout;
        lastActionUpdateMs = nowMs;
        setLiveActionCallout(featuredCallout);
      } else if (!featuredCallout && nowMs - lastActionUpdateMs > 1800) {
        if (lastActionLabel !== '') {
          lastActionLabel = '';
          setLiveActionCallout('');
        }
      }

      // Helper: compute actual frame-to-frame velocity for Officials (fixes running-in-place bug!)
      const computeOfficialVelocity = (
        rig: ArticulatedRig,
        targetWx: number,
        targetWz: number
      ) => {
        if (!rig.initialized || justBecameVisible) {
          rig.prevRawX = targetWx;
          rig.prevRawZ = targetWz;
          rig.smoothSpeed = 0;
          return { vx: 0, vz: 0, speed: 0 };
        }
        const dx = targetWx - rig.prevRawX;
        const dz = targetWz - rig.prevRawZ;
        const dist = Math.hypot(dx, dz);
        rig.prevRawX = targetWx;
        rig.prevRawZ = targetWz;
        const rawSpeed = dist > 5 ? 0 : Math.min(8, dist / dt);
        rig.smoothSpeed += (rawSpeed - rig.smoothSpeed) * (1 - Math.exp(-10 * dt));
        if (rig.smoothSpeed > 0.25) {
          rig.animPhase += rig.smoothSpeed * dt * 2.1;
        }
        const scale = dist > 0.001 ? rig.smoothSpeed / dist : 0;
        return { vx: dx * scale, vz: dz * scale, speed: rig.smoothSpeed };
      };

      // Update 3D Referee (real velocity — stands still when match is paused or at VAR!)
      let refWx = snap.officials.refX - 52.5;
      let refWz = snap.officials.refY - 34;
      let refFacing = Math.atan2(
        effBall.y - snap.officials.refY,
        effBall.x - snap.officials.refX
      );
      if (snap.varActive) {
        refWx = 3.85;
        refWz = -33.2;
        refFacing = -Math.PI / 2;
        varScreenMat.color.setHex(
          Math.floor(timeSec * 6) % 2 === 0 ? 0x38bdf8 : 0x22c55e
        );
      } else if (snap.walkoutTimer > 1.2) {
        refWx = 0;
        refWz = -10.5;
        refFacing = Math.PI / 2;
      } else {
        varScreenMat.color.setHex(0x0284c7);
      }

      const refVel = computeOfficialVelocity(refereeRig, refWx, refWz);
      const refPose = evaluatePlayer3DPose(
        {
          id: 'REF',
          team: 'HOME',
          role: 'MID',
          x: refWx + 52.5,
          y: refWz + 34,
          vx: snap.varActive ? 0 : refVel.vx,
          vy: snap.varActive ? 0 : refVel.vz,
          z: 0,
          vz: 0,
          facingX: Math.cos(refFacing),
          facingY: Math.sin(refFacing),
          stamina: 100,
          stridePhase: refereeRig.animPhase,
          kickSwing: 0,
          gkDiveTimer: 0,
          diveDirY: 0,
          slideTackleTimer: 0,
          knockedDownTimer: 0,
          aerialAction: 'NONE',
          isCarrier: false,
        },
        effBall.x,
        effBall.y,
        simAnimSec
      );
      if (snap.officials.cardColor !== 'NONE') {
        refPose.rightShoulderPitch = -2.45;
        refPose.rightElbowBend = 0.15;
        refCardMesh.visible = true;
        refCardMat.color.setHex(
          snap.officials.cardColor === 'RED' ? 0xef4444 : 0xfacc15
        );
      } else {
        refCardMesh.visible = false;
      }
      applyPoseToRig(
        refereeRig,
        refPose,
        refWx,
        refWz,
        refFacing,
        dt,
        didReplayTransition,
        shadowCfg
      );

      // Update 2 Touchline Assistant Linesmen (real velocity — never jogs in place!)
      const updateLinesman = (
        rig: ArticulatedRig,
        pitchX: number,
        worldZ: number,
        facingRad: number,
        flagTimer: number
      ) => {
        const lmWx = pitchX - 52.5;
        const lmVel = computeOfficialVelocity(rig, lmWx, worldZ);
        const pose = evaluatePlayer3DPose(
          {
            id: 'LINESMAN',
            team: 'HOME',
            role: 'MID',
            x: pitchX,
            y: worldZ + 34,
            vx: flagTimer > 0 ? 0 : lmVel.vx,
            vy: flagTimer > 0 ? 0 : lmVel.vz,
            z: 0,
            vz: 0,
            facingX: Math.cos(facingRad),
            facingY: Math.sin(facingRad),
            stamina: 100,
            stridePhase: rig.animPhase,
            kickSwing: 0,
            gkDiveTimer: 0,
            diveDirY: 0,
            slideTackleTimer: 0,
            knockedDownTimer: 0,
            aerialAction: 'NONE',
            isCarrier: false,
          },
          effBall.x,
          effBall.y,
          simAnimSec
        );
        if (flagTimer > 0) {
          // Animated overhead flag wave for offside / throw-in calls!
          pose.rightShoulderPitch = -2.35 + Math.sin(timeSec * 14) * 0.24;
          pose.rightShoulderRoll = -0.25 + Math.cos(timeSec * 14) * 0.16;
          pose.rightElbowBend = 0.12;
        }
        applyPoseToRig(
          rig,
          pose,
          lmWx,
          worldZ,
          facingRad,
          dt,
          didReplayTransition,
          shadowCfg
        );
      };

      updateLinesman(
        linesmanTopRig,
        snap.officials.linesmanTopX,
        -34.6,
        Math.PI / 2,
        snap.officials.linesmanTopFlagTimer
      );
      updateLinesman(
        linesmanBotRig,
        snap.officials.linesmanBotX,
        34.6,
        -Math.PI / 2,
        snap.officials.linesmanBotFlagTimer
      );

      // Update 4th Official
      const fourthPose = evaluatePlayer3DPose(
        {
          id: 'FOURTH_OFF',
          team: 'HOME',
          role: 'MID',
          x: 52.5,
          y: 0,
          vx: 0,
          vy: 0,
          z: 0,
          vz: 0,
          facingX: 0,
          facingY: 1,
          stamina: 100,
          stridePhase: 0,
          kickSwing: 0,
          gkDiveTimer: 0,
          diveDirY: 0,
          slideTackleTimer: 0,
          knockedDownTimer: 0,
          aerialAction: 'NONE',
          isCarrier: false,
        },
        effBall.x,
        effBall.y,
        simAnimSec
      );
      if (snap.officials.fourthOfficialBoardTimer > 0) {
        fourthPose.leftShoulderPitch = -2.1;
        fourthPose.rightShoulderPitch = -2.1;
        subBoardMesh.visible = true;
      } else {
        subBoardMesh.visible = false;
      }
      applyPoseToRig(
        fourthOfficialRig,
        fourthPose,
        -3.2,
        -34.8,
        Math.PI / 2,
        dt,
        didReplayTransition,
        shadowCfg
      );

      // Update Patterned 3D Ball with Smooth Damping, Slow-Mo Replay Sync & Carrier/GK/Throw-In Hand Sync
      let targetBallX = effBallWx;
      let targetBallZ = effBallWz;
      let targetBallY = BALL_RADIUS + Math.max(0, effBall.z * 1.05);
      // Keep on-target shots entering the goal cleanly beneath the 2.44m crossbar
      if (Math.abs(effBallWx) > 48.5 && Math.abs(effBallWz) < 3.85 && effBall.inFlight) {
        targetBallY = Math.min(2.22, targetBallY);
      }

      if (carrierFootTarget && !effBall.inFlight && (activeReplayFrame || snap.goalCelebrationTimer <= 0)) {
        const fLen = Math.hypot(carrierFootTarget.fx, carrierFootTarget.fz);
        const dirX = fLen > 0.05 ? carrierFootTarget.fx / fLen : 1;
        const dirZ = fLen > 0.05 ? carrierFootTarget.fz / fLen : 0;
        if (carrierFootTarget.mode === 'GK_HOLD') {
          // Lock ball seamlessly to exact 3D world midpoint of GK's left & right gloves
          if (carrierFootTarget.rig) {
            carrierFootTarget.rig.root.updateMatrixWorld(true);
            carrierFootTarget.rig.leftGlove.getWorldPosition(_gloveL);
            carrierFootTarget.rig.rightGlove.getWorldPosition(_gloveR);
            targetBallX = (_gloveL.x + _gloveR.x) * 0.5 + dirX * 0.08;
            targetBallZ = (_gloveL.z + _gloveR.z) * 0.5 + dirZ * 0.08;
            targetBallY = Math.max(0.45, (_gloveL.y + _gloveR.y) * 0.5);
          } else {
            targetBallX = carrierFootTarget.x + dirX * 0.36;
            targetBallZ = carrierFootTarget.z + dirZ * 0.36;
            targetBallY = 1.12;
          }
        } else if (carrierFootTarget.mode === 'THROW_IN') {
          // Held overhead synced to exact raised hands/gloves world midpoint regardless of player height!
          if (carrierFootTarget.rig) {
            carrierFootTarget.rig.root.updateMatrixWorld(true);
            carrierFootTarget.rig.leftGlove.getWorldPosition(_gloveL);
            carrierFootTarget.rig.rightGlove.getWorldPosition(_gloveR);
            targetBallX = (_gloveL.x + _gloveR.x) * 0.5 + dirX * 0.06;
            targetBallZ = (_gloveL.z + _gloveR.z) * 0.5 + dirZ * 0.06;
            targetBallY = Math.max(1.42, (_gloveL.y + _gloveR.y) * 0.5 + 0.14);
          } else {
            targetBallX = carrierFootTarget.x + dirX * 0.14;
            targetBallZ = carrierFootTarget.z + dirZ * 0.14;
            targetBallY = 1.92;
          }
        } else {
          // Tight outfield close-control dribble tap aligned with alternating boot side
          const dribbleTap = 0.34 + Math.abs(Math.sin(carrierFootTarget.animPhase)) * 0.12;
          const sideShift = Math.sin(carrierFootTarget.animPhase) * 0.11;
          const perpX = -dirZ;
          const perpZ = dirX;
          targetBallX = carrierFootTarget.x + dirX * dribbleTap + perpX * sideShift;
          targetBallZ = carrierFootTarget.z + dirZ * dribbleTap + perpZ * sideShift;
          targetBallY = BALL_RADIUS;
        }
      }

      const ballJumpDist = Math.hypot(
        targetBallX - smoothBallPos.x,
        targetBallY - smoothBallPos.y,
        targetBallZ - smoothBallPos.z
      );
      if (
        activeReplayFrame ||
        didReplayTransition ||
        !ballPosInitialized ||
        justBecameVisible ||
        ballJumpDist > 14.0
      ) {
        ballPosInitialized = true;
        smoothBallPos.set(targetBallX, targetBallY, targetBallZ);
        if (!activeReplayFrame) ballTrailHistory.length = 0;
      } else {
        const ballSmoothRate = carrierFootTarget ? 44 : 28;
        const ballAlpha = 1 - Math.exp(-ballSmoothRate * dt);
        smoothBallPos.x += (targetBallX - smoothBallPos.x) * ballAlpha;
        smoothBallPos.y += (targetBallY - smoothBallPos.y) * ballAlpha;
        smoothBallPos.z += (targetBallZ - smoothBallPos.z) * ballAlpha;
      }

      ballMesh.position.copy(smoothBallPos);
      ballMesh.rotation.set(
        effBall.spinAngle,
        effBall.spinAngle * 0.7,
        effBall.spinAngle * 0.4
      );
      ballShadow.position.set(smoothBallPos.x, 0.025, smoothBallPos.z);
      const shadowScale = Math.max(0.35, 1 - Math.max(0, smoothBallPos.y - BALL_RADIUS) * 0.12);
      ballShadow.scale.setScalar(shadowScale);

      const ballSpeed = Math.hypot(effBall.vx, effBall.vy);
      ballTrailHistory.unshift({
        x: smoothBallPos.x,
        y: smoothBallPos.y,
        z: smoothBallPos.z,
      });
      if (ballTrailHistory.length > BALL_TRAIL_LEN) {
        ballTrailHistory.pop();
      }
      const cometState = computePowerShotCometState(
        ballSpeed,
        Boolean(effBall.inFlight),
        effBall.z
      );
      for (let i = 0; i < BALL_TRAIL_LEN; i++) {
        const tm = ballTrailMeshes[i];
        const pt = ballTrailHistory[i];
        if (cometState.showTrail && pt && i > 0) {
          tm.visible = true;
          tm.position.set(pt.x, pt.y, pt.z);
          tm.scale.setScalar(cometState.scaleBoost);
          (tm.material as THREE.MeshBasicMaterial).color.setHex(
            cometState.isPowerComet && i <= 2 ? 0xfacc15 : cometState.tintHex
          );
        } else {
          tm.visible = false;
        }
      }

      // Lofted Ball Touchdown Turf Dust Ring & Spray
      if (smoothBallPos.y > 1.35 && effBall.inFlight) {
        wasBallHighInAir = true;
      } else if (wasBallHighInAir && smoothBallPos.y <= 0.36 && !activeReplayFrame) {
        wasBallHighInAir = false;
        ballLandingRingTimer = 0.48;
        ballLandingRing.position.set(smoothBallPos.x, 0.034, smoothBallPos.z);
        spawnTurfSpray(smoothBallPos.x, smoothBallPos.z);
      }
      if (ballLandingRingTimer > 0 && !activeReplayFrame) {
        ballLandingRingTimer = Math.max(0, ballLandingRingTimer - dt);
        const prog = 1 - ballLandingRingTimer / 0.48;
        ballLandingRing.visible = true;
        ballLandingRing.scale.setScalar(0.8 + prog * 2.4);
        ballLandingRingMat.opacity = (1 - prog) * 0.55;
      } else {
        ballLandingRing.visible = false;
      }

      // 3D Broadcast Virtual Offside Laser Line across Turf during Offside Calls & VAR Checks!
      const showOffside3D =
        Boolean(snap.offsideLine?.active && (snap.offsideLine.timer ?? 0) > 0) ||
        Boolean(snap.varActive);
      if (showOffside3D && !activeReplayFrame) {
        offsideLineGroup.visible = true;
        const lineWx = snap.offsideLine?.active
          ? snap.offsideLine.x * 105 - 52.5
          : Math.max(-44, Math.min(44, bWx));
        offsideLineGroup.position.set(lineWx, 0, 0);
        const pulseOp = 0.65 + Math.sin(timeSec * 10) * 0.25;
        offsideRedMat.opacity = pulseOp;
        offsideCyanMat.opacity = pulseOp * 0.78;
      } else {
        offsideLineGroup.visible = false;
      }

      // Referee Vanishing Spray Foam on Free Kicks (Curved Arc Oriented Perpendicular to Target Goal!)
      if (snap.setPieceType === 'FREE_KICK' && snap.setPieceTimer > 0 && !activeReplayFrame) {
        vanishingSprayGroup.visible = true;
        sprayBallRing.position.set(bWx, 0.03, bWz);
        const wallTf = computeFreeKickWallTransform(bWx, bWz, snap.setPieceAttTeam);
        sprayWallPivot.position.set(wallTf.wallX, 0, wallTf.wallZ);
        sprayWallPivot.rotation.y = wallTf.yawRad;
      } else {
        vanishingSprayGroup.visible = false;
      }

      if (
        !activeReplayFrame &&
        snap.ball.inFlight &&
        snap.goalCelebrationTimer <= 0 &&
        snap.walkoutTimer <= 0 &&
        !snap.trophyCeremonyActive &&
        typeof snap.ball.targetX === 'number' &&
        typeof snap.ball.targetY === 'number'
      ) {
        targetLandingRing.visible = true;
        targetLandingRing.position.set(
          snap.ball.targetX - 52.5,
          0.03,
          snap.ball.targetY - 34
        );
        const pulseScale = 0.85 + Math.sin(timeSec * 12) * 0.18;
        targetLandingRing.scale.setScalar(pulseScale);
      } else {
        targetLandingRing.visible = false;
      }

      // Update Turf / Rain Splash / Snow Puff Particles (skip GPU upload when idle!)
      let anyTurfAlive = false;
      for (let i = 0; i < turfParticlesCount; i++) {
        const p = turfPositions[i];
        if (p.life > 0) {
          anyTurfAlive = true;
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.vy -= 6.5 * dt;
          particleDummy.position.set(p.x, Math.max(0.03, p.y), p.z);
          particleDummy.scale.setScalar(Math.max(0.2, p.life * 2));
          particleDummy.updateMatrix();
          turfInst.setMatrixAt(i, particleDummy.matrix);
        } else if (turfParticlesWereActive) {
          particleDummy.position.set(0, -10, 0);
          particleDummy.scale.setScalar(0.01);
          particleDummy.updateMatrix();
          turfInst.setMatrixAt(i, particleDummy.matrix);
        }
      }
      if (anyTurfAlive || turfParticlesWereActive) {
        turfInst.visible = anyTurfAlive;
        turfInst.instanceMatrix.needsUpdate = true;
        turfParticlesWereActive = anyTurfAlive;
      }

      // Update Woodwork Post Impact Metallic Sparks
      let anySparkAlive = false;
      for (let i = 0; i < SPARK_COUNT; i++) {
        const sp = sparkParticles[i];
        if (sp.life > 0) {
          anySparkAlive = true;
          sp.life -= dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.z += sp.vz * dt;
          sp.vy -= 9.8 * dt;
          particleDummy.position.set(sp.x, Math.max(0.05, sp.y), sp.z);
          particleDummy.scale.setScalar(Math.max(0.15, sp.life * 2.5));
        } else {
          particleDummy.position.set(0, -10, 0);
          particleDummy.scale.setScalar(0.01);
        }
        particleDummy.updateMatrix();
        sparkInst.setMatrixAt(i, particleDummy.matrix);
      }
      sparkInst.visible = anySparkAlive && !activeReplayFrame;
      if (anySparkAlive) {
        sparkInst.instanceMatrix.needsUpdate = true;
      }

      // Update Trophy Ceremony & Goal Celebration Confetti Burst (cleanly hidden during Replay!)
      if (!activeReplayFrame && (snap.trophyCeremonyActive || snap.goalCelebrationTimer > 0.2)) {
        confettiInst.visible = true;
        if (snap.trophyCeremonyActive && activeTrophyMeshGroup) {
          activeTrophyMeshGroup.position.y =
            2.35 + Math.abs(Math.sin(timeSec * 3.8)) * 0.42;
          activeTrophyMeshGroup.rotation.y = timeSec * 1.4;
        }
        const centerX = snap.trophyCeremonyActive
          ? 0
          : scorerHeroTarget
            ? scorerHeroTarget.wx
            : snap.celebratingTeam === 'HOME'
              ? 46
              : -46;
        const centerZ = snap.trophyCeremonyActive
          ? 0
          : scorerHeroTarget
            ? scorerHeroTarget.wz
            : 0;
        for (let i = 0; i < confettiCount; i++) {
          const cx =
            centerX + ((i % 22) - 11) * 0.65 + Math.sin(timeSec * 2 + i) * 0.4;
          const cy = 6.5 - ((timeSec * 2.2 + i * 0.17) % 6.2);
          const cz =
            centerZ +
            (Math.floor(i / 22) - 5) * 0.65 +
            Math.cos(timeSec * 2 + i) * 0.4;
          confettiDummy.position.set(cx, cy, cz);
          confettiDummy.rotation.set(
            timeSec * 4 + i,
            timeSec * 3 + i,
            timeSec * 2
          );
          confettiDummy.updateMatrix();
          confettiInst.setMatrixAt(i, confettiDummy.matrix);
        }
        confettiInst.instanceMatrix.needsUpdate = true;
      } else {
        confettiInst.visible = false;
      }

      // Phase C: True Slow-Motion 3D Goal Action Replay Camera (replaying recorded build-up, shot, GK dive & net impact!)
      const goalSideNow: 'LEFT' | 'RIGHT' = goalSideForReplay;

      const instantReplaySide: 'LEFT' | 'RIGHT' | null = isSlowMoReplayNow
        ? goalSideNow
        : null;

      const replayActiveNow = Boolean(instantReplaySide);
      if (replayActiveNow !== lastReplayBannerState) {
        lastReplayBannerState = replayActiveNow;
        setIsInstantGoalReplayActive(replayActiveNow);
      }

      const goalCamInput =
        snap.goalCelebrationTimer > 0 && !instantReplaySide
          ? {
              timer: snap.goalCelebrationTimer,
              scorerWorldX: scorerHeroTarget
                ? scorerHeroTarget.wx
                : goalSideNow === 'RIGHT'
                  ? 44
                  : -44,
              scorerWorldZ: scorerHeroTarget ? scorerHeroTarget.wz : 0,
              scorerFacingX: scorerHeroTarget
                ? scorerHeroTarget.fx
                : goalSideNow === 'RIGHT'
                  ? -1
                  : 1,
              scorerFacingY: scorerHeroTarget ? scorerHeroTarget.fz : 0,
              goalSide: goalSideNow,
            }
          : null;

      const currentCameraPhase:
        | 'NORMAL'
        | 'GOAL_IMPACT'
        | 'GOAL_CLOSEUP'
        | 'GOAL_REPLAY' = goalSeq.phase;
      const didBroadcastCut =
        currentCameraPhase !== lastCameraPhase &&
        currentCameraPhase !== 'NORMAL';
      if (currentCameraPhase !== lastCameraPhase && container) {
        container.dataset.cameraPhase = currentCameraPhase;
      }
      lastCameraPhase = currentCameraPhase;

      // Update 3D Camera Transform smoothly (instant FIFA TV broadcast cut into Goal Net Impact, Close-Up Hero Zoom, & Goal Replay + Dedicated Set-Piece Cameras!)
      const setPieceCamInput =
        !activeReplayFrame &&
        snap.setPieceTimer > 0 &&
        snap.setPieceType &&
        snap.setPieceType !== 'NONE'
          ? {
              type: snap.setPieceType,
              ballPitchX: snap.setPieceBallX ?? smoothBallPos.x + 52.5,
              ballPitchY: snap.setPieceBallY ?? smoothBallPos.z + 34,
              attTeam: snap.setPieceAttTeam,
              timer: snap.setPieceTimer,
            }
          : null;

      const camSpec = computeCamera3DTransform(
        cameraPresetRef.current,
        smoothBallPos.x + 52.5,
        smoothBallPos.z + 34,
        snap.walkoutTimer,
        snap.trophyCeremonyActive,
        snap.varActive,
        timeSec,
        instantReplaySide,
        freeOrbitRef.current,
        Boolean(snap.penaltyShootout?.active),
        goalCamInput,
        setPieceCamInput,
        isSlowMoReplayNow ? slowMoReplayProgress : undefined
      );
      camTargetPos.set(
        camSpec.position[0],
        camSpec.position[1],
        camSpec.position[2]
      );
      camTargetLook.set(
        camSpec.lookAt[0],
        camSpec.lookAt[1],
        camSpec.lookAt[2]
      );

      const mobileFovBoost =
        camera.aspect < 1.45 ? Math.min(16, (1.45 - camera.aspect) * 32) : 0;
      const desiredFov = camSpec.fov + mobileFovBoost;

      if (justBecameVisible || didBroadcastCut) {
        camera.position.copy(camTargetPos);
        currentLookAt.copy(camTargetLook);
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
      } else {
        const isHeroCloseupNow = currentCameraPhase === 'GOAL_CLOSEUP';
        const isGoalZoomNow = Boolean(goalCamInput) || replayActiveNow;
        const camPosAlpha =
          1 - Math.exp(-(isHeroCloseupNow ? 12.5 : isGoalZoomNow ? 8.5 : 5.2) * dt);
        const camLookAlpha =
          1 - Math.exp(-(isHeroCloseupNow ? 16.0 : isGoalZoomNow ? 11.5 : 7.5) * dt);
        camera.position.lerp(camTargetPos, camPosAlpha);
        currentLookAt.lerp(camTargetLook, camLookAlpha);
        if (Math.abs(camera.fov - desiredFov) > 0.08) {
          camera.fov +=
            (desiredFov - camera.fov) *
            (1 - Math.exp(-(isGoalZoomNow ? 10.0 : 6.5) * dt));
          camera.updateProjectionMatrix();
        }
      }
      camera.lookAt(currentLookAt);

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    // Mouse / Touch Free Orbit Drag & Wheel Zoom Listeners (strictly gated to 3D_FREE_ORBIT so mobile scroll never hijacks Broadcast camera!)
    const onPointerDown = (e: PointerEvent) => {
      if (cameraPresetRef.current !== '3D_FREE_ORBIT') return;
      dragStateRef.current.dragging = true;
      dragStateRef.current.lastX = e.clientX;
      dragStateRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (
        !dragStateRef.current.dragging ||
        cameraPresetRef.current !== '3D_FREE_ORBIT'
      ) {
        return;
      }
      const dx = e.clientX - dragStateRef.current.lastX;
      const dy = e.clientY - dragStateRef.current.lastY;
      dragStateRef.current.lastX = e.clientX;
      dragStateRef.current.lastY = e.clientY;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        freeOrbitRef.current.azimuthRad -= dx * 0.0075;
        freeOrbitRef.current.polarRad = Math.max(
          0.2,
          Math.min(1.4, freeOrbitRef.current.polarRad - dy * 0.006)
        );
      }
    };
    const onPointerUp = () => {
      dragStateRef.current.dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (cameraPresetRef.current === '3D_FREE_ORBIT') {
        e.preventDefault();
        freeOrbitRef.current.distance = Math.max(
          3.2,
          Math.min(92, freeOrbitRef.current.distance + e.deltaY * 0.03)
        );
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) {
        onWebGLUnavailableRef.current?.();
      }
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('webglcontextlost', onContextLost);
    domElem.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domElem.addEventListener('wheel', onWheel, { passive: false });

    const applyResolutionSettings = (preset: Resolution3DPreset) => {
      if (!container || disposed) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      const pxRatio = resolveEffective3DPixelRatio(
        preset,
        window.devicePixelRatio || 1,
        isSoftwareGl
      );
      // Set pixel ratio BEFORE setSize so WebGL buffer resizes immediately!
      renderer.setPixelRatio(pxRatio);
      renderer.setSize(w, h, false);
      // Toggle expensive PBR IBL & Dynamic Shadows based on quality preset for massive FPS boost in LOW/MEDIUM
      scene.environment = preset === 'LOW' ? null : stadiumEnvTex;
      if (!isSoftwareGl) {
        const enableDynamicShadow = preset !== 'LOW';
        renderer.shadowMap.enabled = enableDynamicShadow;
        sunLight.castShadow = enableDynamicShadow;
        if (enableDynamicShadow) {
          const targetShadowMap =
            preset === 'ULTRA' ? 2048 : preset === 'HIGH' ? 1536 : 1024;
          if (sunLight.shadow.mapSize.width !== targetShadowMap) {
            sunLight.shadow.mapSize.set(targetShadowMap, targetShadowMap);
            sunLight.shadow.map?.dispose();
            sunLight.shadow.map = null;
          }
        }
      }
    };
    applyResolution3DRef.current = applyResolutionSettings;

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const pxRatio = resolveEffective3DPixelRatio(
        resolution3DRef.current,
        window.devicePixelRatio || 1,
        isSoftwareGl
      );
      renderer.setPixelRatio(pxRatio);
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => handleResize())
        : null;
    resizeObserver?.observe(container);

    wakeRenderLoopRef.current = () => {
      if (disposed) return;
      handleResize();
      if (idleTimeoutId !== null) {
        window.clearTimeout(idleTimeoutId);
        idleTimeoutId = null;
        lastTimeMs = performance.now();
        afterDraw(tick);
      }
    };

    afterDraw(tick);

    return () => {
      disposed = true;
      wakeRenderLoopRef.current = null;
      applyResolution3DRef.current = null;
      if (idleTimeoutId !== null) {
        window.clearTimeout(idleTimeoutId);
      }
      cancelAnimationFrame(rafId);
      domElem.removeEventListener('webglcontextlost', onContextLost);
      domElem.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domElem.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      stadiumEnvTex?.dispose();
      pmrem?.dispose();
      adTexture.dispose();
      jumboTex.dispose();
      activeSkyTex.dispose();
      activeStandTexA?.dispose();
      activeStandTexB?.dispose();
      activeUltrasTexHome?.dispose();
      activeUltrasTexAway?.dispose();
      activeHomeCornerTex.dispose();
      activeAwayCornerTex.dispose();
      sharedContactShadowTex.dispose();
      pitchMat.map?.dispose();
      playerRigs.forEach((rig) => disposeArticulatedRigTextures(rig));
      const finalBenchSubs = (stadiumGroup.userData.benchSubs || []) as {
        rig: ArticulatedRig;
      }[];
      finalBenchSubs.forEach((b) => disposeArticulatedRigTextures(b.rig));
      disposeArticulatedRigTextures(homeManagerRig);
      disposeArticulatedRigTextures(awayManagerRig);
      disposeArticulatedRigTextures(subOutRig);
      disposeArticulatedRigTextures(subInRig);
      disposeArticulatedRigTextures(homeWarmupRig);
      disposeArticulatedRigTextures(awayWarmupRig);
      disposeArticulatedRigTextures(refereeRig);
      disposeArticulatedRigTextures(linesmanTopRig);
      disposeArticulatedRigTextures(linesmanBotRig);
      disposeArticulatedRigTextures(fourthOfficialRig);
      disposeGroupChildren(stadiumGroup);
      disposeGroupChildren(trophyStageGroup);
      renderer.dispose();
    };
  }, [snapshotRef]);

  const snap = snapshotRef.current;
  const activeCampaign =
    LED_ADBOARD_CAMPAIGNS[activeAdCampaignIdx] || LED_ADBOARD_CAMPAIGNS[0];
  const activeTrophySpec = resolveAuthenticTrophy3DSpec(
    snap.competitionName,
    snap.stageLabel
  );

  const activeCameraShortLabel =
    cameraPreset === '3D_BROADCAST'
      ? 'TV Broadcast'
      : cameraPreset === '3D_DYNAMIC'
      ? 'Sideline'
      : cameraPreset === '3D_BEHIND_GOAL'
      ? 'Belakang Gawang'
      : cameraPreset === '3D_TACTICAL'
      ? 'Helikopter'
      : cameraPreset === '3D_FREE_ORBIT'
      ? 'Bebas Orbit'
      : '2D Klasik';

  return (
    <div
      data-testid="match-pitch-3d-root"
      className="relative w-full h-full bg-[#050914] overflow-hidden select-none rounded-lg"
    >
      {/* Three.js WebGL Viewport (Exact 100% container fit — zero mobile clipping!) */}
      <div
        ref={mountRef}
        className={`w-full h-full ${
          cameraPreset === '3D_FREE_ORBIT'
            ? 'cursor-grab active:cursor-grabbing touch-none'
            : 'touch-pan-y'
        }`}
        title={
          cameraPreset === '3D_FREE_ORBIT'
            ? 'Drag untuk memutar kamera 3D bebas (Free Orbit)'
            : 'Tampilan Stadion 3D Siaran TV'
        }
      />

      {/* 3D Projected Overhead Ball Carrier Floating Nametag */}
      <div
        ref={carrierLabelRef}
        data-testid="carrier-3d-floating-nametag"
        style={{ display: 'none' }}
        className="pointer-events-none absolute top-0 left-0 z-20 px-1.5 py-0.5 rounded bg-slate-950/85 border border-emerald-400/70 text-[9px] sm:text-[10px] font-mono font-bold text-emerald-200 whitespace-nowrap shadow"
      />

      {/* Minimal FM-Style Top-Left Live Event Indicator (ONLY shown during active highlights — zero backdrop-blur over WebGL!) */}
      {fmHighlightReasonLabel && (
        <div className="absolute top-2 left-2 z-20 pointer-events-none max-w-[58%]">
          <span
            data-testid="fm-3d-highlight-reason-badge"
            className="inline-block truncate max-w-full px-2 py-0.5 rounded bg-slate-950/90 border border-amber-400/50 text-amber-200 text-[9px] sm:text-[10px] font-bold tracking-wide shadow"
          >
            {fmHighlightReasonLabel}
          </span>
        </div>
      )}

      {/* Minimal FM-Style Top-Right Camera, 3D Resolution & 3D Menu Trigger (Clean unobstructed pitch!) */}
      <div className="absolute top-2 right-2 z-30 flex items-center gap-1">
        <button
          type="button"
          data-testid="quick-cycle-3d-resolution-btn"
          onClick={() => {
            const order: Resolution3DPreset[] = ['LOW', 'MEDIUM', 'HIGH', 'ULTRA'];
            const next =
              order[(order.indexOf(resolution3D) + 1) % order.length];
            handleSelectResolution3D(next);
          }}
          className="px-2 py-1 rounded-md text-[10px] font-mono font-bold bg-slate-950/90 hover:bg-slate-900 text-sky-300 border border-sky-400/40 transition cursor-pointer shadow"
          title="Klik untuk mengganti Kualitas Resolusi Render 3D (SD 0.75x / HD 1.0x / FHD+ 1.5x / 4K Ultra 2.25x)"
        >
          🖥️{' '}
          {RESOLUTION_3D_PRESETS.find((p) => p.id === resolution3D)?.badge ||
            'FHD 1.5x'}
        </button>
        <button
          type="button"
          data-testid="toggle-3d-controls-menu-btn"
          onClick={() => {
            setShowStadiumCustomizer(false);
            setShowControlsMenu((v) => !v);
          }}
          className={`px-2 py-1 rounded-md text-[10px] font-bold border transition cursor-pointer shadow ${
            showControlsMenu
              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
              : 'bg-slate-950/90 text-slate-100 border-white/15 hover:bg-slate-900'
          }`}
          title="Buka Pengaturan Kamera, Resolusi 3D, Animasi, & Kustom Stadion 3D"
        >
          🎥 {activeCameraShortLabel} ▾
        </button>
        <button
          type="button"
          data-testid="quick-switch-2d-corner-btn"
          onClick={() => {
            setShowControlsMenu(false);
            setShowStadiumCustomizer(false);
            onChangeCameraPreset('2D_CLASSIC');
          }}
          className="px-2 py-1 rounded-md text-[10px] font-bold bg-slate-950/90 hover:bg-slate-900 text-slate-200 border border-white/15 transition cursor-pointer shadow"
          title="Beralih ke Tampilan 2D Taktis"
        >
          2D
        </button>
      </div>

      {/* Instant Slow-Mo Goal Replay Broadcast Watermark */}
      {isInstantGoalReplayActive && (
        <div
          data-testid="instant-goal-replay-3d-banner"
          className="absolute top-10 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-md bg-rose-950/92 border border-rose-400/80 text-center shadow-xl pointer-events-none"
        >
          <div className="text-[10px] font-black uppercase tracking-wider text-rose-200 whitespace-nowrap">
            ⏪ REPLAY GOL 3D · SLOW-MO 0.5x
          </div>
        </div>
      )}

      {/* FIFA / Broadcast TV Goal Celebration Lower-Third Graphic (Pinned bottom-center so close-up scorer face stays 100% clear!) */}
      {snap.goalCelebrationTimer > 0 &&
        !isInstantGoalReplayActive &&
        !snap.trophyCeremonyActive &&
        !showControlsMenu &&
        !showStadiumCustomizer && (
          <div
            data-testid="goal-celebration-3d-banner"
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-lg bg-slate-950/92 border border-emerald-400/80 shadow-2xl pointer-events-none max-w-[92%]"
          >
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <span
                className="inline-block w-1.5 h-7 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    snap.celebratingTeam === 'AWAY'
                      ? snap.awayColorPrimary
                      : snap.homeColorPrimary,
                }}
              />
              <div className="min-w-0">
                <div className="text-[9px] font-mono uppercase tracking-widest text-emerald-300 font-black">
                  {snap.lastGoalBadge || '⚽ GOOOL!'} · {snap.lastGoalMinute ?? snap.minute}&apos;
                </div>
                <div className="text-xs sm:text-sm font-black text-white truncate max-w-[190px] sm:max-w-[260px]">
                  {snap.lastScorerNumber ? `#${snap.lastScorerNumber} ` : ''}
                  {snap.lastScorerName ||
                    (snap.celebratingTeam === 'AWAY'
                      ? snap.awayName
                      : snap.homeName)}
                </div>
              </div>
              <div className="pl-2.5 ml-1 border-l border-white/15 font-mono text-sm sm:text-base font-black text-amber-300">
                {snap.homeScore} - {snap.awayScore}
              </div>
            </div>
          </div>
        )}

      {/* Live Biomechanics Action Callout (Only dramatic actions; hidden during Goal/VAR/Trophy banners) */}
      {liveActionCallout &&
        snap.walkoutTimer <= 0 &&
        snap.goalCelebrationTimer <= 0 &&
        !snap.varActive &&
        !snap.trophyCeremonyActive &&
        !showControlsMenu && (
          <div className="absolute top-9 left-2 z-20 px-2 py-0.5 rounded bg-slate-950/90 border border-sky-400/40 text-sky-200 text-[9px] sm:text-[10px] font-bold shadow pointer-events-none max-w-[65%] truncate">
            {liveActionCallout}
          </div>
        )}

      {/* FIFA / UEFA 3D Broadcast Lower-Third: Live Substitution Graphic */}
      {subBroadcast3D &&
        snap.goalCelebrationTimer <= 0 &&
        !snap.trophyCeremonyActive &&
        !showControlsMenu &&
        !showStadiumCustomizer && (
          <div
            data-testid="sub-3d-broadcast-banner"
            className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-lg bg-slate-950/92 border border-emerald-400/60 shadow-2xl pointer-events-none max-w-[92%]"
          >
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <span
                className="inline-block w-1.5 h-8 rounded-full shrink-0"
                style={{ backgroundColor: subBroadcast3D.clubColor }}
              />
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-extrabold text-emerald-300">
                  <span>▲ IN</span>
                  <span className="font-mono text-white">#{subBroadcast3D.inNum}</span>
                  <span className="truncate max-w-[160px] text-white">
                    {subBroadcast3D.inName}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-rose-400">
                  <span>▼ OUT</span>
                  <span className="font-mono text-slate-300">#{subBroadcast3D.outNum}</span>
                  <span className="truncate max-w-[160px] text-slate-300">
                    {subBroadcast3D.outName}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

      {/* FIFA / UEFA 3D Broadcast Lower-Third: Yellow / Red Card Booking Graphic */}
      {cardBroadcast3D &&
        !subBroadcast3D &&
        snap.goalCelebrationTimer <= 0 &&
        !snap.trophyCeremonyActive &&
        !showControlsMenu &&
        !showStadiumCustomizer && (
          <div
            data-testid="card-3d-broadcast-banner"
            className={`absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-lg bg-slate-950/92 border shadow-2xl pointer-events-none max-w-[92%] ${
              cardBroadcast3D.color === 'RED'
                ? 'border-rose-500/80'
                : 'border-amber-400/80'
            }`}
          >
            <div className="flex items-center gap-2 whitespace-nowrap">
              <span
                className={`inline-block w-3 h-4 rounded-[2px] border border-white/60 shrink-0 ${
                  cardBroadcast3D.color === 'RED' ? 'bg-rose-500' : 'bg-amber-400'
                }`}
              />
              <div className="min-w-0">
                <div
                  className={`text-[9px] font-mono uppercase font-black tracking-wider ${
                    cardBroadcast3D.color === 'RED' ? 'text-rose-300' : 'text-amber-300'
                  }`}
                >
                  {cardBroadcast3D.color === 'RED' ? 'KARTU MERAH' : 'KARTU KUNING'}
                </div>
                <div className="text-[11px] font-bold text-white truncate max-w-[230px]">
                  {cardBroadcast3D.text}
                </div>
              </div>
            </div>
          </div>
        )}

      {/* Tunnel Walkout & Starting XI TV Broadcast Lower-Third (Ultra-clean FM style: 1-line strip on mobile, full XI on desktop) */}
      {snap.walkoutTimer > 0 && !showControlsMenu && !showStadiumCustomizer && (
        <div
          data-testid="walkout-tv-lineup-overlay"
          className="absolute bottom-2 left-2 right-2 z-20 mx-auto max-w-2xl px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-slate-950/92 border border-emerald-400/40 shadow-xl pointer-events-none"
        >
          {/* Mobile Compact Broadcast Ticker (Zero Pitch Obstruction!) */}
          <div className="sm:hidden flex items-center justify-between gap-2 text-[10px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="inline-block w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: snap.homeColorPrimary }}
              />
              <span className="font-bold text-white truncate">{snap.homeName}</span>
              <span className="font-mono text-emerald-300 text-[9px]">
                {snap.homeFormation || '4-3-3'}
              </span>
            </div>
            <span className="text-[9px] font-mono text-amber-300 font-bold shrink-0">
              VS
            </span>
            <div className="flex items-center gap-1.5 min-w-0 justify-end">
              <span className="font-mono text-sky-300 text-[9px]">
                {snap.awayFormation || '4-3-3'}
              </span>
              <span className="font-bold text-white truncate">{snap.awayName}</span>
              <span
                className="inline-block w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: snap.awayColorPrimary }}
              />
            </div>
          </div>

          {/* Desktop Dual Starting XI Broadcast Card */}
          <div className="hidden sm:block">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1 mb-1.5">
              <span className="text-[9.5px] font-mono uppercase tracking-wider text-emerald-300 font-bold">
                PRE-MATCH WALKOUT · STARTING XI
              </span>
              <span className="text-[9.5px] font-mono text-amber-300 font-bold">
                {snap.homeFormation || '4-3-3'} vs {snap.awayFormation || '4-3-3'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-[10px]">
              <div>
                <div className="flex items-center gap-1.5 font-extrabold text-white mb-1">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm border border-white/40 shrink-0"
                    style={{ backgroundColor: snap.homeColorPrimary }}
                  />
                  <span className="truncate">{snap.homeName}</span>
                  <span className="font-mono text-emerald-300 ml-auto shrink-0">
                    {snap.homeFormation || 'XI'}
                  </span>
                </div>
                {snap.homeLineupNames && snap.homeLineupNames.length > 0 && (
                  <div className="grid grid-cols-3 gap-x-1.5 gap-y-0.5 text-[8.5px] leading-tight text-slate-200 font-mono">
                    {snap.homeLineupNames.slice(0, 11).map((p, idx) => (
                      <div key={`hl-${idx}`} className="truncate">
                        <span className="text-emerald-400 font-bold">#{p.number}</span>{' '}
                        {p.name.split(' ').slice(-1)[0]}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="border-l border-white/10 pl-2.5">
                <div className="flex items-center gap-1.5 font-extrabold text-white mb-1">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-sm border border-white/40 shrink-0"
                    style={{ backgroundColor: snap.awayColorPrimary }}
                  />
                  <span className="truncate">{snap.awayName}</span>
                  <span className="font-mono text-sky-300 ml-auto shrink-0">
                    {snap.awayFormation || 'XI'}
                  </span>
                </div>
                {snap.awayLineupNames && snap.awayLineupNames.length > 0 && (
                  <div className="grid grid-cols-3 gap-x-1.5 gap-y-0.5 text-[8.5px] leading-tight text-slate-200 font-mono">
                    {snap.awayLineupNames.slice(0, 11).map((p, idx) => (
                      <div key={`al-${idx}`} className="truncate">
                        <span className="text-sky-400 font-bold">#{p.number}</span>{' '}
                        {p.name.split(' ').slice(-1)[0]}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3D Penalty Shootout Live Broadcast Scoreboard & Dots HUD */}
      {snap.penaltyShootout?.active && (
        <div
          data-testid="penalty-shootout-3d-hud"
          className="absolute bottom-2 left-2 right-2 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-20 px-3 py-1.5 rounded-lg bg-slate-950/92 border border-amber-400/70 shadow-2xl pointer-events-none sm:min-w-[320px]"
        >
          <div className="flex items-center justify-between gap-2 text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-amber-300 mb-1">
            <span>🥅 ADU PENALTI · R{snap.penaltyShootout.round}</span>
            {snap.penaltyShootout.takerName && (
              <span className="text-white font-bold truncate">
                {snap.penaltyShootout.takerName}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-white truncate max-w-[68px]">
                {snap.homeName}
              </span>
              <div className="flex items-center gap-0.5">
                {Array.from({ length: Math.max(5, snap.penaltyShootout.homeDots.length) }).map(
                  (_, i) => {
                    const res = snap.penaltyShootout?.homeDots[i];
                    return (
                      <span
                        key={`hp-${i}`}
                        className={`inline-block w-2 h-2 rounded-full border ${
                          res === 'GOAL'
                            ? 'bg-emerald-400 border-emerald-200'
                            : res === 'MISS'
                            ? 'bg-rose-500 border-rose-200'
                            : 'bg-slate-800 border-slate-600'
                        }`}
                      />
                    );
                  }
                )}
              </div>
              <span className="font-black text-emerald-300">
                {snap.penaltyShootout.homeScore}
              </span>
            </div>
            <div className="flex items-center justify-between gap-1 border-l border-white/10 pl-2">
              <span className="font-black text-sky-300">
                {snap.penaltyShootout.awayScore}
              </span>
              <div className="flex items-center gap-0.5">
                {Array.from({ length: Math.max(5, snap.penaltyShootout.awayDots.length) }).map(
                  (_, i) => {
                    const res = snap.penaltyShootout?.awayDots[i];
                    return (
                      <span
                        key={`ap-${i}`}
                        className={`inline-block w-2 h-2 rounded-full border ${
                          res === 'GOAL'
                            ? 'bg-emerald-400 border-emerald-200'
                            : res === 'MISS'
                            ? 'bg-rose-500 border-rose-200'
                            : 'bg-slate-800 border-slate-600'
                        }`}
                      />
                    );
                  }
                )}
              </div>
              <span className="font-bold text-white truncate max-w-[68px] text-right">
                {snap.awayName}
              </span>
            </div>
          </div>
        </div>
      )}

      {snap.varActive && (
        <div
          data-testid="var-3d-review-banner"
          className="absolute top-10 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-md bg-slate-950/92 border border-sky-400 text-center shadow-2xl pointer-events-none max-w-[90%]"
        >
          <div className="text-[10px] font-black uppercase tracking-wider text-sky-300">
            📺 VAR REFEREE REVIEW
          </div>
          <div className="text-[11px] font-bold text-white mt-0.5 truncate">
            {snap.varDecisionText ||
              'Wasit memeriksa monitor VAR di pinggir lapangan...'}
          </div>
        </div>
      )}

      {snap.trophyCeremonyActive && (
        <div className="absolute top-10 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-md bg-gradient-to-r from-amber-950/95 via-slate-950/95 to-amber-950/95 border border-amber-400 text-center shadow-2xl pointer-events-none max-w-[90%]">
          <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-amber-300">
            🏆 {activeTrophySpec.title}
          </div>
          <div className="text-xs sm:text-sm font-black text-white mt-0.5 truncate">
            CHAMPIONS:{' '}
            {snap.trophyWinnerTeam === 'HOME' ? snap.homeName : snap.awayName}
          </div>
        </div>
      )}

      {/* Collapsible FM-Style Camera, Highlight Director & 3D Stadium Popover */}
      {showControlsMenu && (
        <div
          data-testid="fm-3d-controls-popover"
          className="absolute top-10 right-2 z-40 w-[285px] sm:w-[330px] max-h-[calc(100%-3rem)] overflow-y-auto p-2.5 rounded-xl bg-slate-950/95 border border-white/15 shadow-2xl text-slate-200 space-y-2.5"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-[11px] font-bold text-white">
              🎥 Kamera & Kontrol 3D (FM)
            </span>
            <button
              type="button"
              onClick={() => setShowControlsMenu(false)}
              className="text-slate-400 hover:text-white text-xs font-bold px-1.5 py-0.5 cursor-pointer"
            >
              ✕
            </button>
          </div>

          {/* Camera Angles */}
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase mb-1">
              Sudut Kamera
            </div>
            <div className="grid grid-cols-2 gap-1">
              {(
                [
                  { id: '2D_CLASSIC', label: '📋 2D Klasik' },
                  { id: '3D_BROADCAST', label: '🎥 TV Broadcast' },
                  { id: '3D_DYNAMIC', label: '⚡ Sideline' },
                  { id: '3D_BEHIND_GOAL', label: '🥅 Belakang Gawang' },
                  { id: '3D_TACTICAL', label: '🚁 Helikopter' },
                  { id: '3D_FREE_ORBIT', label: '🕹️ Bebas Orbit' },
                ] as { id: Camera3DPreset; label: string }[]
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  data-testid={`cam-preset-${cam.id}`}
                  onClick={() => {
                    onChangeCameraPreset(cam.id);
                    setShowControlsMenu(false);
                  }}
                  className={`px-2 py-1.5 rounded text-[10px] font-bold transition text-left cursor-pointer ${
                    cameraPreset === cam.id
                      ? 'bg-emerald-500 text-slate-950 shadow'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-white/5'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>

          {/* FM Highlight Director Modes */}
          {fmDirectorMode && onChangeFmDirectorMode && (
            <div>
              <div className="text-[9px] font-mono text-slate-400 uppercase mb-1">
                Sutradara Highlight FM (2D ↔ 3D)
              </div>
              <div className="grid grid-cols-2 gap-1">
                {FM_HIGHLIGHT_DIRECTOR_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`3d-hud-fm-mode-${m.id}`}
                    title={m.description}
                    onClick={() => {
                      onChangeFmDirectorMode(m.id);
                      setShowControlsMenu(false);
                    }}
                    className={`px-2 py-1.5 rounded text-[10px] font-bold transition text-left cursor-pointer ${
                      fmDirectorMode === m.id
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-white/5'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Toggles & Stadium Actions */}
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase mb-1">
              Fitur Stadion & Siaran
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-testid="toggle-stadium-customizer-btn"
                onClick={() => {
                  setShowControlsMenu(false);
                  setShowStadiumCustomizer(true);
                }}
                className="px-2 py-1.5 rounded text-[10px] font-bold bg-sky-500/20 text-sky-200 border border-sky-400/40 hover:bg-sky-500/30 text-left cursor-pointer"
              >
                🏟️ Kustom Stadion
              </button>

              <button
                type="button"
                data-testid="toggle-auto-goal-replay-btn"
                onClick={() =>
                  setAutoGoalReplayEnabled((v) => {
                    const next = !v;
                    saveMatch3DPreferences({ autoGoalReplay: next });
                    return next;
                  })
                }
                className={`px-2 py-1.5 rounded text-[10px] font-bold border text-left cursor-pointer transition ${
                  autoGoalReplayEnabled
                    ? 'bg-rose-500/20 text-rose-200 border-rose-400/50'
                    : 'bg-slate-900 text-slate-400 border-white/10'
                }`}
              >
                ⏪ Replay Gol {autoGoalReplayEnabled ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                data-testid="toggle-3d-tactical-ar-btn"
                onClick={() =>
                  setShowTacticalOverlay3D((v) => {
                    const next = !v;
                    saveMatch3DPreferences({ tacticalOverlay3D: next });
                    return next;
                  })
                }
                className={`px-2 py-1.5 rounded text-[10px] font-bold border text-left cursor-pointer transition ${
                  showTacticalOverlay3D
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                    : 'bg-slate-900 text-slate-400 border-white/10'
                }`}
              >
                🧭 AR Taktis {showTacticalOverlay3D ? 'ON' : 'OFF'}
              </button>

              {onToggleMiniRadar && (
                <button
                  type="button"
                  data-testid="toggle-mini-radar-btn"
                  onClick={onToggleMiniRadar}
                  className={`px-2 py-1.5 rounded text-[10px] font-bold border text-left cursor-pointer transition ${
                    showMiniRadar
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                      : 'bg-slate-900 text-slate-400 border-white/10'
                  }`}
                >
                  📡 Radar 2D {showMiniRadar ? 'ON' : 'OFF'}
                </button>
              )}

              {onTriggerWalkout && (
                <button
                  type="button"
                  data-testid="trigger-3d-walkout-btn"
                  onClick={() => {
                    onTriggerWalkout();
                    setShowControlsMenu(false);
                  }}
                  className="px-2 py-1.5 rounded text-[10px] font-bold bg-slate-900 text-emerald-300 border border-emerald-500/30 hover:bg-slate-800 text-left cursor-pointer"
                >
                  🚶‍♂️ Walkout 3D
                </button>
              )}

              {onTriggerVarCheck && (
                <button
                  type="button"
                  data-testid="trigger-3d-var-btn"
                  onClick={() => {
                    onTriggerVarCheck();
                    setShowControlsMenu(false);
                  }}
                  className="px-2 py-1.5 rounded text-[10px] font-bold bg-slate-900 text-sky-300 border border-sky-500/30 hover:bg-slate-800 text-left cursor-pointer"
                >
                  📺 Cek VAR 3D
                </button>
              )}

              {onTriggerTrophyCeremony && (
                <button
                  type="button"
                  data-testid="trigger-3d-trophy-btn"
                  onClick={() => {
                    onTriggerTrophyCeremony();
                    setShowControlsMenu(false);
                  }}
                  className={`px-2 py-1.5 rounded text-[10px] font-bold border text-left cursor-pointer transition ${
                    snap.trophyCeremonyActive
                      ? 'bg-amber-400 text-slate-950 border-amber-200'
                      : 'bg-amber-500/15 text-amber-300 border-amber-400/40 hover:bg-amber-500/25'
                  }`}
                >
                  🏆 Trofi 3D
                </button>
              )}
            </div>
          </div>

          {/* 3D Resolution Quality Selector */}
          <div>
            <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 uppercase mb-1">
              <span>🖥️ Resolusi Render 3D</span>
              <span className="text-sky-300 font-bold">
                {
                  RESOLUTION_3D_PRESETS.find((r) => r.id === resolution3D)
                    ?.label
                }
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {RESOLUTION_3D_PRESETS.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  data-testid={`3d-res-preset-${res.id}`}
                  title={res.description}
                  onClick={() => handleSelectResolution3D(res.id)}
                  className={`px-1.5 py-1.5 rounded text-[9.5px] font-mono font-bold transition text-center cursor-pointer border ${
                    resolution3D === res.id
                      ? 'bg-sky-400 text-slate-950 border-sky-200 shadow'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border-white/10'
                  }`}
                >
                  {res.badge}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive 3D Animation Showcase Triggers */}
          <div>
            <div className="text-[9px] font-mono text-slate-400 uppercase mb-1">
              🤸 Putar & Tes Animasi 3D (Live Pitch)
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'BICYCLE_KICK', label: '🤸‍♂️ Salto Kick' },
                  { id: 'DIVING_HEADER', label: '🦅 Diving Head' },
                  { id: 'KNEE_SLIDE', label: '🔥 Knee Slide' },
                  { id: 'SIUU_JUMP', label: '🐐 Siuuu Jump' },
                  { id: 'BACKFLIP_SALTO', label: '🤸 Backflip' },
                  { id: 'CORNER_DANCE', label: '💃 Dance Gol' },
                  { id: 'ZEN_MEDITATION', label: '🧘‍♂️ Zen Haaland' },
                  { id: 'ARCHER_BOW', label: '🏹 Panah Gol' },
                  { id: 'ROULETTE_SKILL', label: '🌀 Roulette' },
                  { id: 'SLIDE_TACKLE', label: '💥 Tekelkeras' },
                  { id: 'GK_DIVE', label: '🧤 GK Terbang' },
                  { id: 'KICK_SHOT', label: '🚀 Power Shot' },
                ] as const
              ).map((anim) => (
                <button
                  key={anim.id}
                  type="button"
                  data-testid={`showcase-3d-anim-${anim.id}`}
                  onClick={() => triggerShowcaseAnimation(anim.id)}
                  className="px-1.5 py-1 rounded text-[9.5px] font-bold bg-slate-900 hover:bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 transition text-left truncate cursor-pointer"
                >
                  {anim.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[9px] text-slate-400 pt-1 border-t border-white/10 flex items-center justify-between">
            <span>LED: {activeCampaign.brand}</span>
            <span>🏆 {activeTrophySpec.title}</span>
          </div>
        </div>
      )}

      {/* Expandable 3D Stadium Customizer Drawer */}
      {showStadiumCustomizer && (
        <div
          data-testid="stadium-3d-customizer-panel"
          className="absolute top-10 right-2 z-40 w-[290px] sm:w-80 max-h-[calc(100%-3rem)] overflow-y-auto p-3 rounded-xl bg-slate-950/95 border border-sky-400/40 shadow-2xl text-xs text-slate-200 space-y-2.5"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="font-bold text-sky-300 text-[11px]">
              🏟️ Kustomisasi Stadion 3D
            </span>
            <button
              type="button"
              onClick={() => setShowStadiumCustomizer(false)}
              className="text-slate-400 hover:text-white font-bold px-1.5 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div>
            <div className="text-[10px] font-mono text-slate-400 uppercase mb-1">
              🖥️ Resolusi & Ketajaman Grafis 3D
            </div>
            <div className="grid grid-cols-2 gap-1">
              {RESOLUTION_3D_PRESETS.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  data-testid={`customizer-3d-res-${res.id}`}
                  onClick={() => handleSelectResolution3D(res.id)}
                  className={`p-1.5 rounded text-left border transition cursor-pointer ${
                    resolution3D === res.id
                      ? 'bg-sky-500/25 border-sky-400 text-white'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="text-[10px] font-extrabold">{res.label}</div>
                  <div className="text-[8.5px] text-slate-400 line-clamp-1">
                    {res.description}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono text-slate-400 uppercase mb-1">
              Arsitektur Stadion ({STADIUM_3D_PRESETS.length} Model)
            </div>
            <div className="grid grid-cols-2 gap-1">
              {STADIUM_3D_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`stadium-arch-${preset.id}`}
                  onClick={() => onChangeStadiumArch(preset.id)}
                  className={`p-1.5 rounded text-left border transition cursor-pointer ${
                    stadiumArch === preset.id
                      ? 'bg-sky-500/25 border-sky-400 text-white'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="text-[10px] font-extrabold">{preset.name}</div>
                  <div className="text-[9px] text-slate-400 line-clamp-1">
                    {preset.subtitle}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono text-slate-400 uppercase mb-1">
              Pola Potongan Rumput (Turf Pattern)
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'CLASSIC_STRIPES', label: 'Garis Klasik' },
                  { id: 'CHECKERED_GRID', label: 'Kotak Catur' },
                  { id: 'CONCENTRIC_CIRCLES', label: 'Lingkaran' },
                ] as { id: Turf3DPatternId; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTurfPattern(t.id)}
                  className={`px-1.5 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                    turfPattern === t.id
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-white/10 text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono text-slate-400 uppercase mb-1">
              Cuaca & Pencahayaan Stadion
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'NIGHT_FLOODLIGHTS', label: '🌙 Malam UCL' },
                  { id: 'GOLDEN_DUSK', label: '🌅 Senja Emas' },
                  { id: 'SUNNY_DAY', label: '☀️ Siang Cerah' },
                ] as { id: Stadium3DLightingId; label: string }[]
              ).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onChangeLightingMode(l.id)}
                  className={`px-1.5 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                    lightingMode === l.id
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-slate-900 border-white/10 text-slate-400'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
