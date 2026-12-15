// Renderização direta do documento de apresentação em PDF (pdfkit, sem navegador).
// Port de internal/renderer/{renderer,text}.go (Receita Federal do Brasil, MIT).
// Coordenadas internas em pontos PDF com origem no canto inferior esquerdo (como no Folio);
// o adaptador `Pagina` converte para a origem superior esquerda do pdfkit.
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { L } from './labels.js';
import * as g from './layout.js';

const LOGO = new URL('../assets/logo-nfse.png', import.meta.url);
let logoPersonalizado = null;

/** Entrega os bytes do logotipo (obrigatório no navegador; no Node é lido do pacote). */
export function definirLogo(bytes) {
  logoPersonalizado = ArrayBuffer.isView(bytes) ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes;
}

/** Junta os pedaços do PDF: Buffer no Node, Uint8Array no navegador. */
function juntar(partes) {
  if (typeof Buffer !== 'undefined') return Buffer.concat(partes);
  const saida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let deslocamento = 0;
  for (const p of partes) { saida.set(p, deslocamento); deslocamento += p.length; }
  return saida;
}
const ELLIPSIS = '...';
const ASCENT_HELVETICA = 0.718; // Ascender do AFM Helvetica / Helvetica-Bold

const trimEspacos = (s) => s.replace(/^[\s]+|[\s]+$/g, '');

class Pagina {
  constructor(doc) {
    this.doc = doc;
    this.regular = 'Helvetica';
    this.bold = 'Helvetica-Bold';
    // O Folio mede o texto COM kerning, mas desenha SEM. Guardamos os pares de kerning de cada
    // fonte e só os ativamos durante a medição.
    this.kern = {};
    for (const nome of [this.regular, this.bold]) {
      doc.font(nome);
      const afm = doc._font?.font;
      this.kern[nome] = afm?.kernPairs ?? {};
      if (afm) afm.kernPairs = {};
    }
  }

  y(pdfY) {
    return g.pageHeightPt - pdfY;
  }

  /** MeasureString do Folio: largura COM kerning. */
  largura(valor, fonte, size) {
    valor = valor.replaceAll('\n', ' '); // o Folio mede a quebra de linha como um espaço
    this.doc.font(fonte).fontSize(size);
    const afm = this.doc._font?.font;
    if (!afm) return this.doc.widthOfString(valor);
    afm.kernPairs = this.kern[fonte];
    try {
      return this.doc.widthOfString(valor);
    } finally {
      afm.kernPairs = {};
    }
  }


  /** Maior prefixo (em caracteres) cuja largura cabe em `width`. */
  prefixoQueCabe(valor, fonte, size, width) {
    const chars = Array.from(valor);
    let acumulado = '';
    let usados = 0;
    for (const c of chars) {
      if (this.largura(acumulado + c, fonte, size) > width) break;
      acumulado += c;
      usados += c.length;
    }
    return usados;
  }

  line(x1, y1, x2, y2, w, cor) {
    this.doc.save().lineWidth(w).strokeColor(cor.map((c) => c * 255)).moveTo(x1, this.y(y1)).lineTo(x2, this.y(y2)).stroke().restore();
  }

  rect(x, y, w, h, lw, cor) {
    this.doc.save().lineWidth(lw).strokeColor(cor.map((c) => c * 255)).rect(x, this.y(y + h), w, h).stroke().restore();
  }

  rectFilled(x, y, w, h, cor) {
    this.doc.save().fillColor(cor.map((c) => c * 255)).rect(x, this.y(y + h), w, h).fill().restore();
  }

  image(arquivo, x, y, w, h) {
    this.doc.image(arquivo, x, this.y(y + h), { width: w, height: h });
  }

  /** Texto com a linha de base em `y` (PDF, origem inferior). */
  addText(valor, fonte, size, x, y, cor = g.blackRGB) {
    this.doc.font(fonte).fontSize(size).fillColor(cor.map((c) => c * 255));
    this.doc.text(valor, x, this.y(y), { baseline: 'alphabetic', lineBreak: false });
    this.doc.fillColor([0, 0, 0]);
  }
}

