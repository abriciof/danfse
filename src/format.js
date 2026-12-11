// Funções puras de formatação e mapeamento de domínio para o DANFSe.
// Port de internal/domain/presentation/danfse_format.go (Receita Federal do Brasil, MIT).

const mapaNaoNIF = { 1: 'Não informado na nota de origem', 2: 'Dispensado do NIF', 3: 'Não exigência do NIF' };
const mapaTributacaoISSQN = { 1: 'Operação Tributável', 2: 'Imunidade', 3: 'Exportação de Serviço', 4: 'Não Incidência' };
const mapaOpcaoSimplesNacional = { 1: '1 - Não Optante', 2: '2 - Optante - MEI', 3: '3 - Optante - ME/EPP' };
const mapaSuspensaoExigibilidade = {
  1: 'Exigibilidade Suspensa por Decisão Judicial',
  2: 'Exigibilidade Suspensa por Processo Administrativo',
};
const mapaTipoBeneficioMunicipal = {
  1: 'Isenção',
  2: "Redução da BC em 'ppBM' %'",
  3: "Redução da BC em R$ 'vInfoBM'",
  4: "Alíquota Diferenciada de 'aliqDifBM' %",
};
const mapaTipoRetencaoISSQN = { 1: 'Não Retido', 2: 'Retido pelo Tomador', 3: 'Retido pelo Intermediário' };
const mapaTipoRetencaoPISCOFINS = {
  0: 'PIS/COFINS/CSLL Não Retidos',
  1: 'PIS/COFINS Retidos',
  2: 'PIS/COFINS Não Retidos',
  3: 'PIS/COFINS/CSLL Retidos',
  4: 'PIS/COFINS Retidos, CSLL Não Retido',
  5: 'PIS Retido, COFINS/CSLL Não Retido',
  6: 'COFINS Retido, PIS/CSLL Não Retido',
  7: 'PIS Não Retido, COFINS/CSLL Retidos',
  8: 'PIS/COFINS Não Retidos, CSLL Retido',
  9: 'COFINS Não Retido, PIS/CSLL Retidos',
};
const mapaTipoImunidade = {
  0: '',
  1: 'Patrimônio, renda ou serviços, uns dos outros (CF88, Art 150, VI, a)',
  2: 'Templos de qualquer culto (CF88, Art 150, VI, b)',
  3: 'Patrimônio, renda ou serviços dos partidos políticos, inclusive suas fundações, das entidades sindicais dos trabalhadores, das instituições de educação e de assistência social, sem fins lucrativos, atendidos os requisitos da lei (CF88, Art 150, VI, c)',
  4: 'Livros, jornais, periódicos e o papel destinado a sua impressão (CF88, Art 150, VI, d)',
  5: 'Fonogramas e videofonogramas musicais produzidos no Brasil contendo obras musicais ou literomusicais de autores brasileiros e/ou obras em geral interpretadas por artistas brasileiros bem como os suportes materiais ou arquivos digitais que os contenham, salvo na etapa de replicação industrial de mídias ópticas de leitura a laser.   (CF88, Art 150, VI, e)',
};
const mapaRegimeEspecialTributacao = {
  0: 'Nenhum',
  1: 'Ato Cooperado (Cooperativa)',
  2: 'Estimativa',
  3: 'Microempresa Municipal',
  4: 'Notário ou Registrador',
  5: 'Profissional Autônomo',
  6: 'Sociedade de Profissionais',
  9: 'Outros',
};
const mapaRegimeApuracaoSN = {
  1: '1 - Regime de apuração dos tributos federais e municipal pelo SN',
  2: '2 - Regime de apuração dos tributos federais pelo SN e ISSQN por fora do SN',
};
const mapaTipoEmitente = { 1: 'Prestador', 2: 'Tomador', 3: 'Intermediário' };
const mapaCStat = {
  100: 'NFS-e Regular',
  101: 'NFS-e Cancelada',
  102: 'NFS-e Substituída',
  103: 'NFS-e de Decisão Judicial ou Administrativa',
  104: 'NFS-e Emitida em Contingência',
  105: 'NFS-e de Ajuste',
};
const mapaFinalidadeNFSe = { 0: 'NFS-e regular', 1: 'NFS-e de substituição', 2: 'NFS-e de ajuste' };
const mapaAmbienteGerador = { 1: 'Ambiente de Produção', 2: 'Ambiente de Homologação' };
const mapaTipoAmbiente = { 1: 'Produção', 2: 'Homologação' };

