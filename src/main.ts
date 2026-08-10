import Phaser from 'phaser';
import './styles.css';
import { CaseState } from './game/CaseState';
import { GameScene } from './scenes/GameScene';
import { Hud } from './ui/Hud';

const root = document.querySelector<HTMLElement>('#app');
if (!root) {
  throw new Error('App root is unavailable.');
}

const state = new CaseState();
let scene: GameScene | undefined;

const hud = new Hud(root, {
  onStart: () => state.start(),
  onRestart: () => scene?.resetCase(),
  onChoice: (choiceId) => state.selectChoice(choiceId),
  onEvidenceToggle: () => undefined,
});

scene = new GameScene(state, hud);

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  width: 960,
  height: 640,
  backgroundColor: '#08090d',
  scene: [scene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 960,
    height: 640,
  },
  render: {
    antialias: true,
    pixelArt: false,
  },
});

hud.render(state.getSnapshot());
