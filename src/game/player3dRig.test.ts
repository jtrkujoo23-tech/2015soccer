import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyPlayerTraitsToRig,
  buildAnatomicalTorsoProfile,
  buildCalfSockProfile,
  buildForearmProfile,
  buildSculptedHeadProfile,
  buildShortsThighProfile,
  buildSleeveProfile,
  createArticulatedFootballerRig,
  prepareAvatarOutfitTopGeometry,
  resolveHairVariantKey,
  setActive3DHairStyle,
  syncGlbSkeletonFromRigState,
  upgradeRigWithAvatarGlb,
} from './player3dRig';
import {
  computePlayerBmi,
  getPlayerPortraitDataUrl,
  HairStyle,
  resolvePlayerAppearance,
  resolvePlayerPortraitTraits,
} from './playerPortraits';
import {
  ALL_GOAL_CELEBRATION_STYLES,
  computePlayerBody3DScaleVector,
  evaluatePlayer3DPose,
  RESOLUTION_3D_PRESETS,
  resolveEffective3DPixelRatio,
  resolvePlayerBootColor,
} from './match3dEngine';
import {
  calculateOverallFromAbilities,
  createDraftCustomPlayer,
  CUSTOM_PLAYER_ARCHETYPES,
  CustomPlayerRecord,
  deleteCustomPlayerRecord,
  estimateCustomPlayerValueAndWage,
  generateRandomCustomAppearance,
  mergeCustomPlayersIntoClubs,
  removeCustomPlayerFromClubs,
  upsertCustomPlayerRecord,
} from './customPlayers';
import { createInitialClubs2015 } from './data2015';

test('anatomical torso profile has athletic V-taper (chest wider than waist) and valid radii', () => {
  const pts = buildAnatomicalTorsoProfile();
  assert.ok(pts.length >= 8);
  pts.forEach((p) => {
    assert.ok(p.r >= 0);
    assert.ok(p.y >= 0 && p.y <= 0.6);
  });
  const waist = pts.find((p) => Math.abs(p.y - 0.055) < 0.02)!;
  const chest = pts.find((p) => Math.abs(p.y - 0.41) < 0.02)!;
  const neck = pts[pts.length - 1];
  assert.ok(chest.r > waist.r * 1.25, 'chest should be noticeably broader than waist');
  assert.ok(neck.r < waist.r * 0.6, 'neck opening should taper smoothly');
});

test('sculpted head profile uses uniform Y spacing for exact UV alignment and realistic cranium-to-chin taper', () => {
  const pts = buildSculptedHeadProfile();
  assert.equal(pts.length, 11);
  const step = pts[1].y - pts[0].y;
  for (let i = 1; i < pts.length; i++) {
    assert.ok(Math.abs(pts[i].y - pts[i - 1].y - step) < 1e-6);
  }
  // Chin & crown close cleanly; cheekbone/temple level is widest
  assert.equal(pts[0].r, 0);
  assert.equal(pts[pts.length - 1].r, 0);
  const maxR = Math.max(...pts.map((p) => p.r));
  assert.ok(pts[6].r >= maxR - 0.005);
  assert.ok(pts[1].r < pts[5].r, 'jawline must taper narrower than cheekbones');
});

test('limb profiles taper anatomically from muscle belly to wrist/ankle', () => {
  const calf = buildCalfSockProfile();
  const calfPeak = Math.max(...calf.map((p) => p.r));
  const ankle = calf[calf.length - 1].r;
  assert.ok(calfPeak > ankle * 1.4, 'calf muscle must swell wider than ankle');

  const forearm = buildForearmProfile();
  const upperForearm = Math.max(...forearm.map((p) => p.r));
  const wrist = forearm[forearm.length - 1].r;
  assert.ok(upperForearm > wrist * 1.4, 'forearm must taper toward wrist');

  const sleeve = buildSleeveProfile();
  assert.ok(sleeve[0].r > sleeve[sleeve.length - 1].r);

  const shorts = buildShortsThighProfile();
  assert.ok(shorts[0].r >= shorts[shorts.length - 1].r);
});

