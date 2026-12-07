// Datos de demostración de NutriERP, tomados de los escenarios del informe
// de implementación (Hipermaxi, El Prado, lotes YG-2611-A/B, LC-2611-001/002...).
const { today, addDays } = require('./util');

function seed() {
  const T = today();
  const db = {
    seq: { scrap: 1, lot: 9, cert: 4, order: 3, picking: 1, plan: 1, invoice: 5, prod: 1, activity: 1, mail: 1, payment: 1 },
    settings: {
      company: 'NutriAndes S.R.L.',
      currency: 'BOB',
      shelfLifeAlertPct: 70,
      maxOverdueDays: 30,
      podRequired: true,
      invoiceRequiresPod: true,
      reminderIntervalDays: 7,
      lockDate: addDays(T.slice(0, 8) + '01', -1), // RN-07: períodos cerrados hasta fin del mes anterior
      sinGatewayUrl: '',
      ranges: {
        acidityMin: 13, acidityMax: 17,       // °D
        fatMin: 3.0,                          // %
        somaticMax: 400000,                   // células/mL
        tempMax: 6,                           // °C
        coliformsMax: 10,                     // UFC/g
        moldsMax: 100,                        // UFC/g
      },
      workcenter: { name: 'Línea de envasado', costPerHour: 60 },
    },
    products: [
      { id: 1, code: 'LC', name: 'Leche cruda', uom: 'L', shelfLifeDays: 3, requiresQuality: true, profile: 'raw_milk', price: 0, avgCost: 4.2, sellable: false },
      { id: 2, code: 'YG', name: 'Yogur natural 1 L', uom: 'u', shelfLifeDays: 21, requiresQuality: true, profile: 'finished', price: 15, avgCost: 7.1, sellable: true,
        bom: { componentId: 1, qtyPerUnit: 1.05, hoursPerUnit: 0.02, extraCostPerUnit: 0.9 } },
      { id: 3, code: 'QF', name: 'Queso fresco 500 g', uom: 'u', shelfLifeDays: 30, requiresQuality: true, profile: 'finished', price: 28, avgCost: 19.5, sellable: true,
        bom: { componentId: 1, qtyPerUnit: 5, hoursPerUnit: 0.05, extraCostPerUnit: 1.5 } },
    ],
    lots: [
      { id: 1, name: 'LC-2611-000', productId: 1, qty: 3000, reserved: 0, mfgDate: addDays(T, -1), expiryDate: addDays(T, 2), qualityState: 'released', unitCost: 4.2, alertSent: false },
      { id: 2, name: 'LC-2611-001', productId: 1, qty: 2000, reserved: 0, mfgDate: T, expiryDate: addDays(T, 3), qualityState: 'quarantine', unitCost: 4.2, alertSent: false },
      { id: 3, name: 'LC-2611-002', productId: 1, qty: 1500, reserved: 0, mfgDate: T, expiryDate: addDays(T, 3), qualityState: 'quarantine', unitCost: 4.2, alertSent: false },
      { id: 4, name: 'YG-2611-A', productId: 2, qty: 400, reserved: 0, mfgDate: addDays(T, -3), expiryDate: addDays(T, 18), qualityState: 'released', unitCost: 7.1, alertSent: false },
      { id: 5, name: 'YG-2611-B', productId: 2, qty: 200, reserved: 0, mfgDate: addDays(T, -17), expiryDate: addDays(T, 4), qualityState: 'released', unitCost: 7.1, alertSent: false },
      { id: 6, name: 'YG-2611-C', productId: 2, qty: 300, reserved: 0, mfgDate: addDays(T, -1), expiryDate: addDays(T, 20), qualityState: 'quarantine', unitCost: 7.1, alertSent: false },
      { id: 8, name: 'YG-2610-Z', productId: 2, qty: 40, reserved: 0, mfgDate: addDays(T, -25), expiryDate: addDays(T, -4), qualityState: 'released', unitCost: 7.1, alertSent: true },
      { id: 7, name: 'QF-2611-A', productId: 3, qty: 150, reserved: 0, mfgDate: addDays(T, -5), expiryDate: addDays(T, 25), qualityState: 'released', unitCost: 19.5, alertSent: false },
    ],
    certificates: [
      { id: 1, name: 'CL/2026/0001', lotId: 2, date: T, state: 'draft', reason: '', user: 'Analista de Calidad',
        params: { acidity: 15.8, alcohol: 'negativo', fat: 3.3, somatic: 250000, temp: 4 } },
      { id: 2, name: 'CL/2026/0002', lotId: 3, date: T, state: 'draft', reason: '', user: 'Analista de Calidad',
        params: { acidity: 21.5, alcohol: 'positivo', fat: 3.1, somatic: 310000, temp: 5 } },
      { id: 3, name: 'CL/2026/0003', lotId: 6, date: T, state: 'draft', reason: '', user: 'Analista de Calidad',
        params: { coliforms: 45, molds: 30 } },
    ],
    routes: [
      { id: 1, name: 'Cochabamba Norte', driver: 'Juan Mamani', vehicle: 'Camión 2345-KTR' },
      { id: 2, name: 'Cochabamba Sur', driver: 'Luis Quispe', vehicle: 'Camión 4410-PLD' },
    ],
    partners: [
      { id: 1, name: 'Supermercados Hipermaxi S.A.', nit: '1023456027', channel: 'Supermercado', routeId: 1, salesperson: 'Carlos Rojas', creditCheck: true, creditLimit: 20000, maxOverdueDays: null, paymentTermDays: 30, email: 'compras@hipermaxi.example' },
      { id: 2, name: 'Restaurante El Prado', nit: '4567890013', channel: 'HORECA', routeId: 1, salesperson: 'Carlos Rojas', creditCheck: true, creditLimit: 3000, maxOverdueDays: null, paymentTermDays: 15, email: 'elprado@example.com' },
      { id: 3, name: 'Tienda Doña Rosa', nit: '5544332', channel: 'Tienda de barrio', routeId: 2, salesperson: 'Ana Vargas', creditCheck: true, creditLimit: 10000, maxOverdueDays: null, paymentTermDays: 30, email: 'rosa@example.com' },
      { id: 4, name: 'Distribuidora Quillacollo S.R.L.', nit: '3011223014', channel: 'Mayorista', routeId: 2, salesperson: 'Ana Vargas', creditCheck: true, creditLimit: 8000, maxOverdueDays: null, paymentTermDays: 30, email: 'quillacollo@example.com' },
      { id: 5, name: 'Kiosco San Martín', nit: '7788990', channel: 'Tienda de barrio', routeId: 2, salesperson: 'Ana Vargas', creditCheck: true, creditLimit: 0, maxOverdueDays: null, paymentTermDays: 0, email: '' },
    ],
    orders: [
      { id: 1, name: 'S00001', partnerId: 1, date: T, state: 'draft', lines: [{ productId: 2, qty: 120, price: 15 }, { productId: 3, qty: 40, price: 28 }], creditBlockReason: '', creditOverride: null, pickingIds: [], invoiceIds: [] },
      { id: 2, name: 'S00002', partnerId: 2, date: T, state: 'draft', lines: [{ productId: 2, qty: 30, price: 15 }], creditBlockReason: '', creditOverride: null, pickingIds: [], invoiceIds: [] },
    ],
    pickings: [],
    plans: [],
    invoices: [
      mkInv(1, 'FAC/2026/0001', 1, addDays(T, -100), addDays(T, -70), 9800),
      mkInv(2, 'FAC/2026/0002', 1, addDays(T, -10), addDays(T, 20), 3400),
      mkInv(3, 'FAC/2026/0003', 3, addDays(T, -75), addDays(T, -45), 2600),
      mkInv(4, 'FAC/2026/0004', 4, addDays(T, -45), addDays(T, -15), 3540),
    ],
    payments: [],
    scraps: [],
    productions: [],
    activities: [],
    mailQueue: [],
    log: [],
  };
  return db;
}

function mkInv(id, name, partnerId, date, dueDate, total) {
  return {
    id, name, partnerId, orderId: null, date, dueDate, state: 'posted',
    lines: [{ description: 'Saldo inicial de cartera', productId: null, qty: 1, price: total }],
    total, residual: total, entry: null,
    sin: { state: 'none', cuf: '', message: 'Factura histórica (carga inicial)' },
    lastReminder: null,
  };
}

module.exports = { seed };
