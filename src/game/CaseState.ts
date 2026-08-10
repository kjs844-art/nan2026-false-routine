import {
  CASE_CONFIG,
  CASE_EVIDENCE,
  CASE_ROOM_ORDER,
  CASE_TEXT,
  choice,
  getEvidence,
  getRoomHotspots,
} from './content/case';
import { InterrogationEngine } from './InterrogationEngine';
import type {
  CaseDialogue,
  CaseDialogueChoice,
  CaseEndingId,
  CaseEventCode,
  CaseEvidenceSnapshot,
  CaseHotspotDefinition,
  CaseHotspotSnapshot,
  CaseMode,
  CaseMoveDirection,
  CasePlayer,
  CaseResult,
  CaseRoomId,
  CaseRoomSnapshot,
  CaseSnapshot,
  EvidenceId,
} from './types';

type DialogueId = 'seoyeon' | 'taejun' | 'taejun-metadata' | 'dohyun';

const clampPosition = (value: number): number => Math.max(0, Math.min(100, value));

const cloneChoice = (item: CaseDialogueChoice): CaseDialogueChoice => ({ ...item });

const cloneDialogue = (dialogue: CaseDialogue | null): CaseDialogue | null => {
  if (!dialogue) {
    return null;
  }
  return { ...dialogue, choices: dialogue.choices.map(cloneChoice) };
};

const cloneResult = (result: CaseResult | null): CaseResult | null => (result ? { ...result } : null);

/**
 * Pure state machine for the complete short case. Phaser and the DOM only read
 * snapshots from this class and forward player intent to its public methods.
 */
export class CaseState {
  private readonly interrogation = new InterrogationEngine();
  private started = false;
  private mode: CaseMode = 'title';
  private room: CaseRoomId = 'corridor';
  private player: CasePlayer = { x: CASE_CONFIG.startX, facing: 'right' };
  private foundEvidence = new Set<EvidenceId>();
  private highlightedEvidence: EvidenceId | null = null;
  private interactedHotspots = new Set<string>();
  private activeDialogue: CaseDialogue | null = null;
  private seoyeonAlibi = false;
  private taejunAccessPressed = false;
  private mistakes = 0;
  private remainingMilliseconds: number = CASE_CONFIG.durationMilliseconds;
  private event: CaseEventCode = 'ready';
  private message: string = CASE_TEXT.events.ready;
  private result: CaseResult | null = null;
  private ending: CaseEndingId | null = null;
  private revision = 0;

  public start(): void {
    if (this.started || this.isTerminal()) {
      return;
    }
    this.started = true;
    this.mode = 'explore';
    this.setEvent('caseStarted', CASE_TEXT.events.caseStarted);
  }

  public reset(): void {
    this.interrogation.reset();
    this.started = false;
    this.mode = 'title';
    this.room = 'corridor';
    this.player = { x: CASE_CONFIG.startX, facing: 'right' };
    this.foundEvidence = new Set<EvidenceId>();
    this.highlightedEvidence = null;
    this.interactedHotspots = new Set<string>();
    this.activeDialogue = null;
    this.seoyeonAlibi = false;
    this.taejunAccessPressed = false;
    this.mistakes = 0;
    this.remainingMilliseconds = CASE_CONFIG.durationMilliseconds;
    this.event = 'ready';
    this.message = CASE_TEXT.events.ready;
    this.result = null;
    this.ending = null;
    this.bump();
  }

  public move(direction: CaseMoveDirection): void {
    if (!this.canExplore()) {
      return;
    }

    this.player.facing = direction;
    const candidate = clampPosition(
      this.player.x + (direction === 'right' ? CASE_CONFIG.movementStep : -CASE_CONFIG.movementStep),
    );

    if (candidate === 100 && direction === 'right') {
      this.tryTransition(1);
      return;
    }
    if (candidate === 0 && direction === 'left') {
      this.tryTransition(-1);
      return;
    }

    this.player.x = candidate;
    this.setEvent('moved', CASE_TEXT.events.moved);
  }

  public interact(hotspotId?: string): void {
    if (!this.canExplore()) {
      return;
    }

    const hotspot = this.findHotspot(hotspotId);
    if (!hotspot) {
      this.setEvent('nothingNearby', CASE_TEXT.events.nothingNearby);
      return;
    }

    if (hotspot.kind === 'door') {
      if (hotspot.targetRoom) {
        this.tryEnterRoom(hotspot.targetRoom);
      }
      return;
    }

    if (hotspot.kind === 'evidence' && hotspot.evidenceId) {
      this.collectEvidence(hotspot);
      return;
    }

    this.openDialogueForRoom();
  }