// ---- Texto: medição, quebra e truncamento ----

function baselineFromTop(topCM, size) {
  return g.topToPDFY(topCM) - ASCENT_HELVETICA * size - size * g.standardFontBaselineAdjustment;
}

export class Renderer {
  constructor(p) {
    this.p = p;
    this.regular = p.regular;
    this.bold = p.bold;
  }

  text(valor, x, y, size, fonte, cor) {
    if (valor.trim() === '') return;
    this.p.addText(valor, fonte, size, x, y, cor);
  }

  textTop(valor, x, topCM, size, fonte, cor) {
    this.text(valor, x, baselineFromTop(topCM, size), size, fonte, cor);
  }

  centerText(valor, x, top, width, size, fonte, cor) {
    const w = this.p.largura(valor, fonte, size);
    this.p.addText(valor, fonte, size, x + (width - w) / 2, baselineFromTop(top, size), cor);
  }

  /** Largura que cabe, quebrando no último espaço (nextTextLine/PrefixFit do Go). */
  proximaLinha(texto, fonte, size, width) {
    const fitBytes = this.p.prefixoQueCabe(texto, fonte, size, width);
    if (fitBytes <= 0) return ['', 0];
    let parte = trimEspacos(texto.slice(0, fitBytes));
    let consumido = fitBytes;
    if (fitBytes < texto.length) {
      const ultimo = Math.max(parte.lastIndexOf(' '), parte.lastIndexOf('\n'));
      if (ultimo > 0) {
        parte = trimEspacos(parte.slice(0, ultimo));
        consumido = texto.slice(0, ultimo).replace(/[ \n]+$/, '').length;
      }
    }
    return [parte, consumido];
  }

  truncateText(texto, fonte, size, maxWidth) {
    if (texto === '') return texto;
    if (this.p.largura(texto, fonte, size) <= maxWidth) return texto;
    const runas = Array.from(texto);
    let lo = 0;
    let hi = runas.length - 1;
    let melhor = '';
    while (lo <= hi) {
      const meio = Math.floor((lo + hi) / 2);
      const cand = runas.slice(0, meio).join('').replace(/ +$/, '') + ELLIPSIS;
      if (this.p.largura(cand, fonte, size) <= maxWidth) {
        melhor = cand;
        lo = meio + 1;
      } else {
        hi = meio - 1;
      }
    }
    return melhor === ELLIPSIS ? '' : melhor;
  }

  fit(valor, fonte, size, width) {
    return this.p.largura(valor, fonte, size) <= width ? valor : this.truncateText(valor, fonte, size, width);
  }

  /** Divide o texto em linhas (sem limite). */
  dividirLinhas(texto, width, size) {
    const linhas = [];
    let resto = trimEspacos(texto);
    while (resto !== '') {
      const fitBytes = this.p.prefixoQueCabe(resto, this.regular, size, width);
      if (fitBytes <= 0) break;
      let parte = trimEspacos(resto.slice(0, fitBytes));
      if (fitBytes < resto.length) {
        const n = Math.max(parte.lastIndexOf(' '), parte.lastIndexOf('\n'));
        if (n > 0) parte = trimEspacos(parte.slice(0, n));
      }
      if (parte === '') break;
      linhas.push(parte);
      resto = trimEspacos(resto.slice(parte.length));
    }
    return linhas;
  }

  medirLinhas(texto, width, size) {
    return this.dividirLinhas(texto, width, size).length;
  }

  truncateLines(texto, width, size, maxLines) {
    const linhas = this.dividirLinhas(texto, width, size);
    const usadas = linhas.slice(0, maxLines);
    let resultado = usadas.join('\n');
    if (linhas.length > maxLines) resultado = `${resultado.replace(/[ \n]+$/, '')}${ELLIPSIS}`;
    return resultado;
  }

