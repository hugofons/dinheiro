// Instala o APK no emulador ligado e experimenta a app por dentro (DevTools do WebView). Cada verificação fica como anotação no GitHub.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const APK = process.argv[2];
const PACOTE = 'io.github.hugofons.mealheiro';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 90_000, maxBuffer: 5e7 });
const sh = (c) => adb('shell', c);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ate(f, oque, limite = 30_000) {
  const fim = Date.now() + limite;
  let ultimo;
  while (Date.now() < fim) {
    try { const v = await f(); if (v) return v; ultimo = v; } catch (e) { ultimo = e.message; }
    await espera(400);
  }
  throw new Error(`${oque}: ${ultimo}`);
}
mkdirSync('capturas', { recursive: true });
// O emulador desenha devagar: espera-se que o ecrã assente antes de o fotografar.
const capturar = async (nome) => { await espera(4000); writeFileSync(`capturas/${nome}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7 })); };

let falhas = 0;
async function verificar(nome, f) {
  try {
    const d = await f();
    console.log(`::notice title=OK::${nome}${typeof d === 'string' ? ` (${d})` : ''}`);
  } catch (e) {
    falhas++;
    console.log(`::error title=FALHOU::${nome}: ${String(e.message).replace(/\s+/g, ' ').slice(0, 500)}`);
    try { await capturar(`falha-${falhas}`); } catch {}
  }
}

/** Corre JavaScript dentro da app. */
async function js(codigo) {
  const pid = sh(`pidof ${PACOTE}`).trim();
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const [pagina] = (await (await fetch('http://127.0.0.1:9222/json')).json()).filter((p) => p.type === 'page');
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  try {
    return await new Promise((ok, erro) => {
      setTimeout(() => erro(new Error('sem resposta do WebView')), 15_000).unref();
      ws.onerror = () => erro(new Error('ligação ao WebView'));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async()=>{${codigo}})()`, awaitPromise: true, returnByValue: true, userGesture: true } }));
      ws.onmessage = (m) => {
        const { id, result } = JSON.parse(m.data);
        if (id !== 1) return;
        if (result.exceptionDetails) erro(new Error(result.exceptionDetails.exception?.description ?? 'erro na página'));
        else ok(result.result.value);
      };
    });
  } finally { ws.close(); }
}
const botao = (t, onde = 'body') => `[...document.querySelectorAll('${onde} button')].find(b=>b.textContent.includes(${JSON.stringify(t)}))`;
const abrir = () => sh(`am start -W -n ${PACOTE}/.MainActivity`);
const pronta = () => ate(() => js(`return !!document.querySelector('nav')`), 'a app não abriu', 60_000);
const focoAtual = () => sh('dumpsys window | grep -E mCurrentFocus');
const afirmar = (c, m) => { if (!c) throw new Error(m); };

