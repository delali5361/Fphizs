import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Product } from '../../types/atelier';
import { createProductFramedTexture } from './atelierTexture';

interface ProductViewer3DProps {
  product: Product;
  selectedColorHex: string;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const ProductViewer3D: React.FC<ProductViewer3DProps> = ({
  product,
  selectedColorHex,
}) => {
  const [spinning, setSpinning] = useState(true);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const spinningRef = useRef(spinning);

  useEffect(() => {
    spinningRef.current = spinning;
  }, [spinning]);

  useEffect(() => {
    const stage = stageRef.current;
    const mount = mountRef.current;
    if (!stage || !mount) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const w = stage.clientWidth || 680;
    const h = stage.clientHeight || 520;
    renderer.setSize(w, h);

    const canvas = renderer.domElement;
    canvas.id = 'detail-3d-canvas';
    canvas.className = 'w-full h-full block cursor-grab active:cursor-grabbing';
    canvas.style.touchAction = 'pan-y';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf9f7f2);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 30);
    camera.position.set(0, 0.15, 4.4);

    const hemi = new THREE.HemisphereLight(0xf6f8fc, 0xe8e2d5, 0.75);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff7e6, 0.95);
    key.position.set(3, 5, 4);
    scene.add(key);

    const rim = new THREE.PointLight(0x046a38, 0.55, 10);
    rim.position.set(-3, 2, -2.5);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc5a059,
      metalness: 0.85,
      roughness: 0.22,
    });
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e1d,
      metalness: 0.15,
      roughness: 0.75,
    });

    const hookGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.35, 12);
    const hook = new THREE.Mesh(hookGeo, brassMat);
    hook.position.y = 1.45;
    group.add(hook);

    const collarGeo = new THREE.BoxGeometry(0.32, 0.07, 0.09);
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.y = 1.29;
    group.add(collar);

    const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.12, 12);
    const bar = new THREE.Mesh(barGeo, brassMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 1.25;
    group.add(bar);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const frontImg = product.gallery?.[0] || product.image;
    const backImg = product.gallery?.[1] || product.gallery?.[0] || product.image;

    const frontHandle = createProductFramedTexture(product, frontImg, {
      tintHex: selectedColorHex,
      side: 'front',
      maxAniso,
    });
    const backHandle = createProductFramedTexture(product, backImg, {
      tintHex: selectedColorHex,
      side: 'back',
      maxAniso,
    });

    const frontMat = new THREE.MeshStandardMaterial({
      map: frontHandle.texture,
      roughness: 0.56,
      metalness: 0.05,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: backHandle.texture,
      roughness: 0.56,
      metalness: 0.05,
    });

    const planeGeo = new THREE.PlaneGeometry(1.75, 2.45);
    const frontMesh = new THREE.Mesh(planeGeo, frontMat);
    frontMesh.position.z = 0.012;
    group.add(frontMesh);

    const backMesh = new THREE.Mesh(planeGeo, backMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -0.012;
    group.add(backMesh);

    const edgeGeo = new THREE.EdgesGeometry(planeGeo);
    const edgeMat = new THREE.LineBasicMaterial({
      color: 0xc5a059,
      transparent: true,
      opacity: 0.45,
    });
    const frontEdge = new THREE.LineSegments(edgeGeo, edgeMat);
    frontMesh.add(frontEdge);

    // Contact shadow disc beneath garment
    const shadowGeo = new THREE.CircleGeometry(1.1, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x1c1e1d,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -1.42;
    scene.add(shadowDisc);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let dragging = false;
    let prevX = 0;
    let targetY = 0;
    let currentY = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      prevX = e.clientX;
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      targetY += (e.clientX - prevX) * 0.012;
      prevX = e.clientX;
    };

    const onResize = () => {
      if (!stage) return;
      const nw = stage.clientWidth || 680;
      const nh = stage.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('resize', onResize);
    canvas.addEventListener('webglcontextlost', onContextLost);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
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

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      if (spinningRef.current && !dragging) {
        targetY += delta * 0.55;
      }
      currentY = THREE.MathUtils.damp(currentY, targetY, 8, delta);
      group.rotation.y = currentY;
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      hookGeo.dispose();
      collarGeo.dispose();
      barGeo.dispose();
      planeGeo.dispose();
      edgeGeo.dispose();
      shadowGeo.dispose();
      brassMat.dispose();
      collarMat.dispose();
      frontMat.dispose();
      backMat.dispose();
      edgeMat.dispose();
      shadowMat.dispose();
      envTex.dispose();
      frontHandle.dispose();
      backHandle.dispose();
      renderer.dispose();
    };
  }, [product, selectedColorHex]);

  return (
    <div
      ref={stageRef}
      className="relative aspect-[3/4] sm:aspect-[4/3] bg-surface-container-low border border-outline-variant overflow-hidden"
    >
      {webglUnavailable ? (
        <div className="w-full h-full flex items-center justify-center p-6">
          <img
            src={product.image}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="max-h-full object-contain"
          />
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full" />
      )}
      <div className="absolute bottom-gutter-sm sm:bottom-gutter-md left-gutter-sm sm:left-gutter-md right-gutter-sm sm:right-gutter-md flex flex-wrap items-center justify-between gap-gutter-xs bg-surface/95 border border-outline-variant px-gutter-sm sm:px-gutter-md py-gutter-xs sm:py-gutter-sm z-10">
        <span className="font-label text-label-md uppercase text-on-surface-variant">
          <span className="sm:hidden">Swipe 360°</span>
          <span className="hidden sm:inline">Drag to inspect 360° finish &amp; uploaded angles</span>
        </span>
        <button
          type="button"
          onClick={() => setSpinning((prev) => !prev)}
          className="font-label text-label-md uppercase text-primary hover:underline whitespace-nowrap shrink-0"
        >
          {spinning ? 'Pause Spin' : 'Resume Spin'}
        </button>
      </div>
    </div>
  );
};
