import { useRef, useState } from 'preact/hooks';
import { EscolherConta } from '../componentes/EscolherConta';
import { fecharComAnimacao, Folha } from '../componentes/Folha';
import { Icone } from '../componentes/Icone';
import { apagarFixo, guardarFixo, lancarFixos } from '../dados/db';
import { hojeISO, isoParaPt } from '../dominio/datas';
import { centParaTexto, formatarEuros, lerValor } from '../dominio/dinheiro';
import { previsao, proximaData } from '../dominio/fixos';
import { NOTA_MAX, type Categoria, type Conta, type Fixo, type TipoMovimento } from '../dominio/tipos';
import { vibrar } from '../interacao';

const TIPOS = [['despesa', 'Despesa'], ['receita', 'Receita'], ['transferencia', 'Transferência']] as const;

export function Fixos({ fixos, categorias, contas }: { fixos: Fixo[]; categorias: Categoria[]; contas: Conta[] }) {
  const [edicao, setEdicao] = useState<Fixo | 'novo' | null>(null);
  const cats = new Map(categorias.map((c) => [c.id, c]));
  const nomeConta = new Map(contas.map((c) => [c.id, c.nome]));
  const ordenados = [...fixos].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.dia - b.dia);
  // A folha fica fora do cartão: o vidro (backdrop-filter) prenderia lá dentro o position: fixed.
  return (
    <>
    <section class="cartao">
      <div class="cartao-topo">
        <h2>Todos os meses</h2>
        <button class="btn-texto" onClick={() => setEdicao('novo')}>+ Novo</button>
      </div>
      {fixos.length === 0 && <p class="nota">Renda, telemóvel, ginásio, salário… Entram sozinhos no dia certo.</p>}
      <ul class="movimentos">
        {ordenados.map((f) => {
          const c = cats.get(f.categoriaId);
          const titulo = f.nota || (f.tipo === 'transferencia' ? `${nomeConta.get(f.contaId)} → ${nomeConta.get(f.contaDestinoId ?? '')}` : c?.nome);
          return (
            <li key={f.id}>
              <button class={`movimento ${f.ativo ? '' : 'em-pausa'}`} onClick={() => setEdicao(f)}>
                {f.tipo === 'transferencia'
                  ? <span class="mov-icone"><Icone nome="transferencia" /></span>
                  : <span class="bolinha" style={{ background: c?.cor, '--cor': c?.cor }} />}
                <span class="mov-texto">
                  <span>{titulo}</span>
                  <small>{f.ativo ? `Dia ${f.dia} · próximo a ${isoParaPt(proximaData(f))}` : 'Em pausa'}</small>
                </span>
                <span class={`num ${f.tipo === 'receita' ? 'positivo' : f.tipo === 'transferencia' ? 'neutro' : ''}`}>
                  {f.tipo === 'despesa' ? '−' : f.tipo === 'receita' ? '+' : ''}{formatarEuros(f.valorCent)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
      {edicao && <EditarFixo fixo={edicao === 'novo' ? undefined : edicao} categorias={categorias} contas={contas} fechar={() => setEdicao(null)} />}
    </>
  );
}

function EditarFixo({ fixo, categorias, contas, fechar }: { fixo?: Fixo; categorias: Categoria[]; contas: Conta[]; fechar: () => void }) {
  const visiveis = contas.filter((c) => !c.arquivada || c.id === fixo?.contaId || c.id === fixo?.contaDestinoId);
  const [tipo, setTipo] = useState<TipoMovimento>(fixo?.tipo ?? 'despesa');
  const [valor, setValor] = useState(fixo ? centParaTexto(fixo.valorCent) : '');
  const [dia, setDia] = useState(String(fixo?.dia ?? Number(hojeISO().slice(8))));
  const [nota, setNota] = useState(fixo?.nota ?? '');
  const [categoria, setCategoria] = useState(fixo?.categoriaId ?? '');
  const [contaId, setContaId] = useState(fixo?.contaId ?? visiveis[0]?.id ?? '');
  const [destino, setDestino] = useState(fixo?.contaDestinoId ?? '');
  const [ativo, setAtivo] = useState(fixo?.ativo ?? true);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const transferencia = tipo === 'transferencia';
  const doTipo = categorias.filter((c) => c.tipo === tipo && (!c.escondida || c.id === fixo?.categoriaId));
  const categoriaId = doTipo.some((c) => c.id === categoria) ? categoria : '';
  const outras = visiveis.filter((c) => c.id !== contaId);
  const contaDestinoId = outras.some((c) => c.id === destino) ? destino : outras[0]?.id ?? '';
  const diaN = /^\d{1,2}$/.test(dia) ? Number(dia) : 0;
  const diaValido = diaN >= 1 && diaN <= 31;

  async function fazer(acao: () => Promise<unknown>) {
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

  function guardar() {
    if (ocupado) return;
    const valorCent = lerValor(valor);
    const problema = valorCent === null ? 'Escreve um valor válido'
      : !diaValido ? 'O dia tem de ser entre 1 e 31'
      : !contaId ? 'Escolhe a conta'
      : transferencia && !contaDestinoId ? 'Para transferir, cria outra conta no separador Contas'
      : !transferencia && !categoriaId ? 'Escolhe uma categoria' : '';
    setErro(problema);
    if (problema) { vibrar([12, 60, 12]); return; }
    fazer(async () => {
      await guardarFixo({ id: fixo?.id, tipo, valorCent: valorCent!, categoriaId: transferencia ? '' : categoriaId, contaId, contaDestinoId: transferencia ? contaDestinoId : undefined, nota, dia: diaN, ativo });
      await lancarFixos();
    });
  }

  return (
    <Folha titulo={fixo ? 'Editar fixo' : 'Novo fixo'} fechar={fechar} aoSubmeter={guardar}>
      <div ref={ref} class="campos-conta">
        <div class="alternador" role="radiogroup" aria-label="Tipo" style={{ '--i': TIPOS.findIndex(([t]) => t === tipo), '--n': TIPOS.length }}>
          {TIPOS.map(([t, nome]) => (
            <button key={t} type="button" role="radio" aria-checked={tipo === t} class={tipo === t ? `ativo ${t}` : ''} onClick={() => setTipo(t)}>{nome}</button>
          ))}
        </div>
        <label class="campo">
          <span>Nome</span>
          <input value={nota} maxLength={NOTA_MAX} placeholder="Ex.: Renda" onInput={(e) => setNota(e.currentTarget.value)} />
        </label>
        <div class="campos-dois">
          <label class="campo">
            <span>Valor (€)</span>
            <input inputMode="decimal" autoComplete="off" placeholder="0,00" value={valor} onInput={(e) => setValor(e.currentTarget.value)} />
          </label>
          <label class="campo">
            <span>Dia do mês</span>
            <input inputMode="numeric" autoComplete="off" maxLength={2} value={dia} onInput={(e) => setDia(e.currentTarget.value)} />
          </label>
        </div>
        {(transferencia || visiveis.length > 1) && (
          <EscolherConta rotulo={transferencia ? 'De' : tipo === 'despesa' ? 'Sai de' : 'Entra em'} contas={visiveis} valor={contaId} mudar={setContaId} />
        )}
        {transferencia && outras.length > 0 && <EscolherConta rotulo="Para" contas={outras} valor={contaDestinoId} mudar={setDestino} />}
        {!transferencia && (
          <fieldset class="campo">
            <legend>Categoria</legend>
            <div class="grelha-cats">
              {doTipo.map((c) => (
                <button key={c.id} type="button" class={`chip ${c.id === categoriaId ? 'ativo' : ''}`} aria-pressed={c.id === categoriaId} style={{ '--cor': c.cor }} onClick={() => setCategoria(c.id)}>{c.nome}</button>
              ))}
            </div>
          </fieldset>
        )}
        {fixo && (
          <label class="interruptor">
            <input type="checkbox" checked={!ativo} onChange={(e) => setAtivo(!e.currentTarget.checked)} />
            <span>Em pausa (deixa de entrar até voltares a ativar)</span>
          </label>
        )}
        {ativo && diaValido && <p class="nota">Próxima vez: {isoParaPt(fixo && fixo.ativo && fixo.dia === diaN ? proximaData(fixo) : previsao(diaN, hojeISO(), fixo?.ultimoMes))}. Os movimentos já criados não mudam.</p>}
        {erro && <p class="erro">{erro}</p>}
      </div>
      <div class="acoes">
        {fixo && (
          <button type="button" class={`btn-apagar ${confirmar ? 'confirmar' : ''}`} disabled={ocupado} onClick={() => (confirmar ? fazer(() => apagarFixo(fixo.id)) : setConfirmar(true))}>
            {confirmar ? 'Toca outra vez para apagar' : 'Apagar'}
          </button>
        )}
        <button type="submit" class="btn-principal" disabled={ocupado}>Guardar</button>
      </div>
    </Folha>
  );
}
