import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { DefeatModal, PauseModal, SettingsModal, VictoryModal } from './components/Modals';
import { TitleOverlay } from './components/TitleOverlay';
import { TouchControls } from './components/TouchControls';
import { ACT_TITLES, DEFAULT_SETTINGS } from './game/constants';
import { TheatreGameEngine, type TouchAction } from './game/engine';
import type { GameSettings, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  shellState: 'title',
  phase: 'title',
  actNumber: 1,
  actTitle: ACT_TITLES[1],
  playerHp: 6,
  playerMaxHp: 6,
  specialGauge: 0,
  comboCount: 0,
  bossHp: 420,
  bossMaxHp: 420,
  bossGhostHp: 420,
  bossThreads: 3,
  bossMaxThreads: 3,
  bossNameVisible: false,
  dialogueText: null,
  dialogueSpeaker: null,
  climaxPromptVisible: false,
  introSkippable: false,
  runStats: {
    elapsedTime: 0,
    parries: 0,
    hitsTaken: 0,
    maxCombo: 0,
    threadsCut: 0,
    currentAct: 1,
    bossHpPercent: 100,
    rank: 'B',
    bestRank: null,
  },
  settings: { ...DEFAULT_SETTINGS },
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TheatreGameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [titleSettingsOpen, setTitleSettingsOpen] = useState(false);
  const [isTouchOrNarrow, setIsTouchOrNarrow] = useState(false);

  // Detect touch capability or compact mobile viewport for on-screen touch controls
  useEffect(() => {
    const checkTouch = () => {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      const narrow = window.innerWidth <= 900;
      setIsTouchOrNarrow(hasTouch || narrow);
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  // Mount Canvas simulation engine ONCE so React HUD state never tears down the canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new TheatreGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    // Support ?autostart=1 to jump straight into playable Act 1
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame(true, false);
    }

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    setTitleSettingsOpen(false);
    engineRef.current?.startGame(false);
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    engineRef.current?.updateSettings(partial);
  };

  const handleTouchAction = (action: TouchAction, pressed: boolean) => {
    engineRef.current?.setTouchAction(action, pressed);
  };

  const showTouchControls =
    isTouchOrNarrow &&
    hud.shellState === 'playing' &&
    hud.phase !== 'intro' &&
    hud.phase !== 'act2_transition' &&
    hud.phase !== 'act3_transition';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#09050e]">
      {/* Isolated Canvas Mount — never unmounted on HUD updates */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          data-testid="theatre-canvas"
          className="block w-full h-full"
        />
      </div>

      {/* Title Screen */}
      {hud.shellState === 'title' && (
        <TitleOverlay
          bestRank={hud.runStats.bestRank}
          onStart={handleStart}
          onOpenSettings={() => setTitleSettingsOpen(true)}
        />
      )}

      {/* Title Settings Modal */}
      {hud.shellState === 'title' && titleSettingsOpen && (
        <SettingsModal
          settings={hud.settings}
          onChange={handleUpdateSettings}
          onClose={() => setTitleSettingsOpen(false)}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud.shellState === 'playing' && (
        <GameHud
          hud={hud}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onRetryAct={() => engineRef.current?.retryCurrentAct()}
          onSkipIntro={() => engineRef.current?.skipIntro()}
        />
      )}

      {/* Mobile Touch Controls */}
      <TouchControls
        visible={showTouchControls}
        specialReady={hud.specialGauge >= 100}
        onAction={handleTouchAction}
      />

      {/* Pause Modal */}
      {hud.shellState === 'paused' && (
        <PauseModal
          actTitle={hud.actTitle}
          settings={hud.settings}
          onChangeSettings={handleUpdateSettings}
          onResume={() => engineRef.current?.resumeGame()}
          onRetryAct={() => engineRef.current?.retryCurrentAct()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Defeat Modal (Instant Act Retry) */}
      {hud.shellState === 'gameover' && hud.phase === 'defeat' && (
        <DefeatModal
          actTitle={hud.actTitle}
          stats={hud.runStats}
          onRetryAct={() => engineRef.current?.retryCurrentAct()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {/* Victory Modal (Rank S/A/B/C + Credits) */}
      {hud.shellState === 'gameover' && hud.phase === 'victory' && (
        <VictoryModal
          stats={hud.runStats}
          onPlayAgain={() => engineRef.current?.startGame(true)}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
