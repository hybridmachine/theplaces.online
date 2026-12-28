// The two sounds of the bag. Apart from sound.test.ts, which is at its length limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {audioHarness, endedEvent} from './audio-harness.ts';

const CUES = ['take', 'set'] as const;
test('the two sounds are silent when sound is off', async () => {
  for (const name of CUES) {
    const {audio, context, setHidden} = audioHarness();
    audio.mementoCue(name); assert.equal(audio.context, null, 'nor is anything made ready');
    await audio.toggle(); audio.mementoCue(name); assert.ok(audio.puzzleNodes.size > 0, name);
    for (const voice of [...audio.puzzleNodes]) endedEvent(voice.osc.onended); assert.equal(audio.puzzleNodes.size, 0, 'and is over by itself');
    context.currentTime = 5; setHidden(true); audio.mementoCue(name); assert.equal(audio.puzzleNodes.size, 0, 'hidden');
    setHidden(false); await audio.toggle(); audio.mementoCue(name); assert.equal(audio.puzzleNodes.size, 0, 'muted');
  }
});

test('they sound in a paused view, never pile up, and are no louder than a piece of a jigsaw', async () => {
  const {audio, context} = audioHarness(), {createGain} = context, peaks: number[] = [];
  context.createGain = () => { const node = createGain(); node.gain.linearRampToValueAtTime = (value?: number) => { peaks.push(value ?? 0); }; return node; };
  await audio.toggle(); const loudest = (play: () => void) => { peaks.length = 0; play(); return Math.max(...peaks); }, join = loudest(() => audio.puzzleCue('join'));
  for (const name of CUES) { context.currentTime += 5; const peak = loudest(() => audio.mementoCue(name)); assert.ok(peak > 0 && peak <= join, `${name}: ${peak}`); }
  const {size} = audio.puzzleNodes; audio.hold(); assert.equal(audio.puzzleNodes.size, size);
  for (let i = 0; i < 100; i++) audio.mementoCue('take'); assert.ok(audio.puzzleNodes.size <= 24);
  for (const broken of ['createGain', 'createOscillator'] as const) { Object.assign(context, {[broken]() { throw new Error('no more nodes'); }}); assert.doesNotThrow(() => audio.mementoCue('set')); }
  await audio.toggle();
});
