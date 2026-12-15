/// <reference types="node" />

/** Situação da nota, que define a marca d'água do PDF. */
export type Situacao = 'valida' | 'substituida' | 'cancelada';

export interface GerarDanfseOpcoes {
  /** Situação da NFS-e. Padrão: `'valida'`. */
  situacao?: Situacao;
  /** Alternativa a `situacao`: 0 = válida, 1 = substituída, 2 = cancelada. */
  stc?: 0 | 1 | 2;
  /** Exibe o canhoto (recibo). Padrão: `true`. */
  canhoto?: boolean;
  /** Limite do XML de entrada, em bytes. Padrão: 5 MiB; teto: 32 MiB. */
  maxBytes?: number;
}

/** Entrada de XML: texto ou bytes (Buffer/Uint8Array), em UTF-8. */
export type EntradaXml = string | Uint8Array;

/**
 * Gera o DANFSe (PDF) a partir do XML da NFS-e Nacional (raiz `<NFSe>`).
 * Não usa certificado, rede nem navegador.
 *
 * @throws {XmlInvalidoError} XML vazio, grande demais, malformado, com DOCTYPE/ENTITY ou raiz diferente de NFSe
 * @throws {RangeError} `stc` ou `situacao` inválidos
 */
/** No Node resolve com `Buffer`; no navegador, com um `Uint8Array` (use-o como bytes do PDF). */
export function gerarDanfse(xml: EntradaXml, opcoes?: GerarDanfseOpcoes): Promise<Buffer>;

export class XmlInvalidoError extends Error {
  name: 'XmlInvalidoError';
}

export const SITUACAO: Readonly<{
  VALIDA: 'valida';
  SUBSTITUIDA: 'substituida';
  CANCELADA: 'cancelada';
}>;

/** Converte o `stc` (0, 1, 2) na situação correspondente; `undefined` se inválido. */
export function situacaoPorSTC(stc: number): Situacao | undefined;

// ---- API de baixo nível (camadas do gerador) ----

/** Modelo da NFS-e lida e enriquecida (estrutura interna, pode mudar entre versões menores). */
export type NFSePreparada = Record<string, any>;
/** Documento de apresentação, com todos os textos já formatados. */
export type DocumentoDanfse = Record<string, any>;

export function prepararNFSe(xml: EntradaXml, situacao?: Situacao, opcoes?: { maxBytes?: number }): NFSePreparada;
export function apresentar(nota: NFSePreparada): DocumentoDanfse;
export function renderizar(documento: DocumentoDanfse): Promise<Buffer>;

// ---- Uso no navegador ----

/** Entrega o catálogo de municípios (conteúdo de `@abriciof/danfse/data/localidades.json`). Obrigatório no navegador. */
export function definirLocalidades(dados: { estados: unknown[]; municipios: unknown[] }): void;
/** Entrega os bytes do logotipo (`@abriciof/danfse/assets/logo-nfse.png`). Obrigatório no navegador. */
export function definirLogo(bytes: ArrayBuffer | Uint8Array): void;
