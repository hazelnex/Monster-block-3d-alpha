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