  public selectChoice(choiceId: string): void {
    if (!this.started || this.mode !== 'dialogue' || !this.activeDialogue) {
      return;
    }

    const selected = this.activeDialogue.choices.find((item) => item.id === choiceId);
    if (!selected || selected.disabled) {
      this.setEvent('choiceUnavailable', CASE_TEXT.events.choiceUnavailable);
      return;
    }

    switch (choiceId) {
      case 'seoyeon-exit-time':
        this.confirmSeoyeonAlibi();
        return;
      case 'seoyeon-affair':
      case 'taejun-affair':
      case 'taejun-threat':
        this.recordWrongLead();
        return;
      case 'seoyeon-accuse':
      case 'dohyun-accuse':
        this.fail('prematureAccusation', 'case-dismissed', CASE_TEXT.events.prematureAccusation);
        return;
      case 'taejun-deal':
      case 'taejun-release':
      case 'dohyun-deal':
        this.fail('unfoundedDeal', 'case-dismissed', CASE_TEXT.events.unfoundedDeal);
        return;
      case 'taejun-access-log':
        this.pressTaejunWithAccessLog();
        return;
      case 'taejun-metadata':
        this.recoverAudioBackup();
        return;
      case 'dohyun-audio':
        this.confrontDohyun();
        return;
      default:
        this.setEvent('choiceUnavailable', CASE_TEXT.events.choiceUnavailable);
    }
  }

  public tick(deltaMilliseconds: number): void {
    if (!this.started || this.isTerminal() || !Number.isFinite(deltaMilliseconds)) {
      return;
    }

    const previousSeconds = this.timeRemainingSeconds();
    this.remainingMilliseconds = Math.max(0, this.remainingMilliseconds - Math.max(0, deltaMilliseconds));
    if (this.remainingMilliseconds === 0) {
      this.fail('timeExpired', 'time-expired', CASE_TEXT.events.timeExpired);
      return;
    }
    if (this.timeRemainingSeconds() !== previousSeconds) {
      this.bump();
    }
  }

  public getSnapshot(): CaseSnapshot {
    const activeDialogue = cloneDialogue(this.activeDialogue);
    return {
      revision: this.revision,
      started: this.started,
      mode: this.mode,
      room: this.room,
      player: { ...this.player },
      objective: this.getObjective(),
      event: this.event,
      message: this.message,
      evidence: this.getEvidenceSnapshot(),
      activeDialogue,
      dialogue: cloneDialogue(activeDialogue),
      choices: activeDialogue ? activeDialogue.choices.map(cloneChoice) : [],
      hotspots: this.getHotspotSnapshot(),
      rooms: this.getRoomSnapshot(),
      timeRemaining: this.timeRemainingSeconds(),
      mistakes: this.mistakes,
      maxMistakes: CASE_CONFIG.maxMistakes,
      interrogation: this.interrogation.getSnapshot(),
      result: cloneResult(this.result),
      ending: this.ending,
    };
  }

  private canExplore(): boolean {
    return this.started && this.mode === 'explore' && !this.isTerminal();
  }

  private isTerminal(): boolean {
    return this.mode === 'result';
  }

  private tryTransition(offset: -1 | 1): void {
    const currentIndex = CASE_ROOM_ORDER.indexOf(this.room);
    const target = CASE_ROOM_ORDER[currentIndex + offset];
    if (!target) {
      this.player.x = offset === 1 ? 100 : 0;
      this.setEvent('nothingNearby', CASE_TEXT.events.nothingNearby);
      return;
    }
    this.tryEnterRoom(target);
  }

  private tryEnterRoom(target: CaseRoomId): void {
    if (!this.isRoomUnlocked(target)) {
      this.setEvent('roomLocked', CASE_TEXT.events.roomLocked);
      return;
    }
    const currentIndex = CASE_ROOM_ORDER.indexOf(this.room);
    const targetIndex = CASE_ROOM_ORDER.indexOf(target);
    this.room = target;
    this.player.x = targetIndex > currentIndex ? CASE_CONFIG.enterLeftX : CASE_CONFIG.enterRightX;
    this.highlightedEvidence = null;
    this.activeDialogue = null;
    this.mode = 'explore';
    this.setEvent('roomEntered', CASE_TEXT.events.roomEntered(CASE_TEXT.rooms[target]));
  }

