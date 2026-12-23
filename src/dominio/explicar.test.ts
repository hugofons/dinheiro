import { describe, expect, it } from 'vitest';
import { acertosDoDia, momentoRegisto, porExplicar, saldoConta } from './contas';
import type { Acerto, Conta, Movimento } from './tipos';

const conta = (id: string, tipo: Conta['tipo'] = 'ordem'): Conta => ({ id, nome: id, tipo, cor: '#ffffff', arquivada: false, ordem: 0 });
const ac = (contaId: string, data: string, saldoCent: number, criadoEm: number, ignoradoCent?: number): Acerto => ({ id: `${contaId}${criadoEm}`, contaId, data, saldoCent, criadoEm, ignoradoCent });
const mv = (data: string, valorCent: number, criadoEm: number, extra: Partial<Movimento> = {}): Movimento => ({
  id: `m${criadoEm}`, data, tipo: 'despesa', valorCent, categoriaId: 'c', contaId: 'a', nota: '', criadoEm, ...extra,
});
const valores = (movs: Movimento[], acertos: Acerto[], contas = [conta('a')]) => porExplicar(contas, movs, acertos).map((p) => p.valorCent);
const base = [ac('a', '2026-12-01', 10000, 100), ac('a', '2026-12-20', 5000, 200)];

describe('porExplicar', () => {
  it('o primeiro acerto é o saldo inicial', () => expect(valores([], [base[0]])).toEqual([]));
  it('mostra o que falta e reduz-se com um gasto antigo registado depois', () => {
    expect(valores([mv('2026-12-05', 2000, 150)], base)).toEqual([-3000]);
    expect(valores([mv('2026-12-05', 2000, 150), mv('2026-12-10', 3000, 999)], base)).toEqual([]);
  });
  it('movimentos depois do acerto não contam', () => expect(valores([mv('2026-12-21', 5000, 300)], base)).toEqual([-5000]));
  it('uma correção no mesmo dia não cria diferenças', () => {
    expect(valores([], [base[0], ac('a', '2026-12-20', 500, 200), ac('a', '2026-12-20', 10000, 210)])).toEqual([]);
  });
  it('ignorar esconde, mas uma diferença maior volta a aparecer', () => {
    expect(valores([], [base[0], ac('a', '2026-12-20', 5000, 200, -5000)])).toEqual([]);
    expect(valores([], [base[0], ac('a', '2026-12-20', 5000, 200, -5000), ac('a', '2026-12-20', 4000, 300)])).toEqual([-1000]);
  });
  it('explicar depois de ignorar não inverte a diferença', () => {
    expect(valores([mv('2026-12-10', 5000, 999)], [base[0], ac('a', '2026-12-20', 5000, 200, -5000)])).toEqual([]);
  });
  it('uma transferência explica as duas contas', () => {
    const acertos = [...base, ac('b', '2026-12-01', 0, 100), ac('b', '2026-12-20', 5000, 200)];
    const t = mv('2026-12-15', 5000, 999, { tipo: 'transferencia', categoriaId: '', contaDestinoId: 'b' });
    expect(valores([], acertos, [conta('a'), conta('b')]).sort()).toEqual([-5000, 5000]);
    expect(valores([t], acertos, [conta('a'), conta('b')])).toEqual([]);
  });
  it('investimentos ficam de fora', () => expect(valores([], base, [conta('a', 'investimento')])).toEqual([]));
});

describe('momentoRegisto', () => {
  const dia = acertosDoDia(base, ['a'], '2026-12-20');
  it('sem acerto nesse dia não muda nada', () => expect(momentoRegisto([], true, 500, 900)).toBe(500));
  it('já incluído: o saldo não muda e a diferença desce', () => {
    const m = mv('2026-12-20', 1500, momentoRegisto(dia, true, 900, 900));
    expect(saldoConta('a', [m], base, '2026-12-20')).toBe(5000);
    expect(valores([m], base)).toEqual([-3500]);
  });
  it('não incluído: desconta do saldo, mesmo que antes estivesse incluído', () => {
    const m = mv('2026-12-20', 1500, momentoRegisto(dia, false, 150, 900));
    expect(saldoConta('a', [m], base, '2026-12-20')).toBe(3500);
  });
});
