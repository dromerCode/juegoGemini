import React from 'react';
import type { TouchAction } from '../game/engine';

interface TouchControlsProps {
  visible: boolean;
  specialReady: boolean;
  onAction: (action: TouchAction, pressed: boolean) => void;
}

/**
 * Ergonomic on-screen touch controls shown automatically on touch devices or narrow mobile viewports.
 * All buttons are >= 48px touch targets with pointer capture hygiene.
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  visible,
  specialReady,
  onAction,
}) => {
  if (!visible) return null;

  const bindTouch = (action: TouchAction) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onAction(action, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onAction(action, false);
    },
    onPointerCancel: () => onAction(action, false),
    onPointerLeave: () => onAction(action, false),
  });

  return (
    <div
      data-ui-control="true"
      className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 pb-4 pointer-events-none select-none"
    >
      {/* Left-hand movement pad */}
      <div className="flex items-center gap-3 pointer-events-auto">
        <button
          type="button"
          aria-label="Mover a la izquierda"
          {...bindTouch('left')}
          className="w-14 h-14 rounded-full bg-[#170e1f]/82 active:bg-[#7d1832] border border-[#d8ae62]/70 text-[#f8efe2] text-xl font-bold flex items-center justify-center shadow-lg touch-none"
        >
          ←
        </button>
        <button
          type="button"
          aria-label="Mover a la derecha"
          {...bindTouch('right')}
          className="w-14 h-14 rounded-full bg-[#170e1f]/82 active:bg-[#7d1832] border border-[#d8ae62]/70 text-[#f8efe2] text-xl font-bold flex items-center justify-center shadow-lg touch-none"
        >
          →
        </button>
      </div>

      {/* Right-hand action diamond (Jump, Slash, Parry, Dash, Special) */}
      <div className="flex flex-col items-end gap-2.5 pointer-events-auto">
        <div className="flex items-center gap-2.5">
          {specialReady && (
            <button
              type="button"
              aria-label="Ataque final Lazo del Alba"
              {...bindTouch('special')}
              className="w-13 h-13 rounded-full bg-[#c6932e]/92 active:bg-[#ffe27a] border-2 border-[#fff2bd] text-[#140912] text-xs font-bold tracking-wide flex items-center justify-center shadow-lg touch-none"
            >
              Final
            </button>
          )}
          <button
            type="button"
            aria-label="Esquivar"
            {...bindTouch('dash')}
            className="w-12 h-12 rounded-full bg-[#170e1f]/82 active:bg-[#2f4b7c] border border-[#8cecff]/65 text-[#dff9ff] text-xs font-semibold flex items-center justify-center shadow-lg touch-none"
          >
            Esquiva
          </button>
          <button
            type="button"
            aria-label="Parry"
            {...bindTouch('parry')}
            className="w-14 h-14 rounded-full bg-[#7c1830]/88 active:bg-[#d8a748] border-2 border-[#ffe282] text-[#fff6dc] text-xs font-bold tracking-wide flex items-center justify-center shadow-lg touch-none"
          >
            Parry
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Saltar"
            {...bindTouch('jump')}
            className="w-14 h-14 rounded-full bg-[#170e1f]/84 active:bg-[#2b4d82] border border-[#d8ae62]/75 text-[#f8efe2] text-xs font-semibold flex items-center justify-center shadow-lg touch-none"
          >
            Saltar
          </button>
          <button
            type="button"
            aria-label="Tajo con lazo de luz"
            {...bindTouch('attack')}
            className="w-15 h-15 rounded-full bg-[#214f8a]/90 active:bg-[#6ae8ff] border-2 border-[#94f0ff] text-[#ffffff] text-xs font-bold tracking-wide flex items-center justify-center shadow-lg touch-none"
          >
            Tajo
          </button>
        </div>
      </div>
    </div>
  );
};
