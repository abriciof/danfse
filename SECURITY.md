# Segurança

## Reportar uma vulnerabilidade

Use **Security → Report a vulnerability** neste repositório (relato privado). Não abra issue pública.
Respondo em até 7 dias.

## Escopo

O pacote lê XML não confiável, então o que interessa é: leitura de XML (DTD/entidades, tamanho, consumo de CPU/memória),
geração de PDF e dependências. Já existem: rejeição de `DOCTYPE`/`ENTITY`, limite de tamanho (5 MiB por padrão, teto de 32 MiB)
e `npm audit` no CI.

## Dados fiscais

O pacote não envia nada pela rede nem usa certificado. Ao reportar problemas, nunca anexe XMLs reais.
