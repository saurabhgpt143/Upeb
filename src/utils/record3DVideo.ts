import * as THREE from 'three';

export interface Record3DVideoOptions {
  targetObject?: THREE.Object3D | null;
  target: THREE.Vector3;
  radius: number;
  elevationY: number;
  durationMs?: number;
  fps?: number;
  filenameBase?: string;
  watermarkText?: string;
  centerWatermarkText?: string;
  centerWatermarkSubtitle?: string;
  includeWatermark?: boolean;
  titleBadge?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface Recorded3DVideoResult {
  blob: Blob;
  filename: string;
  mimeType: string;
}

function pickSupportedVideoMimeType(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.');
  }
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.640028', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

/**
 * Smooth C1-continuous turntable easing: gentle ease-in over the first 8%,
 * steady deliberate constant angular velocity across the middle 84%, and gentle
 * ease-out over the final 8% so the full 360° loop feels calm and architectural.
 */
function smoothTurntableProgress(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  const ramp = 0.08;
  const v = 1 / (1 - ramp);
  if (clamped < ramp) {
    const u = clamped / ramp;
    return 0.5 * v * ramp * u * u;
  }
  if (clamped > 1 - ramp) {
    const u = (1 - clamped) / ramp;
    return 1 - 0.5 * v * ramp * u * u;
  }
  return 0.5 * v * ramp + v * (clamped - ramp);
}

/**
 * Renders a high-definition 16:9 full-view 360° turntable showcase video of the
 * complete 3D PEB structure at a smooth, deliberate pace, compositing a clean
 * spec badge, translucent "UNIVERSE" watermark, and corner branding onto each frame.
 */
export async function record360TurntableVideo(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  controls: { target?: THREE.Vector3; enabled?: boolean; update?: () => void } | null,
  options: Record3DVideoOptions
): Promise<Recorded3DVideoResult> {
  const { mimeType, ext } = pickSupportedVideoMimeType();
  const durationMs = options.durationMs ?? 14000;
  const fps = options.fps ?? 30;

  // Render crisp 16:9 HD frames (1920x1080 Full HD on desktop, 1280x720 HD on compact/mobile GPUs)
  const isCompactViewport = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 768;
  const outW = isCompactViewport ? 1280 : 1920;
  const outH = isCompactViewport ? 720 : 1080;
  const videoBitsPerSecond = isCompactViewport ? 8_000_000 : 12_000_000;

  const compCanvas = document.createElement('canvas');
  compCanvas.width = outW;
  compCanvas.height = outH;
  const ctx = compCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D compositor for video recording.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Snapshot original WebGL renderer, camera, and OrbitControls state for lossless restoration
  const origPixelRatio = gl.getPixelRatio();
  const origRendererSize = new THREE.Vector2();
  gl.getSize(origRendererSize);
  const origCamPos = camera.position.clone();
  const origCamQuat = camera.quaternion.clone();
  const origTarget = controls?.target ? controls.target.clone() : null;
  const origEnabled = controls?.enabled ?? true;

  const perspCam = camera instanceof THREE.PerspectiveCamera ? camera : null;
  const origAspect = perspCam ? perspCam.aspect : outW / outH;
  const origFar = perspCam ? perspCam.far : 2000;

  // Compute exact world-space bounding box & sphere of the entire 3D structure so the whole
  // building stays 100% visible in full view at every angle of the 360° orbit.
  const target = options.target.clone();
  let boundingRadius = Math.max(4, options.radius * 0.55);
  let structHeight = Math.max(4, options.elevationY * 0.6);

  if (options.targetObject) {
    options.targetObject.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(options.targetObject);
    if (!box.isEmpty()) {
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      box.getCenter(center);
      box.getSize(size);
      box.getBoundingSphere(sphere);
      if (isFinite(sphere.radius) && sphere.radius > 0.5) {
        target.copy(center);
        boundingRadius = sphere.radius;
        structHeight = Math.max(2, size.y);
      }
    }
  }

  // Solve exact camera distance fitting the full bounding sphere across BOTH vertical & horizontal FOV
  const outAspect = outW / outH;
  const vFovRad = THREE.MathUtils.degToRad(perspCam ? perspCam.fov : 45);
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * outAspect);
  const halfLimitingFov = Math.min(vFovRad, hFovRad) / 2;
  const fullViewDist = (boundingRadius / Math.max(0.15, Math.sin(halfLimitingFov))) * 1.24;

  // Classic 21° architectural 3/4 elevation pitch & front-right hero starting angle
  const pitchRad = THREE.MathUtils.degToRad(21);
  const orbitRadius = fullViewDist * Math.cos(pitchRad);
  const orbitY = Math.max(target.y + fullViewDist * Math.sin(pitchRad), structHeight * 0.72, 2.5);
  const startAzimuth = Math.PI * 0.22;

  // Temporarily configure crisp HD offscreen buffer (updateStyle = false keeps on-screen layout untouched)
  gl.setPixelRatio(1);
  gl.setSize(outW, outH, false);
  if (perspCam) {
    perspCam.aspect = outAspect;
    perspCam.far = Math.max(origFar, fullViewDist * 6);
    perspCam.updateProjectionMatrix();
  }
  if (controls) {
    controls.enabled = false;
  }

  const srcCanvas = gl.domElement;

