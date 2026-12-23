import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'preact/hooks';
import { fecharComAnimacao, Folha } from '../componentes/Folha';
import { entregarFicheiro, nativo } from '../nativo';
import { gravarConfig, guardarCategoria, lancarFixos, lerConfig } from '../dados/db';
import { importarCsv, reporCopia } from '../dados/importar';
import { gerarCopia } from '../dominio/copia';
import { gerarCsv } from '../dominio/csv';
import { hojeISO, isoParaPt } from '../dominio/datas';
import { NOMES_CORES, PALETA, type Acerto, type Categoria, type Conta, type Fixo, type Movimento, type Tipo } from '../dominio/tipos';
import { Fixos } from './Fixos';

type Props = { movimentos: Movimento[]; categorias: Categoria[]; contas: Conta[]; acertos: Acerto[]; fixos: Fixo[] };

type Edicao = { id?: string; nome: string; tipo: Tipo; cor: string; escondida: boolean };

export function Definicoes({ movimentos, categorias, contas, acertos, fixos }: Props) {
  const ultima = useLiveQuery(() => lerConfig<number>('ultimaExportacao'), [], undefined);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erroNome, setErroNome] = useState('');
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const ficheiro = useRef<HTMLInputElement>(null);

  async function exportar(completa: boolean) {
    try {
      const feito = completa
        ? await entregarFicheiro(`mealheiro-${hojeISO()}.json`, gerarCopia({ contas, categorias, movimentos, acertos, fixos }), 'application/json')
        : await entregarFicheiro(`mealheiro-${hojeISO()}.csv`, gerarCsv(movimentos, categorias, contas, acertos), 'text/csv');
      if (!feito) return; // cancelou a partilha
      if (!completa) { setMensagem({ texto: 'Ficheiro para Excel criado.' }); return; }
      await gravarConfig('ultimaExportacao', Date.now());
      setMensagem({ texto: `Cópia criada, com ${movimentos.length} movimentos e ${contas.length} ${contas.length === 1 ? 'conta' : 'contas'}. Guarda o ficheiro fora do telemóvel.` });
    } catch {
      setMensagem({ texto: 'Não foi possível criar o ficheiro. Tenta outra vez.', erro: true });
    }
  }

  async function importar(f: File) {
    try {
      const texto = await f.text();
      const r = /^\uFEFF?\s*\{/.test(texto) ? await reporCopia(texto) : await importarCsv(texto);
      if ('erro' in r) setMensagem({ texto: r.erro === 'versao' ? 'Esta cópia é de uma versão mais recente da app.' : 'Este ficheiro não parece ser uma cópia da app.', erro: true });
      else setMensagem({ texto: `${r.importados} importados, ${r.existentes} já existiam, ${r.invalidos} inválidos.` });
      if (!('erro' in r)) await lancarFixos();
    } catch {
      setMensagem({ texto: 'Não foi possível importar. Tenta outra vez.', erro: true });
    }
    if (ficheiro.current) ficheiro.current.value = '';
  }

  async function guardarEdicao(e: Event) {
    e.preventDefault();
    if (!edicao) return;
    const nome = edicao.nome.trim();
    if (!nome) { setErroNome('Escreve um nome'); return; }
    if (categorias.some((c) => c.id !== edicao.id && c.tipo === edicao.tipo && c.nome.toLowerCase() === nome.toLowerCase())) {
      setErroNome('Já existe uma categoria com este nome');
      return;
    }
    try {
      await guardarCategoria({ ...edicao, nome });
      fecharComAnimacao(document.querySelector('.folha'), () => setEdicao(null));
    } catch {
      setErroNome('Não foi possível guardar. Tenta outra vez.');
    }
  }

  const abrirEdicao = (e: Edicao) => { setErroNome(''); setEdicao(e); };

  return (
    <>
      <header class="cabecalho-simples"><h1>Definições</h1></header>

      <Fixos fixos={fixos} categorias={categorias} contas={contas} />

      {(['despesa', 'receita'] as const).map((tipo) => (
        <section class="cartao" key={tipo}>
          <div class="cartao-topo">
            <h2>{tipo === 'despesa' ? 'Categorias de despesa' : 'Categorias de receita'}</h2>
            <button class="btn-texto" onClick={() => abrirEdicao({ nome: '', tipo, cor: PALETA[categorias.length % PALETA.length], escondida: false })}>+ Nova</button>
          </div>
          <ul class="lista-cats">
            {categorias.filter((c) => c.tipo === tipo).map((c) => (
              <li key={c.id} class={c.escondida ? 'escondida' : ''}>
                <button class="linha-cat-btn" onClick={() => abrirEdicao({ id: c.id, nome: c.nome, tipo: c.tipo, cor: c.cor, escondida: c.escondida })}>
                  <span class="bolinha" style={{ background: c.cor, "--cor": c.cor }} />
                  <span>{c.nome}</span>
                  {c.escondida && <small>escondida</small>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section class="cartao">
        <h2>Cópia de segurança</h2>
        <p class="nota">Os teus dados ficam só neste telemóvel. A cópia leva tudo: movimentos, contas, categorias e fixos. Faz uma de vez em quando e guarda-a noutro sítio (Google Drive, email…).</p>
        <p class="nota">Última cópia: <strong>{ultima ? isoParaPt(hojeISO(new Date(ultima))) : 'nunca'}</strong></p>
        <div class="acoes">
          <button class="btn-secundario" onClick={() => ficheiro.current?.click()}>Repor cópia</button>
          <button class="btn-principal" onClick={() => exportar(true)}>Guardar cópia</button>
        </div>
        <button class="btn-texto" onClick={() => exportar(false)}>Exportar para Excel (CSV)</button>
        <input ref={ficheiro} type="file" accept={nativo ? undefined : '.json,.csv,application/json,text/csv'} hidden onChange={(e) => e.currentTarget.files?.[0] && importar(e.currentTarget.files[0])} />
        {mensagem && <p class={mensagem.erro ? 'erro' : 'sucesso'} role="status">{mensagem.texto}</p>}
      </section>

      <p class="versao">Mealheiro · versão {__VERSAO__}</p>

      {edicao && (
        <Folha titulo={edicao.id ? 'Editar categoria' : 'Nova categoria'} fechar={() => setEdicao(null)} aoSubmeter={guardarEdicao}>
            <label class="campo">
              <span>Nome</span>
              <input value={edicao.nome} maxLength={30} autoFocus onInput={(e) => setEdicao({ ...edicao, nome: e.currentTarget.value })} />
              {erroNome && <small class="erro">{erroNome}</small>}
            </label>
            <fieldset class="campo">
              <legend>Cor</legend>
              <div class="paleta">
                {PALETA.map((p) => (
                  <button key={p} type="button" class={`cor ${edicao.cor === p ? 'ativo' : ''}`} style={{ background: p }}
                    aria-label={NOMES_CORES[PALETA.indexOf(p)]} aria-pressed={edicao.cor === p} onClick={() => setEdicao({ ...edicao, cor: p })} />
                ))}
              </div>
            </fieldset>
            {edicao.id && (
              <label class="interruptor">
                <input type="checkbox" checked={edicao.escondida} onChange={(e) => setEdicao({ ...edicao, escondida: e.currentTarget.checked })} />
                <span>Esconder (deixa de aparecer ao registar; os movimentos antigos mantêm-se)</span>
              </label>
            )}
            <div class="acoes">
              <button type="submit" class="btn-principal">Guardar</button>
            </div>
        </Folha>
      )}
    </>
  );
}
