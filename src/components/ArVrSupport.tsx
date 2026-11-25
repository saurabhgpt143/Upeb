import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  X,
  Camera,
  RotateCcw,
  RefreshCw,
  Lock,
  Unlock,
  Compass,
  Eye,
  EyeOff,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Glasses,
  Scan,
  Maximize2,
  Crosshair,
  Gamepad2,
} from 'lucide-react';
import {
  createEmptyGamepadSnapshot,
  pollGamepadInto,
  GamepadConnectionInfo,
} from '../utils/gamepadController';

export type ViewerMode = '3d' | 'ar' | 'vr';
export type VRWaypointId = 'outside' | 'inside' | 'truss' | 'corner';

export interface ARTransformState {
  scale: number;
  rotationDeg: number;
  elevation: number;
  offsetX: number;
  offsetZ: number;
  locked: boolean;
  showReticle: boolean;
}

export interface VRMoveState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  analogX: number;
  analogY: number;
}

export interface WebXRSupportInfo {
  ar: boolean;
  vr: boolean;
}

export async function detectWebXRSupport(): Promise<WebXRSupportInfo> {
  if (typeof navigator === 'undefined' || !('xr' in navigator) || !(navigator as any).xr) {
    return { ar: false, vr: false };
  }
  const xr = (navigator as any).xr;
  let ar = false;
  let vr = false;
  try {
    ar = Boolean(await xr.isSessionSupported('immersive-ar'));
  } catch {
    ar = false;
  }
  try {
    vr = Boolean(await xr.isSessionSupported('immersive-vr'));
  } catch {
    vr = false;
  }
  return { ar, vr };
}

export async function launchWebXRSession(
  gl: THREE.WebGLRenderer,
  mode: 'immersive-ar' | 'immersive-vr',
  onEnd?: () => void
): Promise<any | null> {
  if (typeof navigator === 'undefined' || !('xr' in navigator) || !(navigator as any).xr) {
    return null;
  }
  const xr = (navigator as any).xr;
  let session: any = null;
  try {
    session = await xr.requestSession(mode, {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hit-test'],
    });
  } catch {
    try {
      session = await xr.requestSession(mode, {
        optionalFeatures: ['local-floor'],
      });
    } catch {
      return null;
    }
  }
  if (!session) return null;

  gl.xr.enabled = true;
  if (mode === 'immersive-ar') {
    gl.setClearColor(0x000000, 0);
  }
  await gl.xr.setSession(session);
  session.addEventListener('end', () => {
    gl.xr.enabled = false;
    onEnd?.();
  });
  return session;
}

export function getVRWaypointPose(
  waypoint: VRWaypointId,
  width: number,
  length: number,
  eaveHeight: number
): { position: [number, number, number]; yaw: number; pitch: number; label: string } {
  const safeW = Math.max(4, width);
  const safeL = Math.max(4, length);
  const safeH = Math.max(3, eaveHeight);

  const lookAtYawPitch = (
    px: number,
    py: number,
    pz: number,
    tx: number,
    ty: number,
    tz: number
  ) => {
    const dx = tx - px;
    const dy = ty - py;
    const dz = tz - pz;
    const horiz = Math.max(0.001, Math.hypot(dx, dz));
    return {
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.max(-Math.PI * 0.45, Math.min(Math.PI * 0.45, Math.atan2(dy, horiz))),
    };
  };

  if (waypoint === 'inside') {
    const pz = Math.max(1.2, safeL * 0.28);
    const py = Math.min(1.72, safeH * 0.45);
    const { yaw, pitch } = lookAtYawPitch(0, py, pz, 0, Math.min(safeH * 0.65, py + 1.0), -safeL * 0.4);
    return { position: [0, py, pz], yaw, pitch, label: 'Inside Floor' };
  }

  if (waypoint === 'truss') {
    const py = Math.max(2.2, safeH * 0.72);
    const pz = -safeL * 0.28;
    const { yaw, pitch } = lookAtYawPitch(0, py, pz, 0, safeH * 0.92, safeL * 0.35);
    return { position: [0, py, pz], yaw, pitch, label: 'Roof Truss' };
  }

  if (waypoint === 'corner') {
    const px = safeW * 0.78 + 4.5;
    const pz = safeL * 0.78 + 4.5;
    const py = 2.1;
    const { yaw, pitch } = lookAtYawPitch(px, py, pz, 0, safeH * 0.52, 0);
    return { position: [px, py, pz], yaw, pitch, label: 'Site Corner' };
  }

  // 'outside' default: eye-level approach in front of the shed
  const pz = safeL / 2 + Math.max(8, safeW * 0.65);
  const py = 1.75;
  const { yaw, pitch } = lookAtYawPitch(0, py, pz, 0, safeH * 0.48, 0);
  return { position: [0, py, pz], yaw, pitch, label: 'Outside Front' };
}

/* ============================================================================
 * 0. 3D MODE HARDWARE JOYSTICK / GAMEPAD CONTROLLER
 * ==========================================================================*/

const _gp3dSnap = createEmptyGamepadSnapshot();
const _gp3dOffset = new THREE.Vector3();
const _gp3dSpherical = new THREE.Spherical();
const _gp3dRight = new THREE.Vector3();
const _gp3dUp = new THREE.Vector3();

