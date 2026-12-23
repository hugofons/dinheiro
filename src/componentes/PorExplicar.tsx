import { useRef, useState } from 'preact/hooks';
import { guardarMovimento, ignorarDiferenca } from '../dados/db';
import type { PorExplicar } from '../dominio/contas';
import { momentoRegisto } from '../dominio/contas';
import { isoParaPt } from '../dominio/datas';
import { formatarEuros } from '../dominio/dinheiro';
import type { Acerto, Categoria, Conta } from '../dominio/tipos';
import { vibrar } from '../interacao';
import { ICONE_CONTA } from './EscolherConta';
import { fecharComAnimacao, Folha } from './Folha';
import { Icone } from './Icone';

type Props = {
  lista: PorExplicar[];
  contas: Conta[];
  categorias: Categoria[];
  acertos: Acerto[];
  registar: (p: PorExplicar) => void;
};

/** Dinheiro que saiu ou entrou nas contas sem estar registado (detetado ao atualizar os saldos). */
export function CartaoPorExplicar({ lista, contas, categorias, acertos, registar }: Props) {
  const [aberto, setAberto] = useState<PorExplicar | null>(null);
  if (lista.length === 0 && !aberto) return null;
  const conta = (id: string) => contas.find((c) => c.id === id);
  // A folha fica fora do cartão: o vidro (backdrop-filter) prenderia lá dentro o position: fixed.
  return (
    <>
    {lista.length > 0 && <section class="cartao">
      <h2>Por explicar</h2>
      <ul class="movimentos">
        {lista.map((p) => {
          const c = conta(p.contaId);
          return (
            <li key={p.acertoId}>
              <button class="movimento" onClick={() => setAberto(p)}>
                <span class="conta-icone pequeno" style={{ '--cor': c?.cor, margin: 0 }}><Icone nome={ICONE_CONTA[c?.tipo ?? 'ordem']} /></span>
                <span class="mov-texto">
                  <span>{p.valorCent < 0 ? 'Saiu de' : 'Entrou em'} {c?.nome}</span>
                  <small>Entre {isoParaPt(p.desde).slice(0, 5)} e {isoParaPt(p.data).slice(0, 5)}</small>
                </span>
                <span class="num">{formatarEuros(Math.abs(p.valorCent))}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>}
      {aberto && (
        <Explicar p={aberto} nomeConta={conta(aberto.contaId)?.nome ?? ''} categorias={categorias} acertos={acertos}
          fechar={() => setAberto(null)} registar={() => { setAberto(null); registar(aberto); }} />
      )}
    </>
  );
}

function Explicar({ p, nomeConta, categorias, acertos, fechar, registar }: {
  p: PorExplicar; nomeConta: string; categorias: Categoria[]; acertos: Acerto[]; fechar: () => void; registar: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const saiu = p.valorCent < 0;
  const tipo = saiu ? 'despesa' : 'receita';
  const outros = categorias.find((c) => c.tipo === tipo && !c.escondida && c.nome.toLowerCase() === (saiu ? 'outros' : 'outras receitas'));

  async function fazer(acao: () => Promise<unknown>) {
    if (ocupado) return;
    setOcupado(true);
    try {
      await acao();
      vibrar(18);
      fecharComAnimacao(ref.current, fechar);
    } catch {
      setErro('Não foi possível guardar. Tenta outra vez.');
      setOcupado(false);
    }
  }

  const tudoEmOutros = () => {
    const doDia = acertos.filter((a) => a.data === p.data && a.contaId === p.contaId);
    return guardarMovimento({
      tipo, valorCent: Math.abs(p.valorCent), categoriaId: outros!.id, contaId: p.contaId, data: p.data,
      nota: saiu ? 'Gastos não registados' : 'Receitas não registadas', criadoEm: momentoRegisto(doDia, true, Date.now()),
    }, false);
  };

  return (
    <Folha titulo="Por explicar" fechar={fechar}>
      <div ref={ref} class="explicar">
        <strong class="num">{formatarEuros(Math.abs(p.valorCent))}</strong>
        <p class="nota">
          {saiu ? 'Saíram' : 'Entraram'} {saiu ? 'de' : 'em'} {nomeConta} entre {isoParaPt(p.desde)} e {isoParaPt(p.data)} e não estão registados.
          Podes registar uma parte de cada vez.
        </p>
        <button type="button" class="btn-principal btn-largo" onClick={registar}>{saiu ? 'Registar um gasto' : 'Registar uma receita'}</button>
        {outros && <button type="button" class="btn-secundario btn-largo" disabled={ocupado} onClick={() => fazer(tudoEmOutros)}>Pôr tudo em “{outros.nome}”</button>}
        <button type="button" class="btn-texto" disabled={ocupado} onClick={() => fazer(() => ignorarDiferenca(p.acertoId, p.valorCent))}>Ignorar</button>
        {erro && <p class="erro">{erro}</p>}
      </div>
    </Folha>
  );
}
