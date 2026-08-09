import { STR } from '../game/strings';
import type { GameSnapshot, Phase, Tile } from '../game/types';

export interface HudHandlers {
  onStart: () => void;
  onRestart: () => void;
  onDeployDecoy: () => void;
}

export class Hud {
  private readonly timer: HTMLElement;
  private readonly turns: HTMLElement;
  private readonly decoys: HTMLElement;
  private readonly alert: HTMLElement;
  private readonly objective: HTMLElement;
  private readonly event: HTMLElement;
  private readonly target: HTMLElement;
  private readonly candidates: HTMLElement;
  private readonly selected: HTMLElement;
  private readonly deployButton: HTMLButtonElement;
  private readonly intro: HTMLElement;
  private readonly result: HTMLElement;
  private readonly resultTitle: HTMLElement;
  private readonly resultText: HTMLElement;

  public constructor(root: HTMLElement, handlers: HudHandlers) {
    root.innerHTML = `
      <main class="app-shell">
        <header class="masthead">
          <div>
            <p class="eyebrow">${STR.subtitle}</p>
            <h1>${STR.title}</h1>
            <p class="tagline">${STR.tagline}</p>
          </div>
          <div class="mission-chip" id="phase-chip"></div>
        </header>
        <section class="game-layout" aria-label="${STR.title}">
          <div class="game-frame" id="game-root" aria-label="${STR.title}"></div>
          <aside class="console" aria-label="${STR.model}">
            <section class="console-section status-section">
              <p class="section-kicker">MISSION STATUS</p>
              <h2 id="objective"></h2>
              <p class="event" id="event"></p>
              <div class="metrics">
                <div><span>${STR.timer}</span><strong id="timer"></strong></div>
                <div><span>${STR.turns}</span><strong id="turns"></strong></div>
                <div><span>${STR.decoys}</span><strong id="decoys"></strong></div>
              </div>
              <div class="alert-row"><span>${STR.alert}</span><div class="alert-bars" id="alert"></div></div>
            </section>
            <section class="console-section model-section">
              <p class="section-kicker">${STR.model}</p>
              <div class="prediction-target" id="target"></div>
              <p class="candidate-title">${STR.candidates}</p>
              <ol class="candidates" id="candidates"></ol>
            </section>
            <section class="console-section action-section">
              <p class="selected-tile" id="selected">${STR.selectDecoy}</p>
              <button class="primary-button" id="deploy-decoy" type="button">${STR.deployDecoy}</button>
              <p class="controls">${STR.controls}</p>
            </section>
          </aside>
        </section>
      </main>
      <section class="overlay intro-overlay" id="intro-overlay" aria-live="polite">
        <div class="modal-card">
          <p class="eyebrow">NAN 2026 / PLAYABLE PROTOTYPE</p>
          <h2>${STR.title}</h2>
          <p>${STR.playInstructions}</p>
          <button class="primary-button" id="start-button" type="button">${STR.start}</button>
        </div>
      </section>
      <section class="overlay result-overlay" id="result-overlay" aria-live="polite">
        <div class="modal-card">
          <p class="eyebrow">MISSION REPORT</p>
          <h2 id="result-title"></h2>
          <p id="result-text"></p>
          <button class="primary-button" id="restart-button" type="button">${STR.restart}</button>
        </div>
      </section>
    `;

    this.timer = this.find(root, '#timer');
    this.turns = this.find(root, '#turns');
    this.decoys = this.find(root, '#decoys');
    this.alert = this.find(root, '#alert');
    this.objective = this.find(root, '#objective');
    this.event = this.find(root, '#event');
    this.target = this.find(root, '#target');
    this.candidates = this.find(root, '#candidates');
    this.selected = this.find(root, '#selected');
    this.deployButton = this.find(root, '#deploy-decoy');
    this.intro = this.find(root, '#intro-overlay');
    this.result = this.find(root, '#result-overlay');
    this.resultTitle = this.find(root, '#result-title');
    this.resultText = this.find(root, '#result-text');

    this.find<HTMLButtonElement>(root, '#start-button').addEventListener('click', handlers.onStart);
    this.find<HTMLButtonElement>(root, '#restart-button').addEventListener('click', handlers.onRestart);
    this.deployButton.addEventListener('click', handlers.onDeployDecoy);
  }

  public render(snapshot: GameSnapshot): void {
    this.timer.textContent = `${snapshot.secondsRemaining}s`;
    this.turns.textContent = `${snapshot.turn}/${snapshot.maxTurns}`;
    this.decoys.textContent = `${snapshot.decoyCharges}`;
    this.objective.textContent = this.objectiveFor(snapshot.phase);
    this.event.textContent = STR.events[snapshot.event];
    this.target.textContent = this.formatTarget(snapshot.prediction.target, snapshot.prediction.options[0]?.probability ?? 0);
    this.renderCandidates(snapshot);
    this.renderAlert(snapshot.alert);
    this.deployButton.disabled = !snapshot.started || snapshot.decoyCharges === 0 || this.isTerminal(snapshot.phase);
    this.find(this.timer.closest('.app-shell') as HTMLElement, '#phase-chip').textContent = STR.phases[snapshot.phase];

    this.intro.classList.toggle('is-visible', !snapshot.started && !this.isTerminal(snapshot.phase));
    const showResult = this.isTerminal(snapshot.phase);
    this.result.classList.toggle('is-visible', showResult);
    if (showResult) {
      this.resultTitle.textContent = snapshot.phase === 'won' ? STR.objectiveWon : STR.objectiveLost;
      this.resultText.textContent = STR.events[snapshot.event];
    }
  }

  public setSelectedTile(tile: Tile | null, allowed: boolean): void {
    if (!tile) {
      this.selected.textContent = STR.selectDecoy;
      return;
    }
    this.selected.textContent = allowed ? STR.coordinate(tile) : STR.noSelection;
  }

  private renderCandidates(snapshot: GameSnapshot): void {
    const options = snapshot.prediction.options.slice(0, 3);
    this.candidates.replaceChildren(
      ...options.map((option) => {
        const item = document.createElement('li');
        const sources = option.sources
          .map((source) => STR.sources[source as keyof typeof STR.sources])
          .filter(Boolean)
          .join(' · ');
        item.innerHTML = `<span>${STR.coordinate(option.tile)}</span><strong>${Math.round(option.probability * 100)}%</strong><small>${sources}</small>`;
        return item;
      }),
    );
  }

  private renderAlert(alert: number): void {
    this.alert.replaceChildren(
      ...[0, 1, 2].map((index) => {
        const bar = document.createElement('i');
        bar.className = index < alert ? 'is-active' : '';
        return bar;
      }),
    );
  }

  private objectiveFor(phase: Phase): string {
    if (phase === 'escape') {
      return STR.objectiveEscape;
    }
    if (phase === 'won') {
      return STR.objectiveWon;
    }
    if (phase === 'lost') {
      return STR.objectiveLost;
    }
    return STR.objectiveInfiltrate;
  }

  private formatTarget(tile: Tile, probability: number): string {
    return `${STR.target}  ${STR.coordinate(tile)}  /  ${Math.round(probability * 100)}%`;
  }

  private isTerminal(phase: Phase): boolean {
    return phase === 'won' || phase === 'lost';
  }

  private find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) {
      throw new Error(`Missing HUD element: ${selector}`);
    }
    return element;
  }
}