  private findHotspot(hotspotId?: string): CaseHotspotDefinition | undefined {
    const hotspots = getRoomHotspots(this.room);
    if (hotspotId) {
      return hotspots.find((hotspot) => hotspot.id === hotspotId);
    }

    return hotspots
      .filter((hotspot) => Math.abs(hotspot.x - this.player.x) <= CASE_CONFIG.nearestHotspotDistance)
      .sort((left, right) => Math.abs(left.x - this.player.x) - Math.abs(right.x - this.player.x))[0];
  }

  private collectEvidence(hotspot: CaseHotspotDefinition): void {
    const evidenceId = hotspot.evidenceId;
    if (!evidenceId) {
      return;
    }
    this.interactedHotspots.add(hotspot.id);
    this.highlightedEvidence = evidenceId;
    const evidence = getEvidence(evidenceId);
    if (this.foundEvidence.has(evidenceId)) {
      this.setEvent('evidenceAlreadyFound', CASE_TEXT.events.evidenceAlreadyFound);
      return;
    }

    this.foundEvidence.add(evidenceId);
    this.setEvent('evidenceFound', CASE_TEXT.events.evidenceFound(evidence.label));
  }

  private openDialogueForRoom(): void {
    let dialogueId: DialogueId | null = null;
    if (this.room === 'seoyeon') {
      dialogueId = 'seoyeon';
    } else if (this.room === 'taejun') {
      dialogueId = this.taejunAccessPressed ? 'taejun-metadata' : 'taejun';
    } else if (this.room === 'dohyun') {
      dialogueId = 'dohyun';
    }

    if (!dialogueId) {
      this.setEvent('nothingNearby', CASE_TEXT.events.nothingNearby);
      return;
    }
    this.interactedHotspots.add(`suspect-${this.room}`);
    this.activeDialogue = this.createDialogue(dialogueId);
    this.mode = 'dialogue';
    this.setEvent('dialogueOpened', CASE_TEXT.events.dialogueOpened);
  }

  private createDialogue(id: DialogueId): CaseDialogue {
    const choices = CASE_TEXT.dialogue.choices;
    switch (id) {
      case 'seoyeon':
        return {
          id,
          ...CASE_TEXT.dialogue.seoyeon,
          choices: [
            choice(choices.seoyeonExit, !this.hasEvidence('cctv')),
            choice(choices.seoyeonAffair),
            choice(choices.seoyeonAccuse),
          ],
        };
      case 'taejun':
        return {
          id,
          ...CASE_TEXT.dialogue.taejun,
          choices: [
            choice(choices.taejunAccess, !this.hasEvidence('access-log')),
            choice(choices.taejunAffair),
            choice(choices.taejunDeal),
          ],
        };
      case 'taejun-metadata':
        return {
          id,
          ...CASE_TEXT.dialogue.taejunMetadata,
          choices: [
            choice(choices.taejunMetadata, !this.hasEvidence('metadata')),
            choice(choices.taejunThreat),
            choice(choices.taejunRelease),
          ],
        };
      case 'dohyun':
        return {
          id,
          ...CASE_TEXT.dialogue.dohyun,
          choices: [
            choice(choices.dohyunAudio, !this.hasEvidence('audio-backup') || !this.hasEvidence('access-log')),
            choice(choices.dohyunDeal),
            choice(choices.dohyunAccuse),
          ],
        };
    }
  }

  private confirmSeoyeonAlibi(): void {
    if (!this.hasEvidence('cctv')) {
      this.setEvent('choiceUnavailable', CASE_TEXT.events.choiceUnavailable);
      return;
    }
    this.seoyeonAlibi = true;
    this.closeDialogue('alibiConfirmed', CASE_TEXT.events.alibiConfirmed);
  }

  private pressTaejunWithAccessLog(): void {
    if (!this.hasEvidence('access-log')) {
      this.setEvent('choiceUnavailable', CASE_TEXT.events.choiceUnavailable);
      return;
    }
    this.taejunAccessPressed = true;
    this.interrogation.presentEvidence('taejun', 'access-log');
    this.activeDialogue = this.createDialogue('taejun-metadata');
    this.setEvent('accessLogPressed', CASE_TEXT.events.accessLogPressed);
  }

  private recoverAudioBackup(): void {
    if (!this.taejunAccessPressed || !this.hasEvidence('metadata')) {
      this.setEvent('choiceUnavailable', CASE_TEXT.events.choiceUnavailable);
      return;
    }
    this.interrogation.presentEvidence('taejun', 'metadata');
    if (!this.interrogation.canYieldAudio()) {
      this.recordWrongLead();
      return;
    }
    this.foundEvidence.add('audio-backup');
    this.highlightedEvidence = 'audio-backup';
    this.closeDialogue('audioBackupRecovered', CASE_TEXT.events.audioBackupRecovered);
  }

