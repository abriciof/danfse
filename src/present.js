// Mapeamento da NFS-e preparada para o documento de apresentação (sem I/O).
// Port de internal/service/danfse_presenter.go (Receita Federal do Brasil, MIT).
import * as f from './format.js';

const nz = (v) => v ?? 0; // ponteiro nil -> 0 (ptrFloat do Go)
const t = (s) => String(s ?? '').trim();

function combinarComBarra(...valores) {
  const partes = valores.map((v) => f.tracoSeVazio(v));
  return partes.some((p) => p !== '-') ? partes.join(' / ') : '-';
}

function combinarValoresComBarra(...valores) {
  const partes = [];
  let temInformacao = false;
  for (const v of valores) {
    const aparado = t(v);
    if (aparado === '') {
      partes.push('-');
    } else {
      partes.push(v);
      if (aparado !== '-') temInformacao = true;
    }
  }
  return temInformacao ? partes.join(' / ') : '-';
}

const codigoPaisOuBR = (s) => (t(s) === '' ? 'BR' : t(s).toUpperCase());

function codigoTributacao(nacional, municipal) {
  nacional = t(nacional);
  municipal = t(municipal);
  if (nacional === '') return municipal;
  if (municipal === '') return f.formatarCodigoTributacaoNacional(nacional);
  return `${f.formatarCodigoTributacaoNacional(nacional)} / ${municipal}`;
}

function suprimida(mensagem) {
  return { visivel: false, mensagemSupressao: mensagem };
}

function secaoDePessoa(titulo, p, { comIM = true } = {}) {
  const end = p.end;
  const endNac = end?.endNac;
  return {
    titulo,
    cnpjCpfNif: f.tracoSeVazio(f.formatarDocumento(f.primeiroNaoVazio(p.cnpj, p.cpf, p.nif))),
    inscricaoMunicipal: comIM ? f.tracoSeVazio(p.im) : '',
    telefone: f.tracoSeVazio(f.formatarTelefone(p.fone)),
    nome: f.tracoSeVazio(p.xNome),
    municipioUF: endNac ? f.formatarMunicipioUF(endNac.xMun, endNac.uf) : '-',
    codigoIBGECEP: endNac ? f.formatarCodigoIBGECEP(endNac.cMun, endNac.cep) : '-',
    endereco: end ? f.tracoSeVazio(f.montarEndereco(end.xLgr, end.nro, end.xCpl, end.xBairro)) : '-',
    email: f.tracoSeVazio(p.email),
    visivel: true,
  };
}

function montarEmitente(nota) {
  const dps = nota.infNFSe.dps.infDPS;
  const e = nota.infNFSe.emit;
  const en = e.enderNac;
  return {
    titulo: 'PRESTADOR / FORNECEDOR',
    cnpjCpfNif: f.tracoSeVazio(f.formatarDocumento(f.primeiroNaoVazio(e.cnpj, e.cpf, e.nif))),
    inscricaoMunicipal: f.tracoSeVazio(e.im),
    telefone: f.tracoSeVazio(f.formatarTelefone(e.fone)),
    nome: f.tracoSeVazio(e.xNome),
    municipioUF: f.formatarMunicipioUF(en.xMun, en.uf),
    codigoIBGECEP: f.formatarCodigoIBGECEP(en.cMun, en.cep),
    endereco: f.tracoSeVazio(f.montarEndereco(en.xLgr, en.nro, en.xCpl, en.xBairro)),
    email: f.tracoSeVazio(e.email),
    visivel: true,
    simplesNacional: dps.prest ? f.mapearOpcaoSimplesNacional(dps.prest.regTrib.opSimpNac) : '-',
    regimeApuracaoSN: dps.prest ? f.mapearRegimeApuracaoSN(dps.prest.regTrib.regApTribSN) : '-',
  };
}

function destinatarioEhTomador(dps) {
  const toma = dps.toma;
  const dest = dps.ibscbs?.dest;
  if (!toma || !dest) return false;
  return [[toma.cnpj, dest.cnpj], [toma.cpf, dest.cpf], [toma.nif, dest.nif]].some(([a, b]) => t(a) !== '' && a === b);
}

function montarDestinatario(dps) {
  const dest = dps.ibscbs?.dest;
  if (!dest) return { visivel: false };
  if (destinatarioEhTomador(dps)) return suprimida('O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO');
  return secaoDePessoa('DESTINATÁRIO DA OPERAÇÃO', dest, { comIM: false });
}

