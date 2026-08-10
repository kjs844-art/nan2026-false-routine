import type { CaseDialogueChoice, CaseSnapshot } from '../game/types';

/**
 * HUD-local copy stays here so the visual shell does not scatter Korean UI
 * strings through rendering and input code. Story copy is supplied by the
 * renderer-agnostic CaseState snapshot.
 */
export const HUD_TEXT = {
  documentTitle: '두 번째 진술 — THE SECOND STATEMENT',
  gameLabel: '두 번째 진술, 취조실 미스터리',
  caseFile: '특별수사 01 · 해진시 경찰청',
  title: '두 번째 진술',
  subtitle: 'THE SECOND STATEMENT',
  tagline: '예측은 증거가 아니다.',
  intro: '불륜 폭로 직후, 사진기록가 한하린이 숨졌다. 현장에 남은 머리핀 때문에 김서연은 살인 혐의를 받는다. 남은 진술과 물증을 비교해 누명을 벗겨라.',
  start: '사건 기록 열기',
  startHint: 'Enter',
  room: '현재 위치',
  objective: '수사 목표',
  evidence: '증거',
  evidenceAria: '증거 보관함 열기',
  evidenceClose: '증거 보관함 닫기',
  evidenceHeading: '사건 기록',
  evidenceSubheading: '확보한 물증',
  noEvidence: '아직 확보한 물증이 없습니다.',
  lockedEvidence: '미확보 증거',
  foundEvidence: '확보',
  timer: '남은 시간',
  event: '수사 기록',
  dialogue: '진술',
  choiceListAria: '진술 선택지',
  choiceHint: '숫자 1–3 키로도 선택할 수 있습니다.',
  resultEyebrow: '사건 종결 기록',
  restart: '처음부터 다시 수사',
  restartHint: 'R',
  dismiss: '닫기',
  noResultTitle: '사건 기록이 닫혔습니다.',
  noResultSummary: '처음부터 다시 증거를 확인해 보세요.',
  controls: '이동 A / D 또는 ← / → · 조사 E / Space · 선택 1 / 2 / 3',
  statusUnknown: '기록을 불러오는 중입니다.',
  suspectPrefix: '진술자',
} as const;

export interface HudHandlers {
  onStart: () => void;
  onRestart: () => void;
  onChoice: (choiceId: string) => void;
  onEvidenceToggle: () => void;
}

/**
 * DOM layer only: Phaser owns the world, CaseState owns the rules, and this
 * class turns a single immutable snapshot into accessible UI.
 */
export class Hud {
  private readonly handlers: HudHandlers;
  private readonly gameRoot: HTMLElement;
  private readonly room: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly eventText: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly evidenceToggle: HTMLButtonElement;
  private readonly evidenceCount: HTMLElement;
  private readonly titleOverlay: HTMLElement;
  private readonly dialoguePanel: HTMLElement;
  private readonly dialogueName: HTMLElement;
  private readonly dialogueLine: HTMLElement;
  private readonly choiceList: HTMLElement;
  private readonly evidenceDrawer: HTMLElement;
  private readonly evidenceList: HTMLElement;
  private readonly resultOverlay: HTMLElement;
  private readonly resultTitle: HTMLElement;
  private readonly resultSummary: HTMLElement;
  private readonly resultDetail: HTMLElement;

  private snapshot: CaseSnapshot | null = null;
  private evidenceDrawerOpen = false;
  private choiceIds: string[] = [];

