// Presets de filtro imobiliario e formatos de saida

// A estrela do Gemini fica centrada a ~243px do canto direito/inferior (~70-90px de diametro)
const WATERMARK = {
  offsetX: 243, // distancia do centro ate a borda direita
  offsetY: 243, // distancia do centro ate a borda inferior
  size: 170,    // lado da caixa de remocao (com folga)
};

const PRESETS = {
  // Exterior: ceu mais vivo, contraste maior
  exterior: {
    modulate: { brightness: 1.06, saturation: 1.12 },
    linear: { a: 1.08, b: -8 },   // contraste suave
    gamma: 1.05,
    sharpen: { sigma: 1.2, m1: 0.8, m2: 0.6 },
    // matriz de branco mais quente (leve reforco de R, corte de B)
    warm: [[1.02, 0, 0], [0, 1.0, 0], [0, 0, 0.97]],
  },
  // Interior: mais luz, sombras levantadas
  interior: {
    modulate: { brightness: 1.12, saturation: 1.06 },
    linear: { a: 1.04, b: 6 },
    gamma: 1.1,
    sharpen: { sigma: 1.0, m1: 0.7, m2: 0.5 },
    warm: [[1.03, 0, 0], [0, 1.0, 0], [0, 0, 0.96]],
  },
  // Neutro: so limpeza e nitidez
  neutro: {
    modulate: { brightness: 1.0, saturation: 1.0 },
    linear: { a: 1.0, b: 0 },
    gamma: 1.0,
    sharpen: { sigma: 1.0, m1: 0.7, m2: 0.5 },
    warm: null,
  },
  // Nenhum: nao aplica filtro algum (so remove a marca de agua)
  nenhum: null,
};

const FORMATS = {
  // "original" mantem o tamanho/proporcao da foto (apos recorte, se houver)
  original: { original: true, label: 'Original (mantém tamanho)' },
  '3x4':  { width: 1200, height: 1600, ratio: 3 / 4,  label: '3:4 portais' },
  '4x3':  { width: 1600, height: 1200, ratio: 4 / 3,  label: '4:3 paisagem' },
  '3x2':  { width: 1800, height: 1200, ratio: 3 / 2,  label: '3:2 fotografia' },
  '16x9': { width: 1920, height: 1080, ratio: 16 / 9, label: '16:9 destaque' },
  '1x1':  { width: 1080, height: 1080, ratio: 1,      label: '1:1 instagram' },
  '9x16': { width: 1080, height: 1920, ratio: 9 / 16, label: '9:16 stories' },
};

module.exports = { WATERMARK, PRESETS, FORMATS };
