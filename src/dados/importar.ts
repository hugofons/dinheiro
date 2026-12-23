import { lerCopia } from '../dominio/copia';
import { lerCsv } from '../dominio/csv';
import { PALETA, type Acerto, type Categoria, type Conta, type Fixo, type Movimento } from '../dominio/tipos';
import { contaPorDefeito, db, novoId } from './db';

export type ResultadoImportar = { importados: number; existentes: number; invalidos: number } | { erro: 'cabecalho' };

export async function importarCsv(texto: string): Promise<ResultadoImportar> {
  const r = lerCsv(texto);
  if ('erro' in r) return r;
  const contaDefeito = r.linhas.some((l) => !l.conta) ? await contaPorDefeito() : '';

  return db.transaction('rw', [db.categorias, db.movimentos, db.contas, db.acertos], async () => {
    const cats = await db.categorias.toArray();
    const chaveCat = (nome: string, tipo: string) => `${tipo}|${nome.toLowerCase()}`;
    const catPorNome = new Map(cats.map((c) => [chaveCat(c.nome, c.tipo), c.id]));
    let ordemCat = cats.length;
    const novasCats: Categoria[] = [];

    const contas = await db.contas.toArray();
    const contaPorNome = new Map(contas.map((c) => [c.nome.toLowerCase(), c.id]));
    let ordemConta = contas.length;
    const novasContas: Conta[] = [];
    const conta = (nome: string) => {
      if (!nome) return contaDefeito;
      let id = contaPorNome.get(nome.toLowerCase());
      if (!id) {
        id = novoId();
        novasContas.push({ id, nome, tipo: 'ordem', cor: PALETA[ordemConta % PALETA.length], arquivada: false, ordem: ordemConta++ });
        contaPorNome.set(nome.toLowerCase(), id);
      }
      return id;
    };

    const ids = r.linhas.map((l) => l.id).filter((x): x is string => !!x);
    const jaExistem = new Set([
      ...(await db.movimentos.bulkGet(ids)).filter(Boolean).map((m) => m!.id),
      ...(await db.acertos.bulkGet(ids)).filter(Boolean).map((a) => a!.id),
    ]);

    const novos: Movimento[] = [];
    const novosAcertos: Acerto[] = [];
    const vistos = new Set<string>();
    let existentes = 0;
    const agora = Date.now();
    r.linhas.forEach((l, i) => {
      if (l.id && (jaExistem.has(l.id) || vistos.has(l.id))) { existentes++; return; }
      const id = l.id ?? novoId();
      vistos.add(id);
      const criadoEm = agora + i;
      if (l.tipo === 'acerto') {
        novosAcertos.push({ id, contaId: conta(l.conta), data: l.data, saldoCent: l.valorCent, criadoEm });
        return;
      }
      if (l.tipo === 'transferencia') {
        novos.push({ id, tipo: l.tipo, valorCent: l.valorCent, categoriaId: '', contaId: conta(l.conta), contaDestinoId: conta(l.contaDestino), data: l.data, nota: l.nota, criadoEm });
        return;
      }
      let catId = catPorNome.get(chaveCat(l.categoria, l.tipo));
      if (!catId) {
        catId = novoId();
        novasCats.push({ id: catId, nome: l.categoria, tipo: l.tipo, cor: PALETA[ordemCat % PALETA.length], escondida: false, ordem: ordemCat++ });
        catPorNome.set(chaveCat(l.categoria, l.tipo), catId);
      }
      novos.push({ id, tipo: l.tipo, valorCent: l.valorCent, categoriaId: catId, contaId: conta(l.conta), data: l.data, nota: l.nota, criadoEm });
    });

    await db.categorias.bulkAdd(novasCats);
    await db.contas.bulkAdd(novasContas);
    await db.movimentos.bulkAdd(novos);
    await db.acertos.bulkAdd(novosAcertos);
    return { importados: novos.length + novosAcertos.length, existentes, invalidos: r.invalidas };
  });
}

export type ResultadoRepor = { importados: number; existentes: number; invalidos: number } | { erro: 'formato' | 'versao' };

/**
 * Repõe uma cópia completa. Numa app ainda sem uso, fica igual à cópia.
 * Se já houver dados, junta o que falta e não altera o que existe (contas e categorias com o mesmo nome são a mesma).
 */
export async function reporCopia(texto: string): Promise<ResultadoRepor> {
  const c = lerCopia(texto);
  if ('erro' in c) return c;
  return db.transaction('rw', [db.categorias, db.movimentos, db.contas, db.acertos, db.fixos], async () => {
    const usada = (await db.movimentos.count()) + (await db.acertos.count()) + (await db.fixos.count()) > 0 || (await db.contas.count()) > 1;
    if (!usada && c.contas.length > 0) {
      await db.contas.clear();
      await db.categorias.clear();
    }

    const juntar = async <T extends { id: string; nome: string; ordem: number }>(atuais: T[], novos: T[], chave: (x: T) => string, gravar: (xs: T[]) => Promise<unknown>) => {
      const porId = new Set(atuais.map((x) => x.id));
      const porNome = new Map(atuais.map((x) => [chave(x), x.id]));
      const destino = new Map<string, string>();
      const aGravar: T[] = [];
      for (const n of [...novos].sort((a, b) => a.ordem - b.ordem)) {
        const igual = porId.has(n.id) ? n.id : porNome.get(chave(n));
        destino.set(n.id, igual ?? n.id);
        if (!igual) aGravar.push({ ...n, ordem: atuais.length + aGravar.length });
      }
      await gravar(aGravar);
      return destino;
    };
    const conta = await juntar(await db.contas.toArray(), c.contas, (x) => x.nome.toLowerCase(), (xs) => db.contas.bulkAdd(xs));
    const categoria = await juntar(await db.categorias.toArray(), c.categorias, (x) => `${x.tipo}|${x.nome.toLowerCase()}`, (xs) => db.categorias.bulkAdd(xs));

    const ligar = <T extends Movimento | Fixo>(m: T): T => {
      const r = { ...m, contaId: conta.get(m.contaId)!, categoriaId: m.tipo === 'transferencia' ? '' : categoria.get(m.categoriaId)! };
      if (m.tipo === 'transferencia') r.contaDestinoId = conta.get(m.contaDestinoId!)!;
      else delete r.contaDestinoId;
      return r;
    };
    let importados = 0;
    let existentes = 0;
    const soNovos = <T extends { id: string }>(ids: string[], lista: T[]) => {
      const vistos = new Set(ids);
      return lista.filter((x) => {
        if (vistos.has(x.id)) { existentes++; return false; }
        vistos.add(x.id);
        importados++;
        return true;
      });
    };
    await db.movimentos.bulkAdd(soNovos(await db.movimentos.toCollection().primaryKeys(), c.movimentos.map(ligar)));
    await db.acertos.bulkAdd(soNovos(await db.acertos.toCollection().primaryKeys(), c.acertos.map((a) => ({ ...a, contaId: conta.get(a.contaId)! }))));
    await db.fixos.bulkAdd(soNovos(await db.fixos.toCollection().primaryKeys(), c.fixos.map(ligar)));
    return { importados, existentes, invalidos: c.invalidos };
  });
}
