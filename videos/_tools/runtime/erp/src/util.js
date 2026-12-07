const DAY = 86400000;
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * DAY).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / DAY);
const round2 = (n) => Math.round(n * 100) / 100;

class UserError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }

module.exports = { today, addDays, diffDays, round2, UserError };