  wrapText(valor, x, top, width, size, fonte, maxLines) {
    if (maxLines <= 0) return;
    const alturaLinha = size * 1.2;
    let resto = trimEspacos(valor);
    for (let linha = 0; linha < maxLines && resto !== ''; linha++) {
      let [parte, consumido] = this.proximaLinha(resto, fonte, size, width);
      if (parte === '' || consumido === 0) break;
      if (linha === maxLines - 1 && consumido < resto.length) {
        parte = this.truncateText(parte + ELLIPSIS, fonte, size, width);
      }
      this.textTop(parte, x, top + (alturaLinha * linha) / g.cmPt, size, fonte);
      resto = trimEspacos(resto.slice(consumido));
    }
  }

  // ---- Campos ----

  desenharCelula(x, topCM, widthCM, rotulo, valor, estilo) {
    const recuoEsq = g.cm(estilo.recuoEsquerdoCM);
    const recuoDir = g.cm(estilo.recuoDireitoCM);
    const largura = widthCM * g.cmPt - recuoEsq - recuoDir;
    if (estilo.sombreado) {
      this.p.rectFilled(x, g.topToPDFY(topCM + estilo.sombreadoTopCM + estilo.sombreadoAlturaCM),
        widthCM * g.cmPt, estilo.sombreadoAlturaCM * g.cmPt, g.grayHeaderRGB);
    }
    if (rotulo !== '') {
      this.textTop(this.fit(rotulo, this.bold, estilo.tamanhoRotuloPt, largura), x + recuoEsq, topCM + estilo.offsetRotuloCM, estilo.tamanhoRotuloPt, this.bold);
    }
    const v = valor.trim() === '' ? '-' : valor;
    this.textTop(this.fit(v, this.regular, estilo.tamanhoValorPt, largura), x + recuoEsq, topCM + estilo.offsetValorCM, estilo.tamanhoValorPt, this.regular);
  }

  campo(x, topCM, widthCM, rotulo, valor, sombreado = false) {
    this.desenharCelula(x, topCM, widthCM, rotulo, valor, sombreado ? g.estiloCampoSombreado : g.estiloCampo);
  }

  campoIdentificacao(x, topCM, widthCM, rotulo, valor, sombreado) {
    this.desenharCelula(x, topCM, widthCM, rotulo, valor, sombreado ? g.estiloIdentificacaoSombreada : g.estiloIdentificacao);
  }

  /** Atalho: campo na coluna `col` com largura de `n` colunas. */
  col(col, n, topCM, rotulo, valor, sombreado = false) {
    this.campo(g.colunaX(col), topCM, g.larguraColunas(col, n) / g.cmPt, rotulo, valor, sombreado);
  }

  multiplasLinhas(x, topCM, width, height, rotulo, valor, size) {
    const recuo = g.cm(g.fieldTextInsetCM);
    if (rotulo !== '') this.textTop(rotulo, x + recuo, topCM, g.labelSizePt, this.bold);
    this.wrapText(valor, x + recuo, topCM + 0.30, width - 2 * recuo, size, this.regular, Math.max(1, Math.floor(height / (size * 1.2))));
  }

  tituloSecao(topCM, titulo, alturaCM, sombreado) {
    const y = g.topToPDFY(topCM);
    const h = alturaCM * g.cmPt;
    if (sombreado) this.p.rectFilled(g.bodyLeft(), y - h, g.col1CM * g.cmPt, h, g.grayHeaderRGB);
    this.textTop(titulo, g.bodyLeft() + g.cm(g.fieldTextInsetCM), topCM + g.sectionTitleOffsetCM, g.titleSizePt, this.bold);
    this.p.line(g.bodyLeft(), y, g.bodyRight(), y, 0.5, g.blackRGB);
  }

  secao(topCM, titulo, alturaCM = g.normalSectionHeightCM) {
    this.tituloSecao(topCM, titulo, alturaCM, true);
  }

  blocoSuprimido(topCM, valor, alturaCM = g.suppressedMunicipalBlockHeightCM) {
    const bottom = topCM + alturaCM;
    this.p.line(g.bodyLeft(), g.topToPDFY(topCM), g.bodyRight(), g.topToPDFY(topCM), 0.5, g.blackRGB);
    this.p.line(g.bodyLeft(), g.topToPDFY(bottom), g.bodyRight(), g.topToPDFY(bottom), 0.5, g.blackRGB);
    const size = 7.5;
    const width = g.bodyRight() - g.bodyLeft() - 2;
    const texto = this.fit(valor, this.regular, size, width);
    const textTop = topCM + (alturaCM - size / g.cmPt) / 2;
    this.centerText(texto, g.bodyLeft() + 1, textTop, width, size, this.regular);
  }