function montarPartes(nota) {
  const dps = nota.infNFSe.dps.infDPS;
  const tomador = dps.toma
    ? secaoDePessoa('TOMADOR / ADQUIRENTE', dps.toma)
    : suprimida('TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e');
  let destinatario = montarDestinatario(dps);
  if (!destinatario.visivel && !destinatario.mensagemSupressao) {
    destinatario = suprimida('DESTINATÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e');
  }
  const intermediario = dps.interm
    ? secaoDePessoa('INTERMEDIÁRIO DA OPERAÇÃO', dps.interm)
    : suprimida('INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e');
  return { emitente: montarEmitente(nota), tomador, destinatario, intermediario };
}

function montarTributacaoMunicipal(nota) {
  const inf = nota.infNFSe;
  const dps = inf.dps.infDPS;
  const trib = dps.valores.trib.tribMun ?? {
    tribISSQN: 0, tpRetISSQN: 0, cPaisResult: '', tpImunidade: 0,
    exigSusp: { tpSusp: 0, nProcesso: '' }, bm: { nBM: '', vRedBCBM: 0 },
  };
  let calculoBM = inf.valores.vCalcBM;
  if (calculoBM === 0) calculoBM = trib.bm.vRedBCBM;
  const regEsp = dps.prest ? dps.prest.regTrib.regEspTrib : 0;
  const exibirOpcionais = inf.valores.tpBM > 0 || inf.valores.vCalcBM > 0 || dps.valores.vDR > 0 || dps.valores.vDescIncond > 0;

  const r = {
    tribISSQN: f.mapearTributacaoISSQN(trib.tribISSQN),
    municipioUFPAISIncid: combinarComBarra(inf.xLocIncid, inf.xUFIncid, codigoPaisOuBR(trib.cPaisResult)),
    regEspTrib: f.mapearRegimeEspecialTributacao(regEsp),
    tpImunidade: f.mapearTipoImunidade(trib.tpImunidade),
    suspensaoExig: f.mapearSuspensaoExigibilidade(trib.exigSusp.tpSusp),
    nProcessoSusp: f.tracoSeVazio(trib.exigSusp.nProcesso),
    beneficioMunicipal: f.mapearTipoBeneficioMunicipal(inf.valores.tpBM),
    calculoBM: f.formatarValorMonetarioOuTraco(calculoBM),
    totalDeducoes: f.formatarValorMonetarioOuTraco(dps.valores.vDR),
    descontoIncond: f.formatarValorMonetarioOuTraco(dps.valores.vDescIncond),
    bcISSQN: f.formatarValorMonetarioOuTraco(inf.valores.vBC),
    aliqAplic: f.formatarNumeroPercentualOuTraco(nz(inf.valores.pAliqAplic)),
    retISSQN: f.mapearTipoRetencaoISSQN(trib.tpRetISSQN),
    issqnApurado: f.formatarValorMonetarioOuTraco(inf.valores.vISSQN),
    visivel: true,
  };
  if (!exibirOpcionais) {
    r.beneficioMunicipal = '-';
    r.calculoBM = '-';
    r.totalDeducoes = '-';
    r.descontoIncond = '-';
  }
  const temDados =
    (trib.tribISSQN !== 0 || t(inf.xLocIncid) !== '' || t(inf.xUFIncid) !== '' || t(trib.cPaisResult) !== '' ||
      regEsp !== 0 || trib.tpImunidade !== 0 || trib.exigSusp.tpSusp !== 0 || t(trib.exigSusp.nProcesso) !== '' ||
      inf.valores.tpBM !== 0 || calculoBM !== 0 || dps.valores.vDR !== 0 || dps.valores.vDescIncond !== 0 ||
      inf.valores.vBC !== 0 || inf.valores.pAliqAplic !== null || trib.tpRetISSQN !== 0 || inf.valores.vISSQN !== 0);
  if (!temDados) {
    r.visivel = false;
    r.mensagemSupressao = 'TRIBUTAÇÃO MUNICIPAL (ISSQN) - OPERAÇÃO NÃO SUJEITA AO ISSQN';
  }
  return r;
}

/** PIS/COFINS só aparecem para competência até 31/12/2026 (vazio ou inválida = exibe). */
function exibirPisCofins(dCompet) {
  if (dCompet === '') return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dCompet);
  if (!m) return true;
  const data = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  if (Number.isNaN(data) || new Date(data).getUTCMonth() !== +m[2] - 1) return true;
  return !(data > Date.UTC(2026, 11, 31));
}

