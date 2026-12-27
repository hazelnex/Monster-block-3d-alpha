import { cellKey, findFaceAnchor, getBlockBounds, getCellNeighbors } from './geometry';
import { MONSTER_PALETTES } from './palette';
import {
  BoardLayout,
  CutLine,
  CutPlan,
  FaceMood,
  FloatingText,
  MonsterBlock,
  Particle,
  SplatterDecal,
  StitchAnimation,
  StitchSeam,
  TargetHint,
  ToolMode,
} from './types';

export interface SceneLayout {
  width: number;
  height: number;
  cellSize: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  binX: number;
  binY: number;
  binW: number;
  binH: number;
  isCompact: boolean;
}

export interface RenderContextState {
  layout: SceneLayout;
  board: BoardLayout;
  blocks: MonsterBlock[];
  splatters: SplatterDecal[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  time: number;
  tool: ToolMode;
  pointerX: number;
  pointerY: number;
  draggingBlockId: string | null;
  selectedBlockId: string | null;
  hoveredBlockId: string | null;
  hoverDropPos: { x: number; y: number; keepMask: boolean[]; fitsCleanly: boolean } | null;
  cutPlan: CutPlan | null;
  manualCutHover: { blockId: string; line: CutLine } | null;
  stitchSeams: StitchSeam[];
  hoveredSeam: StitchSeam | null;
  stitchAnim: StitchAnimation | null;
  hint: TargetHint | null;
  cameraZoom: number;
  cameraFocusX: number;
  cameraFocusY: number;
  shakeX: number;
  shakeY: number;
  overBin: boolean;
  victoryPulse: number;
  isTitle: boolean;
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

let cachedTabletopCanvas: HTMLCanvasElement | null = null;
let cachedTabletopW = 0;
let cachedTabletopH = 0;

/**
 * Draw the mint-green ceramic tiled tabletop seen in the reference video.
 * Cached to an offscreen canvas per viewport size for silky 60fps rendering.
 */
function drawTabletop(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
  if (!cachedTabletopCanvas || cachedTabletopW !== width || cachedTabletopH !== height) {
    const off = document.createElement('canvas');
    off.width = Math.max(1, width);
    off.height = Math.max(1, height);
    const octx = off.getContext('2d');
    if (octx) {
      const grad = octx.createRadialGradient(
        width * 0.42,
        height * 0.35,
        width * 0.08,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.85
      );
      grad.addColorStop(0, '#e8f7ee');
      grad.addColorStop(0.6, '#d4ece0');
      grad.addColorStop(1, '#bddfd0');
      octx.fillStyle = grad;
      octx.fillRect(0, 0, width, height);

      // Subtle ceramic tile grid
      const tileSize = Math.max(54, Math.min(82, Math.round(Math.min(width, height) / 10)));
      octx.strokeStyle = 'rgba(72, 134, 108, 0.14)';
      octx.lineWidth = 1.5;
      for (let x = 0; x <= width; x += tileSize) {
        octx.beginPath();
        octx.moveTo(x + 0.5, 0);
        octx.lineTo(x + 0.5, height);
        octx.stroke();
      }
      for (let y = 0; y <= height; y += tileSize) {
        octx.beginPath();
        octx.moveTo(0, y + 0.5);
        octx.lineTo(width, y + 0.5);
        octx.stroke();
      }

      // Gentle tile highlights for tactile depth
      octx.fillStyle = 'rgba(255, 255, 255, 0.13)';
      for (let y = 0; y < height; y += tileSize) {
        for (let x = 0; x < width; x += tileSize) {
          const parity = (Math.round(x / tileSize) * 7 + Math.round(y / tileSize) * 13) % 5;
          if (parity === 0) {
            octx.fillRect(x + 2, y + 2, tileSize - 4, tileSize - 4);
          }
        }
      }

      // Soft sunlit window sheen baked into static background
      const sheenGrad = octx.createLinearGradient(width * 0.2, 0, width * 0.72, height * 0.8);
      sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
      sheenGrad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
      octx.fillStyle = sheenGrad;
      octx.fillRect(0, 0, width, height);
    }
    cachedTabletopCanvas = off;
    cachedTabletopW = width;
    cachedTabletopH = height;
  }

  void time;
  ctx.drawImage(cachedTabletopCanvas, 0, 0);
}

let cachedBoardCanvas: HTMLCanvasElement | null = null;
let cachedBoardKey = '';

/**
 * Draw the honey-oak wooden framed puzzle board with parchment interior and faint sleeping monster doodles.
 * Cached to an offscreen canvas for super-crisp, zero-lag rendering!
 */
function drawWoodBoard(ctx: CanvasRenderingContext2D, state: SceneLayout, board: BoardLayout, hint: TargetHint | null, time: number): void {
  const { boardX, boardY, boardW, boardH, cellSize } = state;
  const framePad = Math.max(18, Math.round(cellSize * 0.34));
  const outerX = boardX - framePad;
  const outerY = boardY - framePad;
  const outerW = boardW + framePad * 2;
  const outerH = boardH + framePad * 2;
  const cacheMargin = 20;
  const key = `${board.cols}x${board.rows}:${cellSize}:${board.totalCells}:${board.mask.map((r) => r.map((v) => (v ? 1 : 0)).join('')).join('')}`;

  if (!cachedBoardCanvas || cachedBoardKey !== key) {
    const off = document.createElement('canvas');
    off.width = outerW + cacheMargin * 2;
    off.height = outerH + cacheMargin * 2 + 16;
    const octx = off.getContext('2d');
    if (octx) {
      const ox = cacheMargin;
      const oy = cacheMargin;
      const bx = ox + framePad;
      const by = oy + framePad;

      // Ground drop shadow under the wooden frame
      octx.fillStyle = 'rgba(34, 62, 48, 0.24)';
      roundedRectPath(octx, ox + 4, oy + 12, outerW, outerH, 24);
      octx.fill();

      // Extruded wooden frame side thickness
      octx.fillStyle = '#8b5726';
      roundedRectPath(octx, ox, oy + 8, outerW, outerH, 22);
      octx.fill();

      // Main warm honey-oak wood frame face
      const woodGrad = octx.createLinearGradient(ox, oy, ox, oy + outerH);
      woodGrad.addColorStop(0, '#e5b378');
      woodGrad.addColorStop(0.5, '#d49a5a');
      woodGrad.addColorStop(1, '#c38443');
      octx.fillStyle = woodGrad;
      roundedRectPath(octx, ox, oy, outerW, outerH, 22);
      octx.fill();

      // Subtle woodgrain lines & cute knots on frame
      octx.save();
      roundedRectPath(octx, ox, oy, outerW, outerH, 22);
      octx.clip();
      octx.strokeStyle = 'rgba(122, 68, 22, 0.16)';
      octx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const gy = oy + (i / 15) * outerH;
        octx.beginPath();
        octx.moveTo(ox, gy);
        octx.bezierCurveTo(
          ox + outerW * 0.35,
          gy + Math.sin(i * 1.9) * 5,
          ox + outerW * 0.65,
          gy - Math.cos(i * 2.3) * 5,
          ox + outerW,
          gy + Math.sin(i) * 3
        );
        octx.stroke();
      }
      octx.fillStyle = 'rgba(128, 72, 24, 0.24)';
      octx.beginPath();
      octx.ellipse(ox + framePad * 0.5, oy + outerH * 0.28, 6, 4, 0.3, 0, Math.PI * 2);
      octx.ellipse(ox + outerW - framePad * 0.52, oy + outerH * 0.72, 7, 4, -0.4, 0, Math.PI * 2);
      octx.ellipse(ox + outerW * 0.25, oy + outerH - framePad * 0.45, 5, 3, 0.1, 0, Math.PI * 2);
      octx.fill();
      octx.restore();

      // Frame outer stroke & top bevel highlight
      octx.strokeStyle = '#7b491c';
      octx.lineWidth = 3;
      roundedRectPath(octx, ox, oy, outerW, outerH, 22);
      octx.stroke();

      octx.strokeStyle = 'rgba(255, 240, 208, 0.48)';
      octx.lineWidth = 2;
      roundedRectPath(octx, ox + 3, oy + 3, outerW - 6, outerH - 6, 19);
      octx.stroke();

      // Recessed interior cavity wall
      octx.fillStyle = '#9c7244';
      roundedRectPath(octx, bx - 3, by - 3, boardW + 6, boardH + 6, 12);
      octx.fill();

      // Parchment board surface
      const paperGrad = octx.createLinearGradient(bx, by, bx + boardW, by + boardH);
      paperGrad.addColorStop(0, '#f6f1e5');
      paperGrad.addColorStop(1, '#eae3d2');
      octx.fillStyle = paperGrad;
      roundedRectPath(octx, bx, by, boardW, boardH, 10);
      octx.fill();

      // Draw individual cavity cells (skipping masked corner notches so frame fills them neatly!)
      for (let r = 0; r < board.rows; r++) {
        for (let c = 0; c < board.cols; c++) {
          const cx = bx + c * cellSize;
          const cy = by + r * cellSize;
          if (!board.mask[r][c]) {
            octx.fillStyle = '#c88d50';
            roundedRectPath(octx, cx + 1, cy + 1, cellSize - 2, cellSize - 2, 9);
            octx.fill();
            octx.strokeStyle = '#8b5726';
            octx.lineWidth = 2;
            octx.stroke();
            octx.fillStyle = 'rgba(92, 54, 18, 0.35)';
            octx.beginPath();
            octx.arc(cx + cellSize * 0.5, cy + cellSize * 0.5, 4, 0, Math.PI * 2);
            octx.fill();
            continue;
          }
          octx.strokeStyle = 'rgba(130, 108, 76, 0.2)';
          octx.lineWidth = 1.25;
          octx.strokeRect(cx + 0.5, cy + 0.5, cellSize - 1, cellSize - 1);

          if ((r * 3 + c * 5) % 2 === 0) {
            drawDoodleMonster(octx, cx + cellSize * 0.5, cy + cellSize * 0.52, cellSize * 0.26, r * 11 + c * 7);
          }
        }
      }

      // Soft recessed inner top shadow along board rim
      const insetGrad = octx.createLinearGradient(bx, by, bx, by + 14);
      insetGrad.addColorStop(0, 'rgba(92, 62, 30, 0.22)');
      insetGrad.addColorStop(1, 'rgba(92, 62, 30, 0)');
      octx.fillStyle = insetGrad;
      octx.fillRect(bx, by, boardW, 14);

      // Subtle corner brass pins on wooden frame
      const pinPositions = [
        [ox + 12, oy + 12],
        [ox + outerW - 12, oy + 12],
        [ox + 12, oy + outerH - 12],
        [ox + outerW - 12, oy + outerH - 12],
      ];
      for (const [px, py] of pinPositions) {
        octx.fillStyle = '#9c6b36';
        octx.beginPath();
        octx.arc(px, py, 3.6, 0, Math.PI * 2);
        octx.fill();
        octx.fillStyle = '#f2cb8a';
        octx.beginPath();
        octx.arc(px - 0.8, py - 0.8, 1.4, 0, Math.PI * 2);
        octx.fill();
      }
    }
    cachedBoardCanvas = off;
    cachedBoardKey = key;
  }

  ctx.drawImage(cachedBoardCanvas, outerX - cacheMargin, outerY - cacheMargin);

  // Target hint glowing outline inside board (animated)
  if (hint) {
    const pulse = 0.55 + Math.sin(time * 5.2) * 0.35;
    const pal = MONSTER_PALETTES[hint.colorId];
    ctx.save();
    for (const cell of hint.cells) {
      const hx = boardX + cell.x * cellSize;
      const hy = boardY + cell.y * cellSize;
      ctx.fillStyle = `${pal.top}38`;
      roundedRectPath(ctx, hx + 3, hy + 3, cellSize - 6, cellSize - 6, 8);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 198, 42, ${pulse})`;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([7, 5]);
      roundedRectPath(ctx, hx + 4, hy + 4, cellSize - 8, cellSize - 8, 7);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawDoodleMonster(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, seed: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(116, 128, 114, 0.25)';
  ctx.fillStyle = 'rgba(130, 146, 130, 0.14)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // tiny ears/horns
  if (seed % 3 === 0) {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.65, cy - r * 0.6);
    ctx.lineTo(cx - r * 0.9, cy - r * 1.15);
    ctx.lineTo(cx - r * 0.25, cy - r * 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.65, cy - r * 0.6);
    ctx.lineTo(cx + r * 0.9, cy - r * 1.15);
    ctx.lineTo(cx + r * 0.25, cy - r * 0.9);
    ctx.stroke();
  }
  // sleepy eyes
  ctx.beginPath();
  ctx.arc(cx - r * 0.32, cy - r * 0.1, 1.5, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.32, cy - r * 0.1, 1.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(104, 118, 104, 0.28)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.15, r * 0.28, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw the recycling scrap bin ("Tong Sisa") in the bottom-right corner of the tabletop.
 */
function drawScrapBin(ctx: CanvasRenderingContext2D, layout: SceneLayout, active: boolean, overBin: boolean, time: number): void {
  const { binX, binY, binW, binH } = layout;
  ctx.save();
  const scale = overBin ? 1.09 + Math.sin(time * 14) * 0.025 : active ? 1.02 : 1;
  ctx.translate(binX + binW / 2, binY + binH / 2);
  ctx.scale(scale, scale);

  // Drop shadow
  ctx.fillStyle = 'rgba(30, 62, 46, 0.16)';
  roundedRectPath(ctx, -binW / 2 + 2, -binH / 2 + 6, binW, binH, 16);
  ctx.fill();

  // Tray pad
  ctx.fillStyle = overBin ? 'rgba(244, 103, 92, 0.28)' : 'rgba(255, 250, 238, 0.65)';
  ctx.strokeStyle = overBin ? '#c9342c' : 'rgba(128, 94, 54, 0.5)';
  ctx.lineWidth = overBin ? 3 : 2;
  ctx.setLineDash(overBin ? [] : [6, 5]);
  roundedRectPath(ctx, -binW / 2, -binH / 2, binW, binH, 16);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  // Cute mini recycling bin icon
  const iconY = -7;
  ctx.fillStyle = overBin ? '#e64c44' : '#7b9987';
  roundedRectPath(ctx, -15, iconY - 6, 30, 26, 6);
  ctx.fill();
  // Lid
  ctx.fillStyle = overBin ? '#ff7d75' : '#96b5a2';
  roundedRectPath(ctx, -18, iconY - 12, 36, 7, 3.5);
  ctx.fill();
  // Vertical ribs
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, iconY - 1);
  ctx.lineTo(-6, iconY + 14);
  ctx.moveTo(6, iconY - 1);
  ctx.lineTo(6, iconY + 14);
  ctx.stroke();

  // Label
  ctx.fillStyle = overBin ? '#9c1f1a' : '#4d6658';
  ctx.font = `700 ${layout.isCompact ? 10 : 11}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Tong Sisa', 0, binH / 2 - 12);
  ctx.restore();
}

/**
 * Draw persistent monster blood splatters on the tabletop/board/blocks.
 */
function drawSplatter(ctx: CanvasRenderingContext2D, s: SplatterDecal, scale = 1): void {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.rotation);
  ctx.scale(scale, scale);
  ctx.globalAlpha = s.alpha;

  // Main glossy goo puddle
  ctx.fillStyle = s.color;
  ctx.beginPath();
  ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
  ctx.fill();

  for (const b of s.blobs) {
    ctx.beginPath();
    ctx.arc(b.dx, b.dy, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dark wet rim
  ctx.strokeStyle = s.darkColor;
  ctx.lineWidth = 1.1;
  ctx.globalAlpha = s.alpha * 0.45;
  ctx.beginPath();
  ctx.arc(0, 0, s.radius * 0.92, 0.2, Math.PI * 1.1);
  ctx.stroke();

  // Tiny glossy specular dot
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.globalAlpha = s.alpha * 0.7;
  ctx.beginPath();
  ctx.arc(-s.radius * 0.3, -s.radius * 0.32, Math.max(1.5, s.radius * 0.22), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Compute mood for each monster block dynamically.
 */
function resolveBlockMood(block: MonsterBlock, state: RenderContextState): FaceMood {
  if (state.cutPlan && state.cutPlan.blockId === block.id) {
    return 'panic';
  }
  if (block.moodOverride && block.moodTimer > 0) {
    return block.moodOverride;
  }
  if (state.victoryPulse > 0) {
    return 'celebrate';
  }
  if (block.isFrankenstein) {
    return 'frankenstein';
  }
  if (state.draggingBlockId === block.id) {
    return 'curious';
  }
  if (block.boardX !== null) {
    return 'happy';
  }
  return 'happy';
}

/**
 * Draw one adorable chunky painted-wood monster polyomino block with:
 * - soft drop shadow + extruded 3D side edge
 * - per-cell woodgrain painted colors (supporting multi-color Frankenstein patchwork!)
 * - cute waving stubby arms/hands
 * - expressive animated face (blinking, gazing, smiling, panic crying, Frankenstein grin!)
 * - visible zigzag surgical X-stitches + metallic bolts on Frankenstein blocks!
 */
function drawMonsterBlock(
  ctx: CanvasRenderingContext2D,
  block: MonsterBlock,
  state: RenderContextState,
  splattersOnBlock: SplatterDecal[]
): void {
  const { cellSize } = state.layout;
  const bounds = getBlockBounds(block.cells);
  const blockW = bounds.width * cellSize;
  const blockH = bounds.height * cellSize;
  const centerX = block.renderX + blockW / 2;
  const centerY = block.renderY + blockH / 2;

  const isCutTarget = state.cutPlan?.blockId === block.id;
  const isHovered = state.hoveredBlockId === block.id && !state.cutPlan;
  const isSelected = state.selectedBlockId === block.id && !state.cutPlan;
  const mood = resolveBlockMood(block, state);
  const thickness = Math.max(6, Math.round(cellSize * 0.13)) + block.lift * 4;
  const neighbors = getCellNeighbors(block.cells);
  const pad = Math.max(2, cellSize * 0.045);

  ctx.save();
  ctx.translate(centerX, centerY);

  // Subtle idle breathing / panic shake / gentle hover wiggle
  const breathe = Math.sin(state.time * 2.6 + block.seed) * 0.012;
  const panicShakeX = mood === 'panic' ? Math.sin(state.time * 52) * 3.5 : mood === 'wince' ? Math.sin(state.time * 40) * 2 : 0;
  const panicShakeY = mood === 'panic' ? Math.cos(state.time * 46) * 2.5 : 0;
  const liftScale = 1 + block.lift * 0.045 + (isHovered && state.tool === 'move' ? 0.025 : 0);
  ctx.translate(panicShakeX, panicShakeY - block.lift * 9);
  ctx.scale(block.scaleX * liftScale * (1 + breathe), block.scaleY * liftScale * (1 - breathe));
  if (block.wiggle > 0.01) {
    ctx.rotate(Math.sin(state.time * 22 + block.seed) * block.wiggle * 0.09);
  }
  ctx.translate(-blockW / 2, -blockH / 2);

  // 1. Soft shadow beneath block
  ctx.save();
  ctx.fillStyle = block.lift > 0.2 ? 'rgba(26, 52, 38, 0.26)' : 'rgba(28, 56, 40, 0.19)';
  const shadowOffX = 3 + block.lift * 9;
  const shadowOffY = thickness + 4 + block.lift * 12;
  for (const c of block.cells) {
    roundedRectPath(
      ctx,
      c.x * cellSize + pad + shadowOffX,
      c.y * cellSize + pad + shadowOffY,
      cellSize - pad * 2,
      cellSize - pad * 2,
      10
    );
    ctx.fill();
  }
  ctx.restore();

  // 2. Cute stubby waving arms/hands sticking out from sides!
  drawMonsterArms(ctx, block, cellSize, mood, state.time, isCutTarget);

  // 3. Frankenstein metallic neck-bolts on outer sides of stitched mismatched monsters!
  if (block.isFrankenstein) {
    drawFrankensteinBolts(ctx, block, cellSize, state.time);
  }

  // 4. Extruded 3D side walls (unified silhouette without internal seams!)
  for (let i = 0; i < block.cells.length; i++) {
    const c = block.cells[i];
    const pal = MONSTER_PALETTES[block.cellColors[i]];
    const nb = neighbors.get(cellKey(c.x, c.y))!;
    const x = c.x * cellSize + (nb.left ? -0.5 : pad);
    const y = c.y * cellSize + (nb.top ? -0.5 : pad);
    const w = cellSize - (nb.left ? -0.5 : pad) - (nb.right ? -0.5 : pad);
    const h = cellSize - (nb.top ? -0.5 : pad) - (nb.bottom ? -0.5 : pad);

    ctx.fillStyle = pal.outline;
    roundedRectPath(ctx, x - 2, y + thickness - 1, w + 4, h + 3, 9);
    ctx.fill();
  }
  for (let i = 0; i < block.cells.length; i++) {
    const c = block.cells[i];
    const pal = MONSTER_PALETTES[block.cellColors[i]];
    const nb = neighbors.get(cellKey(c.x, c.y))!;
    const x = c.x * cellSize + (nb.left ? -0.5 : pad);
    const y = c.y * cellSize + (nb.top ? -0.5 : pad);
    const w = cellSize - (nb.left ? -0.5 : pad) - (nb.right ? -0.5 : pad);
    const h = cellSize - (nb.top ? -0.5 : pad) - (nb.bottom ? -0.5 : pad);

    ctx.fillStyle = pal.side;
    roundedRectPath(ctx, x, y + thickness, w, h, nb.bottom && nb.left && nb.right ? 0 : 8);
    ctx.fill();
  }

  // 5. Outer contour border on top layer (unified toy silhouette — zero internal border lines!)
  for (let i = 0; i < block.cells.length; i++) {
    const c = block.cells[i];
    const pal = MONSTER_PALETTES[block.cellColors[i]];
    const nb = neighbors.get(cellKey(c.x, c.y))!;
    const x = c.x * cellSize + (nb.left ? -0.5 : pad);
    const y = c.y * cellSize + (nb.top ? -0.5 : pad);
    const w = cellSize - (nb.left ? -0.5 : pad) - (nb.right ? -0.5 : pad);
    const h = cellSize - (nb.top ? -0.5 : pad) - (nb.bottom ? -0.5 : pad);

    ctx.fillStyle = pal.outline;
    roundedRectPath(ctx, x - 2.2, y - 2.2, w + 4.4, h + 4.4, 9);
    ctx.fill();
  }

  // 6. Seamless painted woodgrain top faces (per cell so Frankenstein patchwork looks SO charming!)
  for (let i = 0; i < block.cells.length; i++) {
    const c = block.cells[i];
    const pal = MONSTER_PALETTES[block.cellColors[i]];
    const nb = neighbors.get(cellKey(c.x, c.y))!;
    const x = c.x * cellSize + (nb.left ? -0.6 : pad);
    const y = c.y * cellSize + (nb.top ? -0.6 : pad);
    const w = cellSize - (nb.left ? -0.6 : pad) - (nb.right ? -0.6 : pad);
    const h = cellSize - (nb.top ? -0.6 : pad) - (nb.bottom ? -0.6 : pad);

    // Flat vibrant painted wood tone + top/bottom edge shading for seamless joins!
    ctx.fillStyle = pal.top;
    const hasOuterCorner = !nb.top || !nb.left || !nb.right || !nb.bottom;
    if (hasOuterCorner) {
      roundedRectPath(ctx, x, y, w, h, 7);
      ctx.fill();
    } else {
      ctx.fillRect(x, y, w, h);
    }

    // Gentle brushed horizontal woodgrain strokes (super fast, no clip()!)
    ctx.fillStyle = pal.grain;
    for (let s = 1; s <= 4; s++) {
      const sy = y + (s / 5) * h;
      ctx.fillRect(x + 2, sy, w - 4, 1.5);
    }

    // Crisp top bevel glossy highlight on exposed top edges only
    if (!nb.top) {
      ctx.fillStyle = pal.topLight;
      ctx.fillRect(x + 4, y + 1, w - 8, Math.max(4, cellSize * 0.085));
    }
    // Subtle lower shade on exposed bottom edges only
    if (!nb.bottom) {
      ctx.fillStyle = pal.topDark;
      ctx.fillRect(x + 3, y + h - Math.max(4, cellSize * 0.08), w - 6, Math.max(4, cellSize * 0.08));
    }
  }

  // Selection halo ring (when selected for Rotate / Cut)
  if (isSelected) {
    ctx.save();
    ctx.strokeStyle = '#ffcb3d';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    for (const c of block.cells) {
      roundedRectPath(ctx, c.x * cellSize + 1, c.y * cellSize + 1, cellSize - 2, cellSize - 2, 9);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Visible surgical zigzag X-stitches along sewn internal seams!
  if (block.stitchedEdges.length > 0) {
    drawStitchedSeams(ctx, block, cellSize, state.time);
  }

  // 8. Splatters that hit this neighboring block!
  for (const sp of splattersOnBlock) {
    drawSplatter(ctx, { ...sp, x: sp.localX ?? 0, y: sp.localY ?? 0 }, 0.72);
  }

  // 9. Cute expressive cartoon face!
  drawMonsterFace(ctx, block, cellSize, mood, state);

  // 10. Manual Cut Mode hover preview line!
  if (state.tool === 'cut' && !state.cutPlan && state.manualCutHover?.blockId === block.id) {
    drawManualCutLinePreview(ctx, block, state.manualCutHover.line, cellSize, state.time);
  }

  ctx.restore();
}

function drawMonsterArms(
  ctx: CanvasRenderingContext2D,
  block: MonsterBlock,
  cellSize: number,
  mood: FaceMood,
  time: number,
  isCutTarget: boolean
): void {
  const pal = MONSTER_PALETTES[block.primaryColor];
  const anchor = findFaceAnchor(block.cells);
  const { width, height } = getBlockBounds(block.cells);
  const armBaseY = anchor.y * cellSize + cellSize * 0.45;
  const armLen = cellSize * (isCutTarget ? 0.56 : 0.34);
  const armThickness = Math.max(7, cellSize * 0.14);

  const panicWave = mood === 'panic' ? Math.sin(time * 22 + block.seed) * 0.65 : mood === 'celebrate' ? Math.sin(time * 10 + block.seed) * 0.45 : Math.sin(time * 3.4 + block.seed) * 0.16;

  // Pick left-most cell and right-most cell near armBaseY for organic attachment
  let leftX = 0;
  let rightX = width * cellSize;
  const rowY = Math.round(anchor.y);
  const rowCells = block.cells.filter((c) => c.y === rowY);
  if (rowCells.length > 0) {
    leftX = Math.min(...rowCells.map((c) => c.x)) * cellSize + 3;
    rightX = (Math.max(...rowCells.map((c) => c.x)) + 1) * cellSize - 3;
  }

  // Only show full waving arms when block is big enough or in active states so tiny 1-cell pieces stay tidy
  if (block.cells.length === 1 && !isCutTarget && mood !== 'celebrate' && mood !== 'frankenstein') {
    // tiny cute stub hands
  }

  const drawArm = (sx: number, sy: number, side: -1 | 1, angle: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.lineCap = 'round';

    // Outline
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = armThickness + 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(side * armLen, -armLen * (mood === 'panic' || mood === 'celebrate' ? 0.65 : 0.08));
    ctx.stroke();

    // Fill arm
    ctx.strokeStyle = pal.arm;
    ctx.lineWidth = armThickness;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(side * armLen, -armLen * (mood === 'panic' || mood === 'celebrate' ? 0.65 : 0.08));
    ctx.stroke();

    // Cute rounded little fist/hand
    const hx = side * armLen;
    const hy = -armLen * (mood === 'panic' || mood === 'celebrate' ? 0.65 : 0.08);
    ctx.fillStyle = pal.topLight;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, armThickness * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  drawArm(leftX, Math.min(armBaseY, height * cellSize - 10), -1, -panicWave);
  drawArm(rightX, Math.min(armBaseY, height * cellSize - 10), 1, panicWave);
}

function drawFrankensteinBolts(
  ctx: CanvasRenderingContext2D,
  block: MonsterBlock,
  cellSize: number,
  time: number
): void {
  const { width } = getBlockBounds(block.cells);
  const topRow = Math.min(...block.cells.map((c) => c.y));
  const rowCells = block.cells.filter((c) => c.y === topRow);
  const lx = Math.min(...rowCells.map((c) => c.x)) * cellSize + 2;
  const rx = (Math.max(...rowCells.map((c) => c.x)) + 1) * cellSize - 2;
  const by = topRow * cellSize + cellSize * 0.3;

  const drawBolt = (x: number, y: number, side: -1 | 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#8b9ca8';
    ctx.strokeStyle = '#33414a';
    ctx.lineWidth = 2;
    // Neck shaft
    ctx.fillRect(side === -1 ? -8 : 0, -4, 8, 8);
    ctx.strokeRect(side === -1 ? -8 : 0, -4, 8, 8);
    // Bolt cap
    ctx.fillStyle = '#c4d2dc';
    roundedRectPath(ctx, side === -1 ? -14 : 6, -8, 8, 16, 3);
    ctx.fill();
    ctx.stroke();
    // Subtle tiny lime electric glint
    const glint = 0.5 + Math.sin(time * 7 + block.seed) * 0.5;
    if (glint > 0.72) {
      ctx.fillStyle = '#b4ff5c';
      ctx.beginPath();
      ctx.arc(side === -1 ? -10 : 10, -11, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  if (width >= 1) {
    drawBolt(lx, by, -1);
    drawBolt(rx, by, 1);
  }
}

function drawStitchedSeams(
  ctx: CanvasRenderingContext2D,
  block: MonsterBlock,
  cellSize: number,
  time: number
): void {
  ctx.save();
  for (const edge of block.stitchedEdges) {
    const horizontal = edge.ay === edge.by;
    const x1 = horizontal ? Math.max(edge.ax, edge.bx) * cellSize : edge.ax * cellSize;
    const y1 = horizontal ? edge.ay * cellSize : Math.max(edge.ay, edge.by) * cellSize;
    const x2 = horizontal ? x1 : x1 + cellSize;
    const y2 = horizontal ? y1 + cellSize : y1;

    // Dark surgical seam crease line
    ctx.strokeStyle = edge.isFrankenstein ? 'rgba(34, 24, 18, 0.72)' : 'rgba(60, 42, 24, 0.42)';
    ctx.lineWidth = edge.isFrankenstein ? 3.2 : 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Cross-stitch X marks!
    const stitchCount = edge.isFrankenstein ? 4 : 3;
    const stitchLen = edge.isFrankenstein ? cellSize * 0.14 : cellSize * 0.1;
    ctx.lineCap = 'round';
    for (let i = 0; i < stitchCount; i++) {
      const t = (i + 0.5) / stitchCount;
      const mx = x1 + (x2 - x1) * t;
      const my = y1 + (y2 - y1) * t;

      // Tiny thread hole dots
      ctx.fillStyle = '#2c2017';
      if (horizontal) {
        ctx.beginPath();
        ctx.arc(mx - stitchLen, my, 1.8, 0, Math.PI * 2);
        ctx.arc(mx + stitchLen, my, 1.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(mx, my - stitchLen, 1.8, 0, Math.PI * 2);
        ctx.arc(mx, my + stitchLen, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Thread stroke (dark staples for Frankenstein, warm cream thread for same-color)
      const wobble = edge.isFrankenstein ? Math.sin(time * 3 + i) * 0.4 : 0;
      ctx.strokeStyle = edge.isFrankenstein ? '#222b25' : '#fff5df';
      ctx.lineWidth = edge.isFrankenstein ? 2.6 : 2;
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(mx - stitchLen, my - 3 + wobble);
        ctx.lineTo(mx + stitchLen, my + 3 - wobble);
        if (edge.isFrankenstein) {
          ctx.moveTo(mx - stitchLen, my + 3);
          ctx.lineTo(mx + stitchLen, my - 3);
        }
      } else {
        ctx.moveTo(mx - 3 + wobble, my - stitchLen);
        ctx.lineTo(mx + 3 - wobble, my + stitchLen);
        if (edge.isFrankenstein) {
          ctx.moveTo(mx + 3, my - stitchLen);
          ctx.lineTo(mx - 3, my + stitchLen);
        }
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMonsterFace(
  ctx: CanvasRenderingContext2D,
  block: MonsterBlock,
  cellSize: number,
  mood: FaceMood,
  state: RenderContextState
): void {
  const pal = MONSTER_PALETTES[block.primaryColor];
  const anchor = findFaceAnchor(block.cells);
  const cx = (anchor.x + 0.5) * cellSize;
  const cy = (anchor.y + 0.5) * cellSize;
  const eyeGap = anchor.wide ? cellSize * 0.28 : cellSize * 0.17;
  const eyeR = anchor.wide ? cellSize * 0.145 : cellSize * 0.115;

  // Periodic blinking
  const blinkCycle = (state.time + block.seed * 0.73) % 3.8;
  const isBlinking = mood === 'happy' && blinkCycle > 3.62;

  ctx.save();
  ctx.translate(cx, cy);

  // Rosy cheeks
  ctx.fillStyle = pal.cheek;
  ctx.globalAlpha = mood === 'panic' ? 0.35 : 0.75;
  ctx.beginPath();
  ctx.ellipse(-eyeGap - eyeR * 0.5, eyeR * 1.15, eyeR * 0.55, eyeR * 0.36, 0, 0, Math.PI * 2);
  ctx.ellipse(eyeGap + eyeR * 0.5, eyeR * 1.15, eyeR * 0.55, eyeR * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Gaze toward pointer subtly when curious or happy
  const blockWorldCenterX = block.renderX + cx;
  const blockWorldCenterY = block.renderY + cy;
  const dx = state.pointerX - blockWorldCenterX;
  const dy = state.pointerY - blockWorldCenterY;
  const dist = Math.hypot(dx, dy) || 1;
  const lookX = Math.min(1, dist / 180) * (dx / dist) * (eyeR * 0.3);
  const lookY = Math.min(1, dist / 180) * (dy / dist) * (eyeR * 0.25);

  if (mood === 'panic' || mood === 'wince') {
    // Dramatic crying `> <` eyes + teardrops + sweat drop!
    ctx.strokeStyle = '#1f1612';
    ctx.lineWidth = Math.max(2.6, cellSize * 0.055);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Left >
    ctx.beginPath();
    ctx.moveTo(-eyeGap - eyeR * 0.85, -eyeR * 0.55);
    ctx.lineTo(-eyeGap + eyeR * 0.2, -eyeR * 0.05);
    ctx.lineTo(-eyeGap - eyeR * 0.85, eyeR * 0.45);
    ctx.stroke();

    // Right <
    ctx.beginPath();
    ctx.moveTo(eyeGap + eyeR * 0.85, -eyeR * 0.55);
    ctx.lineTo(eyeGap - eyeR * 0.2, -eyeR * 0.05);
    ctx.lineTo(eyeGap + eyeR * 0.85, eyeR * 0.45);
    ctx.stroke();

    // Streaming tears!
    ctx.fillStyle = '#53d1ff';
    ctx.strokeStyle = '#1d7699';
    ctx.lineWidth = 1.2;
    const tearBounce = Math.sin(state.time * 18) * 3;
    ctx.beginPath();
    ctx.ellipse(-eyeGap - eyeR * 0.2, eyeR * 0.9 + tearBounce * 0.4, eyeR * 0.28, eyeR * 0.52, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(eyeGap + eyeR * 0.2, eyeR * 0.9 - tearBounce * 0.4, eyeR * 0.28, eyeR * 0.52, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sweat drop on forehead
    if (mood === 'panic') {
      ctx.fillStyle = '#75e3ff';
      ctx.beginPath();
      ctx.moveTo(eyeGap * 1.45, -eyeR * 1.9);
      ctx.quadraticCurveTo(eyeGap * 1.85, -eyeR * 1.0, eyeGap * 1.45, -eyeR * 0.9);
      ctx.quadraticCurveTo(eyeGap * 1.05, -eyeR * 1.0, eyeGap * 1.45, -eyeR * 1.9);
      ctx.fill();
    }

    // Wide open screaming mouth with cute teeth + tongue!
    const mouthW = eyeGap * 1.45;
    const mouthH = eyeR * (mood === 'panic' ? 1.45 : 0.95);
    ctx.fillStyle = '#2d161a';
    ctx.strokeStyle = '#1a0c0f';
    ctx.lineWidth = 2;
    roundedRectPath(ctx, -mouthW / 2, eyeR * 0.72, mouthW, mouthH, 6);
    ctx.fill();
    ctx.stroke();

    // Teeth row
    ctx.fillStyle = '#fff9f2';
    ctx.fillRect(-mouthW * 0.38, eyeR * 0.75, mouthW * 0.76, mouthH * 0.28);

    // Pink tongue
    ctx.fillStyle = '#ff6b8b';
    ctx.beginPath();
    ctx.ellipse(0, eyeR * 0.72 + mouthH * 0.78, mouthW * 0.28, mouthH * 0.24, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'celebrate' || (block.boardX !== null && !isBlinking && mood === 'happy')) {
    // Super cozy happy smiling eyes (`^ ^`) or wide open cute eyes
    const cozyEyes = mood === 'celebrate' || (block.seed % 2 === 0 && block.boardX !== null);
    if (cozyEyes) {
      ctx.strokeStyle = '#1f1612';
      ctx.lineWidth = Math.max(2.4, cellSize * 0.05);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-eyeGap, eyeR * 0.1, eyeR * 0.65, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(eyeGap, eyeR * 0.1, eyeR * 0.65, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else {
      drawCuteOpenEyes(ctx, eyeGap, eyeR, lookX, lookY, false);
    }

    // Happy wide grin
    ctx.fillStyle = '#2d161a';
    ctx.strokeStyle = '#1f1612';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, eyeR * 0.65, eyeR * 0.9, 0.08, Math.PI - 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (mood === 'frankenstein') {
    // Mischievous adorable Frankenstein face: mismatched cute googly eyes + stitched brow + goofy grin!
    drawCuteOpenEyes(ctx, eyeGap, eyeR, lookX, lookY, true);

    // Cute heavy flat brow stitch over eyes
    ctx.strokeStyle = '#222624';
    ctx.lineWidth = Math.max(2.2, cellSize * 0.045);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-eyeGap - eyeR * 0.9, -eyeR * 1.1);
    ctx.lineTo(-eyeGap + eyeR * 0.7, -eyeR * 0.95);
    ctx.moveTo(eyeGap - eyeR * 0.7, -eyeR * 0.92);
    ctx.lineTo(eyeGap + eyeR * 0.9, -eyeR * 1.15);
    ctx.stroke();

    // Goofy stitched smile
    ctx.strokeStyle = '#1e1c1a';
    ctx.lineWidth = Math.max(2.2, cellSize * 0.045);
    ctx.beginPath();
    ctx.moveTo(-eyeGap * 0.78, eyeR * 0.95);
    ctx.quadraticCurveTo(0, eyeR * 1.55, eyeGap * 0.78, eyeR * 0.92);
    ctx.stroke();
    // Little tiny mouth stitch ticks
    for (const tx of [-eyeGap * 0.42, 0, eyeGap * 0.42]) {
      ctx.beginPath();
      ctx.moveTo(tx, eyeR * 1.02);
      ctx.lineTo(tx, eyeR * 1.42);
      ctx.stroke();
    }
  } else {
    // Default curious / happy blinking eyes
    if (isBlinking) {
      ctx.strokeStyle = '#1f1612';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-eyeGap - eyeR * 0.6, -eyeR * 0.1);
      ctx.lineTo(-eyeGap + eyeR * 0.6, -eyeR * 0.1);
      ctx.moveTo(eyeGap - eyeR * 0.6, -eyeR * 0.1);
      ctx.lineTo(eyeGap + eyeR * 0.6, -eyeR * 0.1);
      ctx.stroke();
    } else {
      drawCuteOpenEyes(ctx, eyeGap, eyeR, lookX, lookY, false);
    }
    ctx.strokeStyle = '#1f1612';
    ctx.lineWidth = Math.max(2, cellSize * 0.04);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (mood === 'curious') {
      ctx.arc(0, eyeR * 1.0, eyeR * 0.42, 0, Math.PI * 2);
    } else {
      ctx.arc(0, eyeR * 0.55, eyeR * 0.7, 0.25, Math.PI - 0.25);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawCuteOpenEyes(
  ctx: CanvasRenderingContext2D,
  eyeGap: number,
  eyeR: number,
  lookX: number,
  lookY: number,
  mismatched: boolean
): void {
  const leftR = mismatched ? eyeR * 1.12 : eyeR;
  const rightR = mismatched ? eyeR * 0.88 : eyeR;

  // White sclera
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1e1612';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.arc(-eyeGap, -eyeR * 0.12, leftR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(eyeGap, -eyeR * 0.12, rightR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dark pupils
  ctx.fillStyle = '#1e1612';
  ctx.beginPath();
  ctx.arc(-eyeGap + lookX, -eyeR * 0.12 + lookY, leftR * 0.52, 0, Math.PI * 2);
  ctx.arc(eyeGap + lookX, -eyeR * 0.12 + lookY, rightR * 0.52, 0, Math.PI * 2);
  ctx.fill();

  // Crisp cartoon catchlight sparkles
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-eyeGap + lookX - leftR * 0.2, -eyeR * 0.12 + lookY - leftR * 0.22, leftR * 0.2, 0, Math.PI * 2);
  ctx.arc(eyeGap + lookX - rightR * 0.2, -eyeR * 0.12 + lookY - rightR * 0.22, rightR * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawManualCutLinePreview(
  ctx: CanvasRenderingContext2D,
  block: MonsterBlock,
  line: CutLine,
  cellSize: number,
  time: number
): void {
  const { width, height } = getBlockBounds(block.cells);
  ctx.save();
  ctx.strokeStyle = '#ff3b30';
  ctx.lineWidth = 4;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -time * 36;
  ctx.beginPath();
  if (line.axis === 'vertical') {
    const x = line.index * cellSize;
    ctx.moveTo(x, -10);
    ctx.lineTo(x, height * cellSize + 10);
  } else {
    const y = line.index * cellSize;
    ctx.moveTo(-10, y);
    ctx.lineTo(width * cellSize + 10, y);
  }
  ctx.stroke();

  // Cute mini scissor badge at end of cut line
  const bx = line.axis === 'vertical' ? line.index * cellSize : width * cellSize + 10;
  const by = line.axis === 'vertical' ? -10 : line.index * cellSize;
  drawMiniScissors(ctx, bx, by, line.axis === 'vertical' ? Math.PI / 2 : 0, 0.72, Math.abs(Math.sin(time * 8)) * 0.35);
  ctx.restore();
}

/**
 * Draw glowing interactive seams between adjacent blocks in Stitch ("Jahit") mode!
 */
function drawStitchSeams(
  ctx: CanvasRenderingContext2D,
  seams: StitchSeam[],
  hovered: StitchSeam | null,
  time: number
): void {
  for (const seam of seams) {
    const isHov = hovered && hovered.blockAId === seam.blockAId && hovered.blockBId === seam.blockBId;
    const pulse = 0.68 + Math.sin(time * 6.5) * 0.3;

    ctx.save();
    for (const seg of seam.segments) {
      ctx.strokeStyle = seam.isFrankenstein
        ? `rgba(116, 255, 118, ${isHov ? 1 : pulse})`
        : `rgba(255, 214, 92, ${isHov ? 1 : pulse})`;
      ctx.lineWidth = isHov ? 9 : 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      ctx.strokeStyle = '#1f2922';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }

    // Center badge showing Needle icon + "DAUR ULANG" cue if mismatched!
    ctx.translate(seam.midX, seam.midY);
    const bScale = isHov ? 1.15 : 1 + Math.sin(time * 5) * 0.05;
    ctx.scale(bScale, bScale);
    ctx.fillStyle = seam.isFrankenstein ? '#257d3f' : '#9c6821';
    ctx.strokeStyle = '#fff9ec';
    ctx.lineWidth = 2.5;
    const label = seam.isFrankenstein ? '⚡ DAUR ULANG' : 'JAHIT';
    ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
    const tw = ctx.measureText(label).width + 16;
    roundedRectPath(ctx, -tw / 2, -13, tw, 26, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0.5);
    ctx.restore();
  }
}

/**
 * Animated sewing needle weaving along the seam during Stitch completion.
 */
function drawStitchAnimation(ctx: CanvasRenderingContext2D, anim: StitchAnimation): void {
  const { seam, progress } = anim;
  const seg = seam.segments[Math.min(seam.segments.length - 1, Math.floor(progress * seam.segments.length))];
  if (!seg) return;
  const localT = (progress * seam.segments.length) % 1;
  const nx = seg.x1 + (seg.x2 - seg.x1) * localT;
  const ny = seg.y1 + (seg.y2 - seg.y1) * localT;
  const zigzag = Math.sin(progress * Math.PI * 10) * 11;

  ctx.save();
  // Trailing glowing thread
  ctx.strokeStyle = seam.isFrankenstein ? '#a6ff4d' : '#fff2bd';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(seam.midX, seam.midY);
  ctx.lineTo(nx, ny);
  ctx.stroke();

  // Giant silver sewing needle
  ctx.translate(nx + zigzag, ny - 6);
  ctx.rotate(-Math.PI / 4 + Math.sin(progress * Math.PI * 8) * 0.2);
  ctx.strokeStyle = '#334047';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(18, 0);
  ctx.stroke();
  ctx.strokeStyle = '#e6f1f5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-21, 0);
  ctx.lineTo(17, 0);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw the dramatic metallic scissors over the dotted cut line during Cut Mode zoom!
 */
function drawCutOverlay(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
  const { cutPlan, blocks, layout, time } = state;
  if (!cutPlan) return;
  const block = blocks.find((b) => b.id === cutPlan.blockId);
  if (!block) return;

  const { cellSize } = layout;
  const primary = cutPlan.lines[0];
  if (!primary) return;

  const bounds = getBlockBounds(block.cells);
  const bx = block.renderX;
  const by = block.renderY;

  ctx.save();
  // Dotted crimson cut guide line across EVERY cut boundary
  for (const line of cutPlan.lines) {
    ctx.strokeStyle = '#fff5f5';
    ctx.lineWidth = 7;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -time * 32;
    ctx.beginPath();
    if (line.axis === 'vertical') {
      const lx = bx + line.index * cellSize;
      ctx.moveTo(lx, by - 14);
      ctx.lineTo(lx, by + bounds.height * cellSize + 14);
    } else {
      const ly = by + line.index * cellSize;
      ctx.moveTo(bx - 14, ly);
      ctx.lineTo(bx + bounds.width * cellSize + 14, ly);
    }
    ctx.stroke();

    ctx.strokeStyle = '#e62e24';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Position giant metallic scissors along the primary cut line
  const prog = cutPlan.progress;
  let sx = bx;
  let sy = by;
  let angle = 0;
  if (primary.axis === 'vertical') {
    sx = bx + primary.index * cellSize;
    sy = by + bounds.height * cellSize + 10 - prog * (bounds.height * cellSize + 20);
    angle = -Math.PI / 2;
  } else {
    sx = bx - 10 + prog * (bounds.width * cellSize + 20);
    sy = by + primary.index * cellSize;
    angle = 0;
  }

  const snip = cutPlan.isSlicing
    ? Math.abs(Math.sin(time * 28)) * 0.42
    : 0.25 + Math.sin(time * 5.2) * 0.14;
  drawMiniScissors(ctx, sx, sy, angle, Math.max(1.15, cellSize / 56), snip);
  ctx.restore();
}

function drawMiniScissors(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  openRad: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Soft shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(2, 6, 26, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawBlade = (dir: -1 | 1) => {
    ctx.save();
    ctx.rotate(dir * openRad);
    // Steel blade
    ctx.fillStyle = '#dfe9ed';
    ctx.strokeStyle = '#3e4c52';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(44, dir * 1.5);
    ctx.lineTo(36, dir * 8);
    ctx.lineTo(-4, dir * 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright glossy edge
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2, dir * 1.5);
    ctx.lineTo(40, dir * 2);
    ctx.stroke();

    // Bright orange toy handle loop
    ctx.strokeStyle = '#f26d1d';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.ellipse(-18, dir * 11, 10, 7, dir * -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#8a3406';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };

  drawBlade(-1);
  drawBlade(1);

  // Brass pivot screw
  ctx.fillStyle = '#ffd15c';
  ctx.strokeStyle = '#5c4106';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw subtle snap preview outline while dragging a block over the wooden board.
 */
function drawHoverDropGhost(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
  const { hoverDropPos, draggingBlockId, blocks, layout } = state;
  if (!hoverDropPos || !draggingBlockId) return;
  const block = blocks.find((b) => b.id === draggingBlockId);
  if (!block) return;

  const { boardX, boardY, cellSize } = layout;
  ctx.save();
  for (let i = 0; i < block.cells.length; i++) {
    const c = block.cells[i];
    const gx = hoverDropPos.x + c.x;
    const gy = hoverDropPos.y + c.y;
    const x = boardX + gx * cellSize;
    const y = boardY + gy * cellSize;
    const ok = hoverDropPos.keepMask[i];

    ctx.fillStyle = ok ? 'rgba(84, 209, 122, 0.28)' : 'rgba(240, 62, 56, 0.34)';
    ctx.strokeStyle = ok ? '#248f48' : '#b81d18';
    ctx.lineWidth = 2.5;
    ctx.setLineDash(ok ? [] : [5, 4]);
    roundedRectPath(ctx, x + 3, y + 3, cellSize - 6, cellSize - 6, 8);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticlesAndText(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
  // Pooled particles
  for (const p of state.particles) {
    if (!p.active) continue;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    if (p.kind === 'confetti') {
      ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
    } else if (p.kind === 'spark') {
      // Lightning-star spark for Frankenstein Daur Ulang!
      ctx.beginPath();
      ctx.moveTo(0, -p.size);
      ctx.lineTo(p.size * 0.35, -p.size * 0.3);
      ctx.lineTo(p.size, 0);
      ctx.lineTo(p.size * 0.35, p.size * 0.3);
      ctx.lineTo(0, p.size);
      ctx.lineTo(-p.size * 0.35, p.size * 0.3);
      ctx.lineTo(-p.size, 0);
      ctx.lineTo(-p.size * 0.35, -p.size * 0.3);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
      if (p.kind === 'blood') {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(-p.size * 0.28, -p.size * 0.28, p.size * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Floating celebratory/callout texts ("DAUR ULANG!", "KRESS!", etc.)
  for (const ft of state.floatingTexts) {
    const t = ft.life / ft.maxLife;
    const alpha = t < 0.15 ? t / 0.15 : t > 0.7 ? (1 - t) / 0.3 : 1;
    const popScale = t < 0.18 ? 0.65 + (t / 0.18) * 0.52 : 1.0;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(ft.x, ft.y);
    ctx.scale(ft.scale * popScale, ft.scale * popScale);
    ctx.font = '700 22px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ft.stroke;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, 0, 0);

    if (ft.subtext) {
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.subtext, 0, 22);
      ctx.fillStyle = '#fff9ec';
      ctx.fillText(ft.subtext, 0, 22);
    }
    ctx.restore();
  }
}

/**
 * Main scene render function called each animation frame.
 */
export function renderGameScene(ctx: CanvasRenderingContext2D, state: RenderContextState): void {
  const { width, height } = state.layout;
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Tabletop background (always fills viewport seamlessly)
  drawTabletop(ctx, width, height, state.time);

  // Camera transform for dramatic Cut Mode zoom + micro trauma shake
  ctx.save();
  const z = state.cameraZoom;
  const cx = width / 2;
  const cy = height / 2;
  ctx.translate(cx + state.shakeX, cy + state.shakeY);
  ctx.scale(z, z);
  ctx.translate(-state.cameraFocusX, -state.cameraFocusY);

  // Wooden board + parchment canvas + doodles
  drawWoodBoard(ctx, state.layout, state.board, state.hint, state.time);

  // Persistent table/board splatters (not attached to moving blocks)
  for (const s of state.splatters) {
    if (!s.attachedBlockId) {
      drawSplatter(ctx, s);
    }
  }

  // Scrap recycling bin (Tong Sisa) when playing
  if (!state.isTitle) {
    drawScrapBin(ctx, state.layout, state.draggingBlockId !== null, state.overBin, state.time);
  }

  // Ghost preview beneath dragging block
  drawHoverDropGhost(ctx, state);

  // Sort blocks so board-placed sit neatly below resting tray blocks, dragging/cut block floats on top!
  const sortedBlocks = [...state.blocks].sort((a, b) => {
    const score = (blk: MonsterBlock) => {
      if (state.cutPlan?.blockId === blk.id) return 5;
      if (state.draggingBlockId === blk.id) return 4;
      if (state.selectedBlockId === blk.id) return 3;
      if (blk.boardX === null) return 2;
      return 1;
    };
    return score(a) - score(b);
  });

  // Dim scene softly behind Cut Mode target so focus snaps immediately onto the crying monster!
  let drewCutDim = false;
  for (const blk of sortedBlocks) {
    if (state.cutPlan?.blockId === blk.id && !drewCutDim) {
      ctx.fillStyle = 'rgba(20, 36, 28, 0.34)';
      ctx.fillRect(-width, -height, width * 3, height * 3);
      drewCutDim = true;
    }
    const blockSplatters = state.splatters.filter((s) => s.attachedBlockId === blk.id);
    drawMonsterBlock(ctx, blk, state, blockSplatters);
  }

  // Stitch mode glowing seams
  if (state.tool === 'stitch' && !state.cutPlan && !state.stitchAnim) {
    drawStitchSeams(ctx, state.stitchSeams, state.hoveredSeam, state.time);
  }

  // Active sewing animation
  if (state.stitchAnim) {
    drawStitchAnimation(ctx, state.stitchAnim);
  }

  // Cut mode giant metallic scissors & dotted guide
  if (state.cutPlan) {
    drawCutOverlay(ctx, state);
  }

  // Particles & floating callouts
  drawParticlesAndText(ctx, state);

  ctx.restore();
  ctx.restore();
}
