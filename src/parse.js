// Leitura do XML da NFS-e Nacional para o modelo interno.
// Port de internal/domain/models/models.go + internal/service/xml_security.go
// + utils_string.SanitizarAmpersand (Receita Federal do Brasil, MIT).
import { XMLParser } from 'fast-xml-parser';

export const MAX_XML_BYTES = 5 * 1024 * 1024;
export const MAX_XML_BYTES_LIMITE = 32 * 1024 * 1024;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  ignoreDeclaration: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  processEntities: true,
  isArray: (nome) => nome === 'gItemPed',
});

/** Escapa '&' soltos (não seguidos de uma entidade XML válida), como SanitizarAmpersand. */
export function sanitizarAmpersand(xml) {
  return xml.replace(/&(?!(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)/g, '&amp;');
}

const ENTIDADES_BASICAS = { 38: '&amp;', 60: '&lt;', 62: '&gt;', 34: '&quot;', 39: '&apos;' };

/** Resolve referências numéricas (&#233; &#xE9;) que o parser não decodifica. */
export function decodificarReferenciasNumericas(xml) {
  return xml.replace(/&#(?:([0-9]+)|x([0-9a-fA-F]+));/g, (todo, dec, hex) => {
    const cp = dec !== undefined ? Number.parseInt(dec, 10) : Number.parseInt(hex, 16);
    if (ENTIDADES_BASICAS[cp]) return ENTIDADES_BASICAS[cp];
    const valido = cp === 0x9 || cp === 0xa || cp === 0xd || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || (cp >= 0x10000 && cp <= 0x10ffff);
    return valido ? String.fromCodePoint(cp) : todo;
  });
}

export class XmlInvalidoError extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = 'XmlInvalidoError';
  }
}

/** Rejeita DOCTYPE/ENTITY (proteção contra XXE e expansão de entidades). */
export function rejeitarDtdEEntidades(xml) {
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(xml)) {
    throw new XmlInvalidoError('XML contains DTD or entity declaration');
  }
}

// ---- Acessores tolerantes (campos ausentes viram valor zero, como no Go) ----

const ultimo = (v) => (Array.isArray(v) ? v[v.length - 1] : v);

/** Texto de um elemento (com ou sem atributos). */
const texto = (v) => {
  v = ultimo(v);
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') return v['#text'] === undefined ? '' : String(v['#text']);
  return String(v);
};
const attr = (v, nome) => {
  v = ultimo(v);
  return v && typeof v === 'object' && v[`@_${nome}`] !== undefined ? String(v[`@_${nome}`]) : '';
};
const inteiro = (v) => {
  const n = Number.parseInt(texto(v).trim(), 10);
  return Number.isNaN(n) ? 0 : n;
};
const decimal = (v) => {
  const n = Number.parseFloat(texto(v).trim());
  return Number.isNaN(n) ? 0 : n;
};
/** Decimal opcional: null quando o elemento não existe (ponteiro nil no Go). */
const decimalOpc = (v) => (v === undefined ? null : decimal(v));
/** Elemento composto: objeto vazio se existir vazio, null se ausente (ponteiro nil no Go). */
const elemento = (v) => {
  v = ultimo(v);
  if (v === undefined || v === null) return null;
  return typeof v === 'object' ? v : {};
};
const obj = (v) => elemento(v) ?? {};

function lerEndereco(e) {
  e = obj(e);
  return {
    xLgr: texto(e.xLgr), nro: texto(e.nro), xCpl: texto(e.xCpl), xBairro: texto(e.xBairro),
    xMun: texto(e.xMun), cMun: texto(e.cMun), uf: texto(e.UF), cep: texto(e.CEP),
  };
}

function lerEndNac(e) {
  e = elemento(e);
  return e && lerEndereco(e);
}

