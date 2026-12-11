# @abriciof/danfse

Gera o **DANFSe** (PDF) da NFS-e Nacional a partir do XML, em Node.js, sem certificado, sem rede e sem navegador.
É um port do [gerador oficial da Receita Federal](https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse)
(layout DANFSe v2.0, NT SE/CGNFS-e 008/2026 v1.02). Origem e licença em [NOTICE.md](NOTICE.md).

> **Projeto independente e não oficial.** Não é mantido nem endossado pela Receita Federal. O layout segue a NT 008/2026 e o gerador oficial.

```js
import { gerarDanfse } from '@abriciof/danfse';

const pdf = await gerarDanfse(xml, { canhoto: true }); // Buffer
```

| Opção       | Padrão    | Descrição                                                         |
|-------------|-----------|-------------------------------------------------------------------|
| `situacao`  | `'valida'`| `'valida'`, `'substituida'` ou `'cancelada'` (marca d'água)       |
| `stc`       | —         | alternativa a `situacao`: `0` válida, `1` substituída, `2` cancelada |
| `canhoto`   | `true`    | exibe o canhoto (recibo)                                          |
| `maxBytes`  | 5 MiB     | limite do XML de entrada (teto de 32 MiB)                         |

O XML precisa ter `<NFSe>` como raiz. DOCTYPE/ENTITY são rejeitados. Erros de entrada lançam `XmlInvalidoError`.

## CLI

```bash
npx danfse nota.xml                 # grava nota.pdf
npx danfse pasta-com-xmls/ saida/   # converte todos os .xml
npx danfse nota.xml --stc 2         # cancelada
```

## Testes e conferência com o original

```bash
npm test                            # unitários (fixture fictícia)

# Conferência contra o serviço oficial em Go (requer Docker e poppler-utils):
docker run -d --rm -p 18080:8080 danfse-go:teste
npm run comparar -- --url http://localhost:18080 caminho/*.xml
```

`comparar` exige texto idêntico, deslocamento de palavras ≤ 0,6 pt e menos de 0,3% de pixels diferentes.

## Diferenças em relação ao original

- Motor de PDF: `pdfkit` no lugar do Folio. As métricas do Helvetica (largura, kerning só na medição) foram reproduzidas
  para que as quebras de linha e os truncamentos sejam os mesmos.
- O PDF não é byte a byte igual ao do Go (estrutura interna diferente); o conteúdo visual é equivalente.

## Contribuindo

Issues e PRs são bem-vindos, veja o [CONTRIBUTING.md](CONTRIBUTING.md). Nunca anexe XMLs reais (dados fiscais de terceiros).
Vulnerabilidades: [SECURITY.md](SECURITY.md). Código de conduta: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Licença

MIT. © Receita Federal do Brasil (código original) e © Fabrício Guimarães (port). Ver [LICENSE](LICENSE) e [NOTICE.md](NOTICE.md).
