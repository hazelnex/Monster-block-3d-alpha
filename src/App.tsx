import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { TitleOverlay } from './components/TitleOverlay';
import { Slime3DEngine, SlimeOverlayState } from './game/slime3dEngine';
import { GameSnapshot } from './game/types';

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'title',
  level: 1,
  seed: 0,
  score: 0,
  bestScore: 0,
  filledCells: 0,
  totalCells: 16,
  cuts: 0,
  stitches: 0,
  frankensteins: 0,
  elapsedSeconds: 0,
  tool: 'move',
  muted: false,
  canUndo: false,
  canRotate: true,
  inCutMode: false,
  cutSource: null,
  activeBlockCount: 0,
  stitchSeamCount: 0,
  frankensteinSeamCount: 0,
  hintMessage: null,
  isNewBest: false,
};

const INITIAL_OVERLAY: SlimeOverlayState = {
  callouts: [],
  seamBadges: [],
  binLabelPos: null,
  cameraTilt: '3d',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Slime3DEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [overlay, setOverlay] = useState<SlimeOverlayState>(INITIAL_OVERLAY);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new Slime3DEngine(
      mount,
      (nextSnap) => setSnap(nextSnap),
      (nextOverlay) => setOverlay(nextOverlay)
    );
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#d7ede1]">
      {/* Isolated empty mount container owned exclusively by Three.js */}
      <div
        ref={mountRef}
        data-testid="game-canvas"
        className={`w-full h-full outline-none touch-none ${
          snap.tool === 'cut'
            ? 'cursor-crosshair'
            : snap.tool === 'stitch'
            ? 'cursor-pointer'
            : 'cursor-grab active:cursor-grabbing'
        }`}
        aria-label="Papan Permainan 3D Slime Potong dan Jahit Monster"
      />

      {/* Projected 3D world-space overlay: Tong Sisa label, clickable seam badges, and floating callouts */}
      <div className="fixed inset-0 z-[5] pointer-events-none overflow-hidden">
        {overlay.binLabelPos && snap.phase === 'playing' && (
          <div
            style={{
              transform: `translate3d(${overlay.binLabelPos.x}px, ${overlay.binLabelPos.y}px, 0) translate(-50%, -100%)`,
            }}
            className="absolute top-0 left-0 px-2 py-0.5 rounded-lg bg-[#245936]/90 text-[#f5fdef] text-[10px] sm:text-[11px] font-display font-bold tracking-wide shadow-sm whitespace-nowrap"
          >
            Tong Sisa
          </div>
        )}

        {overlay.seamBadges.map((badge) => (
          <button
            key={`${badge.blockAId}-${badge.blockBId}`}
            type="button"
            onClick={() => engineRef.current?.stitchSeamByIds(badge.blockAId, badge.blockBId)}
            style={{
              transform: `translate3d(${badge.screenX}px, ${badge.screenY}px, 0) translate(-50%, -50%)`,
            }}
            className={`absolute top-0 left-0 pointer-events-auto font-display text-[11px] sm:text-xs font-bold px-2.5 py-1 rounded-xl border-2 shadow-md cursor-pointer whitespace-nowrap transition-transform active:scale-95 ${
              badge.isFrankenstein
                ? 'bg-[#6ff25a] border-[#1d5e21] text-[#123d15]'
                : 'bg-[#ffe170] border-[#785111] text-[#452b05]'
            }`}
          >
            {badge.isFrankenstein ? 'DAUR ULANG' : 'JAHIT'}
          </button>
        ))}

        {overlay.callouts.map((c) => (
          <div
            key={c.id}
            style={{
              transform: `translate3d(${c.screenX}px, ${c.screenY}px, 0) translate(-50%, -50%) scale(${c.scale})`,
              opacity: c.alpha,
            }}
            className="absolute top-0 left-0 flex flex-col items-center text-center whitespace-nowrap select-none"
          >
            <span
              className="font-display text-xl sm:text-2xl font-bold tracking-wide leading-none"
              style={{
                color: c.color,
                WebkitTextStroke: `1.5px ${c.stroke}`,
                textShadow: `0 3px 0 ${c.stroke}`,
              }}
            >
              {c.text}
            </span>
            {c.subtext && (
              <span
                className="text-[11px] font-bold mt-0.5 px-2 py-0.5 rounded-md bg-[#1e261f]/80 text-[#fff8e6]"
              >
                {c.subtext}
              </span>
            )}
          </div>
        ))}
      </div>

      {snap.phase === 'title' ? (
        <TitleOverlay
          bestScore={snap.bestScore}
          level={snap.level}
          onStart={() => engineRef.current?.startGame()}
        />
      ) : (
        <HudOverlay
          snap={snap}
          cameraTilt={overlay.cameraTilt}
          onToggleCamera={() => engineRef.current?.toggleCameraAngle()}
          onTool={(tool) => engineRef.current?.setTool(tool)}
          onSelectCutTechnique={(cutTool, technique) =>
            engineRef.current?.setCutToolAndTechnique(cutTool, technique)
          }
          onSpawnBlock={() => engineRef.current?.spawnRandomBlock()}
          onRotate={() => engineRef.current?.rotateSelected()}
          onUndo={() => engineRef.current?.undo()}
          onHint={() => engineRef.current?.triggerHint()}
          onRestart={() => engineRef.current?.restartLevel()}
          onRandomLevel={() => engineRef.current?.generateRandomLevel()}
          onNextLevel={() => engineRef.current?.nextLevel()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onGoTitle={() => engineRef.current?.goToTitle()}
          onConfirmCut={() => engineRef.current?.confirmCut()}
          onCancelCut={() => engineRef.current?.cancelCutMode()}
          onHoldCutChange={(holding) => engineRef.current?.setHoldCut(holding)}
        />
      )}
    </main>
  );
}
