// Materials, crafting recipes and guardian accessories.

export const MATERIALS = {
  gel: { name: 'Slime Gel', icon: '🟢' },
  wing: { name: 'Bat Wing', icon: '🦇' },
  cap: { name: 'Mushroom Cap', icon: '🍄' },
  feather: { name: 'Shadow Feather', icon: '🪶' },
  crystal: { name: 'Sand Crystal', icon: '💎' },
  cloth: { name: 'Ancient Cloth', icon: '📜' },
  bone: { name: 'Bone Shard', icon: '🦴' },
  ecto: { name: 'Ectoplasm', icon: '👻' },
  // rare cores, one per guardian
  jelly: { name: 'King’s Jelly', icon: '👑', core: true },
  spore: { name: 'Elder Spore', icon: '🌟', core: true },
  relic: { name: 'Sun Relic', icon: '☀️', core: true },
  soulgem: { name: 'Lich Soulgem', icon: '💠', core: true },
};

/** What each monster drops when beaten. */
export const ENEMY_DROPS = {
  slime: 'gel', bat: 'wing',
  shroom: 'cap', shadowbat: 'feather',
  sandblob: 'crystal', wraith: 'cloth',
  skeleton: 'bone', phantom: 'ecto',
};

/** Guardians drop their core plus a bundle of their area's materials. */
export const BOSS_DROPS = {
  kingslime: { core: 'jelly', mats: { gel: 3, wing: 3 } },
  eldershroom: { core: 'spore', mats: { cap: 3, feather: 3 } },
  pharaoh: { core: 'relic', mats: { crystal: 3, cloth: 3 } },
  lichking: { core: 'soulgem', mats: { bone: 3, ecto: 3 } },
};

/** Recipe for each gear tier (index matches WEAPONS / ARMORS in state.js). */
export const WEAPON_RECIPES = [
  null,
  { gold: 50, mats: { gel: 4, wing: 2 } },
  { gold: 150, mats: { cap: 5, feather: 3, gel: 4 } },
  { gold: 360, mats: { crystal: 6, cloth: 3, feather: 3 } },
  { gold: 800, mats: { bone: 6, ecto: 4, crystal: 4 } },
];
export const ARMOR_RECIPES = [
  null,
  { gold: 45, mats: { wing: 4, gel: 2 } },
  { gold: 140, mats: { feather: 5, cap: 3 } },
  { gold: 340, mats: { cloth: 6, crystal: 3 } },
  { gold: 750, mats: { ecto: 6, bone: 4 } },
];

/** Accessories forged from a guardian's core. Equip one at a time in the Wardrobe. */
export const TRINKETS = {
  crown: { name: 'Royal Jelly Crown', from: 'King Slime', buff: '+6 max HP', recipe: { gold: 60, mats: { jelly: 1, gel: 6 } } },
  cape: { name: 'Mossweave Cape', from: 'Elder Shroom', buff: 'Start every battle with 1 Focus', recipe: { gold: 150, mats: { spore: 1, cap: 6, feather: 4 } } },
  amulet: { name: 'Sun Amulet', from: 'Pharaoh Wraith', buff: '+3 s to answer and +10% XP', recipe: { gold: 300, mats: { relic: 1, crystal: 6, cloth: 4 } } },
  laurel: { name: 'Scholar’s Laurel', from: 'Lich King', buff: '+15% damage', recipe: { gold: 600, mats: { soulgem: 1, bone: 6, ecto: 6 } } },
};

/** The guardian accessory you have on (its buff works whether or not it's shown on your character). */
export const equipped = (save) => {
  const l = save.look || {};
  if (l.trinket && l.trinket !== 'none') return l.trinket;
  return TRINKETS[l.accessory] ? l.accessory : null;
};
export const hasBuff = (save, id) => equipped(save) === id && (save.trinkets || []).includes(id);

export function canAfford(save, recipe) {
  if (!recipe) return false;
  if (save.gold < recipe.gold) return false;
  return Object.entries(recipe.mats).every(([m, n]) => (save.materials?.[m] || 0) >= n);
}

export function pay(save, recipe) {
  save.gold -= recipe.gold;
  for (const [m, n] of Object.entries(recipe.mats)) save.materials[m] -= n;
}

export function addMaterial(save, id, n = 1) {
  save.materials ??= {};
  save.materials[id] = (save.materials[id] || 0) + n;
}

/** "🟢 Slime Gel 3/4" style requirement chips; have/need shown per material. */
export function recipeChips(save, recipe, esc) {
  const gold = `<span class="chip ${save.gold >= recipe.gold ? 'ok' : 'no'}">🪙 ${save.gold}/${recipe.gold}</span>`;
  const mats = Object.entries(recipe.mats)
    .map(([m, n]) => {
      const have = save.materials?.[m] || 0;
      return `<span class="chip ${have >= n ? 'ok' : 'no'}">${MATERIALS[m].icon} ${esc(MATERIALS[m].name)} ${have}/${n}</span>`;
    })
    .join('');
  return gold + mats;
}
