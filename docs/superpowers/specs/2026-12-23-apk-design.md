# Mealheiro em APK

Aprovado pelo Hugo em 2026-12-23. **Porquê:** widget, lembretes e leitura das notificações do banco não são possíveis numa PWA. Esta primeira versão traz só a app atual, para se poder mudar os dados com calma; o widget vem a seguir.

## Abordagens consideradas

- **Capacitor (escolhida):** reaproveita a app inteira e deixa juntar código Android.
- **TWA (Trusted Web Activity):** mais simples, mas os dados continuam no Chrome e um widget não os consegue ler.
- **Reescrever em Kotlin:** muito trabalho sem ganho visível.

## Decisões

- Capacitor 8 (aceita Node 22; o 9 exige o 24). `appId` `io.github.hugofons.mealheiro`: **nunca mudar**, tal como a origem `https://localhost`, porque os dados dependem deles.
- Compilação no GitHub Actions: testes, emulador e, na `main`, APK assinado numa release `v<versão>`. O número vem do `package.json`.
- A chave fica com o Hugo (fora do repositório) e em dois segredos do GitHub.
- Sem service worker no APK: podia mostrar uma versão antiga depois de atualizar.
- `allowBackup=false`: os dados não vão para a nuvem da Google sem o Hugo decidir. A cópia é a da app, partilhada para onde ele quiser.
- A app procura versões novas nas releases ao abrir e mostra um aviso. Não envia dados.
- O atalho e, mais tarde, o widget abrem a app com `mealheiro://novo`, só por intenções explícitas (sem `intent-filter`).
- A PWA continua a funcionar e a ser publicada.
