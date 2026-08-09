export type Direction = 'up' | 'right' | 'down' | 'left';

export type Phase = 'infiltrate' | 'escape' | 'won' | 'lost';

export type EventCode =
  | 'ready'
  | 'started'
  | 'moved'
  | 'blocked'
  | 'decoyPlaced'
  | 'noDecoyTarget'
  | 'noDecoyCharges'
  | 'predictionHit'
  | 'predictionMiss'
  | 'coreTaken'
  | 'captured'
  | 'spotted'
  | 'timeExpired'
  | 'turnsExpired'
  | 'won';

export interface Tile {
  x: number;
  y: number;
}

export interface Decoy {
  position: Tile;
  ttl: number;
  fresh: boolean;
}

export interface PredictionOption {
  tile: Tile;
  probability: number;
  sources: string[];
}

export interface Prediction {
  target: Tile;
  options: PredictionOption[];
}

export interface GameSnapshot {
  revision: number;
  started: boolean;
  phase: Phase;
  event: EventCode;
  player: Tile;
  guard: Tile;
  core: Tile;
  exit: Tile;
  coreTaken: boolean;
  decoy: Decoy | null;
  decoyCharges: number;
  alert: number;
  turn: number;
  maxTurns: number;
  secondsRemaining: number;
  prediction: Prediction;
  learnedTransitions: number;
}
