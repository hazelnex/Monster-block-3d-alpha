import * as THREE from 'three';

/**
 * Procedural CanvasTexture generators for the 3D slime puzzle studio:
 * - Mint-green ceramic tiled tabletop
 * - Warm honey-oak woodgrain frame & bump map
 * - Cream parchment puzzle cavity with cute sketched sleeping monster doodles
 * - Soft radial contact shadow disc
 */

export function createTileTableTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  // Rich soft mint ceramic base
  ctx.fillStyle = '#c0e1cf';
  ctx.fillRect(0, 0, size, size);

  // Subtle tile-by-tile variation (4x4 grid inside tile repeat)
  const step = size / 4;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const tint = (x * 7 + y * 13) % 4;
      ctx.fillStyle =
        tint === 0 ? '#cae8d8' : tint === 1 ? '#b9dcc9' : tint === 2 ? '#c2e3d1' : '#b2d7c3';
      ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      // Glossy inner edge sheen
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * step + 4, y * step + 4, step - 8, step - 8);
    }
  }

  // Crisp ceramic grout lines
  ctx.strokeStyle = '#7fa993';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.anisotropy = maxAnisotropy;

  // Roughness map: shiny ceramic faces, matte grout
  const rc = document.createElement('canvas');
  rc.width = size;
  rc.height = size;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#383838'; // ~0.22 glossy ceramic tile
  rctx.fillRect(0, 0, size, size);
  rctx.strokeStyle = '#d4d4d4'; // ~0.83 matte grout
  rctx.lineWidth = 5;
  for (let i = 0; i <= 4; i++) {
    const p = i * step;
    rctx.beginPath();
    rctx.moveTo(p, 0);
    rctx.lineTo(p, size);
    rctx.stroke();
    rctx.beginPath();
    rctx.moveTo(0, p);
    rctx.lineTo(size, p);
    rctx.stroke();
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(9, 9);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createWoodTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#d89852');
  grad.addColorStop(0.5, '#bf7a32');
  grad.addColorStop(1, '#a66322');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const bc = document.createElement('canvas');
  bc.width = size;
  bc.height = size;
  const bctx = bc.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 38; i++) {
    const y = (i / 38) * size;
    const amp = 2 + (i % 4) * 1.3;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(116, 62, 18, 0.22)' : 'rgba(255, 224, 178, 0.14)';
    ctx.lineWidth = 1.5 + (i % 2);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.3, y + amp, size * 0.7, y - amp, size, y);
    ctx.stroke();

    bctx.strokeStyle = i % 3 === 0 ? '#5c5c5c' : '#9c9c9c';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.bezierCurveTo(size * 0.3, y + amp, size * 0.7, y - amp, size, y);
    bctx.stroke();
  }

  // Cute organic knot
  ctx.fillStyle = 'rgba(112, 60, 16, 0.24)';
  ctx.beginPath();
  ctx.ellipse(84, 130, 14, 7, 0.25, 0, Math.PI * 2);
  ctx.fill();

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createBoardParchmentTexture(
  cols: number,
  rows: number,
  mask: boolean[][],
  maxAnisotropy: number
): THREE.CanvasTexture {
  const cellPx = 128;
  const c = document.createElement('canvas');
  c.width = cols * cellPx;
  c.height = rows * cellPx;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
  grad.addColorStop(0, '#f3ebd8');
  grad.addColorStop(1, '#e1d4ba');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      if (!mask[r]?.[col]) continue;
      const x = col * cellPx;
      const y = r * cellPx;
      ctx.strokeStyle = 'rgba(116, 86, 52, 0.36)';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(x + 1.5, y + 1.5, cellPx - 3, cellPx - 3);

      // Cute faint sleeping monster doodles
      if ((r * 3 + col * 5) % 2 === 0) {
        const cx = x + cellPx / 2;
        const cy = y + cellPx / 2 + 2;
        const rad = cellPx * 0.24;
        ctx.save();
        ctx.strokeStyle = 'rgba(116, 128, 114, 0.34)';
        ctx.fillStyle = 'rgba(140, 156, 140, 0.14)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if ((r + col) % 2 === 0) {
          ctx.beginPath();
          ctx.moveTo(cx - rad * 0.65, cy - rad * 0.58);
          ctx.lineTo(cx - rad * 0.9, cy - rad * 1.15);
          ctx.lineTo(cx - rad * 0.25, cy - rad * 0.9);
          ctx.moveTo(cx + rad * 0.65, cy - rad * 0.58);
          ctx.lineTo(cx + rad * 0.9, cy - rad * 1.15);
          ctx.lineTo(cx + rad * 0.25, cy - rad * 0.9);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(108, 120, 108, 0.42)';
        ctx.beginPath();
        ctx.arc(cx - rad * 0.32, cy - rad * 0.1, 4, 0, Math.PI * 2);
        ctx.arc(cx + rad * 0.32, cy - rad * 0.1, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, cy + rad * 0.14, rad * 0.28, 0.2, Math.PI - 0.2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(22, 48, 36, 0.42)');
  grad.addColorStop(0.55, 'rgba(22, 48, 36, 0.18)');
  grad.addColorStop(1, 'rgba(22, 48, 36, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

/** Crisp pixel-art Minecraft-style grass top texture */
export function createMinecraftGrassTexture(): THREE.CanvasTexture {
  const size = 64;
  const px = 8; // 8x8 blocky pixels
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const greens = ['#59b541', '#4aa135', '#68c44f', '#52ab3b', '#3f912c', '#74cf5b'];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = greens[(x * 5 + y * 11 + x * y) % greens.length];
      ctx.fillRect(x * px, y * px, px, px);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Crisp pixel-art Minecraft-style dirt block texture */
export function createMinecraftDirtTexture(): THREE.CanvasTexture {
  const size = 64;
  const px = 8;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const browns = ['#8a5d3b', '#7a5031', '#9a6a44', '#6d4528', '#a6764f'];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = browns[(x * 7 + y * 13 + x) % browns.length];
      ctx.fillRect(x * px, y * px, px, px);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Sweet strawberry seed pattern overlay texture */
export function createStrawberrySeedTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e83e54';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#ffe585';
  for (let r = 0; r < 5; r++) {
    for (let col = 0; col < 5; col++) {
      const x = col * 26 + (r % 2) * 13 + 8;
      const y = r * 26 + 10;
      ctx.beginPath();
      ctx.ellipse(x, y, 2.2, 4.2, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Marbled meat/flesh cross-section texture inspired by glossy cut toy blocks:
 * Pale creamy-pink outer fat rind surrounding a deep crimson raw-meat interior
 * with organic lighter muscle fibers, pale fat marbling veins, and wet sheen.
 */
export function createMeatCrossSectionTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = w;
  bc.height = h;
  const bctx = bc.getContext('2d')!;

  // Deterministic PRNG for crisp repeatable marbling
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. Creamy white/pale-pink outer fat rind border
  ctx.fillStyle = '#f8e6e2';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#8b8b8b';
  bctx.fillRect(0, 0, w, h);

  // Subtle pinkish rim cushion just inside the outer edge
  const rindGrad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, w * 0.56);
  rindGrad.addColorStop(0, '#ffd0d4');
  rindGrad.addColorStop(0.76, '#f6dcd8');
  rindGrad.addColorStop(1, '#efd0cc');
  ctx.fillStyle = rindGrad;
  ctx.fillRect(8, 8, w - 16, h - 16);

  // 2. Organic wavy deep-crimson meat core inside the fat rind
  const drawMeatCore = (target: CanvasRenderingContext2D, pad: number, fill: string | CanvasGradient) => {
    target.beginPath();
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 5 + 0.4) * 0.05 + Math.cos(a * 7 - 0.9) * 0.035;
      const rx = (w * 0.42 - pad) * wobble;
      const ry = (h * 0.37 - pad * 0.65) * wobble;
      const px = w / 2 + Math.cos(a) * rx;
      const py = h / 2 + Math.sin(a) * ry;
      if (i === 0) target.moveTo(px, py);
      else target.lineTo(px, py);
    }
    target.closePath();
    target.fillStyle = fill;
    target.fill();
  };

  // Soft transition pink fascia ring
  drawMeatCore(ctx, -4, '#e57b84');
  drawMeatCore(bctx, -4, '#9a9a9a');

  // Rich marbled crimson steak interior gradient
  const meatGrad = ctx.createRadialGradient(w * 0.46, h * 0.44, 10, w / 2, h / 2, w * 0.44);
  meatGrad.addColorStop(0, '#c82b3a');
  meatGrad.addColorStop(0.52, '#ad1e2c');
  meatGrad.addColorStop(0.84, '#8d1623');
  meatGrad.addColorStop(1, '#6f111c');
  ctx.save();
  drawMeatCore(ctx, 4, meatGrad);
  ctx.clip();

  bctx.save();
  drawMeatCore(bctx, 4, '#6e6e6e');
  bctx.clip();

  // 3. Organic muscle fiber striations (soft diagonal curving ribbons)
  for (let i = 0; i < 42; i++) {
    const sy = rand() * h;
    const amp = 4 + rand() * 8;
    const tone = rand();
    ctx.strokeStyle =
      tone < 0.45
        ? 'rgba(110, 14, 24, 0.32)'
        : tone < 0.8
        ? 'rgba(232, 92, 104, 0.28)'
        : 'rgba(255, 224, 224, 0.25)';
    ctx.lineWidth = 1.5 + rand() * 3.2;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.bezierCurveTo(w * 0.33, sy + amp, w * 0.66, sy - amp, w, sy + (rand() - 0.5) * 14);
    ctx.stroke();

    bctx.strokeStyle = tone < 0.5 ? '#545454' : '#8d8d8d';
    bctx.lineWidth = 2 + rand() * 2;
    bctx.beginPath();
    bctx.moveTo(0, sy);
    bctx.bezierCurveTo(w * 0.33, sy + amp, w * 0.66, sy - amp, w, sy);
    bctx.stroke();
  }

  // 4. Delicate pale marbling fat veins cutting across the red flesh
  for (let i = 0; i < 16; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    const len = 18 + rand() * 48;
    const ang = rand() * Math.PI;
    ctx.strokeStyle = 'rgba(255, 236, 232, 0.72)';
    ctx.lineWidth = 1.2 + rand() * 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(
      sx + Math.cos(ang + 0.3) * len * 0.5,
      sy + Math.sin(ang + 0.3) * len * 0.5,
      sx + Math.cos(ang) * len,
      sy + Math.sin(ang) * len
    );
    ctx.stroke();

    bctx.strokeStyle = '#c4c4c4';
    bctx.lineWidth = 2.2;
    bctx.beginPath();
    bctx.moveTo(sx, sy);
    bctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    bctx.stroke();
  }

  // 5. Creamy speckles / marbled droplets for unmistakable meaty texture
  for (let i = 0; i < 55; i++) {
    const fx = rand() * w;
    const fy = rand() * h;
    const rx = 1.6 + rand() * 4.5;
    const ry = 1.2 + rand() * 2.8;
    ctx.fillStyle = rand() < 0.7 ? 'rgba(255, 238, 235, 0.68)' : 'rgba(250, 175, 180, 0.45)';
    ctx.beginPath();
    ctx.ellipse(fx, fy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Central cute subtle meaty bone-marrow/cartilage highlight oval (like stylized cartoon meat slice!)
  ctx.fillStyle = 'rgba(255, 240, 238, 0.24)';
  ctx.beginPath();
  ctx.ellipse(w * 0.44, h * 0.42, w * 0.14, h * 0.1, -0.18, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  bctx.restore();

  // Soft translucent rim fade so the meat texture integrates organically with the block edge
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, h);
  edgeGrad.addColorStop(0, 'rgba(255, 240, 236, 0.28)');
  edgeGrad.addColorStop(0.12, 'rgba(255, 240, 236, 0)');
  edgeGrad.addColorStop(0.88, 'rgba(130, 30, 42, 0)');
  edgeGrad.addColorStop(1, 'rgba(110, 20, 30, 0.24)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, w, h);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

