// O que só existe na app Android (Capacitor). No browser, estas funções não fazem nada ou usam o equivalente da web.
import { Capacitor } from '@capacitor/core';
import { maisRecente } from './dominio/versoes';

export const nativo = Capacitor.isNativePlatform();

const RELEASES = 'https://api.github.com/repos/hugofons/dinheiro/releases/latest';

/** Entrega um ficheiro: na app abre a partilha (Drive, email…), no browser descarrega. Devolve false se a pessoa cancelar. */
export async function entregarFicheiro(nome: string, conteudo: string, tipo: string): Promise<boolean> {
  if (!nativo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: `${tipo};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  }
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const { uri } = await Filesystem.writeFile({ path: nome, data: conteudo, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title: nome, files: [uri], dialogTitle: 'Guardar ficheiro em…' });
    return true;
  } catch (e) {
    if (/cancel/i.test(String((e as Error)?.message))) return false;
    throw e;
  }
}

/** O Android só mostra o teclado sozinho depois de um toque; ao abrir pelo atalho é preciso pedi-lo. */
export function abrirTeclado(): void {
  if (nativo) import('@capacitor/keyboard').then(({ Keyboard }) => Keyboard.show()).catch(() => {});
}

/** `voltar` devolve false quando não há nada para fechar: a app sai. */
export function ligarNativo({ novo, voltar }: { novo: () => void; voltar: () => boolean }): () => void {
  if (!nativo) return () => {};
  const abrir = (url?: string) => { if (url?.startsWith('mealheiro://novo')) novo(); };
  let desligar = () => {};
  import('@capacitor/app').then(async ({ App }) => {
    await App.addListener('backButton', () => { if (!voltar()) App.exitApp(); });
    await App.addListener('appUrlOpen', ({ url }) => abrir(url));
    desligar = () => { App.removeAllListeners(); };
    abrir((await App.getLaunchUrl())?.url);
  });
  return () => desligar();
}

export type Atualizacao = { versao: string; url: string };

/** Vê se há um APK mais recente publicado. Sem internet, ou em caso de erro, não diz nada. */
export async function procurarAtualizacao(atual: string): Promise<Atualizacao | null> {
  if (!nativo) return null;
  try {
    const r = await fetch(RELEASES, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const { tag_name, assets } = await r.json();
    const apk = assets.find((a: { name: string }) => a.name.endsWith('.apk'));
    return apk && maisRecente(tag_name, atual) ? { versao: tag_name.replace(/^v/, ''), url: apk.browser_download_url } : null;
  } catch {
    return null;
  }
}
