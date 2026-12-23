import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icone } from './componentes/Icone';
import { ligarNativo, procurarAtualizacao, type Atualizacao } from './nativo';
import { db, lancarFixos } from './dados/db';
import type { PorExplicar } from './dominio/contas';
import { chaveMes, mesAtual, mesDe, type Mes } from './dominio/datas';
import type { Movimento } from './dominio/tipos';
import { Contas } from './ecras/Contas';
import { Definicoes } from './ecras/Definicoes';
import { Evolucao } from './ecras/Evolucao';
import { FormMovimento, type Guardado } from './ecras/FormMovimento';
import { MesEcra } from './ecras/Mes';

type Separador = 'mes' | 'contas' | 'evolucao' | 'definicoes';

const SEPARADORES = [
  ['mes', 'Mês', 'calendario'],
  ['contas', 'Contas', 'carteira'],
  ['evolucao', 'Evolução', 'grafico'],
  ['definicoes', 'Definições', 'definicoes'],
] as const;

// Pré-visualização: ?ecra=contas|evolucao|definicoes|novo abre diretamente esse ecrã.
const ecraPedido = new URLSearchParams(location.search).get('ecra');

export function App() {
  const [sep, setSep] = useState<Separador>(SEPARADORES.some(([id]) => id === ecraPedido) ? (ecraPedido as Separador) : 'mes');
  const [mes, setMes] = useState<Mes>(mesAtual());
  const [form, setForm] = useState<{ movimento?: Movimento; explicar?: PorExplicar } | null>(ecraPedido === 'novo' ? {} : null);

  const [contaId, setContaId] = useState(''); // filtro do ecrã Mês

  // O atalho "Novo gasto" abre com ?ecra=novo; tira-se do endereço para não voltar a abrir ao recarregar.
  useEffect(() => {
    if (ecraPedido === 'novo') history.replaceState(null, '', location.pathname);
  }, []);

  // Na app Android: botão voltar, atalho "Novo gasto" e aviso de versão nova.
  const [atualizacao, setAtualizacao] = useState<Atualizacao | null>(null);
  const separador = useRef(sep);
  separador.current = sep;
  useEffect(() => {
    procurarAtualizacao(__VERSAO__).then(setAtualizacao);
    return ligarNativo({
      novo: () => { setSep('mes'); setForm({}); },
      voltar: () => {
        if (document.querySelector('.folha-fundo')) dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        else if (separador.current !== 'mes') setSep('mes');
        else return false;
        return true;
      },
    });
  }, []);

  // Os fixos também entram quando a app volta a ficar visível, porque pode ficar dias aberta em segundo plano.
  useEffect(() => {
    const ver = () => { if (!document.hidden) lancarFixos().catch(() => {}); };
    document.addEventListener('visibilitychange', ver);
    return () => document.removeEventListener('visibilitychange', ver);
  }, []);

  const movimentos = useLiveQuery(() => db.movimentos.toArray(), [], undefined);
  const categorias = useLiveQuery(() => db.categorias.toArray().then((cs) => cs.sort((a, b) => a.ordem - b.ordem)), [], undefined);
  const contas = useLiveQuery(() => db.contas.orderBy('ordem').toArray(), [], undefined);
  const acertos = useLiveQuery(() => db.acertos.toArray(), [], undefined);

  const fixos = useLiveQuery(() => db.fixos.toArray(), [], undefined);

  if (!fixos || !movimentos || !categorias || !contas || !acertos) return <div class="a-carregar" />;

  const fecharForm = (guardado?: Guardado) => {
    setForm(null);
    if (!guardado) return;
    setMes(mesDe(guardado.data));
    // O que se acabou de guardar tem de ficar à vista.
    if (contaId && !guardado.contas.includes(contaId)) setContaId('');
  };

  const indice = SEPARADORES.findIndex(([id]) => id === sep);
  const dados = { movimentos, categorias, contas, acertos };

  return (
    <div class="app">
      <div class="fundo-vivo" aria-hidden="true">
        <div class="camada">
          <span class="bolha b1" />
          <span class="bolha b2" />
          <span class="bolha b3" />
          <span class="bolha b4" />
        </div>
        <span class="luz-dedo" />
      </div>

      <main class="conteudo" key={sep === 'mes' ? `mes-${chaveMes(mes)}` : sep}>
        {atualizacao && sep === 'mes' && (
          <a class="aviso aviso-ok" href={atualizacao.url} target="_blank" rel="noreferrer">
            <span>Há uma versão nova ({atualizacao.versao}). <strong>Toca para descarregar.</strong></span>
          </a>
        )}
        {sep === 'mes' && (
          <MesEcra mes={mes} setMes={setMes} {...dados}
            contaId={contaId} setContaId={setContaId} explicar={(p) => setForm({ explicar: p })}
            abrir={(m) => setForm({ movimento: m })} irDefinicoes={() => setSep('definicoes')} />
        )}
        {sep === 'contas' && <Contas {...dados} verConta={(id) => { setContaId(id); setMes(mesAtual()); setSep('mes'); }} irMes={() => { setContaId(''); setMes(mesAtual()); setSep('mes'); }} />}
        {sep === 'evolucao' && <Evolucao {...dados} />}
        {sep === 'definicoes' && <Definicoes {...dados} fixos={fixos} />}
      </main>

      {(sep === 'mes' || sep === 'evolucao') && (
        <button class={`fab ${form ? 'aberto' : ''}`} aria-label="Novo movimento" onClick={() => setForm({})}>
          <Icone nome="mais" />
        </button>
      )}

      <nav class="barra" style={{ '--n': SEPARADORES.length }}>
        <span class="indicador" style={{ '--i': indice }} aria-hidden="true" />
        {SEPARADORES.map(([id, nome, icone]) => (
          <button key={id} class={sep === id ? 'ativo' : ''} aria-current={sep === id ? 'page' : undefined} onClick={() => setSep(id)}>
            <Icone nome={icone} />
            <span>{nome}</span>
          </button>
        ))}
      </nav>

      {form && <FormMovimento movimento={form.movimento} explicar={form.explicar} contaInicial={sep === 'mes' && !contas.find((c) => c.id === contaId)?.arquivada ? contaId || undefined : undefined}
        movimentos={movimentos} acertos={acertos} categorias={categorias} contas={contas} fechar={fecharForm} />}
    </div>
  );
}
