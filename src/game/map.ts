import type { Direction, Tile } from './types';

export const MAP_WIDTH = 9;
export const MAP_HEIGHT = 7;

export const START: Tile = { x: 0, y: 6 };
export const CORE: Tile = { x: 4, y: 3 };
export const EXIT: Tile = { x: 8, y: 0 };
export const GUARD_START: Tile = { x: 8, y: 6 };

export const ROOM_LABELS = [
  { tile: { x: 1, y: 1 }, id: 'archive' },
  { tile: { x: 6, y: 1 }, id: 'gallery' },
  { tile: { x: 1, y: 5 }, id: 'lobby' },
  { tile: { x: 6, y: 5 }, id: 'vault' },
] as const;

const WALL_COORDINATES: Tile[] = [
  { x: 3, y: 1 },
  { x: 3, y: 2 },
  { x: 3, y: 3 },
  { x: 5, y: 3 },
  { x: 5, y: 4 },
  { x: 5, y: 5 },
  { x: 1, y: 4 },
  { x: 2, y: 4 },
];

export const WALLS = new Set(WALL_COORDINATES.map(keyOf));

export const DIRECTION_VECTORS: Record<Direction, Tile> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

export const DIRECTION_ORDER: Direction[] = ['up', 'right', 'down', 'left'];

export function keyOf(tile: Tile): string {
  return `${tile.x},${tile.y}`;
}

export function cloneTile(tile: Tile): Tile {
  return { x: tile.x, y: tile.y };
}

export function sameTile(a: Tile, b: Tile): boolean {
  return a.x === b.x && a.y === b.y;
}

export function add(tile: Tile, direction: Direction): Tile {
  const vector = DIRECTION_VECTORS[direction];
  return { x: tile.x + vector.x, y: tile.y + vector.y };
}

export function directionBetween(from: Tile, to: Tile): Direction | null {
  for (const direction of DIRECTION_ORDER) {
    if (sameTile(add(from, direction), to)) {
      return direction;
    }
  }
  return null;
}

export function isInside(tile: Tile): boolean {
  return tile.x >= 0 && tile.x < MAP_WIDTH && tile.y >= 0 && tile.y < MAP_HEIGHT;
}

export function isWalkable(tile: Tile): boolean {
  return isInside(tile) && !WALLS.has(keyOf(tile));
}

export function getNeighbors(tile: Tile): Tile[] {
  return DIRECTION_ORDER.map((direction) => add(tile, direction)).filter(isWalkable);
}

export function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function hasLineOfSight(from: Tile, to: Tile, range = 3): boolean {
  if (from.x !== to.x && from.y !== to.y) {
    return false;
  }

  const distance = manhattan(from, to);
  if (distance === 0 || distance > range) {
    return false;
  }

  const stepX = Math.sign(to.x - from.x);
  const stepY = Math.sign(to.y - from.y);
  for (let index = 1; index < distance; index += 1) {
    if (WALLS.has(`${from.x + stepX * index},${from.y + stepY * index}`)) {
      return false;
    }
  }
  return true;
}

export function nextStepToward(from: Tile, target: Tile): Tile {
  if (sameTile(from, target)) {
    return cloneTile(from);
  }

  const queue: Tile[] = [cloneTile(from)];
  const parent = new Map<string, string>();
  const visited = new Set<string>([keyOf(from)]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      break;
    }
    if (sameTile(current, target)) {
      break;
    }
    for (const neighbor of getNeighbors(current)) {
      const neighborKey = keyOf(neighbor);
      if (!visited.has(neighborKey)) {
        visited.add(neighborKey);
        parent.set(neighborKey, keyOf(current));
        queue.push(neighbor);
      }
    }
  }

  if (!visited.has(keyOf(target))) {
    return getNeighbors(from).sort(compareTiles)[0] ?? cloneTile(from);
  }

  let cursor = keyOf(target);
  const origin = keyOf(from);
  while (parent.get(cursor) && parent.get(cursor) !== origin) {
    cursor = parent.get(cursor) as string;
  }
  const [x, y] = cursor.split(',').map(Number);
  return { x, y };
}

export function compareTiles(a: Tile, b: Tile): number {
  if (a.y !== b.y) {
    return a.y - b.y;
  }
  return a.x - b.x;
}
