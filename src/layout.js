// Constantes e cálculo de layout (página A4 única, grade em cm).
// Port de internal/renderer/layout.go e style.go (Receita Federal do Brasil, MIT).

export const pageWidthPt = 595.28;
export const pageHeightPt = 841.89;
export const cmPt = 72.0 / 2.54;

export const pageLeftCM = 0.15;
export const pageTopCM = 0.15;
export const pageRightCM = 20.85;
export const pageBottomCM = 29.55;

export const gridLeftCM = 0.30;
export const colX2CM = 5.41;
export const colX3CM = 10.51;
export const colX4CM = 15.62;
export const colXEndCM = 20.70;
export const qrLeftCM = 17.39;
export const qrTopCM = 1.58;
export const qrSizeCM = 1.90;
export const qrTextTopCM = 3.53;
export const qrTextStepCM = 0.21;
export const qrTextWidthCM = 4.72;
export const accessKeyTopCM = 1.48;
export const accessKeyWidthCM = 15.30;
export const nfseFieldsTopCM = 2.27;
export const dpsFieldsTopCM = 2.96;
export const qrTextLeftCM = qrLeftCM + (qrSizeCM - qrTextWidthCM) / 2;

export const fieldTextInsetCM = 0.08;
export const identificationTextInsetCM = fieldTextInsetCM;
export const identificationRowHeightCM = 0.69;
export const identificationLabelOffsetCM = 0.06;
export const identificationValueOffsetCM = 0.36;
export const identificationShadeTopCM = 0.015;
export const identificationShadeHeightCM = 0.675;
export const sectionTitleOffsetCM = 0.07;
export const partyRowStepCM = 0.64;
export const municipalRowStepCM = 0.65;
export const federalRowStepCM = 0.65;
export const ibsRowStepCM = 0.64;
export const ibsSecondRowOffsetCM = 1.29;
export const ibsThirdRowOffsetCM = 1.94;
export const totalsRowStepCM = 0.69;
export const serviceTaxDescriptionOffsetCM = 0.65;
export const serviceDescriptionOffsetCM = 1.05;
export const complementaryContentOffsetCM = 0.41;
export const fieldShadeTopCM = 0.015;
export const fieldShadeHeightCM = partyRowStepCM - fieldShadeTopCM;

export const col1CM = colX2CM - gridLeftCM;
export const col2CM = colX3CM - colX2CM;
export const col3CM = colX4CM - colX3CM;
export const col4CM = colXEndCM - colX4CM;

export const labelSizePt = 6.0;
export const valueSizePt = 7.0;
export const titleSizePt = 7.0;

export const lineStepCM = (valueSizePt * 1.2) / cmPt;
export const colGutterCM = 0.15;
export const minComplLines = 12;

export const yInfoComplCM = 22.68;
export const yCanhotoCM = 28.10;
export const folgaInfoCM = 0.10;

export const yComplTributosCM = 27.65;
export const normalSectionHeightCM = 0.63;
export const complementarySectionHeightCM = 0.39;
export const totalSectionHeightCM = 0.67;
export const canhotoBottomCM = 28.77;
export const canhotoHeightCM = canhotoBottomCM - yCanhotoCM;

export const suppressedPartyBlockHeightCM = 0.40;
export const complementaryLineStepCM = (6.5 * 1.2) / cmPt;
export const suppressedMunicipalBlockHeightCM = 0.32;
export const partyBlockHeightCM = 1.94;
export const municipalBlockHeightCM = 2.59;

export const tomadorTopCM = 6.92;
export const destinatarioTopCM = 8.86;
export const intermediarioTopCM = 10.80;
export const serviceTopCM = 12.74;
export const municipalTopCM = 14.43;
export const federalTopCM = 17.02;
export const ibsTopCM = 18.32;
export const totalsTopCM = 20.90;
export const complementaryTopCM = 22.27;

/** Fração do tamanho da fonte aplicada à linha de base (compensação do Helvetica). */
export const standardFontBaselineAdjustment = 0.19;

export const blackRGB = [0, 0, 0];
export const grayHeaderRGB = [0.9490196078, 0.9490196078, 0.9490196078];
export const redRGB = [1, 0, 0];

export const cm = (v) => v * cmPt;
export const topToPDFY = (topCM) => pageHeightPt - topCM * cmPt;

export const gridLeft = () => gridLeftCM * cmPt;
export const gridX2 = () => colX2CM * cmPt;
export const gridX3 = () => colX3CM * cmPt;
export const gridX4 = () => colX4CM * cmPt;
export const bodyLeft = () => gridLeftCM * cmPt;
export const bodyRight = () => colXEndCM * cmPt;
export const pageLeft = () => pageLeftCM * cmPt;
export const pageTop = () => pageTopCM * cmPt;
export const pageRight = () => pageRightCM * cmPt;
export const pageBottom = () => pageBottomCM * cmPt;

const limitesColuna = [gridLeftCM, colX2CM, colX3CM, colX4CM, colXEndCM];

