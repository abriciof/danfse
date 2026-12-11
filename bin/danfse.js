#!/usr/bin/env node
// CLI: danfse nota.xml [saida.pdf] [--stc 0|1|2] [--sem-canhoto]
//      danfse pasta/ [pasta-saida/]      (converte todos os .xml da pasta)
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { basename, join, extname } from 'node:path';
import { gerarDanfse } from '../src/index.js';

const args = process.argv.slice(2);
const opcoes = { canhoto: true };
const posicionais = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--stc') opcoes.stc = Number(args[++i]);
  else if (args[i] === '--sem-canhoto') opcoes.canhoto = false;
  else if (args[i] === '-h' || args[i] === '--help') posicionais.length = 0, args.length = 0;
  else posicionais.push(args[i]);
}
if (posicionais.length === 0) {
  console.error('Uso: danfse <nota.xml|pasta> [saida.pdf|pasta-saida] [--stc 0|1|2] [--sem-canhoto]');
  process.exit(2);
}

const [entrada, saida] = posicionais;
const arquivos = statSync(entrada).isDirectory()
  ? readdirSync(entrada).filter((n) => extname(n).toLowerCase() === '.xml').map((n) => join(entrada, n))
  : [entrada];
if (arquivos.length > 1 || statSync(entrada).isDirectory()) mkdirSync(saida ?? entrada, { recursive: true });

let erros = 0;
for (const arq of arquivos) {
  const destino = arquivos.length > 1 || statSync(entrada).isDirectory()
    ? join(saida ?? entrada, `${basename(arq, extname(arq))}.pdf`)
    : saida ?? `${arq.replace(/\.xml$/i, '')}.pdf`;
  try {
    writeFileSync(destino, await gerarDanfse(readFileSync(arq), opcoes));
    console.log(`ok   ${destino}`);
  } catch (e) {
    erros++;
    console.error(`erro ${arq}: ${e.message}`);
  }
}
process.exit(erros ? 1 : 0);
