import React from 'react';
import { formatTimeClock } from '../game/rules';
import type { GameSettings, RankGrade, RunStats } from '../game/types';

interface SettingsControlsProps {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
}

const SettingsControls: React.FC<SettingsControlsProps> = ({ settings, onChange }) => {
  return (
    <div className="space-y-4 text-left">
      <div>
        <div className="flex items-center justify-between text-sm mb-1.5">
          <label htmlFor="volume-slider" className="text-[#eadcc8] font-medium">
            Volumen general
          </label>
          <span className="font-mono-num text-xs text-[#e5bf74]">
            {settings.muted ? 'Silenciado' : `${Math.round(settings.volume * 100)}%`}
          </span>
        </div>
        <input
          id="volume-slider"
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.volume * 100)}
          onChange={(e) => onChange({ volume: Number(e.target.value) / 100, muted: false })}
          className="w-full accent-[#d8ab5b] cursor-pointer"
        />
      </div>

      <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
        <div>
          <span className="block text-sm font-medium text-[#f5ece0]">Modo fácil</span>
          <span className="block text-xs text-[#bfb0c9]">
            Más vitalidad, mayor ventana de parry y ataques algo más pausados.
          </span>
        </div>
        <input
          type="checkbox"
          checked={settings.easyMode}
          onChange={(e) => onChange({ easyMode: e.target.checked })}
          className="w-5 h-5 accent-[#d8ab5b] cursor-pointer shrink-0"
        />
      </label>

      <label className="flex items-center justify-between gap-4 cursor-pointer py-1">
        <div>
          <span className="block text-sm font-medium text-[#f5ece0]">Reducir destellos</span>
          <span className="block text-xs text-[#bfb0c9]">
            Suaviza los flashes de impacto, parries y brillos intensos.
          </span>
        </div>
        <input
          type="checkbox"
          checked={settings.reduceFlashes}
          onChange={(e) => onChange({ reduceFlashes: e.target.checked })}
          className="w-5 h-5 accent-[#d8ab5b] cursor-pointer shrink-0"
        />
      </label>
    </div>
  );
};

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#08040c]/82">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="w-full max-w-md bg-[#160d1f] border border-[#d6aa5c] p-6 sm:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.85)] animate-modal-enter"
      >
        <h2
          id="settings-title"
          className="font-display text-3xl font-bold text-[#faf2e6] tracking-wide mb-5 text-center"
        >
          Ajustes del Teatro
        </h2>

        <SettingsControls settings={settings} onChange={onChange} />

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={onClose}
            className="px-7 py-2.5 rounded-sm bg-[#8d1934] hover:bg-[#a61f3f] text-[#fdf7ee] border border-[#e6be72] font-medium text-sm tracking-wide cursor-pointer transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};

interface PauseModalProps {
  actTitle: string;
  settings: GameSettings;
  onChangeSettings: (partial: Partial<GameSettings>) => void;
  onResume: () => void;
  onRetryAct: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  actTitle,
  settings,
  onChangeSettings,
  onResume,
  onRetryAct,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#08040c]/82">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="w-full max-w-md bg-[#160d1f] border border-[#d6aa5c] p-6 sm:p-7 shadow-[0_20px_60px_rgba(0,0,0,0.85)] animate-modal-enter"
      >
        <div className="text-center mb-5">
          <p className="text-xs uppercase tracking-[0.25em] text-[#dfba72]">{actTitle}</p>
          <h2 id="pause-title" className="font-display text-4xl font-bold text-[#faf2e6] mt-0.5">
            Pausa
          </h2>
        </div>

        <SettingsControls settings={settings} onChange={onChangeSettings} />

        <div className="mt-6 pt-5 border-t border-[#d6aa5c]/30 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-sm bg-[#8d1934] hover:bg-[#a61f3f] text-[#fdf7ee] border border-[#e6be72] font-semibold tracking-wide cursor-pointer transition-colors"
          >
            Reanudar
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRetryAct}
              className="py-2.5 rounded-sm bg-[#231430] hover:bg-[#311d42] text-[#f2e4ce] border border-[#d6aa5c]/50 text-sm font-medium cursor-pointer transition-colors"
            >
              Reiniciar acto
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="py-2.5 rounded-sm bg-[#231430] hover:bg-[#311d42] text-[#f2e4ce] border border-[#d6aa5c]/50 text-sm font-medium cursor-pointer transition-colors"
            >
              Ir al título
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface DefeatModalProps {
  actTitle: string;
  stats: RunStats;
  onRetryAct: () => void;
  onReturnTitle: () => void;
}