test('all 11 HairStyle values map deterministically and toggle visibility cleanly', () => {
  const allStyles: HairStyle[] = [
    'SHORT_CROP',
    'SWEPT_SIDE',
    'UNDERCUT_FADE',
    'CURLY_TOP',
    'AFRO',
    'MOHAWK',
    'BUZZ',
    'BALD',
    'LONG_WAVY',
    'TOP_KNOT',
    'SPIKY',
  ];

  const variants: Record<string, THREE.Object3D> = {
    SHORT: new THREE.Group(),
    SWEPT: new THREE.Group(),
    BUZZ: new THREE.Group(),
    AFRO: new THREE.Group(),
    MOHAWK: new THREE.Group(),
    SPIKY: new THREE.Group(),
    TOP_KNOT: new THREE.Group(),
    LONG_WAVY: new THREE.Group(),
  };

  allStyles.forEach((style) => {
    setActive3DHairStyle(variants, style);
    const visibleKeys = Object.entries(variants)
      .filter(([, obj]) => obj.visible)
      .map(([k]) => k);
    if (style === 'BALD') {
      assert.equal(visibleKeys.length, 0);
      assert.equal(resolveHairVariantKey(style), null);
    } else {
      assert.equal(visibleKeys.length, 1);
      assert.equal(visibleKeys[0], resolveHairVariantKey(style));
    }
  });
});