export function Gamepad3DController({
  controlsRef,
  isInside,
  onToggleInside,
  onResetView,
}: {
  controlsRef: React.MutableRefObject<any>;
  isInside: boolean;
  onToggleInside: () => void;
  onResetView: () => void;
}) {
  const { camera } = useThree();
  const prevBtnRef = useRef({ a: false, y: false });
  const cbRef = useRef({ onToggleInside, onResetView });
  cbRef.current = { onToggleInside, onResetView };

  useFrame((_, rawDelta) => {
    const gp = pollGamepadInto(_gp3dSnap);
    if (!gp.connected) {
      prevBtnRef.current.a = false;
      prevBtnRef.current.y = false;
      return;
    }

    const controls = controlsRef.current;
    const dt = Math.min(rawDelta, 0.1);

    // Rising-edge button actions
    if (gp.btnA && !prevBtnRef.current.a) {
      cbRef.current.onToggleInside();
    }
    if (gp.btnY && !prevBtnRef.current.y) {
      cbRef.current.onResetView();
    }
    prevBtnRef.current.a = gp.btnA;
    prevBtnRef.current.y = gp.btnY;

    if (!controls || !controls.target) return;

    const orbitYaw = -gp.lx * 1.75 * dt;
    const orbitPitch = -gp.ly * 1.25 * dt;
    const zoomInput = gp.ry + (gp.lt - gp.rt) * 0.9 + ((gp.lb ? 0.65 : 0) - (gp.rb ? 0.65 : 0));
    const panInput = gp.rx;

    if (
      Math.abs(orbitYaw) > 1e-4 ||
      Math.abs(orbitPitch) > 1e-4 ||
      Math.abs(zoomInput) > 1e-4 ||
      Math.abs(panInput) > 1e-4
    ) {
      _gp3dOffset.copy(camera.position).sub(controls.target);
      _gp3dSpherical.setFromVector3(_gp3dOffset);

      _gp3dSpherical.theta += orbitYaw;
      const minPhi = isInside ? 0.08 : 0.08;
      const maxPhi = isInside ? Math.PI - 0.08 : Math.PI / 2 - 0.05;
      _gp3dSpherical.phi = Math.max(minPhi, Math.min(maxPhi, _gp3dSpherical.phi + orbitPitch));

      if (Math.abs(zoomInput) > 1e-4) {
        const minD = controls.minDistance ?? 0.2;
        const maxD = controls.maxDistance ?? 400;
        const factor = Math.exp(zoomInput * 1.4 * dt);
        _gp3dSpherical.radius = Math.max(minD, Math.min(maxD, _gp3dSpherical.radius * factor));
      }

      _gp3dOffset.setFromSpherical(_gp3dSpherical);

      if (Math.abs(panInput) > 1e-4) {
        const panSpeed = Math.max(2, _gp3dSpherical.radius * 0.55) * dt;
        _gp3dRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _gp3dRight.y = 0;
        if (_gp3dRight.lengthSq() > 1e-6) _gp3dRight.normalize();
        controls.target.addScaledVector(_gp3dRight, panInput * panSpeed);
      }

      camera.position.copy(controls.target).add(_gp3dOffset);
      _gp3dUp.set(0, 1, 0);
      camera.up.copy(_gp3dUp);
      camera.lookAt(controls.target);
      controls.update();
    }
  });

  return null;
}

/* ============================================================================
 * 1. AR IN-SCENE CONTROLLER (Transparent WebGL + Shadow Catcher + Floor Guide)
 * ==========================================================================*/

const _gpArSnap = createEmptyGamepadSnapshot();
const _arCamFwd = new THREE.Vector3();
const _arCamRight = new THREE.Vector3();

