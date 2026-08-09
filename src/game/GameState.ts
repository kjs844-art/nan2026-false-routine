import {
  CORE,
  EXIT,
  GUARD_START,
  START,
  add,
  cloneTile,
  hasLineOfSight,
  isWalkable,
  manhattan,
  nextStepToward,
  sameTile,
} from './map';
import { SecurityPredictor } from './SecurityPredictor';
import type { Decoy, Direction, EventCode, GameSnapshot, Phase, Prediction, Tile } from './types';

const SESSION_SECONDS = 90;
const MAX_TURNS = 30;

export class GameState {
  private readonly predictor = new SecurityPredictor();
  private player = cloneTile(START);
  private guard = cloneTile(GUARD_START);
  private phase: Phase = 'infiltrate';
  private event: EventCode = 'ready';
  private started = false;
  private coreTaken = false;
  private decoy: Decoy | null = null;
  private decoyCharges = 3;
  private alert = 0;
  private turn = 0;
  private secondsRemaining = SESSION_SECONDS;
  private elapsedMilliseconds = 0;
  private lastDirection: Direction = 'right';
  private revision = 0;

  public start(): void {
    if (this.started || this.isTerminal()) {
      return;
    }
    this.started = true;
    this.event = 'started';
    this.bump();
  }

  public reset(): void {
    this.predictor.reset();
    this.player = cloneTile(START);
    this.guard = cloneTile(GUARD_START);
    this.phase = 'infiltrate';
    this.event = 'ready';
    this.started = false;
    this.coreTaken = false;
    this.decoy = null;
    this.decoyCharges = 3;
    this.alert = 0;
    this.turn = 0;
    this.secondsRemaining = SESSION_SECONDS;
    this.elapsedMilliseconds = 0;
    this.lastDirection = 'right';
    this.bump();
  }

  public tick(deltaMilliseconds: number): void {
    if (!this.started || this.isTerminal()) {
      return;
    }
    const previousSeconds = this.secondsRemaining;
    // Phaser can hand us a very large delta after a browser tab has been
    // throttled.  A single delayed frame must not consume an entire mission.
    const safeDelta = Math.min(100, Math.max(0, deltaMilliseconds));
    this.elapsedMilliseconds += safeDelta;
    this.secondsRemaining = Math.max(0, SESSION_SECONDS - Math.floor(this.elapsedMilliseconds / 1000));
    if (this.secondsRemaining === 0) {
      this.lose('timeExpired');
      return;
    }
    if (previousSeconds !== this.secondsRemaining) {
      this.bump();
    }
  }

  public move(direction: Direction): void {
    if (!this.started || this.isTerminal()) {
      return;
    }
    const destination = add(this.player, direction);
    if (!isWalkable(destination) || sameTile(destination, this.guard)) {
      this.event = 'blocked';
      this.bump();
      return;
    }

    const prediction = this.getPrediction();
    const previousPlayer = cloneTile(this.player);
    this.player = destination;
    this.lastDirection = direction;
    this.predictor.observe(previousPlayer, destination);
    this.turn += 1;

    const wasCorrect = sameTile(destination, prediction.target);
    this.alert = Math.max(0, Math.min(3, this.alert + (wasCorrect ? 1 : -1)));
    this.event = wasCorrect ? 'predictionHit' : 'predictionMiss';

    if (!this.coreTaken && sameTile(this.player, CORE)) {
      this.coreTaken = true;
      this.phase = 'escape';
      this.event = 'coreTaken';
    }

    this.moveGuard(prediction.target, this.alert >= 3 ? 2 : 1);
    if (this.isTerminal()) {
      return;
    }

    if (this.coreTaken && sameTile(this.player, EXIT)) {
      this.phase = 'won';
      this.event = 'won';
      this.bump();
      return;
    }

    this.ageDecoy();
    if (this.turn >= MAX_TURNS) {
      this.lose('turnsExpired');
      return;
    }
    this.bump();
  }

  public deployDecoy(tile: Tile | null): void {
    if (!this.started || this.isTerminal()) {
      return;
    }
    if (this.decoyCharges === 0) {
      this.event = 'noDecoyCharges';
      this.bump();
      return;
    }
    if (!tile || !this.canDeployDecoy(tile)) {
      this.event = 'noDecoyTarget';
      this.bump();
      return;
    }
    this.decoy = { position: cloneTile(tile), ttl: 2, fresh: true };
    this.decoyCharges -= 1;
    this.event = 'decoyPlaced';
    this.bump();
  }

  public canDeployDecoy(tile: Tile): boolean {
    return (
      isWalkable(tile) &&
      !sameTile(tile, this.player) &&
      !sameTile(tile, this.guard) &&
      !sameTile(tile, CORE) &&
      !sameTile(tile, EXIT) &&
      manhattan(tile, this.player) >= 2 &&
      manhattan(tile, this.player) <= 4
    );
  }

  public getSnapshot(): GameSnapshot {
    return {
      revision: this.revision,
      started: this.started,
      phase: this.phase,
      event: this.event,
      player: cloneTile(this.player),
      guard: cloneTile(this.guard),
      core: cloneTile(CORE),
      exit: cloneTile(EXIT),
      coreTaken: this.coreTaken,
      decoy: this.decoy ? { position: cloneTile(this.decoy.position), ttl: this.decoy.ttl, fresh: this.decoy.fresh } : null,
      decoyCharges: this.decoyCharges,
      alert: this.alert,
      turn: this.turn,
      maxTurns: MAX_TURNS,
      secondsRemaining: this.secondsRemaining,
      prediction: this.getPrediction(),
      learnedTransitions: this.predictor.getObservedTransitionCount(),
    };
  }

  private getPrediction(): Prediction {
    return this.predictor.predict({
      from: this.player,
      lastDirection: this.lastDirection,
      goal: this.coreTaken ? EXIT : CORE,
      guard: this.guard,
      decoy: this.decoy,
    });
  }

  private moveGuard(target: Tile, steps: number): void {
    for (let index = 0; index < steps; index += 1) {
      this.guard = nextStepToward(this.guard, target);
      if (sameTile(this.guard, this.player)) {
        this.lose('captured');
        return;
      }
      if (hasLineOfSight(this.guard, this.player, 1)) {
        this.lose('spotted');
        return;
      }
    }
  }

  private ageDecoy(): void {
    if (!this.decoy) {
      return;
    }
    this.decoy.ttl -= 1;
    this.decoy.fresh = false;
    if (this.decoy.ttl <= 0) {
      this.decoy = null;
    }
  }

  private lose(event: Extract<EventCode, 'captured' | 'spotted' | 'timeExpired' | 'turnsExpired'>): void {
    this.phase = 'lost';
    this.event = event;
    this.bump();
  }

  private isTerminal(): boolean {
    return this.phase === 'won' || this.phase === 'lost';
  }

  private bump(): void {
    this.revision += 1;
  }
}