  secaoParte(topCM, titulo, p, variante) {
    this.secao(topCM, titulo);
    const colunasId = variante === 'destinatario' ? 2 : 1;
    this.col(1, colunasId, topCM, L.cnpjCpfNif, p.cnpjCpfNif);
    if (variante !== 'destinatario') this.col(2, 1, topCM, L.indicadorMunicipal, p.inscricaoMunicipal);
    this.col(3, 1, topCM, L.telefone, p.telefone);
    this.col(0, 2, topCM + g.partyRowStepCM, L.nomeEmpresarial, p.nome);
    this.col(2, 1, topCM + g.partyRowStepCM, L.municipioUF, p.municipioUF);
    this.col(3, 1, topCM + g.partyRowStepCM, L.codigoIBGECEP, p.codigoIBGECEP);
    this.col(0, 2, topCM + 2 * g.partyRowStepCM, L.endereco, p.endereco);
    this.col(2, 2, topCM + 2 * g.partyRowStepCM, L.email, p.email);
    if (variante === 'prestador') {
      this.col(0, 2, topCM + 3 * g.partyRowStepCM, L.simplesNacional, p.simplesNacional);
      this.col(2, 2, topCM + 3 * g.partyRowStepCM, L.regimeApuracaoSN, p.regimeApuracaoSN);
    }
  }

  // ---- Informações complementares ----

  selecionarConteudoComplementar(doc) {
    const ic = doc.informacoesComplementares;
    const src = ic.conteudo === '' ? ic.conteudoOriginal : ic.conteudo;
    if (src === '') return ic.linhaTributos;
    if (src.includes(ic.linhaTributos)) return src;
    return ic.linhaTributos !== '' ? `${src} | ${ic.linhaTributos}` : src;
  }

  ajustarInformacoesComplementares(texto, linhaTributos, width, size, maxLines) {
    if (this.medirLinhas(texto, width, size) <= maxLines) return texto;
    if (linhaTributos !== '' && texto.endsWith(linhaTributos)) {
      const prefixo = texto.slice(0, texto.length - linhaTributos.length);
      const sufixo = ` | ${linhaTributos}`;
      const runas = Array.from(prefixo);
      let lo = 0;
      let hi = runas.length - 1;
      let melhor = '';
      while (lo <= hi) {
        const meio = Math.floor((lo + hi) / 2);
        const cand = runas.slice(0, meio).join('').replace(/ +$/, '') + ELLIPSIS + sufixo;
        if (this.medirLinhas(cand, width, size) <= maxLines) {
          melhor = cand;
          lo = meio + 1;
        } else {
          hi = meio - 1;
        }
      }
      return melhor !== '' ? melhor : linhaTributos;
    }
    return this.truncateLines(texto, width, size, maxLines);
  }

  // ---- Blocos da página ----

  cabecalho(doc) {
    this.p.rectFilled(g.bodyLeft(), g.topToPDFY(0.30 + 1.16), g.cm(20.40), g.cm(1.16), g.grayHeaderRGB);
    this.p.image(logoPersonalizado ?? LOGO, g.cm(0.49), g.topToPDFY(0.44 + 0.85), g.cm(4.00), g.cm(0.85));
    this.centerText(L.danfseVersao, 5.41 * g.cmPt, 0.35, 10.19 * g.cmPt, g.titleSizePt + 2, this.bold);
    this.centerText(L.documentoAuxiliar, 5.41 * g.cmPt, 0.65, 10.19 * g.cmPt, g.titleSizePt + 2, this.bold);
    if (doc.cabecalho.tipoAmbiente === 'Homologação') {
      this.centerText(L.semValidadeJuridica, 5.41 * g.cmPt, 0.95, 10.19 * g.cmPt, 9, this.bold, g.redRGB);
    }
    this.textTop(`Município: ${doc.cabecalho.municipio} - ${doc.cabecalho.uf}`, g.gridX4(), 0.45, 8, this.regular);
    this.textTop(`Ambiente Gerador: ${doc.cabecalho.ambienteGerador}`, g.gridX4(), 0.97, 6, this.regular);
    this.textTop(`Tipo de Ambiente: ${doc.cabecalho.tipoAmbiente}`, g.gridX4(), 1.22, 6, this.regular);
    this.p.line(g.bodyLeft(), g.topToPDFY(1.48), g.bodyRight(), g.topToPDFY(1.48), 0.5, g.blackRGB);
  }

