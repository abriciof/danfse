#!/usr/bin/env node
// Compara o PDF gerado em Node com o do serviço oficial em Go (Docker) para cada XML informado.
// Uso: node scripts/comparar-go.mjs [--url http://localhost:18080] [--stc 0|1|2] [--sem-canhoto] arquivo.xml...
//
// Critérios: (1) texto idêntico (pdftotext), (2) posição de cada palavra a ≤ 0,6 pt (pdftotext -bbox),
// (3) fração de pixels diferentes a 100 dpi. Requer `pdftotext` e `pdftoppm` (poppler-utils).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { gerarDanfse } from '../src/index.js';

const args = process.argv.slice(2);
let url = 'http://localhost:18080';
let stc = 0;
let canhoto = true;
const arquivos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url') url = args[++i];
  else if (args[i] === '--stc') stc = Number(args[++i]);
  else if (args[i] === '--sem-canhoto') canhoto = false;
  else arquivos.push(args[i]);
}
if (arquivos.length === 0) {
  console.error('Informe ao menos um XML.');
  process.exit(2);
}

const tmp = mkdtempSync(join(tmpdir(), 'danfse-cmp-'));

function palavras(pdf) {
  const html = execFileSync('pdftotext', ['-bbox', pdf, '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  return [...html.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)<\/word>/g)]
    .map((m) => ({ x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], t: m[5] }));
}

function pixels(pdf, base) {
  execFileSync('pdftoppm', ['-r', '100', '-gray', pdf, base]);
  const nome = `${base}-1.pgm`;
  const buf = readFileSync(nome);
  // PGM binário (P5): cabeçalho "P5\nW H\n255\n"
  const m = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(buf.subarray(0, 32).toString('latin1'));
  return buf.subarray(m[0].length);
}

let falhas = 0;
for (const arq of arquivos) {
  const xml = readFileSync(arq);
  const q = new URLSearchParams({ stc: String(stc), canhoto: String(canhoto) });
  const resp = await fetch(`${url}/api/danfse?${q}`, { method: 'POST', headers: { 'Content-Type': 'application/xml' }, body: xml });
  let goOk = resp.ok;
  let nodeOk = true;
  let nodePdf;
  let erroNode = '';
  try {
    nodePdf = await gerarDanfse(xml, { stc, canhoto });
  } catch (e) {
    nodeOk = false;
    erroNode = e.message;
  }
  if (!goOk || !nodeOk) {
    const ok = goOk === nodeOk;
    console.log(`${ok ? 'OK ' : 'ERRO'} ${basename(arq)}: go=${goOk ? 'pdf' : `erro(${(await resp.text()).slice(0, 80)})`} node=${nodeOk ? 'pdf' : `erro(${erroNode.slice(0, 80)})`}`);
    if (!ok) falhas++;
    continue;
  }
  const pGo = join(tmp, 'go.pdf');
  const pNode = join(tmp, 'node.pdf');
  writeFileSync(pGo, Buffer.from(await resp.arrayBuffer()));
  writeFileSync(pNode, nodePdf);

  const wGo = palavras(pGo);
  const wNode = palavras(pNode);
  let maxDesvio = 0;
  // O poppler pode agrupar glifos da marca d'água de forma diferente (ex.: "TU" x "T","U"); nesses
  // casos compara o texto concatenado e deixa a posição a cargo da diferença de pixels.
  const juntar = (ws) => [...ws.map((w) => w.t).join('')].sort().join(''); // ordem de leitura do poppler pode variar
  let textoIgual = juntar(wGo) === juntar(wNode);
  if (textoIgual && wGo.length === wNode.length && wGo.every((w, i) => w.t === wNode[i].t)) {
    for (let i = 0; i < wGo.length; i++) {
      if (wGo[i].t !== wNode[i].t) {
        textoIgual = false;
        break;
      }
      maxDesvio = Math.max(maxDesvio, Math.abs(wGo[i].x0 - wNode[i].x0), Math.abs(wGo[i].y0 - wNode[i].y0), Math.abs(wGo[i].x1 - wNode[i].x1));
    }
  }
  const a = pixels(pGo, join(tmp, 'a'));
  const b = pixels(pNode, join(tmp, 'b'));
  let dif = 0;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 64) dif++;
  const fracao = (100 * dif) / a.length;

  const aprovado = textoIgual && maxDesvio <= 0.6 && fracao < 0.3;
  if (!aprovado) falhas++;
  console.log(
    `${aprovado ? 'OK ' : 'DIF'} ${basename(arq)}: palavras go=${wGo.length} node=${wNode.length} texto=${textoIgual ? 'igual' : 'DIFERENTE'} desvioMax=${maxDesvio.toFixed(2)}pt pixels=${fracao.toFixed(3)}%`,
  );
}
rmSync(tmp, { recursive: true, force: true });
process.exit(falhas ? 1 : 0);