test('GLB SkinnedMesh avatar upgrade, cylindrical jersey UV projection, and bone pose syncing work accurately', () => {
  // 1. Verify cylindrical UV projection on outfit_top geometry maps back center (0, y, -z) to u=0.25 and front chest (0, y, +z) to u=0.75
  const testGeo = new THREE.BufferGeometry();
  const positions = new Float32Array([
    0.0, 1.35, -0.12, // back center
    0.0, 1.32, 0.12,  // front center
    0.25, 1.40, 0.0,  // sleeve
  ]);
  const uvs = new Float32Array([0, 0, 0, 0, 0, 0]);
  testGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  testGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

  prepareAvatarOutfitTopGeometry(testGeo);
  const uvOut = testGeo.getAttribute('uv');
  assert.ok(Math.abs(uvOut.getX(0) - 0.25) < 0.01, 'Back center maps to u=0.25');
  assert.ok(Math.abs(uvOut.getX(1) - 0.75) < 0.01, 'Front center maps to u=0.75');
  assert.ok(Math.abs(uvOut.getX(2) - 0.03) < 0.01, 'Sleeve maps to clean primary kit u=0.03');

  // 2. Build a synthetic GLB avatar template hierarchy matching player_avatar.glb skeleton
  const template = new THREE.Group();
  template.name = 'AvatarRoot';
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.934, -0.003);
  template.add(hips);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.16, 0.019);
  hips.add(spine);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.5, 0);
  spine.add(head);

  const leftShoulder = new THREE.Bone();
  leftShoulder.name = 'LeftShoulder';
  spine.add(leftShoulder);
  const leftArm = new THREE.Bone();
  leftArm.name = 'LeftArm';
  leftShoulder.add(leftArm);
  const leftForeArm = new THREE.Bone();
  leftForeArm.name = 'LeftForeArm';
  leftForeArm.position.set(0, 0.28, 0);
  leftArm.add(leftForeArm);
  const leftHand = new THREE.Bone();
  leftHand.name = 'LeftHand';
  leftHand.position.set(0, 0.25, 0);
  leftForeArm.add(leftHand);

  const rightShoulder = new THREE.Bone();
  rightShoulder.name = 'RightShoulder';
  spine.add(rightShoulder);
  const rightArm = new THREE.Bone();
  rightArm.name = 'RightArm';
  rightShoulder.add(rightArm);
  const rightForeArm = new THREE.Bone();
  rightForeArm.name = 'RightForeArm';
  rightForeArm.position.set(0, 0.28, 0);
  rightArm.add(rightForeArm);
  const rightHand = new THREE.Bone();
  rightHand.name = 'RightHand';
  rightHand.position.set(0, 0.25, 0);
  rightForeArm.add(rightHand);

  const leftUpLeg = new THREE.Bone();
  leftUpLeg.name = 'LeftUpLeg';
  hips.add(leftUpLeg);
  const leftLeg = new THREE.Bone();
  leftLeg.name = 'LeftLeg';
  leftUpLeg.add(leftLeg);

  const rightUpLeg = new THREE.Bone();
  rightUpLeg.name = 'RightUpLeg';
  hips.add(rightUpLeg);
  const rightLeg = new THREE.Bone();
  rightLeg.name = 'RightLeg';
  rightUpLeg.add(rightLeg);

  const outfitTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.5, 0.2),
    new THREE.MeshStandardMaterial()
  );
  outfitTop.name = 'outfit_top';
  template.add(outfitTop);

  const headTex = new THREE.Texture();
  const avatarHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.12),
    new THREE.MeshStandardMaterial({ map: headTex })
  );
  avatarHead.name = 'AvatarHead';
  avatarHead.morphTargetDictionary = {
    eyeBlinkLeft: 0,
    eyeBlinkRight: 1,
    mouthSmileLeft: 2,
    mouthSmileRight: 3,
    jawOpen: 4,
    browDownLeft: 5,
    browDownRight: 6,
  };
  avatarHead.morphTargetInfluences = [0, 0, 0, 0, 0, 0, 0];
  template.add(avatarHead);

  const shoeTex = new THREE.Texture();
  const outfitShoes = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.08, 0.22),
    new THREE.MeshStandardMaterial({ map: shoeTex })
  );
  outfitShoes.name = 'outfit_shoes';
  template.add(outfitShoes);

  // Create procedural rig without canvas context dependency by checking upgradeRigWithAvatarGlb
  const mockRig = createArticulatedFootballerRig('#1d4ed8', '#ffffff', true);
  const upgraded = upgradeRigWithAvatarGlb(mockRig, template);
  assert.equal(upgraded, true);
  assert.ok(mockRig.glbBones, 'glbBones should be populated after upgrade');
  assert.ok(
    mockRig.proceduralParts?.every((p) => p.visible === false),
    'procedural Lathe meshes should be hidden once GLB avatar is active'
  );
  assert.ok(
    Object.values(mockRig.hairVariants).every((v) => v.visible === false),
    'procedural geometric hair variants must be hidden when GLB avatar is active'
  );
  assert.ok(
    mockRig.glbHeadMat?.map,
    'AvatarHead photorealistic texture map must be preserved'
  );
  assert.ok(
    mockRig.glbShoesMat?.map,
    'outfit_shoes 3-stripe shoe texture map must be preserved'
  );
  assert.ok(
    testGeo.getAttribute('uv1'),
    'Original GLB UVs must be preserved in uv1 channel on outfit_top'
  );

  // 3. Verify syncGlbSkeletonFromRigState updates bone orientations and facial morph targets
  mockRig.smoothPelvisY = 1.05;
  mockRig.smoothYaw = 0.6;
  mockRig.smoothTorsoPitch = 0.28; // Upright forward torso lean
  mockRig.smoothGroundPitch = 0;   // Pelvis remains upright so legs are not lifted
  mockRig.smoothLSPitch = -1.6;
  mockRig.smoothRSPitch = -1.6;
  mockRig.smoothLElbow = -1.0;
  mockRig.smoothLHPitch = -0.5;
  mockRig.smoothLKnee = 0.85;
  syncGlbSkeletonFromRigState(mockRig);

  assert.ok(Math.abs(mockRig.glbBones!.hips.position.y - 1.05) < 1e-4);
  assert.ok(Math.abs(mockRig.glbBones!.hips.rotation.y - 0.6) < 1e-4);
  assert.ok(
    Math.abs(mockRig.glbBones!.hips.rotation.x) < 1e-5,
    'Upright running torso lean (smoothTorsoPitch) must NOT tilt Hips or lift legs off ground'
  );
  assert.ok(
    mockRig.glbBones!.spine && Math.abs(mockRig.glbBones!.spine.bone.rotation.x) > 0.05,
    'smoothTorsoPitch must bend the Spine vertebra forward'
  );
  assert.ok(
    mockRig.glbMorphMeshes &&
      mockRig.glbMorphMeshes[0].morphTargetInfluences![2] > 0.5,
    'Celebration pose with raised arms should trigger mouthSmileLeft morph target'
  );
});

