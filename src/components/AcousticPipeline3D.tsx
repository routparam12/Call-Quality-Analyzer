import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  RotateCcw,
} from 'lucide-react';
import type { CallAnalysisRecord, SubagentKey } from '../types/qa';

interface AcousticPipeline3DProps {
  selectedCall: CallAnalysisRecord;
  activeSubagent: SubagentKey;
  onSelectSubagent: (key: SubagentKey) => void;
  isAnalyzing: boolean;
  isDark: boolean;
}

type CameraPreset = 'overview' | 'core' | SubagentKey;

const POD_META: Array<{
  key: SubagentKey;
  label: string;
  shortLabel: string;
  angle: number;
  color: number;
  hex: string;
}> = [
  { key: 'abuse', label: 'Abuse Analysis', shortLabel: 'Abuse', angle: -1.48, color: 0xf05252, hex: '#F05252' },
  { key: 'sentiment', label: 'Sentiment Analysis', shortLabel: 'Sentiment', angle: -0.74, color: 0xf59e0b, hex: '#F59E0B' },
  { key: 'product', label: 'Product Specialist', shortLabel: 'Product', angle: 0.0, color: 0x2aa1a8, hex: '#2AA1A8' },
  { key: 'customerSupporter', label: 'Customer Supporter', shortLabel: 'Customer', angle: 0.74, color: 0x34d399, hex: '#34D399' },
  { key: 'csaSupporter', label: 'CSA Supporter', shortLabel: 'CSA Coach', angle: 1.48, color: 0xd1f470, hex: '#D1F470' },
];

const POD_RADIUS = 4.6;

function podWorldPosition(angle: number): { x: number; z: number } {
  // Amphitheater arc sweeping behind & flanking the central hub (-Z side) so all 5 pods stay unobstructed above the bottom dock
  return {
    x: Math.sin(angle) * POD_RADIUS,
    z: -Math.cos(angle) * (POD_RADIUS * 0.78) - 0.35,
  };
}

function createBrushedMetalMaps(): { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 256;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 1) {
    const shade = 112 + Math.floor(Math.sin(y * 0.7) * 14 + ((y * 37) % 19));
    bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bCtx.fillRect(0, y, size, 1);
  }
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4, 4);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const v = 148 + ((y * 29) % 44);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(0, y, size, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4, 4);

  return { bumpMap, roughnessMap };
}

function createStageGridTexture(isDark: boolean): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isDark ? '#0E1C14' : '#EDF2ED';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = isDark ? 'rgba(209, 244, 112, 0.14)' : 'rgba(3, 54, 61, 0.11)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = isDark ? 'rgba(42, 161, 168, 0.22)' : 'rgba(3, 54, 61, 0.14)';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.26)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getCameraTargets(preset: CameraPreset): { pos: THREE.Vector3; target: THREE.Vector3 } {
  if (preset === 'overview') {
    return { pos: new THREE.Vector3(0, 5.8, 10.6), target: new THREE.Vector3(0, 0.45, -1.0) };
  }
  if (preset === 'core') {
    return { pos: new THREE.Vector3(2.8, 3.2, 4.4), target: new THREE.Vector3(0, 0.95, 0.1) };
  }
  const pod = POD_META.find((p) => p.key === preset);
  if (!pod) {
    return { pos: new THREE.Vector3(0, 5.8, 10.6), target: new THREE.Vector3(0, 0.45, -1.0) };
  }
  const { x: px, z: pz } = podWorldPosition(pod.angle);
  return {
    pos: new THREE.Vector3(px * 1.12, 3.0, pz + 4.3),
    target: new THREE.Vector3(px * 0.92, 0.85, pz),
  };
}

