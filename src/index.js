// @abriciof/danfse — gerador do DANFSe (PDF) da NFS-e Nacional.
// Port para Node.js do gerador oficial da Receita Federal do Brasil
// (github.com/ReceitaFederal/calculadora-rtc-gerador-danfse, MIT), NT SE/CGNFS-e 008/2026 v1.02.
import { prepararNFSe, SITUACAO, situacaoPorSTC } from './prepare.js';
import { apresentar } from './present.js';
import { renderizar, definirLogo } from './render.js';
import { definirLocalidades } from './localidades.js';

export { SITUACAO, situacaoPorSTC, prepararNFSe, apresentar, renderizar, definirLogo, definirLocalidades };
export { XmlInvalidoError } from './parse.js';

/**
 * Gera o DANFSe em PDF a partir do XML da NFS-e Nacional (elemento raiz <NFSe>).
 * Não usa certificado, rede nem navegador.
 *
 * @param {string|Buffer} xml XML completo da NFS-e
 * @param {object} [opcoes]
 * @param {'valida'|'substituida'|'cancelada'} [opcoes.situacao='valida']
 * @param {0|1|2} [opcoes.stc] alternativa a `situacao` (0=válida, 1=substituída, 2=cancelada)
 * @param {boolean} [opcoes.canhoto=true] exibe o canhoto (recibo)
 * @param {number} [opcoes.maxBytes] limite do XML de entrada (padrão 5 MiB, teto 32 MiB)
 * @returns {Promise<Buffer>}
 */
export async function gerarDanfse(xml, opcoes = {}) {
  let situacao = opcoes.situacao ?? SITUACAO.VALIDA;
  if (opcoes.stc !== undefined) {
    situacao = situacaoPorSTC(Number(opcoes.stc));
    if (!situacao) throw new RangeError('parâmetro stc inválido: deve ser 0, 1 ou 2');
  }
  if (!Object.values(SITUACAO).includes(situacao)) {
    throw new RangeError(`situacao inválida: ${situacao}`);
  }
  const nota = prepararNFSe(xml, situacao, { maxBytes: opcoes.maxBytes });
  const documento = apresentar(nota);
  documento.canhoto.visivel = opcoes.canhoto !== false;
  return renderizar(documento);
}
