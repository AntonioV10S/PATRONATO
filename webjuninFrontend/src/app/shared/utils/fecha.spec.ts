import { fechaLocalISO } from './fecha';

describe('fechaLocalISO', () => {
  it('usa la fecha LOCAL, no la UTC', () => {
    // 23:30 hora local: con toISOString() ya sería el día siguiente en UTC-5.
    expect(fechaLocalISO(new Date(2026, 9, 1, 23, 30))).toBe('2026-10-01');
  });

  it('rellena mes y día con cero', () => {
    expect(fechaLocalISO(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