test('3D Resolution presets compute distinct clamped pixel ratios from LOW (0.75x) to ULTRA (2.25x)', () => {
  assert.equal(Object.keys(RESOLUTION_3D_PRESETS).length, 4);
  const low = resolveEffective3DPixelRatio('LOW', 2.0, false);
  const med = resolveEffective3DPixelRatio('MEDIUM', 2.0, false);
  const high = resolveEffective3DPixelRatio('HIGH', 2.0, false);
  const ultra = resolveEffective3DPixelRatio('ULTRA', 2.0, false);

  assert.ok(low < med, 'LOW preset must be lower pixel ratio than MEDIUM');
  assert.ok(med < high, 'MEDIUM preset must be lower pixel ratio than HIGH');
  assert.ok(high < ultra, 'HIGH preset must be lower pixel ratio than ULTRA');
  assert.equal(low, 0.75);
  assert.equal(med, 1.0);
  assert.equal(high, 1.5);
  assert.equal(ultra, 2.25);

  // Mobile safety cap should still distinguish all 4 presets cleanly
  const ultraMobile = resolveEffective3DPixelRatio('ULTRA', 3.0, true);
  assert.ok(ultraMobile <= 1.85 && ultraMobile >= 1.5);
});

test('all 10 goal celebrations and new on-pitch 3D animations produce valid articulated joint poses', () => {
  assert.equal(ALL_GOAL_CELEBRATION_STYLES.length, 10);

  const baseInput = {
    id: 'p1',
    team: 'HOME' as const,
    role: 'FWD' as const,
    x: 50,
    y: 34,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    facingX: 1,
    facingY: 0,
    stamina: 92,
    stridePhase: 1.4,
    kickSwing: 0,
    gkDiveTimer: 0,
    diveDirY: 0,
    slideTackleTimer: 0,
    knockedDownTimer: 0,
    aerialAction: 'NONE' as const,
    isCarrier: false,
  };

  for (const style of ALL_GOAL_CELEBRATION_STYLES) {
    const pose = evaluatePlayer3DPose(
      {
        ...baseInput,
        goalCelebrationTimer: 1.4,
        isCelebratingTeam: true,
        isGoalScorer: true,
        celebrationStyle: style,
      },
      52,
      34,
      1.25
    );
    assert.ok(Number.isFinite(pose.verticalOffset) && pose.verticalOffset > -0.9 && pose.verticalOffset < 1.5);
    assert.ok(Number.isFinite(pose.torsoPitch));
    assert.ok(Number.isFinite(pose.leftShoulderPitch));
    assert.ok(Number.isFinite(pose.rightShoulderPitch));
  }

  // Bicycle kick should invert torso/pelvis backward and elevate player in mid-air
  const bicyclePose = evaluatePlayer3DPose(
    {
      ...baseInput,
      z: 1.25,
      aerialAction: 'BICYCLE',
    },
    50,
    34,
    2.0
  );
  assert.equal(bicyclePose.actionState, 'BICYCLE_KICK');
  assert.ok(bicyclePose.verticalOffset > 0.5, 'Bicycle kick apex should elevate player airborne');
  assert.ok(bicyclePose.groundPitch < -0.7, 'Bicycle kick apex should arch player backward');

  // Diving header should pitch player horizontally forward
  const divingHeaderPose = evaluatePlayer3DPose(
    {
      ...baseInput,
      z: 0.65,
      aerialAction: 'DIVING_HEADER',
    },
    50,
    34,
    2.0
  );
  assert.equal(divingHeaderPose.actionState, 'DIVING_HEADER');
  assert.ok(divingHeaderPose.groundPitch > 0.5, 'Diving header should pitch body forward');

  // Roulette skill should rotate torso yaw 360 degrees
  const roulettePose = evaluatePlayer3DPose(
    {
      ...baseInput,
      vx: 3.4,
      isCarrier: true,
      skillMoveActive: true,
    },
    51,
    34,
    2.0
  );
  assert.equal(roulettePose.actionState, 'ROULETTE_SKILL');
});

