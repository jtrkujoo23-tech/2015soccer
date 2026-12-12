import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  loadMatch3DPreferences,
  resolveEffective3DPixelRatio,
} from '../game/match3dEngine';
import {
  createArticulatedFootballerRig,
  disposeArticulatedRigTextures,
  makeWrappedJerseyTexture,
  syncGlbSkeletonFromRigState,
} from '../game/player3dRig';

interface TitleStadium3DProps {
  primaryColor: string;
  secondaryColor: string;
}

export function TitleStadium3D({
  primaryColor,
  secondaryColor,
}: TitleStadium3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const colorsRef = useRef({ primaryColor, secondaryColor });
  colorsRef.current = { primaryColor, secondaryColor };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let frameId = 0;
    let onPointerMove: ((e: PointerEvent) => void) | null = null;
    let onResize: (() => void) | null = null;
    let disposed = false;
    let starPlayerRig: ReturnType<typeof createArticulatedFootballerRig> | null =
      null;

    try {
      const isSoftwareGl = (() => {
        try {
          const testCanvas = document.createElement('canvas');
          const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param) || '');
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070d19);
      scene.fog = new THREE.FogExp2(0x070d19, 0.045);

      const width = container.clientWidth || window.innerWidth || 1280;
      const height = container.clientHeight || window.innerHeight || 720;

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 3.2, 8.2);
      camera.lookAt(-1.2, 0.8, 0);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      const prefRes = loadMatch3DPreferences().resolution3D || 'HIGH';
      renderer.setPixelRatio(
        resolveEffective3DPixelRatio(
          prefRes,
          window.devicePixelRatio || 1,
          isSoftwareGl
        )
      );
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.appendChild(renderer.domElement);

      try {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        scene.environment = pmremGenerator.fromScene(
          new RoomEnvironment(),
          0.04
        ).texture;
        pmremGenerator.dispose();
      } catch {
        // Environment lighting optional when PMREM isn't supported
      }

      // Lighting rig: Warm directional key light + Cool HemisphereLight fill
      const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x09111e, 0.85);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff3d1, 2.4);
      keyLight.position.set(5, 8, 6);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 25;
      const d = 6;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x10b981, 1.4);
      rimLight.position.set(-6, 5, -4);
      scene.add(rimLight);

      // Procedural turf bump/albedo CanvasTexture
      const pitchCanvas = document.createElement('canvas');
      pitchCanvas.width = 512;
      pitchCanvas.height = 512;
      const pCtx = pitchCanvas.getContext('2d');
      if (pCtx) {
        for (let i = 0; i < 16; i++) {
          pCtx.fillStyle = i % 2 === 0 ? '#0d4a29' : '#0f5932';
          pCtx.fillRect(i * 32, 0, 32, 512);
        }
        pCtx.strokeStyle = 'rgba(255,255,255,0.55)';
        pCtx.lineWidth = 4;
        pCtx.strokeRect(24, 24, 464, 464);
        pCtx.beginPath();
        pCtx.arc(256, 256, 72, 0, Math.PI * 2);
        pCtx.stroke();
      }
      const pitchTex = new THREE.CanvasTexture(pitchCanvas);
      pitchTex.colorSpace = THREE.SRGBColorSpace;
      pitchTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    // Stage Group positioned on the right side so left 40% is clean negative space for Title UI
    const showcaseGroup = new THREE.Group();
    showcaseGroup.position.set(1.55, -0.85, 0);
    scene.add(showcaseGroup);

    // 1. Stadium Pitch Pedestal Base
    const baseGeo = new THREE.CylinderGeometry(2.6, 2.85, 0.32, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.65,
      metalness: 0.25,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = 0.16;
    baseMesh.receiveShadow = true;
    showcaseGroup.add(baseMesh);

    // 2. Turf Top Disc (offset >= 0.02 on Y to prevent Z-fighting)
    const turfGeo = new THREE.CylinderGeometry(2.42, 2.42, 0.06, 48);
    const turfMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      color: 0xffffff,
      roughness: 0.8,
      metalness: 0.05,
    });
    const turfMesh = new THREE.Mesh(turfGeo, turfMat);
    turfMesh.position.y = 0.35;
    turfMesh.receiveShadow = true;
    showcaseGroup.add(turfMesh);

    // 3. Soft Contact Shadow under Trophy Pedestal
    const shadowGeo = new THREE.CircleGeometry(1.35, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.395;
    showcaseGroup.add(shadowDisc);

    // 4. Composite 9-Part UEFA Champions League Trophy & Tactical Rings
    const trophyGroup = new THREE.Group();
    trophyGroup.position.set(-0.68, 0.38, -0.35);
    trophyGroup.scale.setScalar(0.88);
    showcaseGroup.add(trophyGroup);

    // 4B. Star 3D MetaPerson Footballer (model.glb) Standing on Front Pedestal + Proportional 0.135m Match Ball at Boots
    const createdRig = createArticulatedFootballerRig(
      colorsRef.current.primaryColor,
      colorsRef.current.secondaryColor,
      false
    );
    starPlayerRig = createdRig;
    createdRig.assignedNumber = 10;
    createdRig.captainBand.visible = true;
    createdRig.root.position.set(0.55, 0.38, 0.65);
    createdRig.root.scale.setScalar(1.48);
    showcaseGroup.add(createdRig.root);

    const showcaseBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.135 * 1.48, 22, 22),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.25,
        metalness: 0.1,
      })
    );
    showcaseBall.position.set(0.76, 0.38 + 0.135 * 1.48, 1.04);
    showcaseBall.castShadow = true;
    showcaseGroup.add(showcaseBall);

    let appliedPrimary = colorsRef.current.primaryColor;
    let appliedSecondary = colorsRef.current.secondaryColor;

    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.14,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.88,
      roughness: 0.22,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.4,
      roughness: 0.55,
    });
    const clubRibbonMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorsRef.current.primaryColor),
      metalness: 0.35,
      roughness: 0.4,
    });

    // Part A: Obsidian Plinth
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.92, 0.42, 32),
      obsidianMat
    );
    plinth.position.y = 0.21;
    plinth.castShadow = true;
    trophyGroup.add(plinth);

    // Part B: Gold Championship Collar
    const goldCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.045, 16, 48),
      goldMat
    );
    goldCollar.rotation.x = Math.PI / 2;
    goldCollar.position.y = 0.42;
    trophyGroup.add(goldCollar);

    // Part C: LatheGeometry Trophy Cup Body
    const lathePoints = [
      new THREE.Vector2(0.01, 0.42),
      new THREE.Vector2(0.55, 0.44),
      new THREE.Vector2(0.38, 0.85),
      new THREE.Vector2(0.44, 1.35),
      new THREE.Vector2(0.72, 2.05),
      new THREE.Vector2(0.78, 2.35),
      new THREE.Vector2(0.68, 2.38),
      new THREE.Vector2(0.52, 1.75),
    ];
    const cupGeo = new THREE.LatheGeometry(lathePoints, 40);
    const cupMesh = new THREE.Mesh(cupGeo, silverMat);
    cupMesh.castShadow = true;
    trophyGroup.add(cupMesh);

    // Part D & E: Iconic "Big Ears" Curved Handles (TubeGeometry)
    const createEarCurve = (side: number) =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.46, 1.25, 0),
        new THREE.Vector3(side * 1.05, 1.55, 0),
        new THREE.Vector3(side * 1.12, 2.25, 0),
        new THREE.Vector3(side * 0.72, 2.28, 0),
      ]);

    const leftEar = new THREE.Mesh(
      new THREE.TubeGeometry(createEarCurve(-1), 28, 0.075, 12, false),
      silverMat
    );
    const rightEar = new THREE.Mesh(
      new THREE.TubeGeometry(createEarCurve(1), 28, 0.075, 12, false),
      silverMat
    );
    leftEar.castShadow = true;
    rightEar.castShadow = true;
    trophyGroup.add(leftEar, rightEar);

    // Part F: Club Ribbon Ring
    const ribbonRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.05, 16, 40),
      clubRibbonMat
    );
    ribbonRing.rotation.x = Math.PI / 2;
    ribbonRing.position.y = 1.92;
    trophyGroup.add(ribbonRing);

    // Part G: Floating Star Ball Crown inside Cup
    const starBallGroup = new THREE.Group();
    starBallGroup.position.y = 2.68;
    const ballCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.34, 1),
      goldMat
    );
    const ballWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.355, 1),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      })
    );
    starBallGroup.add(ballCore, ballWire);
    trophyGroup.add(starBallGroup);

    // Part H: Instanced Stadium Floodlight Pillars around Pitch Perimeter (>20 lights/nodes)
    const nodeCount = 24;
    const nodeGeo = new THREE.BoxGeometry(0.08, 0.18, 0.08);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x10b981,
      emissiveIntensity: 0.7,
      roughness: 0.2,
    });
    const perimeterNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummyMat = new THREE.Matrix4();
    const dummyPos = new THREE.Vector3();
    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2;
      dummyPos.set(Math.cos(angle) * 2.28, 0.45, Math.sin(angle) * 2.28);
      dummyMat.makeTranslation(dummyPos.x, dummyPos.y, dummyPos.z);
      perimeterNodes.setMatrixAt(i, dummyMat);
    }
    perimeterNodes.computeBoundingSphere();
    showcaseGroup.add(perimeterNodes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

      let targetRotY = 0;
      let targetRotX = 0;
      onPointerMove = (e: PointerEvent) => {
        const nx = (e.clientX / (window.innerWidth || 1280)) * 2 - 1;
        const ny = (e.clientY / (window.innerHeight || 720)) * 2 - 1;
        targetRotY = nx * 0.45;
        targetRotX = ny * 0.18;
      };
      window.addEventListener('pointermove', onPointerMove);

      onResize = () => {
        if (!container || !renderer) return;
        const w = container.clientWidth || window.innerWidth || 1280;
        const h = container.clientHeight || window.innerHeight || 720;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      let lastTime = performance.now();

      const afterDraw = (cb: () => void) => {
        if (disposed || !renderer) return;
        const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE!, 0);
        gl.flush?.();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter?.(sync, gl.SYNC_STATUS!);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync?.(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed || !renderer) return;
        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        clubRibbonMat.color.set(colorsRef.current.primaryColor);
        if (
          appliedPrimary !== colorsRef.current.primaryColor ||
          appliedSecondary !== colorsRef.current.secondaryColor
        ) {
          appliedPrimary = colorsRef.current.primaryColor;
          appliedSecondary = colorsRef.current.secondaryColor;
          createdRig.jerseyMat.color.set(appliedPrimary);
          createdRig.shortsMat.color.set(appliedSecondary);
          createdRig.accentMat.color.set(appliedSecondary);
          const oldMap = createdRig.torsoMat.map;
          createdRig.torsoMat.map = makeWrappedJerseyTexture(
            10,
            'CAPTAIN',
            appliedPrimary,
            appliedSecondary,
            'CLASSIC_TRIM',
            'FC'
          );
          createdRig.torsoMat.needsUpdate = true;
          oldMap?.dispose();
        }

        // Animate 3D MetaPerson star footballer breathing, periodic ball juggle tap & captain wave
        createdRig.animPhase += dt * 2.2;
        const t = now * 0.001;
        const cyclePhase = t % 8.0;
        const isJuggleTap = cyclePhase > 5.2 && cyclePhase < 6.8;
        const tapWave = isJuggleTap
          ? Math.max(0, Math.sin(((cyclePhase - 5.2) / 1.6) * Math.PI * 2))
          : 0;

        createdRig.smoothPelvisY = 0.92 + Math.sin(t * 2.1) * 0.008;
        createdRig.smoothYaw = -0.18 + Math.sin(t * 0.7) * 0.12;
        createdRig.smoothTorsoPitch = 0.03 + Math.sin(t * 2.1) * 0.015;
        createdRig.smoothHeadYaw = Math.sin(t * 0.9) * 0.14;
        createdRig.smoothHeadPitch = isJuggleTap
          ? 0.22
          : 0.04 + Math.cos(t * 1.1) * 0.04;
        createdRig.smoothLSPitch = -0.16 + Math.sin(t * 1.8) * 0.06;
        createdRig.smoothLSRoll = 0.14;
        createdRig.smoothLElbow = -0.35;
        createdRig.smoothRSPitch = -0.12 + Math.cos(t * 1.8) * 0.06;
        createdRig.smoothRSRoll = -0.14;
        createdRig.smoothRElbow = -0.32;
        createdRig.smoothLHPitch = -0.05;
        createdRig.smoothLHRoll = 0.05;
        createdRig.smoothLKnee = 0.08;
        createdRig.smoothRHPitch = isJuggleTap ? -0.58 * tapWave : 0.04;
        createdRig.smoothRHRoll = -0.05;
        createdRig.smoothRKnee = isJuggleTap ? 0.65 * tapWave : 0.05;
        syncGlbSkeletonFromRigState(createdRig);

        showcaseBall.position.y =
          0.38 + 0.135 * 1.48 + tapWave * 0.28;
        showcaseBall.rotation.x += dt * (isJuggleTap ? 4.5 : 0.4);

        trophyGroup.rotation.y += dt * 0.45;
        starBallGroup.rotation.y -= dt * 0.9;
        starBallGroup.position.y = 2.68 + Math.sin(now * 0.0025) * 0.06;

        showcaseGroup.rotation.y = THREE.MathUtils.damp(
          showcaseGroup.rotation.y,
          targetRotY,
          4,
          dt
        );
        showcaseGroup.rotation.x = THREE.MathUtils.damp(
          showcaseGroup.rotation.x,
          targetRotX,
          4,
          dt
        );

        renderer.render(scene, camera);
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      tick();
    } catch {
      // Fallback safely to CSS radial stadium backdrop when WebGL is unavailable
    }

    return () => {
      disposed = true;
      if (onPointerMove) {
        window.removeEventListener('pointermove', onPointerMove);
      }
      if (onResize) {
        window.removeEventListener('resize', onResize);
      }
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (starPlayerRig) {
        disposeArticulatedRigTextures(starPlayerRig);
      }
      if (renderer) {
        try {
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
        } catch {
          // ignore disposal errors
        }
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      data-testid="title-3d-showcase"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}
