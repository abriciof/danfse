// Truncamento de texto por caracteres (port de utils_strings.go). Opera em code points, como []rune.

const runas = (s) => Array.from(s);
const trimDir = (s) => s.replace(/[ \n]+$/, '');

export function truncarComReticencias(texto, maxConteudo) {
  const r = runas(texto);
  if (r.length <= maxConteudo) return texto;
  if (maxConteudo < 0) maxConteudo = 0;
  return `${trimDir(r.slice(0, maxConteudo).join(''))}...`;
}