const busca = (mapa, chave) => (Object.hasOwn(mapa, chave) ? mapa[chave] : '-');

const trim = (s) => String(s ?? '').trim();

/** Equivalente a fmt.Sprintf("%.2f", v) do Go (arredonda empates exatos para o par). */
export function fmt2(v) {
  const abs = Math.abs(v);
  let s = abs.toFixed(2);
  // toFixed desempata para cima; Go desempata para o par. Só difere em empates exatos (múltiplos de 1/8).
  if (Number.isInteger(abs * 8) && Math.round(abs * 1000) % 10 === 5 && abs * 1000 === Math.round(abs * 1000)) {
    const baixo = Math.floor(abs * 100);
    s = ((baixo % 2 === 0 ? baixo : baixo + 1) / 100).toFixed(2);
  }
  return v < 0 ? `-${s}` : s;
}

export function formatarDocumento(s) {
  s = trim(s);
  if (s.length === 11) return `${s.slice(0, 3)}.${s.slice(3, 6)}.${s.slice(6, 9)}-${s.slice(9, 11)}`;
  if (s.length === 14) return `${s.slice(0, 2)}.${s.slice(2, 5)}.${s.slice(5, 8)}/${s.slice(8, 12)}-${s.slice(12, 14)}`;
  return s;
}

export function formatarCEP(s) {
  return s.length === 8 ? `${s.slice(0, 2)}.${s.slice(2, 5)}-${s.slice(5, 8)}` : s;
}

export function formatarTelefone(s) {
  s = String(s ?? '').replace(/[^\d]/g, '');
  if (s.length === 10) return s.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  if (s.length === 11) return s.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  return s;
}

function agrupar(v) {
  const [inteiro, dec] = fmt2(Math.abs(v)).split('.');
  return `${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${dec}`;
}

/** "R$ X.XXX,XX" (com sinal negativo preservado, como FormatarMoeda do Go). */
export function formatarMoeda(v) {
  return `${v < 0 ? 'R$ -' : 'R$ '}${agrupar(v)}`;
}

export function formatarPercentual(v) {
  return `${fmt2(v).replace('.', ',')}%`;
}

export function formatarNumeroPercentual(v) {
  return fmt2(v).replace('.', ',');
}

export function formatarNumeroPercentualOuTraco(v) {
  return !v ? '-' : formatarNumeroPercentual(v);
}

export function formatarPercentualOuTraco(v) {
  return !v ? '-' : formatarPercentual(v);
}

/** Sempre formata, inclusive zero ("R$ 0,00"). O sinal negativo é descartado (igual ao Go). */
export function formatarValorMonetario(v) {
  return `R$ ${agrupar(v)}`;
}

/** "-" para nulo/zero, senão "R$ X.XXX,XX". */
export function formatarValorMonetarioOuTraco(v) {
  if (v === null || v === undefined || v === 0) return '-';
  return `R$ ${agrupar(v)}`;
}

const soDigitos = (s) => s !== '' && /^[0-9]+$/.test(s);

export function formatarData(s) {
  s = trim(s);
  if (s === '') return '-';
  if (s.length === 10) {
    const ano = s.slice(0, 4);
    const mes = s.slice(5, 7);
    const dia = s.slice(8, 10);
    if (soDigitos(ano) && soDigitos(mes) && soDigitos(dia) && s[4] === '-' && s[7] === '-') {
      return `${dia}/${mes}/${ano}`;
    }
  }
  return s;
}

