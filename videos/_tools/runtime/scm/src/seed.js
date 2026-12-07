// Datos de demostración de NutriSCM. Productores, ubicaciones y el historial de demanda son ilustrativos.
const { today, addDays } = require('./util');
const { hashPassword, encrypt } = require('./security');

const DEMO_PASSWORD = 'NutriSCM-2026'; // contraseña de prueba de todos los usuarios demo

function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

function seed() {
  const T = today();
  const users = [
    ['admin', 'Administrador del sistema', 'admin'], ['gerencia', 'Gerencia General', 'gerencia'], ['planificador', 'Planificador de producción', 'planificador'],
    ['acopio', 'Encargado de acopio', 'acopio'], ['calidad', 'Analista de Calidad', 'calidad'], ['despacho', 'Jefe de despacho', 'despacho'],
    ['transportista', 'Juan Mamani (transportista)', 'transportista'], ['recolector', 'Pedro Rojas (recolector)', 'recolector'],
  ].map(([username, name, role], i) => ({ id: i + 1, username, name, role, active: true, ...hashPassword(DEMO_PASSWORD), failed: 0, lockedUntil: 0 }));

  const producers = [
    { code: 'P-009', name: 'Productor P-009', zone: 'Quillacollo', docsValidUntil: addDays(T, 120), enabled: true, lat: -17.399, lng: -66.278 },
    { code: 'P-014', name: 'Productor P-014', zone: 'Tiquipaya', docsValidUntil: addDays(T, 200), enabled: true, lat: -17.338, lng: -66.215 },
    { code: 'P-017', name: 'Productor P-017', zone: 'Tiquipaya', docsValidUntil: addDays(T, 90), enabled: true, lat: -17.329, lng: -66.226 },
    { code: 'P-021', name: 'Productor P-021', zone: 'Sacaba', docsValidUntil: addDays(T, 5), enabled: true, lat: -17.402, lng: -66.040 },
    { code: 'P-030', name: 'Productor P-030', zone: 'Sacaba', docsValidUntil: addDays(T, -10), enabled: false, lat: -17.410, lng: -66.031 },
  ].map((p, i) => ({ id: i + 1, ...p, ci: encrypt(String(4100000 + i * 7311)), bank: encrypt(`BNB 1000${200 + i * 37}-${i}`) }));

  // Historial de 30 días con resultado de calidad (alimenta la calificación de cada productor).
  const quality = { 1: 0.8, 2: 1, 3: 0.92, 4: 0.96 };
  const r = rng(7);
  const collections = []; let cid = 1;
  for (let d = 30; d >= 1; d--) {
    for (const pid of [1, 2, 3, 4]) {
      const ok = r() < quality[pid] || (pid === 2);
      collections.push({ id: cid, ref: `RC-${addDays(T, -d).replace(/-/g, '').slice(2)}-${pid}`, producerId: pid, date: addDays(T, -d), time: '06:30', liters: Math.round(250 + r() * 120), tempC: Math.round((3.6 + r() * 1.8) * 10) / 10, state: 'closed', quality: ok ? 'released' : 'rejected', lotName: null, history: true });
      cid++;
    }
  }
  const today_ = (pid, time) => ({ id: cid++, ref: `RC-${T.replace(/-/g, '').slice(2)}-${pid}`, producerId: pid, date: T, time, liters: null, tempC: null, state: 'scheduled', quality: null, lotName: null });
  collections.push(today_(2, '06:10'), today_(4, '06:35'), today_(1, '07:05'), today_(3, '07:40'));

  // Historial de demanda diaria (unidades) de 56 días por producto y ruta, con patrón semanal.
  const week = [0.75, 0.9, 0.95, 1.0, 1.1, 1.15, 1.05]; // domingo..sábado
  const demand = []; const r2 = rng(11);
  for (let d = 56; d >= 1; d--) {
    const date = addDays(T, -d), wd = new Date(date + 'T12:00:00Z').getUTCDay();
    for (const [productId, base] of [[2, 150], [3, 40]]) {
      for (const [routeId, share] of [[1, 0.6], [2, 0.4]]) {
        demand.push({ date, productId, routeId, qty: Math.max(0, Math.round(base * share * week[wd] * (0.92 + r2() * 0.16))) });
      }
    }
  }

  return {
    seq: { producer: producers.length + 1, collection: cid, plan: 1, supply: 5, trip: 1, reading: 1, recall: 1, user: users.length + 1, alert: 1 },
    users, producers, collections, demand,
    supplies: [
      { id: 1, name: 'Envase de yogur 1 L', uom: 'u', stock: 900, dailyUse: 160, leadDays: 5, safety: 200, orderQty: 3000, pendingOrder: false },
      { id: 2, name: 'Envase de queso 500 g', uom: 'u', stock: 600, dailyUse: 40, leadDays: 5, safety: 60, orderQty: 800, pendingOrder: false },
      { id: 3, name: 'Cultivo láctico', uom: 'kg', stock: 18, dailyUse: 1.2, leadDays: 10, safety: 3, orderQty: 20, pendingOrder: false },
      { id: 4, name: 'Etiquetas de lote', uom: 'u', stock: 6000, dailyUse: 220, leadDays: 7, safety: 500, orderQty: 10000, pendingOrder: false },
    ],
    vehicles: [{ id: 1, plate: '2345-KTR', capacity: 400, driver: 'transportista' }, { id: 2, plate: '4410-PLD', capacity: 300, driver: 'transportista' }],
    plant: { lat: -17.3895, lng: -66.1568, name: 'Planta NutriAndes' },
    locations: { 1: { lat: -17.3781, lng: -66.1612 }, 2: { lat: -17.3932, lng: -66.1489 }, 3: { lat: -17.4171, lng: -66.1455 }, 4: { lat: -17.3990, lng: -66.2785 }, 5: { lat: -17.4302, lng: -66.1600 } },
    plans: [], trips: [], readings: [], recalls: [], audit: [], outbox: [], erpEvents: [],
    settings: { milkTempMax: 6, coldMin: 2, coldMax: 6, coldToleranceMin: 15, horizonDays: 4, safety: { 2: 90, 3: 20 }, releaseRate: 0.95, docsWarnDays: 7, basePrice: 4.2 },
  };
}

module.exports = { seed, DEMO_PASSWORD };
