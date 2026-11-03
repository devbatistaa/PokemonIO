// Solver do Mini Game: cruza as pistas (região, tipos, letra, tamanho, raridade) com a Pokédex.
'use strict';

const TIPOS_CORES = {
  NORMAL: '#a8a878',
  FIRE: '#f08030',
  WATER: '#6890f0',
  GRASS: '#78c850',
  ELECTRIC: '#f8d030',
  ICE: '#98d8d8',
  FIGHTING: '#c03028',
  POISON: '#a040a0',
  GROUND: '#e0c068',
  FLYING: '#a890f0',
  PSYCHIC: '#f85888',
  BUG: '#a8b820',
  ROCK: '#b8a038',
  GHOST: '#705898',
  DRAGON: '#7038f8',
  DARK: '#705848',
  STEEL: '#b8b8d0',
  FAIRY: '#ee99ac'
};

function regiaoDe(id) {
  id = Number(id);
  if (id <= 151) return 'kanto';
  if (id <= 251) return 'johto';
  if (id <= 386) return 'hoenn';
  if (id <= 493) return 'sinnoh';
  if (id <= 649) return 'unova';
  if (id <= 721) return 'kalos';
  if (id <= 809) return 'alola';
  if (id <= 905) return 'galar';
  return 'paldea';
}

function normalizarNome(texto) {
  if (!texto) return '';
  return String(texto)
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function formatarPadrao(letra, tamanho) {
  const l = String(letra || '').slice(0, 1).toUpperCase();
  const n = Number(tamanho) || 0;
  if (!n || !l) return '';
  return [l, ...Array(Math.max(0, n - 1)).fill('_')].join(' ');
}

function resolverCandidatos(vista, listaEspecies) {
  if (!vista || !Array.isArray(listaEspecies)) return [];

  const filtrados = listaEspecies.filter((pk) => {
    if (!pk || !pk.nome) return false;

    // 1. Região
    if (vista.regiao) {
      if (regiaoDe(pk.id) !== String(vista.regiao).toLowerCase()) return false;
    }

    // 2. Tipos
    if (Array.isArray(vista.tipos) && vista.tipos.length > 0) {
      const pkTipos = (pk.tipos || []).map((t) => String(t).toUpperCase());
      const vTipos = vista.tipos.map((t) => String(t).toUpperCase());

      // Se a pista traz 2 tipos, o pokémon deve conter ambos
      if (vTipos.length >= 2) {
        if (!vTipos.every((vt) => pkTipos.includes(vt))) return false;
      } else if (vTipos.length === 1) {
        // Se a pista traz 1 tipo
        if (!pkTipos.includes(vTipos[0])) return false;
      }
    }

    const norm = normalizarNome(pk.nome);

    // 3. Primeira Letra
    if (vista.letra) {
      if (!norm.startsWith(String(vista.letra).toLowerCase())) return false;
    }

    // 4. Tamanho do nome
    if (vista.tamanho && Number(vista.tamanho) > 0) {
      if (norm.length !== Number(vista.tamanho)) return false;
    }

    // 5. Lendário
    if (typeof vista.lendario === 'boolean') {
      const ehLendario = pk.raridade === 'LEGENDARY' || pk.raridade === 'MYTHIC';
      if (vista.lendario !== ehLendario) return false;
    }

    return true;
  });

  // Ordenação de precisão:
  // Se veio apenas 1 tipo em vista.tipos, prioriza os mono-tipos primeiro
  return filtrados.sort((a, b) => {
    if (Array.isArray(vista.tipos) && vista.tipos.length === 1) {
      const aMono = (a.tipos || []).length === 1 ? 0 : 1;
      const bMono = (b.tipos || []).length === 1 ? 0 : 1;
      if (aMono !== bMono) return aMono - bMono;
    }
    return a.id - b.id;
  });
}

const MinigameSolver = {
  TIPOS_CORES,
  regiaoDe,
  normalizarNome,
  formatarPadrao,
  resolverCandidatos
};

if (typeof window !== 'undefined') {
  window.MinigameSolver = MinigameSolver;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = MinigameSolver;
}
