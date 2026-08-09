import {
  add,
  compareTiles,
  getNeighbors,
  hasLineOfSight,
  isWalkable,
  keyOf,
  nextStepToward,
} from './map';
import type { Decoy, Direction, Prediction, Tile } from './types';

interface PredictorInput {
  from: Tile;
  lastDirection: Direction;
  goal: Tile;
  guard: Tile;
  decoy: Decoy | null;
}

interface Candidate {
  tile: Tile;
  score: number;
  sources: Set<string>;
}

export class SecurityPredictor {
  private readonly transitions = new Map<string, Map<string, number>>();

  public predict(input: PredictorInput): Prediction {
    const candidates = new Map<string, Candidate>();
    const addScore = (tile: Tile, score: number, source: string): void => {
      if (!isWalkable(tile)) {
        return;
      }
      const tileKey = keyOf(tile);
      const current = candidates.get(tileKey) ?? { tile, score: 0, sources: new Set<string>() };
      current.score += score;
      current.sources.add(source);
      candidates.set(tileKey, current);
    };

    addScore(add(input.from, input.lastDirection), 0.9, 'forward');
    addScore(nextStepToward(input.from, input.goal), 0.45, 'goal');

    if (input.decoy) {
      addScore(add(input.decoy.position, input.lastDirection), input.decoy.fresh ? 1.6 : 0.7, 'decoy');
    }

    const observed = this.transitions.get(keyOf(input.from));
    if (observed) {
      for (const [observedKey, count] of observed) {
        const [x, y] = observedKey.split(',').map(Number);
        addScore({ x, y }, Math.min(1.2, count * 0.55), 'history');
      }
    }

    if (candidates.size === 0) {
      for (const neighbor of getNeighbors(input.from)) {
        addScore(neighbor, 1, 'forward');
      }
    }

    for (const candidate of candidates.values()) {
      if (hasLineOfSight(input.guard, candidate.tile)) {
        candidate.score += 0.2;
        candidate.sources.add('sight');
      }
    }

    const sorted = [...candidates.values()].sort((left, right) => {
      const scoreDelta = right.score - left.score;
      return scoreDelta !== 0 ? scoreDelta : compareTiles(left.tile, right.tile);
    });
    const total = sorted.reduce((sum, candidate) => sum + candidate.score, 0);
    const options = sorted.map((candidate) => ({
      tile: { ...candidate.tile },
      probability: total === 0 ? 0 : candidate.score / total,
      sources: [...candidate.sources],
    }));

    return { target: { ...options[0].tile }, options };
  }

  public observe(from: Tile, to: Tile): void {
    const fromKey = keyOf(from);
    const toKey = keyOf(to);
    const row = this.transitions.get(fromKey) ?? new Map<string, number>();
    row.set(toKey, (row.get(toKey) ?? 0) + 1);
    this.transitions.set(fromKey, row);
  }

  public getObservedTransitionCount(): number {
    let total = 0;
    for (const row of this.transitions.values()) {
      for (const count of row.values()) {
        total += count;
      }
    }
    return total;
  }

  public reset(): void {
    this.transitions.clear();
  }
}