  public constructor(root: HTMLElement, handlers: HudHandlers) {
    this.handlers = handlers;
    document.title = HUD_TEXT.documentTitle;

    root.innerHTML = `
      <main class="case-app" aria-label="${HUD_TEXT.gameLabel}">
        <section class="case-stage" aria-label="${HUD_TEXT.gameLabel}">
          <div class="game-root" id="game-root" aria-label="${HUD_TEXT.gameLabel}"></div>

          <section class="case-hud" aria-label="${HUD_TEXT.gameLabel}">
            <div class="case-status" aria-live="polite" aria-atomic="true">
              <p class="hud-kicker" id="hud-room"></p>
              <p class="hud-objective" id="hud-objective"></p>
              <p class="hud-event" id="hud-event"></p>
            </div>
            <div class="hud-tools">
              <div class="timer-chip" aria-label="${HUD_TEXT.timer}">
                <span>${HUD_TEXT.timer}</span>
                <strong id="hud-timer">--:--</strong>
              </div>
              <button class="evidence-toggle" id="evidence-toggle" type="button" aria-expanded="false" aria-controls="evidence-drawer" aria-label="${HUD_TEXT.evidenceAria}">
                <span aria-hidden="true">▣</span>
                <span>${HUD_TEXT.evidence}</span>
                <b id="evidence-count">0/0</b>
              </button>
            </div>
          </section>

          <section class="dialogue-panel" id="dialogue-panel" aria-live="polite" aria-label="${HUD_TEXT.dialogue}" hidden>
            <div class="dialogue-copy">
              <p class="dialogue-speaker" id="dialogue-name"></p>
              <p class="dialogue-line" id="dialogue-line"></p>
            </div>
            <div class="choice-stack" id="choice-list" aria-label="${HUD_TEXT.choiceListAria}"></div>
            <p class="choice-hint">${HUD_TEXT.choiceHint}</p>
          </section>

          <aside class="evidence-drawer" id="evidence-drawer" aria-label="${HUD_TEXT.evidenceHeading}" aria-hidden="true" hidden>
            <div class="drawer-heading">
              <div>
                <p class="hud-kicker">${HUD_TEXT.evidenceSubheading}</p>
                <h2>${HUD_TEXT.evidenceHeading}</h2>
              </div>
              <button class="icon-button" id="evidence-close" type="button" aria-label="${HUD_TEXT.evidenceClose}">×</button>
            </div>
            <ul class="evidence-list" id="evidence-list"></ul>
          </aside>

          <section class="case-overlay title-overlay" id="title-overlay" role="dialog" aria-modal="true" aria-label="${HUD_TEXT.title}">
            <div class="title-card">
              <p class="hud-kicker">${HUD_TEXT.caseFile}</p>
              <h1>${HUD_TEXT.title}</h1>
              <p class="title-subtitle">${HUD_TEXT.subtitle}</p>
              <p class="title-tagline">${HUD_TEXT.tagline}</p>
              <p class="title-intro">${HUD_TEXT.intro}</p>
              <button class="primary-button" id="start-button" type="button">
                <span>${HUD_TEXT.start}</span>
                <kbd>${HUD_TEXT.startHint}</kbd>
              </button>
              <p class="title-controls">${HUD_TEXT.controls}</p>
            </div>
          </section>

          <section class="case-overlay result-overlay" id="result-overlay" role="dialog" aria-modal="true" aria-label="${HUD_TEXT.resultEyebrow}" hidden>
            <div class="result-card" id="result-card">
              <p class="hud-kicker">${HUD_TEXT.resultEyebrow}</p>
              <h2 id="result-title"></h2>
              <p class="result-summary" id="result-summary"></p>
              <p class="result-detail" id="result-detail"></p>
              <button class="primary-button" id="restart-button" type="button">
                <span>${HUD_TEXT.restart}</span>
                <kbd>${HUD_TEXT.restartHint}</kbd>
              </button>
            </div>
          </section>
        </section>
      </main>
    `;

    this.gameRoot = this.find(root, '#game-root');
    this.room = this.find(root, '#hud-room');
    this.objective = this.find(root, '#hud-objective');
    this.eventText = this.find(root, '#hud-event');
    this.timer = this.find(root, '#hud-timer');
    this.evidenceToggle = this.find(root, '#evidence-toggle');
    this.evidenceCount = this.find(root, '#evidence-count');
    this.titleOverlay = this.find(root, '#title-overlay');
    this.dialoguePanel = this.find(root, '#dialogue-panel');
    this.dialogueName = this.find(root, '#dialogue-name');
    this.dialogueLine = this.find(root, '#dialogue-line');
    this.choiceList = this.find(root, '#choice-list');
    this.evidenceDrawer = this.find(root, '#evidence-drawer');
    this.evidenceList = this.find(root, '#evidence-list');
    this.resultOverlay = this.find(root, '#result-overlay');
    this.resultTitle = this.find(root, '#result-title');
    this.resultSummary = this.find(root, '#result-summary');
    this.resultDetail = this.find(root, '#result-detail');

    this.find<HTMLButtonElement>(root, '#start-button').addEventListener('click', handlers.onStart);
    this.find<HTMLButtonElement>(root, '#restart-button').addEventListener('click', handlers.onRestart);
    this.evidenceToggle.addEventListener('click', () => this.toggleEvidenceDrawer());
    this.find<HTMLButtonElement>(root, '#evidence-close').addEventListener('click', () => this.toggleEvidenceDrawer(false));
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public render(snapshot: CaseSnapshot): void {
    this.snapshot = snapshot;
    const showTitle = snapshot.mode === 'title';
    const showResult = snapshot.mode === 'result' || snapshot.result !== null;
    const showDialogue = snapshot.mode === 'dialogue' && snapshot.dialogue !== null && !showResult;

    if (showTitle || showResult) {
      this.evidenceDrawerOpen = false;
    }

    this.room.textContent = this.roomLabel(snapshot);
    this.objective.textContent = snapshot.objective;
    this.eventText.textContent = snapshot.message || snapshot.event || HUD_TEXT.statusUnknown;
    this.eventText.setAttribute('aria-label', `${HUD_TEXT.event}: ${this.eventText.textContent}`);
    this.timer.textContent = this.formatTime(snapshot.timeRemaining);
    this.timer.parentElement?.setAttribute('aria-label', `${HUD_TEXT.timer} ${this.formatTime(snapshot.timeRemaining)}`);

    this.renderEvidence(snapshot);
    this.renderDialogue(snapshot, showDialogue);
    this.renderResult(snapshot, showResult);
    this.setVisible(this.titleOverlay, showTitle);
    this.setVisible(this.dialoguePanel, showDialogue);
    this.setEvidenceDrawerVisible(this.evidenceDrawerOpen && !showTitle && !showResult);

    const modalOpen = showTitle || showResult;
    this.gameRoot.toggleAttribute('inert', modalOpen);
  }

  public destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  public isWorldInputBlocked(): boolean {
    return this.evidenceDrawerOpen;
  }

  private renderEvidence(snapshot: CaseSnapshot): void {
    const found = snapshot.evidence.filter((item) => item.found);
    this.evidenceCount.textContent = `${found.length}/${snapshot.evidence.length}`;
    this.evidenceToggle.setAttribute('aria-label', `${HUD_TEXT.evidenceAria}. ${found.length} / ${snapshot.evidence.length}`);

    if (snapshot.evidence.length === 0 || found.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'evidence-empty';
      empty.textContent = HUD_TEXT.noEvidence;
      this.evidenceList.replaceChildren(empty);
      return;
    }

    this.evidenceList.replaceChildren(
      ...snapshot.evidence.map((evidence) => {
        const item = document.createElement('li');
        item.className = 'evidence-item';
        item.dataset.found = String(evidence.found);
        item.dataset.highlighted = String(evidence.highlighted);

        const status = document.createElement('span');
        status.className = 'evidence-status';
        status.textContent = evidence.found ? HUD_TEXT.foundEvidence : HUD_TEXT.lockedEvidence;

        const label = document.createElement('strong');
        label.textContent = evidence.found ? evidence.label : HUD_TEXT.lockedEvidence;

        const description = document.createElement('p');
        description.textContent = evidence.found ? evidence.description : HUD_TEXT.noEvidence;

        item.append(status, label, description);
        return item;
      }),
    );
  }

  private renderDialogue(snapshot: CaseSnapshot, visible: boolean): void {
    const dialogue = snapshot.dialogue;
    this.choiceIds = [];

    if (!visible || !dialogue) {
      this.dialogueName.textContent = '';
      this.dialogueLine.textContent = '';
      this.choiceList.replaceChildren();
      return;
    }

    this.dialogueName.textContent = dialogue.name || `${HUD_TEXT.suspectPrefix} ${dialogue.speaker}`;
    this.dialogueLine.textContent = dialogue.line;
    const choices = dialogue.choices.length > 0 ? dialogue.choices : snapshot.choices;
    this.choiceIds = choices.filter((choice) => !choice.disabled).map((choice) => choice.id);
    this.choiceList.replaceChildren(...choices.map((choice, index) => this.createChoiceButton(choice, index)));
  }

  private renderResult(snapshot: CaseSnapshot, visible: boolean): void {
    this.setVisible(this.resultOverlay, visible);
    if (!visible) {
      return;
    }

    const result = snapshot.result;
    this.resultTitle.textContent = result?.title ?? HUD_TEXT.noResultTitle;
    this.resultSummary.textContent = result?.summary ?? HUD_TEXT.noResultSummary;
    this.resultDetail.textContent = result?.detail ?? '';
    this.resultOverlay.dataset.kind = result?.kind ?? 'failure';
  }

  private createChoiceButton(choice: CaseDialogueChoice, index: number): HTMLButtonElement {
    const button = document.createElement('button');
    button.className = 'choice-button';
    button.type = 'button';
    button.disabled = choice.disabled;
    button.dataset.choiceId = choice.id;
    button.setAttribute('aria-keyshortcuts', String(index + 1));

    const indexBadge = document.createElement('span');
    indexBadge.className = 'choice-index';
    indexBadge.textContent = String(index + 1);

    const copy = document.createElement('span');
    copy.className = 'choice-copy';
    const label = document.createElement('strong');
    label.textContent = choice.label;
    copy.append(label);
    if (choice.detail) {
      const detail = document.createElement('small');
      detail.textContent = choice.detail;
      copy.append(detail);
    }

    button.append(indexBadge, copy);
    button.addEventListener('click', () => this.handlers.onChoice(choice.id));
    return button;
  }

  private toggleEvidenceDrawer(force?: boolean): void {
    if (!this.snapshot || this.snapshot.mode === 'title' || this.snapshot.mode === 'result' || this.snapshot.result) {
      return;
    }
    this.evidenceDrawerOpen = force ?? !this.evidenceDrawerOpen;
    this.setEvidenceDrawerVisible(this.evidenceDrawerOpen);
    this.handlers.onEvidenceToggle();
  }

  private setEvidenceDrawerVisible(visible: boolean): void {
    this.setVisible(this.evidenceDrawer, visible);
    this.evidenceToggle.setAttribute('aria-expanded', String(visible));
    this.dialoguePanel.toggleAttribute('inert', visible);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || this.isTextInput(event.target)) {
      return;
    }
    if (event.key === 'Escape' && this.evidenceDrawerOpen) {
      event.preventDefault();
      this.toggleEvidenceDrawer(false);
      return;
    }
    if (this.evidenceDrawerOpen) {
      event.preventDefault();
      return;
    }
    if (event.key === 'Enter' && this.snapshot?.mode === 'title') {
      event.preventDefault();
      this.handlers.onStart();
      return;
    }
    if ((event.key === 'r' || event.key === 'R') && this.snapshot?.result) {
      event.preventDefault();
      this.handlers.onRestart();
      return;
    }
    if (this.snapshot?.mode === 'dialogue' && /^[1-3]$/.test(event.key)) {
      const choiceId = this.choiceIds[Number(event.key) - 1];
      if (choiceId) {
        event.preventDefault();
        this.handlers.onChoice(choiceId);
      }
    }
  };

  private roomLabel(snapshot: CaseSnapshot): string {
    return snapshot.rooms.find((room) => room.id === snapshot.room)?.label ?? snapshot.room;
  }

  private formatTime(seconds: number): string {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(safeSeconds / 60);
    return `${String(minutes).padStart(2, '0')}:${String(safeSeconds % 60).padStart(2, '0')}`;
  }

  private setVisible(element: HTMLElement, visible: boolean): void {
    element.hidden = !visible;
    element.setAttribute('aria-hidden', String(!visible));
  }

  private isTextInput(target: EventTarget | null): boolean {
    return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || (target instanceof HTMLElement && target.isContentEditable);
  }

  private find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) {
      throw new Error(`Missing HUD element: ${selector}`);
    }
    return element;
  }
}
