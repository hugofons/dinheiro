import { NOTA_MAX, type Acerto, type Categoria, type Conta, type Fixo, type Movimento } from './tipos';

/** Tudo o que a app guarda, sem perdas. */
export type Copia = { contas: Conta[]; categorias: Categoria[]; movimentos: Movimento[]; acertos: Acerto[]; fixos: Fixo[] };

const APP = 'mealheiro';
const VERSAO = 1;

export function gerarCopia(c: Copia, agora = new Date()): string {
  return JSON.stringify({ app: APP, versao: VERSAO, criadaEm: agora.toISOString(), ...c }, null, 1);
}

const texto = (v: unknown): v is string => typeof v === 'string';
const id = (v: unknown): v is string => texto(v) && v !== '';
const inteiro = (v: unknown): v is number => Number.isSafeInteger(v);
const data = (v: unknown) => texto(v) && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v);
const cor = (v: unknown) => texto(v) && /^#[0-9a-f]{6}$/i.test(v);
const umDe = (...xs: string[]) => (v: unknown) => texto(v) && xs.includes(v);
const tipoCategoria = umDe('despesa', 'receita');
const tipoMovimento = umDe('despesa', 'receita', 'transferencia');
const tipoConta = umDe('ordem', 'poupanca', 'dinheiro', 'cartao', 'investimento');

/** Lê uma cópia. Os registos estragados, ou que apontam para contas e categorias que não vêm na cópia, ficam de fora e são contados. */
export function lerCopia(ficheiro: string): (Copia & { invalidos: number }) | { erro: 'formato' | 'versao' } {
  let j: any;
  try {
    j = JSON.parse(ficheiro.replace(/^\uFEFF/, ''));
  } catch {
    return { erro: 'formato' };
  }
  const listas = ['contas', 'categorias', 'movimentos', 'acertos', 'fixos'] as const;
  if (j?.app !== APP || listas.some((l) => !Array.isArray(j[l]))) return { erro: 'formato' };
  if (j.versao !== VERSAO) return { erro: 'versao' };

  let invalidos = 0;
  const validos = <T>(lista: any[], ok: (x: any) => unknown): T[] =>
    lista.filter((x) => {
      const bom = !!x && typeof x === 'object' && !!ok(x);
      if (!bom) invalidos++;
      return bom;
    });

  const contas = validos<Conta>(j.contas, (c) => id(c.id) && id(c.nome) && tipoConta(c.tipo) && cor(c.cor) && typeof c.arquivada === 'boolean' && inteiro(c.ordem));
  const categorias = validos<Categoria>(j.categorias, (c) => id(c.id) && id(c.nome) && tipoCategoria(c.tipo) && cor(c.cor) && typeof c.escondida === 'boolean' && inteiro(c.ordem));
  const temConta = new Set(contas.map((c) => c.id));
  const temCategoria = new Set(categorias.map((c) => c.id));
  const comum = (m: any) =>
    id(m.id) && tipoMovimento(m.tipo) && inteiro(m.valorCent) && m.valorCent > 0 && texto(m.nota) && m.nota.length <= NOTA_MAX && temConta.has(m.contaId) &&
    (m.tipo === 'transferencia' ? temConta.has(m.contaDestinoId) && m.contaDestinoId !== m.contaId : temCategoria.has(m.categoriaId));
  const movimentos = validos<Movimento>(j.movimentos, (m) => comum(m) && data(m.data) && inteiro(m.criadoEm));
  const acertos = validos<Acerto>(j.acertos, (a) => id(a.id) && temConta.has(a.contaId) && data(a.data) && inteiro(a.saldoCent) && inteiro(a.criadoEm) && (a.ignoradoCent === undefined || inteiro(a.ignoradoCent)));
  const fixos = validos<Fixo>(j.fixos, (f) =>
    comum(f) && inteiro(f.dia) && f.dia >= 1 && f.dia <= 31 && typeof f.ativo === 'boolean' && data(f.desde) && (f.ultimoMes === '' || data(`${f.ultimoMes}-01`)));
  return { contas, categorias, movimentos, acertos, fixos, invalidos };
}