  desenharQRCode(codigo) {
    let qr;
    try {
      // Como o Folio: um único segmento em modo byte, correção M (sem otimização numérica).
      qr = QRCode.create([{ data: codigo, mode: 'byte' }], { errorCorrectionLevel: 'M' });
    } catch {
      return;
    }
    const n = qr.modules.size;
    const lado = g.cm(g.qrSizeCM);
    const modulo = lado / n;
    const x0 = g.cm(g.qrLeftCM);
    const yTopo = g.topToPDFY(g.qrTopCM); // topo do QR (PDF)
    this.p.doc.save().fillColor([0, 0, 0]);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.modules.get(r, c)) {
          this.p.doc.rect(x0 + c * modulo, this.p.y(yTopo) + r * modulo, modulo + 0.01, modulo + 0.01);
        }
      }
    }
    this.p.doc.fill().restore();
  }

  infoNfse(doc) {
    const a = doc.acesso;
    this.desenharCelula(g.bodyLeft(), g.accessKeyTopCM, g.accessKeyWidthCM, L.chaveAcessoNfse, a.chaveAcesso, g.estiloAcesso);
    this.desenharQRCode(a.codigoQR);
    L.qr.forEach((linha, i) => this.textTop(linha, g.cm(g.qrTextLeftCM), g.qrTextTopCM + i * g.qrTextStepCM, 6, this.regular));
    const celula = (col, top, rotulo, valor) =>
      this.desenharCelula(g.colunaX(col), top, g.larguraColunas(col, 1) / g.cmPt, rotulo, valor, g.estiloAcesso);
    celula(0, g.nfseFieldsTopCM, L.numeroNFSe, a.numeroNFSe);
    celula(1, g.nfseFieldsTopCM, L.competenciaNFSe, a.competencia);
    celula(2, g.nfseFieldsTopCM, L.dataHoraEmissaoNFSe, a.dataHoraEmissaoNFSe);
    celula(0, g.dpsFieldsTopCM, L.numeroDPS, a.numeroDPS);
    celula(1, g.dpsFieldsTopCM, L.serieDPS, a.serieDPS);
    celula(2, g.dpsFieldsTopCM, L.dataHoraEmissaoDPS, a.dataHoraEmissaoDPS);
  }

  partes(doc, layout) {
    this.campoIdentificacao(g.bodyLeft(), 3.65, g.col1CM, L.emitenteNfse, doc.acesso.tipoEmitente, true);
    this.campoIdentificacao(g.gridX2(), 3.65, g.col2CM, L.situacaoNfse, doc.acesso.situacao, false);
    this.campoIdentificacao(g.gridX3(), 3.65, g.col3CM, L.finalidade, doc.acesso.finalidade, false);
    this.secaoParte(4.34, L.prestadorFornecedor, doc.partes.emitente, 'prestador');
    const blocos = [
      [layout.alturaTomador, L.tomadorAdquirente, doc.partes.tomador, 'tomador'],
      [layout.alturaDestinatario, L.destinatarioOperacao, doc.partes.destinatario, 'destinatario'],
      [layout.alturaIntermediario, L.intermediarioOperacao, doc.partes.intermediario, 'intermediario'],
    ];
    for (const [top, titulo, parte, variante] of blocos) {
      if (parte.visivel) this.secaoParte(top, titulo, parte, variante);
      else this.blocoSuprimido(top, parte.mensagemSupressao ?? '', g.suppressedPartyBlockHeightCM);
    }
  }

  servico(doc, descLines, layout) {
    const y = layout.serviceTop;
    const desc = doc.servico.descServ === '' ? doc.servico.descServOriginal : doc.servico.descServ;
    this.secao(y, L.servicoPrestado);
    this.col(1, 1, y, L.codigoTribNacMun, doc.servico.codigoTribNacMun);
    this.col(2, 1, y, L.codigoNBS, doc.servico.codigoNBS);
    this.col(3, 1, y, L.localPrestacao, doc.servico.localPrestacaoUF);
    this.textTop(
      this.truncateText(doc.servico.xTribNac, this.regular, g.valueSizePt, g.bodyRight() - g.bodyLeft() - g.cm(g.colGutterCM)),
      g.bodyLeft() + g.cm(g.fieldTextInsetCM), y + g.serviceTaxDescriptionOffsetCM, g.valueSizePt, this.regular);
    this.multiplasLinhas(g.bodyLeft(), y + g.serviceDescriptionOffsetCM, g.bodyRight() - g.bodyLeft(),
      descLines * g.lineStepCM * g.cmPt, L.descricaoServico, desc, g.valueSizePt);
  }

  tributacaoMunicipal(doc, layout, shift) {
    const mun = doc.tributacoes.municipal;
    const top = layout.municipalTop + shift;
    if (!mun.visivel) {
      this.blocoSuprimido(top, mun.mensagemSupressao, g.suppressedMunicipalBlockHeightCM);
      return;
    }
    const step = g.municipalRowStepCM;
    this.secao(top, L.tribMunicipal);
    this.col(1, 1, top, L.tipoTribIssqn, mun.tribISSQN);
    this.col(2, 2, top, L.municipioUFPAISSIssqn, mun.municipioUFPAISIncid);
    this.col(0, 1, top + step, L.regEspTribIssqn, mun.regEspTrib);
    this.col(1, 1, top + step, L.tpImunidadeIssqn, mun.tpImunidade);
    this.col(2, 1, top + step, L.suspensaoExigIssqn, mun.suspensaoExig);
    this.col(3, 1, top + step, L.numeroProcessoSusp, mun.nProcessoSusp);
    this.col(0, 1, top + 2 * step, L.beneficioMunicipal, mun.beneficioMunicipal);
    this.col(1, 1, top + 2 * step, L.calculoBM, mun.calculoBM);
    this.col(2, 1, top + 2 * step, L.totalDeducoes, mun.totalDeducoes);
    this.col(3, 1, top + 2 * step, L.descontoIncondicionado, mun.descontoIncond);
    this.col(0, 1, top + 3 * step, L.bcIssqn, mun.bcISSQN);
    this.col(1, 1, top + 3 * step, L.aliqAplicada, mun.aliqAplic);
    this.col(2, 1, top + 3 * step, L.retencaoIssqn, mun.retISSQN);
    this.col(3, 1, top + 3 * step, L.issqnApurado, mun.issqnApurado);
  }

  tributacaoFederal(doc, layout, shift) {
    const fed = doc.tributacoes.federal;
    const top = layout.federalTop + shift;
    this.secao(top, L.tribFederal);
    this.col(1, 1, top, L.irrf, fed.irrf);
    this.col(2, 1, top, L.contribPrevidRet, fed.contribPrevidRet);
    this.col(3, 1, top, L.contribSocRet, fed.contribSocRet);
    if (fed.exibirPisCofins) {
      this.col(0, 1, top + g.federalRowStepCM, L.pisDebito, fed.pisDebito);
      this.col(1, 1, top + g.federalRowStepCM, L.cofinsDebito, fed.cofinsDebito);
      this.col(2, 2, top + g.federalRowStepCM, L.descricaoContribRet, fed.descContribRet);
    }
  }

  tributacaoIBSCBS(doc, layout, shift) {
    const ibs = doc.tributacoes.ibscbs;
    const top = layout.ibsTop + shift;
    this.secao(top, L.tribIBSCBS);
    this.col(1, 1, top, L.cstCClassTrib, ibs.cstCClassTrib);
    this.col(2, 2, top, L.indOpCodIBGELocalidadeUF, ibs.indOpCodIBGELocalidadeUF);
    const r1 = top + g.ibsRowStepCM;
    this.col(0, 1, r1, L.exclusoesReducoesBC, ibs.exclusoesReducoesBC);
    this.col(1, 1, r1, L.bcPosExclusoes, ibs.bcPosExclusoes);
    this.col(2, 1, r1, L.redAliqIBSRedAliqCBS, ibs.redAliqIBSRedAliqCBS);
    this.col(3, 1, r1, L.aliqIBSUFIBSMun, ibs.aliqIBSUFIBSMun);
    const r2 = top + g.ibsSecondRowOffsetCM;
    this.col(0, 1, r2, L.aliqEfetMunIBS, ibs.aliqEfetMunIBS);
    this.col(1, 1, r2, L.valorMunIBS, ibs.valorMunIBS);
    this.col(2, 1, r2, L.aliqEfetEstIBS, ibs.aliqEfetEstIBS);
    this.col(3, 1, r2, L.valorEstIBS, ibs.valorEstIBS);
    const r3 = top + g.ibsThirdRowOffsetCM;
    this.col(0, 1, r3, L.valorTotalIBS, ibs.valorTotalIBS);
    this.col(1, 1, r3, L.aliqCBS, ibs.aliqCBS);
    this.col(2, 1, r3, L.aliqEfetCBS, ibs.aliqEfetCBS);
    this.col(3, 1, r3, L.valorTotalCBS, ibs.valorTotalCBS);
  }

  totais(doc, layout, shift) {
    const top = layout.totalsTop + shift;
    const t = doc.totais;
    this.secao(top, L.valorTotalNfse, g.totalSectionHeightCM);
    this.col(1, 1, top, L.valorOperacaoServico, t.valorOperacaoServico);
    this.col(2, 1, top, L.descontoIncondicionado, t.descontoIncond);
    this.col(3, 1, top, L.descontoCondicionado, t.descontoCond);
    const r = top + g.totalsRowStepCM;
    this.col(0, 1, r, L.totalRetencoes, t.totalRetencoes);
    this.col(1, 1, r, L.valorLiquidoNfse, t.valorLiquido);
    this.col(2, 1, r, L.totalIBSCBS, t.totalIBSCBS);
    this.col(3, 1, r, L.valorLiquidoIBSCBS, t.valorLiquidoIBSCBS, true);
  }

  informacoesComplementares(doc, layout, shift, linhas) {
    this.tituloSecao(layout.complementaryTop + shift, L.informacoesComplementares, g.complementarySectionHeightCM, false);
    const contentTop = layout.complementaryTop + g.complementaryContentOffsetCM + shift;
    let conteudo = this.selecionarConteudoComplementar(doc);
    conteudo = this.ajustarInformacoesComplementares(conteudo, doc.informacoesComplementares.linhaTributos,
      g.bodyRight() - g.bodyLeft() - 3, 6.5, linhas);
    this.multiplasLinhas(g.bodyLeft(), contentTop, g.bodyRight() - g.bodyLeft(), linhas * g.complementaryLineStepCM * g.cmPt, '', conteudo, 6.5);
  }

  canhoto(doc) {
    if (!doc.canhoto.visivel) return;
    const h = (top) => this.p.line(g.bodyLeft(), g.topToPDFY(top), g.bodyRight(), g.topToPDFY(top), 0.5, g.blackRGB);
    const v = (xCM) => this.p.line(xCM * g.cmPt, g.topToPDFY(g.yCanhotoCM), xCM * g.cmPt, g.topToPDFY(g.canhotoBottomCM), 0.5, g.blackRGB);
    h(g.yCanhotoCM);
    h(g.canhotoBottomCM);
    [0.30, g.colX2CM, g.colX3CM, 20.70].forEach(v);
    this.textTop(L.dataCientificacao, g.bodyLeft() + 2, 28.17, 6, this.bold);
    this.textTop(L.identificacaoAssinatura, g.gridX2() + 2, 28.17, 6, this.bold);
    this.textTop(L.numeroNFSeChave, g.gridX3() + 2, 28.17, 6, this.bold);
    this.wrapText(`${doc.acesso.numeroNFSe} / ${doc.acesso.chaveAcesso}`, g.gridX3() + 2, 28.47, g.bodyRight() - g.gridX3(), 6.5, this.regular, 2);
  }

  pagina(doc) {
    const layout = g.montarLayoutPagina(doc);
    const desc = doc.servico.descServ === '' ? doc.servico.descServOriginal : doc.servico.descServ;
    const largura = g.bodyRight() - g.bodyLeft() - 3;
    const descLines = this.medirLinhas(desc, largura, g.valueSizePt);
    const contentLines = this.medirLinhas(this.selecionarConteudoComplementar(doc), largura, 6.5);
    const alocacao = g.calcularAlocacaoTexto(layout, doc, descLines, contentLines);

    this.cabecalho(doc);
    this.infoNfse(doc);
    this.partes(doc, layout);
    this.servico(doc, alocacao.descriptionLines, layout);
    this.tributacaoMunicipal(doc, layout, alocacao.shiftCM);
    this.tributacaoFederal(doc, layout, alocacao.shiftCM);
    this.tributacaoIBSCBS(doc, layout, alocacao.shiftCM);
    this.totais(doc, layout, alocacao.shiftCM);
    this.informacoesComplementares(doc, layout, alocacao.shiftCM, alocacao.complementaryLines);
    this.canhoto(doc);
    this.p.rect(g.pageLeft(), g.pageHeightPt - g.pageBottom(), g.pageRight() - g.pageLeft(), g.pageBottom() - g.pageTop(), 1, g.blackRGB);
    this.marcaDagua(doc.marcaDagua);
  }

  /** Marca d'água diagonal (CANCELADA/SUBSTITUÍDA): linha de base no centro da página, girada em torno dele. */
  marcaDagua(m) {
    if (!m.texto) return;
    const { doc } = this.p;
    const w = this.p.largura(m.texto, this.regular, m.tamanhoFonte); // medida com kerning, como o Folio
    const cx = g.pageWidthPt / 2;
    const cy = g.pageHeightPt / 2;
    doc.save();
    doc.fillColor([m.r * 255, m.g * 255, m.b * 255]).fillOpacity(m.opacidade);
    doc.font(this.regular).fontSize(m.tamanhoFonte);
    doc.rotate(-m.angulo, { origin: [cx, cy] });
    doc.text(m.texto, cx - w / 2, cy, { baseline: 'alphabetic', lineBreak: false });
    doc.restore();
  }
}

