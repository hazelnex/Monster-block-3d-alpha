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
}: HudOverlayProps) {
  const blurAnd = (fn: () => void) => (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    fn();
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* Unified Top Perimeter HUD Strip */}
      <div className="flex items-center justify-between gap-2">
        {/* Left: Level & Progress */}
        <div className="wood-panel rounded-2xl px-3.5 sm:px-5 py-1.5 sm:py-2 flex items-center gap-3 sm:gap-5 pointer-events-auto">
          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">
              Level
            </span>
            <span className="font-display text-xl sm:text-2xl font-bold text-[#2f1b08] tabular-nums">
              {snap.level}
            </span>
          </div>

          <div className="w-[1.5px] h-7 bg-[#8a5a2b]/35" aria-hidden="true" />

          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">
              Terisi
            </span>
            <span className="font-display text-xl sm:text-2xl font-bold text-[#1d5e32] tabular-nums">
              {snap.filledCells}/{snap.totalCells}
            </span>
          </div>

          <div className="hidden sm:block w-[1.5px] h-7 bg-[#8a5a2b]/35" aria-hidden="true" />

          <div className="hidden sm:flex flex-col leading-none">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">
              Daur Ulang
            </span>
            <span className="font-display text-xl sm:text-2xl font-bold text-[#1e5c2c] tabular-nums">
              {snap.frankensteins}
            </span>
          </div>

          <div className="hidden md:block w-[1.5px] h-7 bg-[#8a5a2b]/35" aria-hidden="true" />

          <div className="hidden md:flex flex-col leading-none">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5f3a15]">
              Skor
            </span>
            <span className="font-display text-xl sm:text-2xl font-bold text-[#2f1b08] tabular-nums">
              {snap.score}
            </span>
          </div>
        </div>

        {/* Right: Utility Icon Controls */}
        <div className="flex items-center gap-1 sm:gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onToggleCamera)}
            aria-label={cameraTilt === '3d' ? 'Ubah ke Tampilan Atas' : 'Ubah ke Tampilan 3D'}
            title={cameraTilt === '3d' ? 'Tampilan Atas' : 'Tampilan 3D'}
            className="tool-btn h-9 px-2 sm:h-11 sm:px-3 rounded-xl flex items-center justify-center gap-1 font-display text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
          >
            <Box className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{cameraTilt === '3d' ? '3D' : 'Atas'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onHint)}
            aria-label="Petunjuk"
            title="Petunjuk (H)"
            className="tool-btn w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer"
          >
            <Lightbulb className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onRandomLevel)}
            aria-label="Level Acak Baru"
            title="Level Acak Baru"
            className="tool-btn w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer"
          >
            <Shuffle className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onRestart)}
            aria-label="Ulangi Level"
            title="Ulangi Level"
            className="tool-btn w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onToggleMute)}
            aria-label={snap.muted ? 'Nyalakan Suara' : 'Matikan Suara'}
            title="Suara (M)"
            className="tool-btn w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer"
          >
            {snap.muted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={blurAnd(onTogglePause)}
            aria-label="Jeda"
            title="Jeda (P)"
            className="tool-btn w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer"
          >
            {snap.phase === 'paused' ? <Play className="w-4 h-4 sm:w-5 sm:h-5" /> : <Pause className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>
        </div>
      </div>

      {/* Transient Hint Line (clean unboxed text tucked just below top strip) */}
      {snap.hintMessage && !snap.inCutMode && snap.phase === 'playing' && (
        <div className="mx-auto mt-1 cream-card rounded-xl px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#3c2714] pointer-events-none text-center max-w-md">
          {snap.hintMessage}
        </div>
      )}

      {/* Dramatic Cut Mode Confirm Bar */}
      {snap.inCutMode && snap.phase === 'playing' && (
        <div className="mx-auto mb-2 flex flex-col items-center gap-2 pointer-events-auto">
          <div className="cream-card rounded-2xl px-4 py-2 text-center">
            <p className="font-display text-base sm:text-lg font-bold text-[#7c1d18]">
              Balok melebihi batas! Siap dipotong?
            </p>
            <p className="text-xs font-medium text-[#5c3c20]">
              Klik monster atau tekan tombol Potong di bawah
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={blurAnd(onConfirmCut)}
              className="cta-cut font-display text-lg font-bold px-7 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Scissors className="w-5 h-5" />
              Potong!
            </button>
            <button
              type="button"
              onClick={blurAnd(onCancelCut)}
              className="tool-btn font-display text-base font-bold px-5 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <X className="w-4 h-4" />
              Batal
            </button>
          </div>
        </div>
      )}

      {/* Unified Bottom Wooden Tool Dock + Cut Technique Strip */}
      {!snap.inCutMode && (
        <div className="flex flex-col items-center gap-1.5 pb-0.5 pointer-events-auto">
          {snap.tool === 'cut' && snap.phase === 'playing' && (
            <div className="cream-card rounded-xl px-1.5 py-1 flex items-center gap-1 shadow-md">
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(() => onSelectCutTechnique('scissors', 'snip'))}
                aria-pressed={snap.cutTool !== 'knife'}
                className={`tool-btn ${
                  snap.cutTool !== 'knife' ? 'tool-btn-active' : ''
                } h-8 px-2.5 rounded-lg flex items-center gap-1 font-display font-bold text-[11px] sm:text-xs cursor-pointer whitespace-nowrap`}
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Jepit</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(() => onSelectCutTechnique('knife', 'slice'))}
                aria-pressed={snap.cutTool === 'knife' && snap.cutTechnique === 'slice'}
                className={`tool-btn ${
                  snap.cutTool === 'knife' && snap.cutTechnique === 'slice' ? 'tool-btn-active' : ''
                } h-8 px-2.5 rounded-lg flex items-center gap-1 font-display font-bold text-[11px] sm:text-xs cursor-pointer whitespace-nowrap`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>Iris</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={blurAnd(() => onSelectCutTechnique('knife', 'chop'))}
                aria-pressed={snap.cutTool === 'knife' && snap.cutTechnique === 'chop'}
                className={`tool-btn ${
                  snap.cutTool === 'knife' && snap.cutTechnique === 'chop' ? 'tool-btn-active' : ''
                } h-8 px-2.5 rounded-lg flex items-center gap-1 font-display font-bold text-[11px] sm:text-xs cursor-pointer whitespace-nowrap`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>Tebas</span>
              </button>
            </div>
          )}

          <div className="wood-panel rounded-2xl p-1 sm:p-2 flex items-center gap-1 sm:gap-2 max-w-full">
            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('move'))}
              aria-pressed={snap.tool === 'move'}
              title="Pindah Balok (V)"
              className={`tool-btn ${snap.tool === 'move' ? 'tool-btn-active' : ''} h-10 sm:h-11 px-2 sm:px-4 rounded-xl flex items-center gap-1 sm:gap-1.5 font-display font-bold text-xs sm:text-base cursor-pointer whitespace-nowrap`}
            >
              <Hand className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="hidden sm:inline">Pindah</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('cut'))}
              aria-pressed={snap.tool === 'cut'}
              title="Potong Balok dengan Gunting / Pisau (C)"
              className={`tool-btn ${snap.tool === 'cut' ? 'tool-btn-active' : ''} h-10 sm:h-11 px-2 sm:px-4 rounded-xl flex items-center gap-1 sm:gap-1.5 font-display font-bold text-xs sm:text-base cursor-pointer whitespace-nowrap`}
            >
              <Scissors className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Potong</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(() => onTool('stitch'))}
              aria-pressed={snap.tool === 'stitch'}
              title="Jahit & Daur Ulang Frankenstein (S)"
              className={`tool-btn ${snap.tool === 'stitch' ? 'tool-btn-active' : ''} h-10 sm:h-11 px-2 sm:px-4 rounded-xl flex items-center gap-1 sm:gap-1.5 font-display font-bold text-xs sm:text-base cursor-pointer whitespace-nowrap relative`}
            >
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span>Jahit</span>
              {snap.stitchSeamCount > 0 && snap.tool !== 'stitch' && (
                <span className="ml-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#288f46] text-white tabular-nums leading-none">
                  {snap.stitchSeamCount}
                </span>
              )}
            </button>

            <div className="w-[1.5px] h-6 sm:h-7 bg-[#8a5a2b]/35 mx-0.5 shrink-0" aria-hidden="true" />

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onSpawnBlock)}
              aria-label="Tambah Balok Slime Acak"
              title="Tambah Monster Slime Acak"
              className="tool-btn h-10 w-10 sm:h-11 sm:w-auto sm:px-3.5 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap shrink-0 bg-[#dff7e6]"
            >
              <Plus className="w-4 h-4 sm:w-5 sm:h-5 text-[#1b6634]" />
              <span className="hidden sm:inline text-[#1b6634]">Tambah</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onRotate)}
              disabled={!snap.canRotate}
              aria-label="Putar Balok 90 Derajat"
              title="Putar (R)"
              className="tool-btn h-10 w-10 sm:h-11 sm:w-auto sm:px-3.5 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCw className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="hidden sm:inline">Putar</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={blurAnd(onUndo)}
              disabled={!snap.canUndo}
              aria-label="Urungkan Langkah"
              title="Urungkan (Z)"
              className="tool-btn h-10 w-10 sm:h-11 sm:w-auto sm:px-3.5 rounded-xl flex items-center justify-center gap-1.5 font-display font-bold text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className="hidden sm:inline">Batal</span>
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
