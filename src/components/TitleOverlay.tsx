interface TitleOverlayProps {
  bestScore: number;
  level: number;
  onStart: () => void;
}

export function TitleOverlay({ bestScore, level, onStart }: TitleOverlayProps) {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between pointer-events-none px-4 py-4 sm:py-6"
      aria-label="Layar Utama"
    >
      {/* Top calm spacer with subtle bespoke SVG title lockup */}
      <div className="w-full max-w-xl flex flex-col items-center text-center">
        <div className="animate-float pointer-events-none drop-shadow-[0_8px_14px_rgba(44,68,52,0.22)]">
          <svg
            viewBox="0 0 540 156"
            className="w-[300px] sm:w-[410px] h-auto"
            role="img"
            aria-label="Potong dan Jahit Monster"
          >
            {/* Warm wood plaque banner behind emblem */}
            <rect
              x="28"
              y="26"
              width="484"
              height="108"
              rx="28"
              fill="#d9a060"
              stroke="#78461a"
              strokeWidth="7"
            />
            <rect
              x="38"
              y="34"
              width="464"
              height="88"
              rx="22"
              fill="#f7efe0"
              stroke="#b8844c"
              strokeWidth="3.5"
            />
            {/* Decorative Frankenstein stitches along top edge */}
            <g stroke="#2a332e" strokeWidth="3.5" strokeLinecap="round">
              <line x1="128" y1="20" x2="128" y2="38" />
              <line x1="146" y1="20" x2="146" y2="38" />
              <line x1="394" y1="20" x2="394" y2="38" />
              <line x1="412" y1="20" x2="412" y2="38" />
            </g>
            {/* Cute left mini yellow monster */}
            <g transform="translate(80, 78)">
              <rect x="-26" y="-26" width="52" height="52" rx="13" fill="#ffd447" stroke="#6e4c06" strokeWidth="4" />
              <circle cx="-9" cy="-4" r="7" fill="#fff" stroke="#1e1612" strokeWidth="2.5" />
              <circle cx="9" cy="-4" r="7" fill="#fff" stroke="#1e1612" strokeWidth="2.5" />
              <circle cx="-8" cy="-4" r="3.4" fill="#1e1612" />
              <circle cx="10" cy="-4" r="3.4" fill="#1e1612" />
              <path d="M-10 11 Q0 20 10 11" fill="none" stroke="#1e1612" strokeWidth="3" strokeLinecap="round" />
            </g>
            {/* Cute right mini Frankenstein dual-color monster */}
            <g transform="translate(460, 78)">
              <rect x="-26" y="-26" width="26" height="52" rx="9" fill="#f4675c" stroke="#5e1a15" strokeWidth="3.5" />
              <rect x="0" y="-26" width="26" height="52" rx="9" fill="#32c5ab" stroke="#0d473d" strokeWidth="3.5" />
              <line x1="0" y1="-24" x2="0" y2="24" stroke="#1f2924" strokeWidth="3" />
              <line x1="-6" y1="-10" x2="6" y2="-10" stroke="#fff6df" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="-6" y1="12" x2="6" y2="12" stroke="#fff6df" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="-11" cy="-2" r="6.5" fill="#fff" stroke="#1e1612" strokeWidth="2.3" />
              <circle cx="11" cy="-2" r="5.5" fill="#fff" stroke="#1e1612" strokeWidth="2.3" />
              <circle cx="-11" cy="-2" r="3" fill="#1e1612" />
              <circle cx="11" cy="-2" r="2.6" fill="#1e1612" />
              <path d="M-10 13 Q0 19 10 12" fill="none" stroke="#1e1612" strokeWidth="2.6" strokeLinecap="round" />
            </g>
            {/* Main Title Text */}
            <text
              x="270"
              y="76"
              textAnchor="middle"
              fill="#3d240f"
              fontFamily="Fredoka, system-ui, sans-serif"
              fontWeight="700"
              fontSize="41"
              letterSpacing="-0.5"
            >
              Potong &amp; Jahit
            </text>
            <text
              x="270"
              y="108"
              textAnchor="middle"
              fill="#2a7a47"
              fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
              fontWeight="700"
              fontSize="16"
              letterSpacing="1.6"
            >
              3D SLIME · ASMR MONSTER
            </text>
          </svg>
        </div>
      </div>

      {/* Bottom Start CTA + Quiet Control Line */}
      <div className="flex flex-col items-center gap-3 mb-2 sm:mb-4 pointer-events-auto">
        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="cta-play font-display text-2xl sm:text-3xl font-bold px-14 py-4 rounded-2xl tracking-wide cursor-pointer whitespace-nowrap"
        >
          Main
        </button>

        <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-[#314a3b]">
          <span>Level {level}</span>
          {bestScore > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Skor Terbaik {bestScore}</span>
            </>
          )}
        </div>

        <p className="text-xs font-medium text-[#3b5746]/90 text-center max-w-2xl sm:whitespace-nowrap px-2">
          Seret balok ke papan · Potong bagian berlebih · Jahit beda warna jadi Frankenstein
        </p>
      </div>
    </div>
  );
}
