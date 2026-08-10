import { describe, expect, it } from 'vitest';
import { CaseState } from './CaseState';

const collectCorridorEvidence = (game: CaseState): void => {
  for (const hotspotId of ['evidence-hairpin', 'evidence-cctv', 'evidence-access-log', 'evidence-metadata']) {
    game.interact(hotspotId);
  }
};

describe('CaseState', () => {
  it('starts as a resettable title state and exposes the requested snapshot fields', () => {
    const game = new CaseState();
    const ready = game.getSnapshot();

    expect(ready.mode).toBe('title');
    expect(ready.room).toBe('corridor');
    expect(ready.timeRemaining).toBe(480);
    expect(ready.evidence).toHaveLength(5);
    expect(ready.activeDialogue).toBeNull();

    game.start();
    game.move('right');
    expect(game.getSnapshot().player.facing).toBe('right');

    game.reset();
    expect(game.getSnapshot()).toMatchObject({
      started: false,
      mode: 'title',
      room: 'corridor',
      timeRemaining: 480,
      mistakes: 0,
    });
  });

  it('requires the wife alibi before opening the protected interview room', () => {
    const game = new CaseState();
    game.start();
    game.interact('door-seoyeon');
    game.interact('door-taejun');

    expect(game.getSnapshot()).toMatchObject({ room: 'seoyeon', event: 'roomLocked' });

    game.interact('door-corridor-from-seoyeon');
    game.interact('evidence-cctv');
    game.interact('door-seoyeon');
    game.interact('suspect-seoyeon');
    game.selectChoice('seoyeon-exit-time');
    game.interact('door-taejun');

    expect(game.getSnapshot().room).toBe('taejun');
    expect(game.getSnapshot().rooms.find((room) => room.id === 'taejun')?.unlocked).toBe(true);
  });

  it('plays the five-evidence true-ending route in fewer than twelve interactions', () => {
    const game = new CaseState();
    game.start();
    collectCorridorEvidence(game);

    game.interact('door-seoyeon');
    game.interact('suspect-seoyeon');
    game.selectChoice('seoyeon-exit-time');
    game.interact('door-taejun');
    game.interact('suspect-taejun');
    game.selectChoice('taejun-access-log');
    game.selectChoice('taejun-metadata');
    game.interact('door-dohyun');
    game.interact('suspect-dohyun');
    game.selectChoice('dohyun-audio');

    const ending = game.getSnapshot();
    expect(ending.evidence.every((item) => item.found)).toBe(true);
    expect(ending.interrogation.taejun.posture).toBe('cooperative');
    expect(ending.interrogation.dohyun.posture).toBe('broken');
    expect(ending).toMatchObject({
      mode: 'result',
      event: 'caseSolved',
      ending: 'truth-found',
      result: { kind: 'success' },
    });
  });

  it('fails after two unsupported emotional leads', () => {
    const game = new CaseState();
    game.start();
    game.interact('door-seoyeon');
    game.interact('suspect-seoyeon');
    game.selectChoice('seoyeon-affair');
    game.interact('suspect-seoyeon');
    game.selectChoice('seoyeon-affair');

    expect(game.getSnapshot()).toMatchObject({
      mode: 'result',
      event: 'wrongLead',
      ending: 'case-dismissed',
      mistakes: 2,
      result: { kind: 'failure' },
    });
  });

  it('fails the case when the 480-second clock expires and can restart without reload', () => {
    const game = new CaseState();
    game.start();
    game.tick(480_000);

    expect(game.getSnapshot()).toMatchObject({
      mode: 'result',
      event: 'timeExpired',
      ending: 'time-expired',
      timeRemaining: 0,
    });

    game.reset();
    game.start();
    expect(game.getSnapshot()).toMatchObject({ mode: 'explore', room: 'corridor', timeRemaining: 480 });
  });
});