function lerPessoa(p, { comEnd }) {
  const base = {
    cnpj: texto(p.CNPJ), cpf: texto(p.CPF), nif: texto(p.NIF), cNaoNIF: inteiro(p.cNaoNIF),
    im: texto(p.IM), xNome: texto(p.xNome), fone: texto(p.fone), email: texto(p.email),
  };
  if (comEnd === 'ponteiro') {
    const end = elemento(p.end);
    base.end = end && {
      xLgr: texto(end.xLgr), nro: texto(end.nro), xCpl: texto(end.xCpl), xBairro: texto(end.xBairro),
      endNac: lerEndNac(end.endNac),
    };
  } else if (comEnd === 'valor') {
    const end = obj(p.end);
    base.end = {
      xLgr: texto(end.xLgr), nro: texto(end.nro), xCpl: texto(end.xCpl), xBairro: texto(end.xBairro),
      endNac: lerEndNac(end.endNac),
    };
  }
  return base;
}

const bytesUtf8 = (texto) => new TextEncoder().encode(texto).length;

/**
 * Converte o XML (string/Buffer) em modelo. Valida tamanho, DTD e raiz <NFSe>.
 * @param {string|Buffer} entrada
 * @param {{maxBytes?: number}} [opcoes]
 */
export function lerNFSe(entrada, { maxBytes } = {}) {
  let limite = MAX_XML_BYTES;
  if (maxBytes !== undefined) {
    if (!(maxBytes > 0) || maxBytes > MAX_XML_BYTES_LIMITE) {
      throw new XmlInvalidoError(`invalid XML max input size ${maxBytes} bytes`);
    }
    limite = maxBytes;
  }
  // Sem Buffer: o mesmo código roda no navegador. `ignoreBOM` mantém o BOM, como o Buffer.toString('utf8') fazia.
  let xml = entrada instanceof Uint8Array ? new TextDecoder('utf-8', { ignoreBOM: true }).decode(entrada) : String(entrada ?? '');
  xml = xml.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); // BOM e quebras de linha normalizadas, como o decodificador XML
  if (xml.trim() === '') throw new XmlInvalidoError('input XML is empty');
  if (bytesUtf8(xml) > limite) throw new XmlInvalidoError(`input exceeds maximum size of ${limite} bytes`);
  xml = sanitizarAmpersand(xml);
  if (bytesUtf8(xml) > limite) throw new XmlInvalidoError(`sanitized input exceeds maximum size of ${limite} bytes`);
  rejeitarDtdEEntidades(xml);
  xml = decodificarReferenciasNumericas(xml);

  let raizes;
  try {
    raizes = parser.parse(xml, true);
  } catch (e) {
    throw new XmlInvalidoError(`XML inválido: ${e.message}`);
  }
  const nomeRaiz = Object.keys(raizes)[0];
  if (nomeRaiz !== 'NFSe') {
    throw new XmlInvalidoError(`XML root element is "${nomeRaiz ?? ''}", expected NFSe`);
  }
  const r = obj(raizes.NFSe);
  const inf = obj(r.infNFSe);
  if (attr(inf, 'Id').trim() === '') throw new XmlInvalidoError('infNFSe Id is empty');

  const dpsEl = obj(obj(inf.DPS).infDPS);
  const serv = obj(dpsEl.serv);
  const cServ = obj(serv.cServ);
  const obra = obj(serv.obra);
  const infoCompl = obj(serv.infoCompl);
  const locPrest = obj(serv.locPrest);
  const valDps = obj(dpsEl.valores);
  const trib = obj(valDps.trib);
  const tribMun = elemento(trib.tribMun);
  const tribFed = elemento(trib.tribFed);
  const totTrib = obj(trib.totTrib);
  const vTot = obj(totTrib.vTotTrib);
  const pTot = obj(totTrib.pTotTrib);
  const prest = elemento(dpsEl.prest);
  const ibsDps = elemento(dpsEl.IBSCBS);
  const emit = obj(inf.emit);
  const val = obj(inf.valores);
  const ibs = elemento(inf.IBSCBS);

  return {
    versao: attr(r, 'versao'),
    marcaDagua: '',
    infNFSe: {
      id: attr(inf, 'Id'),
      situacao: attr(inf, 'situacao'),
      qrcode: '',
      dhProc: texto(inf.dhProc), nNFSe: texto(inf.nNFSe), ambGer: texto(inf.ambGer), cStat: texto(inf.cStat),
      xLocEmi: texto(inf.xLocEmi), cLocIncid: texto(inf.cLocIncid), xLocIncid: texto(inf.xLocIncid),
      xUFIncid: texto(inf.xUFIncid), xPaisIncid: texto(inf.xPaisIncid), xTribNac: texto(inf.xTribNac),
      xTribMun: texto(inf.xTribMun), xLocPrestacao: texto(inf.xLocPrestacao), cPaisPrestacao: texto(inf.cPaisPrestacao),
      dps: {
        infDPS: {
          nDPS: texto(dpsEl.nDPS), serie: texto(dpsEl.serie), dhEmi: texto(dpsEl.dhEmi), dCompet: texto(dpsEl.dCompet),
          tpEmit: inteiro(dpsEl.tpEmit), tpAmb: inteiro(dpsEl.tpAmb),
          prest: prest && {
            regTrib: {
              opSimpNac: inteiro(obj(prest.regTrib).opSimpNac),
              regApTribSN: inteiro(obj(prest.regTrib).regApTribSN),
              regEspTrib: inteiro(obj(prest.regTrib).regEspTrib),
            },
          },
          toma: (() => {
            const t = elemento(dpsEl.toma);
            return t && lerPessoa(t, { comEnd: 'ponteiro' });
          })(),
          interm: (() => {
            const i = elemento(dpsEl.interm);
            return i && lerPessoa(i, { comEnd: 'valor' });
          })(),
          serv: {
            cServ: { cTribNac: texto(cServ.cTribNac), cTribMun: texto(cServ.cTribMun), xDescServ: texto(cServ.xDescServ), cNBS: texto(cServ.cNBS) },
            obra: { cObra: texto(obra.cObra), inscImobFisc: texto(obra.inscImobFisc) },
            infoCompl: {
              xInfComp: texto(infoCompl.xInfComp), idDocTec: texto(infoCompl.idDocTec), docRef: texto(infoCompl.docRef),
              xPed: texto(infoCompl.xPed), xOutInf: texto(infoCompl.xOutInf),
              gItemPed: (infoCompl.gItemPed ?? []).map((i) => ({ xItemPed: texto(obj(i).xItemPed) })),
            },
            locPrest: {
              cLocPrestacao: texto(locPrest.cLocPrestacao), cPaisPrestacao: texto(locPrest.cPaisPrestacao),
              uf: texto(locPrest.UF), pais: texto(locPrest.pais),
            },
            atvEvento: { idAtvEvt: texto(obj(serv.atvEvento).idAtvEvt) },
          },
          valores: {
            vServ: decimal(obj(valDps.vServPrest).vServ),
            vDescCond: decimal(obj(valDps.vDescCondIncond).vDescCond),
            vDescIncond: decimal(obj(valDps.vDescCondIncond).vDescIncond),
            pDR: decimal(obj(valDps.vDedRed).pDR),
            vDR: decimal(obj(valDps.vDedRed).vDR),
            trib: {
              tribMun: tribMun && {
                tribISSQN: inteiro(tribMun.tribISSQN), tpRetISSQN: inteiro(tribMun.tpRetISSQN),
                cPaisResult: texto(tribMun.cPaisResult), tpImunidade: inteiro(tribMun.tpImunidade),
                exigSusp: { tpSusp: inteiro(obj(tribMun.exigSusp).tpSusp), nProcesso: texto(obj(tribMun.exigSusp).nProcesso) },
                bm: { nBM: texto(obj(tribMun.BM).nBM), vRedBCBM: decimal(obj(tribMun.BM).vRedBCBM) },
              },
              tribFed: tribFed && {
                vRetIRRF: decimal(tribFed.vRetIRRF), vRetCSLL: decimal(tribFed.vRetCSLL), vRetCP: decimal(tribFed.vRetCP),
                pisCofins: (() => {
                  const pc = elemento(tribFed.piscofins);
                  return pc && {
                    vBCPisCofins: decimal(pc.vBCPisCofins), vCofins: decimal(pc.vCofins), vPis: decimal(pc.vPis),
                    tpRetPisCofins: inteiro(pc.tpRetPisCofins),
                  };
                })(),
              },
              totTrib: {
                vTotTrib: { fed: decimal(vTot.vTotTribFed), est: decimal(vTot.vTotTribEst), mun: decimal(vTot.vTotTribMun) },
                pTotTrib: { fed: decimal(pTot.pTotTribFed), est: decimal(pTot.pTotTribEst), mun: decimal(pTot.pTotTribMun) },
              },
            },
          },
          subst: { chSubstda: texto(obj(dpsEl.subst).chSubstda) },
          ibscbs: ibsDps && {
            finNFSe: obj(ibsDps).finNFSe === undefined ? null : inteiro(ibsDps.finNFSe),
            cIndOp: texto(ibsDps.cIndOp),
            imovel: (() => {
              const im = elemento(ibsDps.imovel);
              return im && { inscImobFisc: texto(im.inscImobFisc) };
            })(),
            dest: (() => {
              const d = elemento(ibsDps.dest);
              return d && lerPessoa(d, { comEnd: 'ponteiro' });
            })(),
            cst: texto(obj(obj(obj(ibsDps.valores).trib).gIBSCBS).CST),
            cClassTrib: texto(obj(obj(obj(ibsDps.valores).trib).gIBSCBS).cClassTrib),
          },
        },
      },
      emit: {
        cnpj: texto(emit.CNPJ), cpf: texto(emit.CPF), nif: texto(emit.NIF), im: texto(emit.IM),
        xNome: texto(emit.xNome), xFant: texto(emit.xFant), fone: texto(emit.fone), email: texto(emit.email),
        enderNac: lerEndereco(emit.enderNac),
      },
      valores: {
        vLiq: decimal(val.vLiq), vBC: decimal(val.vBC), vISSQN: decimal(val.vISSQN),
        pAliqAplic: decimalOpc(val.pAliqAplic), vCalcBM: decimal(val.vCalcBM), tpBM: inteiro(val.tpBM),
        vCalcDR: decimal(val.vCalcDR), vTotalRet: decimal(val.vTotalRet),
      },
      ibscbs: ibs && (() => {
        const v = obj(ibs.valores);
        const uf = obj(v.uf);
        const mun = obj(v.mun);
        const fed = obj(v.fed);
        const tot = obj(ibs.totCIBS);
        const gibs = obj(tot.gIBS);
        return {
          xLocalidadeIncid: texto(ibs.xLocalidadeIncid), uf: texto(ibs.uf), cLocalidadeIncid: texto(ibs.cLocalidadeIncid),
          valores: {
            vBC: decimal(v.vBC), vCalcReeRepRes: decimal(v.vCalcReeRepRes),
            uf: { pIBSUF: decimalOpc(uf.pIBSUF), pAliqEfetUF: decimalOpc(uf.pAliqEfetUF), pRedAliqUF: decimalOpc(uf.pRedAliqUF) },
            mun: { pIBSMun: decimalOpc(mun.pIBSMun), pAliqEfetMun: decimalOpc(mun.pAliqEfetMun), pRedAliqMun: decimalOpc(mun.pRedAliqMun) },
            fed: { pCBS: decimalOpc(fed.pCBS), pAliqEfetCBS: decimalOpc(fed.pAliqEfetCBS), pRedAliqCBS: decimalOpc(fed.pRedAliqCBS) },
          },
          totCIBS: {
            vIBSTot: decimal(gibs.vIBSTot),
            vIBSMun: decimalOpc(obj(gibs.gIBSMunTot).vIBSMun),
            vIBSUF: decimalOpc(obj(gibs.gIBSUFTot).vIBSUF),
            vCBS: decimal(obj(tot.gCBS).vCBS),
            vTotNF: decimal(tot.vTotNF),
          },
        };
      })(),
    },
  };
}