  const drawCompositeFrame = (progress: number) => {
    gl.render(scene, camera);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(srcCanvas, 0, 0, outW, outH);

    const showWatermark = options.includeWatermark !== false;

    // Translucent diagonal "UNIVERSE" brand watermark across the frame
    const centerMark = showWatermark ? (options.centerWatermarkText ?? 'UNIVERSE') : '';
    const centerSub = showWatermark ? (options.centerWatermarkSubtitle ?? 'STRENGTHENING THE UNIVERSE') : '';
    if (showWatermark && centerMark) {
      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      ctx.rotate(-0.32); // Subtle -18° diagonal architectural watermark
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const mainSize = Math.max(54, Math.round(outH * 0.105));
      ctx.font = `800 ${mainSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.lineWidth = Math.max(2, Math.round(outH * 0.003));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.13)';
      ctx.strokeText(centerMark, 0, 0);
      ctx.fillText(centerMark, 0, 0);

      if (centerSub) {
        const subSize = Math.max(14, Math.round(outH * 0.022));
        ctx.font = `700 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.strokeText(centerSub, 0, mainSize * 0.56);
        ctx.fillText(centerSub, 0, mainSize * 0.56);
      }
      ctx.restore();
    }

    // Subtle top-left architectural spec badge
    ctx.textAlign = 'left';
    if (options.titleBadge) {
      const fontSize = Math.max(15, Math.round(outH * 0.022));
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const padX = Math.round(fontSize * 0.9);
      const padY = Math.round(fontSize * 0.52);
      const tw = ctx.measureText(options.titleBadge).width;
      const boxW = tw + padX * 2;
      const boxH = fontSize + padY * 2;
      const margin = Math.round(outH * 0.024);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
      ctx.beginPath();
      ctx.roundRect(margin, margin, boxW, boxH, 10);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'middle';
      ctx.fillText(options.titleBadge, margin + padX, margin + boxH / 2 + 0.5);
    }

    // Crisp bottom-right Universe branding badge
    if (showWatermark) {
      const watermark = options.watermarkText || 'UNIVERSE  •  UPEB by M.G. INDUSTRIES  •  9752556113';
      const wmSize = Math.max(14, Math.round(outH * 0.021));
      ctx.font = `700 ${wmSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      const wmW = ctx.measureText(watermark).width;
      const wmPadX = Math.round(wmSize * 0.85);
      const wmPadY = Math.round(wmSize * 0.48);
      const wmBoxW = wmW + wmPadX * 2;
      const wmBoxH = wmSize + wmPadY * 2;
      const margin = Math.round(outH * 0.024);
      const wmX = outW - wmBoxW - margin;
      const wmY = outH - wmBoxH - margin;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.roundRect(wmX, wmY, wmBoxW, wmBoxH, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'middle';
      ctx.fillText(watermark, wmX + wmPadX, wmY + wmBoxH / 2 + 0.5);
    }

    // Hairline 360° progress bar at bottom edge
    ctx.fillStyle = 'rgba(37, 99, 235, 0.85)';
    ctx.fillRect(0, outH - 4, Math.round(outW * Math.min(1, Math.max(0, progress))), 4);
  };

  const stream = compCanvas.captureStream(fps);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond,
  });

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  const restoreState = () => {
    gl.setPixelRatio(origPixelRatio);
    gl.setSize(origRendererSize.x, origRendererSize.y, false);
    if (perspCam) {
      perspCam.aspect = origAspect;
      perspCam.far = origFar;
      perspCam.updateProjectionMatrix();
    }
    camera.position.copy(origCamPos);
    camera.quaternion.copy(origCamQuat);
    camera.updateMatrixWorld();
    if (controls) {
      if (origTarget && controls.target) {
        controls.target.copy(origTarget);
      }
      controls.enabled = origEnabled;
      controls.update?.();
    }
    gl.render(scene, camera);
    stream.getTracks().forEach((t) => t.stop());
  };

  return new Promise<Recorded3DVideoResult>((resolve, reject) => {
    let rafId = 0;
    let settled = false;

    const finishWithError = (err: Error) => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(rafId);
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      restoreState();
      reject(err);
    };

    const onAbort = () => {
      const abortErr = new Error('Recording canceled');
      abortErr.name = 'AbortError';
      finishWithError(abortErr);
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    recorder.onerror = () => {
      finishWithError(new Error('MediaRecorder encountered an encoding error.'));
    };

    recorder.onstop = () => {
      if (options.signal) {
        options.signal.removeEventListener('abort', onAbort);
      }
      if (settled) return;
      settled = true;
      restoreState();
      const baseMime = mimeType.split(';')[0] || 'video/webm';
      const blob = new Blob(chunks, { type: baseMime });
      const safeBase = (options.filenameBase || 'peb-structure-360')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
      resolve({
        blob,
        filename: `${safeBase || 'peb-structure-360'}.${ext}`,
        mimeType: baseMime,
      });
    };

    // Frame 0 in full view before starting MediaRecorder so the opening frame is crisp & complete
    camera.position.set(
      target.x + Math.sin(startAzimuth) * orbitRadius,
      orbitY,
      target.z + Math.cos(startAzimuth) * orbitRadius
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    drawCompositeFrame(0);
    options.onProgress?.(0);

    recorder.start(250);
    let lastTimestamp = performance.now();
    let simElapsedMs = 0;

    const step = (now: number) => {
      if (settled) return;
      const rawDt = Math.max(0, now - lastTimestamp);
      lastTimestamp = now;
      simElapsedMs += Math.min(rawDt, 50);

      const rawT = Math.min(1, simElapsedMs / durationMs);
      const easedT = smoothTurntableProgress(rawT);
      const angle = startAzimuth + easedT * Math.PI * 2;

      camera.position.set(
        target.x + Math.sin(angle) * orbitRadius,
        orbitY,
        target.z + Math.cos(angle) * orbitRadius
      );
      camera.lookAt(target);
      camera.updateMatrixWorld();

      drawCompositeFrame(rawT);
      options.onProgress?.(Math.min(100, Math.round(rawT * 100)));

      if (rawT >= 1) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
  });
}
