/** "v1.10.0" é mais recente do que "1.9.3"? Textos que não sejam versões nunca são. */
export function maisRecente(candidata: string, atual: string): boolean {
  const ler = (v: string) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim())?.slice(1).map(Number);
  const a = ler(candidata);
  const b = ler(atual);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
