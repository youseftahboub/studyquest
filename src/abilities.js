// Battle abilities. Each correct answer earns 1 Focus (2 if fast, max 5); abilities spend it.
// phase 'question' = use while answering; 'turn' = use as your action after a correct answer.
export const MAX_FOCUS = 5;

export const ABILITIES = [
  { id: 'strike', name: 'Attack', icon: '⚔', level: 1, cost: 0, phase: 'turn', desc: 'A basic hit.' },
  { id: 'hint', name: 'Hint', icon: '💡', level: 2, cost: 1, phase: 'question', desc: 'Removes two wrong answers.' },
  { id: 'blast', name: 'Brain Blast', icon: '✨', level: 3, cost: 3, phase: 'turn', desc: 'A hit for 1.8× damage.' },
  { id: 'shield', name: 'Mind Shield', icon: '🛡', level: 4, cost: 2, phase: 'turn', desc: 'Attack, and block the next hit you take.' },
  { id: 'heal', name: 'Recall', icon: '💚', level: 5, cost: 2, phase: 'turn', desc: 'Heal 35% of your max HP.' },
  { id: 'warp', name: 'Time Warp', icon: '⏳', level: 6, cost: 1, phase: 'question', desc: '+10 seconds on the timer.' },
  { id: 'double', name: 'Double Strike', icon: '⚔', level: 8, cost: 4, phase: 'turn', desc: 'Two quick hits (0.75× each).' },
  { id: 'fury', name: "Scholar's Fury", icon: '🔥', level: 10, cost: 5, phase: 'turn', desc: '3× damage. Uses all 5 Focus.' },
];

export const known = (level) => ABILITIES.filter((a) => a.level <= level);
export const learnedBetween = (from, to) => ABILITIES.filter((a) => a.level > from && a.level <= to);