// Fontes padrão do PDF (Helvetica) só têm o conjunto WinAnsi (cp1252). Como o Folio, cada caractere
// fora dele vira "?" e caracteres de controle (exceto a quebra de linha) são descartados.
const CP1252_EXTRAS = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

export function paraWinAnsi(texto) {
  let saida = '';
  for (const c of texto) {
    const n = c.codePointAt(0);
    if (n === 0x0a || (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || CP1252_EXTRAS.has(c)) saida += c;
    else if (n < 0x20) continue;
    else saida += '?';
  }
  return saida;
}

function sanitizarDocumento(valor, chave = '') {
  if (typeof valor === 'string') return chave === 'codigoQR' ? valor : paraWinAnsi(valor);
  if (Array.isArray(valor)) return valor.map((v) => sanitizarDocumento(v));
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, sanitizarDocumento(v, k)]));
  }
  return valor;
}

/**
 * Renderiza o documento de apresentação em PDF.
 * @returns {Promise<Buffer|Uint8Array>} Buffer no Node, Uint8Array no navegador
 */
export function renderizar(documento) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [g.pageWidthPt, g.pageHeightPt],
      margin: 0,
      autoFirstPage: true,
      compress: true,
      info: { Title: 'DANFSe', Creator: '@abriciof/danfse', Producer: '@abriciof/danfse', CreationDate: new Date(0) },
    });
    const partes = [];
    doc.on('data', (c) => partes.push(c));
    doc.on('end', () => resolve(juntar(partes)));
    doc.on('error', reject);
    try {
      new Renderer(new Pagina(doc)).pagina(sanitizarDocumento(documento));
      doc.end();
    } catch (e) {
      reject(e);
    }
  });
}