export const DefeatModal: React.FC<DefeatModalProps> = ({
  actTitle,
  stats,
  onRetryAct,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#08040c]/82">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="defeat-title"
        className="w-full max-w-md bg-[#160b1c] border border-[#c7425b] p-6 sm:p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.88)] animate-modal-enter"
      >
        <p className="text-xs uppercase tracking-[0.26em] text-[#e5a4b0]">{actTitle}</p>
        <h2 id="defeat-title" className="font-display text-4xl font-bold text-[#faf2e6] mt-1">
          El telón se cierra
        </h2>
        <p className="text-sm text-[#ccb8c7] mt-1.5">
          Puedes reintentar este acto al instante sin perder tu avance.
        </p>

        <div className="mt-6 grid grid-cols-3 gap-3 py-4 border-y border-[#d6aa5c]/25">
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-[#b7a3ba]">Acto</span>
            <span className="font-mono-num text-xl font-semibold text-[#f8efe2]">
              {stats.currentAct} / 3
            </span>
          </div>
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-[#b7a3ba]">Jefa</span>
            <span className="font-mono-num text-xl font-semibold text-[#f27b90]">
              {stats.bossHpPercent}%
            </span>
          </div>
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-[#b7a3ba]">Parries</span>
            <span className="font-mono-num text-xl font-semibold text-[#ffe282]">
              {stats.parries}
            </span>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetryAct}
            className="w-full py-3 rounded-sm bg-[#8d1934] hover:bg-[#a61f3f] text-[#fdf7ee] border border-[#e6be72] font-display text-2xl font-semibold tracking-wide cursor-pointer transition-colors"
          >
            Reintentar acto
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2.5 rounded-sm bg-[#21132b] hover:bg-[#301c3f] text-[#eadcc8] border border-[#d6aa5c]/45 text-sm font-medium cursor-pointer transition-colors"
          >
            Volver al título
          </button>
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  stats: RunStats;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

const RANK_COLORS: Record<RankGrade, { fill: string; stroke: string; label: string }> = {
  S: { fill: '#ffe57f', stroke: '#fff7d1', label: 'Ovación magistral' },
  A: { fill: '#8ceeff', stroke: '#d6f9ff', label: 'Gran función' },
  B: { fill: '#e8c488', stroke: '#f8e6c6', label: 'Aplauso sincero' },
  C: { fill: '#d699a8', stroke: '#f2d3dc', label: 'Función concluida' },
};

export const VictoryModal: React.FC<VictoryModalProps> = ({
  stats,
  onPlayAgain,
  onReturnTitle,
}) => {
  const rankMeta = RANK_COLORS[stats.rank];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#09050f]/78 overflow-y-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
        className="w-full max-w-lg bg-[#160d1f] border border-[#e2b96c] p-6 sm:p-8 text-center shadow-[0_24px_70px_rgba(0,0,0,0.88)] animate-modal-enter my-auto"
      >
        <p className="text-xs uppercase tracking-[0.28em] text-[#e4bf76]">
          Fin de la función
        </p>
        <h2 id="victory-title" className="font-display text-4xl sm:text-5xl font-bold text-[#faf2e6] mt-1">
          Amanecer en el Teatro
        </h2>

        {/* Bespoke SVG Theatrical Rank Seal */}
        <div className="mt-4 flex flex-col items-center">
          <svg viewBox="0 0 120 120" className="w-24 h-24" role="img" aria-label={`Nota final ${stats.rank}`}>
            <circle cx="60" cy="60" r="52" fill="#23122a" stroke={rankMeta.fill} strokeWidth="2.5" />
            <circle cx="60" cy="60" r="44" fill="none" stroke={rankMeta.stroke} strokeWidth="1" strokeDasharray="4 4" />
            <text
              x="60"
              y="76"
              textAnchor="middle"
              fontFamily="Cormorant Garamond, Georgia, serif"
              fontWeight="700"
              fontSize="60"
              fill={rankMeta.fill}
            >
              {stats.rank}
            </text>
          </svg>
          <span className="font-display italic text-lg text-[#eed6ac] mt-1">{rankMeta.label}</span>
        </div>

        {/* Mastery Metrics */}
        <div className="mt-5 grid grid-cols-3 gap-3 py-4 border-y border-[#e2b96c]/30">
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-[#b7a5c0]">Tiempo</span>
            <span className="font-mono-num text-xl font-semibold text-[#faf2e6]">
              {formatTimeClock(stats.elapsedTime)}
            </span>
          </div>
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-[#b7a5c0]">Parries</span>
            <span className="font-mono-num text-xl font-semibold text-[#ffe482]">
              {stats.parries}
            </span>
          </div>
          <div>
            <span className="block text-[11px] uppercase tracking-wider text-[#b7a5c0]">Golpes</span>
            <span className="font-mono-num text-xl font-semibold text-[#f59cb0]">
              {stats.hitsTaken}
            </span>
          </div>
        </div>

        {/* Theatrical Credits */}
        <div className="mt-4 text-xs text-[#cbbcd1] space-y-1 animate-credit-reveal">
          <p className="uppercase tracking-[0.22em] text-[#dfba72] text-[11px]">Créditos</p>
          <p>Protagonista · Iris · Lazo de Luz</p>
          <p>Antagonista · La Marionetista · Pesadilla de lo no dicho</p>
          <p>Arte vectorial, collage stop-motion y música orquestal · Sintetizados en tiempo real</p>
          {stats.bestRank && (
            <p className="text-[#e8c67e] pt-1">Mejor nota histórica · {stats.bestRank}</p>
          )}
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 py-3 rounded-sm bg-[#8d1934] hover:bg-[#a61f3f] text-[#fdf7ee] border border-[#e6be72] font-display text-2xl font-semibold tracking-wide cursor-pointer transition-colors"
          >
            Volver a jugar
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="sm:w-40 py-3 rounded-sm bg-[#21132b] hover:bg-[#301c3f] text-[#eadcc8] border border-[#d6aa5c]/45 text-sm font-medium cursor-pointer transition-colors"
          >
            Título
          </button>
        </div>
      </div>
    </div>
  );
};