test('Player Editor physical & facial customization resolves BMI, 3D body scale vectors, and 3D GLB head/hair/beard morphs', () => {
  const samplePlayer = {
    id: 'p-edit-test',
    name: 'Cristiano Ronaldo',
    nationality: 'POR',
    age: 29,
    overall2015: 94,
    position: 'LW' as const,
    abilities: {
      pace: 93,
      shooting: 94,
      passing: 83,
      dribbling: 91,
      defending: 38,
      physical: 86,
      vision: 84,
      stamina: 92,
      penalty_taking: 95,
    },
  };

  // Default appearance resolution
  const defaultApp = resolvePlayerAppearance(samplePlayer);
  assert.equal(defaultApp.heightCm, 186);
  assert.equal(defaultApp.preferredFoot, 'BOTH');
  assert.equal(defaultApp.weakFootStars, 5);

  // Customized appearance (tall powerhouse vs agile short winger)
  const customTallPlayer = {
    ...samplePlayer,
    customAppearance: {
      useCustomFace: true,
      heightCm: 202,
      weightKg: 98,
      bodyBuild: 'STOCKY' as const,
      shoulderWidth: 1.16,
      chestMass: 1.18,
      waistWidth: 1.12,
      legMuscle: 1.15,
      skinToneIndex: 5,
      hairStyle: 'MOHAWK' as const,
      hairColorTone: 'PLATINUM' as const,
      facialHair: 'FULL_BEARD' as const,
      jawWidth: 1.15,
      cheekboneWidth: 1.12,
      chinLength: 0.35,
      noseSize: 1.1,
      eyeSize: 1.12,
      mouthExpression: 0.75,
      bootColor: '#38bdf8',
      headband: true,
      gloves: true,
      goalCelebration: 'BACKFLIP_SALTO',
    },
  };

  const resolvedTall = resolvePlayerAppearance(customTallPlayer);
  assert.equal(resolvedTall.heightCm, 202);
  assert.equal(resolvedTall.weightKg, 98);
  assert.equal(resolvedTall.hairStyle, 'MOHAWK');
  assert.equal(resolvedTall.hairColorTone, 'PLATINUM');
  assert.equal(resolvedTall.facialHair, 'FULL_BEARD');
  assert.equal(resolvePlayerBootColor(customTallPlayer), '#38bdf8');

  const bmiTall = computePlayerBmi(resolvedTall.heightCm, resolvedTall.weightKg);
  assert.ok(bmiTall.bmi > 23.5);

  const scaleDefault = computePlayerBody3DScaleVector(samplePlayer);
  const scaleTall = computePlayerBody3DScaleVector(customTallPlayer);
  assert.ok(
    scaleTall.rootScaleY > scaleDefault.rootScaleY,
    '202cm player must have higher 3D vertical scale than 186cm default'
  );
  assert.ok(
    scaleTall.rootScaleX > scaleDefault.rootScaleX,
    'Stocky 98kg player with 1.16x shoulders must have wider 3D lateral scale'
  );

  // Verify 2D portrait cache invalidates when customAppearance changes
  const urlDefault = getPlayerPortraitDataUrl(samplePlayer, '#ef4444', '#ffffff');
  const urlCustom = getPlayerPortraitDataUrl(customTallPlayer, '#ef4444', '#ffffff');
  assert.notEqual(
    urlDefault,
    urlCustom,
    'Customized appearance must produce a distinct 2D portrait data URL'
  );
});

