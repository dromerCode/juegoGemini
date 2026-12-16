import React from 'react';
import type { RankGrade } from '../game/types';

interface TitleOverlayProps {
  bestRank: RankGrade | null;
  onStart: () => void;
  onOpenSettings: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestRank,
  onStart,
  onOpenSettings,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between px-6 py-8 sm:px-12 sm:py-10 pointer-events-none"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(11, 7, 16, 0.12) 0%, rgba(11, 7, 16, 0.52) 68%, rgba(8, 4, 12, 0.84) 100%)',
      }}
    >
      {/* Upper calm negative space: Bespoke SVG Theatrical Title Emblem & Actions */}
      <div className="flex flex-col items-center text-center mt-2 sm:mt-4 pointer-events-auto">
        <svg
          viewBox="0 0 680 215"
          className="w-full max-w-[600px] h-auto"
          role="img"
          aria-label="Medianoche en el Teatro"
        >
          {/* Delicate hanging puppet threads framing the crest */}
          <line x1="210" y1="0" x2="210" y2="52" stroke="#d4a85e" strokeWidth="1.2" opacity="0.55" />
          <line x1="470" y1="0" x2="470" y2="52" stroke="#d4a85e" strokeWidth="1.2" opacity="0.55" />
          <line x1="340" y1="0" x2="340" y2="30" stroke="#e8c782" strokeWidth="1.5" opacity="0.7" />

          {/* Ornate porcelain mask & luminous ribbon crest */}
          <g transform="translate(340, 44)">
            <path
              d="M -98 2 Q -48 -18 0 0 Q 48 18 98 -2"
              fill="none"
              stroke="#7fe8ff"
              strokeWidth="2.4"
              strokeLinecap="round"
              opacity="0.88"
            />
            <path
              d="M -72 8 Q -32 -8 0 2 Q 32 12 72 4"
              fill="none"
              stroke="#e5bd6e"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            {/* Porcelain half-mask emblem */}
            <ellipse cx="0" cy="0" rx="18" ry="22" fill="#f5ece0" stroke="#22101a" strokeWidth="2" />
            <path d="M 6 -18 L 2 -6 L 6 2" fill="none" stroke="#2a111a" strokeWidth="1.3" />
            <ellipse cx="-6.5" cy="-2" rx="3.4" ry="2.6" fill="#180a14" />
            <ellipse cx="6.5" cy="-2" rx="3.4" ry="2.6" fill="#180a14" />
            <circle cx="-6.5" cy="-2" r="1.2" fill="#ff5470" />
            <circle cx="6.5" cy="-2" r="1.2" fill="#7fe8ff" />
            <path d="M -6 8 Q 0 13 6 8" fill="none" stroke="#22101a" strokeWidth="1.5" />
          </g>

          {/* Ornamental gilded divider */}
          <path d="M 110 86 L 296 86 M 384 86 L 570 86" stroke="#d4a85e" strokeWidth="1.2" opacity="0.65" />
          <polygon points="340,79 348,86 340,93 332,86" fill="#e8c37a" />

          {/* Main Display Lockup */}
          <text
            x="340"
            y="142"
            textAnchor="middle"
            fontFamily="Cormorant Garamond, Georgia, serif"
            fontWeight="700"
            fontSize="66"
            letterSpacing="6"
            fill="#f7efe3"
            stroke="#130816"
            strokeWidth="5"
            paintOrder="stroke fill"
          >
            MEDIANOCHE
          </text>
          <text
            x="340"
            y="186"
            textAnchor="middle"
            fontFamily="Cormorant Garamond, Georgia, serif"
            fontStyle="italic"
            fontWeight="600"
            fontSize="34"
            letterSpacing="8"
            fill="#e6bf73"
            stroke="#130816"
            strokeWidth="3.5"
            paintOrder="stroke fill"
          >
            EN EL TEATRO
          </text>
        </svg>

        {/* Primary & Secondary Menu Actions (<= 2 clean theatrical buttons) */}
        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="px-9 py-3.5 rounded-sm bg-[#8d1934] hover:bg-[#a61f3f] active:scale-[0.98] text-[#fdf7ee] border border-[#e6be72] font-display text-2xl font-semibold tracking-wider shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85ecff] whitespace-nowrap shrink-0"
          >
            Jugar
          </button>

          <button
            type="button"
            data-ui-control="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            className="px-6 py-3.5 rounded-sm bg-[#1a1022]/90 hover:bg-[#271833] active:scale-[0.98] text-[#ebd9bc] border border-[#d4a65e]/55 font-medium text-base tracking-wide shadow-[0_6px_18px_rgba(0,0,0,0.55)] transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#85ecff] whitespace-nowrap shrink-0"
          >
            Ajustes
          </button>
        </div>

        {bestRank && (
          <p className="mt-4 text-sm tracking-wide text-[#dec498] hud-stroke">
            Mejor nota obtenida · <span className="font-display text-lg font-bold text-[#ffe588]">{bestRank}</span>
          </p>
        )}
      </div>

      {/* Bottom safe margin: Single flat borderless inline control hint */}
      <div className="text-center pb-1">
        <p className="text-xs sm:text-sm text-[#e7d8c2]/90 tracking-wide hud-stroke">
          A / D Moverse · Espacio Saltar · J / Clic Tajo · K / Clic der. Parry · Shift Esquiva · L Final · Esc Pausa
        </p>
      </div>
    </div>
  );
};
