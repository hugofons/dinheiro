import { hojeISO, somarMeses, type Mes } from './datas';
import type { Acerto, Conta, Movimento } from './tipos';

/** Quanto um movimento muda o saldo de uma conta (em cêntimos). */
export function efeito(m: Movimento, contaId: string): number {
  if (m.tipo === 'transferencia') {
    if (m.contaId === contaId) return -m.valorCent;
    if (m.contaDestinoId === contaId) return m.valorCent;
    return 0;
  }
  if (m.contaId !== contaId) return 0;
  return m.tipo === 'despesa' ? -m.valorCent : m.valorCent;
}

/** O movimento foi feito depois do acerto (data posterior, ou mesmo dia e registado depois)? */
function depoisDe(m: Movimento, a: Acerto): boolean {
  return m.data > a.data || (m.data === a.data && m.criadoEm > a.criadoEm);
}

const ordemAcerto = (x: Acerto, y: Acerto) => (x.data === y.data ? x.criadoEm - y.criadoEm : x.data < y.data ? -1 : 1);

/** Saldo de uma conta no fim do dia `dia` ('AAAA-MM-DD'). */
export function saldoNoFimDe(contaId: string, movs: Movimento[], acertos: Acerto[], dia: string): number {
  const daConta = acertos.filter((a) => a.contaId === contaId).sort(ordemAcerto);
  const antes = daConta.filter((a) => a.data <= dia);
  const ref = antes[antes.length - 1];
  let soma = 0;
  if (ref) {
    for (const m of movs) if (m.data <= dia && depoisDe(m, ref)) soma += efeito(m, contaId);
    return ref.saldoCent + soma;
  }
  const seguinte = daConta[0];
  if (seguinte) {
    for (const m of movs) if (m.data > dia && !depoisDe(m, seguinte)) soma += efeito(m, contaId);
    return seguinte.saldoCent - soma;
  }
  for (const m of movs) if (m.data <= dia) soma += efeito(m, contaId);
  return soma;
}

/** Saldo de uma conta no fim do dia `dia` (por defeito hoje): movimentos com data futura ainda não contam. */
export function saldoConta(contaId: string, movs: Movimento[], acertos: Acerto[], dia = hojeISO()): number {
  return saldoNoFimDe(contaId, movs, acertos, dia);
}

export type Patrimonio = { total: number; porConta: Record<string, number> };

function patrimonioEm(contas: Conta[], movs: Movimento[], acertos: Acerto[], dia: string): Patrimonio {
  const porConta: Record<string, number> = {};
  let total = 0;
  for (const c of contas) {
    const s = saldoNoFimDe(c.id, movs, acertos, dia);
    porConta[c.id] = s;
    total += s;
  }
  return { total, porConta };
}

export function totalContas(contas: Conta[], movs: Movimento[], acertos: Acerto[], dia = hojeISO()): Patrimonio {
  return patrimonioEm(contas, movs, acertos, dia);
}

function ultimoDia(m: Mes): string {
  const dias = new Date(m.ano, m.mes, 0).getDate();
  return `${m.ano}-${String(m.mes).padStart(2, '0')}-${dias}`;
}

/** Total das contas no fim de cada um dos `n` meses até `ate` (do mais antigo ao mais recente). */
export function seriePatrimonio(contas: Conta[], movs: Movimento[], acertos: Acerto[], ate: Mes, n = 12): (Patrimonio & { mes: Mes })[] {
  const serie: (Patrimonio & { mes: Mes })[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const mes = somarMeses(ate, -i);
    serie.push({ mes, ...patrimonioEm(contas, movs, acertos, ultimoDia(mes)) });
  }
  return serie;
}

export type PorExplicar = { acertoId: string; contaId: string; data: string; desde: string; valorCent: number };

/**
 * Dinheiro que entrou (+) ou saiu (−) entre dois acertos da mesma conta sem estar registado.
 * Vários acertos no mesmo dia valem como um só (o último). O primeiro acerto é o saldo inicial: não há o que explicar.
 */
export function porExplicar(contas: Conta[], movs: Movimento[], acertos: Acerto[]): PorExplicar[] {
  const lista: PorExplicar[] = [];
  for (const c of contas) {
    if (c.tipo === 'investimento') continue; // subidas e descidas não são gastos nem receitas
    const dias: { ultimo: Acerto; ignorado: number }[] = [];
    for (const a of acertos.filter((x) => x.contaId === c.id).sort(ordemAcerto)) {
      const d = dias[dias.length - 1];
      if (d && d.ultimo.data === a.data) {
        d.ultimo = a;
        d.ignorado += a.ignoradoCent ?? 0;
      } else dias.push({ ultimo: a, ignorado: a.ignoradoCent ?? 0 });
    }
    for (let i = 1; i < dias.length; i++) {
      const { ultimo, ignorado } = dias[i];
      const anterior = dias[i - 1].ultimo;
      let falta = ultimo.saldoCent - anterior.saldoCent;
      for (const m of movs) if (depoisDe(m, anterior) && !depoisDe(m, ultimo)) falta -= efeito(m, c.id);
      if (Math.sign(ignorado) === Math.sign(falta)) falta = Math.abs(falta) <= Math.abs(ignorado) ? 0 : falta - ignorado;
      if (falta !== 0) lista.push({ acertoId: ultimo.id, contaId: c.id, data: ultimo.data, desde: anterior.data, valorCent: falta });
    }
  }
  return lista.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0));
}

/** Acertos feitos nesse dia em alguma destas contas. */
export function acertosDoDia(acertos: Acerto[], contaIds: (string | undefined)[], data: string): Acerto[] {
  return acertos.filter((a) => a.data === data && contaIds.includes(a.contaId));
}

/**
 * `criadoEm` a guardar num movimento, conforme o saldo acertado nesse dia já o incluía (fica antes do acerto) ou não (fica depois).
 */
export function momentoRegisto(doDia: Acerto[], incluido: boolean, base: number, agora = Date.now()): number {
  if (doDia.length === 0) return base;
  const momentos = doDia.map((a) => a.criadoEm);
  if (incluido) return Math.min(base, Math.min(...momentos) - 1);
  const ultimo = Math.max(...momentos);
  return base > ultimo ? base : Math.max(agora, ultimo + 1);
}
