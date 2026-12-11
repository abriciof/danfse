// Verificado com `npm run test:tipos` (tsc em modo estrito): garante que a API pública tem tipos corretos.
import { readFileSync } from 'node:fs';
import {
  gerarDanfse, XmlInvalidoError, SITUACAO, situacaoPorSTC,
  type GerarDanfseOpcoes, type Situacao,
} from '@abriciof/danfse';

const xml: Buffer = readFileSync('nota.xml');
const bytes: Uint8Array = new Uint8Array(xml);

const opcoes: GerarDanfseOpcoes = { stc: 2, canhoto: false, maxBytes: 1_000_000 };
const pdf: Promise<Buffer> = gerarDanfse(xml, opcoes);
void gerarDanfse('<NFSe/>');
void gerarDanfse(bytes, { situacao: SITUACAO.CANCELADA });

const s: Situacao | undefined = situacaoPorSTC(1);
void s;

try {
  await pdf;
} catch (e) {
  if (e instanceof XmlInvalidoError) console.error(e.message);
}

// @ts-expect-error stc só aceita 0, 1 ou 2
void gerarDanfse(xml, { stc: 3 });
// @ts-expect-error situacao inválida
void gerarDanfse(xml, { situacao: 'outra' });
// @ts-expect-error o XML é obrigatório
void gerarDanfse();
