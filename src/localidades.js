// Catálogo IBGE de municípios/UF (dados em data/localidades.json, gerado pelo repositório oficial).
import { readFileSync } from 'node:fs';

let cache;

function carregar() {
  if (!cache) {
    const dados = JSON.parse(readFileSync(new URL('../data/localidades.json', import.meta.url), 'utf8'));
    cache = {
      estados: new Map(dados.estados.map((e) => [e.codigo, e])),
      municipios: new Map(dados.municipios.map((m) => [m.codigo, m])),
    };
  }
  return cache;
}

/** @returns {{nome: string, uf: string} | null} */
export function buscarMunicipio(codigo) {
  const { estados, municipios } = carregar();
  const m = municipios.get(codigo);
  if (!m) return null;
  const e = estados.get(m.ufCodigo);
  if (!e) throw new Error(`município ${m.codigo} (${m.nome}) referencia UF ${m.ufCodigo} inexistente no catálogo`);
  return { nome: m.nome, uf: e.sigla };
}
