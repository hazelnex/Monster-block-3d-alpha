import { useEffect, useState } from 'react';
import {
  Box,
  Hand,
  Lightbulb,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Shuffle,
  Sparkles,
  Undo2,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CutTechnique, CutToolId, GameSnapshot, ToolMode } from '../game/types';

export type LayoutMode = 'desktop' | 'mobile-portrait' | 'mobile-landscape';

function detectLayoutMode(): LayoutMode {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w < h * 0.92) return 'mobile-portrait';
  if (h < 560) return 'mobile-landscape';
  return 'desktop';
}

function useLayoutMode(): LayoutMode {
  const [mode, setMode] = useState<LayoutMode>(detectLayoutMode);
  useEffect(() => {
    const onResize = () => setMode(detectLayoutMode());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return mode;
}

interface HudOverlayProps {
  snap: GameSnapshot;
  cameraTilt: '3d' | 'top';
  onToggleCamera: () => void;
  onTool: (tool: ToolMode) => void;
  onSelectCutTechnique: (tool: CutToolId, technique: CutTechnique) => void;
  onSpawnBlock: () => void;
  onRotate: () => void;
  onUndo: () => void;
  onHint: () => void;
  onRestart: () => void;
  onRandomLevel: () => void;
  onNextLevel: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onGoTitle: () => void;
  onConfirmCut: () => void;
  onCancelCut: () => void;
  onHoldCutChange: (holding: boolean) => void;
}

function formatTime(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function HudOverlay({
  snap,
  cameraTilt,
  onToggleCamera,
  onTool,
  onSelectCutTechnique,
  onSpawnBlock,
  onRotate,
  onUndo,
  onHint,
  onRestart,
  onRandomLevel,
  onTogglePause,
  onToggleMute,
  onNextLevel,
  onGoTitle,
  onConfirmCut,
  onCancelCut,
  onHoldCutChange,
}: HudOverlayProps) {
  void onConfirmCut;
  const layoutMode = useLayoutMode();

  const blurAnd = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    fn();
  };

  const spawnWarningTitle = snap.spawnBlocked
    ? 'Ruang penuh! Hapus atau daur ulang balok dulu'
    : 'Tambah Monster Slime Acak';
  const spawnBtnTone = snap.spawnBlocked
    ? 'bg-[#ffe4b5] border-[#c47a1c] text-[#7a3f06]'
    : 'bg-[#dff7e6] text-[#1b6634]';

  const cutTechniques = [
    { id: 'snip' as const, tool: 'scissors' as const, label: 'Jepit', icon: Scissors, active: snap.cutTool !== 'knife' },
    {
      id: 'slice' as const,
      tool: 'knife' as const,
      label: 'Iris',
      icon: Utensils,
      active: snap.cutTool === 'knife' && snap.cutTechnique === 'slice',
    },
    {
      id: 'chop' as const,
      tool: 'knife' as const,
      label: 'Tebas',
      icon: Utensils,
      active: snap.cutTool === 'knife' && snap.cutTechnique === 'chop',
    },
  ];

  const utilityButtons = (
    <>
      <button
        type="button"
        tabIndex={-1}
        onClick={blurAnd(onToggleCamera)}
        aria-label={cameraTilt === '3d' ? 'Ubah ke Tampilan Atas' : 'Ubah ke Tampilan 3D'}
        title={cameraTilt === '3d' ? 'Tampilan Atas' : 'Tampilan 3D'}
        className={`tool-btn ${
          layoutMode === 'desktop' ? 'h-11 px-3' : layoutMode === 'mobile-landscape' ? 'w-8 h-8' : 'w-9 h-9'
        } rounded-xl flex items-center justify-center gap-1 font-display text-sm font-bold cursor-pointer whitespace-nowrap`}
      >
        <Box className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'} />
        {layoutMode === 'desktop' && <span>{cameraTilt === '3d' ? '3D' : 'Atas'}</span>}
      </button>

      <button
        type="button"
        tabIndex={-1}
        onClick={blurAnd(onHint)}
        aria-label="Petunjuk"
        title="Petunjuk (H)"
        className={`tool-btn ${
          layoutMode === 'desktop' ? 'w-11 h-11' : layoutMode === 'mobile-landscape' ? 'w-8 h-8' : 'w-9 h-9'
        } rounded-xl flex items-center justify-center cursor-pointer`}
      >
        <Lightbulb className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
      </button>

      <button
        type="button"
        tabIndex={-1}
        onClick={blurAnd(onRandomLevel)}
        aria-label="Level Acak Baru"
        title="Level Acak Baru"
        className={`tool-btn ${
          layoutMode === 'desktop' ? 'w-11 h-11' : layoutMode === 'mobile-landscape' ? 'w-8 h-8' : 'w-9 h-9'
        } rounded-xl flex items-center justify-center cursor-pointer`}
      >
        <Shuffle className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
      </button>

      <button
        type="button"
        tabIndex={-1}
        onClick={blurAnd(onRestart)}
        aria-label="Ulangi Level"
        title="Ulangi Level"
        className={`tool-btn ${
          layoutMode === 'desktop' ? 'w-11 h-11' : layoutMode === 'mobile-landscape' ? 'w-8 h-8' : 'w-9 h-9'
        } rounded-xl flex items-center justify-center cursor-pointer`}
      >
        <RotateCcw className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
      </button>

      <button
        type="button"
        tabIndex={-1}
        onClick={blurAnd(onToggleMute)}
        aria-label={snap.muted ? 'Nyalakan Suara' : 'Matikan Suara'}
        title="Suara (M)"
        className={`tool-btn ${
          layoutMode === 'desktop' ? 'w-11 h-11' : layoutMode === 'mobile-landscape' ? 'w-8 h-8' : 'w-9 h-9'
        } rounded-xl flex items-center justify-center cursor-pointer`}
      >
        {snap.muted ? (
          <VolumeX className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
        ) : (
          <Volume2 className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
        )}
      </button>

      <button
        type="button"
        tabIndex={-1}
        onClick={blurAnd(onTogglePause)}
        aria-label="Jeda"
        title="Jeda (P)"
        className={`tool-btn ${
          layoutMode === 'desktop' ? 'w-11 h-11' : layoutMode === 'mobile-landscape' ? 'w-8 h-8' : 'w-9 h-9'
        } rounded-xl flex items-center justify-center cursor-pointer`}
      >
        {snap.phase === 'paused' ? (
          <Play className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
        ) : (
          <Pause className={layoutMode === 'mobile-landscape' ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-5 sm:h-5'} />
        )}
      </button>
    </>
  );

  const isCutSession = Boolean(snap.cutActive || snap.inCutMode);
  const cutPct = Math.round(Math.max(0, Math.min(1, snap.cutProgress ?? 0)) * 100);
  const isPausedMidCut = isCutSession && Boolean(snap.cutEnteredFlesh) && !snap.cutHolding && cutPct < 100;

  const holdStart = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onHoldCutChange(true);
  };
  const holdEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onHoldCutChange(false);
  };

  const cutModeBar = isCutSession && snap.phase === 'playing' && (
    <div
      data-testid="hold-cut-bar"
      className={`mx-auto flex flex-col items-center gap-2 pointer-events-auto ${
        layoutMode === 'mobile-landscape' ? 'mb-1' : 'mb-2'
      }`}
    >
      <div className="cream-card rounded-2xl px-4 py-2 text-center min-w-[230px] sm:min-w-[280px]">
        <p className="font-display text-sm sm:text-base font-bold text-[#7c1d18]">
          {isPausedMidCut
            ? 'Tertahan di tengah! Tahan lagi untuk lanjut'
            : snap.cutEnteredFlesh
            ? 'Mengiris... lepaskan untuk berhenti di tengah'
            : snap.inCutMode
            ? 'Siap dipotong — tahan layar untuk mulai'
            : 'Tahan layar atau tombol untuk mulai memotong'}
        </p>
        <div className="mt-1.5 flex items-center gap-2">
          <div className="flex-1 h-2.5 rounded-full bg-[#e3d1b3] overflow-hidden border border-[#b89262]/60">
            <div
              className="h-full rounded-full transition-[width] duration-75"
              style={{
                width: `${cutPct}%`,
                background: snap.cutEnteredFlesh
                  ? 'linear-gradient(90deg, #ef4444, #ff6b6b)'
                  : 'linear-gradient(90deg, #f59e0b, #fbbf24)',
              }}
            />
          </div>
          <span
            data-testid="hold-cut-pct"
            className="font-display text-xs sm:text-sm font-bold text-[#5c2a10] tabular-nums w-9 text-right"
          >
            {cutPct}%
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          data-testid="hold-cut-btn"
          onPointerDown={holdStart}
          onPointerUp={holdEnd}
          onPointerCancel={holdEnd}
          onPointerLeave={holdEnd}
          onClick={(e) => {
            e.preventDefault();
            e.currentTarget.blur();
          }}
          className={`cta-cut font-display text-base sm:text-lg font-bold px-6 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer whitespace-nowrap select-none touch-none transition-transform ${
            snap.cutHolding ? 'scale-95 brightness-95' : ''
          }`}
        >
          {snap.cutTool === 'knife' ? (
            <Utensils className="w-4 h-4 sm:w-5 sm:h-5" />
          ) : (
            <Scissors className="w-4 h-4 sm:w-5 sm:h-5" />
          )}
          {snap.cutHolding
            ? 'Memotong...'
            : isPausedMidCut
            ? 'Lanjut Tahan'
            : 'Tahan Potong'}
        </button>
        <button
          type="button"
          onClick={blurAnd(onCancelCut)}
          className="tool-btn font-display text-sm sm:text-base font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <X className="w-4 h-4" />
          Batal
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-layout-mode={layoutMode}
      className={`fixed inset-0 z-10 pointer-events-none flex flex-col justify-between ${
        layoutMode === 'mobile-landscape' ? 'p-2' : layoutMode === 'mobile-portrait' ? 'p-2.5' : 'p-4'
      }`}
    >
      {/* ===================== TOP HUD ===================== */}
      {layoutMode === 'mobile-landscape' ? (
        <div className="flex items-center justify-between gap-2">
          <div className="wood-panel rounded-xl px-3 py-1 flex items-center gap-3 pointer-events-auto">
            <div className="flex items-baseline gap-1 leading-none">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#5f3a15]">Lv</span>
              <span className="font-display text-lg font-bold text-[#2f1b08] tabular-nums">{snap.level}</span>
            </div>
            <div className="w-[1px] h-4 bg-[#8a5a2b]/35" aria-hidden="true" />
            <div className="flex items-baseline gap-1 leading-none">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#5f3a15]">Isi</span>
              <span className="font-display text-lg font-bold text-[#1d5e32] tabular-nums">
                {snap.filledCells}/{snap.totalCells}
              </span>
            </div>
            <div className="w-[1px] h-4 bg-[#8a5a2b]/35" aria-hidden="true" />
            <div className="flex items-baseline gap-1 leading-none">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#5f3a15]">Skor</span>
              <span className="font-display text-base font-bold text-[#2f1b08] tabular-nums">{snap.score}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 pointer-events-auto">{utilityButtons}</div>
        </div>
      ) : layoutMode === 'mobile-portrait' ? (
        <div className="flex items-start justify-between gap-2">
          <div className="wood-panel rounded-2xl px-3 py-1.5 flex items-center gap-2.5 pointer-events-auto shrink-0">
            <div className="flex flex-col leading-none">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#5f3a15]">Level</span>
              <span className="font-display text-lg font-bold text-[#2f1b08] tabular-nums">{snap.level}</span>
            </div>
            <div className="w-[1.5px] h-6 bg-[#8a5a2b]/35" aria-hidden="true" />
            <div className="flex flex-col leading-none">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#5f3a15]">Terisi</span>
              <span className="font-display text-lg font-bold text-[#1d5e32] tabular-nums">
                {snap.filledCells}/{snap.totalCells}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 pointer-events-auto shrink-0">{utilityButtons}</div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <div className="wood-panel rounded-2xl px-5 py-2 flex items-center gap-5 pointer-events-auto">
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">Level</span>
              <span className="font-display text-2xl font-bold text-[#2f1b08] tabular-nums">{snap.level}</span>
            </div>
            <div className="w-[1.5px] h-7 bg-[#8a5a2b]/35" aria-hidden="true" />
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">Terisi</span>
              <span className="font-display text-2xl font-bold text-[#1d5e32] tabular-nums">
                {snap.filledCells}/{snap.totalCells}
              </span>
            </div>
            <div className="w-[1.5px] h-7 bg-[#8a5a2b]/35" aria-hidden="true" />
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">Daur Ulang</span>
              <span className="font-display text-2xl font-bold text-[#1e5c2c] tabular-nums">
                {snap.frankensteins}
              </span>
            </div>
            <div className="w-[1.5px] h-7 bg-[#8a5a2b]/35" aria-hidden="true" />
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">Skor</span>
              <span className="font-display text-2xl font-bold text-[#2f1b08] tabular-nums">{snap.score}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">{utilityButtons}</div>
        </div>
      )}

      {/* Transient Hint / Spawn-Full Warning */}
      {snap.hintMessage && !isCutSession && snap.phase === 'playing' && (
        <div
          className={`mx-auto cream-card rounded-xl px-3.5 py-1 text-xs sm:text-sm font-semibold text-[#3c2714] pointer-events-none text-center max-w-md ${
            layoutMode === 'mobile-landscape' ? 'mt-0.5' : 'mt-1'
          }`}
        >
          {snap.hintMessage}
        </div>
      )}

      {/* ===================== MOBILE LANDSCAPE LEFT RAIL ===================== */}
      {layoutMode === 'mobile-landscape' && !isCutSession && (
        <div className="fixed left-2 top-1/2 -translate-y-1/2 pt-4 flex items-center gap-1.5 pointer-events-none z-10">
          <div className="wood-panel rounded-2xl p-1.5 flex flex-col gap-1 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('move'))}
              aria-pressed={snap.tool === 'move'}
              title="Pindah Balok (V)"
              className={`tool-btn ${
                snap.tool === 'move' ? 'tool-btn-active' : ''
              } w-10 h-9 rounded-xl flex items-center justify-center cursor-pointer`}
            >
              <Hand className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('cut'))}
              aria-pressed={snap.tool === 'cut'}
              title="Potong Balok (C)"
              className={`tool-btn ${
                snap.tool === 'cut' ? 'tool-btn-active' : ''
              } w-10 h-9 rounded-xl flex items-center justify-center cursor-pointer`}
            >
              <Scissors className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('stitch'))}
              aria-pressed={snap.tool === 'stitch'}
              title="Jahit & Daur Ulang (S)"
              className={`tool-btn ${
                snap.tool === 'stitch' ? 'tool-btn-active' : ''
              } w-10 h-9 rounded-xl flex items-center justify-center cursor-pointer relative`}
            >
              <Sparkles className="w-4 h-4" />
              {snap.stitchSeamCount > 0 && snap.tool !== 'stitch' && (
                <span className="absolute -top-1 -right-1 text-[9px] font-bold px-1 rounded-full bg-[#288f46] text-white tabular-nums leading-tight">
                  {snap.stitchSeamCount}
                </span>
              )}
            </button>

            <div className="h-[1px] w-full bg-[#8a5a2b]/35 my-0.5" aria-hidden="true" />

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onSpawnBlock)}
              aria-label="Tambah Balok Slime Acak"
              title={spawnWarningTitle}
              className={`tool-btn w-10 h-9 rounded-xl flex items-center justify-center cursor-pointer ${spawnBtnTone}`}
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onRotate)}
              disabled={!snap.canRotate}
              aria-label="Putar Balok 90 Derajat"
              title="Putar (R)"
              className="tool-btn w-10 h-9 rounded-xl flex items-center justify-center cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onUndo)}
              disabled={!snap.canUndo}
              aria-label="Urungkan Langkah"
              title="Urungkan (Z)"
              className="tool-btn w-10 h-9 rounded-xl flex items-center justify-center cursor-pointer"
            >
              <Undo2 className="w-4 h-4" />
            </button>
          </div>

          {snap.tool === 'cut' && snap.phase === 'playing' && (
            <div className="cream-card rounded-xl p-1 flex flex-col gap-1 pointer-events-auto shadow-md">
              {cutTechniques.map(({ id, tool, label, icon: Icon, active }) => (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  onClick={blurAnd(() => onSelectCutTechnique(tool, id))}
                  aria-pressed={active}
                  className={`tool-btn ${
                    active ? 'tool-btn-active' : ''
                  } h-8 px-2 rounded-lg flex items-center gap-1 font-display font-bold text-[10px] cursor-pointer whitespace-nowrap`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {layoutMode === 'mobile-landscape' && !isCutSession && <div />}

      {cutModeBar}

      {/* ===================== MOBILE PORTRAIT 2-ROW THUMB DOCK ===================== */}
      {layoutMode === 'mobile-portrait' && !isCutSession && (
        <div className="flex flex-col gap-1.5 w-full pointer-events-auto pb-0.5">
          {snap.tool === 'cut' && snap.phase === 'playing' && (
            <div className="cream-card rounded-xl px-1.5 py-1 grid grid-cols-3 gap-1 shadow-md">
              {cutTechniques.map(({ id, tool, label, icon: Icon, active }) => (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  onClick={blurAnd(() => onSelectCutTechnique(tool, id))}
                  aria-pressed={active}
                  className={`tool-btn ${
                    active ? 'tool-btn-active' : ''
                  } h-8 rounded-lg flex items-center justify-center gap-1 font-display font-bold text-xs cursor-pointer whitespace-nowrap`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="wood-panel rounded-2xl p-1.5 flex flex-col gap-1.5 w-full">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(() => onTool('move'))}
                aria-pressed={snap.tool === 'move'}
                className={`tool-btn ${
                  snap.tool === 'move' ? 'tool-btn-active' : ''
                } h-11 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap`}
              >
                <Hand className="w-4 h-4 shrink-0" />
                <span>Pindah</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(() => onTool('cut'))}
                aria-pressed={snap.tool === 'cut'}
                className={`tool-btn ${
                  snap.tool === 'cut' ? 'tool-btn-active' : ''
                } h-11 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap`}
              >
                <Scissors className="w-4 h-4 shrink-0" />
                <span>Potong</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(() => onTool('stitch'))}
                aria-pressed={snap.tool === 'stitch'}
                className={`tool-btn ${
                  snap.tool === 'stitch' ? 'tool-btn-active' : ''
                } h-11 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap relative`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Jahit</span>
                {snap.stitchSeamCount > 0 && snap.tool !== 'stitch' && (
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#288f46] text-white tabular-nums leading-none">
                    {snap.stitchSeamCount}
                  </span>
                )}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(onSpawnBlock)}
                aria-label="Tambah Balok Slime Acak"
                title={spawnWarningTitle}
                className={`tool-btn h-10 rounded-xl flex items-center justify-center gap-1 font-display font-bold text-xs cursor-pointer whitespace-nowrap ${spawnBtnTone}`}
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{snap.spawnBlocked ? 'Penuh!' : 'Tambah'}</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(onRotate)}
                disabled={!snap.canRotate}
                aria-label="Putar Balok 90 Derajat"
                className="tool-btn h-10 rounded-xl flex items-center justify-center gap-1 font-display font-bold text-xs cursor-pointer whitespace-nowrap"
              >
                <RotateCw className="w-4 h-4 shrink-0" />
                <span>Putar</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(onUndo)}
                disabled={!snap.canUndo}
                aria-label="Urungkan Langkah"
                className="tool-btn h-10 rounded-xl flex items-center justify-center gap-1 font-display font-bold text-xs cursor-pointer whitespace-nowrap"
              >
                <Undo2 className="w-4 h-4 shrink-0" />
                <span>Batal</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== DESKTOP CENTERED DOCK ===================== */}
      {layoutMode === 'desktop' && !isCutSession && (
        <div className="flex flex-col items-center gap-1.5 pb-0.5 pointer-events-auto">
          {snap.tool === 'cut' && snap.phase === 'playing' && (
            <div className="cream-card rounded-xl px-1.5 py-1 flex items-center gap-1 shadow-md">
              {cutTechniques.map(({ id, tool, label, icon: Icon, active }) => (
                <button
                  key={id}
                  type="button"
                  tabIndex={-1}
                  onClick={blurAnd(() => onSelectCutTechnique(tool, id))}
                  aria-pressed={active}
                  className={`tool-btn ${
                    active ? 'tool-btn-active' : ''
                  } h-8 px-3 rounded-lg flex items-center gap-1 font-display font-bold text-xs cursor-pointer whitespace-nowrap`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="wood-panel rounded-2xl p-2 flex items-center gap-2 max-w-full">
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('move'))}
              aria-pressed={snap.tool === 'move'}
              title="Pindah Balok (V)"
              className={`tool-btn ${
                snap.tool === 'move' ? 'tool-btn-active' : ''
              } h-11 px-4 rounded-xl flex items-center gap-1.5 font-display font-bold text-base cursor-pointer whitespace-nowrap`}
            >
              <Hand className="w-5 h-5 shrink-0" />
              <span>Pindah</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('cut'))}
              aria-pressed={snap.tool === 'cut'}
              title="Potong Balok dengan Gunting / Pisau (C)"
              className={`tool-btn ${
                snap.tool === 'cut' ? 'tool-btn-active' : ''
              } h-11 px-4 rounded-xl flex items-center gap-1.5 font-display font-bold text-base cursor-pointer whitespace-nowrap`}
            >
              <Scissors className="w-5 h-5 shrink-0" />
              <span>Potong</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('stitch'))}
              aria-pressed={snap.tool === 'stitch'}
              title="Jahit & Daur Ulang Frankenstein (S)"
              className={`tool-btn ${
                snap.tool === 'stitch' ? 'tool-btn-active' : ''
              } h-11 px-4 rounded-xl flex items-center gap-1.5 font-display font-bold text-base cursor-pointer whitespace-nowrap relative`}
            >
              <Sparkles className="w-5 h-5 shrink-0" />
              <span>Jahit</span>
              {snap.stitchSeamCount > 0 && snap.tool !== 'stitch' && (
                <span className="ml-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#288f46] text-white tabular-nums leading-none">
                  {snap.stitchSeamCount}
                </span>
              )}
            </button>

            <div className="w-[1.5px] h-7 bg-[#8a5a2b]/35 mx-0.5 shrink-0" aria-hidden="true" />

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onSpawnBlock)}
              aria-label="Tambah Balok Slime Acak"
              title={spawnWarningTitle}
              className={`tool-btn h-11 px-3.5 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap shrink-0 ${spawnBtnTone}`}
            >
              <Plus className="w-5 h-5" />
              <span>{snap.spawnBlocked ? 'Penuh!' : 'Tambah'}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onRotate)}
              disabled={!snap.canRotate}
              aria-label="Putar Balok 90 Derajat"
              title="Putar (R)"
              className="tool-btn h-11 px-3.5 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCw className="w-5 h-5" />
              <span>Putar</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onUndo)}
              disabled={!snap.canUndo}
              aria-label="Urungkan Langkah"
              title="Urungkan (Z)"
              className="tool-btn h-11 px-3.5 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-5 h-5" />
              <span>Batal</span>
            </button>
          </div>
        </div>
      )}

      {/* Paused Modal */}
      {snap.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#182a20]/45 pointer-events-auto p-4">
          <div className="cream-card rounded-3xl p-6 sm:p-8 w-full max-w-sm text-center flex flex-col gap-5">
            <h2 className="font-display text-3xl font-bold text-[#3a2410]">Permainan Dijeda</h2>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl bg-[#eadcc3]/70 py-2.5">
                <div className="text-[11px] font-bold uppercase text-[#6a4420]">Level</div>
                <div className="font-display text-2xl font-bold text-[#2e1b0a] tabular-nums">{snap.level}</div>
              </div>
              <div className="rounded-xl bg-[#eadcc3]/70 py-2.5">
                <div className="text-[11px] font-bold uppercase text-[#6a4420]">Daur Ulang</div>
                <div className="font-display text-2xl font-bold text-[#1e6030] tabular-nums">{snap.frankensteins}</div>
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={blurAnd(onTogglePause)}
                className="cta-play font-display text-xl font-bold py-3 rounded-xl cursor-pointer"
              >
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={blurAnd(onRestart)}
                className="tool-btn font-display text-lg font-bold py-2.5 rounded-xl cursor-pointer"
              >
                Ulangi Level
              </button>
              <button
                type="button"
                onClick={blurAnd(onGoTitle)}
                className="tool-btn font-display text-base font-bold py-2.5 rounded-xl cursor-pointer"
              >
                Menu Utama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory Modal */}
      {snap.phase === 'victory' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#182a20]/45 pointer-events-auto p-4">
          <div className="cream-card rounded-3xl p-6 sm:p-8 w-full max-w-md text-center flex flex-col gap-5">
            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#216e3a]">
                Level {snap.level} Selesai!
              </h2>
              <p className="text-sm font-semibold text-[#5a3b1d] mt-1">
                {snap.isNewBest
                  ? 'Rekor skor terbaik baru tercapai!'
                  : snap.frankensteins > 0
                  ? 'Hebat! Monster daur ulang Frankenstein berhasil mengisi papan!'
                  : 'Semua celah papan terisi penuh dengan rapi!'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#eadcc3]/75 py-3 px-2">
                <div className="text-[10px] font-bold uppercase text-[#6a4420]">Skor</div>
                <div className="font-display text-2xl font-bold text-[#2f1b08] tabular-nums">{snap.score}</div>
              </div>
              <div className="rounded-xl bg-[#d6efdc] py-3 px-2">
                <div className="text-[10px] font-bold uppercase text-[#206635]">Daur Ulang</div>
                <div className="font-display text-2xl font-bold text-[#18542a] tabular-nums">{snap.frankensteins}</div>
              </div>
              <div className="rounded-xl bg-[#eadcc3]/75 py-3 px-2">
                <div className="text-[10px] font-bold uppercase text-[#6a4420]">Waktu</div>
                <div className="font-display text-2xl font-bold text-[#2f1b08] tabular-nums">
                  {formatTime(snap.elapsedSeconds)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-4 text-xs font-bold text-[#5d4022] tabular-nums">
              <span>Potongan {snap.cuts}</span>
              <span aria-hidden="true">·</span>
              <span>Jahitan {snap.stitches}</span>
              <span aria-hidden="true">·</span>
              <span>Terbaik {snap.bestScore}</span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={blurAnd(onNextLevel)}
                className="cta-play font-display text-xl font-bold py-3 px-6 rounded-xl flex-1 cursor-pointer whitespace-nowrap"
              >
                Level Berikutnya
              </button>
              <button
                type="button"
                onClick={blurAnd(onRestart)}
                className="tool-btn font-display text-base font-bold py-3 px-5 rounded-xl cursor-pointer whitespace-nowrap"
              >
                Ulangi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