test('3D anti-lag LOD optimizations: sideline rigs skip GLB & shadows, micro facial sub-meshes cull in wide view, and primary silhouette casts shadows', () => {
  // 1. Sideline LOD rig skips GLB upgrade & shadow casting
  const sidelineRig = createArticulatedFootballerRig(
    '#1e293b',
    '#0f172a',
    true,
    undefined,
    true
  );
  assert.equal(sidelineRig.skipGlbUpgrade, true);
  assert.equal(sidelineRig.glbBones, undefined);
  assert.equal(sidelineRig.torso.castShadow, false);
  assert.equal(sidelineRig.headMesh.castShadow, false);

  // 2. Build synthetic GLB template with primary silhouette + micro facial sub-meshes (cornea, eyelashes, teeth)
  const template = new THREE.Group();
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  template.add(hips);
  const spine = new THREE.Bone();
  spine.name = 'Spine';
  hips.add(spine);
  const head = new THREE.Bone();
  head.name = 'Head';
  spine.add(head);
  const leftArm = new THREE.Bone();
  leftArm.name = 'LeftArm';
  spine.add(leftArm);
  const leftForeArm = new THREE.Bone();
  leftForeArm.name = 'LeftForeArm';
  leftArm.add(leftForeArm);
  const rightArm = new THREE.Bone();
  rightArm.name = 'RightArm';
  spine.add(rightArm);
  const rightForeArm = new THREE.Bone();
  rightForeArm.name = 'RightForeArm';
  rightArm.add(rightForeArm);
  const leftUpLeg = new THREE.Bone();
  leftUpLeg.name = 'LeftUpLeg';
  hips.add(leftUpLeg);
  const leftLeg = new THREE.Bone();
  leftLeg.name = 'LeftLeg';
  leftUpLeg.add(leftLeg);
  const rightUpLeg = new THREE.Bone();
  rightUpLeg.name = 'RightUpLeg';
  hips.add(rightUpLeg);
  const rightLeg = new THREE.Bone();
  rightLeg.name = 'RightLeg';
  rightUpLeg.add(rightLeg);

  const outfitTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.5, 0.2),
    new THREE.MeshStandardMaterial()
  );
  outfitTop.name = 'outfit_top';
  template.add(outfitTop);

  const eyelashes = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.02, 0.02),
    new THREE.MeshStandardMaterial()
  );
  eyelashes.name = 'AvatarEyelashes';
  template.add(eyelashes);

  const cornea = new THREE.Mesh(
    new THREE.SphereGeometry(0.015),
    new THREE.MeshStandardMaterial()
  );
  cornea.name = 'AvatarLeftCornea';
  template.add(cornea);

  const avatarHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.12),
    new THREE.MeshStandardMaterial()
  );
  avatarHead.name = 'AvatarHead';
  avatarHead.morphTargetDictionary = { mouthSmileLeft: 0 };
  avatarHead.morphTargetInfluences = [0];
  template.add(avatarHead);

  const pitchRig = createArticulatedFootballerRig('#dc2626', '#ffffff', false);
  const ok = upgradeRigWithAvatarGlb(pitchRig, template);
  assert.equal(ok, true);

  // Micro facial meshes must NOT cast shadows and must be tracked in glbMicroFacialMeshes
  assert.equal(pitchRig.glbMicroFacialMeshes?.length, 2);
  pitchRig.glbMicroFacialMeshes!.forEach((m) => {
    assert.equal(m.castShadow, false);
  });

  // Wide Broadcast sync (updateFacialDetail = false) hides micro facial meshes & skips morph target writes
  pitchRig.smoothLSPitch = -1.8;
  pitchRig.glbMorphMeshes![0].morphTargetInfluences![0] = 0;
  syncGlbSkeletonFromRigState(pitchRig, false);
  assert.ok(
    pitchRig.glbMicroFacialMeshes!.every((m) => m.visible === false),
    'Micro facial sub-meshes must be hidden during wide broadcast view'
  );
  assert.equal(
    pitchRig.glbMorphMeshes![0].morphTargetInfluences![0],
    0,
    '51 ARKit morph target updates should be skipped during wide broadcast view'
  );

  // Close-up sync (updateFacialDetail = true) restores micro facial meshes & updates morph targets
  syncGlbSkeletonFromRigState(pitchRig, true);
  assert.ok(
    pitchRig.glbMicroFacialMeshes!.every((m) => m.visible === true),
    'Micro facial sub-meshes must become visible during close-up view'
  );
  assert.ok(
    pitchRig.glbMorphMeshes![0].morphTargetInfluences![0] > 0.5,
    'Close-up view should animate ARKit facial morph targets'
  );
});

