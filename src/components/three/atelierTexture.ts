import * as THREE from 'three';
import type { Product } from '../../types/atelier';

interface FramedTextureHandle {
  texture: THREE.CanvasTexture;
  dispose: () => void;
}

function drawFallbackSculptedLook(
  ctx: CanvasRenderingContext2D,
  product: Product,
  tintHex: string,
  side: 'front' | 'back'
) {
  const { accentHex, silhouette } = product.dressPalette;

  // Frame backdrop
  ctx.fillStyle = '#EFECE3';
  ctx.fillRect(36, 36, 568, 760);

  ctx.save();
  const garmentGrad = ctx.createLinearGradient(180, 90, 460, 740);
  garmentGrad.addColorStop(0, tintHex);
  garmentGrad.addColorStop(0.55, tintHex);
  garmentGrad.addColorStop(1, '#121814');

  ctx.fillStyle = garmentGrad;
  ctx.beginPath();
  if (product.category === 'Shoes') {
    ctx.moveTo(175, 470);
    ctx.quadraticCurveTo(255, 360, 325, 290);
    ctx.lineTo(395, 290);
    ctx.quadraticCurveTo(445, 420, 455, 535);
    ctx.lineTo(170, 535);
    ctx.closePath();
  } else if (product.category === 'Bags') {
    ctx.moveTo(235, 240);
    ctx.quadraticCurveTo(320, 145, 405, 240);
    ctx.lineTo(445, 560);
    ctx.lineTo(195, 560);
    ctx.closePath();
  } else if (product.category === 'Watches') {
    ctx.fillRect(280, 155, 80, 510);
    ctx.beginPath();
    ctx.arc(320, 410, 105, 0, Math.PI * 2);
  } else if (silhouette === 'blazer') {
    ctx.moveTo(225, 130);
    ctx.lineTo(415, 130);
    ctx.lineTo(445, 355);
    ctx.lineTo(428, 635);
    ctx.lineTo(212, 635);
    ctx.lineTo(195, 355);
  } else {
    ctx.moveTo(248, 120);
    ctx.lineTo(392, 120);
    ctx.quadraticCurveTo(412, 245, 376, 325);
    ctx.quadraticCurveTo(455, 530, 480, 750);
    ctx.lineTo(160, 750);
    ctx.quadraticCurveTo(185, 530, 264, 325);
    ctx.quadraticCurveTo(228, 245, 248, 120);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  if (product.category === 'Dresses') {
    for (let x = 230; x <= 410; x += 30) {
      ctx.beginPath();
      ctx.moveTo(320 + (x - 320) * 0.45, 325);
      ctx.quadraticCurveTo(x + 8, 530, x + (x - 320) * 0.35, 735);
      ctx.stroke();
    }
  }

  ctx.fillStyle = accentHex;
  if (side === 'front' && product.category === 'Dresses') {
    ctx.fillRect(262, 318, 116, 9);
  } else if (side === 'back' && product.category === 'Dresses') {
    ctx.fillRect(317, 132, 6, 180);
  }
  ctx.restore();
}

function drawCardFrameAndPlate(
  ctx: CanvasRenderingContext2D,
  product: Product,
  side: 'front' | 'back'
) {
  // Subtle brushed-gold hairline frame
  ctx.strokeStyle = 'rgba(197, 160, 89, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 600, 888);

  // Bottom editorial nameplate
  ctx.fillStyle = '#F9F7F2';
  ctx.fillRect(24, 808, 592, 96);

  ctx.strokeStyle = 'rgba(197, 160, 89, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 810);
  ctx.lineTo(596, 810);
  ctx.stroke();

  ctx.fillStyle = '#046A38';
  ctx.font = '600 13px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${product.category.toUpperCase()} · ${side === 'front' ? 'PRIMARY LOOK' : 'DETAIL VIEW'}`,
    320,
    840
  );

  ctx.fillStyle = '#1C1E1D';
  ctx.font = '600 22px Georgia, serif';
  ctx.fillText(product.name.slice(0, 30), 320, 876);
}

export function createProductFramedTexture(
  product: Product,
  imageSrc: string,
  options: {
    tintHex?: string;
    side?: 'front' | 'back';
    maxAniso?: number;
  } = {}
): FramedTextureHandle {
  const { tintHex = product.dressPalette.primaryHex, side = 'front', maxAniso = 4 } = options;

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 928;
  const ctx = canvas.getContext('2d');

  const drawBaseBackground = () => {
    if (!ctx) return;
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 928);
    bgGrad.addColorStop(0, '#F9F7F2');
    bgGrad.addColorStop(1, '#ECEAE2');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 640, 928);
  };

  if (ctx) {
    drawBaseBackground();
    drawFallbackSculptedLook(ctx, product, tintHex, side);
    drawCardFrameAndPlate(ctx, product, side);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAniso;
  texture.needsUpdate = true;

  let cancelled = false;

  if (imageSrc && ctx) {
    const img = new Image();
    if (/^https?:\/\//i.test(imageSrc)) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (cancelled || img.naturalWidth === 0 || img.naturalHeight === 0) return;

      drawBaseBackground();

      const frameX = 32;
      const frameY = 32;
      const frameW = 576;
      const frameH = 766;
      const frameRatio = frameW / frameH;
      const imgRatio = img.naturalWidth / img.naturalHeight;

      ctx.save();
      ctx.beginPath();
      ctx.rect(frameX, frameY, frameW, frameH);
      ctx.clip();

      // Portrait & near-3:4 outfit photos fill the passe-partout frame cleanly;
      // square or horizontal products (shoes, bags, watches) fit uncropped with ivory matting.
      if (Math.abs(imgRatio - frameRatio) <= 0.32) {
        let drawW = frameW;
        let drawH = drawW / imgRatio;
        if (drawH < frameH) {
          drawH = frameH;
          drawW = drawH * imgRatio;
        }
        const dx = frameX + (frameW - drawW) / 2;
        const dy = frameY + (frameH - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      } else {
        ctx.fillStyle = '#F4F1EA';
        ctx.fillRect(frameX, frameY, frameW, frameH);
        const pad = 20;
        const innerW = frameW - pad * 2;
        const innerH = frameH - pad * 2;
        const scale = Math.min(innerW / img.naturalWidth, innerH / img.naturalHeight);
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const dx = frameX + (frameW - drawW) / 2;
        const dy = frameY + (frameH - drawH) / 2;

        ctx.shadowColor = 'rgba(20, 22, 20, 0.14)';
        ctx.shadowBlur = 22;
        ctx.shadowOffsetY = 8;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      }
      ctx.restore();

      drawCardFrameAndPlate(ctx, product, side);
      texture.needsUpdate = true;
    };
    img.onerror = () => {
      // Retain sculpted studio canvas fallback gracefully
    };
    img.src = imageSrc;
  }

  return {
    texture,
    dispose: () => {
      cancelled = true;
      texture.dispose();
    },
  };
}
