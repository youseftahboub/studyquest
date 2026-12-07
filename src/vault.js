// The Vault: a dungeon under each town. Ten floors of tougher fights that pay much more gold,
// but the gold goes in a loot bag you only keep if you leave with it. Lose a fight and the bag is gone.
import { ZONES } from './world.js';

export const VAULT_FLOORS = 10;

/** Monsters match your level band (Lv 1-5 Meadow, 6-10 Forest, …) wherever you enter. */
export const vaultZone = (save) => Math.max(0, Math.min(ZONES.length - 1, Math.floor((save.level - 1) / 5)));

/** How much tougher, and richer, each floor is. */
export const vaultScale = (floor) => ({ hp: 1 + 0.12 * (floor - 1), atk: 1.15 + 0.07 * (floor - 1), gold: 3 * (1 + 0.3 * (floor - 1)) });

/** The fight on a floor: floors 5 and 10 are a guardian with minions, even floors are a pair. */
export function vaultFloor(save, floor, bag = 0) {
  const zone = vaultZone(save), Z = ZONES[zone];
  const boss = floor % 5 === 0;
  return {
    type: boss ? Z.boss : Z.enemies[Math.floor(Math.random() * Z.enemies.length)],
    zone, boss, rematch: boss, duo: !boss && floor % 2 === 0,
    vault: { floor, bag },
  };
}

export const VAULT_RULES = [
  'Each floor is tougher than the last and pays about 3× normal gold, more the deeper you go.',
  'Gold goes in your loot bag. After each floor: go deeper, or leave with the bag.',
  'Lose a fight and the bag is gone (you keep your XP and materials).',
  'No potions, no running, no healing between floors.',
  'Questions are one step harder than usual (you pick the term, not the meaning), and the timer is shorter.',
];