export function formatarDataHora(s) {
  s = trim(s);
  if (s === '') return '-';
  if (s.length === 10) return formatarData(s);
  if (s.length < 19 || s[10] !== 'T') return s;
  const data = formatarData(s.slice(0, 10));
  if (data === s.slice(0, 10)) return s;
  if (soDigitos(s.slice(11, 13)) && s[13] === ':' && soDigitos(s.slice(14, 16)) && s[16] === ':' && soDigitos(s.slice(17, 19))) {
    return `${data} ${s.slice(11, 19)}`;
  }
  return s;
}

export function formatarCodigoTributacaoNacional(s) {
  s = String(s).replaceAll('.', '').trim();
  return s.length !== 6 ? s : `${s.slice(0, 2)}.${s.slice(2, 4)}.${s.slice(4, 6)}`;
}

export function formatarNBS(conteudo) {
  const s = [...conteudo].filter((c) => c >= '0' && c <= '9').join('');
  if (s.length !== 9) return conteudo;
  return `${s.slice(0, 1)}.${s.slice(1, 5)}.${s.slice(5, 7)}.${s.slice(7)}`;
}

export function formatarMunicipioUF(municipio, uf) {
  municipio = trim(municipio);
  uf = trim(uf);
  if (municipio === '' && uf === '') return '-';
  if (municipio !== '' && uf !== '') return `${municipio} / ${uf}`;
  return municipio !== '' ? municipio : uf;
}

export function formatarCodigoIBGECEP(ibge, cep) {
  ibge = trim(ibge);
  cep = trim(cep);
  if (ibge === '' && cep === '') return '-';
  if (cep !== '' && cep.length === 8) cep = `${cep.slice(0, 2)}.${cep.slice(2, 5)}-${cep.slice(5, 8)}`;
  if (ibge !== '' && cep !== '') return `${ibge} / ${cep}`;
  return ibge !== '' ? ibge : cep;
}

export function tracoSeVazio(s) {
  s = trim(s);
  return s === '' ? '-' : s;
}

export function primeiroNaoVazio(...valores) {
  for (const v of valores) if (trim(v) !== '') return v;
  return '-';
}

export function montarEndereco(...partes) {
  const valores = partes.map(trim).filter((p) => p !== '');
  return valores.length === 0 ? '-' : valores.join(', ');
}

export const mapearCStat = (s) => {
  s = trim(s);
  if (s === '') return '-';
  return Object.hasOwn(mapaCStat, s) ? mapaCStat[s] : s;
};
export const mapearTipoAmbiente = (i) => busca(mapaTipoAmbiente, i);
export const mapearAmbienteGerador = (s) => busca(mapaAmbienteGerador, s);
export const mapearTipoEmitente = (i) => busca(mapaTipoEmitente, i);
export const mapearFinalidadeNFSe = (i) => busca(mapaFinalidadeNFSe, i);
export const mapearTributacaoISSQN = (i) => busca(mapaTributacaoISSQN, i);
export const mapearOpcaoSimplesNacional = (i) => busca(mapaOpcaoSimplesNacional, i);
export const mapearRegimeEspecialTributacao = (i) => busca(mapaRegimeEspecialTributacao, i);
export const mapearRegimeApuracaoSN = (i) => busca(mapaRegimeApuracaoSN, i);
export const mapearSuspensaoExigibilidade = (i) => busca(mapaSuspensaoExigibilidade, i);
export const mapearTipoBeneficioMunicipal = (i) => busca(mapaTipoBeneficioMunicipal, i);
export const mapearTipoRetencaoISSQN = (i) => busca(mapaTipoRetencaoISSQN, i);
export const mapearTipoRetencaoPISCOFINS = (i) => busca(mapaTipoRetencaoPISCOFINS, i);
export const mapearTipoImunidade = (i) => {
  const v = busca(mapaTipoImunidade, i);
  return v === '' ? '-' : v;
};
export const mapearCodigoNaoNIF = (i) => busca(mapaNaoNIF, i);