export function colunaX(indice) {
  if (indice < 0 || indice >= 4) return 0;
  return limitesColuna[indice] * cmPt;
}

export function larguraColunas(inicio, quantidade) {
  if (inicio < 0 || quantidade <= 0 || inicio + quantidade > 4) return 0;
  return (limitesColuna[inicio + quantidade] - limitesColuna[inicio]) * cmPt;
}

export const limiteInferiorBlocoCM = (canhotoVisivel) => (canhotoVisivel ? yCanhotoCM : canhotoBottomCM);

/** Posições (cm) de cada seção, que se deslocam quando blocos de partes são suprimidos. */
export function montarLayoutPagina(doc) {
  const alturaParte = (visivel) => (visivel ? partyBlockHeightCM : suppressedPartyBlockHeightCM);
  const alturaTomador = alturaParte(doc.partes.tomador.visivel);
  const alturaDestinatario = alturaParte(doc.partes.destinatario.visivel);
  const alturaIntermediario = alturaParte(doc.partes.intermediario.visivel);
  const l = { alturaTomador: tomadorTopCM };
  l.alturaDestinatario = l.alturaTomador + alturaTomador;
  l.alturaIntermediario = l.alturaDestinatario + alturaDestinatario;
  l.serviceTop = l.alturaIntermediario + alturaIntermediario;
  l.municipalTop = l.serviceTop + (municipalTopCM - serviceTopCM);
  const alturaMunicipal = doc.tributacoes.municipal.visivel ? municipalBlockHeightCM : suppressedMunicipalBlockHeightCM;
  l.federalTop = l.municipalTop + alturaMunicipal;
  l.ibsTop = l.federalTop + (ibsTopCM - federalTopCM);
  l.totalsTop = l.ibsTop + (totalsTopCM - ibsTopCM);
  l.complementaryTop = l.totalsTop + (complementaryTopCM - totalsTopCM);
  return l;
}

export function contarLinhasInformacoesComplementares(contentTopCM, taxLineTopCM) {
  const linhas = Math.floor((taxLineTopCM - contentTopCM - folgaInfoCM) / complementaryLineStepCM + 1e-9);
  return linhas < 1 ? 1 : linhas;
}

export function calcularAlocacaoTexto(layout, doc, descricaoLinhas, complementarLinhas) {
  if (descricaoLinhas < 1) descricaoLinhas = 1;
  if (complementarLinhas < 1) complementarLinhas = 1;
  const reservaComplementarLinhas = Math.min(complementarLinhas, minComplLines);
  const taxLineTop = limiteInferiorBlocoCM(doc.canhoto.visivel);
  const baseComplementaryContentTop = layout.complementaryTop + complementaryContentOffsetCM;
  const availableComplementaryCM = Math.max(0, taxLineTop - baseComplementaryContentTop - folgaInfoCM);

  const extraDescriptionCM = (descricaoLinhas - 1) * lineStepCM;
  const requestedComplementaryCM = reservaComplementarLinhas * complementaryLineStepCM;
  if (extraDescriptionCM + requestedComplementaryCM > availableComplementaryCM) {
    const maxExtraCM = Math.max(0, availableComplementaryCM - requestedComplementaryCM);
    const maxDescricaoLinhas = 1 + Math.floor(maxExtraCM / lineStepCM + 1e-9);
    if (descricaoLinhas > maxDescricaoLinhas) descricaoLinhas = maxDescricaoLinhas;
  }
  if (descricaoLinhas < 1) descricaoLinhas = 1;

  const shiftCM = (descricaoLinhas - 1) * lineStepCM;
  const contentTop = baseComplementaryContentTop + shiftCM;
  return {
    descriptionLines: descricaoLinhas,
    complementaryLines: contarLinhasInformacoesComplementares(contentTop, taxLineTop),
    shiftCM,
  };
}

// ---- Estilos de célula (style.go) ----
export const estiloCampo = {
  tamanhoRotuloPt: labelSizePt, tamanhoValorPt: valueSizePt,
  recuoEsquerdoCM: fieldTextInsetCM, recuoDireitoCM: fieldTextInsetCM,
  offsetRotuloCM: 0, offsetValorCM: 0.30, sombreado: false,
};
export const estiloAcesso = { ...estiloCampo, tamanhoRotuloPt: valueSizePt };
export const estiloIdentificacao = {
  tamanhoRotuloPt: titleSizePt, tamanhoValorPt: valueSizePt,
  recuoEsquerdoCM: identificationTextInsetCM, recuoDireitoCM: identificationTextInsetCM,
  offsetRotuloCM: identificationLabelOffsetCM, offsetValorCM: identificationValueOffsetCM, sombreado: false,
};
export const estiloIdentificacaoSombreada = {
  ...estiloIdentificacao, sombreado: true,
  sombreadoTopCM: identificationShadeTopCM, sombreadoAlturaCM: identificationShadeHeightCM,
};
export const estiloCampoSombreado = {
  ...estiloCampo, sombreado: true, sombreadoTopCM: fieldShadeTopCM, sombreadoAlturaCM: fieldShadeHeightCM,
};
