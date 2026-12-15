import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  gerarDanfse, prepararNFSe, apresentar, SITUACAO, XmlInvalidoError, definirLocalidades,
} from '../src/index.js';
import { buscarMunicipio } from '../src/localidades.js';
import * as f from '../src/format.js';
import { paraWinAnsi } from '../src/render.js';
import { sanitizarAmpersand, decodificarReferenciasNumericas } from '../src/parse.js';

const xml = readFileSync(new URL('./fixtures/nfse_exemplo.xml', import.meta.url));

test('formatação monetária e percentual (padrão pt-BR)', () => {
  assert.equal(f.formatarMoeda(1234567.891), 'R$ 1.234.567,89');
  assert.equal(f.formatarMoeda(-5), 'R$ -5,00');
  assert.equal(f.formatarValorMonetario(0), 'R$ 0,00');
  assert.equal(f.formatarValorMonetarioOuTraco(0), '-');
  assert.equal(f.formatarValorMonetarioOuTraco(null), '-');
  assert.equal(f.formatarValorMonetarioOuTraco(8428.57), 'R$ 8.428,57');
  assert.equal(f.formatarPercentual(2), '2,00%');
  assert.equal(f.formatarPercentualOuTraco(0), '-');
  // empate exato arredonda para o par, como fmt.Sprintf("%.2f") do Go
  assert.equal(f.formatarValorMonetario(0.125), 'R$ 0,12');
  assert.equal(f.formatarValorMonetario(0.375), 'R$ 0,38');
});

test('formatação de documentos, telefone, datas e códigos', () => {
  assert.equal(f.formatarDocumento('11222333000181'), '11.222.333/0001-81');
  assert.equal(f.formatarDocumento('12345678909'), '123.456.789-09');
  assert.equal(f.formatarDocumento('AB123'), 'AB123');
  assert.equal(f.formatarTelefone('9232001000'), '(92) 3200-1000');
  assert.equal(f.formatarTelefone('92999998888'), '(92) 99999-8888');
  assert.equal(f.formatarData('2026-10-29'), '29/10/2026');
  assert.equal(f.formatarData(''), '-');
  assert.equal(f.formatarDataHora('2026-10-29T10:00:25-04:00'), '29/10/2026 10:00:25');
  assert.equal(f.formatarCodigoTributacaoNacional('010101'), '01.01.01');
  assert.equal(f.formatarNBS('115025000'), '1.1502.50.00');
  assert.equal(f.formatarCodigoIBGECEP('1302603', '69057000'), '1302603 / 69.057-000');
  assert.equal(f.formatarMunicipioUF('Manaus', 'AM'), 'Manaus / AM');
  assert.equal(f.formatarMunicipioUF('', ''), '-');
  assert.equal(f.mapearCStat('101'), 'NFS-e Cancelada');
  assert.equal(f.mapearTipoImunidade(0), '-');
});

test('prepara e apresenta a NFS-e de exemplo', () => {
  const doc = apresentar(prepararNFSe(xml));
  assert.equal(doc.acesso.chaveAcesso, '13026032211222333000181000000000000126091000000012');
  assert.equal(doc.acesso.codigoQR, 'https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=13026032211222333000181000000000000126091000000012');
  assert.equal(doc.acesso.numeroNFSe, '338905');
  assert.equal(doc.acesso.competencia, '04/09/2026');
  assert.equal(doc.acesso.situacao, 'NFS-e Regular');
  assert.equal(doc.cabecalho.tipoAmbiente, 'Homologação');
  assert.equal(doc.partes.emitente.cnpjCpfNif, '11.222.333/0001-81');
  assert.equal(doc.partes.emitente.municipioUF, 'Manaus / AM');
  assert.equal(doc.partes.tomador.cnpjCpfNif, '44.555.666/0001-90');
  assert.equal(doc.partes.destinatario.visivel, false);
  assert.match(doc.partes.destinatario.mensagemSupressao, /NÃO IDENTIFICADO/);
  assert.equal(doc.servico.codigoTribNacMun, '01.05.01 / 001');
  assert.equal(doc.totais.valorLiquido, 'R$ 985,69');
  assert.equal(doc.totais.totalIBSCBS, 'R$ 9,86');
  assert.match(doc.informacoesComplementares.conteudo, /^Inf\. Cont\.: Documento de teste sem valor fiscal\. \| Totais aproximados/);
  assert.equal(doc.marcaDagua.texto, '');
});

test('marca d\'água conforme a situação da nota', () => {
  assert.equal(apresentar(prepararNFSe(xml, SITUACAO.CANCELADA)).marcaDagua.texto, 'CANCELADA');
  assert.equal(apresentar(prepararNFSe(xml, SITUACAO.SUBSTITUIDA)).marcaDagua.texto, 'SUBSTITUÍDA');
});