test('Custom Player Studio creates original players, calculates OVR/value, promotes to Starting XI, and merges/removes cleanly without duplicates', () => {
  assert.equal(CUSTOM_PLAYER_ARCHETYPES.length, 7);

  const draft = createDraftCustomPlayer('WONDERKID_ST', {
    id: 'custom_test_garuda_9',
    name: 'Raka Pratama',
    nationality: 'IDN',
    number: 99,
    age: 19,
  });
  assert.equal(draft.isCustomCreated, true);
  assert.equal(draft.name, 'Raka Pratama');
  assert.equal(draft.position, 'ST');
  assert.equal(draft.customAppearance?.useCustomFace, true);
  assert.equal(
    draft.overall2015,
    calculateOverallFromAbilities(draft.position, draft.abilities)
  );

  // Market value curves higher for a 19yo wonderkid than a 34yo veteran with identical OVR
  const youngVal = estimateCustomPlayerValueAndWage(88, 19);
  const vetVal = estimateCustomPlayerValueAndWage(88, 34);
  assert.ok(
    youngVal.marketValueM > vetVal.marketValueM,
    'Younger custom player should have higher market value than veteran at same OVR'
  );

  // Random appearance generator produces valid physical bounds
  const rndApp = generateRandomCustomAppearance('GK');
  assert.equal(rndApp.useCustomFace, true);
  assert.ok((rndApp.heightCm ?? 0) >= 184 && (rndApp.heightCm ?? 0) <= 202);
  assert.equal(rndApp.gloves, true);

  // Upsert & merge into target club with assignAsStarter = true
  const rec1: CustomPlayerRecord = {
    id: draft.id,
    clubId: 'barcelona',
    archetypeId: 'WONDERKID_ST',
    createdAt: 1700000000000,
    assignAsStarter: true,
    player: draft,
  };
  let records = upsertCustomPlayerRecord([], rec1);
  assert.equal(records.length, 1);

  const baseClubs = createInitialClubs2015();
  const mergedOnce = mergeCustomPlayersIntoClubs(baseClubs, records);
  // Idempotency check: re-merging must not duplicate the custom player
  const mergedTwice = mergeCustomPlayersIntoClubs(mergedOnce, records);

  const barca = mergedTwice.find((c) => c.id === 'barcelona')!;
  const copiesInBarca = barca.players.filter((p) => p.id === draft.id);
  assert.equal(copiesInBarca.length, 1, 'Custom player must appear exactly once');
  assert.equal(
    copiesInBarca[0].isStarter,
    true,
    'Custom player with assignAsStarter=true must be promoted into Starting XI'
  );
  assert.equal(
    barca.players.filter((p) => p.isStarter).length,
    11,
    'Club must retain exactly 11 starters after promoting custom player'
  );

  // Move custom player to another club and verify old club loses copy & keeps 11 starters
  const secondClubId = baseClubs[1].id;
  const recMoved: CustomPlayerRecord = {
    ...rec1,
    clubId: secondClubId,
  };
  records = upsertCustomPlayerRecord(records, recMoved);
  assert.equal(records.length, 1);
  const afterMove = mergeCustomPlayersIntoClubs(mergedTwice, records);
  const barcaAfterMove = afterMove.find((c) => c.id === 'barcelona')!;
  const secondClubAfterMove = afterMove.find((c) => c.id === secondClubId)!;
  assert.equal(
    barcaAfterMove.players.some((p) => p.id === draft.id),
    false,
    'Previous club must not retain stale copy after custom player club change'
  );
  assert.equal(
    barcaAfterMove.players.filter((p) => p.isStarter).length,
    11,
    'Previous club must auto-fill vacated Starting XI slot'
  );
  assert.equal(
    secondClubAfterMove.players.some((p) => p.id === draft.id && p.isStarter),
    true,
    'New club must include moved custom player in Starting XI'
  );

  // Delete custom player cleanly
  const afterDeleteRecords = deleteCustomPlayerRecord(records, draft.id);
  assert.equal(afterDeleteRecords.length, 0);
  const afterRemoveClubs = removeCustomPlayerFromClubs(afterMove, draft.id);
  const secondClubAfterDelete = afterRemoveClubs.find((c) => c.id === secondClubId)!;
  assert.equal(
    secondClubAfterDelete.players.some((p) => p.id === draft.id),
    false,
    'Deleted custom player must be removed from club roster'
  );
  assert.equal(
    secondClubAfterDelete.players.filter((p) => p.isStarter).length,
    11,
    'Club must auto-fill Starting XI back to 11 starters after custom player deletion'
  );
});

