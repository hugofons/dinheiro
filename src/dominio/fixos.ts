import { compararMeses, diaNoMes, mesDe, somarMeses } from './datas';
import type { Fixo } from './tipos';

export const mesDoFixo = (data: string) => data.slice(0, 7);

/** Próxima data em que o fixo entra: a primeira a partir de `desde`, num mês ainda não tratado. */
export function proximaData(f: Pick<Fixo, 'dia' | 'desde' | 'ultimoMes'>): string {
  let mes = mesDe(f.desde);
  if (f.ultimoMes) {
    const seguinte = somarMeses(mesDe(f.ultimoMes), 1);
    if (compararMeses(seguinte, mes) > 0) mes = seguinte;
  }
  const data = diaNoMes(mes, f.dia);
  return data >= f.desde ? data : diaNoMes(somarMeses(mes, 1), f.dia);
}

/** O mesmo, para o que ainda está a ser escrito no formulário (ainda sem histórico, ou com o dia mudado). */
export function previsao(dia: number, hoje: string, ultimoMes = ''): string {
  return proximaData({ dia, desde: hoje, ultimoMes });
}