test('descrição e informações complementares são truncadas conforme a NT 008', () => {
  const longo = 'palavra '.repeat(400);
  const grande = xml.toString('utf8').replace('Licenciamento de software de gestao (exemplo)', longo);
  const nota = prepararNFSe(grande);
  assert.equal(Array.from(nota.exibicaoDescServ).length, 1300);
  assert.ok(nota.exibicaoDescServ.endsWith('...'));
  assert.equal(nota.textoDescServOriginal.length, longo.trim().length);

  const compl = xml.toString('utf8').replace('Documento de teste sem valor fiscal.', 'x'.repeat(5000));
  const n2 = prepararNFSe(compl);
  assert.ok(n2.exibicaoCompl.includes('...'));
  assert.ok(n2.exibicaoCompl.endsWith(n2.exibicaoLinhaTributos), 'a linha de totais deve ficar íntegra');
});

test('gera PDF válido, com e sem canhoto', async () => {
  const comCanhoto = await gerarDanfse(xml);
  const semCanhoto = await gerarDanfse(xml, { canhoto: false });
  for (const pdf of [comCanhoto, semCanhoto]) {
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.match(pdf.subarray(-16).toString(), /%%EOF/);
    assert.ok(pdf.length > 20_000);
  }
  assert.notDeepEqual(comCanhoto, semCanhoto);
});

test('a saída é determinística', async () => {
  assert.deepEqual(await gerarDanfse(xml), await gerarDanfse(xml));
});

test('aceita string, Buffer, BOM e CRLF', async () => {
  const texto = xml.toString('utf8');
  const a = await gerarDanfse(texto);
  const b = await gerarDanfse(`﻿${texto.replaceAll('\n', '\r\n')}`);
  assert.deepEqual(a, b);
});

test('aceita Uint8Array puro (sem Buffer), como no navegador', async () => {
  const puro = new Uint8Array(xml); // cópia: já não é um Buffer
  assert.equal(Buffer.isBuffer(puro), false);
  assert.deepEqual(await gerarDanfse(puro), await gerarDanfse(xml));
});

test('o limite de tamanho conta bytes em UTF-8, não caracteres', async () => {
  const xmlGrande = `<NFSe>${'ç'.repeat(600)}</NFSe>`; // ~620 caracteres, ~1.220 bytes
  await assert.rejects(gerarDanfse(xmlGrande, { maxBytes: 1000 }), (e) => e instanceof XmlInvalidoError && /exceeds maximum size/.test(e.message));
});

test('definirLocalidades troca o catálogo de municípios (necessário no navegador)', () => {
  const real = JSON.parse(readFileSync(new URL('../data/localidades.json', import.meta.url), 'utf8'));
  try {
    definirLocalidades({ estados: [{ codigo: '99', sigla: 'ZZ' }], municipios: [{ codigo: '9999999', nome: 'Cidade Teste', ufCodigo: '99' }] });
    assert.deepEqual(buscarMunicipio('9999999'), { nome: 'Cidade Teste', uf: 'ZZ' });
    assert.equal(buscarMunicipio(real.municipios[0].codigo), null, 'o catálogo anterior foi substituído');
  } finally {
    definirLocalidades(real); // devolve o catálogo real para os demais testes
  }
  assert.equal(buscarMunicipio(real.municipios[0].codigo).nome, real.municipios[0].nome);
});

test('rejeita entradas inválidas', async () => {
  await assert.rejects(gerarDanfse(''), XmlInvalidoError);
  await assert.rejects(gerarDanfse('   '), /empty/);
  await assert.rejects(gerarDanfse('<outra/>'), /expected NFSe/);
  await assert.rejects(gerarDanfse(xml.toString().replace('<NFSe ', '<!DOCTYPE NFSe [<!ENTITY x "y">]><NFSe ')), /DTD or entity/);
  await assert.rejects(gerarDanfse(xml.toString().replace(/Id="NFS[0-9]+"/, 'Id=""')), /Id is empty/);
  await assert.rejects(gerarDanfse(xml, { maxBytes: 10 }), /exceeds maximum size/);
  await assert.rejects(gerarDanfse(xml, { maxBytes: 0 }), /invalid XML max input size/);
  await assert.rejects(gerarDanfse(xml, { stc: 7 }), RangeError);
});

test('stc mapeia para a situação da nota', async () => {
  const cancelada = await gerarDanfse(xml, { stc: 2 });
  assert.notDeepEqual(cancelada, await gerarDanfse(xml));
  assert.deepEqual(cancelada, await gerarDanfse(xml, { situacao: SITUACAO.CANCELADA }));
});

test('caracteres fora do WinAnsi viram "?" e controles são descartados', () => {
  assert.equal(paraWinAnsi('Preço “ok” – € ≥ 日本 😀\tfim'), 'Preço “ok” – € ? ?? ?fim');
});

test('& soltos são escapados e referências numéricas decodificadas', () => {
  assert.equal(sanitizarAmpersand('A & B &amp; C &#233; &foo;'), 'A &amp; B &amp; C &#233; &amp;foo;');
  assert.equal(decodificarReferenciasNumericas('&#233;&#x41;&#60;&#0;'), 'éA&lt;&#0;');
});
