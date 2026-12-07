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
  // Act II
  shell: { name: 'Crab Shell', icon: '🦀' },
  ink: { name: 'Jelly Ink', icon: '🪼' },
  frost: { name: 'Frost Shard', icon: '❄️' },
  stone: { name: 'Golem Stone', icon: '🪨' },
  cinder: { name: 'Cinder', icon: '🔥' },
  magma: { name: 'Magma Core', icon: '🌋' },
  quill: { name: 'Owl Quill', icon: '🪶' },
  stardust: { name: 'Stardust', icon: '✨' },
  pearl: { name: 'Tide Pearl', icon: '🫧', core: true },
  glacier: { name: 'Glacier Heart', icon: '💙', core: true },
  ember: { name: 'Overlord Ember', icon: '🧡', core: true },
  tome: { name: 'Archon’s Tome', icon: '📘', core: true },
  // Act III
  pixel: { name: 'Glitch Pixel', icon: '🟪' },
  rotor: { name: 'Drone Rotor', icon: '🛸' },
  code: { name: 'Worm Code', icon: '🧬' },
  chip: { name: 'Spy Chip', icon: '💾' },
  hook: { name: 'Phish Hook', icon: '🪝' },
  packet: { name: 'Spoofed Packet', icon: '📨' },
  rootshard: { name: 'Root Shard', icon: '🗝️' },
  thread: { name: 'Daemon Thread', icon: '🧵' },
  node: { name: 'Botnet Node', icon: '🕸️', core: true },
  cipherkey: { name: 'Ransom Key', icon: '🔐', core: true },
  exploit: { name: 'Zero-Day Exploit', icon: '💥', core: true },
  kernelchip: { name: 'Kernel Chip', icon: '🧠', core: true },
};

/** What each monster drops when beaten. */
export const ENEMY_DROPS = {
  slime: 'gel', bat: 'wing',
  shroom: 'cap', shadowbat: 'feather',
  sandblob: 'crystal', wraith: 'cloth',
  skeleton: 'bone', phantom: 'ecto',
  crab: 'shell', jelly: 'ink',
  snowling: 'frost', icegolem: 'stone',
  imp: 'cinder', magmablob: 'magma',
  owl: 'quill', starwisp: 'stardust',
  glitch: 'pixel', drone: 'rotor',
  worm: 'code', spybot: 'chip',
  phisher: 'hook', spoofbat: 'packet',
  rootkit: 'rootshard', daemon: 'thread',
};

/** Guardians drop their core plus a bundle of their area's materials. */
export const BOSS_DROPS = {
  kingslime: { core: 'jelly', mats: { gel: 3, wing: 3 } },
  eldershroom: { core: 'spore', mats: { cap: 3, feather: 3 } },
  pharaoh: { core: 'relic', mats: { crystal: 3, cloth: 3 } },
  lichking: { core: 'soulgem', mats: { bone: 3, ecto: 3 } },
  kraken: { core: 'pearl', mats: { shell: 3, ink: 3 } },
  frostking: { core: 'glacier', mats: { frost: 3, stone: 3 } },
  overlord: { core: 'ember', mats: { cinder: 3, magma: 3 } },
  archon: { core: 'tome', mats: { quill: 3, stardust: 3 } },
  botnet: { core: 'node', mats: { pixel: 3, rotor: 3 } },
  ransom: { core: 'cipherkey', mats: { code: 3, chip: 3 } },
  zeroday: { core: 'exploit', mats: { hook: 3, packet: 3 } },
  kernel: { core: 'kernelchip', mats: { rootshard: 3, thread: 3 } },
};

