import Phaser from 'phaser';
import { GameState } from '../game/GameState';
import { CORE, MAP_HEIGHT, MAP_WIDTH, ROOM_LABELS, WALLS, hasLineOfSight, keyOf } from '../game/map';
import { STR } from '../game/strings';
import type { Direction, GameSnapshot, Tile } from '../game/types';
import { Hud } from '../ui/Hud';

const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 640;
const TILE_SIZE = 76;
const ORIGIN_X = Math.round((VIEW_WIDTH - MAP_WIDTH * TILE_SIZE) / 2);
const ORIGIN_Y = Math.round((VIEW_HEIGHT - MAP_HEIGHT * TILE_SIZE) / 2);

export class MuseumScene extends Phaser.Scene {
  private readonly state: GameState;
  private readonly hud: Hud;
  private graphics!: Phaser.GameObjects.Graphics;
  private selectedTile: Tile | null = null;
  private lastRevision = -1;
  private inputLockedUntil = 0;
  private lastWallClockAt = Date.now();

  public constructor(state: GameState, hud: Hud) {
    super('MuseumScene');
    this.state = state;
    this.hud = hud;
  }

  public create(): void {
    this.lastWallClockAt = Date.now();
    this.graphics = this.add.graphics();
    this.input.keyboard?.addCapture([
      Phaser.Input.Keyboard.KeyCodes.W,
      Phaser.Input.Keyboard.KeyCodes.A,
      Phaser.Input.Keyboard.KeyCodes.S,
      Phaser.Input.Keyboard.KeyCodes.D,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.R,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);
    window.addEventListener('keydown', this.onWindowKeyDown);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('keydown', this.onWindowKeyDown);
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.selectFromPointer(pointer));
    this.drawRoomLabels();
    this.refresh();
  }

  public update(): void {
    // Phaser's simulated delta can advance unusually fast in a throttled tab
    // or automation environment. The mission clock follows real wall time.
    const wallClockNow = Date.now();
    const wallDelta = wallClockNow - this.lastWallClockAt;
    this.lastWallClockAt = wallClockNow;
    this.state.tick(wallDelta);
    this.refresh();
  }

  public deploySelectedDecoy(): void {
    this.state.deployDecoy(this.selectedTile);
    if (this.state.getSnapshot().event === 'decoyPlaced') {
      this.selectedTile = null;
      this.hud.setSelectedTile(null, false);
    }
    this.refresh();
  }

  public resetMission(): void {
    this.state.reset();
    this.selectedTile = null;
    this.hud.setSelectedTile(null, false);
    this.refresh();
  }

  private readonly onWindowKeyDown = (event: KeyboardEvent): void => {
    if (event.code === 'KeyR') {
      event.preventDefault();
      this.resetMission();
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      this.deploySelectedDecoy();
      return;
    }

    const directionByCode: Record<string, Direction | undefined> = {
      KeyW: 'up',
      ArrowUp: 'up',
      KeyD: 'right',
      ArrowRight: 'right',
      KeyS: 'down',
      ArrowDown: 'down',
      KeyA: 'left',
      ArrowLeft: 'left',
    };
    const direction = directionByCode[event.code];
    if (!direction || Date.now() < this.inputLockedUntil) {
      return;
    }
    event.preventDefault();
    this.state.move(direction);
    this.inputLockedUntil = Date.now() + 160;
    this.refresh();
  };

  private selectFromPointer(pointer: Phaser.Input.Pointer): void {
    const tile = this.tileFromPoint(pointer.worldX, pointer.worldY);
    if (!tile) {
      return;
    }
    this.selectedTile = tile;
    this.hud.setSelectedTile(tile, this.state.canDeployDecoy(tile));
    this.refresh(true);
  }

  private refresh(force = false): void {
    const snapshot = this.state.getSnapshot();
    if (!force && snapshot.revision === this.lastRevision) {
      return;
    }
    this.lastRevision = snapshot.revision;
    this.draw(snapshot);
    this.hud.render(snapshot);
  }

