import { describe, expect, it } from 'vitest';
import { GameState } from './GameState';

describe('GameState', () => {
  it('creates a fresh decoy that changes the AI prediction', () => {
    const game = new GameState();
    game.start();
    const before = game.getSnapshot().prediction.target;

    game.deployDecoy({ x: 0, y: 3 });
    const after = game.getSnapshot().prediction.target;

    expect(game.getSnapshot().decoyCharges).toBe(2);
    expect(after).not.toEqual(before);
    expect(after).toEqual({ x: 1, y: 3 });
  });

  it('records a movement and moves the guard toward the predicted target', () => {
    const game = new GameState();
    game.start();
    const guardBefore = game.getSnapshot().guard;

    game.move('right');
    const after = game.getSnapshot();

    expect(after.turn).toBe(1);
    expect(after.learnedTransitions).toBe(1);
    expect(after.guard).not.toEqual(guardBefore);
  });

  it('rejects decoys that are too close to the player', () => {
    const game = new GameState();
    game.start();
    game.deployDecoy({ x: 1, y: 6 });

    expect(game.getSnapshot().decoyCharges).toBe(3);
    expect(game.getSnapshot().event).toBe('noDecoyTarget');
  });

  it('ends the mission when the timer expires', () => {
    const game = new GameState();
    game.start();
    // The runtime intentionally caps one delayed browser frame at 100 ms.
    for (let frame = 0; frame < 900; frame += 1) {
      game.tick(100);
    }

    expect(game.getSnapshot().phase).toBe('lost');
    expect(game.getSnapshot().event).toBe('timeExpired');
  });

  it('supports a complete decoy-driven escape route', () => {
    const game = new GameState();
    game.start();

    game.deployDecoy({ x: 0, y: 3 });
    for (const direction of ['right', 'up', 'right'] as const) {
      game.move(direction);
    }

    game.deployDecoy({ x: 0, y: 3 });
    for (const direction of ['right', 'up'] as const) {
      game.move(direction);
    }

    game.deployDecoy({ x: 1, y: 3 });
    for (const direction of ['right', 'up'] as const) {
      game.move(direction);
    }

    for (const direction of ['up', 'right', 'up', 'up', 'right', 'down', 'right', 'up', 'right'] as const) {
      game.move(direction);
    }

    expect(game.getSnapshot().phase).toBe('won');
    expect(game.getSnapshot().event).toBe('won');
  });
});
