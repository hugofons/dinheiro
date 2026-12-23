import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { gerarCopia } from '../dominio/copia';
import { apagarMovimento, atualizarSaldos, db, garantirDadosIniciais, guardarCategoria, guardarComRepeticao, guardarConta, guardarFixo, guardarMovimento, ignorarDiferenca, lancarFixos } from './db';
import { reporCopia } from './importar';

const limpar = async () => {
  db.close();
  await Dexie.delete('dinheiro');
  await db.open();
};
beforeEach(limpar);

const tudo = async () => ({
  contas: await db.contas.toArray(), categorias: await db.categorias.toArray(), movimentos: await db.movimentos.toArray(),
  acertos: await db.acertos.toArray(), fixos: await db.fixos.toArray(),
});
const fixo = (contaId: string, dia: number) => ({ tipo: 'despesa' as const, valorCent: 50000, categoriaId: 'c', contaId, nota: 'Renda', dia, ativo: true });

describe('cópia completa', () => {
  async function encher() {
    await garantirDadosIniciais();
    const [principal] = await db.contas.toArray();
    const [cat] = await db.categorias.toArray();
    await guardarCategoria({ ...cat, cor: '#123456', escondida: true });
    const poup = await guardarConta({ nome: 'Poupança', tipo: 'poupanca', cor: '#abcdef', arquivada: true });
    await guardarConta({ nome: 'Vazia', tipo: 'dinheiro', cor: '#111111', arquivada: false });
    await guardarMovimento({ tipo: 'despesa', valorCent: 100, categoriaId: cat.id, contaId: principal.id, data: '2026-12-01', nota: 'a;"b"' });
    await guardarMovimento({ tipo: 'transferencia', valorCent: 200, categoriaId: '', contaId: principal.id, contaDestinoId: poup, data: '2026-12-02', nota: '' });
    await atualizarSaldos([{ contaId: principal.id, saldoCent: -500 }], '2026-12-03');
    await ignorarDiferenca((await db.acertos.toArray())[0].id, -200);
    await guardarFixo({ ...fixo(principal.id, 31), categoriaId: cat.id });
  }

  it('num telemóvel novo fica tudo igual, e repor outra vez não duplica', async () => {
    await encher();
    const antes = await tudo();
    const ficheiro = gerarCopia(antes);
    await limpar();
    await garantirDadosIniciais();
    expect(await reporCopia(ficheiro)).toEqual({ importados: 4, existentes: 0, invalidos: 0 });
    expect(await tudo()).toEqual(antes);
    expect(await reporCopia(ficheiro)).toEqual({ importados: 0, existentes: 4, invalidos: 0 });
    expect(await tudo()).toEqual(antes);
  });

  it('numa app com dados junta por nome e não altera o que existe', async () => {
    await encher();
    const ficheiro = gerarCopia(await tudo());
    await limpar();
    await garantirDadosIniciais();
    const [principal] = await db.contas.toArray();
    const cat = (await db.categorias.toArray())[0];
    await guardarMovimento({ tipo: 'despesa', valorCent: 999, categoriaId: cat.id, contaId: principal.id, data: '2026-12-09', nota: 'local' });
    await reporCopia(ficheiro);
    expect((await db.contas.toArray()).map((c) => c.nome).sort()).toEqual(['Conta principal', 'Poupança', 'Vazia']);
    expect(await db.categorias.count()).toBe(9);
    expect(await db.movimentos.count()).toBe(3);
    const ids = new Set((await db.contas.toArray()).map((c) => c.id));
    expect((await db.movimentos.toArray()).every((m) => ids.has(m.contaId))).toBe(true);
  });

  it('recusa outros ficheiros e versões, sem tocar nos dados', async () => {
    await encher();
    const antes = await tudo();
    expect(await reporCopia('olá')).toEqual({ erro: 'formato' });
    expect(await reporCopia('{"app":"outra"}')).toEqual({ erro: 'formato' });
    expect(await reporCopia(gerarCopia(antes).replace('"versao": 1', '"versao": 2'))).toEqual({ erro: 'versao' });
    expect(await tudo()).toEqual(antes);
  });

  it('conta os registos estragados e importa os outros', async () => {
    await encher();
    const c = await tudo();
    c.movimentos[0] = { ...c.movimentos[0], contaId: 'nao-existe' };
    await limpar();
    expect(await reporCopia(gerarCopia(c))).toEqual({ importados: 3, existentes: 0, invalidos: 1 });
  });
});

describe('fixos', () => {
  it('cria os meses em falta uma só vez e não ressuscita os apagados', async () => {
    const id = await guardarFixo(fixo('a', 31));
    await db.fixos.update(id, { desde: '2026-01-15' });
    expect(await lancarFixos('2026-03-30')).toBe(2);
    expect((await db.movimentos.toArray()).map((m) => m.data).sort()).toEqual(['2026-01-31', '2026-02-28']);
    expect(await lancarFixos('2026-03-30')).toBe(0);
    await apagarMovimento(`fixo:${id}:2026-02`);
    expect(await lancarFixos('2026-03-31')).toBe(1);
    expect(await db.movimentos.count()).toBe(2);
  });

  it('em pausa não cria nada', async () => {
    const id = await guardarFixo({ ...fixo('a', 1), ativo: false });
    await db.fixos.update(id, { desde: '2026-01-01' });
    expect(await lancarFixos('2026-06-01')).toBe(0);
  });

  it('repetir um movimento novo só volta a criá-lo no mês seguinte', async () => {
    const hoje = new Date();
    const data = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-01`;
    await guardarComRepeticao({ tipo: 'despesa', valorCent: 100, categoriaId: 'c', contaId: 'a', data, nota: '' });
    expect(await lancarFixos()).toBe(0);
    expect(await db.movimentos.count()).toBe(1);
    expect((await db.movimentos.toArray())[0].fixoId).toBe((await db.fixos.toArray())[0].id);
  });
});