  private confrontDohyun(): void {
    if (!this.hasEvidence('audio-backup') || !this.hasEvidence('access-log')) {
      this.setEvent('choiceUnavailable', CASE_TEXT.events.choiceUnavailable);
      return;
    }
    this.interrogation.presentEvidence('dohyun', 'access-log');
    this.interrogation.presentEvidence('dohyun', 'audio-backup');
    if (!this.seoyeonAlibi || !this.hasEvidence('cctv') || !this.hasEvidence('metadata') || !this.interrogation.canBreakDohyun()) {
      this.recordWrongLead();
      return;
    }
    this.mode = 'result';
    this.activeDialogue = null;
    this.ending = 'truth-found';
    this.result = { kind: 'success', ...CASE_TEXT.result.truthFound };
    this.setEvent('caseSolved', CASE_TEXT.events.caseSolved);
  }

  private recordWrongLead(): void {
    this.mistakes += 1;
    if (this.mistakes >= CASE_CONFIG.maxMistakes) {
      this.fail('wrongLead', 'case-dismissed', CASE_TEXT.events.wrongLead);
      return;
    }
    this.closeDialogue('wrongLead', CASE_TEXT.events.wrongLead);
  }

  private closeDialogue(event: CaseEventCode, message: string): void {
    this.activeDialogue = null;
    this.mode = 'explore';
    this.setEvent(event, message);
  }

  private fail(event: CaseEventCode, ending: Exclude<CaseEndingId, 'truth-found'>, message: string): void {
    this.mode = 'result';
    this.activeDialogue = null;
    this.ending = ending;
    const resultText = ending === 'time-expired' ? CASE_TEXT.result.timeExpired : CASE_TEXT.result.caseDismissed;
    this.result = { kind: 'failure', ...resultText };
    this.setEvent(event, message);
  }

  private hasEvidence(id: EvidenceId): boolean {
    return this.foundEvidence.has(id);
  }

  private isRoomUnlocked(room: CaseRoomId): boolean {
    switch (room) {
      case 'corridor':
      case 'seoyeon':
        return true;
      case 'taejun':
        return this.seoyeonAlibi;
      case 'dohyun':
        return this.hasEvidence('audio-backup');
    }
  }

  private getEvidenceSnapshot(): CaseEvidenceSnapshot[] {
    return CASE_EVIDENCE.map((evidence) => ({
      ...evidence,
      found: this.foundEvidence.has(evidence.id),
      highlighted: this.highlightedEvidence === evidence.id,
    }));
  }

  private getHotspotSnapshot(): CaseHotspotSnapshot[] {
    return getRoomHotspots(this.room).map((hotspot) => ({
      ...hotspot,
      available: hotspot.kind !== 'door' || !hotspot.targetRoom || this.isRoomUnlocked(hotspot.targetRoom),
      interacted: this.interactedHotspots.has(hotspot.id) || (hotspot.evidenceId ? this.hasEvidence(hotspot.evidenceId) : false),
    }));
  }

  private getRoomSnapshot(): CaseRoomSnapshot[] {
    return CASE_ROOM_ORDER.map((room) => ({
      id: room,
      label: CASE_TEXT.rooms[room],
      unlocked: this.isRoomUnlocked(room),
      current: room === this.room,
    }));
  }

  private getObjective(): string {
    if (this.mode === 'result') {
      return this.ending === 'truth-found' ? CASE_TEXT.objective.solved : CASE_TEXT.objective.failed;
    }
    if (!this.hasEvidence('cctv') || !this.hasEvidence('access-log') || !this.hasEvidence('metadata')) {
      return CASE_TEXT.objective.collectEvidence;
    }
    if (!this.seoyeonAlibi) {
      return CASE_TEXT.objective.verifyAlibi;
    }
    if (!this.hasEvidence('audio-backup')) {
      return CASE_TEXT.objective.protectWitness;
    }
    return CASE_TEXT.objective.confrontDohyun;
  }

  private timeRemainingSeconds(): number {
    return Math.ceil(this.remainingMilliseconds / 1000);
  }

  private setEvent(event: CaseEventCode, message: string): void {
    this.event = event;
    this.message = message;
    this.bump();
  }

  private bump(): void {
    this.revision += 1;
  }
}
