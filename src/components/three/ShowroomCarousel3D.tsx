import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useAtelier } from '../../context/AtelierContext';
import { formatGHC } from '../../data/catalogue';
import { AtelierImage } from '../AtelierImage';
import { LoadingSpinner } from '../LoadingSpinner';
import { createProductFramedTexture } from './atelierTexture';

const _scaleVec = new THREE.Vector3();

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

export const ShowroomCarousel3D: React.FC = () => {
  const { products, productsLoading, openQuickView, openProductDetails, openCatalogueWithDept } =
    useAtelier();

  const showroomPieces = useMemo(() => {
    const featured = products
      .filter((p) => p.showroom)
      .sort((a, b) => (a.showroomOrder ?? 99) - (b.showroomOrder ?? 99));
    return featured.length > 0 ? featured.slice(0, 8) : products.slice(0, 5);
  }, [products]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isAutoRotating, setIsAutoRotating] = useState(true);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);

  const targetRotationRef = useRef(0);
  const isAutoRef = useRef(isAutoRotating);
  const openQuickViewRef = useRef(openQuickView);
  const piecesRef = useRef(showroomPieces);

  useEffect(() => {
    isAutoRef.current = isAutoRotating;
  }, [isAutoRotating]);

  useEffect(() => {
    openQuickViewRef.current = openQuickView;
  }, [openQuickView]);

  useEffect(() => {
    piecesRef.current = showroomPieces;
    targetRotationRef.current = 0;
    if (activeIndex >= showroomPieces.length) {
      setActiveIndex(0);
    }
  }, [showroomPieces, activeIndex]);

  const rotateStep = (dir: number) => {
    setIsAutoRotating(false);
    const len = showroomPieces.length;
    if (len === 0) return;
    if (len === 1) {
      targetRotationRef.current += dir * Math.PI;
      return;
    }
    const step = (Math.PI * 2) / len;
    targetRotationRef.current += dir * step;
    setActiveIndex((prev) => (prev - dir + len) % len);
  };

  const focusPiece = (idx: number) => {
    setIsAutoRotating(false);
    const len = showroomPieces.length;
    if (len === 0) return;
    if (len === 1) {
      targetRotationRef.current = 0;
      setActiveIndex(0);
      return;
    }
    const step = (Math.PI * 2) / len;
    targetRotationRef.current = -idx * step;
    setActiveIndex(idx);
  };

  useEffect(() => {
    const container = stageRef.current;
    const mount = canvasMountRef.current;
    if (!container || !mount || showroomPieces.length === 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setIsAutoRotating(false);
      isAutoRef.current = false;
    }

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
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 1200;
    const height = container.clientHeight || 520;
    renderer.setSize(width, height);

    const canvas = renderer.domElement;
    canvas.id = 'showroom-canvas';
    canvas.className = 'w-full h-full block cursor-grab active:cursor-grabbing';
    canvas.style.touchAction = 'pan-y';
    mount.innerHTML = '';
    mount.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf9f7f2);
    scene.fog = new THREE.Fog(0xf9f7f2, 8.5, 20);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const count = showroomPieces.length;
    const itemOrbitRadius =
      count === 1
        ? 0
        : count === 2
        ? 2.05
        : count <= 4
        ? 2.65
        : count === 5
        ? 3.1
        : Math.min(3.85, 3.1 + (count - 5) * 0.25);

    const railRadius = count === 1 ? 1.65 : itemOrbitRadius;
    const plinthRadius = count === 1 ? 2.15 : railRadius + 0.52;

    const cameraZ =
      count === 1
        ? width < 640
          ? 6.4
          : 5.0
        : count >= 6
        ? width < 640
          ? 10.2
          : 7.9
        : width < 640
        ? 9.4
        : 7.2;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.35, cameraZ);
    camera.lookAt(0, 0.35, 0);

    // Three-point warm/cool studio lighting
    const hemi = new THREE.HemisphereLight(0xf6f8fc, 0xe8e2d5, 0.78);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.05);
    keyLight.position.set(4, 8, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const emeraldRim = new THREE.PointLight(0x046a38, 0.75, 15);
    emeraldRim.position.set(-4.5, 3, -3.5);
    scene.add(emeraldRim);

    const carouselGroup = new THREE.Group();
    scene.add(carouselGroup);

    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc5a059,
      metalness: 0.85,
      roughness: 0.22,
    });
    const darkBrassMat = new THREE.MeshStandardMaterial({
      color: 0x775a19,
      metalness: 0.7,
      roughness: 0.45,
    });

    const railGeo = new THREE.TorusGeometry(railRadius, 0.04, 16, 84);
    const topRail = new THREE.Mesh(railGeo, brassMat);
    topRail.rotation.x = Math.PI / 2;
    topRail.position.y = 2.05;
    carouselGroup.add(topRail);

    const finialGeo = new THREE.CylinderGeometry(0.08, 0.14, 0.5, 24);
    const finial = new THREE.Mesh(finialGeo, darkBrassMat);
    finial.position.y = 2.15;
    carouselGroup.add(finial);

    const plinthGeo = new THREE.CylinderGeometry(plinthRadius, plinthRadius + 0.2, 0.16, 64);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xf1f1ef,
      roughness: 0.65,
      metalness: 0.05,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -1.66;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const ringGeo = new THREE.RingGeometry(plinthRadius - 0.08, plinthRadius, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x046a38, side: THREE.DoubleSide });
    const emeraldRing = new THREE.Mesh(ringGeo, ringMat);
    emeraldRing.rotation.x = -Math.PI / 2;
    emeraldRing.position.y = -1.56;
    scene.add(emeraldRing);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    interface GarmentEntry {
      pivot: THREE.Group;
      cardGroup: THREE.Group;
      baseRadius: number;
      baseScale: number;
      angle: number;
      phase: number;
    }

    const garmentGroups: GarmentEntry[] = [];
    const hitMeshes: THREE.Mesh[] = [];
    const textureHandles: { dispose: () => void }[] = [];
    const disposableGeometries: THREE.BufferGeometry[] = [
      railGeo,
      finialGeo,
      plinthGeo,
      ringGeo,
    ];
    const disposableMaterials: THREE.Material[] = [
      brassMat,
      darkBrassMat,
      plinthMat,
      ringMat,
    ];

    const hookGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.28, 12);
    const collarGeo = new THREE.BoxGeometry(0.28, 0.06, 0.08);
    const barGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.98, 12);
    const cardGeo = new THREE.PlaneGeometry(1.55, 2.25);
    const frameGeo = new THREE.EdgesGeometry(cardGeo);
    const frameMat = new THREE.LineBasicMaterial({
      color: 0xc5a059,
      transparent: true,
      opacity: 0.5,
    });

    disposableGeometries.push(hookGeo, collarGeo, barGeo, cardGeo, frameGeo);
    disposableMaterials.push(frameMat);

    const baseCardScale = count === 1 ? 1.08 : count >= 6 ? 0.94 : 1.0;

    showroomPieces.forEach((piece, idx) => {
      const angle = (idx / count) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.position.set(
        Math.sin(angle) * itemOrbitRadius,
        2.02,
        Math.cos(angle) * itemOrbitRadius
      );
      pivot.rotation.y = angle;
      carouselGroup.add(pivot);

      const hook = new THREE.Mesh(hookGeo, brassMat);
      hook.position.y = -0.14;
      pivot.add(hook);

      const collar = new THREE.Mesh(collarGeo, darkBrassMat);
      collar.position.y = -0.29;
      pivot.add(collar);

      const bar = new THREE.Mesh(barGeo, brassMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.y = -0.34;
      pivot.add(bar);

      const frontSrc = piece.gallery?.[0] || piece.image;
      const backSrc = piece.gallery?.[1] || piece.gallery?.[0] || piece.image;

      const frontTexHandle = createProductFramedTexture(piece, frontSrc, {
        side: 'front',
        maxAniso,
      });
      const backTexHandle = createProductFramedTexture(piece, backSrc, {
        side: 'back',
        maxAniso,
      });
      textureHandles.push(frontTexHandle, backTexHandle);

      const frontMat = new THREE.MeshStandardMaterial({
        map: frontTexHandle.texture,
        roughness: 0.58,
        metalness: 0.06,
      });
      const backMat = new THREE.MeshStandardMaterial({
        map: backTexHandle.texture,
        roughness: 0.58,
        metalness: 0.06,
      });
      disposableMaterials.push(frontMat, backMat);

      const cardGroup = new THREE.Group();
      cardGroup.position.y = -1.5;
      cardGroup.scale.set(baseCardScale, baseCardScale, 1);
      pivot.add(cardGroup);

      const frontMesh = new THREE.Mesh(cardGeo, frontMat);
      frontMesh.position.z = 0.012;
      frontMesh.castShadow = !isSoftwareGl;
      frontMesh.userData = { index: idx };
      cardGroup.add(frontMesh);

      const backMesh = new THREE.Mesh(cardGeo, backMat);
      backMesh.rotation.y = Math.PI;
      backMesh.position.z = -0.012;
      backMesh.userData = { index: idx };
      cardGroup.add(backMesh);

      const frame = new THREE.LineSegments(frameGeo, frameMat);
      frontMesh.add(frame);

      garmentGroups.push({
        pivot,
        cardGroup,
        baseRadius: itemOrbitRadius,
        baseScale: baseCardScale,
        angle,
        phase: idx * 1.3,
      });
      hitMeshes.push(frontMesh, backMesh);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2(-99, -99);
    let isDragging = false;
    let dragMoved = false;
    let previousMouseX = 0;
    let hoveredIndex = -1;
    let currentRotation = 0;
    let lastRaycastTime = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragMoved = false;
      previousMouseX = e.clientX;
      canvas.style.cursor = 'grabbing';
    };

    const onPointerUp = () => {
      isDragging = false;
      canvas.style.cursor = hoveredIndex >= 0 ? 'pointer' : 'grab';
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const deltaX = e.clientX - previousMouseX;
        if (Math.abs(deltaX) > 2) dragMoved = true;
        previousMouseX = e.clientX;
        targetRotationRef.current += deltaX * 0.008;
      }
    };

    const onCanvasClick = () => {
      if (!dragMoved && hoveredIndex >= 0) {
        const item = piecesRef.current[hoveredIndex];
        if (item) openQuickViewRef.current(item.id);
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1200;
      const h = container.clientHeight || 520;
      camera.aspect = w / h;
      camera.position.z =
        count === 1
          ? w < 640
            ? 6.4
            : 5.0
          : count >= 6
          ? w < 640
            ? 10.2
            : 7.9
          : w < 640
          ? 9.4
          : 7.2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('click', onCanvasClick);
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
      const elapsed = clock.getElapsedTime();

      if (isAutoRef.current && !isDragging && hoveredIndex === -1) {
        targetRotationRef.current += delta * (count === 1 ? 0.35 : 0.17);
      }

      currentRotation = THREE.MathUtils.damp(
        currentRotation,
        targetRotationRef.current,
        5,
        delta
      );
      carouselGroup.rotation.y = currentRotation;

      const now = performance.now();
      if (now - lastRaycastTime > 50) {
        lastRaycastTime = now;
        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        const nextHover = hits.length > 0 ? (hits[0].object.userData.index as number) : -1;
        if (nextHover !== hoveredIndex) {
          hoveredIndex = nextHover;
          canvas.style.cursor =
            hoveredIndex >= 0 ? 'pointer' : isDragging ? 'grabbing' : 'grab';
          if (hoveredIndex >= 0) {
            setActiveIndex(hoveredIndex);
          }
        }
      }

      garmentGroups.forEach((g, idx) => {
        const sway = prefersReduced ? 0 : Math.sin(elapsed * 1.4 + g.phase) * 0.028;
        g.pivot.rotation.z = sway;

        const targetScale = hoveredIndex === idx ? g.baseScale * 1.09 : g.baseScale;
        const nextScale = THREE.MathUtils.damp(g.cardGroup.scale.x, targetScale, 8, delta);
        _scaleVec.set(nextScale, nextScale, 1);
        g.cardGroup.scale.copy(_scaleVec);

        if (g.baseRadius > 0) {
          const targetR = hoveredIndex === idx ? g.baseRadius + 0.32 : g.baseRadius;
          const curR = Math.hypot(g.pivot.position.x, g.pivot.position.z);
          const nextR = THREE.MathUtils.damp(curR, targetR, 8, delta);
          g.pivot.position.x = Math.sin(g.angle) * nextR;
          g.pivot.position.z = Math.cos(g.angle) * nextR;
        }
      });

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
      canvas.removeEventListener('click', onCanvasClick);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      textureHandles.forEach((h) => h.dispose());
      envTex.dispose();
      renderer.dispose();
    };
  }, [showroomPieces]);

  const activePiece = showroomPieces[activeIndex] || showroomPieces[0];

  const stripGridColsClass =
    showroomPieces.length === 1
      ? 'grid-cols-1'
      : showroomPieces.length === 2
      ? 'grid-cols-2'
      : showroomPieces.length === 3
      ? 'grid-cols-2 sm:grid-cols-3'
      : showroomPieces.length === 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5';

  return (
    <section
      id="showroom"
      className="bg-surface-container-low/75 border-b border-outline-variant py-section-md lg:py-section-lg"
    >
      <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-gutter-lg mb-gutter-xl">
          <div className="max-w-2xl">
            <div className="flex items-center gap-gutter-sm mb-gutter-sm">
              <span className="inline-block w-6 h-px bg-primary" aria-hidden="true" />
              <span className="font-label text-label-md uppercase text-primary tracking-widest">
                Signature Exhibition
              </span>
            </div>
            <h2 className="font-headline text-display-md-mobile lg:text-display-md text-on-surface text-balance">
              The 3D Rotating Drip Salon
            </h2>
            <p className="font-body text-body-md text-on-surface-variant mt-gutter-sm text-pretty">
              Drag to orbit our suspended 3D showcase featuring your uploaded outfits and pieces. Hover any item to bring it forward, or click to inspect details and sizing.
            </p>
            <div className="mt-gutter-md">
              <button
                type="button"
                onClick={() => openCatalogueWithDept('All')}
                className="inline-flex items-center gap-gutter-xs px-6 py-3 bg-primary text-on-primary font-label text-label-lg uppercase tracking-widest hover:bg-on-primary-container transition-colors duration-state-change whitespace-nowrap"
              >
                <span>Shop All Pieces</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>

          {/* Showroom Controls */}
          {showroomPieces.length > 0 && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => rotateStep(-1)}
                aria-label="Previous piece"
                className="inline-flex items-center gap-gutter-xs px-4 py-2.5 bg-surface border border-outline-variant text-on-surface hover:border-primary hover:text-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_back
                </span>
                <span className="font-label text-label-md uppercase">Prev</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAutoRotating((prev) => !prev)}
                className="inline-flex items-center gap-gutter-xs px-5 py-2.5 bg-primary text-on-primary hover:bg-on-primary-container transition-colors duration-state-change whitespace-nowrap shrink-0"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {isAutoRotating ? 'pause' : 'play_arrow'}
                </span>
                <span className="font-label text-label-md uppercase">
                  {isAutoRotating ? 'Pause Salon' : 'Resume Salon'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => rotateStep(1)}
                aria-label="Next piece"
                className="inline-flex items-center gap-gutter-xs px-4 py-2.5 bg-surface border border-outline-variant text-on-surface hover:border-primary hover:text-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
              >
                <span className="font-label text-label-md uppercase">Next</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          )}
        </div>

        {/* 3D WebGL Stage */}
        {productsLoading && products.length === 0 ? (
          <LoadingSpinner fullPanel label="Loading 3D Drip Salon..." />
        ) : showroomPieces.length === 0 ? (
          <div className="bg-surface border border-outline-variant p-gutter-xl sm:p-section-md text-center">
            <div className="w-12 h-12 mx-auto mb-gutter-md border border-outline-variant bg-surface-container-low flex items-center justify-center text-primary">
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                360
              </span>
            </div>
            <h3 className="font-headline text-headline-sm text-on-surface mb-gutter-xs">
              3D Drip Salon Ready
            </h3>
            <p className="font-body text-body-md text-on-surface-variant max-w-md mx-auto">
              No pieces have been uploaded yet. New outfits, footwear, watches, and accessories will appear in this rotating 3D exhibition once published.
            </p>
          </div>
        ) : (
        <div className="relative bg-surface border border-outline-variant overflow-hidden">
          <div
            ref={stageRef}
            className="relative w-full h-[300px] sm:h-[460px] lg:h-[560px] bg-surface-container-low"
          >
            {webglUnavailable && activePiece ? (
              <div className="w-full h-full flex items-center justify-center p-6 sm:p-8">
                <AtelierImage
                  src={activePiece.image}
                  alt={activePiece.name}
                  className="max-h-full object-contain border border-outline-variant"
                />
              </div>
            ) : (
              <div ref={canvasMountRef} className="w-full h-full" />
            )}

            {/* Subtle 3D Hint */}
            <div className="flex items-center gap-gutter-xs absolute top-gutter-sm right-gutter-sm sm:top-gutter-md sm:right-gutter-md bg-surface-container-low/95 border border-outline-variant px-2.5 py-1 sm:px-3 sm:py-1.5 z-10">
              <span className="material-symbols-outlined text-body-md text-primary" aria-hidden="true">
                360
              </span>
              <span className="font-label text-label-md uppercase text-on-surface-variant">
                <span className="sm:hidden">Swipe to Rotate</span>
                <span className="hidden sm:inline">Drag to Rotate · Hover to Inspect</span>
              </span>
            </div>
          </div>

          {/* Active Piece Card: inline below canvas on mobile, floating overlay on sm+ */}
          {activePiece && (
            <div className="sm:absolute sm:bottom-gutter-lg sm:left-gutter-lg sm:w-80 bg-surface sm:bg-surface/95 border-t sm:border border-outline-variant p-gutter-md sm:p-gutter-lg sm:shadow-lg z-10">
              <div className="flex items-start justify-between gap-gutter-sm mb-gutter-xs">
                <span className="font-label text-label-md uppercase text-primary">
                  {activePiece.category} · {activePiece.tag}
                </span>
                <span className="font-mono text-mono-md text-on-surface tabular-nums">
                  {formatGHC(activePiece.price)}
                </span>
              </div>
              <h3 className="font-headline text-headline-sm text-on-surface mb-gutter-xs">
                {activePiece.name}
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant mb-gutter-md">
                {activePiece.desc}
              </p>
              <div className="flex gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => openQuickView(activePiece.id)}
                  className="flex-1 py-2.5 bg-primary text-on-primary font-label text-label-md uppercase tracking-widest hover:bg-on-primary-container transition-colors"
                >
                  Quick View
                </button>
                <button
                  type="button"
                  onClick={() => openProductDetails(activePiece.id)}
                  className="px-4 py-2.5 border border-outline-variant text-on-surface font-label text-label-md uppercase tracking-widest hover:border-primary transition-colors"
                >
                  Details
                </button>
              </div>
            </div>
          )}

          {/* Accessible Thumbnail Strip synced with 3D Carousel */}
          <div className={`grid ${stripGridColsClass} border-t border-outline-variant bg-surface`}>
            {showroomPieces.map((piece, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={piece.id}
                  type="button"
                  onClick={() => focusPiece(idx)}
                  className={`flex items-center gap-gutter-sm text-left p-gutter-sm sm:p-gutter-md border-b border-outline-variant transition-colors ${
                    idx % 2 === 0 ? 'border-r' : 'sm:border-r'
                  } ${
                    isActive ? 'bg-primary-container' : 'hover:bg-surface-container-low'
                  }`}
                >
                  <AtelierImage
                    src={piece.image}
                    alt=""
                    className="w-9 h-12 object-cover border border-outline-variant shrink-0"
                  />
                  <div className="min-w-0">
                    <span
                      className={`font-mono text-mono-sm block ${
                        isActive ? 'text-primary' : 'text-on-surface-variant'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="font-title text-body-md text-on-surface block truncate">
                      {piece.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
        )}
      </div>
    </section>
  );
};
