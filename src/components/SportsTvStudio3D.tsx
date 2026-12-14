import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildDeterministicBroadcastEpisode,
  buildManagerQaSegment,
  buildTvBroadcastDossier,
  resolveSmartStudioDirectorState,
  sanitizeAiEpisodePayload,
  StudioShotType,
  TV_SPEAKER_PROFILES,
  TvBroadcastDossier,
  TvBroadcastEpisode,
  TvBroadcastSegment,
  TvBroadcastTopic,
  TvSpeakerId,
} from '../game/tvBroadcastEngine';
import {
  ArticulatedRig,
  computeGlbSkinTintColor,
  createArticulatedFootballerRig,
  syncGlbSkeletonFromRigState,
} from '../game/player3dRig';
import { drawStudioMonitorCanvas } from '../game/tvStudioBoardCanvas';
import {
  getSpeakerSpeechParams,
  NeuralVoiceTier,
  rankAndPickIndonesianVoice,
  splitSpeechChunks,
} from '../game/neuralSpeech';
import { soundEngine } from '../game/audio';
import {
  Club,
  Fixture,
  GameSettings,
  SeasonCalendarWeek,
  TransferLogEntry,
} from '../game/types';

type CameraPreset = 'AUTO' | StudioShotType;

type TvVoiceMode = 'AUTO' | 'EDGE_ONLY' | 'GEMINI';

interface SportsTvStudio3DProps {
  clubs: Club[];
  fixtures: Fixture[];
  calendar: SeasonCalendarWeek[];
  currentWeekIdx: number;
  userClubId: string;
  seasonLabel: string;
  settings: GameSettings;
  transferLog?: TransferLogEntry[];
  previousEpisodeSummary?: string;
  onUpdateEpisodeSummary: (summary: string) => void;
  onBackToPitch: () => void;
}

interface PresenterRig {
  id: TvSpeakerId;
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  eyeGazeGroup: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  jawPivot: THREE.Group;
  mouthInterior: THREE.Mesh;
  leftArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  leftHandGroup: THREE.Group;
  rightArmPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  rightHandGroup: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  baseYaw: number;
  blinkTimer: number;
  skinColor: number;
  avatarRig: ArticulatedRig;
}

// Reusable scratch math objects (zero allocations inside render loop)
const _camPosTarget = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3(0, 1.48, -0.35);
const _camLookTarget = new THREE.Vector3();

function buildPresenterRig(params: {
  id: TvSpeakerId;
  suitColor: number;
  shirtColor: number;
  tieColor: number | null;
  skinColor: number;
  hairColor: number;
  eyeIrisColor: number;
  lipColor: number;
  isFemaleStyle?: boolean;
  hasGlasses?: boolean;
  hasGoatee?: boolean;
  hasWatch?: boolean;
  baseYaw: number;
}): PresenterRig {
  const {
    id,
    suitColor,
    shirtColor,
    tieColor,
    skinColor,
    hairColor,
    eyeIrisColor,
    lipColor,
    isFemaleStyle,
    hasGlasses,
    hasGoatee,
    hasWatch,
    baseYaw,
  } = params;

  const root = new THREE.Group();
  root.rotation.y = baseYaw;

  const suitMat = new THREE.MeshStandardMaterial({
    color: suitColor,
    roughness: 0.68,
    metalness: 0.08,
  });
  const lapelMat = new THREE.MeshStandardMaterial({
    color: suitColor,
    roughness: 0.42,
    metalness: 0.14,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    roughness: 0.55,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.52,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.76,
    metalness: 0.08,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: lipColor,
    roughness: 0.45,
    metalness: 0.05,
  });
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.02,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: eyeIrisColor,
    roughness: 0.25,
    metalness: 0.15,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050811 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const chairLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.45,
    metalness: 0.18,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.22,
    metalness: 0.88,
  });

  // 0. High-Back Executive Broadcast Studio Chair behind presenter
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0, -0.19);
  const chairBack = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.24, 0.56, 8, 18),
    chairLeatherMat
  );
  chairBack.scale.set(1.08, 1, 0.34);
  chairBack.position.set(0, 1.18, 0);
  chairGroup.add(chairBack);

  const chairHeadrest = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, 0.16, 6, 14),
    chairLeatherMat
  );
  chairHeadrest.rotation.z = Math.PI / 2;
  chairHeadrest.scale.set(1, 1, 0.45);
  chairHeadrest.position.set(0, 1.56, 0.02);
  chairGroup.add(chairHeadrest);

  const chairTrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.028, 0.9, 12),
    chromeMat
  );
  chairTrim.position.set(0, 0.85, -0.06);
  chairGroup.add(chairTrim);
  root.add(chairGroup);

  // 1. Articulated Waist / Torso Pivot (enables forward lean, breathing & torso twist)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.88, 0);
  root.add(torsoPivot);

  const chestWidthScale = isFemaleStyle ? 1.02 : 1.14;
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.248, 0.21, 0.54, 24),
    suitMat
  );
  torso.scale.set(chestWidthScale, 1, 0.58);
  torso.position.set(0, 0.21, 0);
  torso.castShadow = true;
  torsoPivot.add(torso);

  const shoulderSpan = isFemaleStyle ? 0.38 : 0.44;
  const shoulderPad = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.082, shoulderSpan, 8, 16),
    suitMat
  );
  shoulderPad.rotation.z = Math.PI / 2;
  shoulderPad.position.set(0, 0.42, -0.01);
  shoulderPad.castShadow = true;
  torsoPivot.add(shoulderPad);

  // Tailored V-shirt / blouse front
  const shirtV = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.04, 0.36, 16),
    shirtMat
  );
  shirtV.scale.set(0.95, 1, 0.25);
  shirtV.position.set(0, 0.28, 0.132);
  torsoPivot.add(shirtV);

  // Sculpted collar wings
  const collarGeo = new THREE.CapsuleGeometry(0.018, 0.075, 4, 8);
  const leftCollar = new THREE.Mesh(collarGeo, shirtMat);
  leftCollar.position.set(-0.048, 0.45, 0.115);
  leftCollar.rotation.set(0.35, 0.25, -0.95);
  const rightCollar = new THREE.Mesh(collarGeo, shirtMat);
  rightCollar.position.set(0.048, 0.45, 0.115);
  rightCollar.rotation.set(0.35, -0.25, 0.95);
  torsoPivot.add(leftCollar, rightCollar);

  // Sculpted rounded suit lapels
  const lapelGeo = new THREE.CapsuleGeometry(0.026, 0.3, 6, 12);
  const leftLapel = new THREE.Mesh(lapelGeo, lapelMat);
  leftLapel.scale.set(1.1, 1, 0.42);
  leftLapel.position.set(-0.088, 0.28, 0.14);
  leftLapel.rotation.z = 0.16;
  const rightLapel = new THREE.Mesh(lapelGeo, lapelMat);
  rightLapel.scale.set(1.1, 1, 0.42);
  rightLapel.position.set(0.088, 0.28, 0.14);
  rightLapel.rotation.z = -0.16;
  torsoPivot.add(leftLapel, rightLapel);

  if (tieColor !== null && !isFemaleStyle) {
    const tieMat = new THREE.MeshStandardMaterial({
      color: tieColor,
      roughness: 0.34,
      metalness: 0.18,
    });
    const tieKnot = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 10, 10),
      tieMat
    );
    tieKnot.position.set(0, 0.42, 0.145);
    const tieBlade = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.022, 0.24, 6, 12),
      tieMat
    );
    tieBlade.scale.set(1.05, 1, 0.35);
    tieBlade.position.set(0, 0.27, 0.152);
    const tieClip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.005, 0.036, 4, 8),
      chromeMat
    );
    tieClip.rotation.z = Math.PI / 2;
    tieClip.position.set(0, 0.29, 0.161);
    torsoPivot.add(tieKnot, tieBlade, tieClip);
  } else if (isFemaleStyle && tieColor !== null) {
    // Sleek studio pendant / neckline trim for Coach Raka
    const pendantMat = new THREE.MeshStandardMaterial({
      color: tieColor,
      roughness: 0.25,
      metalness: 0.65,
    });
    const necklaceArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.058, 0.0045, 8, 24, Math.PI),
      chromeMat
    );
    necklaceArc.rotation.x = Math.PI + 0.25;
    necklaceArc.position.set(0, 0.43, 0.128);
    const pendant = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.016, 1),
      pendantMat
    );
    pendant.position.set(0, 0.365, 0.146);
    torsoPivot.add(necklaceArc, pendant);
  }

  // Pocket square accent on jacket chest
  const pocketSquare = new THREE.Mesh(
    new THREE.ConeGeometry(0.024, 0.035, 6),
    new THREE.MeshStandardMaterial({
      color: tieColor || 0x38bdf8,
      roughness: 0.4,
    })
  );
  pocketSquare.position.set(0.145, 0.33, 0.132);
  pocketSquare.rotation.z = -0.18;
  torsoPivot.add(pocketSquare);

  // 2. Sculpted Neck
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isFemaleStyle ? 0.062 : 0.07,
      isFemaleStyle ? 0.074 : 0.086,
      0.15,
      20
    ),
    skinMat
  );
  neck.position.set(0, 0.53, 0.01);
  torsoPivot.add(neck);

  // 3. Articulated Anatomical Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.69, 0.015);
  torsoPivot.add(headGroup);

  const cranium = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 28, 22),
    skinMat
  );
  cranium.scale.set(isFemaleStyle ? 0.89 : 0.93, 1.07, 0.95);
  cranium.position.set(0, 0.042, 0);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Ears with inner contour
  const earGeo = new THREE.SphereGeometry(0.032, 12, 12);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.scale.set(0.45, 1.12, 0.7);
  leftEar.position.set(isFemaleStyle ? -0.13 : -0.136, 0.032, -0.004);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.scale.set(0.45, 1.12, 0.7);
  rightEar.position.set(isFemaleStyle ? 0.13 : 0.136, 0.032, -0.004);
  headGroup.add(leftEar, rightEar);

  // Sculpted Hair Cap (clean hairline above forehead)
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.153, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.48),
    hairMat
  );
  hairTop.scale.set(isFemaleStyle ? 0.92 : 0.95, 0.96, 0.98);
  hairTop.position.set(0, 0.082, -0.012);
  hairTop.rotation.x = -0.12;
  headGroup.add(hairTop);

  if (isFemaleStyle) {
    // Sleek shoulder-length side bob locks for Coach Raka
    const sideLockGeo = new THREE.CapsuleGeometry(0.034, 0.16, 6, 14);
    const leftLock = new THREE.Mesh(sideLockGeo, hairMat);
    leftLock.position.set(-0.122, -0.005, -0.018);
    leftLock.rotation.z = 0.06;
    leftLock.rotation.x = 0.06;
    const rightLock = new THREE.Mesh(sideLockGeo, hairMat);
    rightLock.position.set(0.122, -0.005, -0.018);
    rightLock.rotation.z = -0.06;
    rightLock.rotation.x = 0.06;
    const backBob = new THREE.Mesh(
      new THREE.CylinderGeometry(0.134, 0.142, 0.2, 18, 1, false, Math.PI * 0.55, Math.PI * 0.9),
      hairMat
    );
    backBob.position.set(0, 0.005, -0.025);
    headGroup.add(leftLock, rightLock, backBob);
  } else {
    const hairBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.114, 0.15, 16, 1, false, Math.PI * 0.58, Math.PI * 0.84),
      hairMat
    );
    hairBack.position.set(0, 0.045, -0.026);
    headGroup.add(hairBack);
  }

  // Sculpted Nose (bridge + rounded tip)
  const noseBridge = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.011, 0.038, 6, 10),
    skinMat
  );
  noseBridge.rotation.x = -0.2;
  noseBridge.position.set(0, 0.028, 0.136);
  const noseTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.015, 12, 10),
    skinMat
  );
  noseTip.scale.set(1.06, 0.88, 1.05);
  noseTip.position.set(0, 0.008, 0.146);
  headGroup.add(noseBridge, noseTip);

  // Expressive Articulated Eyebrows
  const browGeo = new THREE.CapsuleGeometry(0.0068, 0.034, 4, 8);
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.rotation.z = Math.PI / 2 + 0.06;
  leftBrow.rotation.y = -0.22;
  leftBrow.position.set(-0.048, 0.084, 0.136);
  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.rotation.z = Math.PI / 2 - 0.06;
  rightBrow.rotation.y = 0.22;
  rightBrow.position.set(0.048, 0.084, 0.136);
  headGroup.add(leftBrow, rightBrow);

  // Articulated Eyes with Sclera, Iris, Pupil & Corneal Specular Glint
  const eyeGazeGroup = new THREE.Group();
  headGroup.add(eyeGazeGroup);

  const buildEye = (side: -1 | 1) => {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.048, 0.046, 0.134);
    eyeSocket.rotation.y = side * 0.24;

    const sclera = new THREE.Mesh(
      new THREE.SphereGeometry(0.019, 16, 14),
      scleraMat
    );
    sclera.scale.set(1.12, 0.86, 0.45);
    eyeSocket.add(sclera);

    const iris = new THREE.Mesh(
      new THREE.CircleGeometry(0.0102, 18),
      irisMat
    );
    iris.position.set(0, 0, 0.0092);
    eyeSocket.add(iris);

    const pupil = new THREE.Mesh(
      new THREE.CircleGeometry(0.0052, 14),
      pupilMat
    );
    pupil.position.set(0, 0, 0.0096);
    eyeSocket.add(pupil);

    const glint = new THREE.Mesh(
      new THREE.CircleGeometry(0.0024, 10),
      glintMat
    );
    glint.position.set(0.0032, 0.0032, 0.01);
    eyeSocket.add(glint);

    eyeGazeGroup.add(eyeSocket);
  };
  buildEye(-1);
  buildEye(1);

  // Smooth Eyelids for Natural Blinking
  const lidGeo = new THREE.CapsuleGeometry(0.006, 0.028, 4, 8);
  const leftEyelid = new THREE.Mesh(lidGeo, skinMat);
  leftEyelid.rotation.z = Math.PI / 2;
  leftEyelid.rotation.y = -0.24;
  leftEyelid.position.set(-0.048, 0.056, 0.139);
  leftEyelid.scale.set(1, 0.25, 1);
  const rightEyelid = new THREE.Mesh(lidGeo, skinMat);
  rightEyelid.rotation.z = Math.PI / 2;
  rightEyelid.rotation.y = 0.24;
  rightEyelid.position.set(0.048, 0.056, 0.139);
  rightEyelid.scale.set(1, 0.25, 1);
  headGroup.add(leftEyelid, rightEyelid);

  // Designer Glasses (Coach Raka)
  if (hasGlasses) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.22,
      metalness: 0.85,
    });
    const leftRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.028, 0.0038, 8, 24),
      frameMat
    );
    leftRim.position.set(-0.048, 0.046, 0.146);
    leftRim.rotation.y = -0.18;
    const rightRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.028, 0.0038, 8, 24),
      frameMat
    );
    rightRim.position.set(0.048, 0.046, 0.146);
    rightRim.rotation.y = 0.18;
    const bridge = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0032, 0.024, 4, 8),
      frameMat
    );
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.05, 0.148);
    headGroup.add(leftRim, rightRim, bridge);
  }

  // Sculpted Upper Lip
  const upperLip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.007, 0.042, 4, 10),
    lipMat
  );
  upperLip.rotation.z = Math.PI / 2;
  upperLip.scale.set(1, 1, 0.65);
  upperLip.position.set(0, -0.022, 0.132);
  headGroup.add(upperLip);

  if (hasGoatee) {
    const mustache = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.0085, 0.05, 4, 10),
      hairMat
    );
    mustache.rotation.z = Math.PI / 2;
    mustache.position.set(0, -0.014, 0.136);
    headGroup.add(mustache);
  }

  // Animated Lower Jaw Pivot for Dynamic Vowel Lip-Sync
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.036, 0.015);
  headGroup.add(jawPivot);

  const jawMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.114, 18, 14),
    skinMat
  );
  jawMesh.scale.set(isFemaleStyle ? 0.86 : 0.94, 0.62, 0.98);
  jawMesh.position.set(0, -0.024, 0.005);
  jawPivot.add(jawMesh);

  const mouthInterior = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.008, 0.034, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b0a12, roughness: 0.9 })
  );
  mouthInterior.rotation.z = Math.PI / 2;
  mouthInterior.scale.set(1, 1, 0.5);
  mouthInterior.position.set(0, 0.004, 0.112);
  jawPivot.add(mouthInterior);

  const lowerLip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0075, 0.04, 4, 10),
    lipMat
  );
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.scale.set(1, 1, 0.65);
  lowerLip.position.set(0, -0.006, 0.116);
  jawPivot.add(lowerLip);

  if (hasGoatee) {
    const chinBeard = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.022, 0.048, 6, 12),
      hairMat
    );
    chinBeard.rotation.z = Math.PI / 2;
    chinBeard.scale.set(1, 1, 0.65);
    chinBeard.position.set(0, -0.036, 0.104);
    jawPivot.add(chinBeard);
  }

  // 4. Multi-Joint Articulated Arms (Shoulder Pivot -> Elbow Pivot -> Wrist Cuff -> Sculpted Hand)
  const buildArticulatedArm = (side: -1 | 1) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(
      side * (isFemaleStyle ? 0.245 : 0.275),
      0.39,
      0.01
    );

    const upperArm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.054, 0.19, 6, 14),
      suitMat
    );
    upperArm.position.set(0, -0.11, 0);
    upperArm.castShadow = true;
    shoulderPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.23, 0);
    shoulderPivot.add(elbowPivot);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.046, 0.19, 6, 14),
      suitMat
    );
    forearm.position.set(0, -0.11, 0);
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    const shirtCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.041, 0.039, 0.032, 14),
      shirtMat
    );
    shirtCuff.position.set(0, -0.215, 0);
    elbowPivot.add(shirtCuff);

    if (hasWatch && side === -1) {
      const watchBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.041, 0.006, 6, 16),
        chromeMat
      );
      watchBand.rotation.x = Math.PI / 2;
      watchBand.position.set(0, -0.205, 0);
      elbowPivot.add(watchBand);
    }

    // Sculpted Hand (Palm + Thumb + Articulated Finger Cluster)
    const handGroup = new THREE.Group();
    handGroup.position.set(0, -0.255, 0);
    elbowPivot.add(handGroup);

    const palm = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 12, 10),
      skinMat
    );
    palm.scale.set(0.88, 1.15, 0.52);
    handGroup.add(palm);

    const thumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.01, 0.026, 4, 8),
      skinMat
    );
    thumb.position.set(-side * 0.032, -0.005, 0.012);
    thumb.rotation.z = side * 0.55;
    handGroup.add(thumb);

    const fingers = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.022, 0.032, 4, 10),
      skinMat
    );
    fingers.scale.set(1.15, 1, 0.46);
    fingers.position.set(0, -0.036, 0.004);
    fingers.rotation.x = 0.25;
    handGroup.add(fingers);

    // Default seated resting pose on studio desk
    shoulderPivot.rotation.set(-0.38, 0, side * 0.08);
    elbowPivot.rotation.set(-1.14, -side * 0.18, 0);

    torsoPivot.add(shoulderPivot);
    return { shoulderPivot, elbowPivot, handGroup };
  };

  const leftArm = buildArticulatedArm(-1);
  const rightArm = buildArticulatedArm(1);

  const suitHex = `#${new THREE.Color(suitColor).getHexString()}`;
  const avatarRig = createArticulatedFootballerRig(suitHex, '#0f172a', true);
  avatarRig.skinMat.color.setHex(skinColor);
  const skinTint = computeGlbSkinTintColor(skinColor);
  if (avatarRig.glbHeadMat) avatarRig.glbHeadMat.color.copy(skinTint);
  if (avatarRig.glbBodyMat) avatarRig.glbBodyMat.color.copy(skinTint);
  avatarRig.shadowDisc.visible = false;
  avatarRig.smoothPelvisY = 0.78;
  avatarRig.smoothLHPitch = -1.42;
  avatarRig.smoothLKnee = 1.42;
  avatarRig.smoothRHPitch = -1.42;
  avatarRig.smoothRKnee = 1.42;
  syncGlbSkeletonFromRigState(avatarRig);
  root.add(avatarRig.root);

  return {
    id,
    root,
    torsoPivot,
    headGroup,
    eyeGazeGroup,
    leftBrow,
    rightBrow,
    jawPivot,
    mouthInterior,
    leftArmPivot: leftArm.shoulderPivot,
    leftElbowPivot: leftArm.elbowPivot,
    leftHandGroup: leftArm.handGroup,
    rightArmPivot: rightArm.shoulderPivot,
    rightElbowPivot: rightArm.elbowPivot,
    rightHandGroup: rightArm.handGroup,
    leftEyelid,
    rightEyelid,
    baseYaw,
    blinkTimer: 1.5 + Math.random() * 2.5,
    skinColor,
    avatarRig,
  };
}

