import { describe, expect, it } from 'vitest';
import { previsao, proximaData } from './fixos';

describe('proximaData', () => {
  it('neste mês se o dia ainda não passou (hoje incluído), senão no seguinte', () => {
    expect(previsao(25, '2026-12-23')).toBe('2026-12-25');
    expect(previsao(23, '2026-12-23')).toBe('2026-12-23');
    expect(previsao(1, '2026-12-23')).toBe('2027-01-01');
  });
  it('não repete um mês já tratado', () => {
    expect(proximaData({ dia: 25, desde: '2026-12-01', ultimoMes: '2026-12' })).toBe('2027-01-25');
  });
  it('dia 31 passa para o último dia do mês e volta a 31 a seguir', () => {
    expect(previsao(31, '2027-02-10')).toBe('2027-02-28');
    expect(proximaData({ dia: 31, desde: '2027-01-01', ultimoMes: '2027-02' })).toBe('2027-03-31');
  });
});
