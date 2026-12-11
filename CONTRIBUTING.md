# Como contribuir

Obrigado por querer ajudar. Este pacote é um port para Node.js do
[gerador oficial do DANFSe](https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse), então o critério central é:
**o resultado deve ser igual ao do gerador oficial**.

## Antes de começar

- Abra uma issue para bugs e ideias antes de um PR grande.
- **Nunca** anexe XMLs, PDFs, CNPJs, CPFs, nomes ou chaves reais. Anonimize tudo.
- Mudanças de layout ou de regra de apresentação só entram se vierem da Nota Técnica ou do gerador oficial.

## Ambiente

Requer Node 20+.

```bash
git clone https://github.com/abriciof/danfse.git
cd danfse
npm ci
npm test
```

## Conferir com o gerador oficial (paridade)

O CI faz isso sozinho (job "Paridade com o gerador oficial"). Para rodar local, precisa de Docker e `poppler-utils`:

```bash
git clone --branch 1.0.0 https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse oficial
docker build -t danfse-oficial oficial
docker run -d --rm -p 18080:8080 danfse-oficial
npm run comparar -- test/fixtures/paridade/*.xml
```

O comparador exige texto idêntico, palavras a no máximo 0,6 pt de distância e menos de 0,3% de pixels diferentes.

## Pull requests

1. Faça um fork e crie uma branch a partir de `main`.
2. Inclua teste ou fixture **fictícia** (`test/fixtures/`) para o caso novo.
3. `npm test` precisa passar e o job de paridade também.
4. Preencha o modelo do PR. Mantenha o PR pequeno e com um único assunto.
5. Quem mantém o projeto revisa e aprova antes do merge (nada entra em `main` sem aprovação).

Commits em português ou inglês, mensagem curta no imperativo ("corrige quebra de linha com \n").

## Licença

Ao contribuir, você concorda que seu código segue a licença MIT do projeto (ver `LICENSE` e `NOTICE.md`).