export function ARSceneController({
  width,
  length,
  eaveHeight,
  arState,
  setArState,
  controlsRef,
  onCapturePhoto,
}: {
  width: number;
  length: number;
  eaveHeight: number;
  arState: ARTransformState;
  setArState: React.Dispatch<React.SetStateAction<ARTransformState>>;
  controlsRef: React.MutableRefObject<any>;
  onCapturePhoto?: () => void;
}) {
  const { gl, scene, camera } = useThree();
  const initializedRef = useRef(false);
  const prevBtnsRef = useRef({ a: false, b: false, x: false, y: false });
  const captureRef = useRef(onCapturePhoto);
  captureRef.current = onCapturePhoto;

  // Hardware joystick support in AR mode
  useFrame((_, rawDelta) => {
    const gp = pollGamepadInto(_gpArSnap, gl.xr?.getSession?.());
    if (!gp.connected) {
      prevBtnsRef.current = { a: false, b: false, x: false, y: false };
      return;
    }

    const dt = Math.min(rawDelta, 0.1);
    const edgeA = gp.btnA && !prevBtnsRef.current.a;
    const edgeB = gp.btnB && !prevBtnsRef.current.b;
    const edgeX = gp.btnX && !prevBtnsRef.current.x;
    const edgeY = gp.btnY && !prevBtnsRef.current.y;
    prevBtnsRef.current = { a: gp.btnA, b: gp.btnB, x: gp.btnX, y: gp.btnY };

    if (edgeX) {
      captureRef.current?.();
    }

    const moveX = gp.lx;
    const moveZ = gp.ly;
    const rotDelta = gp.rx * 75 * dt;
    const scaleDelta = -gp.ry * 0.45 * dt;
    const elevDelta = ((gp.rb ? 1 : 0) - (gp.lb ? 1 : 0) + (gp.rt - gp.lt)) * 1.6 * dt;

    if (
      edgeA ||
      edgeB ||
      edgeY ||
      Math.abs(moveX) > 1e-3 ||
      Math.abs(moveZ) > 1e-3 ||
      Math.abs(rotDelta) > 1e-3 ||
      Math.abs(scaleDelta) > 1e-4 ||
      Math.abs(elevDelta) > 1e-4
    ) {
      _arCamFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _arCamFwd.y = 0;
      if (_arCamFwd.lengthSq() > 1e-6) _arCamFwd.normalize();
      _arCamRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _arCamRight.y = 0;
      if (_arCamRight.lengthSq() > 1e-6) _arCamRight.normalize();

      const moveSpeed = 3.2 * dt;
      const dx = (_arCamRight.x * moveX - _arCamFwd.x * moveZ) * moveSpeed;
      const dz = (_arCamRight.z * moveX - _arCamFwd.z * moveZ) * moveSpeed;

      setArState((prev) => {
        if (edgeY) {
          return {
            scale: 0.25,
            rotationDeg: 0,
            elevation: 0,
            offsetX: 0,
            offsetZ: 0,
            locked: false,
            showReticle: true,
          };
        }
        return {
          ...prev,
          offsetX: Math.max(-15, Math.min(15, prev.offsetX + dx)),
          offsetZ: Math.max(-15, Math.min(15, prev.offsetZ + dz)),
          rotationDeg: (prev.rotationDeg + rotDelta + 360) % 360,
          scale: Math.max(0.04, Math.min(1.2, prev.scale + scaleDelta)),
          elevation: Math.max(-3, Math.min(3, prev.elevation + elevDelta)),
          locked: edgeA ? !prev.locked : prev.locked,
          showReticle: edgeB ? !prev.showReticle : prev.showReticle,
        };
      });
    }
  });

  useEffect(() => {
    const prevBg = scene.background;
    const prevFog = scene.fog;
    scene.background = null;
    scene.fog = null;
    gl.setClearColor(0x000000, 0);

    if (!initializedRef.current) {
      initializedRef.current = true;
      const maxSpan = Math.max(width, length, 8) * Math.max(0.15, arState.scale);
      const dist = Math.max(4.5, maxSpan * 1.65);
      const camH = Math.max(2.0, Math.min(dist * 0.55, eaveHeight * Math.max(0.25, arState.scale) * 2.2));
      camera.position.set(dist * 0.85, camH, dist * 0.95);
      if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
        (camera as THREE.PerspectiveCamera).fov = 50;
        (camera as THREE.PerspectiveCamera).near = 0.02;
        (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
      }
      if (controlsRef.current) {
        controlsRef.current.target.set(0, Math.max(0.3, (eaveHeight * arState.scale) * 0.4), 0);
        controlsRef.current.minDistance = 0.25;
        controlsRef.current.maxDistance = 300;
        controlsRef.current.maxPolarAngle = Math.PI / 2 - 0.02;
        controlsRef.current.update();
      }
    }

    return () => {
      scene.background = prevBg;
      scene.fog = prevFog;
      gl.setClearColor(0x000000, 0);
    };
  }, [gl, scene, camera, controlsRef, width, length, eaveHeight]);

  const reticleRadius = useMemo(() => {
    const halfDiag = Math.hypot(width, length) * 0.52;
    return Math.max(2.5, halfDiag * arState.scale);
  }, [width, length, arState.scale]);

  const bracketLen = reticleRadius * 0.22;
  const bracketThick = Math.max(0.03, reticleRadius * 0.014);
  const footW = Math.max(1.5, width * arState.scale * 0.54);
  const footL = Math.max(1.5, length * arState.scale * 0.54);

  return (
    <group position={[arState.offsetX, arState.elevation, arState.offsetZ]}>
      {/* Transparent AR shadow-catcher plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[reticleRadius * 4.5, reticleRadius * 4.5]} />
        <shadowMaterial transparent opacity={0.34} />
      </mesh>

      {/* Subtle architectural AR placement guide reticle */}
      {arState.showReticle && (
        <group position={[0, 0.015, 0]} rotation={[0, (arState.rotationDeg * Math.PI) / 180, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[reticleRadius * 0.97, reticleRadius, 64]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.68} side={THREE.DoubleSide} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[reticleRadius * 0.14, reticleRadius * 0.16, 32]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.5} side={THREE.DoubleSide} />
          </mesh>

          {/* Four footprint corner alignment brackets */}
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], idx) => (
            <group key={idx} position={[sx * footW, 0.005, sz * footL]}>
              <mesh position={[-sx * (bracketLen / 2), 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[bracketLen, bracketThick]} />
                <meshBasicMaterial color="#0ea5e9" transparent opacity={0.9} side={THREE.DoubleSide} />
              </mesh>
              <mesh position={[0, 0, -sz * (bracketLen / 2)]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[bracketThick, bracketLen]} />
                <meshBasicMaterial color="#0ea5e9" transparent opacity={0.9} side={THREE.DoubleSide} />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}

/* ============================================================================
 * 2. VR 360° ARCHITECTURAL SKY & GROUND ENVIRONMENT
 * ==========================================================================*/

export function VRSceneEnvironment({
  weatherType,
  width,
  length,
}: {
  weatherType: string;
  width: number;
  length: number;
}) {
  const skyMaterial = useMemo(() => {
    const isStorm = weatherType === 'storm';
    const isRain = weatherType === 'rain';
    const topColor = new THREE.Color(isStorm ? '#1e293b' : isRain ? '#475569' : '#38bdf8');
    const horizonColor = new THREE.Color(isStorm ? '#475569' : isRain ? '#94a3b8' : '#e0f2fe');
    const groundColor = new THREE.Color(isStorm ? '#1e293b' : isRain ? '#64748b' : '#cbd5e1');

    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: topColor },
        uHorizon: { value: horizonColor },
        uGround: { value: groundColor },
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
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(uHorizon, uGround, pow(clamp(-h * 3.0, 0.0, 1.0), 0.65));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, [weatherType]);

  useEffect(() => {
    return () => {
      skyMaterial.dispose();
    };
  }, [skyMaterial]);

  const siteSize = Math.max(width, length, 24) * 8;

  return (
    <group>
      <mesh material={skyMaterial} renderOrder={-10}>
        <sphereGeometry args={[280, 32, 20]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, 0]} receiveShadow>
        <planeGeometry args={[siteSize, siteSize]} />
        <meshStandardMaterial color={weatherType === 'storm' ? '#334155' : '#cbd5e1'} roughness={0.92} metalness={0.04} />
      </mesh>
      <gridHelper
        args={[Math.min(240, siteSize * 0.7), 60, '#64748b', '#94a3b8']}
        position={[0, -0.08, 0]}
      />
    </group>
  );
}

/* ============================================================================
 * 3. VR WALKTHROUGH & GYROSCOPE HEAD-TRACKING CONTROLLER
 * ==========================================================================*/

// Pre-allocated scratch math objects (zero GC allocations in useFrame)
const _vrEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _vrForward = new THREE.Vector3();
const _vrRight = new THREE.Vector3();
const _vrMove = new THREE.Vector3();
const _gyroZee = new THREE.Vector3(0, 0, 1);
const _gyroEuler = new THREE.Euler();
const _gyroQ0 = new THREE.Quaternion();
const _gyroQ1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -PI/2 around X
const _gyroDeviceQ = new THREE.Quaternion();
const _gyroYawOffsetQ = new THREE.Quaternion();
const _upAxis = new THREE.Vector3(0, 1, 0);

const _gpVrSnap = createEmptyGamepadSnapshot();

export function VRWalkthroughController({
  waypoint,
  waypointNonce,
  width,
  length,
  eaveHeight,
  gyroEnabled,
  moveStateRef,
  onCycleWaypoint,
  onToggleStereo,
  onRecenter,
  onToggleHud,
}: {
  waypoint: VRWaypointId;
  waypointNonce: number;
  width: number;
  length: number;
  eaveHeight: number;
  gyroEnabled: boolean;
  moveStateRef: React.MutableRefObject<VRMoveState>;
  onCycleWaypoint?: () => void;
  onToggleStereo?: () => void;
  onRecenter?: () => void;
  onToggleHud?: () => void;
}) {
  const { camera, gl } = useThree();
  const yawRef = useRef(0);
  const pitchRef = useRef(0);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const prevGpBtnsRef = useRef({ a: false, b: false, y: false, start: false });
  const actionCbRef = useRef({ onCycleWaypoint, onToggleStereo, onRecenter, onToggleHud });
  actionCbRef.current = { onCycleWaypoint, onToggleStereo, onRecenter, onToggleHud };
  const gyroReadingRef = useRef<{ alpha: number; beta: number; gamma: number; hasData: boolean }>({
    alpha: 0,
    beta: 0,
    gamma: 0,
    hasData: false,
  });
  const gyroBaseAlphaRef = useRef<number | null>(null);

  // Snap to selected VR waypoint
  useEffect(() => {
    const pose = getVRWaypointPose(waypoint, width, length, eaveHeight);
    camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    yawRef.current = pose.yaw;
    pitchRef.current = pose.pitch;
    gyroBaseAlphaRef.current = null;
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      (camera as THREE.PerspectiveCamera).fov = 75;
      (camera as THREE.PerspectiveCamera).near = 0.05;
      (camera as THREE.PerspectiveCamera).far = 600;
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    }
    _vrEuler.set(pitchRef.current, yawRef.current, 0, 'YXZ');
    camera.quaternion.setFromEuler(_vrEuler);
  }, [waypoint, waypointNonce, width, length, eaveHeight, camera]);

  // Pointer/Touch drag to look around 360°
  useEffect(() => {
    const dom = gl.domElement;
    const prevTouchAction = dom.style.touchAction;
    dom.style.touchAction = 'none';

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      draggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      const sensitivity = 0.0042;
      yawRef.current += dx * sensitivity;
      pitchRef.current = Math.max(-1.42, Math.min(1.42, pitchRef.current + dy * sensitivity));
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    return () => {
      dom.style.touchAction = prevTouchAction;
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [gl]);

  // Keyboard WASD / Arrow movement
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      keysRef.current[e.code] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      keysRef.current = {};
    };
  }, []);

  // DeviceOrientation Gyroscope listener
  useEffect(() => {
    if (!gyroEnabled) {
      gyroReadingRef.current.hasData = false;
      gyroBaseAlphaRef.current = null;
      return;
    }

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      if (gyroBaseAlphaRef.current === null) {
        gyroBaseAlphaRef.current = THREE.MathUtils.degToRad(e.alpha);
      }
      gyroReadingRef.current.alpha = THREE.MathUtils.degToRad(e.alpha);
      gyroReadingRef.current.beta = THREE.MathUtils.degToRad(e.beta);
      gyroReadingRef.current.gamma = THREE.MathUtils.degToRad(e.gamma);
      gyroReadingRef.current.hasData = true;
    };

    window.addEventListener('deviceorientation', onOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation, true);
    };
  }, [gyroEnabled]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const gp = pollGamepadInto(_gpVrSnap, gl.xr?.getSession?.());

    // Gamepad rising-edge button bindings (work both in browser VR and WebXR)
    if (gp.connected) {
      if (gp.btnA && !prevGpBtnsRef.current.a) actionCbRef.current.onCycleWaypoint?.();
      if (gp.btnB && !prevGpBtnsRef.current.b) actionCbRef.current.onToggleStereo?.();
      if (gp.btnY && !prevGpBtnsRef.current.y) actionCbRef.current.onRecenter?.();
      if (gp.btnStart && !prevGpBtnsRef.current.start) actionCbRef.current.onToggleHud?.();
      prevGpBtnsRef.current = { a: gp.btnA, b: gp.btnB, y: gp.btnY, start: gp.btnStart };
    } else {
      prevGpBtnsRef.current = { a: false, b: false, y: false, start: false };
    }

    if (gl.xr.isPresenting) return;

    // 1. Apply hardware joystick smooth 360° look-around (Right stick, or LB/RB yaw on single-stick VR remotes)
    if (gp.connected) {
      const lookYawSpeed = 1.95;
      const lookPitchSpeed = 1.35;
      if (Math.abs(gp.rx) > 1e-3) {
        yawRef.current -= gp.rx * lookYawSpeed * dt;
      }
      if (Math.abs(gp.ry) > 1e-3) {
        pitchRef.current = Math.max(-1.42, Math.min(1.42, pitchRef.current - gp.ry * lookPitchSpeed * dt));
      }
      if (!gp.hasRightStick && (gp.lb || gp.rb)) {
        yawRef.current += ((gp.lb ? 1 : 0) - (gp.rb ? 1 : 0)) * 1.65 * dt;
      }
    }

    // 2. Apply look orientation (Gyroscope or Drag + Joystick)
    if (gyroEnabled && gyroReadingRef.current.hasData) {
      const { alpha, beta, gamma } = gyroReadingRef.current;
      const orientAngle =
        typeof window !== 'undefined' && window.screen?.orientation?.angle
          ? THREE.MathUtils.degToRad(window.screen.orientation.angle)
          : 0;
      const relAlpha = alpha - (gyroBaseAlphaRef.current ?? 0);
      _gyroEuler.set(beta, relAlpha, -gamma, 'YXZ');
      _gyroDeviceQ.setFromEuler(_gyroEuler);
      _gyroDeviceQ.multiply(_gyroQ1);
      _gyroQ0.setFromAxisAngle(_gyroZee, -orientAngle);
      _gyroDeviceQ.multiply(_gyroQ0);

      _gyroYawOffsetQ.setFromAxisAngle(_upAxis, yawRef.current);
      camera.quaternion.copy(_gyroYawOffsetQ).multiply(_gyroDeviceQ);
    } else {
      _vrEuler.set(pitchRef.current, yawRef.current, 0, 'YXZ');
      camera.quaternion.setFromEuler(_vrEuler);
    }

    // 3. Apply walkthrough movement (Keyboard + Virtual Analog Joystick + Hardware Joystick/Gamepad)
    const keys = keysRef.current;
    const pad = moveStateRef.current;
    const keyFwd =
      (keys['KeyW'] || keys['ArrowUp'] || pad.forward ? 1 : 0) -
      (keys['KeyS'] || keys['ArrowDown'] || pad.backward ? 1 : 0);
    const keyStrafe =
      (keys['KeyD'] || keys['ArrowRight'] || pad.right ? 1 : 0) -
      (keys['KeyA'] || keys['ArrowLeft'] || pad.left ? 1 : 0);
    const keyVert = (keys['KeyE'] || keys['PageUp'] || pad.up ? 1 : 0) - (keys['KeyQ'] || keys['PageDown'] || pad.down ? 1 : 0);

    const gpFwd = gp.connected ? -gp.ly : 0;
    const gpStrafe = gp.connected ? gp.lx : 0;
    const gpVert =
      gp.connected && gp.hasRightStick ? (gp.rb ? 1 : 0) - (gp.lb ? 1 : 0) : 0;

    const fwd = Math.max(-1, Math.min(1, keyFwd + pad.analogY + gpFwd));
    const strafe = Math.max(-1, Math.min(1, keyStrafe + pad.analogX + gpStrafe));
    const vert = Math.max(-1, Math.min(1, keyVert + gpVert));

    if (Math.abs(fwd) > 1e-3 || Math.abs(strafe) > 1e-3 || Math.abs(vert) > 1e-3) {
      const sprint =
        keys['ShiftLeft'] || keys['ShiftRight'] || (gp.connected && gp.rt > 0.35);
      const speed = (sprint ? 9.5 : 4.8) * dt;
      _vrForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      _vrForward.y = 0;
      if (_vrForward.lengthSq() > 1e-6) _vrForward.normalize();

      _vrRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _vrRight.y = 0;
      if (_vrRight.lengthSq() > 1e-6) _vrRight.normalize();

      _vrMove.set(0, 0, 0);
      _vrMove.addScaledVector(_vrForward, fwd * speed);
      _vrMove.addScaledVector(_vrRight, strafe * speed);
      _vrMove.y += vert * speed * 0.7;

      camera.position.add(_vrMove);
      // Keep viewer above ground and within reasonable architectural radius
      const maxRadius = Math.max(width, length, 20) * 3.5;
      camera.position.x = Math.max(-maxRadius, Math.min(maxRadius, camera.position.x));
      camera.position.z = Math.max(-maxRadius, Math.min(maxRadius, camera.position.z));
      camera.position.y = Math.max(0.65, Math.min(eaveHeight * 2.8 + 8, camera.position.y));
    }
  });

  return null;
}

