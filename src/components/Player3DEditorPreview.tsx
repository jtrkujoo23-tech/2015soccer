import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  computePlayerBody3DScaleVector,
  evaluatePlayer3DPose,
  GoalCelebrationStyle,
  resolveClubJerseyPattern,
  resolvePlayerBootColor,
} from '../game/match3dEngine';
import {
  ArticulatedRig,
  applyPlayerTraitsToRig,
  createArticulatedFootballerRig,
  disposeArticulatedRigTextures,
  makeWrappedJerseyTexture,
  syncGlbSkeletonFromRigState,
  syncProceduralPartsFromRigState,
} from '../game/player3dRig';
import {
  computePlayerBmi,
  resolvePlayerAppearance,
  resolvePlayerPortraitTraits,
  serializePlayerAppearanceSig,
} from '../game/playerPortraits';
import { Club, Player } from '../game/types';

export type Editor3DCameraFocus = 'FULL_BODY' | 'HEAD_CLOSEUP';
export type Editor3DPreviewAction =
  | 'IDLE'
  | 'SPRINT'
  | 'POWER_SHOT'
  | 'BICYCLE_KICK'
  | 'CELEBRATION';

interface Player3DEditorPreviewProps {
  player: Player;
  club: Pick<
    Club,
    'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor'
  >;
  isPinned?: boolean;
  onTogglePin?: () => void;
  compactOnMobile?: boolean;
  suggestedCameraFocus?: Editor3DCameraFocus;
  liveBadgeText?: string;
}

