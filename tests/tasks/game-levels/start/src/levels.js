export const LEVELS = [
  { number: 1, name: { en: 'Dew Gate', es: 'Puerta del Rocío' } },
  { number: 2, name: { en: 'Fern Path', es: 'Sendero de Helechos' } },
  { number: 3, name: { en: 'Moss Bridge', es: 'Puente de Musgo' } },
  { number: 4, name: { en: 'Glow Hollow', es: 'Hondonada de Luz' } },
  { number: 5, name: { en: 'Night Bloom', es: 'Flor Nocturna' } },
  { number: 6, name: { en: 'Moonlit Web', es: 'Telaraña Lunar' }, unlock: { en: 'Finish level 5', es: 'Termina el nivel 5' } },
  { number: 7, name: { en: 'Wind Chime', es: 'Campanilla de Viento' }, unlock: { en: 'Finish level 6', es: 'Termina el nivel 6' } },
  { number: 8, name: { en: 'Dawn Lamp', es: 'Farol del Alba' }, unlock: { en: 'Finish level 7', es: 'Termina el nivel 7' } },
];

export const SAVED_PROGRESS = [
  { number: 1, status: 'finished', stars: 2, bestTime: 18.4 },
  { number: 2, status: 'finished', stars: 3, bestTime: 14.9 },
  { number: 3, status: 'finished', stars: 1, bestTime: 24.2 },
  { number: 4, status: 'finished', stars: 2, bestTime: 20.7 },
  { number: 5, status: 'open', stars: 0, bestTime: null },
  { number: 6, status: 'locked', stars: 0, bestTime: null },
  { number: 7, status: 'locked', stars: 0, bestTime: null },
  { number: 8, status: 'locked', stars: 0, bestTime: null },
];
