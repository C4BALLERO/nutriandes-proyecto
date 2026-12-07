// Pronóstico de demanda diaria: dos métodos y selección por error (WAPE) en las últimas 14 jornadas.
// 1) Ingenuo estacional: el mismo día de la semana anterior.
// 2) Suavizamiento exponencial con estacionalidad semanal aditiva (Holt-Winters sin tendencia).

const naive = (y, t) => (t >= 7 ? y[t - 7] : y[t - 1] ?? 0);

function hwFit(y, alpha = 0.3, gamma = 0.2) {
  const m = 7;
  if (y.length < 2 * m) return null;
  let level = y.slice(0, m).reduce((a, b) => a + b, 0) / m;
  const season = y.slice(0, m).map((v) => v - level);
  const fitted = new Array(y.length).fill(null);
  for (let t = m; t < y.length; t++) {
    const s = season[t % m];
    fitted[t] = level + s;                       // pronóstico a un paso con datos hasta t-1
    const newLevel = alpha * (y[t] - s) + (1 - alpha) * level;
    season[t % m] = gamma * (y[t] - newLevel) + (1 - gamma) * s;
    level = newLevel;
  }
  return { level, season, fitted, next: (h, t0) => Array.from({ length: h }, (_, k) => Math.max(0, level + season[(t0 + k) % m])) };
}

function wape(actual, pred) {
  const den = actual.reduce((a, b) => a + b, 0);
  return den ? actual.reduce((a, v, i) => a + Math.abs(v - pred[i]), 0) / den : 0;
}

// series: [{date, qty}] ordenada por fecha, sin huecos. Devuelve pronóstico para h días siguientes.
function forecast(series, h = 4, test = 14) {
  const y = series.map((r) => r.qty);
  const n = y.length;
  if (n < 21) {
    const avg = n ? y.reduce((a, b) => a + b, 0) / n : 0;
    return { method: 'Promedio simple', wape: null, values: Array(h).fill(Math.round(avg)), compared: [] };
  }
  const idx = Array.from({ length: test }, (_, k) => n - test + k);
  const actual = idx.map((t) => y[t]);
  const pNaive = idx.map((t) => naive(y, t));
  const hw = hwFit(y);
  const pHw = idx.map((t) => hw.fitted[t]);
  const wN = wape(actual, pNaive), wH = wape(actual, pHw);
  const useHw = wH <= wN;
  const values = useHw ? hw.next(h, n) : Array.from({ length: h }, (_, k) => y[n - 7 + (k % 7)]);
  return {
    method: useHw ? 'Suavizamiento exponencial estacional' : 'Ingenuo estacional',
    wape: Math.round((useHw ? wH : wN) * 1000) / 10,
    values: values.map((v) => Math.round(v)),
    compared: [{ method: 'Ingenuo estacional', wape: Math.round(wN * 1000) / 10 }, { method: 'Suavizamiento exponencial estacional', wape: Math.round(wH * 1000) / 10 }],
  };
}

module.exports = { forecast, wape, hwFit, naive };
