import React from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRetryAct: () => void;
  onSkipIntro: () => void;
}

/**
 * World-matched theatrical HUD using zero backdrop-blur, zero SaaS card chrome,
 * inline code-authored SVG vitality sockets & icons, and pointer-events pass-through.
 */
export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onTogglePause,
  onToggleMute,
  onRetryAct,
  onSkipIntro,
}) => {
  const showCombatBars =
    hud.phase === 'act1' ||
    hud.phase === 'act2' ||
    hud.phase === 'act3' ||
    hud.phase === 'act2_transition' ||
    hud.phase === 'act3_transition' ||
    hud.phase === 'climax';

  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));
  const bossGhostPct = Math.max(
    bossPct,
    Math.min(100, (hud.bossGhostHp / Math.max(1, hud.bossMaxHp)) * 100)
  );
  const specialReady = hud.specialGauge >= 100;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* TOP PERIMETER CLUSTERS */}
      <div className="flex items-start justify-between gap-4">
        {/* TOP-LEFT: Iris Vitality Sockets + Lumina Special Bar + Combo */}
        <div className="flex flex-col gap-2 min-w-[165px] sm:min-w-[220px]">
          {showCombatBars && (
            <>
              <div className="flex items-center gap-1.5" aria-label={`Vida de Iris: ${hud.playerHp} de ${hud.playerMaxHp}`}>
                {Array.from({ length: hud.playerMaxHp }).map((_, i) => {
                  const filled = i < hud.playerHp;
                  const low = filled && hud.playerHp <= 2;
                  return (
                    <svg
                      key={i}
                      viewBox="0 0 24 24"
                      className="w-5 h-5 sm:w-6 sm:h-6 shrink-0"
                      aria-hidden="true"
                    >
                      {/* Dark outer silhouette + ribbon-heart socket */}
                      <path
                        d="M12 20.5 L4.5 13 C2 10.5 2.4 6.2 5.6 4.8 C8 3.8 10.6 4.9 12 7 C13.4 4.9 16 3.8 18.4 4.8 C21.6 6.2 22 10.5 19.5 13 Z"
                        fill={filled ? (low ? '#ff4d6d' : '#6be3ff') : 'rgba(18, 12, 26, 0.82)'}
                        stroke={filled ? '#f8f2e4' : '#73607e'}
                        strokeWidth="1.8"
                      />
                      {filled && (
                        <path
                          d="M7 8.2 Q9.5 6.8 11.4 8.6"
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                      )}
                      {low && (
                        <path
                          d="M12 8 L10.5 12.5 L13.5 15 L11.8 18.5"
                          fill="none"
                          stroke="#1f0812"
                          strokeWidth="1.5"
                        />
                      )}
                    </svg>
                  );
                })}
              </div>

              {/* Lumina Special Gauge ([L] Lazo del Alba) */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[11px] tracking-wider uppercase hud-stroke">
                  <span className={specialReady ? 'text-[#ffe680] font-semibold' : 'text-[#cfe6f5]'}>
                    {specialReady ? 'Lazo del Alba · [L]' : 'Luz [L]'}
                  </span>
                  <span className="font-mono-num text-[#f5efe6]">{hud.specialGauge}%</span>
                </div>
                <div className="h-2.5 w-44 sm:w-52 bg-[#140d1e]/90 border border-[#d4a65e]/60 rounded-[2px] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
                  <div
                    className="h-full transition-transform duration-100 origin-left"
                    style={{
                      transform: `scaleX(${hud.specialGauge / 100})`,
                      backgroundColor: specialReady ? '#ffe27a' : '#69dcff',
                    }}
                  />
                </div>
              </div>

              {/* Active Combo Readout */}
              {hud.comboCount >= 2 && (
                <div className="mt-1 flex items-baseline gap-1.5 hud-stroke">
                  <span className="font-mono-num text-2xl sm:text-3xl font-semibold text-[#ffe484] leading-none">
                    {hud.comboCount}
                  </span>
                  <span className="text-[11px] uppercase tracking-[0.18em] text-[#f0dfc2]">
                    Combo
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* TOP-CENTER: Boss HP Bar, Act Title & Marionette Thread Pips */}
        {showCombatBars && (
          <div className="flex-1 max-w-[520px] flex flex-col items-center">
            <div className="w-full flex items-baseline justify-between mb-1 px-0.5 hud-stroke">
              <span className="font-display text-base sm:text-xl font-bold tracking-wide text-[#f8efe2]">
                La Marionetista
              </span>
              <span className="text-xs sm:text-sm text-[#e4c17a] tracking-wide">
                {hud.actTitle}
              </span>
            </div>

            {/* Ornate Crimson-Gold Boss Bar with Delayed Ghost Drain */}
            <div className="relative w-full h-3.5 bg-[#120814]/92 border border-[#d8ae62] rounded-[2px] shadow-[0_4px_14px_rgba(0,0,0,0.75)] overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#f0c878]/75 transition-transform duration-150 origin-left"
                style={{ transform: `scaleX(${bossGhostPct / 100})`, width: '100%' }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#b51d3f] origin-left"
                style={{ transform: `scaleX(${bossPct / 100})`, width: '100%' }}
              />
              <div className="absolute inset-x-0 top-0 h-[1px] bg-white/30" />
            </div>

            {/* Cuttable Golden Thread Pips */}
            <div className="mt-1.5 flex items-center gap-2 hud-stroke" aria-label={`Hilos intactos: ${hud.bossThreads} de ${hud.bossMaxThreads}`}>
              <span className="text-[10px] uppercase tracking-[0.16em] text-[#d9c19b]">Hilos</span>
              <div className="flex items-center gap-1.5">
                {Array.from({ length: hud.bossMaxThreads }).map((_, idx) => {
                  const intact = idx < hud.bossThreads;
                  return (
                    <span
                      key={idx}
                      className="inline-block w-5 h-1.5 rounded-[1px] border"
                      style={{
                        backgroundColor: intact ? '#f2c76e' : 'rgba(28, 16, 32, 0.8)',
                        borderColor: intact ? '#fff1c2' : 'rgba(180, 146, 98, 0.35)',
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TOP-RIGHT: Compact Square Utility Controls (Mute [M], Restart [R], Pause [P]) */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            data-ui-control="true"
            aria-label={hud.settings.muted ? 'Activar sonido (M)' : 'Silenciar sonido (M)'}
            title={hud.settings.muted ? 'Activar sonido [M]' : 'Silenciar [M]'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 rounded-sm bg-[#170e1f]/90 hover:bg-[#2a1936] border border-[#d4a65e]/55 flex items-center justify-center text-[#f4e7d2] transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9">
              <path d="M11 5L6 9H3v6h3l5 4V5z" />
              {hud.settings.muted ? (
                <path d="M16 9l5 6M21 9l-5 6" stroke="#ff6b84" />
              ) : (
                <path d="M15.5 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" />
              )}
            </svg>
          </button>

          {showCombatBars && (
            <button
              type="button"
              tabIndex={-1}
              data-ui-control="true"
              aria-label="Reiniciar acto (R)"
              title="Reiniciar acto [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRetryAct();
              }}
              className="w-10 h-10 rounded-sm bg-[#170e1f]/90 hover:bg-[#2a1936] border border-[#d4a65e]/55 flex items-center justify-center text-[#f4e7d2] transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M3 12a9 9 0 103-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}

          <button
            type="button"
            tabIndex={-1}
            data-ui-control="true"
            aria-label="Pausa (Esc)"
            title="Pausa [Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="w-10 h-10 rounded-sm bg-[#170e1f]/90 hover:bg-[#2a1936] border border-[#d4a65e]/55 flex items-center justify-center text-[#f4e7d2] transition-colors cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* CENTER THEATRICAL CALLOUTS (Boss Intro Plaque or Climax Slow-Mo Parry Cue) */}
      <div className="flex flex-col items-center justify-center my-auto">
        {hud.bossNameVisible && (
          <div className="text-center animate-modal-enter px-6 py-4 bg-[#110814]/88 border-y border-[#e2b96c] shadow-[0_12px_36px_rgba(0,0,0,0.85)]">
            <p className="text-xs uppercase tracking-[0.34em] text-[#e4c17a]">Acto I · El ensayo</p>
            <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-widest text-[#faf2e6] mt-1">
              LA MARIONETISTA
            </h2>
            <p className="font-display italic text-lg text-[#dec8b2] mt-0.5">
              Pesadilla de lo no dicho
            </p>
          </div>
        )}

        {hud.climaxPromptVisible && (
          <div className="mt-28 text-center animate-modal-enter px-7 py-3 bg-[#150816]/90 border border-[#ffe27a] shadow-[0_8px_28px_rgba(0,0,0,0.85)]">
            <p className="font-display text-3xl sm:text-4xl font-bold tracking-widest text-[#ffe680]">
              ¡PARRY FINAL!
            </p>
            <p className="text-xs sm:text-sm tracking-wide text-[#f6ead8] mt-1">
              Pulsa K o Clic derecho para cortar el último hilo
            </p>
          </div>
        )}
      </div>

      {/* BOTTOM SAFE ZONE: Poetic Story Subtitle & Intro Skip Button */}
      <div className="flex flex-col items-center gap-2 pb-1">
        {hud.dialogueText && (
          <div className="max-w-xl text-center px-5 py-2.5 bg-[#100714]/88 border border-[#d4a65e]/45 shadow-[0_6px_22px_rgba(0,0,0,0.75)]">
            {hud.dialogueSpeaker && (
              <span className="block text-[11px] uppercase tracking-[0.22em] text-[#e4be74] mb-0.5">
                {hud.dialogueSpeaker}
              </span>
            )}
            <p className="font-display italic text-lg sm:text-2xl text-[#f9f1e6] leading-snug">
              {hud.dialogueText}
            </p>
          </div>
        )}

        {hud.introSkippable && (
          <button
            type="button"
            data-ui-control="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onSkipIntro();
            }}
            className="pointer-events-auto self-end px-4 py-2 rounded-sm bg-[#160c1d]/90 hover:bg-[#2a1836] border border-[#d4a65e]/60 text-xs sm:text-sm text-[#f3e5ce] tracking-wide cursor-pointer transition-colors whitespace-nowrap"
          >
            Saltar intro · Espacio
          </button>
        )}
      </div>
    </div>
  );
};
