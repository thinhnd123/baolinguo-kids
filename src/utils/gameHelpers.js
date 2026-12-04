import confetti from 'canvas-confetti';

export function normalizePinyin(str = '') {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[üǖǘǚǜ]/gi, 'v')
    .toLowerCase()
    .replace(/\s+/g, '')
    .trim();
}

export function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function fireCelebration() {
  confetti({
    particleCount: 65,
    spread: 70,
    origin: { y: 0.65 },
  });
}