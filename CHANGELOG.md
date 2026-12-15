# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versionamento semântico.

## [0.2.0]

- Funciona no navegador: sem `Buffer`, `fs` ou `process`. Novas funções `definirLocalidades(dados)` e `definirLogo(bytes)` entregam o catálogo de municípios e o logotipo (no Node continuam sendo lidos do pacote). No navegador `gerarDanfse` resolve com `Uint8Array`.
- `exports` agora inclui `data/localidades.json` e `assets/logo-nfse.png`.
- O limite de tamanho do XML conta bytes em UTF-8 (antes dependia de `Buffer`; o resultado é o mesmo).
- Declarações de tipo TypeScript (`types` e `exports`), com teste de tipos em modo estrito no CI.
- O XML de entrada agora também aceita `Uint8Array`.

## [0.1.0]

- Primeiro lançamento: port para Node.js do gerador oficial do DANFSe (Receita Federal, release 1.0.0; NT SE/CGNFS-e 008/2026 v1.02, DANFSe v2.0).
- `gerarDanfse(xml, { situacao | stc, canhoto, maxBytes })` e CLI `danfse`.
- Conferido contra o gerador oficial em 133 notas reais e 35 casos sintéticos (texto idêntico, palavras no mesmo lugar, pixels equivalentes).