function montarTributacaoFederal(nota) {
  const dps = nota.infNFSe.dps.infDPS;
  const fed = dps.valores.trib.tribFed ?? { vRetIRRF: 0, vRetCSLL: 0, vRetCP: 0, pisCofins: null };
  const r = {
    irrf: f.formatarValorMonetarioOuTraco(fed.vRetIRRF),
    contribPrevidRet: f.formatarValorMonetarioOuTraco(fed.vRetCP),
    contribSocRet: f.formatarValorMonetarioOuTraco(fed.vRetCSLL),
    pisDebito: '-',
    cofinsDebito: '-',
    descContribRet: '-',
    exibirPisCofins: exibirPisCofins(dps.dCompet),
    visivel: true,
  };
  if (fed.pisCofins) {
    const tpRet = fed.pisCofins.tpRetPisCofins;
    if (tpRet === 1) {
      // NT-008 v1.02 §2.4.5: tpRetPisCofins=1 => PIS/COFINS próprios = 0,00
      r.pisDebito = f.formatarValorMonetario(0);
      r.cofinsDebito = f.formatarValorMonetario(0);
      r.contribSocRet = f.formatarValorMonetario(fed.vRetCSLL + fed.pisCofins.vPis + fed.pisCofins.vCofins);
    } else {
      r.pisDebito = f.formatarValorMonetarioOuTraco(fed.pisCofins.vPis);
      r.cofinsDebito = f.formatarValorMonetarioOuTraco(fed.pisCofins.vCofins);
    }
    r.descContribRet = f.mapearTipoRetencaoPISCOFINS(tpRet);
  }
  return r;
}

function montarTributacaoIBSCBS(nota) {
  const inf = nota.infNFSe;
  const dps = inf.dps.infDPS;
  const vazio = {
    xLocalidadeIncid: '', uf: '', cLocalidadeIncid: '',
    valores: {
      vBC: 0, vCalcReeRepRes: 0,
      uf: { pIBSUF: null, pAliqEfetUF: null, pRedAliqUF: null },
      mun: { pIBSMun: null, pAliqEfetMun: null, pRedAliqMun: null },
      fed: { pCBS: null, pAliqEfetCBS: null, pRedAliqCBS: null },
    },
    totCIBS: { vIBSTot: 0, vIBSMun: null, vIBSUF: null, vCBS: 0, vTotNF: 0 },
  };
  const ibs = inf.ibscbs ?? vazio;
  let cst = '-';
  let cClassTrib = '-';
  let cIndOp = '-';
  if (inf.ibscbs && dps.ibscbs) {
    cst = f.tracoSeVazio(dps.ibscbs.cst);
    cClassTrib = f.tracoSeVazio(dps.ibscbs.cClassTrib);
    cIndOp = f.tracoSeVazio(dps.ibscbs.cIndOp);
  }
  const { valores: v, totCIBS: tot } = ibs;
  return {
    cstCClassTrib: combinarValoresComBarra(cst, cClassTrib),
    indOpCodIBGELocalidadeUF: combinarValoresComBarra(
      cIndOp, f.tracoSeVazio(ibs.cLocalidadeIncid), f.tracoSeVazio(ibs.xLocalidadeIncid), f.tracoSeVazio(ibs.uf)),
    exclusoesReducoesBC: f.formatarValorMonetarioOuTraco(nota.vExclusoesReducoesBC),
    bcPosExclusoes: f.formatarValorMonetarioOuTraco(v.vBC),
    redAliqIBSRedAliqCBS: combinarValoresComBarra(
      f.formatarPercentualOuTraco(nz(v.uf.pRedAliqUF)),
      f.formatarPercentualOuTraco(nz(v.mun.pRedAliqMun)),
      f.formatarPercentualOuTraco(nz(v.fed.pRedAliqCBS))),
    aliqIBSUFIBSMun: combinarValoresComBarra(
      f.formatarPercentualOuTraco(nz(v.uf.pIBSUF)), f.formatarPercentualOuTraco(nz(v.mun.pIBSMun))),
    aliqEfetMunIBS: f.formatarPercentualOuTraco(nz(v.mun.pAliqEfetMun)),
    valorMunIBS: f.formatarValorMonetarioOuTraco(nz(tot.vIBSMun)),
    aliqEfetEstIBS: f.formatarPercentualOuTraco(nz(v.uf.pAliqEfetUF)),
    valorEstIBS: f.formatarValorMonetarioOuTraco(nz(tot.vIBSUF)),
    valorTotalIBS: f.formatarValorMonetarioOuTraco(tot.vIBSTot),
    aliqCBS: f.formatarPercentualOuTraco(nz(v.fed.pCBS)),
    aliqEfetCBS: f.formatarPercentualOuTraco(nz(v.fed.pAliqEfetCBS)),
    valorTotalCBS: f.formatarValorMonetarioOuTraco(tot.vCBS),
    visivel: true,
  };
}

