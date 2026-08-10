import Phaser from 'phaser';
import type { CaseState } from '../game/CaseState';
import type {
  CaseDialogueChoice,
  CaseMoveDirection,
  CaseResult,
  CaseRoomId,
  CaseSnapshot,
} from '../game/types';

/**
 * Rendering adapter for the investigation simulation.  The simulation owns all
 * rules and text; this scene only turns its snapshot into a playable police
 * station and routes player input back through the small CaseState API.
 */

export type CaseSceneSnapshot = CaseSnapshot;

export interface CaseHudPort {
  render(snapshot: CaseSnapshot): void;
  isWorldInputBlocked(): boolean;
}

interface Portrait {
  id: 'jian' | 'seoyeon' | 'taejun' | 'dohyun';
  name: string;
  coat: number;
  accent: number;
  hair: number;
  skin: number;
  expression: 'focused' | 'afraid' | 'guilty' | 'guarded';
}

interface RenderHotspot {
  id: string;
  kind: string;
  x: number;
  y: number;
  width: number;
  height: number;
  available: boolean;
  choiceId?: string;
}

interface Pulse {
  x: number;
  y: number;
  color: number;
  startedAt: number;
}

const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 640;
const NIGHT = 0x070a13;
const BLUE = 0x4db7e8;
const CYAN = 0x74e4e7;
const GOLD = 0xffd46a;
const RED = 0xf05a72;
const VIOLET = 0x8e73d9;

const PEOPLE: Record<Portrait['id'], Portrait> = {
  jian: {
    id: 'jian',
    name: '윤지안',
    coat: 0x1f6a82,
    accent: 0x8ee8ea,
    hair: 0x132034,
    skin: 0xf2c4a4,
    expression: 'focused',
  },
  seoyeon: {
    id: 'seoyeon',
    name: '김서연',
    coat: 0x8c3d67,
    accent: 0xf38aae,
    hair: 0x2a1724,
    skin: 0xe9b092,
    expression: 'afraid',
  },
  taejun: {
    id: 'taejun',
    name: '이태준',
    coat: 0x2d3d65,
    accent: 0x9db7f1,
    hair: 0x171923,
    skin: 0xe5b18e,
    expression: 'guilty',
  },
  dohyun: {
    id: 'dohyun',
    name: '박도현',
    coat: 0x3e2735,
    accent: 0xdf5d73,
    hair: 0x15151c,
    skin: 0xd7a07d,
    expression: 'guarded',
  },
};

/**
 * Phaser view for 《두 번째 진술》.
 *
 * It intentionally uses only Graphics primitives.  The result is a portable,
 * license-safe scene that still gives the player readable people, rooms,
 * evidence, rain, and interaction motion before illustration assets exist.
 */
export class GameScene extends Phaser.Scene {
  private readonly state: CaseState;
  private readonly hud: CaseHudPort;
  private graphics!: Phaser.GameObjects.Graphics;
  private caption!: Phaser.GameObjects.Text;
  private roomCaption!: Phaser.GameObjects.Text;
  private promptCaption!: Phaser.GameObjects.Text;
  private renderHotspots: RenderHotspot[] = [];
  private lastRevision = -1;
  private lastWallClockAt = Date.now();
  private elapsedMs = 0;
  private inputLockedUntil = 0;
  private pulse: Pulse | null = null;

  public constructor(state: CaseState, hud: CaseHudPort) {
    super('GameScene');
    this.state = state;
    this.hud = hud;
  }

  public create(): void {
    this.graphics = this.add.graphics();
    this.caption = this.add
      .text(32, 27, '', {
        color: '#c5e7ef',
        fontFamily: 'Pretendard, "Noto Sans KR", sans-serif',
        fontSize: '13px',
        letterSpacing: 1.5,
      })
      .setDepth(20)
      .setAlpha(0.84);
    this.roomCaption = this.add
      .text(VIEW_WIDTH - 30, 27, '', {
        color: '#b9c7da',
        fontFamily: 'Pretendard, "Noto Sans KR", sans-serif',
        fontSize: '13px',
      })
      .setOrigin(1, 0)
      .setDepth(20)
      .setAlpha(0.84);
    this.promptCaption = this.add
      .text(VIEW_WIDTH / 2, VIEW_HEIGHT - 27, '', {
        color: '#e3d8bd',
        fontFamily: 'Pretendard, "Noto Sans KR", sans-serif',
        fontSize: '13px',
      })
      .setOrigin(0.5, 1)
      .setDepth(20)
      .setAlpha(0.9);

    // Input is listened to on window so the DOM HUD and the canvas share one
    // predictable key path.  Do not use Phaser's addCapture here: it calls
    // preventDefault before the HUD can claim title/dialogue controls.
    window.addEventListener('keydown', this.onWindowKeyDown);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', this.onWindowKeyDown);
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.refresh(true);
  }

  public update(): void {
    const now = Date.now();
    const wallDelta = Math.max(0, Math.min(100, now - this.lastWallClockAt));
    this.lastWallClockAt = now;
    this.elapsedMs += wallDelta;
    this.state.tick(wallDelta);
    this.refresh();
  }

  public resetCase(): void {
    this.state.reset();
    this.pulse = null;
    this.refresh(true);
  }