/* ============================================================================
 * 4. STEREOSCOPIC GOOGLE CARDBOARD SPLIT-SCREEN RENDERER
 * ==========================================================================*/

const _stereoSize = new THREE.Vector2();

export function StereoVRRenderer({
  enabled,
  ipdMm,
}: {
  enabled: boolean;
  ipdMm: number;
}) {
  const { gl } = useThree();
  const stereoCamRef = useRef<THREE.StereoCamera | null>(null);
  if (!stereoCamRef.current) {
    stereoCamRef.current = new THREE.StereoCamera();
  }

  useEffect(() => {
    return () => {
      gl.getSize(_stereoSize);
      gl.setScissorTest(false);
      gl.setViewport(0, 0, _stereoSize.x, _stereoSize.y);
    };
  }, [gl]);

  useFrame(({ gl: renderer, scene, camera }) => {
    if (!enabled || renderer.xr.isPresenting) return;
    const stereo = stereoCamRef.current!;
    stereo.eyeSep = ipdMm / 1000;

    renderer.getSize(_stereoSize);
    const w = _stereoSize.x;
    const h = _stereoSize.y;
    if (w <= 0 || h <= 0) return;

    const halfW = Math.floor(w / 2);

    // Update stereo camera with half-width aspect so eyes are undistorted
    const persp = camera as THREE.PerspectiveCamera;
    const prevAspect = persp.aspect;
    persp.aspect = Math.max(0.1, halfW / h);
    persp.updateProjectionMatrix();
    persp.updateMatrixWorld();

    stereo.aspect = 0.5;
    stereo.update(persp);

    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setScissorTest(true);

    // Left Eye
    renderer.setScissor(0, 0, halfW, h);
    renderer.setViewport(0, 0, halfW, h);
    renderer.clear();
    renderer.render(scene, stereo.cameraL);

    // Right Eye
    renderer.setScissor(halfW, 0, w - halfW, h);
    renderer.setViewport(halfW, 0, w - halfW, h);
    renderer.clear();
    renderer.render(scene, stereo.cameraR);

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    renderer.autoClear = prevAutoClear;

    persp.aspect = prevAspect;
    persp.updateProjectionMatrix();
  }, 1);

  return null;
}

