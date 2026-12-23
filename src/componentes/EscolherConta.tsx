import type { Conta, TipoConta } from '../dominio/tipos';
import { Icone, type NomeIcone } from './Icone';

export const ICONE_CONTA: Record<TipoConta, NomeIcone> = {
  ordem: 'banco',
  poupanca: 'cofre',
  dinheiro: 'notas',
  cartao: 'cartao',
  investimento: 'investimento',
};

export function EscolherConta({ rotulo, contas, valor, mudar }: { rotulo: string; contas: Conta[]; valor: string; mudar: (id: string) => void }) {
  return (
    <fieldset class="campo">
      <legend>{rotulo}</legend>
      <div class="grelha-cats">
        {contas.map((c) => (
          <button key={c.id} type="button" class={`chip chip-icone ${c.id === valor ? 'ativo' : ''}`} aria-pressed={c.id === valor}
            style={{ '--cor': c.cor }} onClick={() => mudar(c.id)}>
            <Icone nome={ICONE_CONTA[c.tipo]} />{c.nome}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Fila de contas para filtrar; '' são todas. Só aparece se houver mais do que uma. */
export function FiltroConta({ contas, valor, mudar }: { contas: Conta[]; valor: string; mudar: (id: string) => void }) {
  const visiveis = contas.filter((c) => !c.arquivada || c.id === valor);
  if (visiveis.length < 2) return null;
  return (
    <div class="filtro-contas" role="group" aria-label="Filtrar por conta">
      <button type="button" class={`chip chip-icone ${valor === '' ? 'ativo' : ''}`} style={{ '--cor': 'var(--primaria)' }} aria-pressed={valor === ''} onClick={() => mudar('')}>
        <Icone nome="carteira" />Todas
      </button>
      {visiveis.map((c) => (
        <button key={c.id} type="button" class={`chip chip-icone ${c.id === valor ? 'ativo' : ''}`} style={{ '--cor': c.cor }}
          aria-pressed={c.id === valor} onClick={() => mudar(c.id === valor ? '' : c.id)}>
          <Icone nome={ICONE_CONTA[c.tipo]} />{c.nome}
        </button>
      ))}
    </div>
  );
}