adb('install', '-r', APK);
abrir();
await verificar('abre', async () => { await pronta(); await capturar('1-mes'); return js('return navigator.userAgent.match(/Chrome\\/[0-9]+/)[0]'); });
await verificar('sem service worker', async () => afirmar((await js('return (await navigator.serviceWorker?.getRegistrations?.() ?? []).length')) === 0, 'há um service worker'));
await verificar('conteúdo não fica debaixo das barras do sistema', async () => {
  const r = await js(`const c=getComputedStyle(document.querySelector('.conteudo')); return [parseFloat(c.paddingTop), innerHeight-document.querySelector('nav').getBoundingClientRect().bottom, innerHeight, screen.height]`);
  // Ou a página ocupa o ecrã todo e tem margem em cima, ou o Android já lhe tirou o espaço das barras.
  afirmar(r[0] > 20 || r[2] < r[3] - 20, `medidas ${r}`);
  return `margens ${r}`;
});
await verificar('regista um gasto e ele fica depois de fechar a app', async () => {
  await js(`document.querySelector('.fab').click()`); await espera(900);
  await js(`const i=document.querySelector('.valor-entrada input'); i.value='12,34'; i.dispatchEvent(new Event('input',{bubbles:true}))`); await espera(300);
  await js(`${botao('Guardar', '.folha')}.click()`); await espera(1200);
  sh(`am force-stop ${PACOTE}`);
  abrir(); await pronta();
  await ate(() => js(`return document.querySelector('.total-gastos').innerText.includes('12,34')`), 'o gasto desapareceu');
});
await verificar('atualizar a app mantém os dados', async () => {
  adb('install', '-r', APK); abrir(); await pronta();
  await ate(() => js(`return document.querySelector('.total-gastos').innerText.includes('12,34')`), 'o gasto desapareceu');
});
await verificar('atalho com a app fechada abre o formulário com teclado', async () => {
  sh(`am force-stop ${PACOTE}`);
  sh(`am start -W -a android.intent.action.VIEW -d mealheiro://novo -n ${PACOTE}/.MainActivity`);
  await pronta();
  await ate(() => js(`return !!document.querySelector('.folha')`), 'não abriu o formulário');
  await ate(() => /mInputShown=true/.test(sh('dumpsys input_method')), 'teclado não apareceu', 15_000);
  await capturar('2-atalho');
  const r = await js(`const b=document.querySelector('.valor-entrada').getBoundingClientRect(); return [b.top,b.bottom,visualViewport.height]`);
  afirmar(r[0] >= 0 && r[1] <= r[2], `o valor ficou tapado: ${r}`);
});
await verificar('voltar fecha a folha, depois volta ao Mês, depois sai', async () => {
  sh('input keyevent 4'); await espera(900); // fecha o teclado
  if (await js(`return !!document.querySelector('.folha')`)) { sh('input keyevent 4'); await espera(900); }
  afirmar(!(await js(`return !!document.querySelector('.folha')`)), 'a folha não fechou');
  await js(`${botao('Contas', 'nav')}.click()`); await capturar('3-contas');
  sh('input keyevent 4'); await espera(900);
  afirmar(await js(`return document.querySelector('nav .ativo').innerText.includes('Mês')`), 'não voltou ao Mês');
  sh('input keyevent 4');
  await ate(() => !focoAtual().includes(PACOTE), 'não saiu da app', 8000);
});
await verificar('atalho com a app aberta', async () => {
  abrir(); await pronta(); await espera(1000);
  sh(`am start -a android.intent.action.VIEW -d mealheiro://novo -n ${PACOTE}/.MainActivity`);
  await ate(() => js(`return !!document.querySelector('.folha')`), 'não abriu o formulário', 10_000);
  await js(`document.querySelector('.folha [aria-label=Fechar]').click()`); await espera(500);
});
await verificar('o atalho está registado no Android', async () => afirmar(/novo/.test(sh(`dumpsys shortcut | grep -A3 "${PACOTE}" ; dumpsys shortcut | grep "id=novo"`)), 'não está'));
await verificar('guardar cópia abre a partilha', async () => {
  await js(`${botao('Definições', 'nav')}.click()`); await capturar('4-definicoes');
  await js(`${botao('Guardar cópia')}.click()`);
  await ate(() => /Chooser|ResolverActivity|intentresolver/i.test(focoAtual()), 'a partilha não abriu', 15_000);
  await capturar('5-partilha');
  const f = sh(`run-as ${PACOTE} sh -c 'cat cache/mealheiro-*.json'`);
  const c = JSON.parse(f);
  afirmar(c.app === 'mealheiro' && c.movimentos.length === 1 && c.movimentos[0].valorCent === 1234, 'a cópia não tem o movimento');
  sh('input keyevent 4'); await espera(1500);
  const m = await js(`return document.querySelector('.sucesso,.erro')?.innerText ?? 'sem mensagem'`);
  afirmar(!/Não foi/.test(m), m);
  return `depois de cancelar: ${m}`;
});
await verificar('repor cópia abre a escolha de ficheiros', async () => {
  await js(`${botao('Repor cópia')}.click()`);
  await ate(() => /documentsui|picker/i.test(focoAtual()), `não abriu: ${focoAtual().trim()}`, 15_000);
  sh('input keyevent 4');
});
await verificar('sem falhas da app no registo', async () => {
  const l = adb('logcat', '-d', '-b', 'crash');
  afirmar(!l.includes(PACOTE), l.slice(0, 400));
});
process.exit(falhas ? 1 : 0);
