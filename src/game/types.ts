/** Renderer-agnostic data contracts for the interrogation game. */

export type CaseMode = 'title' | 'explore' | 'dialogue' | 'result';
export type CaseMoveDirection = 'left' | 'right';
export type CaseRoomId = 'corridor' | 'seoyeon' | 'taejun' | 'dohyun';
export type CaseFacing = CaseMoveDirection;
export type EvidenceId = 'hairpin' | 'cctv' | 'access-log' | 'metadata' | 'audio-backup';
export type SuspectId = 'taejun' | 'dohyun';
export type CaseEndingId = 'truth-found' | 'case-dismissed' | 'time-expired';

export type CaseEventCode =
  | 'ready'
  | 'caseStarted'
  | 'moved'
  | 'roomEntered'
  | 'roomLocked'
  | 'nothingNearby'
  | 'evidenceFound'
  | 'evidenceAlreadyFound'
  | 'dialogueOpened'
  | 'choiceUnavailable'
  | 'alibiConfirmed'
  | 'accessLogPressed'
  | 'audioBackupRecovered'
  | 'wrongLead'
  | 'unfoundedDeal'
  | 'prematureAccusation'
  | 'timeExpired'
  | 'caseSolved';

export interface CasePlayer {
  /** Horizontal position within the current room, from 0 to 100. */
  x: number;
  facing: CaseFacing;
}

export interface EvidenceDefinition {
  id: EvidenceId;
  label: string;
  description: string;
  obtainedIn: CaseRoomId;
}

export interface CaseEvidenceSnapshot extends EvidenceDefinition {
  found: boolean;
  highlighted: boolean;
}

export type HotspotKind = 'evidence' | 'suspect' | 'door';

export interface CaseHotspotDefinition {
  id: string;
  room: CaseRoomId;
  label: string;
  x: number;
  kind: HotspotKind;
  evidenceId?: EvidenceId;
  targetRoom?: CaseRoomId;
}

export interface CaseHotspotSnapshot extends CaseHotspotDefinition {
  available: boolean;
  interacted: boolean;
}

export interface CaseDialogueChoice {
  id: string;
  label: string;
  detail?: string;
  disabled: boolean;
}

export interface CaseDialogue {
  id: string;
  speaker: string;
  name: string;
  line: string;
  choices: CaseDialogueChoice[];
}

export interface InterrogationMeters {
  trust: number;
  fear: number;
  guilt: number;
  evidencePressure: number;
}

export type InterrogationPosture = 'guarded' | 'wavering' | 'cooperative' | 'broken';

export interface SuspectReadout extends InterrogationMeters {
  posture: InterrogationPosture;
}

export interface InterrogationSnapshot {
  taejun: SuspectReadout;
  dohyun: SuspectReadout;
}

export interface CaseRoomSnapshot {
  id: CaseRoomId;
  label: string;
  unlocked: boolean;
  current: boolean;
}

export interface CaseResult {
  kind: 'success' | 'failure';
  title: string;
  summary: string;
  detail?: string;
}

export interface CaseSnapshot {
  revision: number;
  started: boolean;
  mode: CaseMode;
  room: CaseRoomId;
  player: CasePlayer;
  objective: string;
  event: CaseEventCode;
  message: string;
  evidence: CaseEvidenceSnapshot[];
  activeDialogue: CaseDialogue | null;
  /** Alias retained for DOM HUD integrations that expect `dialogue`. */
  dialogue: CaseDialogue | null;
  choices: CaseDialogueChoice[];
  hotspots: CaseHotspotSnapshot[];
  rooms: CaseRoomSnapshot[];
  timeRemaining: number;
  mistakes: number;
  maxMistakes: number;
  interrogation: InterrogationSnapshot;
  result: CaseResult | null;
  ending: CaseEndingId | null;
}