export function Player3DEditorPreview({
  player,
  club,
  isPinned = false,
  onTogglePin,
  compactOnMobile = false,
  suggestedCameraFocus,
  liveBadgeText,
}: Player3DEditorPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<ArticulatedRig | null>(null);
  const playerRef = useRef<Player>(player);
  const clubRef = useRef(club);
  playerRef.current = player;
  clubRef.current = club;

  const [cameraFocus, setCameraFocus] = useState<Editor3DCameraFocus>(
    suggestedCameraFocus || 'FULL_BODY'
  );
  const [previewAction, setPreviewAction] =
    useState<Editor3DPreviewAction>('IDLE');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [yawDeg, setYawDeg] = useState<number>(12);
  const [mobileExpanded, setMobileExpanded] = useState<boolean>(false);

  useEffect(() => {
    if (suggestedCameraFocus) {
      setCameraFocus(suggestedCameraFocus);
    }
  }, [suggestedCameraFocus]);

  const cameraFocusRef = useRef<Editor3DCameraFocus>(cameraFocus);
  const previewActionRef = useRef<Editor3DPreviewAction>(previewAction);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const yawDegRef = useRef<number>(yawDeg);
  cameraFocusRef.current = cameraFocus;
  previewActionRef.current = previewAction;
  autoRotateRef.current = autoRotate;
  yawDegRef.current = yawDeg;

  const resolvedApp = resolvePlayerAppearance(player);
  const bmiInfo = computePlayerBmi(resolvedApp.heightCm, resolvedApp.weightKg);

  // Sync player appearance, kit texture, and 3D body proportions onto the live rig whenever props change
  const customSig = serializePlayerAppearanceSig(player.customAppearance);
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;

    const p = playerRef.current;
    const c = clubRef.current;
    const isGk = p.position === 'GK';
    const pri = isGk ? '#eab308' : c.primaryColor || '#1d4ed8';
    const sec = isGk ? '#0f172a' : c.secondaryColor || '#ffffff';
    const pat = isGk ? 'CLASSIC_TRIM' : resolveClubJerseyPattern(c.name);
    const initials = (c.shortName || c.name || 'FC')
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase();

    rig.jerseyMat.color.set(pri);
    rig.shortsMat.color.set(sec);
    rig.accentMat.color.set(sec);
    rig.leftGlove.visible = isGk || Boolean(p.customAppearance?.gloves);
    rig.rightGlove.visible = isGk || Boolean(p.customAppearance?.gloves);

    const traits = resolvePlayerPortraitTraits(p);
    applyPlayerTraitsToRig(
      rig,
      traits,
      resolvePlayerBootColor(p),
      p.customAppearance
    );

    const bodyScale = computePlayerBody3DScaleVector(p);
    rig.root.scale.set(
      bodyScale.rootScaleX,
      bodyScale.rootScaleY,
      bodyScale.rootScaleZ
    );

    const kitSig = `${p.id}:${p.name}:${p.number}:${pri}:${sec}:${pat}`;
    if (rig.assignedKitSig !== kitSig) {
      rig.assignedKitSig = kitSig;
      rig.assignedNumber = p.number;
      rig.assignedName = p.name;
      const oldTex = rig.torsoMat.map;
      rig.torsoMat.map = makeWrappedJerseyTexture(
        p.number || 9,
        p.name,
        pri,
        sec,
        pat,
        initials
      );
      rig.torsoMat.needsUpdate = true;
      oldTex?.dispose();
    }
  }, [
    player.id,
    player.name,
    player.number,
    player.position,
    player.nationality,
    player.age,
    customSig,
    club.id,
    club.name,
    club.shortName,
    club.primaryColor,
    club.secondaryColor,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const isSoftwareGl = /SwiftShader|Software|llvmpipe|Mesa OffScreen/i.test(
      rendererStr
    );

    const initW = Math.max(160, container.clientWidth || 320);
    const initH = Math.max(120, container.clientHeight || 280);
    const dpr = isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio || 1, 1.85);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className =
      'w-full h-full block cursor-grab active:cursor-grabbing touch-pan-y';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Direct pointer drag-to-rotate with silky inertia (touch-pan-y preserves vertical page scrolling on mobile!)
    let isDragging = false;
    let lastPointerX = 0;
    let dragAngularVel = 0;
    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastPointerX = e.clientX;
      dragAngularVel = 0;
      autoRotateRef.current = false;
      setAutoRotate(false);
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture unavailable
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      lastPointerX = e.clientX;
      const deltaDeg = dx * 0.58;
      yawDegRef.current = ((yawDegRef.current + deltaDeg + 540) % 360) - 180;
      dragAngularVel = deltaDeg * 0.85;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      setYawDeg(Math.round(yawDegRef.current));
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07101f);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.72;

    const camera = new THREE.PerspectiveCamera(34, initW / initH, 0.1, 35);
    camera.position.set(0, 1.35, 3.35);
    camera.lookAt(0, 1.0, 0);

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x064e3b, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.9);
    keyLight.position.set(2.6, 4.2, 3.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-2.5, 2.6, -2.8);
    scene.add(rimLight);

    // Circular stadium turf turntable pedestal
    const pedestalGroup = new THREE.Group();
    const turfDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.12, 0.08, 36),
      new THREE.MeshStandardMaterial({
        color: 0x15803d,
        roughness: 0.82,
        metalness: 0.04,
      })
    );
    turfDisc.position.y = -0.04;
    turfDisc.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(turfDisc);

    const ringRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.07, 0.018, 10, 48),
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x059669,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      })
    );
    ringRim.rotation.x = Math.PI / 2;
    ringRim.position.y = 0.002;
    pedestalGroup.add(ringRim);
    scene.add(pedestalGroup);

    // Create live 3D footballer rig
    const p = playerRef.current;
    const c = clubRef.current;
    const isGk = p.position === 'GK';
    const pri = isGk ? '#eab308' : c.primaryColor || '#1d4ed8';
    const sec = isGk ? '#0f172a' : c.secondaryColor || '#ffffff';
    const rig = createArticulatedFootballerRig(pri, sec, false);
    rigRef.current = rig;

    const traits = resolvePlayerPortraitTraits(p);
    applyPlayerTraitsToRig(
      rig,
      traits,
      resolvePlayerBootColor(p),
      p.customAppearance
    );
    const bodyScale = computePlayerBody3DScaleVector(p);
    rig.root.scale.set(
      bodyScale.rootScaleX,
      bodyScale.rootScaleY,
      bodyScale.rootScaleZ
    );
    const pat = isGk ? 'CLASSIC_TRIM' : resolveClubJerseyPattern(c.name);
    const initials = (c.shortName || c.name || 'FC')
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase();
    rig.torsoMat.map?.dispose();
    rig.torsoMat.map = makeWrappedJerseyTexture(
      p.number || 9,
      p.name,
      pri,
      sec,
      pat,
      initials
    );
    rig.torsoMat.needsUpdate = true;
    rig.leftGlove.visible = isGk || Boolean(p.customAppearance?.gloves);
    rig.rightGlove.visible = isGk || Boolean(p.customAppearance?.gloves);
    scene.add(rig.root);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(160, Math.floor(entry.contentRect.width));
        const h = Math.max(120, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(
          isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.85)
        );
        renderer.setSize(w, h, false);
      }
    });
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    const startMs = performance.now();
    let lastMs = startMs;
    let lastAction: Editor3DPreviewAction = previewActionRef.current;
    let actionStartSec = 0;
    let stridePhaseAccum = 0;
    let smoothYawRad = (yawDegRef.current * Math.PI) / 180;
    let currentLookY = 0.92;
    const targetCamPos = new THREE.Vector3(0, 1.15, 3.65);

    const scheduleNextSoftwareFrame = (cb: () => void) => {
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      if (gl2 && typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const status = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (status === gl2.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            frameId = window.setTimeout(cb, 60);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const animate = () => {
      if (disposed) return;

      const nowMs = performance.now();
      const dt = Math.max(0.004, Math.min(0.05, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) * 0.001;

      const curPlayer = playerRef.current;
      const curApp = resolvePlayerAppearance(curPlayer);
      const curScale = computePlayerBody3DScaleVector(curPlayer);

      rig.root.scale.set(
        curScale.rootScaleX,
        curScale.rootScaleY,
        curScale.rootScaleZ
      );

      if (autoRotateRef.current) {
        yawDegRef.current = ((yawDegRef.current + 36 * dt + 540) % 360) - 180;
      } else if (!isDragging && Math.abs(dragAngularVel) > 0.02) {
        yawDegRef.current =
          ((yawDegRef.current + dragAngularVel * 60 * dt + 540) % 360) - 180;
        dragAngularVel *= Math.exp(-6.5 * dt);
      }

      const act = previewActionRef.current;
      if (act !== lastAction) {
        lastAction = act;
        actionStartSec = elapsed;
      }
      const actTime = Math.max(0, elapsed - actionStartSec);

      // Evaluate realistic multi-phase choreography for each preview action
      let speed = 0;
      let kickSwing = 0;
      let celebrateTimer = 0;
      let aerialZ = 0;
      let aerialAction: 'NONE' | 'HEADER' | 'BICYCLE' | 'DIVING_HEADER' =
        'NONE';

      if (act === 'SPRINT') {
        speed = 6.1;
      } else if (act === 'POWER_SHOT') {
        // 2.0s cycle: 0.0–0.75 approach jog -> 0.75–1.55 full windup/whip strike -> 1.55–2.0 balanced recovery
        const cycle = actTime % 2.0;
        if (cycle < 0.72) {
          speed = 2.6;
        } else if (cycle < 1.52) {
          speed = 1.4;
          kickSwing = Math.max(0.06, 1.0 - (cycle - 0.72) / 0.8);
        } else {
          speed = 0.6;
        }
      } else if (act === 'BICYCLE_KICK') {
        // 2.1s cycle: athletic setup -> explosive mid-air overhead bicycle salto -> cushioned landing
        const cycle = actTime % 2.1;
        if (cycle < 0.55) {
          speed = 2.4;
        } else if (cycle < 1.55) {
          const airU = (cycle - 0.55) / 1.0;
          speed = 1.2;
          aerialZ = 0.45 + Math.sin(airU * Math.PI) * 1.15;
          aerialAction = 'BICYCLE';
        } else {
          speed = 0.2;
        }
      } else if (act === 'CELEBRATION') {
        // Continuously advance celebrateTimer (2.45 -> 0.15) so SIUU_JUMP, BACKFLIP_SALTO, ARCHER_BOW & KNEE_SLIDE play their full sequence!
        const celebCycle = actTime % 2.65;
        celebrateTimer = Math.max(0.12, 2.48 - celebCycle * 0.88);
        speed = celebrateTimer > 1.95 ? 5.6 : 1.4;
      }

      if (speed > 0.28) {
        stridePhaseAccum += speed * dt * 2.15;
      }

      const celebStyle = (curApp.goalCelebration ||
        'KNEE_SLIDE') as GoalCelebrationStyle;

      const pose = evaluatePlayer3DPose(
        {
          id: curPlayer.id,
          team: 'HOME',
          role: curPlayer.position === 'GK' ? 'GK' : 'FWD',
          x: 52.5,
          y: 34,
          vx: speed,
          vy: 0,
          z: aerialZ,
          vz: 0,
          facingX: 1,
          facingY: 0,
          stamina: 100,
          stridePhase: stridePhaseAccum,
          kickSwing,
          gkDiveTimer: 0,
          diveDirY: 0,
          slideTackleTimer: 0,
          knockedDownTimer: 0,
          aerialAction,
          isCarrier: false,
          goalCelebrationTimer: celebrateTimer,
          isGoalScorer: act === 'CELEBRATION',
          isCelebratingTeam: act === 'CELEBRATION',
          celebrationStyle: celebStyle,
        },
        56,
        34,
        elapsed
      );

      // Frame-rate independent exponential damping with natural overlapping follow-through (legs brisk, torso/arms fluid)
      const targetYawRad = (yawDegRef.current * Math.PI) / 180;
      const yawDiff = Math.atan2(
        Math.sin(targetYawRad - smoothYawRad),
        Math.cos(targetYawRad - smoothYawRad)
      );
      smoothYawRad += yawDiff * (1 - Math.exp(-14 * dt));

      const targetPelvisY = 0.92 + pose.verticalOffset;
      if (!rig.initialized) {
        rig.initialized = true;
        rig.smoothSpeed = speed;
        rig.smoothYaw = smoothYawRad;
        rig.smoothPelvisY = targetPelvisY;
        rig.smoothGroundPitch = pose.groundPitch;
        rig.smoothGroundRoll = pose.groundRoll;
        rig.smoothTorsoPitch = pose.torsoPitch;
        rig.smoothTorsoRoll = pose.torsoRoll;
        rig.smoothTorsoYawOffset = pose.torsoYawOffset;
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
        const legAlpha = 1 - Math.exp(-15 * dt);
        const armAlpha = 1 - Math.exp(-12.5 * dt);
        const torsoAlpha = 1 - Math.exp(-10.5 * dt);
        const headAlpha = 1 - Math.exp(-11 * dt);

        rig.smoothSpeed += (speed - rig.smoothSpeed) * torsoAlpha;
        rig.smoothYaw = smoothYawRad;
        rig.smoothPelvisY += (targetPelvisY - rig.smoothPelvisY) * legAlpha;
        rig.smoothGroundPitch +=
          (pose.groundPitch - rig.smoothGroundPitch) * torsoAlpha;
        rig.smoothGroundRoll +=
          (pose.groundRoll - rig.smoothGroundRoll) * torsoAlpha;
        rig.smoothTorsoPitch +=
          (pose.torsoPitch - rig.smoothTorsoPitch) * torsoAlpha;
        rig.smoothTorsoRoll +=
          (pose.torsoRoll - rig.smoothTorsoRoll) * torsoAlpha;
        rig.smoothTorsoYawOffset +=
          (pose.torsoYawOffset - rig.smoothTorsoYawOffset) * torsoAlpha;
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

      rig.animPhase = elapsed;

      // Sync both GLB skeleton + ARKit morphs and procedural fallback joints
      if (rig.glbBones) {
        syncGlbSkeletonFromRigState(rig, true);
      } else {
        syncProceduralPartsFromRigState(rig);
      }

      // Smooth frame-rate independent camera transition between FULL_BODY and HEAD_CLOSEUP (tracks jumps/saltos so head & raised arms never clip!)
      const headHeightY = 1.54 * curScale.rootScaleY;
      const airborneLift = Math.max(0, rig.smoothPelvisY - 0.92);
      const isDynamicAerialAct = act === 'CELEBRATION' || act === 'BICYCLE_KICK';
      if (cameraFocusRef.current === 'HEAD_CLOSEUP') {
        targetCamPos.set(0, headHeightY + 0.02 + airborneLift * 0.85, 1.14);
      } else {
        targetCamPos.set(
          0,
          1.15 + airborneLift * 0.65 + (isDynamicAerialAct ? 0.12 : 0),
          3.65 + airborneLift * 1.15 + (isDynamicAerialAct ? 0.45 : 0)
        );
      }
      const targetLookY =
        cameraFocusRef.current === 'HEAD_CLOSEUP'
          ? headHeightY - 0.03 + airborneLift * 0.85
          : 0.92 * curScale.rootScaleY + airborneLift * 0.72 + (isDynamicAerialAct ? 0.1 : 0);

      const camAlpha = 1 - Math.exp(-9.5 * dt);
      camera.position.lerp(targetCamPos, camAlpha);
      currentLookY += (targetLookY - currentLookY) * camAlpha;
      camera.lookAt(0, currentLookY, 0);

      renderer.render(scene, camera);

      if (!disposed) {
        if (isSoftwareGl) {
          scheduleNextSoftwareFrame(animate);
        } else {
          rafId = requestAnimationFrame(animate);
        }
      }
    };

    let rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      if (rigRef.current) {
        disposeArticulatedRigTextures(rigRef.current);
        rigRef.current = null;
      }
      pmrem.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  const viewportHeightClass = compactOnMobile
    ? mobileExpanded
      ? 'h-64 sm:h-72 lg:h-60'
      : 'h-44 sm:h-52 lg:h-60'
    : 'h-56 sm:h-60';

  return (
    <div
      data-testid="player-3d-editor-preview"
      data-pinned={isPinned ? 'true' : 'false'}
      data-camera-focus={cameraFocus}
      className={`rounded-xl bg-[#07101F] border overflow-hidden flex flex-col transition-shadow ${
        isPinned
          ? 'border-emerald-400/35 shadow-[0_12px_28px_rgba(0,0,0,0.7)] lg:border-white/[0.1] lg:shadow-none'
          : 'border-white/[0.1]'
      }`}
    >
      {/* Top Bar: Camera Focus, Pin-to-Scroll & Angle Controls */}
      <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 border-b border-white/[0.08] bg-[#050B15] flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <span className="text-[10px] sm:text-[11px] font-bold text-white uppercase tracking-wider truncate">
            <span className="sm:hidden">3D Live</span>
            <span className="hidden sm:inline">Preview 3D MetaPerson Live</span>
          </span>
          {liveBadgeText && (
            <span className="lg:hidden px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-black font-mono truncate max-w-[125px]">
              {liveBadgeText}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {onTogglePin && (
            <button
              type="button"
              data-testid="preview-3d-pin-toggle"
              aria-pressed={isPinned}
              title={
                isPinned
                  ? 'Layar 3D mengikuti saat scroll (klik untuk lepas)'
                  : 'Aktifkan agar layar 3D mengikuti saat scroll'
              }
              onClick={onTogglePin}
              className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                isPinned
                  ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                  : 'bg-white/[0.06] border border-transparent text-slate-300 hover:text-white'
              }`}
            >
              📌 {isPinned ? 'Ikuti' : 'Bebas'}
            </button>
          )}
          {compactOnMobile && (
            <button
              type="button"
              data-testid="preview-3d-size-toggle"
              aria-label={
                mobileExpanded
                  ? 'Perkecil tinggi layar 3D'
                  : 'Perbesar tinggi layar 3D'
              }
              title={mobileExpanded ? 'Mode Ringkas' : 'Perbesar Layar 3D'}
              onClick={() => setMobileExpanded((v) => !v)}
              className="lg:hidden px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer transition-colors bg-white/[0.06] text-slate-200 hover:text-white"
            >
              {mobileExpanded ? '▾ Kecil' : '▴ Besar'}
            </button>
          )}
          <button
            type="button"
            data-testid="preview-3d-cam-full"
            onClick={() => setCameraFocus('FULL_BODY')}
            className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-colors ${
              cameraFocus === 'FULL_BODY'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-white/[0.06] text-slate-300 hover:text-white'
            }`}
          >
            🧍 <span className="hidden sm:inline">Full Body</span>
            <span className="sm:hidden">Full</span>
          </button>
          <button
            type="button"
            data-testid="preview-3d-cam-head"
            onClick={() => setCameraFocus('HEAD_CLOSEUP')}
            className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-colors ${
              cameraFocus === 'HEAD_CLOSEUP'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-white/[0.06] text-slate-300 hover:text-white'
            }`}
          >
            👤 <span className="hidden sm:inline">Zoom Wajah</span>
            <span className="sm:hidden">Wajah</span>
          </button>
          <button
            type="button"
            data-testid="preview-3d-autorotate"
            onClick={() => setAutoRotate((v) => !v)}
            className={`px-1.5 sm:px-2 py-1 rounded text-[10px] font-bold cursor-pointer transition-colors ${
              autoRotate
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/[0.06] text-slate-300 hover:text-white'
            }`}
          >
            🔄 360°
          </button>
        </div>
      </div>

      {/* 3D WebGL Viewport + Physical Stats Overlay */}
      <div
        className={`relative ${viewportHeightClass} w-full bg-[#07101F] transition-[height] duration-200`}
      >
        <div ref={mountRef} className="w-full h-full" />

        {/* Live Physical Telemetry Overlay (Solid dark surface, no backdrop-filter over WebGL) */}
        <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 bg-[#060C18] border border-white/[0.12] rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 pointer-events-none space-y-0.5">
          <div className="text-[10px] sm:text-[11px] font-black text-white font-mono tabular-nums">
            {resolvedApp.heightCm} cm · {resolvedApp.weightKg} kg
          </div>
          <div className="text-[9px] sm:text-[10px] text-emerald-400 font-semibold font-mono tabular-nums">
            BMI {bmiInfo.bmi} · {resolvedApp.bodyBuild}
          </div>
          <div className="hidden sm:block text-[9px] text-slate-400">
            Kaki:{' '}
            <span className="text-sky-300 font-bold">
              {resolvedApp.preferredFoot === 'BOTH'
                ? 'Keduanya (5★)'
                : resolvedApp.preferredFoot === 'LEFT'
                  ? `Kiri (${resolvedApp.weakFootStars}★)`
                  : `Kanan (${resolvedApp.weakFootStars}★)`}
            </span>{' '}
            · Skill {resolvedApp.skillMovesStars}★
          </div>
        </div>

        {/* Quick Angle Buttons */}
        <div className="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 flex items-center gap-1">
          {[
            { label: 'Depan', deg: 0 },
            { label: 'Samping', deg: 65 },
            { label: 'Punggung', deg: 180 },
          ].map((ang) => (
            <button
              key={ang.label}
              type="button"
              onClick={() => {
                setAutoRotate(false);
                setYawDeg(ang.deg);
                yawDegRef.current = ang.deg;
              }}
              className="px-1.5 sm:px-2 py-0.5 sm:py-1 rounded bg-[#060C18] border border-white/[0.14] text-[9px] sm:text-[10px] font-semibold text-slate-200 hover:text-white hover:border-emerald-400/50 cursor-pointer"
            >
              {ang.label}
            </button>
          ))}
        </div>
      </div>

      {/* Turntable Rotation Slider & Live Animation Test Strip */}
      <div className="p-2 sm:p-2.5 border-t border-white/[0.08] bg-[#050B15] space-y-1.5 sm:space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-semibold text-slate-400 shrink-0">
            Putar 3D:
          </span>
          <input
            type="range"
            min={-180}
            max={180}
            value={Math.round(yawDeg > 180 ? yawDeg - 360 : yawDeg)}
            onChange={(e) => {
              const val = Number(e.target.value);
              setAutoRotate(false);
              setYawDeg(val);
              yawDegRef.current = val;
            }}
            className="flex-1 accent-emerald-400 cursor-pointer h-1.5"
          />
        </div>

        <div className="grid grid-cols-5 gap-1">
          {(
            [
              { id: 'IDLE', label: '🧍 Idle' },
              { id: 'SPRINT', label: '🏃 Sprint' },
              { id: 'POWER_SHOT', label: '🦵 Shot' },
              { id: 'BICYCLE_KICK', label: '🤸 Salto' },
              { id: 'CELEBRATION', label: '🎉 Selebrasi' },
            ] as { id: Editor3DPreviewAction; label: string }[]
          ).map((btn) => (
            <button
              key={btn.id}
              type="button"
              data-testid={`preview-3d-act-${btn.id.toLowerCase()}`}
              onClick={() => setPreviewAction(btn.id)}
              className={`py-1 sm:py-1.5 px-1 rounded-lg text-[9px] sm:text-[10px] font-bold transition-colors cursor-pointer truncate ${
                previewAction === btn.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1] hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