/* ============================================================================
 * 5. AR LIVE CAMERA BACKDROP (With Graceful Studio Site Grid Fallback)
 * ==========================================================================*/

export function ARCameraBackdrop({
  facingMode,
  videoRef,
  retryNonce,
  onStatusChange,
}: {
  facingMode: 'environment' | 'user';
  videoRef: React.MutableRefObject<HTMLVideoElement | null>;
  retryNonce: number;
  onStatusChange: (status: 'loading' | 'live' | 'fallback', message?: string) => void;
}) {
  const [status, setStatus] = useState<'loading' | 'live' | 'fallback'>('loading');
  const [fallbackMsg, setFallbackMsg] = useState<string>('');
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;

    const startCamera = async () => {
      setStatus('loading');
      onStatusChangeRef.current('loading');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (!active) return;
        const msg = 'Live camera API unavailable on this device — showing AR Site Grid preview.';
        setFallbackMsg(msg);
        setStatus('fallback');
        onStatusChangeRef.current('fallback', msg);
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        // Retry with generic camera constraint (desktop webcams often reject facingMode)
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch (err: any) {
          if (!active) return;
          const msg =
            err?.name === 'NotAllowedError'
              ? 'Camera permission denied — showing AR Site Grid preview.'
              : 'No live camera detected — showing AR Site Grid preview.';
          setFallbackMsg(msg);
          setStatus('fallback');
          onStatusChangeRef.current('fallback', msg);
          return;
        }
      }

      if (!active) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      const video = videoRef.current;
      if (video && stream) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Autoplay might settle on metadata load
        }
        if (active) {
          setStatus('live');
          onStatusChangeRef.current('live');
        }
      }
    };

    startCamera();

    return () => {
      active = false;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [facingMode, retryNonce, videoRef]);

  return (
    <div className="absolute inset-0 z-0 overflow-hidden bg-slate-950 pointer-events-none select-none">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          status === 'live' ? 'opacity-100' : 'opacity-0'
        } ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
      />

      {status !== 'live' && (
        <div
          className="absolute inset-0 flex flex-col justify-end"
          style={{
            background:
              'linear-gradient(180deg, #0f172a 0%, #1e293b 42%, #334155 52%, #1e293b 100%)',
          }}
        >
          {/* Subtle architectural site perspective grid fallback */}
          <svg
            className="w-full h-[52%] opacity-35"
            viewBox="0 0 1200 500"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="arGridFade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.05" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.45" />
              </linearGradient>
            </defs>
            {[0, 0.12, 0.26, 0.42, 0.62, 0.82, 1].map((t, i) => (
              <line
                key={`h_${i}`}
                x1="0"
                y1={t * 500}
                x2="1200"
                y2={t * 500}
                stroke="url(#arGridFade)"
                strokeWidth="1.2"
              />
            ))}
            {Array.from({ length: 17 }).map((_, i) => {
              const xTop = 600 + (i - 8) * 32;
              const xBot = 600 + (i - 8) * 145;
              return (
                <line
                  key={`v_${i}`}
                  x1={xTop}
                  y1="0"
                  x2={xBot}
                  y2="500"
                  stroke="url(#arGridFade)"
                  strokeWidth="1.2"
                />
              );
            })}
          </svg>
          {status === 'fallback' && fallbackMsg && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 bg-slate-900/90 border border-slate-700 text-slate-200 text-[11px] font-medium px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
              {fallbackMsg}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 6. AR HUD OVERLAY (Clean, Minimal, Unobstructed Viewport)
 * ==========================================================================*/

export function ArOverlayHud({
  specsSummary,
  arState,
  setArState,
  cameraStatus,
  facingMode,
  onFlipCamera,
  onRetryCamera,
  xrArSupported,
  xrActive,
  onLaunchWebXRAr,
  onCaptureArPhoto,
  gamepadInfo,
  onExit,
}: {
  specsSummary: string;
  arState: ARTransformState;
  setArState: React.Dispatch<React.SetStateAction<ARTransformState>>;
  cameraStatus: 'loading' | 'live' | 'fallback';
  facingMode: 'environment' | 'user';
  onFlipCamera: () => void;
  onRetryCamera: () => void;
  xrArSupported: boolean;
  xrActive: boolean;
  onLaunchWebXRAr: () => void;
  onCaptureArPhoto: () => void;
  gamepadInfo?: GamepadConnectionInfo;
  onExit: () => void;
}) {
  const [controlsOpen, setControlsOpen] = useState(false);

  const applyPreset = (scale: number) => {
    setArState((prev) => ({ ...prev, scale }));
  };

  const resetPlacement = () => {
    setArState({
      scale: 0.25,
      rotationDeg: 0,
      elevation: 0,
      offsetX: 0,
      offsetZ: 0,
      locked: false,
      showReticle: true,
    });
  };

  return (
    <>
      {/* Top Bar */}
      <div className="absolute top-3 inset-x-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 bg-slate-900/92 text-white border border-slate-700/80 rounded-lg px-3 py-1.5 shadow-lg pointer-events-auto">
          <Scan className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="leading-tight">
            <div className="text-xs font-bold tracking-tight">AR Site View</div>
            <div className="text-[10px] text-slate-300">{specsSummary}</div>
          </div>
          <span
            className={`ml-1 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
              cameraStatus === 'live'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            }`}
          >
            {cameraStatus === 'live' ? 'Live Camera' : cameraStatus === 'loading' ? 'Starting...' : 'Site Grid'}
          </span>
          {gamepadInfo?.connected && (
            <span
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/40"
              title={`Controller connected: ${gamepadInfo.name}`}
            >
              <Gamepad2 className="w-3 h-3" />
              <span className="hidden sm:inline">Joystick</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          {cameraStatus === 'fallback' && (
            <button
              type="button"
              onClick={onRetryCamera}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/92 hover:bg-slate-800 text-slate-100 border border-slate-700 text-xs font-medium shadow-lg transition-colors"
              title="Retry live camera access"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Enable Camera</span>
            </button>
          )}
          {cameraStatus === 'live' && (
            <button
              type="button"
              onClick={onFlipCamera}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/92 hover:bg-slate-800 text-slate-100 border border-slate-700 text-xs font-medium shadow-lg transition-colors"
              title={`Switch to ${facingMode === 'environment' ? 'front' : 'rear'} camera`}
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">{facingMode === 'environment' ? 'Rear Cam' : 'Front Cam'}</span>
            </button>
          )}
          {xrArSupported && !xrActive && (
            <button
              type="button"
              onClick={onLaunchWebXRAr}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white border border-sky-400/50 text-xs font-semibold shadow-lg transition-colors"
              title="Start Native WebXR AR Session"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>WebXR AR</span>
            </button>
          )}
          <button
            type="button"
            onClick={onCaptureArPhoto}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/40 text-xs font-semibold shadow-lg transition-colors"
            title="Capture AR Photo Snapshot"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AR Photo</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/40 text-xs font-semibold shadow-lg transition-colors"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit AR</span>
          </button>
        </div>
      </div>

      {/* Bottom Placement & Scale Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-xl pointer-events-auto">
        <div className="bg-slate-900/92 text-white border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden">
          {/* Expanded Fine Controls Drawer */}
          {controlsOpen && (
            <div className="px-3.5 pt-3 pb-2.5 border-b border-slate-700/80 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Scale</span>
                    <span className="font-mono text-sky-300">{Math.round(arState.scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.04}
                    max={1.2}
                    step={0.01}
                    value={arState.scale}
                    onChange={(e) => setArState((p) => ({ ...p, scale: Number(e.target.value) }))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Rotate Building</span>
                    <span className="font-mono text-sky-300">{Math.round(arState.rotationDeg)}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    step={1}
                    value={arState.rotationDeg}
                    onChange={(e) => setArState((p) => ({ ...p, rotationDeg: Number(e.target.value) }))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Floor Elevation</span>
                    <span className="font-mono text-sky-300">{arState.elevation.toFixed(1)}m</span>
                  </div>
                  <input
                    type="range"
                    min={-3}
                    max={3}
                    step={0.1}
                    value={arState.elevation}
                    onChange={(e) => setArState((p) => ({ ...p, elevation: Number(e.target.value) }))}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setArState((p) => ({ ...p, showReticle: !p.showReticle }))}
                    className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
                      arState.showReticle
                        ? 'bg-sky-600/30 border-sky-400/60 text-sky-200'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                    Floor Guide
                  </button>
                  <button
                    type="button"
                    onClick={resetPlacement}
                    className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>
                <span className="text-[10px] text-slate-400">
                  Drag to orbit • Pinch/scroll to zoom
                </span>
              </div>
            </div>
          )}

          {/* Compact Primary AR Row */}
          <div className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              {[
                { label: '1:25 Tabletop', val: 0.1 },
                { label: '1:10 Site', val: 0.25 },
                { label: '1:1 Full', val: 1.0 },
              ].map((preset) => {
                const active = Math.abs(arState.scale - preset.val) < 0.03;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset.val)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      active
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setArState((p) => ({ ...p, locked: !p.locked }))}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  arState.locked
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                }`}
                title={arState.locked ? 'Unlock camera orbit' : 'Lock placement'}
              >
                {arState.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                <span>{arState.locked ? 'Locked' : 'Lock'}</span>
              </button>
              <button
                type="button"
                onClick={() => setControlsOpen((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 transition-colors"
              >
                <SlidersHorizontal className="w-3 h-3 text-sky-400" />
                <span>Adjust</span>
                {controlsOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

/* ============================================================================
 * 7. ON-SCREEN VIRTUAL ANALOG THUMBSTICK (Smooth Touch/Pointer 360° Walk)
 * ==========================================================================*/

function VirtualThumbstick({
  moveStateRef,
}: {
  moveStateRef: React.MutableRefObject<VRMoveState>;
}) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const maxRadius = 20;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnob({ x: dx, y: dy, active: true });
    moveStateRef.current.analogX = dx / maxRadius;
    moveStateRef.current.analogY = -dy / maxRadius;
  };

  const releaseStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    moveStateRef.current.analogX = 0;
    moveStateRef.current.analogY = 0;
  };

  return (
    <div
      ref={padRef}
      role="slider"
      aria-label="Virtual Analog Joystick"
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={Math.round(knob.y)}
      title="Drag thumbstick to walk 360° (also supports Bluetooth / USB joysticks & WASD)"
      onPointerDown={(e) => {
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        releaseStick();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        releaseStick();
      }}
      style={{ touchAction: 'none' }}
      className="relative w-14 h-14 rounded-full bg-slate-800/95 border border-slate-600/90 flex items-center justify-center select-none cursor-grab active:cursor-grabbing shrink-0 shadow-inner"
    >
      <ArrowUp className="w-2.5 h-2.5 text-slate-500 absolute top-1" />
      <ArrowDown className="w-2.5 h-2.5 text-slate-500 absolute bottom-1" />
      <ArrowLeft className="w-2.5 h-2.5 text-slate-500 absolute left-1" />
      <ArrowRight className="w-2.5 h-2.5 text-slate-500 absolute right-1" />
      <div
        className={`w-6 h-6 rounded-full border shadow-md transition-colors ${
          knob.active
            ? 'bg-indigo-500 border-indigo-300'
            : 'bg-slate-600 border-slate-400'
        }`}
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
      />
    </div>
  );
}

/* ============================================================================
 * 8. VR HUD OVERLAY (360° Walkthrough + Cardboard Stereo + Joystick + WebXR)
 * ==========================================================================*/

export function VrOverlayHud({
  specsSummary,
  waypoint,
  onSelectWaypoint,
  vrStereo,
  onToggleStereo,
  ipdMm,
  setIpdMm,
  gyroEnabled,
  gyroMessage,
  onToggleGyro,
  xrVrSupported,
  xrActive,
  onLaunchWebXRVr,
  moveStateRef,
  hudHidden,
  setHudHidden,
  gamepadInfo,
  onExit,
}: {
  specsSummary: string;
  waypoint: VRWaypointId;
  onSelectWaypoint: (wp: VRWaypointId) => void;
  vrStereo: boolean;
  onToggleStereo: () => void;
  ipdMm: number;
  setIpdMm: React.Dispatch<React.SetStateAction<number>>;
  gyroEnabled: boolean;
  gyroMessage: string | null;
  onToggleGyro: () => void;
  xrVrSupported: boolean;
  xrActive: boolean;
  onLaunchWebXRVr: () => void;
  moveStateRef: React.MutableRefObject<VRMoveState>;
  hudHidden: boolean;
  setHudHidden: React.Dispatch<React.SetStateAction<boolean>>;
  gamepadInfo?: GamepadConnectionInfo;
  onExit: () => void;
}) {
  return (
    <>
      {/* Stereoscopic Cardboard Optical Center Divider */}
      {vrStereo && (
        <div className="absolute inset-0 z-20 pointer-events-none select-none">
          <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-[2px] bg-black/85" />
          <div className="absolute top-1/2 left-1/4 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border border-white/30" />
          <div className="absolute top-1/2 left-3/4 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full border border-white/30" />
        </div>
      )}

      {/* Minimal Restore Button when HUD is hidden (ideal inside Cardboard headset) */}
      {hudHidden ? (
        <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            onClick={() => setHudHidden(false)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white border border-slate-700 text-xs font-medium shadow"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Controls</span>
          </button>
          <button
            type="button"
            onClick={onExit}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold shadow"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit VR</span>
          </button>
        </div>
      ) : (
        <>
          {/* Top Bar */}
          <div className="absolute top-3 inset-x-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-2 bg-slate-900/92 text-white border border-slate-700/80 rounded-lg px-3 py-1.5 shadow-lg pointer-events-auto">
              <Glasses className="w-4 h-4 text-indigo-400 shrink-0" />
              <div className="leading-tight">
                <div className="text-xs font-bold tracking-tight">VR 360° Immersion</div>
                <div className="text-[10px] text-slate-300">{specsSummary}</div>
              </div>
              {gamepadInfo?.connected && (
                <span
                  className="ml-1 inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  title={`Joystick connected: ${gamepadInfo.name} — Left stick walks, Right stick looks, A cycles views, B toggles Stereo`}
                >
                  <Gamepad2 className="w-3 h-3" />
                  <span className="hidden sm:inline">Joystick Ready</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={onToggleStereo}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold shadow-lg transition-colors ${
                  vrStereo
                    ? 'bg-indigo-600 border-indigo-400/60 text-white'
                    : 'bg-slate-900/92 border-slate-700 text-slate-100 hover:bg-slate-800'
                }`}
                title="Toggle Side-by-Side Stereoscopic VR (Google Cardboard)"
              >
                <Glasses className="w-3.5 h-3.5" />
                <span>{vrStereo ? 'Cardboard 3D: ON' : 'Cardboard 3D'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleGyro}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold shadow-lg transition-colors ${
                  gyroEnabled
                    ? 'bg-emerald-600 border-emerald-400/60 text-white'
                    : 'bg-slate-900/92 border-slate-700 text-slate-100 hover:bg-slate-800'
                }`}
                title="Toggle Mobile Gyroscope Head Tracking"
              >
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{gyroEnabled ? 'Gyro: ON' : 'Gyroscope'}</span>
              </button>

              {xrVrSupported && !xrActive && (
                <button
                  type="button"
                  onClick={onLaunchWebXRVr}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white border border-violet-400/60 text-xs font-semibold shadow-lg transition-colors"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>VR Headset</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setHudHidden(true)}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-900/92 hover:bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium shadow-lg transition-colors"
                title="Hide VR HUD for unobstructed Cardboard viewing"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onExit}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white border border-rose-400/40 text-xs font-semibold shadow-lg transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Exit VR</span>
              </button>
            </div>
          </div>

          {gyroMessage && (
            <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-slate-900/92 border border-slate-700 text-slate-200 text-[11px] font-medium px-3 py-1.5 rounded-lg shadow-lg pointer-events-none">
              {gyroMessage}
            </div>
          )}

          {/* Bottom Walkthrough & Waypoint Dock */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] max-w-2xl pointer-events-auto">
            <div className="bg-slate-900/92 text-white border border-slate-700/80 rounded-xl px-3 py-2 shadow-2xl flex flex-wrap items-center justify-between gap-2">
              {/* Waypoint Teleports */}
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'outside', label: 'Outside' },
                    { id: 'inside', label: 'Inside Floor' },
                    { id: 'truss', label: 'Roof Truss' },
                    { id: 'corner', label: 'Corner' },
                  ] as const
                ).map((wp) => (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => onSelectWaypoint(wp.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      waypoint === wp.id
                        ? 'bg-indigo-500 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {wp.label}
                  </button>
                ))}
              </div>

              {/* Compact Analog Joystick + IPD */}
              <div className="flex items-center gap-2.5">
                {vrStereo && (
                  <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-md px-1.5 py-0.5 text-[10px]">
                    <span className="text-slate-400">IPD</span>
                    <button
                      type="button"
                      onClick={() => setIpdMm((v) => Math.max(54, v - 2))}
                      className="px-1 text-slate-200 hover:text-white font-bold"
                    >
                      −
                    </button>
                    <span className="font-mono text-indigo-300 w-7 text-center">{ipdMm}</span>
                    <button
                      type="button"
                      onClick={() => setIpdMm((v) => Math.min(76, v + 2))}
                      className="px-1 text-slate-200 hover:text-white font-bold"
                    >
                      +
                    </button>
                  </div>
                )}

                <VirtualThumbstick moveStateRef={moveStateRef} />

                <span className="hidden md:inline text-[10px] text-slate-400">
                  {gamepadInfo?.connected
                    ? 'L-Stick Walk • R-Stick Look • A View • B 3D'
                    : 'Drag to look 360° • Stick / WASD to walk'}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
