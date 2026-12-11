// Enriquecimento do modelo da NFS-e (municípios, QR Code, textos).
// Port de internal/service/danfse_preparation.go e danfse_tax_totals.go (Receita Federal do Brasil, MIT).
import { lerNFSe } from './parse.js';
import { buscarMunicipio } from './localidades.js';
import { formatarMoeda, formatarPercentual } from './format.js';
import { truncarComReticencias } from './texto.js';

const MAX_CARACTERES_DESCRICAO = 1300;
const MAX_CARACTERES_INFO_COMPL = 2000;
const CONSULTA_PUBLICA_BASE_URL = 'https://www.nfse.gov.br';

export const SITUACAO = Object.freeze({ VALIDA: 'valida', SUBSTITUIDA: 'substituida', CANCELADA: 'cancelada' });

export function situacaoPorSTC(stc) {
  return { 0: SITUACAO.VALIDA, 1: SITUACAO.SUBSTITUIDA, 2: SITUACAO.CANCELADA }[stc];
}

export function marcaDagua(situacao) {
  if (situacao === SITUACAO.CANCELADA) return 'CANCELADA';
  if (situacao === SITUACAO.SUBSTITUIDA) return 'SUBSTITUÍDA';
  return '';
}

function resolverMunicipio(codigo) {
  if (!codigo) return null;
  const n = Number.parseInt(codigo, 10);
  if (!/^[+-]?\d+$/.test(codigo) || Number.isNaN(n)) return null;
  return buscarMunicipio(n);
}

function enriquecerMunicipios(nota) {
  const inf = nota.infNFSe;
  const dps = inf.dps.infDPS;
  const aplicar = (codigo, alvo, campoNome, campoUF) => {
    const m = resolverMunicipio(codigo);
    if (m) {
      if (campoNome) alvo[campoNome] = m.nome;
      alvo[campoUF] = m.uf;
    }
  };
  aplicar(inf.cLocIncid, inf, 'xLocIncid', 'xUFIncid');
  aplicar(inf.emit.enderNac.cMun, inf.emit.enderNac, 'xMun', 'uf');
  if (dps.toma?.end?.endNac) aplicar(dps.toma.end.endNac.cMun, dps.toma.end.endNac, 'xMun', 'uf');
  if (dps.ibscbs?.dest?.end?.endNac) aplicar(dps.ibscbs.dest.end.endNac.cMun, dps.ibscbs.dest.end.endNac, 'xMun', 'uf');
  if (dps.interm?.end?.endNac) aplicar(dps.interm.end.endNac.cMun, dps.interm.end.endNac, 'xMun', 'uf');
  if (inf.ibscbs) aplicar(inf.ibscbs.cLocalidadeIncid, inf.ibscbs, 'xLocalidadeIncid', 'uf');
  aplicar(dps.serv.locPrest.cLocPrestacao, dps.serv.locPrest, null, 'uf');
}

function calcularExclusoesReducoesBC(nota) {
  const inf = nota.infNFSe;
  const v = inf.dps.infDPS.valores;
  let total = v.vDescIncond + inf.valores.vISSQN + inf.valores.vCalcDR;
  if (inf.ibscbs) total += inf.ibscbs.valores.vCalcReeRepRes;
  const pc = v.trib.tribFed?.pisCofins;
  if (pc) total += pc.vPis + pc.vCofins;
  nota.vExclusoesReducoesBC = total;
}

/** Linha fixa de totais aproximados de tributos (Lei 12.741/2012). */
export function montarLinhaTotaisTributos(nota) {
  const tot = nota.infNFSe.dps.infDPS.valores.trib.totTrib;
  const { fed, est, mun } = tot.vTotTrib;
  const prefixo = 'Totais aproximados dos Tributos cfe. Lei nº 12.741/2012:';
  if (fed > 0 || est > 0 || mun > 0) {
    return `${prefixo} Federais: ${formatarMoeda(fed)}; Estaduais: ${formatarMoeda(est)}; Municipais: ${formatarMoeda(mun)};`;
  }
  const p = tot.pTotTrib;
  if (p.fed > 0 || p.est > 0 || p.mun > 0) {
    return `${prefixo} Federais: ${formatarPercentual(p.fed)}; Estaduais: ${formatarPercentual(p.est)}; Municipais: ${formatarPercentual(p.mun)};`;
  }
  return `${prefixo} Federais: R$ 0,00; Estaduais: R$ 0,00; Municipais: R$ 0,00;`;
}