export function SportsTvStudio3D({
  clubs,
  fixtures,
  calendar,
  currentWeekIdx,
  userClubId,
  seasonLabel,
  settings,
  transferLog,
  previousEpisodeSummary,
  onUpdateEpisodeSummary,
  onBackToPitch,
}: SportsTvStudio3DProps) {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const dossier: TvBroadcastDossier = useMemo(
    () =>
      buildTvBroadcastDossier({
        clubs,
        fixtures,
        calendar,
        currentWeekIdx,
        userClubId,
        seasonLabel,
        previousEpisodeSummary,
        transferLog,
      }),
    [
      clubs,
      fixtures,
      calendar,
      currentWeekIdx,
      userClubId,
      seasonLabel,
      previousEpisodeSummary,
      transferLog,
    ]
  );

  const [topic, setTopic] = useState<TvBroadcastTopic>('WEEK_REVIEW');
  const [episode, setEpisode] = useState<TvBroadcastEpisode>(() =>
    buildDeterministicBroadcastEpisode(dossier, 'WEEK_REVIEW')
  );
  const studio3DEnabled = Boolean(settings.enableOptional3D);
  const studio2DBoardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [segmentIdx, setSegmentIdx] = useState<number>(0);
  const [lineIdx, setLineIdx] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isLoadingScript, setIsLoadingScript] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(() =>
    settings.enableOptional3D ? 'Siaran Studio 3D Aktif' : 'Siaran Studio 2D Aktif'
  );
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('AUTO');
  const [activeCamBadge, setActiveCamBadge] = useState<string>(() =>
    settings.enableOptional3D ? 'CAM 1 · STUDIO' : 'STUDIO 2D · LIVE'
  );
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  const [showTranscript, setShowTranscript] = useState<boolean>(false);
  const [questionInput, setQuestionInput] = useState<string>('');
  const [isSendingQuestion, setIsSendingQuestion] = useState<boolean>(false);
  const [voiceMode, setVoiceMode] = useState<TvVoiceMode>('AUTO');
  const [detectedVoiceInfo, setDetectedVoiceInfo] = useState<{
    tier: NeuralVoiceTier;
    label: string;
  }>(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const r = rankAndPickIndonesianVoice(window.speechSynthesis.getVoices(), 'HOST');
      return { tier: r.tier, label: r.label };
    }
    return { tier: 'NONE', label: 'Ardi/Gadis Tidak Aktif' };
  });

  const activeSegment: TvBroadcastSegment | undefined =
    episode.segments[segmentIdx] || episode.segments[0];
  const activeLine =
    activeSegment?.lines[lineIdx] || activeSegment?.lines[0] || null;
  const activeSpeaker: TvSpeakerId = activeLine?.speaker || 'HOST';

  const lineStartTimeRef = useRef<number>(performance.now());
  useEffect(() => {
    lineStartTimeRef.current = performance.now();
  }, [segmentIdx, lineIdx, episode.id]);

  // Refs synced to Three.js render loop without tearing down canvas
  const studioStateRef = useRef({
    activeSpeaker: 'HOST' as TvSpeakerId,
    primaryPundit: (activeSegment?.primaryPundit || 'PUNDIT_TAKTIK') as
      | 'PUNDIT_TAKTIK'
      | 'PUNDIT_PRAGMATIS',
    emotion: (activeLine?.emotion || 'CALM') as
      | 'CALM'
      | 'EXCITED'
      | 'ANALYTICAL'
      | 'DEBATE',
    lineText: activeLine?.text || '',
    segmentIdx: 0,
    lineIdx: 0,
    totalLines: activeSegment?.lines.length || 1,
    boardMode: (activeSegment?.boardMode || 'HEADLINES') as TvBroadcastSegment['boardMode'],
    cameraPreset: 'AUTO' as CameraPreset,
    isPlaying: true,
    speechPulse: 0,
    audioAmplitude: 0,
    lastCamCode: 'CAM 1',
  });
  studioStateRef.current.activeSpeaker = activeSpeaker;
  studioStateRef.current.primaryPundit =
    activeSegment?.primaryPundit || 'PUNDIT_TAKTIK';
  studioStateRef.current.emotion = activeLine?.emotion || 'CALM';
  studioStateRef.current.lineText = activeLine?.text || '';
  studioStateRef.current.segmentIdx = segmentIdx;
  studioStateRef.current.lineIdx = lineIdx;
  studioStateRef.current.totalLines = activeSegment?.lines.length || 1;
  studioStateRef.current.boardMode = activeSegment?.boardMode || 'HEADLINES';
  studioStateRef.current.cameraPreset = cameraPreset;
  studioStateRef.current.isPlaying = isPlaying;

  // Refs for Studio Monitor CanvasTexture updates
  const monitorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const monitorTextureRef = useRef<THREE.CanvasTexture | null>(null);

  // Audio playback, WebSpeech GC protection & pre-fetch cache
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ownsAudioCtxRef = useRef<boolean>(false);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const ttsInflightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const edgeLineCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());
  const edgeLineInflightRef = useRef<Map<string, Promise<ArrayBuffer | null>>>(
    new Map()
  );
  const playbackAbortRef = useRef<number>(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [audioReplayNonce, setAudioReplayNonce] = useState<number>(0);

  const ensureStudioAudioNodes = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const shared = soundEngine.getOrUnlockContext();
      if (shared) {
        audioCtxRef.current = shared;
        ownsAudioCtxRef.current = false;
      } else {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          audioCtxRef.current = new AudioCtx();
          ownsAudioCtxRef.current = true;
        }
      }
    }
    const ctx = audioCtxRef.current;
    if (!ctx) return null;
    if (!analyserRef.current) {
      analyserRef.current = ctx.createAnalyser();
      analyserRef.current.fftSize = 128;
    }
    if (!audioGainRef.current) {
      audioGainRef.current = ctx.createGain();
      analyserRef.current.connect(audioGainRef.current);
      audioGainRef.current.connect(ctx.destination);
    }
    audioGainRef.current.gain.value = settings.muted
      ? 0
      : Math.max(0, Math.min(1, settings.masterVolume / 100));
    return ctx;
  }, [settings.masterVolume, settings.muted]);

  const unlockAudioContext = useCallback(() => {
    try {
      if (typeof window === 'undefined') return;
      soundEngine.unlockAudio();
      const ctx = ensureStudioAudioNodes();
      if (ctx && ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => {
            setAutoplayBlocked(false);
          })
          .catch(() => {});
      } else if (ctx && ctx.state === 'running') {
        setAutoplayBlocked(false);
      }
      if ('speechSynthesis' in window && window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore unlock errors
    }
  }, [ensureStudioAudioNodes]);

  // Redraw 2D Studio Broadcast Board when in Default 2D mode
  useEffect(() => {
    if (studio3DEnabled) return;
    const bCanvas = studio2DBoardCanvasRef.current;
    if (!bCanvas || !activeSegment) return;
    drawStudioMonitorCanvas(
      bCanvas,
      dossier,
      activeSegment.boardMode,
      activeSegment.title
    );
  }, [studio3DEnabled, dossier, activeSegment]);

  // Redraw Studio Monitor whenever dossier, boardMode, or segment changes
  useEffect(() => {
    const mCanvas = monitorCanvasRef.current;
    const mTex = monitorTextureRef.current;
    if (!mCanvas || !mTex || !activeSegment) return;
    drawStudioMonitorCanvas(
      mCanvas,
      dossier,
      activeSegment.boardMode,
      activeSegment.title
    );
    mTex.needsUpdate = true;
  }, [dossier, activeSegment]);

  // Mount Three.js Studio Scene ONLY when optional 3D is enabled in Settings
  useEffect(() => {
    if (!studio3DEnabled) return;
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060c18);
    scene.fog = new THREE.FogExp2(0x060c18, 0.052);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const initAspect = width / Math.max(1, height);
    const getResponsiveFov = (aspect: number) =>
      aspect < 0.7 ? 60 : aspect < 1.05 ? 48 : 37;

    const camera = new THREE.PerspectiveCamera(
      getResponsiveFov(initAspect),
      initAspect,
      0.1,
      60
    );
    camera.position.set(0, 2.15, initAspect < 0.9 ? 6.0 : 5.25);
    camera.lookAt(0, 1.52, -0.55);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    // Cinematic Studio Broadcast Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x09111e, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    keyLight.position.set(3.5, 6.2, 5.2);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    const d = 5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 1.45);
    rimLight.position.set(-4.5, 4.6, -3.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    fillLight.position.set(-3.2, 3.0, 4.2);
    scene.add(fillLight);

    // 1. Studio Floor + Circular Stage Riser (Disjoint Y >= 0.02 to prevent Z-fighting)
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 32),
      new THREE.MeshStandardMaterial({
        color: 0x08101f,
        roughness: 0.72,
        metalness: 0.2,
      })
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const stageGroup = new THREE.Group();
    const riserBase = new THREE.Mesh(
      new THREE.CylinderGeometry(4.1, 4.35, 0.14, 48),
      new THREE.MeshStandardMaterial({
        color: 0x101c33,
        roughness: 0.36,
        metalness: 0.62,
      })
    );
    riserBase.position.y = 0.07;
    riserBase.receiveShadow = true;
    stageGroup.add(riserBase);

    const riserTrim = new THREE.Mesh(
      new THREE.TorusGeometry(4.12, 0.032, 10, 64),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x10b981,
        emissiveIntensity: 0.95,
        roughness: 0.2,
      })
    );
    riserTrim.rotation.x = Math.PI / 2;
    riserTrim.position.y = 0.145;
    stageGroup.add(riserTrim);
    scene.add(stageGroup);

    // 2. Giant Curved Studio Monitor Wall Behind Anchor Desk
    const monitorCanvas = document.createElement('canvas');
    monitorCanvas.width = 1024;
    monitorCanvas.height = 512;
    monitorCanvasRef.current = monitorCanvas;
    drawStudioMonitorCanvas(
      monitorCanvas,
      dossier,
      activeSegment?.boardMode || 'HEADLINES',
      activeSegment?.title || 'Laporan Pekan Ini'
    );
    const monitorTex = new THREE.CanvasTexture(monitorCanvas);
    monitorTex.colorSpace = THREE.SRGBColorSpace;
    monitorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    monitorTextureRef.current = monitorTex;

    const monitorGroup = new THREE.Group();
    monitorGroup.position.set(0, 2.58, -2.55);

    const screenGeo = new THREE.PlaneGeometry(6.8, 3.2, 24, 1);
    const posAttr = screenGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const curveZ = px * px * 0.055;
      posAttr.setZ(i, curveZ);
    }
    screenGeo.computeVertexNormals();

    const screenMat = new THREE.MeshStandardMaterial({
      map: monitorTex,
      color: 0xffffff,
      emissiveMap: monitorTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.68,
      roughness: 0.22,
      metalness: 0.1,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    monitorGroup.add(screenMesh);

    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.26,
      metalness: 0.88,
    });
    const topBezel = new THREE.Mesh(
      new THREE.BoxGeometry(7.05, 0.12, 0.22),
      bezelMat
    );
    topBezel.position.set(0, 1.66, 0.25);
    const bottomBezel = new THREE.Mesh(
      new THREE.BoxGeometry(7.05, 0.12, 0.22),
      bezelMat
    );
    bottomBezel.position.set(0, -1.66, 0.25);
    const leftPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 4.1, 0.24),
      bezelMat
    );
    leftPillar.position.set(-3.45, -0.3, 0.62);
    const rightPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 4.1, 0.24),
      bezelMat
    );
    rightPillar.position.set(3.45, -0.3, 0.62);
    monitorGroup.add(topBezel, bottomBezel, leftPillar, rightPillar);
    scene.add(monitorGroup);

    // 3. Curved Broadcast Anchor Desk + Live Tally Microphones + Laptops
    const deskGroup = new THREE.Group();
    deskGroup.position.set(0, 0.14, 0.55);

    const deskTopGeo = new THREE.BoxGeometry(4.55, 0.09, 0.94, 24, 1, 1);
    const dAttr = deskTopGeo.attributes.position;
    for (let i = 0; i < dAttr.count; i++) {
      const px = dAttr.getX(i);
      dAttr.setZ(i, dAttr.getZ(i) - px * px * 0.06);
    }
    deskTopGeo.computeVertexNormals();
    const deskTopMat = new THREE.MeshStandardMaterial({
      color: 0x17253d,
      roughness: 0.16,
      metalness: 0.58,
    });
    const deskTop = new THREE.Mesh(deskTopGeo, deskTopMat);
    deskTop.position.y = 0.86;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    const deskFrontGeo = new THREE.BoxGeometry(4.38, 0.78, 0.76, 24, 1, 1);
    const dfAttr = deskFrontGeo.attributes.position;
    for (let i = 0; i < dfAttr.count; i++) {
      const px = dfAttr.getX(i);
      dfAttr.setZ(i, dfAttr.getZ(i) - px * px * 0.06);
    }
    deskFrontGeo.computeVertexNormals();
    const deskFront = new THREE.Mesh(
      deskFrontGeo,
      new THREE.MeshStandardMaterial({
        color: 0x0b1324,
        roughness: 0.58,
        metalness: 0.28,
      })
    );
    deskFront.position.y = 0.43;
    deskFront.castShadow = true;
    deskGroup.add(deskFront);

    // Glowing broadcast LED strip along desk front
    const deskLedGeo = new THREE.BoxGeometry(4.4, 0.045, 0.79, 24, 1, 1);
    const dlAttr = deskLedGeo.attributes.position;
    for (let i = 0; i < dlAttr.count; i++) {
      const px = dlAttr.getX(i);
      dlAttr.setZ(i, dlAttr.getZ(i) - px * px * 0.06);
    }
    const deskLedMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    const deskLed = new THREE.Mesh(deskLedGeo, deskLedMat);
    deskLed.position.y = 0.74;
    deskGroup.add(deskLed);

    const laptopMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.26,
      metalness: 0.88,
    });
    const laptopGlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const micMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.75,
    });
    const mugMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.28,
      metalness: 0.15,
    });

    const micTallyMats: Record<TvSpeakerId, THREE.MeshStandardMaterial> = {
      PUNDIT_TAKTIK: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.15,
        roughness: 0.2,
      }),
      HOST: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      }),
      PUNDIT_PRAGMATIS: new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.15,
        roughness: 0.2,
      }),
    };

    const deskPositions: Array<{ px: number; speakerId: TvSpeakerId }> = [
      { px: -1.48, speakerId: 'PUNDIT_TAKTIK' },
      { px: 0, speakerId: 'HOST' },
      { px: 1.48, speakerId: 'PUNDIT_PRAGMATIS' },
    ];

    deskPositions.forEach(({ px, speakerId }) => {
      const pz = -px * px * 0.06;
      const laptopBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.33, 0.015, 0.22),
        laptopMat
      );
      laptopBase.position.set(px, 0.915, pz + 0.03);
      const laptopLid = new THREE.Mesh(
        new THREE.BoxGeometry(0.33, 0.2, 0.014),
        laptopMat
      );
      laptopLid.position.set(px, 0.99, pz + 0.13);
      laptopLid.rotation.x = 0.32;
      const laptopScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.29, 0.16),
        laptopGlowMat
      );
      laptopScreen.position.set(px, 0.99, pz + 0.121);
      laptopScreen.rotation.x = 0.32;
      laptopScreen.rotation.y = Math.PI;
      deskGroup.add(laptopBase, laptopLid, laptopScreen);

      const micBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.038, 0.044, 0.02, 14),
        micMat
      );
      micBase.position.set(px + 0.23, 0.915, pz + 0.08);
      const micStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.012, 0.25, 10),
        micMat
      );
      micStem.position.set(px + 0.23, 1.025, pz + 0.05);
      micStem.rotation.x = -0.36;
      const micCap = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.018, 0.022, 6, 12),
        micMat
      );
      micCap.position.set(px + 0.23, 1.135, pz - 0.02);
      micCap.rotation.x = -0.36;
      const micTallyRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.019, 0.0045, 6, 16),
        micTallyMats[speakerId]
      );
      micTallyRing.position.set(px + 0.23, 1.115, pz - 0.005);
      micTallyRing.rotation.x = Math.PI / 2 - 0.36;
      deskGroup.add(micBase, micStem, micCap, micTallyRing);

      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.032, 0.09, 14),
        mugMat
      );
      mug.position.set(px - 0.25, 0.95, pz + 0.07);
      deskGroup.add(mug);
    });

    // Contact shadow grounding under desk
    const contactShadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const deskShadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.45, 32),
      contactShadowMat
    );
    deskShadow.rotation.x = -Math.PI / 2;
    deskShadow.position.set(0, 0.015, 0);
    deskGroup.add(deskShadow);
    scene.add(deskGroup);

    // 4. Three Distinct Articulated Presenters Behind the Desk
    const hostRig = buildPresenterRig({
      id: 'HOST',
      suitColor: 0x162447,
      shirtColor: 0xf8fafc,
      tieColor: 0x10b981,
      skinColor: 0xdba37b,
      hairColor: 0x18181b,
      eyeIrisColor: 0x4b2e1e,
      lipColor: 0xb06d5b,
      hasWatch: true,
      baseYaw: 0,
    });
    hostRig.root.position.set(0, 0.14, -0.18);
    scene.add(hostRig.root);

    const taktikRig = buildPresenterRig({
      id: 'PUNDIT_TAKTIK',
      suitColor: 0x1e293b,
      shirtColor: 0xe0f2fe,
      tieColor: 0x38bdf8,
      skinColor: 0xe6b48e,
      hairColor: 0x221d1a,
      eyeIrisColor: 0x3b2314,
      lipColor: 0xc26469,
      isFemaleStyle: true,
      hasGlasses: true,
      baseYaw: 0.34,
    });
    taktikRig.root.position.set(-1.52, 0.14, -0.05);
    scene.add(taktikRig.root);

    const pragmatisRig = buildPresenterRig({
      id: 'PUNDIT_PRAGMATIS',
      suitColor: 0x4c1d24,
      shirtColor: 0xf1f5f9,
      tieColor: null,
      skinColor: 0xcc9268,
      hairColor: 0x171412,
      eyeIrisColor: 0x362214,
      lipColor: 0xa15e4e,
      hasGoatee: true,
      hasWatch: true,
      baseYaw: -0.34,
    });
    pragmatisRig.root.position.set(1.52, 0.14, -0.05);
    scene.add(pragmatisRig.root);

    const presenters = [hostRig, taktikRig, pragmatisRig];

    // 5. Instanced Studio Overhead Light Rig (28 nodes > 20 threshold)
    const trussCount = 28;
    const nodeGeo = new THREE.BoxGeometry(0.14, 0.08, 0.14);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const ceilingNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, trussCount);
    const dummyMat = new THREE.Matrix4();
    for (let i = 0; i < trussCount; i++) {
      const ang = (i / trussCount) * Math.PI * 1.4 - Math.PI * 0.7;
      dummyMat.makeTranslation(
        Math.sin(ang) * 4.4,
        4.2,
        -Math.cos(ang) * 2.4 + 0.5
      );
      ceilingNodes.setMatrixAt(i, dummyMat);
    }
    ceilingNodes.computeBoundingSphere();
    scene.add(ceilingNodes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      if (w < 640) {
        setDockCollapsed(true);
      }
      const nextAspect = w / h;
      camera.aspect = nextAspect;
      camera.fov = getResponsiveFov(nextAspect);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let lastTime = performance.now();
    const freqBins = new Uint8Array(64);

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
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05);
      const camDt = Math.min(rawDt, isSoftwareGl ? 0.22 : 0.05);
      lastTime = now;
      const elapsed = now * 0.001;
      const lineElapsedSec = Math.max(
        0,
        (now - lineStartTimeRef.current) * 0.001
      );

      const st = studioStateRef.current;

      // Read live audio amplitude from Web Audio AnalyserNode if active
      let amp = 0;
      if (analyserRef.current && st.isPlaying) {
        analyserRef.current.getByteFrequencyData(freqBins);
        let sum = 0;
        for (let i = 1; i < 24; i++) sum += freqBins[i];
        amp = Math.min(1, (sum / (23 * 255)) * 2.25);
      }
      if (amp < 0.04 && st.isPlaying && st.speechPulse > 0) {
        amp =
          st.speechPulse *
          (0.32 +
            0.68 *
              Math.abs(
                Math.sin(elapsed * 13.5) *
                  Math.cos(elapsed * 6.3 + Math.sin(elapsed * 3.1))
              ));
      }
      st.audioAmplitude = THREE.MathUtils.damp(st.audioAmplitude, amp, 18, dt);

      // Evaluate Smart Broadcast Director & Contextual NPC Choreography
      const director = resolveSmartStudioDirectorState({
        activeSpeaker: st.activeSpeaker,
        primaryPundit: st.primaryPundit,
        emotion: st.emotion,
        boardMode: st.boardMode,
        lineText: st.lineText,
        segmentIdx: st.segmentIdx,
        lineIdx: st.lineIdx,
        totalLines: st.totalLines,
        lineElapsedSec,
        isPlaying: st.isPlaying,
        cameraPreset: st.cameraPreset,
      });

      const nextBadge = `${director.shotCode} · ${director.shotLabel.toUpperCase()}`;
      if (st.lastCamCode !== nextBadge) {
        st.lastCamCode = nextBadge;
        setActiveCamBadge(nextBadge);
      }

      // Pulse tactical screen & mic tally lights based on active speaker and board focus
      screenMat.emissiveIntensity = THREE.MathUtils.damp(
        screenMat.emissiveIntensity,
        director.highlightBoard ? 0.82 : 0.64,
        6,
        dt
      );

      for (const spk of ['HOST', 'PUNDIT_TAKTIK', 'PUNDIT_PRAGMATIS'] as const) {
        const isLive = st.isPlaying && st.activeSpeaker === spk;
        micTallyMats[spk].emissiveIntensity = THREE.MathUtils.damp(
          micTallyMats[spk].emissiveIntensity,
          isLive ? 2.0 : 0.12,
          10,
          dt
        );
      }

      // Animate all 3 presenters with Smart NPC Choreography
      for (const rig of presenters) {
        const npc = director.npcs[rig.id];
        const isSpeaking = npc.isSpeaking;
        const phase = rig.baseYaw * 3.1;

        // 1. Vowel-shaped Lip-Sync (vertical jaw drop + horizontal mouth rounding)
        const targetJaw = isSpeaking ? st.audioAmplitude * 0.44 : 0;
        const targetMouthWidth = isSpeaking
          ? 0.82 + Math.sin(elapsed * 18.5 + phase) * 0.25 * st.audioAmplitude
          : 1.0;
        rig.jawPivot.rotation.x = THREE.MathUtils.damp(
          rig.jawPivot.rotation.x,
          targetJaw,
          24,
          dt
        );
        rig.mouthInterior.scale.x = THREE.MathUtils.damp(
          rig.mouthInterior.scale.x,
          targetMouthWidth,
          20,
          dt
        );

        // 2. Torso Breathing, Forward Lean & Contextual Twist
        const breathPitch = Math.sin(elapsed * 2.1 + phase) * 0.008;
        rig.torsoPivot.rotation.x = THREE.MathUtils.damp(
          rig.torsoPivot.rotation.x,
          npc.leanForward + breathPitch,
          6,
          dt
        );
        rig.torsoPivot.rotation.y = THREE.MathUtils.damp(
          rig.torsoPivot.rotation.y,
          npc.torsoYawOffset,
          5.5,
          dt
        );

        // 3. Head Turn, Gaze Direction & Expressive Nodding
        let targetHeadYaw = 0;
        let targetEyeX = 0;
        let targetEyeY = 0;

        if (npc.gazeTarget === 'HOST') {
          targetHeadYaw = rig.id === 'PUNDIT_TAKTIK' ? -0.32 : 0.32;
          targetEyeX = rig.id === 'PUNDIT_TAKTIK' ? 0.004 : -0.004;
        } else if (npc.gazeTarget === 'PUNDIT_TAKTIK') {
          targetHeadYaw = rig.id === 'HOST' ? 0.38 : 0.46;
          targetEyeX = -0.0045;
        } else if (npc.gazeTarget === 'PUNDIT_PRAGMATIS') {
          targetHeadYaw = rig.id === 'HOST' ? -0.38 : -0.46;
          targetEyeX = 0.0045;
        } else if (npc.gazeTarget === 'MONITOR') {
          targetHeadYaw =
            rig.id === 'PUNDIT_TAKTIK'
              ? -0.45
              : rig.id === 'PUNDIT_PRAGMATIS'
              ? 0.45
              : 0.38;
          targetEyeY = 0.004;
        } else if (npc.gazeTarget === 'TABLET') {
          targetHeadYaw = 0;
          targetEyeY = -0.0045;
        } else {
          // Looking into active broadcast camera with micro-saccades
          targetHeadYaw = Math.sin(elapsed * 0.8 + phase) * 0.04;
          targetEyeX = Math.sin(elapsed * 1.9 + phase) * 0.002;
        }

        const basePitch =
          npc.gazeTarget === 'TABLET'
            ? 0.24
            : npc.gazeTarget === 'MONITOR'
            ? -0.14
            : 0;
        const nodWave = isSpeaking
          ? Math.sin(elapsed * 4.8) * 0.05 * (0.25 + st.audioAmplitude) * npc.nodIntensity
          : npc.gesture === 'LISTEN_NOD'
          ? Math.max(0, Math.sin(elapsed * 3.4 + phase)) * 0.068 * npc.nodIntensity
          : Math.sin(elapsed * 1.4 + phase) * 0.015;

        rig.headGroup.rotation.y = THREE.MathUtils.damp(
          rig.headGroup.rotation.y,
          targetHeadYaw,
          6.5,
          dt
        );
        rig.headGroup.rotation.x = THREE.MathUtils.damp(
          rig.headGroup.rotation.x,
          basePitch + nodWave,
          8,
          dt
        );
        rig.headGroup.rotation.z = THREE.MathUtils.damp(
          rig.headGroup.rotation.z,
          npc.headTiltZ + Math.cos(elapsed * 1.7 + phase) * 0.02,
          6,
          dt
        );

        rig.eyeGazeGroup.position.x = THREE.MathUtils.damp(
          rig.eyeGazeGroup.position.x,
          targetEyeX,
          14,
          dt
        );
        rig.eyeGazeGroup.position.y = THREE.MathUtils.damp(
          rig.eyeGazeGroup.position.y,
          targetEyeY,
          14,
          dt
        );

        // 4. Expressive Eyebrows (raise on excitement/analysis, furrow on debate)
        const browOffset = npc.browRaise * 0.007 + (isSpeaking ? st.audioAmplitude * 0.004 : 0);
        rig.leftBrow.position.y = THREE.MathUtils.damp(
          rig.leftBrow.position.y,
          0.084 + browOffset,
          10,
          dt
        );
        rig.rightBrow.position.y = THREE.MathUtils.damp(
          rig.rightBrow.position.y,
          0.084 + browOffset,
          10,
          dt
        );
        const browTilt = npc.browRaise < 0 ? 0.16 : 0.06;
        rig.leftBrow.rotation.z = THREE.MathUtils.damp(
          rig.leftBrow.rotation.z,
          Math.PI / 2 + browTilt,
          10,
          dt
        );
        rig.rightBrow.rotation.z = THREE.MathUtils.damp(
          rig.rightBrow.rotation.z,
          Math.PI / 2 - browTilt,
          10,
          dt
        );

        // 5. Multi-Joint Shoulder, Elbow & Hand Choreography
        let lShoulderX = -0.38;
        let lShoulderZ = -0.08;
        let lElbowX = -1.14;
        let lElbowY = 0.18;
        let lHandZ = 0;

        let rShoulderX = -0.38;
        let rShoulderZ = 0.08;
        let rElbowX = -1.14;
        let rElbowY = -0.18;
        let rHandZ = 0;

        const ampBoost = 0.35 + st.audioAmplitude * 0.65;
        const w1 = Math.sin(elapsed * 4.6 + phase);
        const w2 = Math.cos(elapsed * 3.9 + phase);

        if (npc.gesture === 'SPEAK_POINT_BOARD') {
          if (rig.id === 'PUNDIT_PRAGMATIS') {
            // Left/outer arm points toward tactical wall
            lShoulderX = -0.82 + w1 * 0.08;
            lShoulderZ = -0.38;
            lElbowX = -0.78 + w2 * 0.12;
            lElbowY = 0.35;
            lHandZ = -0.35;
            rShoulderX = -0.45 + w2 * 0.12 * ampBoost;
            rElbowX = -1.25 - Math.abs(w1) * 0.22 * ampBoost;
          } else {
            // Right arm gestures toward tactical monitor
            rShoulderX = -0.82 + w1 * 0.08;
            rShoulderZ = 0.38;
            rElbowX = -0.78 + w2 * 0.12;
            rElbowY = -0.35;
            rHandZ = 0.35;
            lShoulderX = -0.45 + w2 * 0.12 * ampBoost;
            lElbowX = -1.25 - Math.abs(w1) * 0.22 * ampBoost;
          }
        } else if (npc.gesture === 'SPEAK_DEBATE_SLAM') {
          const chop = Math.abs(Math.sin(elapsed * 6.2)) * ampBoost;
          lShoulderX = -0.52 - chop * 0.22;
          rShoulderX = -0.52 - chop * 0.24;
          lShoulderZ = -0.16;
          rShoulderZ = 0.16;
          lElbowX = -1.32 + chop * 0.32;
          rElbowX = -1.32 + chop * 0.32;
          lHandZ = 0.28;
          rHandZ = -0.28;
        } else if (npc.gesture === 'SPEAK_EXPLAIN') {
          lShoulderX = -0.46 + w1 * 0.14 * ampBoost;
          rShoulderX = -0.46 - w2 * 0.14 * ampBoost;
          lShoulderZ = -0.14 - Math.max(0, w1) * 0.12;
          rShoulderZ = 0.14 + Math.max(0, w2) * 0.12;
          lElbowX = -1.28 - w1 * 0.22 * ampBoost;
          rElbowX = -1.28 + w2 * 0.22 * ampBoost;
          lHandZ = 0.22 + w1 * 0.18;
          rHandZ = -0.22 + w2 * 0.18;
        } else if (npc.gesture === 'CHECK_TABLET') {
          lShoulderX = -0.44;
          rShoulderX = -0.46;
          lElbowX = -1.22;
          rElbowX = -1.26 + Math.sin(elapsed * 8.5) * 0.08;
          lElbowY = 0.28;
          rElbowY = -0.28;
        } else {
          // Attentive listening posture with micro-movements
          lShoulderX = -0.36 + Math.sin(elapsed * 1.3 + phase) * 0.02;
          rShoulderX = -0.36 + Math.cos(elapsed * 1.2 + phase) * 0.02;
        }

        rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(
          rig.leftArmPivot.rotation.x,
          lShoulderX,
          9,
          dt
        );
        rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(
          rig.leftArmPivot.rotation.z,
          lShoulderZ,
          9,
          dt
        );
        rig.leftElbowPivot.rotation.x = THREE.MathUtils.damp(
          rig.leftElbowPivot.rotation.x,
          lElbowX,
          10,
          dt
        );
        rig.leftElbowPivot.rotation.y = THREE.MathUtils.damp(
          rig.leftElbowPivot.rotation.y,
          lElbowY,
          10,
          dt
        );
        rig.leftHandGroup.rotation.z = THREE.MathUtils.damp(
          rig.leftHandGroup.rotation.z,
          lHandZ,
          11,
          dt
        );

        rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(
          rig.rightArmPivot.rotation.x,
          rShoulderX,
          9,
          dt
        );
        rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(
          rig.rightArmPivot.rotation.z,
          rShoulderZ,
          9,
          dt
        );
        rig.rightElbowPivot.rotation.x = THREE.MathUtils.damp(
          rig.rightElbowPivot.rotation.x,
          rElbowX,
          10,
          dt
        );
        rig.rightElbowPivot.rotation.y = THREE.MathUtils.damp(
          rig.rightElbowPivot.rotation.y,
          rElbowY,
          10,
          dt
        );
        rig.rightHandGroup.rotation.z = THREE.MathUtils.damp(
          rig.rightHandGroup.rotation.z,
          rHandZ,
          11,
          dt
        );

        // 6. Natural Asynchronous Blinking
        rig.blinkTimer -= dt;
        if (rig.blinkTimer <= 0) {
          rig.blinkTimer = 2.2 + Math.random() * 2.8;
        }
        const lidScale = rig.blinkTimer < 0.13 ? 1.85 : 0.25;
        rig.leftEyelid.scale.x = lidScale;
        rig.rightEyelid.scale.x = lidScale;

        // 7. Synchronize MetaPerson player_avatar.glb skeleton & 51 ARKit morph targets
        const av = rig.avatarRig;
        if (av.glbBones) {
          rig.torsoPivot.visible = false;
          const tint = computeGlbSkinTintColor(rig.skinColor);
          if (av.glbHeadMat) av.glbHeadMat.color.copy(tint);
          if (av.glbBodyMat) av.glbBodyMat.color.copy(tint);

          av.smoothPelvisY = 0.78;
          av.smoothYaw = rig.torsoPivot.rotation.y;
          av.smoothTorsoPitch = rig.torsoPivot.rotation.x;
          av.smoothTorsoRoll = 0;
          av.smoothHeadYaw = -rig.headGroup.rotation.y;
          av.smoothHeadPitch = rig.headGroup.rotation.x + 0.08;
          av.smoothLSPitch = rig.leftArmPivot.rotation.x;
          av.smoothLSRoll = Math.max(-0.35, rig.leftArmPivot.rotation.z);
          av.smoothLElbow = rig.leftElbowPivot.rotation.x * 0.72;
          av.smoothRSPitch = rig.rightArmPivot.rotation.x;
          av.smoothRSRoll = Math.min(0.35, rig.rightArmPivot.rotation.z);
          av.smoothRElbow = rig.rightElbowPivot.rotation.x * 0.72;
          av.smoothLHPitch = -1.42;
          av.smoothLHRoll = 0.06;
          av.smoothLKnee = 1.42;
          av.smoothRHPitch = -1.42;
          av.smoothRHRoll = -0.06;
          av.smoothRKnee = 1.42;
          syncGlbSkeletonFromRigState(av);

          if (av.glbMorphMeshes) {
            const blinkVal = rig.blinkTimer < 0.13 ? 1.0 : 0.0;
            const jawOpenVal = Math.min(0.85, rig.jawPivot.rotation.x * 2.1);
            const smileVal = isSpeaking ? 0.28 : 0.16;
            const browUpVal = npc.browRaise > 0 ? Math.min(0.8, npc.browRaise * 0.5) : 0;
            const browDownVal = npc.browRaise < 0 ? Math.min(0.8, -npc.browRaise * 0.5) : 0;
            for (const m of av.glbMorphMeshes) {
              const d = m.morphTargetDictionary;
              const inf = m.morphTargetInfluences;
              if (!d || !inf) continue;
              if (d.eyeBlinkLeft !== undefined) inf[d.eyeBlinkLeft] = blinkVal;
              if (d.eyeBlinkRight !== undefined) inf[d.eyeBlinkRight] = blinkVal;
              if (d.jawOpen !== undefined) inf[d.jawOpen] = jawOpenVal;
              if (d.mouthSmileLeft !== undefined) inf[d.mouthSmileLeft] = smileVal;
              if (d.mouthSmileRight !== undefined) inf[d.mouthSmileRight] = smileVal;
              if (d.browInnerUp !== undefined) inf[d.browInnerUp] = browUpVal;
              if (d.browDownLeft !== undefined) inf[d.browDownLeft] = browDownVal;
              if (d.browDownRight !== undefined) inf[d.browDownRight] = browDownVal;
            }
          }
        }
      }

      // Smart Broadcast Director Camera Framing & Dolly Kinematics
      const driftX =
        Math.sin(elapsed * 0.42) * 0.055 * director.orbitDriftScale;
      const driftY =
        Math.cos(elapsed * 0.34) * 0.024 * director.orbitDriftScale;
      const dollyZ = director.dollyZoomFactor;

      const isPortrait = camera.aspect < 0.9;
      const activeShot = director.shot;

      if (activeShot === 'HOST') {
        _camPosTarget.set(
          0.12 + driftX,
          isPortrait ? 1.84 + driftY : 1.75 + driftY,
          (isPortrait ? 3.15 : 2.34) - dollyZ
        );
        _camLookTarget.set(0, isPortrait ? 1.54 : 1.51, -0.25);
      } else if (activeShot === 'PUNDIT_TAKTIK') {
        _camPosTarget.set(
          (isPortrait ? -0.98 : -1.06) + driftX,
          isPortrait ? 1.83 + driftY : 1.74 + driftY,
          (isPortrait ? 2.98 : 2.18) - dollyZ
        );
        _camLookTarget.set(-1.5, isPortrait ? 1.53 : 1.5, -0.1);
      } else if (activeShot === 'PUNDIT_PRAGMATIS') {
        _camPosTarget.set(
          (isPortrait ? 0.98 : 1.06) + driftX,
          isPortrait ? 1.83 + driftY : 1.74 + driftY,
          (isPortrait ? 2.98 : 2.18) - dollyZ
        );
        _camLookTarget.set(1.5, isPortrait ? 1.53 : 1.5, -0.1);
      } else if (activeShot === 'TWO_SHOT_TAKTIK') {
        _camPosTarget.set(
          (isPortrait ? -0.62 : -0.68) + driftX,
          isPortrait ? 1.92 + driftY : 1.82 + driftY,
          (isPortrait ? 4.35 : 3.45) - dollyZ
        );
        _camLookTarget.set(-0.76, isPortrait ? 1.53 : 1.5, -0.22);
      } else if (activeShot === 'TWO_SHOT_PRAGMATIS') {
        _camPosTarget.set(
          (isPortrait ? 0.62 : 0.68) + driftX,
          isPortrait ? 1.92 + driftY : 1.82 + driftY,
          (isPortrait ? 4.35 : 3.45) - dollyZ
        );
        _camLookTarget.set(0.76, isPortrait ? 1.53 : 1.5, -0.22);
      } else if (activeShot === 'MONITOR') {
        _camPosTarget.set(
          driftX * 0.5,
          2.56 + driftY,
          isPortrait ? 3.85 : 2.82
        );
        _camLookTarget.set(0, 2.56, -2.55);
      } else {
        // WIDE studio crane shot
        const wideZ = isPortrait ? 6.25 : 5.25;
        _camPosTarget.set(
          driftX * 1.4,
          2.12 + driftY,
          wideZ - Math.sin(elapsed * 0.25) * 0.15
        );
        _camLookTarget.set(0, 1.54, -0.55);
      }

      const posSpeed = st.cameraPreset === 'AUTO' ? 4.4 : 7.5;
      const lookSpeed = st.cameraPreset === 'AUTO' ? 5.0 : 8.0;
      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        _camPosTarget.x,
        posSpeed,
        camDt
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        _camPosTarget.y,
        posSpeed,
        camDt
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        _camPosTarget.z,
        posSpeed,
        camDt
      );

      _camLookCurrent.x = THREE.MathUtils.damp(
        _camLookCurrent.x,
        _camLookTarget.x,
        lookSpeed,
        camDt
      );
      _camLookCurrent.y = THREE.MathUtils.damp(
        _camLookCurrent.y,
        _camLookTarget.y,
        lookSpeed,
        camDt
      );
      _camLookCurrent.z = THREE.MathUtils.damp(
        _camLookCurrent.z,
        _camLookTarget.z,
        lookSpeed,
        camDt
      );
      camera.lookAt(_camLookCurrent);

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      monitorTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [studio3DEnabled]);

  // Cleanup audio on unmount
  const stopCurrentPlayback = useCallback(() => {
    playbackAbortRef.current += 1;
    studioStateRef.current.speechPulse = 0;
    activeUtteranceRef.current = null;
    if (audioBufferSourceRef.current) {
      try {
        audioBufferSourceRef.current.stop();
        audioBufferSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      audioBufferSourceRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const refreshVoices = () => {
      try {
        const ranked = rankAndPickIndonesianVoice(synth.getVoices(), 'HOST');
        setDetectedVoiceInfo({ tier: ranked.tier, label: ranked.label });
      } catch {
        // ignore speechSynthesis restrictions
      }
    };
    refreshVoices();
    synth.addEventListener?.('voiceschanged', refreshVoices);
    const t1 = window.setTimeout(refreshVoices, 200);
    const t2 = window.setTimeout(refreshVoices, 800);
    return () => {
      synth.removeEventListener?.('voiceschanged', refreshVoices);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  useEffect(() => {
    const onUserGesture = () => {
      unlockAudioContext();
      if (autoplayBlocked) {
        setAutoplayBlocked(false);
        setAudioReplayNonce((n) => n + 1);
      }
    };
    window.addEventListener('pointerdown', onUserGesture, { passive: true });
    window.addEventListener('keydown', onUserGesture);
    return () => {
      window.removeEventListener('pointerdown', onUserGesture);
      window.removeEventListener('keydown', onUserGesture);
    };
  }, [autoplayBlocked, unlockAudioContext]);

  useEffect(() => {
    return () => {
      stopCurrentPlayback();
      if (audioCtxRef.current && ownsAudioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopCurrentPlayback]);

  // Fetch deep multi-segment script from backend AI (with instant deterministic fallback)
  const loadBroadcastEpisode = useCallback(
    async (targetTopic: TvBroadcastTopic, forceRefresh = false) => {
      stopCurrentPlayback();
      const deterministic = buildDeterministicBroadcastEpisode(
        dossier,
        targetTopic
      );
      setEpisode(deterministic);
      setSegmentIdx(0);
      setLineIdx(0);
      setIsPlaying(true);
      onUpdateEpisodeSummary(deterministic.continuitySummary);

      setIsLoadingScript(true);
      setStatusMessage('Menyiapkan naskah analisis siaran TV...');
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3200);
      try {
        const cacheKey = `${dossier.seasonLabel}-w${dossier.weekNumber}-${dossier.userClubId}-${targetTopic}${forceRefresh ? `-${Date.now()}` : ''}`;
        const res = await fetch('/api/tv-broadcast/script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            cacheKey,
            dossier,
            topic: targetTopic,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            rawEpisode?: unknown;
          };
          if (data.ok && data.rawEpisode) {
            const aiEpisode = sanitizeAiEpisodePayload(
              data.rawEpisode,
              deterministic
            );
            setEpisode(aiEpisode);
            setSegmentIdx(0);
            setLineIdx(0);
            onUpdateEpisodeSummary(aiEpisode.continuitySummary);
            setStatusMessage('Siaran AI Gemini Aktif');
            return;
          }
        }
        setStatusMessage('Ardi & Gadis (Studio Live)');
      } catch {
        setStatusMessage('Ardi & Gadis (Studio Live)');
      } finally {
        window.clearTimeout(timeoutId);
        setIsLoadingScript(false);
      }
    },
    [dossier, onUpdateEpisodeSummary, stopCurrentPlayback]
  );

  // Trigger episode fetch whenever topic or week changes
  useEffect(() => {
    void loadBroadcastEpisode(topic, false);
  }, [topic, dossier.weekNumber, dossier.userClubId]);

  // Fetch & cache real Edge Neural MP3 (id-ID-ArdiNeural / id-ID-GadisNeural) per line
  const fetchEdgeNeuralLineBuffer = useCallback(
    async (speaker: TvSpeakerId, rawText: string): Promise<ArrayBuffer | null> => {
      const clean = splitSpeechChunks(rawText, 480).join(' ').slice(0, 560).trim();
      if (!clean) return null;
      const key = `${speaker}::${clean}`;
      const cached = edgeLineCacheRef.current.get(key);
      if (cached) return cached;
      const inflight = edgeLineInflightRef.current.get(key);
      if (inflight) return inflight;

      const promise = (async () => {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 8500);
        try {
          const url = `/api/tv-broadcast/edge-tts?role=${encodeURIComponent(
            speaker
          )}&text=${encodeURIComponent(clean)}`;
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) return null;
          const arr = await res.arrayBuffer();
          if (!arr || arr.byteLength < 128) return null;
          if (edgeLineCacheRef.current.size >= 80) {
            const oldest = edgeLineCacheRef.current.keys().next().value;
            if (oldest !== undefined) edgeLineCacheRef.current.delete(oldest);
          }
          edgeLineCacheRef.current.set(key, arr);
          return arr;
        } catch {
          return null;
        } finally {
          window.clearTimeout(timeoutId);
          edgeLineInflightRef.current.delete(key);
        }
      })();
      edgeLineInflightRef.current.set(key, promise);
      return promise;
    },
    []
  );

  // Fetch & cache WAV TTS audio for Gemini mode (with strict timeout so UI never hangs)
  const fetchSegmentTtsBase64 = useCallback(
    async (seg: TvBroadcastSegment): Promise<string | null> => {
      const key = `${episode.id}-${seg.id}-${seg.lines.length}`;
      if (ttsCacheRef.current.has(key)) {
        return ttsCacheRef.current.get(key) || null;
      }
      if (ttsInflightRef.current.has(key)) {
        return ttsInflightRef.current.get(key)!;
      }
      const promise = (async () => {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 14500);
        try {
          const res = await fetch('/api/tv-broadcast/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              cacheKey: key,
              primaryPundit: seg.primaryPundit,
              lines: seg.lines.map((l) => ({
                speaker: l.speaker,
                text: l.text,
              })),
            }),
          });
          if (!res.ok) return null;
          const data = (await res.json()) as {
            ok?: boolean;
            base64Audio?: string;
          };
          if (data.ok && data.base64Audio) {
            ttsCacheRef.current.set(key, data.base64Audio);
            return data.base64Audio;
          }
          return null;
        } catch {
          return null;
        } finally {
          window.clearTimeout(timeoutId);
          ttsInflightRef.current.delete(key);
        }
      })();
      ttsInflightRef.current.set(key, promise);
      return promise;
    },
    [episode.id]
  );

  // Keep Web Audio gain synced with masterVolume & muted
  useEffect(() => {
    if (audioGainRef.current) {
      audioGainRef.current.gain.value = settings.muted
        ? 0
        : Math.max(0, Math.min(1, settings.masterVolume / 100));
    }
  }, [settings.muted, settings.masterVolume]);

  // Play active segment (Server Edge Neural Ardi/Gadis MP3 + Pre-Fetch + Gemini / Native Edge fallback)
  useEffect(() => {
    if (!isPlaying || !activeSegment || isLoadingScript) {
      stopCurrentPlayback();
      return;
    }

    const token = playbackAbortRef.current + 1;
    playbackAbortRef.current = token;
    const isStale = () => playbackAbortRef.current !== token;

    let lineTimerIds: number[] = [];

    const advanceToNextSegment = () => {
      if (isStale()) return;
      if (segmentIdx < episode.segments.length - 1) {
        setSegmentIdx((prev) => prev + 1);
        setLineIdx(0);
      } else {
        setIsPlaying(false);
        studioStateRef.current.speechPulse = 0;
      }
    };

    const runSubtitleAndWebSpeechLines = (startIdx: number) => {
      if (isStale()) return;
      const line = activeSegment.lines[startIdx];
      if (!line) {
        advanceToNextSegment();
        return;
      }
      setLineIdx(startIdx);
      studioStateRef.current.speechPulse = 0.85;

      const wordCount = line.text.split(/\s+/).length;
      const estimatedMs = Math.max(2600, Math.min(9500, wordCount * 360));

      const canWebSpeech =
        !settings.muted &&
        settings.voiceCommentary !== false &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window;

      if (canWebSpeech) {
        try {
          const synth = window.speechSynthesis;
          const voices = synth.getVoices();
          const ranked = rankAndPickIndonesianVoice(voices, line.speaker);

          if (ranked.tier !== detectedVoiceInfo.tier || ranked.label !== detectedVoiceInfo.label) {
            setDetectedVoiceInfo({ tier: ranked.tier, label: ranked.label });
          }

          // Strictly ONLY speak via Web Speech when Edge Natural (Ardi/Gadis) is present —
          // never fall back to stiff/robotic local system voices!
          if (ranked.voice) {
            const params = getSpeakerSpeechParams(line.speaker, ranked.tier);
            const chunks = splitSpeechChunks(line.text, 145);

            if (chunks.length > 0) {
              const speakChunk = (chunkIdx: number, retried = false) => {
                if (isStale()) return;
                const chunkText = chunks[chunkIdx];
                if (!chunkText) {
                  activeUtteranceRef.current = null;
                  studioStateRef.current.speechPulse = 0;
                  runSubtitleAndWebSpeechLines(startIdx + 1);
                  return;
                }

                if (synth.paused) {
                  try {
                    synth.resume();
                  } catch {
                    // ignore
                  }
                }

                studioStateRef.current.speechPulse = 0.88;
                const utter = new SpeechSynthesisUtterance(chunkText);
                activeUtteranceRef.current = utter;
                utter.voice = ranked.voice!;
                utter.lang = 'id-ID';
                utter.volume = Math.max(0.1, settings.masterVolume / 100);
                utter.pitch = params.pitch;
                utter.rate = params.rate;

                let chunkDone = false;
                let started = false;
                let startTimerId = 0;
                let endTimerId = 0;

                const clearWatchdogs = () => {
                  window.clearTimeout(startTimerId);
                  window.clearTimeout(endTimerId);
                };

                const finishChunk = () => {
                  if (chunkDone || isStale()) return;
                  chunkDone = true;
                  clearWatchdogs();
                  if (activeUtteranceRef.current === utter) {
                    activeUtteranceRef.current = null;
                  }
                  speakChunk(chunkIdx + 1, false);
                };

                const chunkWords = chunkText.split(/\s+/).length;
                const chunkBudgetMs = Math.max(4200, chunkWords * 540 + 3600);

                utter.onstart = () => {
                  if (chunkDone || isStale()) return;
                  started = true;
                  window.clearTimeout(startTimerId);
                  studioStateRef.current.speechPulse = 0.92;
                  endTimerId = window.setTimeout(finishChunk, chunkBudgetMs);
                  lineTimerIds.push(endTimerId);
                };

                utter.onend = finishChunk;

                utter.onerror = (ev) => {
                  if (chunkDone || isStale()) return;
                  const errKind = (ev as unknown as { error?: string })?.error;
                  if (!retried && errKind !== 'canceled' && errKind !== 'interrupted') {
                    chunkDone = true;
                    clearWatchdogs();
                    const retryTid = window.setTimeout(() => {
                      speakChunk(chunkIdx, true);
                    }, 220);
                    lineTimerIds.push(retryTid);
                    return;
                  }
                  finishChunk();
                };

                startTimerId = window.setTimeout(() => {
                  if (chunkDone || started || isStale()) return;
                  if (!retried) {
                    chunkDone = true;
                    try {
                      synth.cancel();
                    } catch {
                      // ignore
                    }
                    const retryTid = window.setTimeout(() => {
                      speakChunk(chunkIdx, true);
                    }, 120);
                    lineTimerIds.push(retryTid);
                  } else {
                    finishChunk();
                  }
                }, 3200);
                lineTimerIds.push(startTimerId);

                endTimerId = window.setTimeout(finishChunk, chunkBudgetMs + 4200);
                lineTimerIds.push(endTimerId);

                synth.speak(utter);
              };

              if (startIdx === 0 && (synth.speaking || synth.pending)) {
                try {
                  synth.cancel();
                } catch {
                  // ignore
                }
                const bootTid = window.setTimeout(() => speakChunk(0, false), 65);
                lineTimerIds.push(bootTid);
              } else {
                speakChunk(0, false);
              }
              return;
            }
          }
        } catch {
          // fall through to silent subtitle + lip-sync timer
        }
      }

      const timerId = window.setTimeout(() => {
        studioStateRef.current.speechPulse = 0;
        runSubtitleAndWebSpeechLines(startIdx + 1);
      }, estimatedMs);
      lineTimerIds.push(timerId);
    };

    const runServerEdgeNeuralLines = async (startIdx: number) => {
      if (isStale()) return;
      const line = activeSegment.lines[startIdx];
      if (!line) {
        advanceToNextSegment();
        return;
      }

      setLineIdx(startIdx);
      setIsLoadingAudio(startIdx === 0);

      // Immediately pre-fetch next line (or line 0 of next segment) for seamless transitions
      const nextLine = activeSegment.lines[startIdx + 1];
      if (nextLine) {
        void fetchEdgeNeuralLineBuffer(nextLine.speaker, nextLine.text);
      } else {
        const nextSeg = episode.segments[segmentIdx + 1];
        if (nextSeg?.lines[0]) {
          void fetchEdgeNeuralLineBuffer(
            nextSeg.lines[0].speaker,
            nextSeg.lines[0].text
          );
        }
      }

      const arrBuf = await fetchEdgeNeuralLineBuffer(line.speaker, line.text);
      setIsLoadingAudio(false);
      if (isStale()) return;

      if (!arrBuf) {
        // Offline/error fallback: try native Edge browser voice if present, else silent timer
        runSubtitleAndWebSpeechLines(startIdx);
        return;
      }

      try {
        const ctx = ensureStudioAudioNodes();
        if (!ctx || !analyserRef.current) {
          runSubtitleAndWebSpeechLines(startIdx);
          return;
        }
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        if (ctx.state === 'suspended') {
          // Mobile browser requires a direct user tap to unlock Web Audio
          setAutoplayBlocked(true);
          studioStateRef.current.speechPulse = 0;
          return;
        }
        setAutoplayBlocked(false);

        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        if (isStale()) return;

        if (audioBufferSourceRef.current) {
          try {
            audioBufferSourceRef.current.stop();
            audioBufferSourceRef.current.disconnect();
          } catch {
            // already stopped
          }
        }

        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.connect(analyserRef.current);
        audioBufferSourceRef.current = source;

        const durationMs = Math.max(1200, decoded.duration * 1000);
        let finished = false;
        const finishLine = () => {
          if (finished || isStale()) return;
          finished = true;
          studioStateRef.current.speechPulse = 0;
          if (audioBufferSourceRef.current === source) {
            audioBufferSourceRef.current = null;
          }
          void runServerEdgeNeuralLines(startIdx + 1);
        };

        source.onended = finishLine;
        const failsafeTid = window.setTimeout(finishLine, durationMs + 1600);
        lineTimerIds.push(failsafeTid);

        setDetectedVoiceInfo({ tier: 'EDGE_NATURAL', label: 'Ardi & Gadis (Edge)' });
        studioStateRef.current.speechPulse = 0.85;
        source.start();
      } catch {
        runSubtitleAndWebSpeechLines(startIdx);
      }
    };

    const startSegmentPlayback = async () => {
      if (settings.muted || settings.voiceCommentary === false) {
        runSubtitleAndWebSpeechLines(0);
        return;
      }

      if (voiceMode === 'GEMINI') {
        const nextSeg = episode.segments[segmentIdx + 1];
        if (nextSeg) {
          void fetchSegmentTtsBase64(nextSeg);
        }

        setIsLoadingAudio(true);
        let base64Wav: string | null = null;
        try {
          base64Wav = await fetchSegmentTtsBase64(activeSegment);
        } finally {
          setIsLoadingAudio(false);
        }
        if (isStale()) return;

        if (base64Wav) {
          try {
            const ctx = ensureStudioAudioNodes();
            if (ctx && analyserRef.current) {
              if (ctx.state === 'suspended') {
                await ctx.resume().catch(() => {});
              }
              if (ctx.state === 'suspended') {
                setAutoplayBlocked(true);
                return;
              }
              const binary = window.atob(base64Wav);
              const bytes = new Uint8Array(binary.length);
              for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
              }
              const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
              if (isStale()) return;

              const source = ctx.createBufferSource();
              source.buffer = decoded;
              source.connect(analyserRef.current);
              audioBufferSourceRef.current = source;

              const totalDurationMs = Math.max(2000, decoded.duration * 1000);
              const wordCounts = activeSegment.lines.map((l) =>
                Math.max(4, l.text.split(/\s+/).length)
              );
              const totalWords = wordCounts.reduce((a, b) => a + b, 0);
              let accMs = 0;
              activeSegment.lines.forEach((_, i) => {
                const tid = window.setTimeout(() => {
                  if (!isStale()) setLineIdx(i);
                }, accMs);
                lineTimerIds.push(tid);
                accMs += (wordCounts[i] / totalWords) * totalDurationMs;
              });

              source.onended = () => {
                if (!isStale()) {
                  studioStateRef.current.speechPulse = 0;
                  advanceToNextSegment();
                }
              };
              studioStateRef.current.speechPulse = 0.65;
              source.start();
              return;
            }
          } catch {
            // Fall through cleanly to Edge Neural Ardi & Gadis
          }
        }
      }

      // Universal Real Edge Neural Ardi (Bung Hadi/Bang Marco) & Gadis (Coach Raka)
      await runServerEdgeNeuralLines(0);
    };

    void startSegmentPlayback();

    return () => {
      lineTimerIds.forEach((id) => window.clearTimeout(id));
      stopCurrentPlayback();
    };
  }, [
    isPlaying,
    segmentIdx,
    activeSegment?.id,
    isLoadingScript,
    episode.id,
    voiceMode,
    audioReplayNonce,
    settings.muted,
    settings.masterVolume,
    settings.voiceCommentary,
    ensureStudioAudioNodes,
    fetchEdgeNeuralLineBuffer,
    fetchSegmentTtsBase64,
    stopCurrentPlayback,
  ]);

  const submitManagerQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || isSendingQuestion) return;
    setQuestionInput('');
    setIsSendingQuestion(true);
    stopCurrentPlayback();

    const qaSegId = `seg-qa-${Date.now()}`;
    const nextIdx = episode.segments.length;
    const fallbackQaSeg: TvBroadcastSegment = {
      ...buildManagerQaSegment(dossier, q, nextIdx),
      id: qaSegId,
      index: nextIdx,
    };

    // Optimistic instant jump so user immediately sees Q&A segment on stage
    setEpisode((prev) => ({
      ...prev,
      segments: [...prev.segments, fallbackQaSeg],
    }));
    setSegmentIdx(nextIdx);
    setLineIdx(0);
    setIsPlaying(true);
    setStatusMessage('Menjawab Pertanyaan Manajer...');

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch('/api/tv-broadcast/script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          dossier,
          topic,
          managerQuestion: q,
          quickQaOnly: true,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          rawEpisode?: unknown;
        };
        if (data.ok && data.rawEpisode) {
          const parsed = sanitizeAiEpisodePayload(data.rawEpisode, {
            ...episode,
            segments: [fallbackQaSeg],
          });
          if (parsed.segments[0]) {
            const upgraded = parsed.segments[0];
            setEpisode((prev) => ({
              ...prev,
              segments: prev.segments.map((seg) =>
                seg.id === qaSegId
                  ? {
                      ...upgraded,
                      id: qaSegId,
                      index: seg.index,
                    }
                  : seg
              ),
            }));
            setStatusMessage('Siaran AI Gemini Aktif');
          }
        }
      }
    } catch {
      // keep optimistic deterministic Q&A segment
    } finally {
      window.clearTimeout(timeoutId);
      setIsSendingQuestion(false);
    }
  };

  const handleQuestionFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitManagerQuestion(questionInput);
  };

  const speakerProfile = TV_SPEAKER_PROFILES[activeSpeaker];
  const speakerAccentBorder =
    activeSpeaker === 'HOST'
      ? 'border-l-emerald-400'
      : activeSpeaker === 'PUNDIT_TAKTIK'
      ? 'border-l-sky-400'
      : 'border-l-amber-400';
  const speakerTagBg =
    activeSpeaker === 'HOST'
      ? 'bg-emerald-500 text-slate-950'
      : activeSpeaker === 'PUNDIT_TAKTIK'
      ? 'bg-sky-500 text-slate-950'
      : 'bg-amber-400 text-slate-950';

  return (
    <div
      data-testid="sports-tv-studio-view"
      onPointerDown={unlockAudioContext}
      className="relative w-full h-full overflow-hidden bg-[#040914] select-none"
    >
      {studio3DEnabled ? (
        <div
          ref={canvasMountRef}
          data-testid="tv-studio-3d-canvas-mount"
          className="absolute inset-0 w-full h-full"
        />
      ) : (
        <div
          data-testid="tv-studio-2d-stage"
          className="absolute inset-0 w-full h-full bg-gradient-to-b from-[#081326] via-[#050C1B] to-[#030711] flex flex-col items-center justify-center px-3 sm:px-6 pt-14 pb-36 sm:pb-44"
        >
          <div className="w-full max-w-4xl flex flex-col gap-3 items-center">
            {/* Crisp 2D Tactical Broadcast Monitor */}
            <div className="w-full max-w-3xl rounded-xl border border-sky-400/30 bg-[#040A16] shadow-2xl overflow-hidden">
              <canvas
                ref={studio2DBoardCanvasRef}
                width={1024}
                height={512}
                data-testid="tv-studio-2d-board-canvas"
                className="w-full aspect-[2/1] block"
              />
            </div>

            {/* 2D Presenter Desk Strip */}
            <div className="w-full max-w-3xl grid grid-cols-3 gap-2">
              {(['HOST', 'PUNDIT_TAKTIK', 'PUNDIT_PRAGMATIS'] as const).map(
                (spId) => {
                  const prof = TV_SPEAKER_PROFILES[spId];
                  const isTalking = activeSpeaker === spId;
                  const ringCls =
                    spId === 'HOST'
                      ? isTalking
                        ? 'border-emerald-400 bg-emerald-500/15 shadow-lg shadow-emerald-500/10'
                        : 'border-white/10 bg-[#071124]/80 opacity-75'
                      : spId === 'PUNDIT_TAKTIK'
                      ? isTalking
                        ? 'border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-500/10'
                        : 'border-white/10 bg-[#071124]/80 opacity-75'
                      : isTalking
                      ? 'border-amber-400 bg-amber-500/15 shadow-lg shadow-amber-500/10'
                      : 'border-white/10 bg-[#071124]/80 opacity-75';
                  const badgeCls =
                    spId === 'HOST'
                      ? 'bg-emerald-500 text-slate-950'
                      : spId === 'PUNDIT_TAKTIK'
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-amber-400 text-slate-950';
                  return (
                    <div
                      key={spId}
                      className={`rounded-xl border px-2.5 py-2 transition-all ${ringCls}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] sm:text-xs font-display font-black text-white truncate">
                          {prof.name}
                        </span>
                        {isTalking && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${badgeCls}`}
                          >
                            ON AIR
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                        {prof.roleTitle}
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}

      {/* Real TV Broadcast Screen Safe Vignette */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_84px_rgba(0,0,0,0.72)] border border-white/[0.08]" />

      {/* Top TV Channel Bug & Minimal Broadcast Action Strip */}
      <div className="pointer-events-none absolute top-2 sm:top-3 inset-x-2 sm:inset-x-3 z-10 flex items-start justify-between gap-2">
        {/* Authentic TV Channel Watermark Bug (Sharp Broadcast Edges) */}
        <div className="pointer-events-auto max-w-[68vw] sm:max-w-[490px] bg-[#040914]/88 border border-white/15 shadow-xl overflow-hidden">
          <div className="flex items-center gap-1.5 px-2 py-1 bg-[#091326] border-b border-white/10">
            <span className="bg-rose-600 text-white text-[9px] sm:text-[10px] font-black tracking-widest px-1.5 py-0.5 uppercase leading-none">
              LIVE
            </span>
            <span className="text-[10px] sm:text-xs font-black tracking-wider text-white uppercase truncate">
              EUROPA SPORTS TV
            </span>
            <span className="text-[9px] font-mono font-bold text-emerald-400 border border-emerald-400/40 px-1 leading-tight">
              HD
            </span>
            <span
              data-testid="tv-active-cam-badge"
              className="ml-auto text-[9px] font-mono font-semibold text-sky-300 bg-sky-500/15 border border-sky-400/30 px-1.5 py-0.5 truncate max-w-[140px] sm:max-w-[190px]"
            >
              {activeCamBadge}
            </span>
          </div>
          <div className="px-2 py-1 flex items-center gap-1.5 text-[10px] font-mono text-slate-300 truncate">
            <span className="text-sky-300 font-bold shrink-0">
              SEG {segmentIdx + 1}/{episode.segments.length}
            </span>
            <span className="text-slate-500">·</span>
            <span className="truncate">{activeSegment?.title}</span>
            <span className="text-slate-500 hidden sm:inline">·</span>
            <span className="text-emerald-300 hidden sm:inline shrink-0">
              {isLoadingScript
                ? 'Menyusun...'
                : isLoadingAudio
                ? 'Memuat Suara...'
                : voiceMode === 'GEMINI'
                ? 'Gemini AI'
                : detectedVoiceInfo.tier === 'EDGE_NATURAL'
                ? detectedVoiceInfo.label
                : voiceMode === 'EDGE_ONLY'
                ? 'Edge Ardi/Gadis'
                : statusMessage}
            </span>
          </div>
        </div>

        {/* Compact Top-Right TV Controls */}
        <div className="pointer-events-auto flex items-center gap-1 shrink-0">
          {autoplayBlocked && (
            <button
              type="button"
              data-testid="tv-unlock-audio-btn"
              onClick={() => {
                unlockAudioContext();
                setAutoplayBlocked(false);
                setIsPlaying(true);
                setAudioReplayNonce((n) => n + 1);
              }}
              className="px-2 sm:px-2.5 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap animate-pulse"
            >
              Aktifkan Suara
            </button>
          )}
          <button
            type="button"
            data-testid="tv-toggle-transcript-btn"
            onClick={() => setShowTranscript((v) => !v)}
            className="px-2 sm:px-2.5 py-1 bg-[#040914]/88 hover:bg-[#0D1A30] border border-white/20 text-[10px] sm:text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
          >
            {showTranscript ? 'Tutup Naskah' : 'Transkrip'}
          </button>
          <button
            type="button"
            data-testid="tv-back-to-pitch-btn"
            onClick={onBackToPitch}
            className="px-2 sm:px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] sm:text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            Keluar TV
          </button>
        </div>
      </div>

      {/* Optional Transcript Drawer (Top-Right Below Broadcast Bug) */}
      {showTranscript && activeSegment && (
        <div
          data-testid="tv-transcript-drawer"
          className="absolute top-16 right-2 sm:right-3 z-20 w-[min(370px,92vw)] max-h-[46vh] overflow-y-auto bg-[#050C1B]/95 border border-white/20 p-3 shadow-2xl space-y-2"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="text-xs font-bold text-sky-300 uppercase tracking-wide">
              Naskah · {activeSegment.title}
            </span>
            <span className="text-[10px] font-mono text-emerald-300">
              {episode.source === 'gemini' ? 'GEMINI AI' : 'STUDIO TAKTIK'}
            </span>
          </div>
          {activeSegment.lines.map((ln, idx) => (
            <button
              key={`${activeSegment.id}-ln-${idx}`}
              type="button"
              onClick={() => {
                unlockAudioContext();
                setLineIdx(idx);
                setIsPlaying(true);
              }}
              className={`w-full text-left p-2 border transition-colors cursor-pointer ${
                idx === lineIdx
                  ? 'bg-emerald-500/15 border-emerald-400/55 text-white'
                  : 'bg-white/[0.03] border-white/[0.08] text-slate-300 hover:bg-white/[0.07]'
              }`}
            >
              <div className="text-[10px] font-mono font-bold text-sky-300 uppercase">
                {ln.speakerName}
              </div>
              <div className="text-xs leading-relaxed mt-0.5">{ln.text}</div>
            </button>
          ))}
        </div>
      )}

      {/* Authentic Sports TV Broadcast Lower-Third Chyron & Director Controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-col items-center">
        <div className="w-full max-w-[1040px] px-2 sm:px-3 pb-1.5 sm:pb-2 flex flex-col gap-1">
          {/* TV Lower-Third Chyron */}
          {activeLine && (
            <div
              data-testid="tv-lower-third-subtitle"
              className={`pointer-events-auto w-full bg-[#040914]/92 border-y border-r border-white/15 border-l-4 ${speakerAccentBorder} shadow-2xl overflow-hidden`}
            >
              {/* Nameplate Header Row */}
              <div className="flex items-center justify-between gap-2 bg-[#091326]/95 border-b border-white/10 pr-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`${speakerTagBg} px-2.5 py-0.5 text-[10px] sm:text-xs font-black uppercase tracking-wider shrink-0`}
                  >
                    {speakerProfile.name}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-mono text-slate-300 truncate">
                    {speakerProfile.roleTitle}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-sky-300 tabular-nums shrink-0">
                  {lineIdx + 1}/{activeSegment?.lines.length || 1}
                </span>
              </div>

              {/* Crisp Broadcast Dialogue */}
              <p className="px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-sm text-white leading-snug sm:leading-relaxed line-clamp-3 sm:line-clamp-none">
                {activeLine.text}
              </p>

              {/* Broadcast Progress Hairline */}
              <div className="h-[2px] w-full bg-white/10">
                <div
                  className="h-full bg-emerald-400 transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      ((segmentIdx + (lineIdx + 1) / Math.max(1, activeSegment?.lines.length || 1)) /
                        Math.max(1, episode.segments.length)) *
                        100
                    )}%`,
                  }}
                />
              </div>

              {/* Authentic Breaking News Bottom Ticker Bar */}
              <div className="flex items-stretch bg-[#070F20] border-t border-white/10 text-[10px] sm:text-[11px] font-mono">
                <span className="bg-rose-600 text-white font-black px-2 py-0.5 tracking-wider uppercase flex items-center shrink-0">
                  BREAKING
                </span>
                <span className="px-2.5 py-0.5 text-amber-300 truncate flex items-center">
                  {episode.tickerItems[segmentIdx % episode.tickerItems.length] || episode.headline}
                </span>
              </div>
            </div>
          )}

          {/* Sleek Minimal TV Director Strip */}
          <div className="pointer-events-auto flex items-center justify-between gap-1 bg-[#040914]/90 border border-white/15 px-1.5 py-1">
            {dockCollapsed ? (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    setSegmentIdx((i) => Math.max(0, i - 1));
                    setLineIdx(0);
                    setIsPlaying(true);
                  }}
                  disabled={segmentIdx === 0}
                  className="px-2 py-0.5 bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-bold text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    setIsPlaying((p) => !p);
                  }}
                  className="px-2.5 py-0.5 bg-sky-500 hover:bg-sky-400 text-slate-950 text-[10px] font-black cursor-pointer"
                >
                  {isPlaying ? 'Jeda' : 'Putar'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    setSegmentIdx((i) => Math.min(episode.segments.length - 1, i + 1));
                    setLineIdx(0);
                    setIsPlaying(true);
                  }}
                  disabled={segmentIdx >= episode.segments.length - 1}
                  className="px-2 py-0.5 bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] font-bold text-slate-200 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockAudioContext();
                    setVoiceMode((m) =>
                      m === 'AUTO' ? 'EDGE_ONLY' : m === 'EDGE_ONLY' ? 'GEMINI' : 'AUTO'
                    );
                  }}
                  className="px-2 py-0.5 bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-semibold text-emerald-300 cursor-pointer truncate max-w-[140px]"
                >
                  {voiceMode === 'GEMINI'
                    ? 'Gemini AI'
                    : detectedVoiceInfo.tier === 'EDGE_NATURAL'
                    ? detectedVoiceInfo.label
                    : voiceMode === 'EDGE_ONLY'
                    ? 'Edge Only'
                    : 'Auto Suara'}
                </button>
              </div>
            ) : (
              <span className="text-[10px] font-mono text-slate-400 px-1.5 uppercase tracking-wider">
                Panel Kontrol Studio TV
              </span>
            )}
            <button
              type="button"
              data-testid="tv-toggle-dock-btn"
              onClick={() => setDockCollapsed((c) => !c)}
              className="px-2.5 py-0.5 bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[10px] font-semibold text-slate-200 cursor-pointer whitespace-nowrap ml-auto"
            >
              {dockCollapsed ? 'Kontrol TV' : 'Mode Nonton TV'}
            </button>
          </div>

        {/* Single Consolidated Bottom Control Dock */}
        {!dockCollapsed && (
          <div
            data-testid="tv-bottom-control-dock"
            className="pointer-events-auto w-full bg-[#050C1B]/95 border border-white/20 p-2.5 sm:p-3 shadow-2xl space-y-2"
          >
            {/* Row 1: Topic Switcher + Playback & Camera Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    ['WEEK_REVIEW', 'Laporan Pekan'],
                    ['TACTICS_DEBATE', 'Debat Taktik'],
                    ['EUROPE_UCL', 'Liga Champions'],
                    ['AWARDS_RECORDS', 'Ballon d’Or'],
                  ] as const
                ).map(([tId, label]) => (
                  <button
                    key={tId}
                    type="button"
                    data-testid={`tv-topic-${tId}`}
                    onClick={() => {
                      unlockAudioContext();
                      setTopic(tId);
                    }}
                    className={`px-2.5 py-1.5 rounded-sm text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      topic === tId
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="tv-btn-prev-segment"
                  onClick={() => {
                    unlockAudioContext();
                    setSegmentIdx((i) => Math.max(0, i - 1));
                    setLineIdx(0);
                    setIsPlaying(true);
                  }}
                  disabled={segmentIdx === 0}
                  className="px-2.5 py-1.5 rounded-sm bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  data-testid="tv-btn-play-pause"
                  onClick={() => {
                    unlockAudioContext();
                    setIsPlaying((p) => !p);
                  }}
                  className="px-3 py-1.5 rounded-sm bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {isPlaying ? 'Jeda' : 'Putar Siaran'}
                </button>
                <button
                  type="button"
                  data-testid="tv-btn-next-segment"
                  onClick={() => {
                    unlockAudioContext();
                    setSegmentIdx((i) =>
                      Math.min(episode.segments.length - 1, i + 1)
                    );
                    setLineIdx(0);
                    setIsPlaying(true);
                  }}
                  disabled={segmentIdx >= episode.segments.length - 1}
                  className="px-2.5 py-1.5 rounded-sm bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Segmen Berikutnya
                </button>
                <button
                  type="button"
                  data-testid="tv-btn-regenerate"
                  onClick={() => {
                    unlockAudioContext();
                    void loadBroadcastEpisode(topic, true);
                  }}
                  className="px-2.5 py-1.5 rounded-sm bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  Ulasan Baru
                </button>
                <button
                  type="button"
                  data-testid="tv-btn-voice-mode"
                  onClick={() => {
                    unlockAudioContext();
                    setVoiceMode((m) =>
                      m === 'AUTO' ? 'EDGE_ONLY' : m === 'EDGE_ONLY' ? 'GEMINI' : 'AUTO'
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-sm bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-emerald-300 cursor-pointer whitespace-nowrap"
                  title="Pilih suara: Auto (Ardi & Gadis / Gemini), Khusus Ardi & Gadis (Edge), atau Gemini AI TTS (tanpa suara sistem kaku)"
                >
                  {voiceMode === 'AUTO'
                    ? detectedVoiceInfo.tier === 'EDGE_NATURAL'
                      ? `Suara: ${detectedVoiceInfo.label}`
                      : 'Suara: Auto (Ardi/Gadis & AI)'
                    : voiceMode === 'EDGE_ONLY'
                    ? detectedVoiceInfo.tier === 'EDGE_NATURAL'
                      ? `Khusus: ${detectedVoiceInfo.label}`
                      : 'Khusus Ardi & Gadis (Edge)'
                    : 'Suara: Gemini AI'}
                </button>
              </div>
            </div>

            {/* Row 2: Camera Presets (Optional 3D Only) + Interactive Manager Q&A */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/[0.08]">
              {studio3DEnabled && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-mono text-slate-400 mr-1">
                    Kamera:
                  </span>
                  {(
                    [
                      ['AUTO', 'Auto AI'],
                      ['WIDE', 'Studio'],
                      [
                        activeSegment?.primaryPundit === 'PUNDIT_PRAGMATIS'
                          ? 'TWO_SHOT_PRAGMATIS'
                          : 'TWO_SHOT_TAKTIK',
                        'Duo Debat',
                      ],
                      ['HOST', 'Bung Hadi'],
                      ['PUNDIT_TAKTIK', 'Coach Raka'],
                      ['PUNDIT_PRAGMATIS', 'Bang Marco'],
                      ['MONITOR', 'Layar'],
                    ] as const
                  ).map(([camId, label]) => (
                    <button
                      key={label}
                      type="button"
                      data-testid={`tv-cam-${label === 'Duo Debat' ? 'TWO_SHOT' : camId}`}
                      onClick={() => setCameraPreset(camId)}
                      className={`px-2 py-1 rounded-sm text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                        cameraPreset === camId ||
                        (label === 'Duo Debat' &&
                          (cameraPreset === 'TWO_SHOT_TAKTIK' ||
                            cameraPreset === 'TWO_SHOT_PRAGMATIS'))
                          ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200'
                          : 'bg-white/[0.04] text-slate-400 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {/* Interactive Manager Q&A Input */}
              <form
                onSubmit={handleQuestionFormSubmit}
                className="flex flex-wrap items-center gap-1.5 flex-1 justify-end min-w-[240px]"
              >
                <button
                  type="button"
                  data-testid="tv-quick-qa-tactics"
                  onClick={() => {
                    unlockAudioContext();
                    void submitManagerQuestion(
                      `Bagaimana menilai efektivitas taktik ${dossier.userTactics.formation} kami menghadapi ${dossier.rivalTactics.managerName}?`
                    );
                  }}
                  disabled={isSendingQuestion}
                  className="px-2.5 py-1 rounded-sm bg-white/[0.05] hover:bg-white/[0.1] text-[11px] text-emerald-300 font-medium cursor-pointer whitespace-nowrap"
                >
                  Tanya Taktik
                </button>
                <input
                  type="text"
                  data-testid="tv-qa-input"
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  placeholder="Ajukan pertanyaan ke studio..."
                  maxLength={120}
                  className="flex-1 min-w-[160px] max-w-[260px] bg-[#0B1528] border border-white/15 focus:border-emerald-400/60 rounded-sm px-2.5 py-1 text-xs text-white outline-none"
                />
                <button
                  type="submit"
                  data-testid="tv-qa-submit"
                  disabled={!questionInput.trim() || isSendingQuestion}
                  className="px-3 py-1 rounded-sm bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {isSendingQuestion ? 'Mengirim...' : 'Tanya Studio'}
                </button>
              </form>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
