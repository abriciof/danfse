// Catálogo IBGE de municípios/UF (dados em data/localidades.json, gerado pelo repositório oficial).
// No Node o arquivo é lido sozinho. No navegador não há sistema de arquivos: o aplicativo importa o JSON
// (`@abriciof/danfse/data/localidades.json`) e entrega com `definirLocalidades()` antes de gerar o PDF.

let leitorNode = null;
try {
  const fs = await import('node:fs');
  if (typeof fs.readFileSync === 'function') leitorNode = () => fs.readFileSync(new URL('../data/localidades.json', import.meta.url), 'utf8');
} catch {
  // navegador (ou bundler sem Node): segue sem leitor
}

let cache;

function montar(dados) {
  return {
    estados: new Map(dados.estados.map((e) => [e.codigo, e])),
    municipios: new Map(dados.municipios.map((m) => [m.codigo, m])),
  };
}

/** Entrega o catálogo já carregado (obrigatório no navegador; opcional no Node). */
export function definirLocalidades(dados) {
  cache = montar(dados);
}

function carregar() {
  if (!cache) {
    if (!leitorNode) throw new Error('Catálogo de municípios não carregado: chame definirLocalidades(dados) antes de gerar o PDF.');
    cache = montar(JSON.parse(leitorNode()));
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
