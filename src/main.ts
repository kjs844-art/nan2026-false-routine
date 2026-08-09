import Phaser from 'phaser';
import './styles.css';
import { GameState } from './game/GameState';
import { MuseumScene } from './scenes/MuseumScene';
import { Hud } from './ui/Hud';

const root = document.querySelector<HTMLElement>('#app');
if (!root) {
  throw new Error('App root is unavailable.');
}

const state = new GameState();
let scene: MuseumScene;
const hud = new Hud(root, {
  onStart: () => state.start(),
  onRestart: () => scene.resetMission(),
  onDeployDecoy: () => scene.deploySelectedDecoy(),
});
scene = new MuseumScene(state, hud);

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  width: 960,
  height: 640,
  backgroundColor: '#080a15',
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