function montarTextoCompl(nota) {
  const dps = nota.infNFSe.dps.infDPS;
  const ic = dps.serv.infoCompl;
  let inscImob = dps.serv.obra.inscImobFisc.trim();
  if (inscImob === '' && dps.ibscbs?.imovel) inscImob = dps.ibscbs.imovel.inscImobFisc.trim();
  const itemPed = ic.gItemPed.map((i) => i.xItemPed.trim()).filter((v) => v !== '').join(', ');
  const grupos = [
    [['Inf. Cont.:', ic.xInfComp.trim()]],
    [['NFS-e Subst.:', dps.subst.chSubstda.trim()]],
    [['Doc. Ref.:', ic.docRef.trim()]],
    [['Cod. Obra:', dps.serv.obra.cObra.trim()], ['Insc. Imob.:', inscImob]],
    [['Cod. Evt.:', dps.serv.atvEvento.idAtvEvt.trim()]],
    [['Doc. Tec.:', ic.idDocTec.trim()]],
    [['Núm. Ped.:', ic.xPed.trim()], ['Item Ped.:', itemPed], ['Inf. A. T. Mun.:', ic.xOutInf.trim()]],
  ];
  return grupos.flat().filter(([, valor]) => valor !== '').map(([rotulo, valor]) => `${rotulo} ${valor}`).join(' | ');
}

/** Regra da NT-008: reticências no texto complementar e linha de totais sempre íntegra. */
function truncarComplPreservandoTotais(textoBase, linhaTributos, limite) {
  if (textoBase === '') return linhaTributos;
  const r = Array.from(textoBase);
  if (r.length <= limite - 3) return linhaTributos === '' ? textoBase : `${textoBase} | ${linhaTributos}`;
  const limiteDescricao = Math.max(0, limite - 3);
  const descricao = `${r.slice(0, limiteDescricao).join('').replace(/[ \n]+$/, '')}...`;
  return linhaTributos === '' ? descricao : `${descricao} | ${linhaTributos}`;
}

function calcularLinhas(nota) {
  const descricao = nota.infNFSe.dps.infDPS.serv.cServ.xDescServ.trim();
  const base = montarTextoCompl(nota);
  const linhaTributos = montarLinhaTotaisTributos(nota);
  nota.textoDescServOriginal = descricao;
  nota.textoComplOriginal = base === '' ? linhaTributos : `${base} | ${linhaTributos}`;
  nota.exibicaoDescServ = truncarComReticencias(descricao, MAX_CARACTERES_DESCRICAO - 3);
  nota.exibicaoLinhaTributos = linhaTributos;
  nota.exibicaoCompl = truncarComplPreservandoTotais(base, linhaTributos, MAX_CARACTERES_INFO_COMPL);
}

/**
 * Lê e prepara a NFS-e para a apresentação.
 * @param {string|Buffer} xml
 * @param {string} situacao um valor de SITUACAO
 * @param {{maxBytes?: number}} [opcoes]
 */
export function prepararNFSe(xml, situacao = SITUACAO.VALIDA, opcoes = {}) {
  const nota = lerNFSe(xml, opcoes);
  nota.marcaDagua = marcaDagua(situacao);
  const chave = nota.infNFSe.id.replaceAll('NFS', '');
  nota.infNFSe.qrcode = `${CONSULTA_PUBLICA_BASE_URL}/ConsultaPublica/?tpc=1&chave=${encodeURIComponent(chave).replaceAll('%20', '+')}`;
  enriquecerMunicipios(nota);
  calcularExclusoesReducoesBC(nota);
  calcularLinhas(nota);
  return nota;
}