  private draw(snapshot: GameSnapshot): void {
    this.graphics.clear();
    this.graphics.fillStyle(0x080a15, 1).fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.graphics.lineStyle(1, 0x1d3553, 0.6);
    for (let x = 0; x <= MAP_WIDTH; x += 1) {
      const lineX = ORIGIN_X + x * TILE_SIZE;
      this.graphics.lineBetween(lineX, ORIGIN_Y, lineX, ORIGIN_Y + MAP_HEIGHT * TILE_SIZE);
    }
    for (let y = 0; y <= MAP_HEIGHT; y += 1) {
      const lineY = ORIGIN_Y + y * TILE_SIZE;
      this.graphics.lineBetween(ORIGIN_X, lineY, ORIGIN_X + MAP_WIDTH * TILE_SIZE, lineY);
    }

    for (let y = 0; y < MAP_HEIGHT; y += 1) {
      for (let x = 0; x < MAP_WIDTH; x += 1) {
        const tile = { x, y };
        const pixel = this.tileToPixel(tile);
        if (WALLS.has(keyOf(tile))) {
          this.graphics.fillStyle(0x17102f, 1).fillRoundedRect(pixel.x + 4, pixel.y + 4, TILE_SIZE - 8, TILE_SIZE - 8, 8);
          this.graphics.lineStyle(2, 0x7137a5, 0.8).strokeRoundedRect(pixel.x + 4, pixel.y + 4, TILE_SIZE - 8, TILE_SIZE - 8, 8);
        } else {
          this.graphics.fillStyle(0x0d1628, 0.75).fillRoundedRect(pixel.x + 5, pixel.y + 5, TILE_SIZE - 10, TILE_SIZE - 10, 8);
        }
      }
    }

    const predictionPixel = this.tileCenter(snapshot.prediction.target);
    this.graphics.lineStyle(2, 0xffbf5b, 0.9).strokeCircle(predictionPixel.x, predictionPixel.y, 23);
    this.graphics.fillStyle(0xffbf5b, 0.15).fillCircle(predictionPixel.x, predictionPixel.y, 22);

    if (this.selectedTile && this.state.canDeployDecoy(this.selectedTile)) {
      const selection = this.tileCenter(this.selectedTile);
      this.graphics.lineStyle(3, 0x94f7a4, 0.9).strokeCircle(selection.x, selection.y, 28);
    }

    if (snapshot.decoy) {
      const decoy = this.tileCenter(snapshot.decoy.position);
      this.graphics.fillStyle(0xffa64d, 0.2).fillCircle(decoy.x, decoy.y, 28);
      this.graphics.lineStyle(2, 0xffa64d, 1).strokeCircle(decoy.x, decoy.y, 17);
      this.graphics.fillStyle(0xffa64d, 1).fillCircle(decoy.x, decoy.y, 7);
    }

    this.drawExit(snapshot);
    this.drawCore(snapshot);
    this.drawGuard(snapshot);
    this.drawPlayer(snapshot);
    this.drawSight(snapshot);
  }

  private drawRoomLabels(): void {
    for (const room of ROOM_LABELS) {
      const pixel = this.tileToPixel(room.tile);
      this.add
        .text(pixel.x + 5, pixel.y + 7, STR.rooms[room.id], {
          color: '#6c91b8',
          fontFamily: 'monospace',
          fontSize: '11px',
        })
        .setDepth(4);
    }
  }

  private drawExit(snapshot: GameSnapshot): void {
    const exit = this.tileCenter(snapshot.exit);
    this.graphics.fillStyle(0x1bf0e1, snapshot.coreTaken ? 0.9 : 0.28).fillRoundedRect(exit.x - 24, exit.y - 24, 48, 48, 8);
    this.graphics.lineStyle(3, 0x1bf0e1, 1).strokeRoundedRect(exit.x - 24, exit.y - 24, 48, 48, 8);
    this.graphics.lineStyle(2, 0xffffff, 0.7).lineBetween(exit.x - 10, exit.y, exit.x + 10, exit.y);
  }

  private drawCore(snapshot: GameSnapshot): void {
    if (snapshot.coreTaken) {
      return;
    }
    const core = this.tileCenter(CORE);
    this.graphics.fillStyle(0x22f2e8, 0.25).fillCircle(core.x, core.y, 26);
    this.graphics.fillStyle(0x89fff7, 1).fillPoints([
      new Phaser.Geom.Point(core.x, core.y - 18),
      new Phaser.Geom.Point(core.x + 18, core.y),
      new Phaser.Geom.Point(core.x, core.y + 18),
      new Phaser.Geom.Point(core.x - 18, core.y),
    ], true);
  }

  private drawGuard(snapshot: GameSnapshot): void {
    const guard = this.tileCenter(snapshot.guard);
    this.graphics.fillStyle(0xf64f9b, 0.3).fillCircle(guard.x, guard.y, 29);
    this.graphics.fillStyle(0xf64f9b, 1).fillCircle(guard.x, guard.y, 18);
    this.graphics.fillStyle(0xffc45e, 1).fillCircle(guard.x, guard.y, 6);
  }

  private drawPlayer(snapshot: GameSnapshot): void {
    const player = this.tileCenter(snapshot.player);
    this.graphics.fillStyle(0xeff8e9, 1).fillCircle(player.x, player.y, 15);
    this.graphics.lineStyle(3, 0x22f2e8, 1).strokeCircle(player.x, player.y, 21);
  }

  private drawSight(snapshot: GameSnapshot): void {
    if (!hasLineOfSight(snapshot.guard, snapshot.player)) {
      return;
    }
    const from = this.tileCenter(snapshot.guard);
    const to = this.tileCenter(snapshot.player);
    this.graphics.lineStyle(10, 0xf64f9b, 0.18).lineBetween(from.x, from.y, to.x, to.y);
    this.graphics.lineStyle(2, 0xff9dc8, 0.95).lineBetween(from.x, from.y, to.x, to.y);
  }

  private tileFromPoint(x: number, y: number): Tile | null {
    const tileX = Math.floor((x - ORIGIN_X) / TILE_SIZE);
    const tileY = Math.floor((y - ORIGIN_Y) / TILE_SIZE);
    if (tileX < 0 || tileY < 0 || tileX >= MAP_WIDTH || tileY >= MAP_HEIGHT) {
      return null;
    }
    return { x: tileX, y: tileY };
  }

  private tileToPixel(tile: Tile): Tile {
    return { x: ORIGIN_X + tile.x * TILE_SIZE, y: ORIGIN_Y + tile.y * TILE_SIZE };
  }

  private tileCenter(tile: Tile): Tile {
    const pixel = this.tileToPixel(tile);
    return { x: pixel.x + TILE_SIZE / 2, y: pixel.y + TILE_SIZE / 2 };
  }
}
