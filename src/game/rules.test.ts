import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVariableJumpCut,
  calculateRank,
  computeParryOutcome,
  computePlayerDamageToBoss,
  consumeBuffer,
  createEmptyBuffers,
  EchoRecorder,
  formatTimeClock,
  getActBossMaxHp,
  getBeatState,
  getParryWindow,
  getPlayerMaxHp,
  pickHigherRank,
  resolveBossDefeatPhase,
  resolveJumpAttempt,
  tickBuffers,
  triggerBuffer,
  updateCoyoteTimer,
} from './rules';
import {
  ACT3_BEAT_SEC,
  BOSS_ACT_THREADS,
  COYOTE_TIME_SEC,
  DOUBLE_JUMP_VELOCITY,
  INPUT_BUFFER_SEC,
  JUMP_VELOCITY,
} from './constants';

test('input buffer lasts 120ms and consumes cleanly on trigger', () => {
  const buffers = createEmptyBuffers();
  triggerBuffer(buffers, 'jump');
  assert.equal(buffers.jump, INPUT_BUFFER_SEC);
  tickBuffers(buffers, 0.08);
  assert.ok(buffers.jump > 0.03);
  assert.equal(consumeBuffer(buffers, 'jump'), true);
  assert.equal(consumeBuffer(buffers, 'jump'), false);
});

test('coyote time, double jump, and variable jump height cut work accurately', () => {
  // Leaving ledge still grants ground jump during coyote window
  const coyote = updateCoyoteTimer(false, COYOTE_TIME_SEC, 0.05);
  assert.ok(coyote > 0);
  const firstJump = resolveJumpAttempt({
    grounded: false,
    coyoteTimer: coyote,
    jumpsRemaining: 1,
    jumpBuffered: true,
  });
  assert.equal(firstJump.performed, 'ground');
  assert.equal(firstJump.newVy, JUMP_VELOCITY);
  assert.equal(firstJump.jumpsRemaining, 1);

  // Mid-air double jump consumes remaining air jump
  const airJump = resolveJumpAttempt({
    grounded: false,
    coyoteTimer: 0,
    jumpsRemaining: firstJump.jumpsRemaining,
    jumpBuffered: true,
  });
  assert.equal(airJump.performed, 'air');
  assert.equal(airJump.newVy, DOUBLE_JUMP_VELOCITY);
  assert.equal(airJump.jumpsRemaining, 0);

  // No triple jump
  const thirdJump = resolveJumpAttempt({
    grounded: false,
    coyoteTimer: 0,
    jumpsRemaining: airJump.jumpsRemaining,
    jumpBuffered: true,
  });
  assert.equal(thirdJump.performed, 'none');

  // Releasing jump early cuts upward velocity
  const cutVy = applyVariableJumpCut(-600, false);
  assert.ok(cutVy > -350 && cutVy < -200);
  assert.equal(applyVariableJumpCut(-600, true), -600);
});

test('parry cuts a thread, reflects damage, fills special gauge, and staggers on last thread', () => {
  const firstParry = computeParryOutcome({
    parryActive: true,
    hazardParryable: true,
    bossThreads: 2,
    specialGauge: 10,
    easyMode: false,
  });
  assert.equal(firstParry.success, true);
  assert.ok(firstParry.reflectedDamage > 40);
  assert.equal(firstParry.newThreads, 1);
  assert.equal(firstParry.staggerBoss, false);
  assert.ok(firstParry.newSpecialGauge > 10);

  const breakParry = computeParryOutcome({
    parryActive: true,
    hazardParryable: true,
    bossThreads: 1,
    specialGauge: 90,
    easyMode: false,
  });
  assert.equal(breakParry.success, true);
  assert.equal(breakParry.newThreads, 0);
  assert.equal(breakParry.staggerBoss, true);
  assert.equal(breakParry.newSpecialGauge, 100);
});

test('easy mode increases player HP, parry window, and damage output', () => {
  assert.ok(getPlayerMaxHp(true) > getPlayerMaxHp(false));
  assert.ok(getParryWindow(true) > getParryWindow(false));
  assert.ok(
    computePlayerDamageToBoss(3, false, true) > computePlayerDamageToBoss(3, false, false)
  );
  assert.ok(
    computePlayerDamageToBoss(3, true, false) > computePlayerDamageToBoss(3, false, false)
  );
});

test('echo recorder replays player history accurately with delay', () => {
  const recorder = new EchoRecorder(120);
  for (let i = 0; i < 90; i++) {
    recorder.record({
      x: 100 + i * 2,
      y: 500,
      facing: 1,
      attacking: i === 30,
      comboStep: i === 30 ? 2 : 0,
      grounded: true,
    });
  }
  // 60 frames ago from index 89 is sample index 30
  const delayed = recorder.sampleDelayed(60);
  assert.ok(delayed);
  assert.equal(delayed.x, 100 + 30 * 2);
  assert.equal(delayed.attacking, true);
  assert.equal(delayed.comboStep, 2);
});

test('Act 3 musical beat scheduler quantizes beats cleanly at 128 BPM', () => {
  const b0 = getBeatState(0);
  assert.equal(b0.beatIndex, 0);
  assert.equal(b0.beatInBar, 0);
  assert.ok(b0.pulse > 0.99);

  const b3 = getBeatState(ACT3_BEAT_SEC * 3 + 0.01);
  assert.equal(b3.beatIndex, 3);
  assert.equal(b3.beatInBar, 3);
  assert.ok(b3.pulse > 0.8);
});

test('full three-act boss progression is winnable and produces valid S/A/B/C ranks', () => {
  const acts: Array<1 | 2 | 3> = [1, 2, 3];
  for (const act of acts) {
    let bossHp = getActBossMaxHp(act);
    let threads = BOSS_ACT_THREADS[act];
    let actions = 0;

    // Simulate a skilled player landing combos and parries until act clears
    while (bossHp > 0 && actions < 60) {
      actions++;
      if (actions % 4 === 0 && threads > 0) {
        const parry = computeParryOutcome({
          parryActive: true,
          hazardParryable: true,
          bossThreads: threads,
          specialGauge: 50,
          easyMode: false,
        });
        bossHp -= parry.reflectedDamage;
        threads = parry.newThreads;
      } else {
        const step = ((actions % 3) + 1) as 1 | 2 | 3;
        bossHp -= computePlayerDamageToBoss(step, threads === 0, false);
      }
    }

    assert.ok(bossHp <= 0, `Act ${act} must be defeatable within reasonable combat actions`);
    const nextPhase = resolveBossDefeatPhase(act);
    if (act === 1) assert.equal(nextPhase, 'act2_transition');
    if (act === 2) assert.equal(nextPhase, 'act3_transition');
    if (act === 3) assert.equal(nextPhase, 'climax');
  }

  // Verify rank boundaries S, A, B, C
  assert.equal(calculateRank({ elapsedTime: 185, parries: 8, hitsTaken: 0 }), 'S');
  assert.equal(calculateRank({ elapsedTime: 230, parries: 4, hitsTaken: 3 }), 'A');
  assert.equal(calculateRank({ elapsedTime: 260, parries: 2, hitsTaken: 5 }), 'B');
  assert.equal(calculateRank({ elapsedTime: 360, parries: 0, hitsTaken: 8 }), 'C');
  assert.equal(pickHigherRank('B', 'S'), 'S');
  assert.equal(pickHigherRank('S', 'A'), 'S');
  assert.equal(formatTimeClock(245), '04:05');
});
