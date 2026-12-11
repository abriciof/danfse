# Origem e licenças

Este pacote é um **port para Node.js** do gerador oficial do DANFSe publicado pela Receita Federal do Brasil:

- Repositório: <https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse> (release 1.0.0, 22/10/2026)
- Licença original: MIT, © 2026 Receita Federal do Brasil (arquivo `LICENSE` deste diretório)
- Especificação: Nota Técnica SE/CGNFS-e nº 008/2026, versão 1.02 (DANFSe v2.0)

O que foi portado (Go → JavaScript, mantendo a divisão em camadas do original):

| Original (Go)                                         | Port (Node)         |
|-------------------------------------------------------|---------------------|
| `internal/domain/models`, `service/xml_security`      | `src/parse.js`      |
| `service/danfse_preparation`, `danfse_tax_totals`     | `src/prepare.js`    |
| `domain/presentation/danfse_format`                   | `src/format.js`     |
| `service/danfse_presenter`                            | `src/present.js`    |
| `renderer/layout`, `renderer/style`                   | `src/layout.js`     |
| `renderer/labels`                                     | `src/labels.js`     |
| `renderer/renderer`, `renderer/text` (Folio → pdfkit) | `src/render.js`     |
| `domain/localidade` + `cmd/gen-localidades/data`      | `src/localidades.js`, `data/localidades.json` |
| `renderer/assets/logo-nfse.png`                       | `assets/logo-nfse.png` |

Fora do port: servidor HTTP, telemetria (OpenTelemetry), Swagger e build WebAssembly.

Dependências de terceiros: `pdfkit` (MIT), `qrcode` (MIT), `fast-xml-parser` (MIT).

A equivalência com o original é verificada por `npm run comparar`, que gera o PDF no serviço Go
(Docker) e no Node e compara o texto, a posição de cada palavra e os pixels.