test('Fluid 3D Biomechanics: smoothstep locomotion has zero stair-step jumps across WALK/JOG/SPRINT thresholds, living Idle breathes/shifts weight, and GLB fingers/thumbs/toes articulate', () => {
  const mkInput = (vx: number) => ({
    id: 'p-fluid',
    team: 'HOME' as const,
    role: 'FWD' as const,
    x: 42,
    y: 34,
    vx,
    vy: 0,
    z: 0,
    vz: 0,
    facingX: 1,
    facingY: 0,
    stamina: 95,
    stridePhase: 1.2,
    kickSwing: 0,
    gkDiveTimer: 0,
    diveDirY: 0,
    slideTackleTimer: 0,
    knockedDownTimer: 0,
    aerialAction: 'NONE' as const,
    isCarrier: false,
  });

  // 1. Verify WALK -> JOG (1.84 -> 1.86) and JOG -> SPRINT (4.34 -> 4.36) are continuous (no sudden joint pop!)
  const walkTop = evaluatePlayer3DPose(mkInput(1.84), 52, 34, 2.0);
  const jogBottom = evaluatePlayer3DPose(mkInput(1.86), 52, 34, 2.0);
  assert.equal(walkTop.actionState, 'WALK');
  assert.equal(jogBottom.actionState, 'JOG');
  assert.ok(
    Math.abs(walkTop.leftHipPitch - jogBottom.leftHipPitch) < 0.02,
    'Hip pitch must transition continuously across WALK -> JOG boundary'
  );
  assert.ok(
    Math.abs(walkTop.leftElbowBend - jogBottom.leftElbowBend) < 0.02,
    'Elbow bend must transition continuously across WALK -> JOG boundary'
  );

  const jogTop = evaluatePlayer3DPose(mkInput(4.34), 52, 34, 2.0);
  const sprintBottom = evaluatePlayer3DPose(mkInput(4.36), 52, 34, 2.0);
  assert.equal(jogTop.actionState, 'JOG');
  assert.equal(sprintBottom.actionState, 'SPRINT');
  assert.ok(
    Math.abs(jogTop.torsoPitch - sprintBottom.torsoPitch) < 0.02,
    'Torso lean must transition continuously across JOG -> SPRINT boundary'
  );
  assert.ok(
    Math.abs(jogTop.leftKneeBend - sprintBottom.leftKneeBend) < 0.02,
    'Knee bend must transition continuously across JOG -> SPRINT boundary'
  );

  // 2. Verify Idle is alive (breathing + gentle weight shift over time, relaxed close arms)
  const idleT0 = evaluatePlayer3DPose(mkInput(0), 52, 34, 0.2);
  const idleT1 = evaluatePlayer3DPose(mkInput(0), 52, 34, 1.8);
  assert.equal(idleT0.actionState, 'IDLE');
  assert.ok(
    Math.abs(idleT0.torsoRoll - idleT1.torsoRoll) > 0.01,
    'Idle stance should gently shift weight over time instead of freezing like a statue'
  );
  assert.ok(
    idleT0.leftShoulderRoll > 0.05 && idleT0.leftShoulderRoll < 0.18,
    'Idle arms should hang naturally close to torso without stiff A-pose'
  );

  // 3. Verify GLB skeleton curls fingers, adducts thumbs inward, and flexes toes during sprint
  const tpl = new THREE.Group();
  const makeBone = (name: string, parent: THREE.Object3D) => {
    const b = new THREE.Bone();
    b.name = name;
    parent.add(b);
    return b;
  };
  const hips = makeBone('Hips', tpl);
  const spine = makeBone('Spine', hips);
  makeBone('Head', spine);
  const lArm = makeBone('LeftArm', spine);
  const lFore = makeBone('LeftForeArm', lArm);
  const lHand = makeBone('LeftHand', lFore);
  const lIdx1 = makeBone('LeftHandIndex1', lHand);
  const lThm1 = makeBone('LeftHandThumb1', lHand);
  const rArm = makeBone('RightArm', spine);
  const rFore = makeBone('RightForeArm', rArm);
  const rHand = makeBone('RightHand', rFore);
  makeBone('RightHandIndex1', rHand);
  makeBone('RightHandThumb1', rHand);
  const lUp = makeBone('LeftUpLeg', hips);
  const lLeg = makeBone('LeftLeg', lUp);
  const lFoot = makeBone('LeftFoot', lLeg);
  const lToe = makeBone('LeftToeBase', lFoot);
  const rUp = makeBone('RightUpLeg', hips);
  const rLeg = makeBone('RightLeg', rUp);
  const rFoot = makeBone('RightFoot', rLeg);
  makeBone('RightToeBase', rFoot);

  const rig = createArticulatedFootballerRig('#1d4ed8', '#ffffff', false);
  assert.equal(upgradeRigWithAvatarGlb(rig, tpl), true);
  rig.smoothSpeed = 5.5;
  rig.smoothLHPitch = 0.65;
  rig.smoothLKnee = 0.45;
  syncGlbSkeletonFromRigState(rig, false);

  assert.ok(rig.glbBones!.leftFingers!.length >= 1);
  assert.ok(rig.glbBones!.leftThumbs!.length >= 1);
  assert.ok(
    rig.glbBones!.leftFingers![0].bone.rotation.x > 0.4,
    'Sprinting fingers should curl into an athletic fist'
  );
  assert.ok(
    rig.glbBones!.leftThumbs![0].bone.rotation.z < -0.2,
    'Left thumb should tuck inward toward the palm instead of sticking outward'
  );
  assert.ok(
    Math.abs(rig.glbBones!.leftToeBase!.bone.rotation.x) > 0.05,
    'Push-off leg toe should flex naturally during stride'
  );
  void lIdx1;
  void lThm1;
  void lToe;
});