  private readonly onWindowKeyDown = (event: KeyboardEvent): void => {
    // The DOM HUD owns modal buttons and numbered dialogue choices.  Respect
    // its handled events so a single key cannot advance a statement twice.
    if (event.defaultPrevented) {
      return;
    }
    if (this.hud.isWorldInputBlocked()) {
      return;
    }
    const snapshot = this.state.getSnapshot();
    if (event.code === 'KeyR') {
      event.preventDefault();
      this.resetCase();
      return;
    }

    if (snapshot.mode === 'title' && (event.code === 'Enter' || event.code === 'Space')) {
      event.preventDefault();
      this.state.start();
      this.flashAt(VIEW_WIDTH / 2, VIEW_HEIGHT / 2, CYAN);
      this.refresh(true);
      return;
    }

    if (event.code === 'KeyE' || event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      this.interactWithPrimaryTarget();
      return;
    }

    const choiceIndexByCode: Record<string, number | undefined> = {
      Digit1: 0,
      Digit2: 1,
      Digit3: 2,
    };
    const choiceIndex = choiceIndexByCode[event.code];
    if (choiceIndex !== undefined) {
      const choice = this.currentChoices(snapshot)[choiceIndex];
      if (choice && !choice.disabled) {
        event.preventDefault();
        this.state.selectChoice(choice.id);
        this.flashAt(VIEW_WIDTH / 2, VIEW_HEIGHT - 112, GOLD);
        this.refresh(true);
      }
      return;
    }

    const directionByCode: Record<string, CaseMoveDirection | undefined> = {
      KeyA: 'left',
      ArrowLeft: 'left',
      KeyD: 'right',
      ArrowRight: 'right',
    };
    const direction = directionByCode[event.code];
    if (!direction || Date.now() < this.inputLockedUntil) {
      return;
    }
    event.preventDefault();
    this.state.move(direction);
    this.inputLockedUntil = Date.now() + 105;
    const x = direction === 'left' ? 238 : 722;
    this.flashAt(x, 420, BLUE);
    this.refresh(true);
  };

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.hud.isWorldInputBlocked()) {
      return;
    }
    const snapshot = this.state.getSnapshot();
    const x = pointer.worldX;
    const y = pointer.worldY;
    if (snapshot.mode === 'title') {
      this.state.start();
      this.flashAt(x, y, CYAN);
      this.refresh(true);
      return;
    }
    const target = [...this.renderHotspots]
      .reverse()
      .find((hotspot) => this.isInside(x, y, hotspot));

    if (!target) {
      return;
    }

    if (target.choiceId) {
      const choice = this.currentChoices(snapshot).find((item) => item.id === target.choiceId);
      if (choice && !choice.disabled) {
        this.state.selectChoice(choice.id);
        this.flashAt(target.x + target.width / 2, target.y + target.height / 2, GOLD);
      }
    } else {
      this.state.interact(target.id);
      this.flashAt(target.x + target.width / 2, target.y + target.height / 2, this.hotspotColor(target.kind));
    }
    this.refresh(true);
  }

  private interactWithPrimaryTarget(): void {
    const snapshot = this.state.getSnapshot();
    const nearestStateHotspot = snapshot.hotspots
      .filter((hotspot) => hotspot.available)
      .sort((left, right) => Math.abs(left.x - snapshot.player.x) - Math.abs(right.x - snapshot.player.x))[0];
    const primary = nearestStateHotspot
      ? this.renderHotspots.find((target) => target.available && target.id === nearestStateHotspot.id)
      : undefined;

    // Let CaseState apply its own proximity rule.  Passing a drawn hotspot ID
    // here made E always open the first corridor door, regardless of where
    // Jian was standing.
    this.state.interact();
    this.flashAt(
      primary ? primary.x + primary.width / 2 : VIEW_WIDTH / 2,
      primary ? primary.y + primary.height / 2 : VIEW_HEIGHT / 2,
      primary ? this.hotspotColor(primary.kind) : CYAN,
    );
    this.refresh(true);
  }

  private refresh(force = false): void {
    const snapshot = this.state.getSnapshot();
    if (force || snapshot.revision !== this.lastRevision) {
      this.lastRevision = snapshot.revision;
      this.hud.render(snapshot);
    }
    this.draw(snapshot);
  }

  private draw(snapshot: CaseSceneSnapshot): void {
    this.graphics.clear();
    this.renderHotspots = [];
    this.drawNightBase();

    if (snapshot.mode === 'title') {
      this.drawTitleTableau(snapshot);
    } else if (snapshot.room === 'corridor') {
      this.drawCorridor(snapshot);
    } else {
      this.drawInterviewRoom(snapshot);
    }

    if (snapshot.activeDialogue) {
      this.drawDialogueFocus(snapshot);
    }
    if (snapshot.mode === 'result' && snapshot.result) {
      this.drawResultWash(snapshot.result);
    }
    this.drawPulse();
    this.updateCaptions(snapshot);
  }

  private drawNightBase(): void {
    this.graphics.fillStyle(NIGHT, 1).fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.graphics.fillStyle(0x0a1525, 0.98).fillRect(0, 66, VIEW_WIDTH, VIEW_HEIGHT - 66);
    this.graphics.fillStyle(0x172941, 0.65).fillRect(0, 65, VIEW_WIDTH, 2);
    this.drawRain(58, 0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.graphics.fillStyle(0x02040a, 0.22).fillRect(0, 0, VIEW_WIDTH, 64);
  }

  private drawTitleTableau(snapshot: CaseSceneSnapshot): void {
    this.graphics.fillStyle(0x07131d, 0.94).fillRect(0, 72, VIEW_WIDTH, 568);
    this.drawEvidenceBoard(84, 140, 330, 284, snapshot, true);

    this.graphics.fillStyle(0x051019, 0.82).fillRoundedRect(450, 128, 415, 322, 14);
    this.graphics.lineStyle(2, 0x31536f, 0.75).strokeRoundedRect(450, 128, 415, 322, 14);
    this.graphics.fillStyle(0x0e2332, 0.9).fillRoundedRect(469, 146, 377, 90, 10);
    this.graphics.fillStyle(0x4d1b31, 0.72).fillRoundedRect(469, 256, 377, 175, 10);
    this.graphics.lineStyle(1, 0x7fcde0, 0.35).lineBetween(469, 246, 846, 246);

    this.drawPerson(PEOPLE.seoyeon, 548, 433, 0.88, 'afraid');
    this.drawPerson(PEOPLE.taejun, 666, 433, 0.88, 'guilty');
    this.drawPerson(PEOPLE.dohyun, 782, 433, 0.88, 'guarded');
    this.drawPerson(PEOPLE.jian, 469, 492, 1.1, 'focused');

    this.graphics.fillStyle(0x07090e, 0.74).fillRoundedRect(216, 470, 528, 102, 12);
    this.graphics.lineStyle(1, 0x7ac5d9, 0.38).strokeRoundedRect(216, 470, 528, 102, 12);
    this.graphics.fillStyle(CYAN, 0.1 + Math.sin(this.elapsedMs / 340) * 0.04).fillRoundedRect(232, 486, 496, 70, 8);
    this.graphics.fillStyle(CYAN, 0.8).fillRect(261, 507, 82, 2);
    this.graphics.fillStyle(RED, 0.8).fillRect(361, 507, 132, 2);
    this.graphics.fillStyle(GOLD, 0.8).fillRect(511, 507, 127, 2);

    this.addActionHotspot('case-start', '시작', 216, 470, 528, 102, true, 'start');
  }

  private drawCorridor(snapshot: CaseSceneSnapshot): void {
    const activeRoom = snapshot.room;
    this.graphics.fillStyle(0x101b29, 0.92).fillRect(0, 76, VIEW_WIDTH, 294);
    this.graphics.fillStyle(0x121a26, 0.97).fillRect(0, 370, VIEW_WIDTH, 270);

    // Ceiling lights and glossy floor perspective make the corridor feel like a
    // place to walk through rather than a menu of rooms.
    for (let index = 0; index < 6; index += 1) {
      const x = 76 + index * 172;
      this.graphics.fillStyle(0x7cd4df, index % 2 === 0 ? 0.14 : 0.08).fillRoundedRect(x, 85, 100, 8, 4);
      this.graphics.fillStyle(0x8adfe7, 0.22).fillRect(x + 18, 93, 64, 1);
    }
    for (let index = 0; index < 12; index += 1) {
      const x = index * 88;
      this.graphics.lineStyle(1, 0x2a4359, 0.65).lineBetween(480, 374, x, 640);
    }
    for (let index = 0; index < 5; index += 1) {
      const y = 394 + index * index * 14;
      this.graphics.lineStyle(1, 0x2b455b, 0.55).lineBetween(0, y, VIEW_WIDTH, y);
    }

    this.drawEvidenceBoard(50, 127, 238, 208, snapshot, false);
    this.drawCorridorDoor('seoyeon', 337, 145, snapshot, 0);
    this.drawCorridorDoor('taejun', 545, 145, snapshot, 1);
    this.drawCorridorDoor('dohyun', 753, 145, snapshot, 2);

    const protagonistX = Phaser.Math.Clamp(296 + snapshot.player.x * 4.1, 306, 700);
    const facing = snapshot.player.facing === 'left' ? -1 : 1;
    this.drawPerson(PEOPLE.jian, protagonistX, 523, 1.12, 'focused', facing);
    this.drawPlayerShadow(protagonistX, 560);

    // A small physical pin on the board remains interactive even after the
    // document HUD is closed.
    const boardHotspot = snapshot.hotspots.find((hotspot) => hotspot.id.includes('board') || hotspot.id.includes('evidence'));
    if (boardHotspot) {
      this.addActionHotspot(boardHotspot.id, boardHotspot.label, 73, 180, 176, 126, boardHotspot.available, 'evidence');
    }
    this.addStateHotspots(snapshot, 'corridor');
    if (activeRoom !== 'corridor') {
      this.graphics.lineStyle(3, CYAN, 0.4).strokeRoundedRect(332, 139, 593, 230, 10);
    }
  }

  private drawCorridorDoor(
    personId: 'seoyeon' | 'taejun' | 'dohyun',
    x: number,
    y: number,
    snapshot: CaseSceneSnapshot,
    order: number,
  ): void {
    const person = PEOPLE[personId];
    const doorHotspot = snapshot.hotspots.find((hotspot) => hotspot.id.includes(personId));
    const available = doorHotspot?.available ?? snapshot.mode === 'explore';
    const flicker = 0.6 + Math.sin(this.elapsedMs / 200 + order * 1.7) * 0.16;
    this.graphics.fillStyle(0x0a101a, 0.98).fillRoundedRect(x, y, 170, 218, 8);
    this.graphics.lineStyle(2, available ? person.accent : 0x314457, available ? 0.75 : 0.42).strokeRoundedRect(x, y, 170, 218, 8);
    this.graphics.fillStyle(0x141b29, 1).fillRoundedRect(x + 10, y + 13, 150, 180, 5);
    this.graphics.fillStyle(0x071018, 1).fillRoundedRect(x + 34, y + 34, 102, 72, 4);
    this.graphics.lineStyle(1, person.accent, available ? 0.55 : 0.25).strokeRoundedRect(x + 34, y + 34, 102, 72, 4);
    this.graphics.fillStyle(person.accent, available ? flicker : 0.14).fillCircle(x + 145, y + 160, 4);
    this.graphics.fillStyle(0x05070c, 0.85).fillRect(x + 28, y + 122, 114, 2);
    this.graphics.fillStyle(0x33475c, 0.85).fillRect(x + 28, y + 138, 84, 2);
    this.graphics.fillStyle(0x33475c, 0.55).fillRect(x + 28, y + 149, 105, 2);

    // A person is visible behind the tiny one-way window; this makes the
    // interrogation rooms read as populated before entering them.
    this.drawWindowPortrait(person, x + 85, y + 105, 0.45);
    if (doorHotspot) {
      this.addActionHotspot(doorHotspot.id, doorHotspot.label, x, y, 170, 218, available, 'door');
    }
  }

  private drawInterviewRoom(snapshot: CaseSceneSnapshot): void {
    const suspectId = this.roomPerson(snapshot.room);
    const suspect = PEOPLE[suspectId];
    const expression = this.suspectExpression(suspectId, snapshot);

    this.graphics.fillStyle(0x141b25, 0.96).fillRect(0, 76, VIEW_WIDTH, 564);
    this.graphics.fillStyle(0x0c121b, 0.9).fillRect(0, 76, 216, 564);
    this.graphics.fillStyle(0x0e1722, 1).fillRect(744, 76, 216, 564);
    this.graphics.fillStyle(0x182736, 0.78).fillRoundedRect(260, 118, 442, 160, 10);
    this.graphics.lineStyle(2, 0x4e7391, 0.64).strokeRoundedRect(260, 118, 442, 160, 10);
    this.graphics.fillStyle(0x070b11, 0.94).fillRoundedRect(277, 135, 408, 126, 7);

    // Window reflection and rain sell the weather outside without an image.
    this.drawRain(20, 286, 143, 390, 112);
    this.graphics.fillStyle(0x80d3e5, 0.075).fillRoundedRect(286, 143, 389, 111, 5);
    this.graphics.lineStyle(1, 0x8ccbdc, 0.36).lineBetween(480, 135, 480, 261);
    this.graphics.lineStyle(1, 0x8ccbdc, 0.28).lineBetween(277, 198, 685, 198);

    this.drawCeilingLamp(480, 91);
    this.drawInterviewTable();
    this.drawEvidenceDesk(snapshot);
    this.drawPerson(PEOPLE.jian, 321, 500, 1.1, 'focused', 1);
    this.drawPerson(suspect, 638, 500, 1.22, expression, -1);
    this.drawPlayerShadow(321, 548);
    this.drawPlayerShadow(638, 548);

    this.drawCamera(838, 142);
    this.drawWallNotice(62, 174);
    this.addStateHotspots(snapshot, snapshot.room);
  }

  private drawEvidenceBoard(
    x: number,
    y: number,
    width: number,
    height: number,
    snapshot: CaseSceneSnapshot,
    titleMode: boolean,
  ): void {
    const found = snapshot.evidence.filter((evidence) => evidence.found).length;
    const total = Math.max(snapshot.evidence.length, 5);
    this.graphics.fillStyle(0x4a3328, 0.97).fillRoundedRect(x, y, width, height, 8);
    this.graphics.lineStyle(3, 0x725044, 0.95).strokeRoundedRect(x, y, width, height, 8);
    this.graphics.fillStyle(0x6f4d3c, 0.55).fillRoundedRect(x + 10, y + 10, width - 20, height - 20, 4);

    const cardWidth = titleMode ? 75 : 52;
    const cardHeight = titleMode ? 74 : 48;
    const positions = [
      [x + width * 0.18, y + height * 0.2],
      [x + width * 0.64, y + height * 0.22],
      [x + width * 0.4, y + height * 0.6],
      [x + width * 0.74, y + height * 0.66],
      [x + width * 0.13, y + height * 0.72],
    ];

    this.graphics.lineStyle(1.5, 0xce5167, 0.8).lineBetween(positions[0][0], positions[0][1], positions[2][0], positions[2][1]);
    this.graphics.lineStyle(1.5, 0xce5167, 0.75).lineBetween(positions[1][0], positions[1][1], positions[2][0], positions[2][1]);
    this.graphics.lineStyle(1.5, 0xce5167, 0.68).lineBetween(positions[2][0], positions[2][1], positions[3][0], positions[3][1]);
    this.graphics.lineStyle(1.5, 0xce5167, 0.56).lineBetween(positions[0][0], positions[0][1], positions[4][0], positions[4][1]);

    positions.forEach(([cardX, cardY], index) => {
      const isFound = index < found;
      const isActive = snapshot.evidence[index]?.highlighted ?? false;
      this.graphics.fillStyle(isFound ? 0xe6d6b5 : 0x89685a, isFound ? 0.96 : 0.65).fillRoundedRect(
        cardX - cardWidth / 2,
        cardY - cardHeight / 2,
        cardWidth,
        cardHeight,
        3,
      );
      this.graphics.lineStyle(isActive ? 3 : 1, isActive ? GOLD : 0x251b1b, isActive ? 0.95 : 0.65).strokeRoundedRect(
        cardX - cardWidth / 2,
        cardY - cardHeight / 2,
        cardWidth,
        cardHeight,
        3,
      );
      this.graphics.fillStyle(isFound ? 0x44505c : 0x55423a, 0.82).fillCircle(cardX, cardY - 8, Math.max(4, cardWidth * 0.105));
      this.graphics.fillStyle(isFound ? 0x637286 : 0x5c493e, 0.88).fillRoundedRect(cardX - cardWidth * 0.23, cardY + 3, cardWidth * 0.46, 4, 2);
      this.graphics.fillStyle(isFound ? 0x637286 : 0x5c493e, 0.6).fillRoundedRect(cardX - cardWidth * 0.18, cardY + 12, cardWidth * 0.36, 3, 2);
      this.graphics.fillStyle(0xcf4d58, 0.93).fillCircle(cardX - cardWidth * 0.37, cardY - cardHeight * 0.35, 3);
    });

    const progressWidth = width - 42;
    this.graphics.fillStyle(0x251e22, 0.78).fillRoundedRect(x + 21, y + height - 20, progressWidth, 5, 2);
    this.graphics.fillStyle(found === total ? CYAN : GOLD, 0.85).fillRoundedRect(
      x + 21,
      y + height - 20,
      progressWidth * Math.min(1, found / total),
      5,
      2,
    );
  }

  private drawDialogueFocus(snapshot: CaseSceneSnapshot): void {
    const dialogue = snapshot.activeDialogue;
    if (!dialogue) {
      return;
    }
    const suspect = this.roomPerson(snapshot.room);
    const person = PEOPLE[suspect];
    const x = suspect === 'seoyeon' ? 638 : 638;
    const glow = person.accent;
    this.graphics.fillStyle(glow, 0.08 + Math.sin(this.elapsedMs / 160) * 0.025).fillCircle(x, 416, 118);
    this.graphics.lineStyle(2, glow, 0.68).strokeCircle(x, 416, 78);
    this.graphics.fillStyle(0x070a10, 0.78).fillRoundedRect(256, 542, 448, 58, 9);
    this.graphics.lineStyle(1, glow, 0.42).strokeRoundedRect(256, 542, 448, 58, 9);
    this.graphics.fillStyle(glow, 0.9).fillCircle(279, 571, 5);
    this.graphics.fillStyle(0x8ea4b9, 0.65).fillRoundedRect(296, 559, 312, 4, 2);
    this.graphics.fillStyle(0x8ea4b9, 0.42).fillRoundedRect(296, 574, 264, 4, 2);
    this.drawChoiceChips(snapshot);
  }

  private drawChoiceChips(snapshot: CaseSceneSnapshot): void {
    const choices = this.currentChoices(snapshot);
    choices.slice(0, 3).forEach((choice, index) => {
      const width = 120;
      const x = 286 + index * 140;
      const y = 607;
      const alpha = choice.disabled ? 0.24 : 0.82;
      this.graphics.fillStyle(choice.disabled ? 0x223040 : 0x244a5e, alpha).fillRoundedRect(x, y, width, 23, 10);
      this.graphics.lineStyle(1, choice.disabled ? 0x486072 : CYAN, alpha).strokeRoundedRect(x, y, width, 23, 10);
      this.graphics.fillStyle(choice.disabled ? 0x728496 : GOLD, alpha).fillCircle(x + 17, y + 11, 6);
      this.addChoiceHotspot(choice.id, x, y, width, 23, !choice.disabled);
    });
  }

  private drawResultWash(result: CaseResult): void {
    const color = result.kind === 'success' ? CYAN : RED;
    this.graphics.fillStyle(color, 0.1).fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.graphics.lineStyle(5, color, 0.7).strokeRoundedRect(19, 19, VIEW_WIDTH - 38, VIEW_HEIGHT - 38, 14);
    for (let index = 0; index < 3; index += 1) {
      this.graphics.fillStyle(color, 0.16 + index * 0.04).fillCircle(480, 320, 92 + index * 48);
    }
  }

  private drawCeilingLamp(x: number, y: number): void {
    const pulse = 0.5 + Math.sin(this.elapsedMs / 270) * 0.1;
    this.graphics.fillStyle(0x263a4e, 1).fillRoundedRect(x - 52, y, 104, 10, 5);
    this.graphics.fillStyle(0xb2f1f1, pulse).fillRoundedRect(x - 37, y + 3, 74, 4, 2);
    this.graphics.fillStyle(0x86dae5, 0.055).fillTriangle(x - 92, y + 11, x + 92, y + 11, x, y + 200);
  }

  private drawInterviewTable(): void {
    this.graphics.fillStyle(0x0a0f17, 0.55).fillEllipse(480, 561, 510, 64);
    this.graphics.fillStyle(0x263647, 1).fillRoundedRect(245, 452, 470, 82, 12);
    this.graphics.fillStyle(0x426077, 0.8).fillRoundedRect(255, 459, 450, 8, 4);
    this.graphics.fillStyle(0x101b25, 1).fillRoundedRect(291, 529, 18, 55, 4);
    this.graphics.fillStyle(0x101b25, 1).fillRoundedRect(652, 529, 18, 55, 4);
    this.graphics.fillStyle(0xd6ccbd, 0.82).fillRoundedRect(449, 473, 76, 46, 2);
    this.graphics.lineStyle(1, 0x526a7e, 0.72).lineBetween(459, 485, 515, 485);
    this.graphics.lineStyle(1, 0x526a7e, 0.5).lineBetween(459, 495, 505, 495);
    this.graphics.fillStyle(0x92cddd, 0.7).fillRoundedRect(544, 481, 38, 12, 4);
  }

  private drawEvidenceDesk(snapshot: CaseSceneSnapshot): void {
    const firstUnfound = snapshot.evidence.find((evidence) => !evidence.found);
    const active = snapshot.evidence.find((evidence) => evidence.highlighted);
    const color = active ? GOLD : firstUnfound ? 0x86b9d5 : 0x566c80;
    const glow = 0.22 + Math.sin(this.elapsedMs / 170) * 0.08;
    this.graphics.fillStyle(0x1d2b39, 1).fillRoundedRect(761, 400, 145, 164, 8);
    this.graphics.lineStyle(2, color, 0.55).strokeRoundedRect(761, 400, 145, 164, 8);
    this.graphics.fillStyle(color, glow).fillRoundedRect(778, 421, 111, 88, 4);
    this.graphics.fillStyle(0xd7cbb5, 0.94).fillRoundedRect(786, 430, 93, 68, 2);
    this.graphics.fillStyle(0x466077, 0.85).fillRoundedRect(797, 443, 50, 5, 2);
    this.graphics.fillStyle(0x466077, 0.55).fillRoundedRect(797, 457, 67, 4, 2);
    this.graphics.fillStyle(RED, 0.82).fillCircle(860, 442, 5);
    this.graphics.fillStyle(0x111923, 1).fillRoundedRect(782, 524, 101, 17, 5);
    this.graphics.fillStyle(color, 0.78).fillRoundedRect(792, 531, 65, 3, 1);
  }

  private drawCamera(x: number, y: number): void {
    this.graphics.fillStyle(0x2e3f50, 1).fillRoundedRect(x - 18, y - 7, 36, 19, 4);
    this.graphics.fillStyle(0x05080d, 1).fillCircle(x + 11, y + 3, 6);
    this.graphics.fillStyle(RED, 0.65 + Math.sin(this.elapsedMs / 120) * 0.2).fillCircle(x + 11, y + 3, 2);
    this.graphics.lineStyle(3, 0x536c7c, 1).lineBetween(x - 8, y + 11, x - 27, y + 31);
  }

  private drawWallNotice(x: number, y: number): void {
    this.graphics.fillStyle(0x203241, 1).fillRoundedRect(x, y, 105, 142, 5);
    this.graphics.fillStyle(0xd6c49e, 0.86).fillRoundedRect(x + 13, y + 16, 79, 95, 2);
    this.graphics.fillStyle(0x3a5061, 0.8).fillRoundedRect(x + 25, y + 31, 55, 4, 2);
    this.graphics.fillStyle(0x3a5061, 0.55).fillRoundedRect(x + 25, y + 44, 45, 3, 2);
    this.graphics.fillStyle(RED, 0.83).fillCircle(x + 53, y + 77, 14);
    this.graphics.fillStyle(0x273c4e, 0.7).fillRoundedRect(x + 21, y + 121, 63, 4, 2);
  }

  private drawWindowPortrait(person: Portrait, x: number, y: number, scale: number): void {
    this.graphics.fillStyle(person.coat, 0.92).fillRoundedRect(x - 20 * scale, y + 2 * scale, 40 * scale, 40 * scale, 8 * scale);
    this.graphics.fillStyle(person.skin, 0.92).fillCircle(x, y - 5 * scale, 14 * scale);
    this.graphics.fillStyle(person.hair, 0.98).fillEllipse(x, y - 12 * scale, 29 * scale, 15 * scale);
  }

  private drawPerson(
    person: Portrait,
    x: number,
    floorY: number,
    scale: number,
    expression: Portrait['expression'],
    facing = 1,
  ): void {
    const sway = Math.sin(this.elapsedMs / 360 + x / 79) * 1.8 * scale;
    const headX = x + sway;
    const headY = floorY - 152 * scale;
    const shoulderY = floorY - 114 * scale;
    const bodyTop = floorY - 107 * scale;
    const legTop = floorY - 49 * scale;
    const outline = 0x090d15;

    // Legs and shoes
    this.graphics.fillStyle(outline, 0.88).fillRoundedRect(x - 25 * scale, legTop, 20 * scale, 53 * scale, 5 * scale);
    this.graphics.fillStyle(outline, 0.88).fillRoundedRect(x + 5 * scale, legTop, 20 * scale, 53 * scale, 5 * scale);
    this.graphics.fillStyle(0x05070a, 1).fillRoundedRect(x - 31 * scale, floorY - 7 * scale, 29 * scale, 10 * scale, 4 * scale);
    this.graphics.fillStyle(0x05070a, 1).fillRoundedRect(x + 2 * scale, floorY - 7 * scale, 29 * scale, 10 * scale, 4 * scale);

    // Coat, shoulders, collar, and arms
    this.graphics.fillStyle(outline, 0.98).fillTriangle(
      x - 43 * scale,
      shoulderY,
      x + 43 * scale,
      shoulderY,
      x + 33 * scale,
      floorY - 43 * scale,
    );
    this.graphics.fillStyle(person.coat, 1).fillTriangle(
      x - 37 * scale,
      shoulderY + 3 * scale,
      x + 37 * scale,
      shoulderY + 3 * scale,
      x + 28 * scale,
      floorY - 48 * scale,
    );
    this.graphics.fillStyle(person.accent, 0.72).fillTriangle(
      x - 10 * scale,
      bodyTop,
      x + 10 * scale,
      bodyTop,
      x,
      floorY - 50 * scale,
    );
    this.graphics.lineStyle(3 * scale, person.coat, 1).lineBetween(x - 34 * scale, shoulderY + 10 * scale, x - 50 * scale, floorY - 67 * scale);
    this.graphics.lineStyle(3 * scale, person.coat, 1).lineBetween(x + 34 * scale, shoulderY + 10 * scale, x + 50 * scale, floorY - 67 * scale);
    this.graphics.fillStyle(person.skin, 1).fillCircle(x - 50 * scale, floorY - 64 * scale, 6 * scale);
    this.graphics.fillStyle(person.skin, 1).fillCircle(x + 50 * scale, floorY - 64 * scale, 6 * scale);

    // Neck and head
    this.graphics.fillStyle(person.skin, 1).fillRoundedRect(headX - 9 * scale, headY + 18 * scale, 18 * scale, 24 * scale, 7 * scale);
    this.graphics.fillStyle(outline, 0.92).fillCircle(headX, headY, 29 * scale);
    this.graphics.fillStyle(person.skin, 1).fillEllipse(headX, headY + 1 * scale, 51 * scale, 59 * scale);
    this.graphics.fillStyle(person.hair, 1).fillEllipse(headX, headY - 17 * scale, 53 * scale, 29 * scale);
    this.graphics.fillStyle(person.hair, 1).fillRoundedRect(headX - 27 * scale, headY - 18 * scale, 10 * scale, 31 * scale, 5 * scale);
    if (person.id === 'jian' || person.id === 'seoyeon') {
      this.graphics.fillStyle(person.hair, 1).fillRoundedRect(headX + 17 * scale, headY - 14 * scale, 10 * scale, 39 * scale, 5 * scale);
    }

    this.drawFace(headX, headY + 5 * scale, scale, expression, facing, person.accent);
    this.graphics.lineStyle(1.5 * scale, person.accent, 0.62).lineBetween(x, bodyTop + 7 * scale, x, floorY - 56 * scale);
  }

  private drawFace(
    x: number,
    y: number,
    scale: number,
    expression: Portrait['expression'],
    facing: number,
    accent: number,
  ): void {
    const eyeY = y - 3 * scale;
    const eyeOffset = 10 * scale;
    this.graphics.fillStyle(0x10111a, 1).fillCircle(x - eyeOffset, eyeY, 2.5 * scale);
    this.graphics.fillStyle(0x10111a, 1).fillCircle(x + eyeOffset, eyeY, 2.5 * scale);
    this.graphics.lineStyle(1.7 * scale, 0x2b1920, 0.9);

    if (expression === 'focused') {
      this.graphics.lineBetween(x - 16 * scale, y - 12 * scale, x - 5 * scale, y - 10 * scale);
      this.graphics.lineBetween(x + 5 * scale, y - 10 * scale, x + 16 * scale, y - 12 * scale);
      this.graphics.lineBetween(x - 7 * scale, y + 15 * scale, x + 8 * scale, y + 15 * scale);
    } else if (expression === 'afraid') {
      this.graphics.lineBetween(x - 16 * scale, y - 11 * scale, x - 5 * scale, y - 16 * scale);
      this.graphics.lineBetween(x + 5 * scale, y - 16 * scale, x + 16 * scale, y - 11 * scale);
      this.graphics.lineStyle(2 * scale, 0x9a405a, 0.95).strokeCircle(x, y + 14 * scale, 5 * scale);
      this.graphics.fillStyle(0xa6d9ea, 0.85).fillCircle(x + 20 * scale * facing, y + 7 * scale, 2.2 * scale);
    } else if (expression === 'guilty') {
      this.graphics.lineBetween(x - 16 * scale, y - 15 * scale, x - 5 * scale, y - 10 * scale);
      this.graphics.lineBetween(x + 5 * scale, y - 10 * scale, x + 16 * scale, y - 15 * scale);
      this.graphics.lineStyle(1.5 * scale, 0x8e3f52, 0.92).lineBetween(x - 8 * scale, y + 14 * scale, x + 7 * scale, y + 17 * scale);
      this.graphics.fillStyle(0xa6d9ea, 0.82).fillCircle(x + 20 * scale * facing, y + 7 * scale, 2.2 * scale);
    } else {
      this.graphics.lineBetween(x - 16 * scale, y - 12 * scale, x - 5 * scale, y - 13 * scale);
      this.graphics.lineBetween(x + 5 * scale, y - 13 * scale, x + 16 * scale, y - 12 * scale);
      this.graphics.lineStyle(2 * scale, 0x8e3f52, 0.95).lineBetween(x - 9 * scale, y + 15 * scale, x + 9 * scale, y + 15 * scale);
      this.graphics.fillStyle(accent, 0.45).fillCircle(x - 21 * scale * facing, y + 8 * scale, 2 * scale);
    }
  }

  private drawPlayerShadow(x: number, y: number): void {
    this.graphics.fillStyle(0x040609, 0.48).fillEllipse(x, y, 86, 18);
  }

  private drawRain(count: number, minX: number, minY: number, width: number, height: number): void {
    for (let index = 0; index < count; index += 1) {
      const phase = (this.elapsedMs * (0.16 + (index % 5) * 0.01) + index * 97) % (height + 36);
      const x = minX + ((index * 71) % Math.max(width, 1));
      const y = minY + phase - 18;
      const alpha = 0.08 + ((index * 17) % 10) / 100;
      this.graphics.lineStyle(1, 0x8ecfe8, alpha).lineBetween(x, y, x - 5, y + 17);
    }
  }

  private addStateHotspots(snapshot: CaseSceneSnapshot, room: CaseRoomId): void {
    const knownIds = new Set<string>();
    snapshot.hotspots.forEach((hotspot, index) => {
      if (!hotspot.available || knownIds.has(hotspot.id)) {
        return;
      }
      knownIds.add(hotspot.id);
      const rect = this.resolveHotspotRect(hotspot, room, index);
      this.addActionHotspot(hotspot.id, hotspot.label, rect.x, rect.y, rect.width, rect.height, true, hotspot.kind);
    });
  }

  private resolveHotspotRect(
    hotspot: CaseSnapshot['hotspots'][number],
    room: CaseRoomId,
    index: number,
  ): Omit<RenderHotspot, 'id' | 'kind' | 'available' | 'choiceId'> {
    const id = hotspot.id.toLowerCase();
    if (room === 'corridor') {
      if (id.includes('hairpin')) {
        return { x: 66, y: 143, width: 55, height: 54 };
      }
      if (id.includes('cctv')) {
        return { x: 175, y: 147, width: 55, height: 54 };
      }
      if (id.includes('access-log')) {
        return { x: 118, y: 225, width: 55, height: 54 };
      }
      if (id.includes('metadata')) {
        return { x: 198, y: 238, width: 55, height: 54 };
      }
      if (id.includes('board') || id.includes('evidence')) {
        return { x: 73, y: 180, width: 176, height: 126 };
      }
      if (id.includes('seoyeon')) {
        return { x: 337, y: 145, width: 170, height: 218 };
      }
      if (id.includes('taejun')) {
        return { x: 545, y: 145, width: 170, height: 218 };
      }
      if (id.includes('dohyun')) {
        return { x: 753, y: 145, width: 170, height: 218 };
      }
      return { x: 88 + Math.min(760, hotspot.x * 7.4), y: 390, width: 92, height: 108 };
    }
    if (id.includes('suspect') || id.includes(room)) {
      return { x: 562, y: 315, width: 148, height: 205 };
    }
    if (id.includes('exit') || id.includes('door')) {
      return hotspot.x >= 50
        ? { x: 760, y: 300, width: 180, height: 230 }
        : { x: 20, y: 300, width: 180, height: 230 };
    }
    if (id.includes('evidence') || id.includes('photo') || id.includes('phone') || id.includes('ledger')) {
      return { x: 761, y: 400, width: 145, height: 164 };
    }
    return { x: 761, y: 400 + (index % 2) * 14, width: 145, height: 150 };
  }

  private addActionHotspot(
    id: string,
    _label: string,
    x: number,
    y: number,
    width: number,
    height: number,
    available: boolean,
    kind: string,
  ): void {
    const color = this.hotspotColor(kind);
    const pulse = 0.32 + Math.sin(this.elapsedMs / 210 + x / 91) * 0.12;
    this.graphics.fillStyle(color, available ? 0.035 : 0.015).fillRoundedRect(x, y, width, height, 8);
    this.graphics.lineStyle(available ? 1.5 : 1, color, available ? pulse : 0.12).strokeRoundedRect(x, y, width, height, 8);
    if (available) {
      this.graphics.fillStyle(color, 0.68).fillCircle(x + width - 12, y + 12, 3);
    }
    this.renderHotspots.push({ id, kind, x, y, width, height, available });
  }

  private addChoiceHotspot(choiceId: string, x: number, y: number, width: number, height: number, available: boolean): void {
    this.renderHotspots.push({
      id: `choice-${choiceId}`,
      kind: 'choice',
      x,
      y,
      width,
      height,
      available,
      choiceId,
    });
  }

  private drawPulse(): void {
    if (!this.pulse) {
      return;
    }
    const elapsed = this.elapsedMs - this.pulse.startedAt;
    if (elapsed > 520) {
      this.pulse = null;
      return;
    }
    const progress = elapsed / 520;
    const radius = 8 + progress * 46;
    this.graphics.lineStyle(3 - progress * 2, this.pulse.color, 0.86 * (1 - progress)).strokeCircle(this.pulse.x, this.pulse.y, radius);
    this.graphics.fillStyle(this.pulse.color, 0.09 * (1 - progress)).fillCircle(this.pulse.x, this.pulse.y, radius);
  }

  private flashAt(x: number, y: number, color: number): void {
    this.pulse = { x, y, color, startedAt: this.elapsedMs };
  }

  private currentChoices(snapshot: CaseSceneSnapshot): CaseDialogueChoice[] {
    return snapshot.activeDialogue?.choices ?? snapshot.choices ?? [];
  }

  private roomPerson(room: CaseRoomId): 'seoyeon' | 'taejun' | 'dohyun' {
    if (room === 'seoyeon') {
      return 'seoyeon';
    }
    if (room === 'taejun') {
      return 'taejun';
    }
    return 'dohyun';
  }

  private suspectExpression(personId: 'seoyeon' | 'taejun' | 'dohyun', snapshot: CaseSceneSnapshot): Portrait['expression'] {
    if (personId === 'seoyeon') {
      return snapshot.mistakes > 1 ? 'afraid' : PEOPLE.seoyeon.expression;
    }
    if (personId === 'taejun') {
      const taejun = snapshot.interrogation.taejun;
      return taejun.posture === 'broken' || taejun.guilt + taejun.evidencePressure >= 122 ? 'guilty' : 'guarded';
    }
    const dohyun = snapshot.interrogation.dohyun;
    return dohyun.posture === 'broken' || dohyun.guilt + dohyun.evidencePressure >= 132 ? 'guilty' : 'guarded';
  }

  private hotspotColor(kind: string): number {
    const normalized = kind.toLowerCase();
    if (normalized.includes('evidence') || normalized.includes('clue') || normalized.includes('photo')) {
      return GOLD;
    }
    if (normalized.includes('door') || normalized.includes('move')) {
      return BLUE;
    }
    if (normalized.includes('choice')) {
      return CYAN;
    }
    if (normalized.includes('suspect') || normalized.includes('character')) {
      return RED;
    }
    return VIOLET;
  }

  private updateCaptions(snapshot: CaseSceneSnapshot): void {
    this.caption.setText('해진경찰서 · 강력2팀 / 사건 06');
    const roomText: Record<CaseRoomId, string> = {
      corridor: '복도 · 취조 구역',
      seoyeon: '취조실 01 · 김서연',
      taejun: '취조실 02 · 이태준',
      dohyun: '취조실 03 · 박도현',
    };
    this.roomCaption.setText(roomText[snapshot.room]);
    if (snapshot.mode === 'title') {
      this.promptCaption.setText('클릭 또는 Enter로 사건 기록을 엽니다');
    } else if (snapshot.mode === 'result') {
      this.promptCaption.setText('R: 사건 처음부터 다시 보기');
    } else if (snapshot.activeDialogue) {
      this.promptCaption.setText('1 · 2 · 3 선택  /  E: 조사 계속');
    } else {
      this.promptCaption.setText('A / D: 이동   ·   E 또는 클릭: 조사');
    }
  }

  private isInside(x: number, y: number, target: RenderHotspot): boolean {
    return x >= target.x && x <= target.x + target.width && y >= target.y && y <= target.y + target.height;
  }
}