function montarTotais(nota) {
  const inf = nota.infNFSe;
  const v = inf.dps.infDPS.valores;
  const ibs = inf.ibscbs;
  const somaIBSCBS = ibs ? ibs.totCIBS.vIBSTot + ibs.totCIBS.vCBS : 0;
  return {
    valorOperacaoServico: f.formatarValorMonetario(v.vServ),
    descontoIncond: f.formatarValorMonetarioOuTraco(v.vDescIncond),
    descontoCond: f.formatarValorMonetarioOuTraco(v.vDescCond),
    totalRetencoes: f.formatarValorMonetarioOuTraco(inf.valores.vTotalRet),
    valorLiquido: f.formatarValorMonetario(inf.valores.vLiq),
    totalIBSCBS: !ibs || somaIBSCBS === 0 ? '-' : f.formatarValorMonetarioOuTraco(somaIBSCBS),
    valorLiquidoIBSCBS: !ibs || ibs.totCIBS.vTotNF === 0 ? '-' : f.formatarValorMonetarioOuTraco(ibs.totCIBS.vTotNF),
  };
}

/**
 * Converte a NFS-e preparada no documento de apresentação.
 * @param {object} nota resultado de prepararNFSe
 */
export function apresentar(nota) {
  const inf = nota.infNFSe;
  const dps = inf.dps.infDPS;
  const cs = dps.serv.cServ;
  return {
    marcaDagua: { texto: nota.marcaDagua, tamanhoFonte: 60, r: 0.35, g: 0.35, b: 0.35, angulo: 45, opacidade: 0.35 },
    cabecalho: {
      municipio: inf.emit.enderNac.xMun,
      uf: inf.emit.enderNac.uf,
      ambienteGerador: f.mapearAmbienteGerador(inf.ambGer),
      tipoAmbiente: f.mapearTipoAmbiente(dps.tpAmb),
    },
    acesso: {
      chaveAcesso: f.tracoSeVazio(inf.id.replaceAll('NFS', '')),
      codigoQR: inf.qrcode,
      numeroNFSe: f.tracoSeVazio(inf.nNFSe),
      competencia: f.formatarData(dps.dCompet),
      dataHoraEmissaoNFSe: f.formatarDataHora(inf.dhProc),
      numeroDPS: f.tracoSeVazio(dps.nDPS),
      serieDPS: f.tracoSeVazio(dps.serie),
      dataHoraEmissaoDPS: f.formatarDataHora(dps.dhEmi),
      tipoEmitente: f.mapearTipoEmitente(dps.tpEmit),
      situacao: f.mapearCStat(inf.cStat),
      finalidade: dps.ibscbs && dps.ibscbs.finNFSe !== null ? f.mapearFinalidadeNFSe(dps.ibscbs.finNFSe) : '-',
    },
    partes: montarPartes(nota),
    servico: {
      codigoTribNacMun: codigoTributacao(cs.cTribNac, cs.cTribMun),
      codigoNBS: f.tracoSeVazio(f.formatarNBS(cs.cNBS)),
      localPrestacaoUF: combinarComBarra(inf.xLocPrestacao, dps.serv.locPrest.uf, codigoPaisOuBR(dps.serv.locPrest.cPaisPrestacao)),
      xTribNac: f.tracoSeVazio(f.primeiroNaoVazio(inf.xTribMun, inf.xTribNac)),
      descServ: nota.exibicaoDescServ,
      descServOriginal: nota.textoDescServOriginal,
    },
    tributacoes: {
      municipal: montarTributacaoMunicipal(nota),
      federal: montarTributacaoFederal(nota),
      ibscbs: montarTributacaoIBSCBS(nota),
    },
    totais: montarTotais(nota),
    informacoesComplementares: {
      conteudo: nota.exibicaoCompl,
      conteudoOriginal: nota.textoComplOriginal,
      linhaTributos: nota.exibicaoLinhaTributos,
      visivel: true,
    },
    canhoto: { visivel: true },
  };
}