/** Recipe for each gear tier (index matches WEAPONS / ARMORS in state.js). */
export const WEAPON_RECIPES = [
  null,
  { gold: 50, mats: { gel: 4, wing: 2 } },
  { gold: 150, mats: { cap: 5, feather: 3, gel: 4 } },
  { gold: 360, mats: { crystal: 6, cloth: 3, feather: 3 } },
  { gold: 800, mats: { bone: 6, ecto: 4, crystal: 4 } },
  { gold: 1300, mats: { shell: 6, ink: 4, bone: 4 } },
  { gold: 1900, mats: { frost: 6, stone: 5, ink: 3 } },
  { gold: 2700, mats: { cinder: 7, magma: 5, stone: 3 } },
  { gold: 3800, mats: { quill: 7, stardust: 6, magma: 4 } },
  { gold: 5000, mats: { pixel: 8, rotor: 6, stardust: 4 } },
  { gold: 6400, mats: { code: 8, chip: 6, rotor: 4 } },
  { gold: 8000, mats: { hook: 9, packet: 7, chip: 4 } },
  { gold: 10000, mats: { rootshard: 9, thread: 8, packet: 5 } },
];
export const ARMOR_RECIPES = [
  null,
  { gold: 45, mats: { wing: 4, gel: 2 } },
  { gold: 140, mats: { feather: 5, cap: 3 } },
  { gold: 340, mats: { cloth: 6, crystal: 3 } },
  { gold: 750, mats: { ecto: 6, bone: 4 } },
  { gold: 1200, mats: { ink: 6, shell: 4 } },
  { gold: 1800, mats: { stone: 6, frost: 4 } },
  { gold: 2500, mats: { magma: 6, cinder: 5 } },
  { gold: 3500, mats: { stardust: 7, quill: 5 } },
  { gold: 4700, mats: { rotor: 8, pixel: 6 } },
  { gold: 6000, mats: { chip: 8, code: 6 } },
  { gold: 7600, mats: { packet: 9, hook: 6 } },
  { gold: 9500, mats: { thread: 9, rootshard: 7 } },
];

/** Accessories forged from a guardian's core. Equip one at a time in the Wardrobe. */
export const TRINKETS = {
  crown: { name: 'Royal Jelly Crown', from: 'King Slime', buff: '+6 max HP', recipe: { gold: 60, mats: { jelly: 1, gel: 6 } } },
  cape: { name: 'Mossweave Cape', from: 'Elder Shroom', buff: 'Start every battle with 1 Focus', recipe: { gold: 150, mats: { spore: 1, cap: 6, feather: 4 } } },
  amulet: { name: 'Sun Amulet', from: 'Pharaoh Wraith', buff: '+3 s to answer and +10% XP', recipe: { gold: 300, mats: { relic: 1, crystal: 6, cloth: 4 } } },
  laurel: { name: 'Scholar’s Laurel', from: 'Lich King', buff: '+15% damage', recipe: { gold: 600, mats: { soulgem: 1, bone: 6, ecto: 6 } } },
  // Act II charms (they give their bonus but aren't drawn on you)
  tidecharm: { name: 'Tide Pearl Charm', from: 'Tidecaller Kraken', buff: '+15 max HP', charm: true, recipe: { gold: 900, mats: { pearl: 1, shell: 8, ink: 6 } } },
  frostcharm: { name: 'Glacier Charm', from: 'Frost Titan', buff: 'Monsters hit 12% softer', charm: true, recipe: { gold: 1300, mats: { glacier: 1, frost: 8, stone: 6 } } },
  embercharm: { name: 'Ember Charm', from: 'Ember Overlord', buff: '+20% damage', charm: true, recipe: { gold: 1800, mats: { ember: 1, cinder: 8, magma: 6 } } },
  starcharm: { name: 'Archon’s Star', from: 'Grand Archon', buff: '+4 s to answer and +20% XP', charm: true, recipe: { gold: 2500, mats: { tome: 1, quill: 8, stardust: 8 } } },
  // Act III charms
  nodecharm: { name: 'Botnet Node Charm', from: 'Botnet Hive', buff: '+30 max HP', charm: true, recipe: { gold: 3500, mats: { node: 1, pixel: 10, rotor: 8 } } },
  keycharm: { name: 'Decryption Key', from: 'Ransomware Rex', buff: 'Monsters hit 20% softer', charm: true, recipe: { gold: 4500, mats: { cipherkey: 1, code: 10, chip: 8 } } },
  patchcharm: { name: 'Zero-Day Patch', from: 'Zero-Day Phantom', buff: '+30% damage', charm: true, recipe: { gold: 5500, mats: { exploit: 1, hook: 10, packet: 8 } } },
  rootcharm: { name: 'Root Access Key', from: 'Rogue Kernel', buff: '+5 s to answer and +30% XP', charm: true, recipe: { gold: 7000, mats: { kernelchip: 1, rootshard: 10, thread: 10 } } },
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