export const AcousticPipeline3D: React.FC<AcousticPipeline3DProps> = ({
  selectedCall,
  activeSubagent,
  onSelectSubagent,
  isAnalyzing,
  isDark,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [explodeLevel, setExplodeLevel] = useState<number>(0);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [hoveredPod, setHoveredPod] = useState<string | null>(null);

  // Refs synced to WebGL loop so React state never tears down renderer
  const stateRef = useRef({
    selectedCall,
    activeSubagent,
    isAnalyzing,
    isDark,
    cameraPreset: 'overview' as CameraPreset,
    explodeTarget: 0,
    transitionActive: false,
    visibleInViewport: true,
    onSelectSubagent,
  });

  stateRef.current.selectedCall = selectedCall;
  stateRef.current.activeSubagent = activeSubagent;
  stateRef.current.isAnalyzing = isAnalyzing;
  stateRef.current.isDark = isDark;
  stateRef.current.explodeTarget = explodeLevel / 100;
  stateRef.current.onSelectSubagent = onSelectSubagent;

  const triggerPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    stateRef.current.cameraPreset = preset;
    stateRef.current.transitionActive = true;
    if (preset !== 'overview' && preset !== 'core') {
      onSelectSubagent(preset);
    }
  };

  // Keyboard shortcut H to collapse/expand bottom control dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Mount Three.js scene once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(mount.clientWidth, 320);
    const height = Math.max(mount.clientHeight, 320);

    const scene = new THREE.Scene();
    const darkBg = new THREE.Color(0x0e1318);
    const lightBg = new THREE.Color(0xedeae1);
    scene.background = stateRef.current.isDark ? darkBg.clone() : lightBg.clone();
    scene.fog = new THREE.FogExp2(stateRef.current.isDark ? 0x0e1318 : 0xedeae1, 0.032);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 5.8, 10.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    // Mandatory Studio PBR RoomEnvironment on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.45, -1.0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4.2;
    controls.maxDistance = 19;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.minPolarAngle = 0.25;
    controls.addEventListener('start', () => {
      stateRef.current.transitionActive = false;
    });

    // Studio 3-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0xaad5e2, 0x1b2b30, 1.25);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff2de, 2.35);
    keyLight.position.set(7, 11, 7);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -9;
    keyLight.shadow.camera.right = 9;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x3bc4cc, 1.35);
    rimLight.position.set(-7, 6, -7);
    scene.add(rimLight);

    const accentPoint = new THREE.PointLight(0xd1f470, 2.8, 16, 2);
    accentPoint.position.set(0, 3.4, 0.4);
    scene.add(accentPoint);

    // Shared procedural textures & materials
    const { bumpMap, roughnessMap } = createBrushedMetalMaps();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    bumpMap.anisotropy = maxAniso;
    roughnessMap.anisotropy = maxAniso;

    const contactShadowTex = createContactShadowTexture();
    const darkFloorTex = createStageGridTexture(true);
    const lightFloorTex = createStageGridTexture(false);
    darkFloorTex.anisotropy = maxAniso;
    lightFloorTex.anisotropy = maxAniso;

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: stateRef.current.isDark ? darkFloorTex : lightFloorTex,
      roughness: 0.78,
      metalness: 0.12,
      bumpMap,
      bumpScale: 0.015,
    });
    const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(28, 64), floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Subtle concentric stage ring decal offset >= 0.02 on Y with polygonOffset
    const stageRingMat = new THREE.MeshStandardMaterial({
      color: 0x1e5c62,
      roughness: 0.4,
      metalness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const stageRing = new THREE.Mesh(new THREE.RingGeometry(POD_RADIUS - 0.08, POD_RADIUS + 0.06, 72), stageRingMat);
    stageRing.rotation.x = -Math.PI / 2;
    stageRing.position.y = 0.022;
    scene.add(stageRing);

    const darkChassisMat = new THREE.MeshStandardMaterial({
      color: 0x161b1f,
      roughness: 0.68,
      metalness: 0.35,
      bumpMap,
      bumpScale: 0.02,
      roughnessMap,
    });

    const brushedTitaniumMat = new THREE.MeshPhysicalMaterial({
      color: 0x9aa9ae,
      roughness: 0.24,
      metalness: 0.88,
      clearcoat: 0.35,
      bumpMap,
      bumpScale: 0.01,
    });

    const pineAnodizedMat = new THREE.MeshStandardMaterial({
      color: 0x17494d,
      roughness: 0.34,
      metalness: 0.68,
    });

    const chartreuseEmissiveMat = new THREE.MeshStandardMaterial({
      color: 0xd1f470,
      emissive: 0x89b327,
      emissiveIntensity: 0.75,
      roughness: 0.22,
      metalness: 0.3,
    });

    const crystalDomeMat = new THREE.MeshPhysicalMaterial({
      color: 0xcfe9ea,
      roughness: 0.08,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.82,
      transparent: true,
      opacity: isSoftwareGl ? 0.32 : 0.92,
      ior: 1.52,
      thickness: 0.8,
      clearcoat: 1.0,
      depthWrite: false,
    });

    // =========================================================================
    // 1. COMPOSITE 9-PART CENTRAL ACOUSTIC INTAKE HUB (bottom-center pivot y=0)
    // =========================================================================
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    // Contact shadow disc grounded at y=0.015
    const coreShadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.55, 40),
      new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.55, depthWrite: false })
    );
    coreShadow.rotation.x = -Math.PI / 2;
    coreShadow.position.y = 0.015;
    coreGroup.add(coreShadow);

    // Part 1: Beveled hexagonal aluminum plinth (ExtrudeGeometry)
    const hexShape = new THREE.Shape();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const x = Math.cos(a) * 1.95;
      const y = Math.sin(a) * 1.95;
      if (i === 0) hexShape.moveTo(x, y);
      else hexShape.lineTo(x, y);
    }
    hexShape.closePath();
    const plinthGeo = new THREE.ExtrudeGeometry(hexShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.09,
      bevelThickness: 0.08,
    });
    plinthGeo.rotateX(-Math.PI / 2);
    plinthGeo.translate(0, 0.08, 0);
    const plinthMesh = new THREE.Mesh(plinthGeo, darkChassisMat);
    plinthMesh.castShadow = true;
    plinthMesh.receiveShadow = true;
    coreGroup.add(plinthMesh);

    // Part 2: Turned stepped resonator turret (LatheGeometry)
    const lathePts = [
      new THREE.Vector2(0.0, 0.36),
      new THREE.Vector2(1.48, 0.36),
      new THREE.Vector2(1.42, 0.52),
      new THREE.Vector2(1.22, 0.58),
      new THREE.Vector2(1.18, 0.86),
      new THREE.Vector2(1.04, 0.94),
      new THREE.Vector2(0.0, 0.94),
    ];
    const turretMesh = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 36), pineAnodizedMat);
    turretMesh.castShadow = true;
    turretMesh.receiveShadow = true;
    coreGroup.add(turretMesh);

    // Part 3: Brushed titanium bezel collar (elevates on explode)
    const bezelCollar = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.065, 16, 48), brushedTitaniumMat);
    bezelCollar.rotation.x = Math.PI / 2;
    bezelCollar.position.y = 0.92;
    coreGroup.add(bezelCollar);

    // Part 4: Chartreuse resonant status ring
    const statusRing = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.032, 12, 48), chartreuseEmissiveMat);
    statusRing.rotation.x = Math.PI / 2;
    statusRing.position.y = 0.97;
    coreGroup.add(statusRing);

    // Part 5: Inner acoustic transducer spindle
    const spindleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.72, 24), brushedTitaniumMat);
    spindleMesh.position.y = 1.28;
    spindleMesh.castShadow = true;
    coreGroup.add(spindleMesh);

    // Part 6: Smoked crystal optical acoustic chamber dome
    const domeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.02, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
      crystalDomeMat
    );
    domeMesh.position.y = 0.96;
    domeMesh.renderOrder = 3;
    coreGroup.add(domeMesh);

    // Part 7: Upper titanium crown ring (elevates highest on explode)
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 14, 36), brushedTitaniumMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.position.y = 1.88;
    coreGroup.add(crownRing);

    // Part 8: 3 radial machined buttress fins
    const finGeo = new THREE.BoxGeometry(0.14, 0.56, 0.65);
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, brushedTitaniumMat);
      fin.position.set(Math.sin(a) * 1.45, 0.62, Math.cos(a) * 1.45);
      fin.rotation.y = a;
      fin.castShadow = true;
      coreGroup.add(fin);
    }

    // Part 9: 36 Instanced Harmonic Audio Waveform Bars around the intake core
    const BAR_COUNT = 36;
    const barGeo = new THREE.BoxGeometry(0.08, 1.0, 0.12);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xd1f470,
      emissive: 0x3b6618,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.65,
    });
    const waveformBars = new THREE.InstancedMesh(barGeo, barMat, BAR_COUNT);
    waveformBars.frustumCulled = false;
    coreGroup.add(waveformBars);

    // =========================================================================
    // 2. FIVE COMPOSITE 6-PART SUBAGENT PODS + CONDUIT TUBES + DATA PULSES
    // =========================================================================
    interface PodHandle {
      key: SubagentKey;
      group: THREE.Group;
      capGroup: THREE.Group;
      beaconMat: THREE.MeshStandardMaterial;
      curve: THREE.CatmullRomCurve3;
      conduitMat: THREE.MeshStandardMaterial;
      basePos: THREE.Vector3;
    }

    const podHandles: PodHandle[] = [];
    const interactables: THREE.Object3D[] = [];

    // Shared geometries for pods
    const podPedestalGeo = new THREE.CylinderGeometry(0.76, 0.92, 0.24, 6);
    const podBodyGeo = new THREE.CylinderGeometry(0.58, 0.68, 0.68, 24);
    const podCollarGeo = new THREE.TorusGeometry(0.62, 0.045, 12, 32);
    const podCoreGeo = new THREE.OctahedronGeometry(0.28, 1);
    const podVisorGeo = new THREE.SphereGeometry(0.56, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const podFinGeo = new THREE.BoxGeometry(0.08, 0.34, 0.52);
    const podProxyGeo = new THREE.BoxGeometry(1.9, 2.2, 1.9);
    const podProxyMat = new THREE.MeshBasicMaterial({ visible: false });

    POD_META.forEach((meta) => {
      const { x: px, z: pz } = podWorldPosition(meta.angle);
      const basePos = new THREE.Vector3(px, 0, pz);

      const podGroup = new THREE.Group();
      podGroup.position.copy(basePos);
      podGroup.lookAt(0, 0, 0.5);
      scene.add(podGroup);

      // Contact shadow grounded at y=0.015
      const pShadow = new THREE.Mesh(
        new THREE.CircleGeometry(1.18, 28),
        new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.48, depthWrite: false })
      );
      pShadow.rotation.x = -Math.PI / 2;
      pShadow.position.y = 0.015;
      podGroup.add(pShadow);

      // Part 1: Hex pedestal base (flush on floor y=0..0.24)
      const ped = new THREE.Mesh(podPedestalGeo, darkChassisMat);
      ped.position.y = 0.12;
      ped.castShadow = true;
      ped.receiveShadow = true;
      podGroup.add(ped);

      // Part 2: Main cylindrical precision chassis
      const body = new THREE.Mesh(podBodyGeo, pineAnodizedMat);
      body.position.y = 0.58;
      body.castShadow = true;
      body.receiveShadow = true;
      podGroup.add(body);

      // Part 3: Brushed titanium metallic collar ring
      const collar = new THREE.Mesh(podCollarGeo, brushedTitaniumMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.92;
      podGroup.add(collar);

      // Sub-assembly that lifts on Exploded View
      const capGroup = new THREE.Group();
      podGroup.add(capGroup);

      // Part 4: Emissive subagent core crystal
      const beaconMat = new THREE.MeshStandardMaterial({
        color: meta.color,
        emissive: meta.color,
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.45,
      });
      const coreCrystal = new THREE.Mesh(podCoreGeo, beaconMat);
      coreCrystal.position.y = 1.18;
      capGroup.add(coreCrystal);

      // Part 5: Optical sensor visor dome
      const visor = new THREE.Mesh(podVisorGeo, crystalDomeMat);
      visor.position.y = 0.93;
      visor.renderOrder = 3;
      capGroup.add(visor);

      // Part 6: Precision antenna crest fin
      const crest = new THREE.Mesh(podFinGeo, brushedTitaniumMat);
      crest.position.set(0, 1.56, -0.08);
      crest.castShadow = true;
      capGroup.add(crest);

      // Invisible simplified raycast hit box (dedicated interactables array)
      const proxy = new THREE.Mesh(podProxyGeo, podProxyMat);
      proxy.position.y = 1.05;
      proxy.userData.subagentKey = meta.key;
      proxy.userData.label = meta.label;
      podGroup.add(proxy);
      interactables.push(proxy);

      // Arched conduit tube from central intake hub to pod
      const dirX = px / Math.hypot(px, pz || 0.001);
      const dirZ = pz / Math.hypot(px, pz || 0.001);
      const start = new THREE.Vector3(dirX * 1.65, 0.52, dirZ * 1.65);
      const mid1 = new THREE.Vector3(px * 0.42, 0.24, pz * 0.42);
      const mid2 = new THREE.Vector3(px * 0.76, 0.24, pz * 0.76);
      const end = new THREE.Vector3(px - dirX * 0.68, 0.52, pz - dirZ * 0.68);
      const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);
      const conduitMat = new THREE.MeshStandardMaterial({
        color: meta.color,
        emissive: meta.color,
        emissiveIntensity: 0.18,
        roughness: 0.35,
        metalness: 0.72,
      });
      const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.045, 10, false), conduitMat);
      scene.add(tubeMesh);

      podHandles.push({
        key: meta.key,
        group: podGroup,
        capGroup,
        beaconMat,
        curve,
        conduitMat,
        basePos,
      });
    });

    // Instanced Data Packets flowing along the 5 conduits (6 packets per conduit = 30 instances)
    const PACKETS_PER_CONDUIT = 6;
    const TOTAL_PACKETS = POD_META.length * PACKETS_PER_CONDUIT;
    const packetGeo = new THREE.SphereGeometry(0.085, 10, 10);
    const packetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xd1f470,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.2,
    });
    const packetInstances = new THREE.InstancedMesh(packetGeo, packetMat, TOTAL_PACKETS);
    packetInstances.frustumCulled = false;
    scene.add(packetInstances);

    const scratchColor = new THREE.Color();
    for (let p = 0; p < POD_META.length; p += 1) {
      scratchColor.setHex(POD_META[p].color);
      for (let k = 0; k < PACKETS_PER_CONDUIT; k += 1) {
        packetInstances.setColorAt(p * PACKETS_PER_CONDUIT + k, scratchColor);
      }
    }
    if (packetInstances.instanceColor) packetInstances.instanceColor.needsUpdate = true;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for pod click & hover (throttled)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastHoverCheck = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 65) return;
      lastHoverCheck = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
        setHoveredPod(String(hits[0].object.userData.label || ''));
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredPod(null);
      }
    };

    const onPointerClick = (ev: PointerEvent) => {
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const key = hits[0].object.userData.subagentKey as SubagentKey;
        if (key) {
          setCameraPreset(key);
          stateRef.current.cameraPreset = key;
          stateRef.current.transitionActive = true;
          stateRef.current.onSelectSubagent(key);
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('click', onPointerClick);

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // ResizeObserver keeps canvas matched to container + immediate redraw so buffer is never left blank
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 280);
        const h = Math.max(entry.contentRect.height, 260);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        controls.update();
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(mount);

    // Pause rendering when scrolled off-screen to preserve CPU/battery
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        stateRef.current.visibleInViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(mount);

    // Pre-allocated scratch math objects (zero per-frame GC)
    const _dummy = new THREE.Object3D();
    const _pos = new THREE.Vector3();
    const _targetPos = new THREE.Vector3();
    const _targetLook = new THREE.Vector3();
    let currentExplode = 0;
    let lastThemeDark = stateRef.current.isDark;
    let disposed = false;
    let frameId = 0;
    const startMs = performance.now();
    let lastMs = startMs;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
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
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;

      if (!stateRef.current.visibleInViewport) {
        frameId = window.setTimeout(tick, 220);
        return;
      }

      // Sync theme background & floor map smoothly
      if (lastThemeDark !== stateRef.current.isDark) {
        lastThemeDark = stateRef.current.isDark;
        const bgCol = lastThemeDark ? darkBg : lightBg;
        scene.background = bgCol.clone();
        scene.fog = new THREE.FogExp2(bgCol.getHex(), 0.032);
        floorMat.map = lastThemeDark ? darkFloorTex : lightFloorTex;
        floorMat.needsUpdate = true;
        hemiLight.intensity = lastThemeDark ? 1.25 : 1.35;
      }

      // Exponentially damped exploded view
      currentExplode = THREE.MathUtils.damp(currentExplode, stateRef.current.explodeTarget, 6.0, dt);
      bezelCollar.position.y = 0.92 + currentExplode * 0.45;
      statusRing.position.y = 0.97 + currentExplode * 0.62;
      domeMesh.position.y = 0.96 + currentExplode * 0.95;
      crownRing.position.y = 1.88 + currentExplode * 1.45;
      spindleMesh.position.y = 1.28 + currentExplode * 0.35;
      spindleMesh.rotation.y = elapsed * 0.45;

      // Update 36 instanced harmonic audio waveform bars from selectedCall.waveform
      const call = stateRef.current.selectedCall;
      const wave = call.waveform;
      const energyBoost = stateRef.current.isAnalyzing ? 1.4 : 1.0;
      for (let i = 0; i < BAR_COUNT; i += 1) {
        const angle = (i / BAR_COUNT) * Math.PI * 2 + elapsed * 0.14;
        const baseAmp = wave[i % wave.length] ?? 0.4;
        const pulse = Math.sin(elapsed * 2.8 + i * 0.45) * 0.14 * energyBoost;
        const h = Math.max(0.16, (baseAmp * 1.05 + pulse) * (1 + currentExplode * 0.25));
        _dummy.position.set(Math.sin(angle) * 1.62, 0.38 + h * 0.5, Math.cos(angle) * 1.62);
        _dummy.rotation.set(0, angle, 0);
        _dummy.scale.set(1, h, 1);
        _dummy.updateMatrix();
        waveformBars.setMatrixAt(i, _dummy.matrix);
      }
      waveformBars.instanceMatrix.needsUpdate = true;

      // Update 5 subagent pods & conduit packets
      const speed = stateRef.current.isAnalyzing ? 0.58 : 0.24;
      podHandles.forEach((pod, pIdx) => {
        const isActive = stateRef.current.activeSubagent === pod.key;
        const targetCapY = currentExplode * 0.85 + (isActive ? 0.16 + Math.sin(elapsed * 2.4) * 0.05 : 0);
        pod.capGroup.position.y = THREE.MathUtils.damp(pod.capGroup.position.y, targetCapY, 6.5, dt);
        pod.capGroup.children[0].rotation.y = elapsed * (isActive ? 1.6 : 0.65);

        // Reflect call-specific signal intensity per subagent
        let signalStrength = 0.55;
        if (pod.key === 'abuse') signalStrength = 0.35 + (call.subagents.abuse.score / 100) * 1.2;
        else if (pod.key === 'sentiment') signalStrength = 0.45 + (Math.abs(call.subagents.sentiment.customerEndScore) / 100) * 0.9;
        else if (pod.key === 'product') signalStrength = 0.35 + (call.subagents.product.accuracyScore / 100) * 0.9;
        else if (pod.key === 'customerSupporter') signalStrength = call.subagents.customerSupporter.churnRisk === 'critical' ? 1.4 : 0.7;
        else if (pod.key === 'csaSupporter') signalStrength = 0.35 + (call.subagents.csaSupporter.empathyScore / 100) * 0.9;

        pod.beaconMat.emissiveIntensity = isActive ? signalStrength * 1.45 : signalStrength * 0.6;
        pod.conduitMat.emissiveIntensity = isActive ? 0.85 : 0.18;

        for (let k = 0; k < PACKETS_PER_CONDUIT; k += 1) {
          const t = (elapsed * speed + k / PACKETS_PER_CONDUIT + pIdx * 0.13) % 1;
          pod.curve.getPointAt(t, _pos);
          const scale = isActive ? 1.25 : 0.78;
          _dummy.position.copy(_pos);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.set(scale, scale, scale);
          _dummy.updateMatrix();
          packetInstances.setMatrixAt(pIdx * PACKETS_PER_CONDUIT + k, _dummy.matrix);
        }
      });
      packetInstances.instanceMatrix.needsUpdate = true;

      // Smooth damped camera preset transitions
      if (stateRef.current.transitionActive) {
        const targets = getCameraTargets(stateRef.current.cameraPreset);
        _targetPos.copy(targets.pos);
        _targetLook.copy(targets.target);
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_targetPos, alpha);
        controls.target.lerp(_targetLook, alpha);
        if (camera.position.distanceTo(_targetPos) < 0.04 && controls.target.distanceTo(_targetLook) < 0.04) {
          stateRef.current.transitionActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('click', onPointerClick);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      envTarget.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      contactShadowTex.dispose();
      darkFloorTex.dispose();
      lightFloorTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activePodMeta = POD_META.find((p) => p.key === activeSubagent) ?? POD_META[0];

  return (
    <div
      ref={containerRef}
      data-testid="acoustic-3d-stage"
      data-active-subagent={activeSubagent}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 w-screen h-screen bg-[#0E1C14]'
          : 'relative w-full h-[500px] lg:h-[560px] rounded-2xl overflow-hidden border border-[#17311E]/12 dark:border-white/10 bg-[#EDF2ED] dark:bg-[#0E1C14]'
      }
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimal Top-Left Context Readout (no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex items-center gap-3">
        <div className="pointer-events-auto rounded-lg px-3.5 py-2 bg-[#FCFBF9]/95 dark:bg-[#111518]/92 border border-[#03363D]/12 dark:border-white/12">
          <div className="text-[11px] font-medium text-[#4F6265] dark:text-[#8E9EA1]">
            3D Acoustic Orchestrator · {selectedCall.id}
          </div>
          <div className="text-sm font-semibold text-[#11191A] dark:text-[#F3F2EC] flex items-center gap-2">
            <span>{hoveredPod || activePodMeta.label}</span>
            <span aria-hidden="true" className="text-[#4F6265] dark:text-[#75868A]">·</span>
            <span className="font-mono text-xs tabular-nums text-[#03363D] dark:text-[#D1F470]">
              QA {selectedCall.csaReview.overallScore}/100
            </span>
          </div>
        </div>
      </div>

      {/* Top-Right Full-Viewport Toggle */}
      <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => triggerPreset('overview')}
          aria-label="Reset 3D camera overview"
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 bg-[#FCFBF9]/95 dark:bg-[#111518]/92 text-[#11191A] dark:text-[#F3F2EC] border border-[#03363D]/12 dark:border-white/12 hover:border-[#03363D]/40 dark:hover:border-[#D1F470]/50 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset View
        </button>
        <button
          type="button"
          onClick={() => setIsFullscreen((v) => !v)}
          aria-label={isFullscreen ? 'Exit full-screen 3D viewport' : 'Expand full-screen 3D viewport'}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 bg-[#03363D] dark:bg-[#D1F470] text-white dark:text-[#0B0E11] hover:opacity-90 transition-opacity"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          {isFullscreen ? 'Exit Stage' : 'Full Stage'}
        </button>
      </div>

      {/* Collapsible Unified Bottom Control Dock (solid/rgba surface, zero backdrop-filter) */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(920px,94%)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show 3D stage controls' : 'Hide 3D stage controls'}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg text-[11px] font-medium whitespace-nowrap bg-[#FCFBF9]/95 dark:bg-[#111518]/95 text-[#384B4E] dark:text-[#A5B4B7] border border-b-0 border-[#03363D]/12 dark:border-white/12 hover:text-[#11191A] dark:hover:text-white transition-colors"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-xl px-4 py-2.5 bg-[#FCFBF9]/96 dark:bg-[#111518]/96 border border-[#03363D]/12 dark:border-white/12 flex flex-wrap items-center justify-between gap-3">
            {/* Camera & Subagent Presets */}
            <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="3D subagent camera focus">
              <button
                type="button"
                role="tab"
                aria-selected={cameraPreset === 'overview'}
                onClick={() => triggerPreset('overview')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  cameraPreset === 'overview'
                    ? 'bg-[#03363D] text-white dark:bg-[#D1F470] dark:text-[#0B0E11]'
                    : 'text-[#425558] dark:text-[#A5B4B7] hover:bg-black/5 dark:hover:bg-white/8'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cameraPreset === 'core'}
                onClick={() => triggerPreset('core')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  cameraPreset === 'core'
                    ? 'bg-[#03363D] text-white dark:bg-[#D1F470] dark:text-[#0B0E11]'
                    : 'text-[#425558] dark:text-[#A5B4B7] hover:bg-black/5 dark:hover:bg-white/8'
                }`}
              >
                Intake Hub
              </button>
              {POD_META.map((pod) => {
                const selected = cameraPreset === pod.key;
                return (
                  <button
                    key={pod.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => triggerPreset(pod.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      selected
                        ? 'bg-[#03363D] text-white dark:bg-[#D1F470] dark:text-[#0B0E11]'
                        : 'text-[#425558] dark:text-[#A5B4B7] hover:bg-black/5 dark:hover:bg-white/8'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: pod.hex }}
                    />
                    {pod.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Exploded View Slider */}
            <div className="flex items-center gap-2.5 shrink-0">
              <label
                htmlFor="explode-3d-slider"
                className="text-xs font-medium text-[#425558] dark:text-[#A5B4B7] whitespace-nowrap"
              >
                Exploded View
              </label>
              <input
                id="explode-3d-slider"
                type="range"
                min={0}
                max={100}
                value={explodeLevel}
                onChange={(e) => setExplodeLevel(Number(e.target.value))}
                className="w-24 accent-[#03363D] dark:accent-[#D1F470] cursor-pointer"
              />
              <span className="font-mono text-xs tabular-nums text-[#11191A] dark:text-[#F3F2EC] w-8 text-right">
                {explodeLevel}%
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
