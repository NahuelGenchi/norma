const strings = {
  en: {
    title: 'Paper Boat',
    tagline: 'Steer the little boat down the river and dodge the rocks.',
    play: 'Play',
    score: 'Score',
    best: 'Best',
    paused: 'Paused',
    gameOver: 'Game over',
    yourScore: 'Score',
    playAgain: 'Play again',
    controls: 'Arrow keys or A D to steer. Esc or P to pause.',
    canvasLabel: 'River with a paper boat',
  },
  es: {
    title: 'Barquito de Papel',
    tagline: 'Lleva el barquito por el río y esquiva las rocas.',
    play: 'Jugar',
    score: 'Puntos',
    best: 'Mejor',
    paused: 'Pausa',
    gameOver: 'Fin del juego',
    yourScore: 'Puntos',
    playAgain: 'Jugar otra vez',
    controls: 'Flechas o A D para mover. Esc o P para pausar.',
    canvasLabel: 'Río con un barquito de papel',
  },
};

export function getLanguage() {
  const params = new URLSearchParams(window.location.search);
  return params.get('lang') === 'es' ? 'es' : 'en';
}

export function createTranslator(language) {
  const table = strings[language] || strings.en;
  return (key) => table[key] ?? strings.en[key] ?? key;
}

export function applyTranslations(t, language) {
  document.documentElement.lang = language;
  document.title = t('title');
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  const canvas = document.getElementById('river');
  if (canvas) canvas.setAttribute('aria-label', t('canvasLabel'));
}
