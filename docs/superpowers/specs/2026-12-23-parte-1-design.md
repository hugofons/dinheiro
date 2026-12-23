# Parte 1: não esquecer gastos e ver por conta

Aprovado pelo Hugo em 2026-12-23. **Porquê:** esquece-se de registar pagamentos e não consegue ver os gastos de uma só conta.

## Abordagens consideradas

- **PWA atual (escolhida):** aproveita os acertos de saldo que já existem; o código passa depois para o APK.
- **APK primeiro:** permite widget e notificações, mas exige a cópia completa para mudar os dados. Fica para a parte 3.
- **Importar extrato:** depende do banco. Fica para a parte 3.

## Comportamento

1. **Cópia completa.** `mealheiro-AAAA-MM-DD.json` com contas, categorias, movimentos, acertos e fixos, sem perdas. O CSV mantém-se para o Excel. Importar aceita os dois. Numa app ainda sem uso, a cópia substitui as contas e categorias iniciais; caso contrário junta, sem alterar o que já existe (por id e depois por nome).
2. **Filtro por conta** no Mês (totais, categorias e lista) e na Evolução (gastos e receitas). Transferências com sinal, fora dos totais. Tocar numa conta abre os movimentos dela; editar passa para o lápis.
3. **Por explicar.** Diferença entre acertos de dias seguidos da mesma conta que os movimentos não justificam. É calculada, não guardada: registar o gasto, mesmo com data anterior, reduz a diferença. Pode-se registar em partes, pôr tudo em "Outros" ou ignorar. Não entra nos gastos. As contas de investimento ficam de fora (as subidas e descidas não são gastos).
4. **Desconto duplo.** Num dia com acerto, o formulário pergunta se o saldo já incluía o movimento. A resposta fica em `criadoEm` (antes ou depois do acerto), por isso a regra do saldo não muda.
5. **Fixos.** Mensais, de qualquer tipo. Entram ao abrir a app, incluindo os meses em que não foi aberta. O dia 31 passa para o último dia do mês. Apagar um movimento gerado não o faz voltar.
6. **Atalho "Novo gasto"** no ícone da app.

## Fora desta parte

APK, widget, notificações, extrato, pesquisa, limites, periodicidade não mensal.
