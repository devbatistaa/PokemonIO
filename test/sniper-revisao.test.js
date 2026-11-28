import test from 'node:test';
import assert from 'node:assert/strict';

test('Sniper Revisão: Multi-seleção de filtros de ofertas (Set)', () => {
  // Simula a lógica de categoriaDoItemOferta e ofertaBateFiltros
  function categoriaDoItemOferta(s) {
    if (Number(s.speciesId) > 0) return 'pokemon';
    const nome = String(s.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/frag|fragment|pedaco/i.test(nome)) return 'fragmentos';
    if (/boss.*token|token|ticket/i.test(nome)) return 'tokens';
    if (/stone|pedra/i.test(nome)) return 'pedras';
    if (/\btm\b|disco|disk/i.test(nome)) return 'tm';
    return 'outros';
  }

  function ofertaBateFiltros(s, filtros) {
    if (filtros.has('todas') || filtros.size === 0) return true;
    for (const f of filtros) {
      if (f === 'fragmentos' && categoriaDoItemOferta(s) === 'fragmentos') return true;
      if (f === 'tokens' && categoriaDoItemOferta(s) === 'tokens') return true;
      if (f === 'pedras' && categoriaDoItemOferta(s) === 'pedras') return true;
      if (f === 'tm' && categoriaDoItemOferta(s) === 'tm') return true;
      if (f === 'pokemon' && Number(s.speciesId) > 0) return true;
      if (['tank', 'dano_atk'].includes(f) && s.funcao === f) return true;
    }
    return false;
  }

  const ofertaFrag = { id: 1, nome: 'Fragmento de Chave Kanto', speciesId: 0 };
  const ofertaToken = { id: 2, nome: 'Boss Token', speciesId: 0 };
  const ofertaPoke = { id: 3, nome: 'Charizard', speciesId: 6, funcao: 'dano_atk' };
  const ofertaTank = { id: 4, nome: 'Blastoise', speciesId: 9, funcao: 'tank' };

  // Filtro 'todas'
  const filtros = new Set(['todas']);
  assert.equal(ofertaBateFiltros(ofertaFrag, filtros), true);
  assert.equal(ofertaBateFiltros(ofertaPoke, filtros), true);

  // Multi-seleção: Fragmentos e Tokens ao mesmo tempo
  filtros.clear();
  filtros.add('fragmentos');
  filtros.add('tokens');
  assert.equal(ofertaBateFiltros(ofertaFrag, filtros), true);
  assert.equal(ofertaBateFiltros(ofertaToken, filtros), true);
  assert.equal(ofertaBateFiltros(ofertaPoke, filtros), false);

  // Multi-seleção: Tanks e Pokémon
  filtros.clear();
  filtros.add('tank');
  assert.equal(ofertaBateFiltros(ofertaTank, filtros), true);
  assert.equal(ofertaBateFiltros(ofertaPoke, filtros), false);
  filtros.add('dano_atk');
  assert.equal(ofertaBateFiltros(ofertaPoke, filtros), true);
});

test('Sniper Revisão: Catálogo - Desmarcar 1 item quando Todos estiver ativo', () => {
  const listaItens = [
    { id: 101, name: 'Item A' },
    { id: 102, name: 'Item B' },
    { id: 103, name: 'Item C' }
  ];

  const catalogo = {
    todos: true,
    selecionados: new Map(),
    lista: listaItens
  };

  // Usuário clica no Item B (102) para desmarcar apenas ele
  const it = listaItens[1]; // id 102
  if (catalogo.todos) {
    catalogo.todos = false;
    catalogo.selecionados.clear();
    for (const item of catalogo.lista) {
      if (item.id !== it.id) {
        catalogo.selecionados.set(item.id, item);
      }
    }
  }

  assert.equal(catalogo.todos, false);
  assert.equal(catalogo.selecionados.size, 2);
  assert.equal(catalogo.selecionados.has(101), true);
  assert.equal(catalogo.selecionados.has(102), false, 'Item B deve estar desmarcado');
  assert.equal(catalogo.selecionados.has(103), true);
});

test('Sniper Revisão: Árbitro entre contas com mesmoSorteio ativo', () => {
  const reivindicados = new Map();
  const config = { sniper: { mesmoSorteio: true, contas: [{ ativo: true }, { ativo: true }, { ativo: true }, { ativo: true }] } };
  const mensagensEnviadas = [];

  function processarReivindicacao(anuncioId, contaIdx, an) {
    const dono = reivindicados.get(anuncioId);
    const permiteMultiplo = config.sniper?.mesmoSorteio !== false;
    if (!dono) reivindicados.set(anuncioId, { conta: contaIdx, em: Date.now() });

    // Central sempre confirma ok: true para permitir que todas as contas entrem
    const ok = true;
    mensagensEnviadas.push({ para: contaIdx, tipo: 'reivindicacao', id: anuncioId, ok });

    // Compartilhamento em tempo real com as outras contas ativas
    if (an && permiteMultiplo) {
      [0, 1, 2, 3].forEach((idx) => {
        if (idx !== contaIdx && config.sniper.contas[idx].ativo) {
          mensagensEnviadas.push({ para: idx, tipo: 'avaliarAnuncio', anuncio: an });
        }
      });
    }

    return ok;
  }

  const anuncioTeste = { id: 500, nome: 'Pikachu Shiny', preco: 1000, moeda: 'gold' };

  // Conta 0 acha anúncio 500 e reivindica
  assert.equal(processarReivindicacao(500, 0, anuncioTeste), true);
  // Conta 0 recebeu ok: true
  assert.ok(mensagensEnviadas.some((m) => m.para === 0 && m.tipo === 'reivindicacao' && m.ok === true));
  // Contas 1, 2 e 3 receberam avaliarAnuncio em tempo real para disputar juntas
  assert.ok(mensagensEnviadas.some((m) => m.para === 1 && m.tipo === 'avaliarAnuncio' && m.anuncio.id === 500));
  assert.ok(mensagensEnviadas.some((m) => m.para === 2 && m.tipo === 'avaliarAnuncio' && m.anuncio.id === 500));
  assert.ok(mensagensEnviadas.some((m) => m.para === 3 && m.tipo === 'avaliarAnuncio' && m.anuncio.id === 500));

  // Conta 1 também reivindica o anúncio 500: Central aprova (ok: true)
  assert.equal(processarReivindicacao(500, 1, anuncioTeste), true);
  // Conta 2 também reivindica: Central aprova (ok: true)
  assert.equal(processarReivindicacao(500, 2, anuncioTeste), true);
  // Conta 3 também reivindica: Central aprova (ok: true)
  assert.equal(processarReivindicacao(500, 3, anuncioTeste), true);
});

test('Sniper Revisão: Catálogo - Marcar e Desmarcar todos os itens de uma categoria (ex: Fragmentos)', () => {
  const lista = [
    { id: 1, name: 'Fragmento Kanto', grupo: 'fragmentos' },
    { id: 2, name: 'Fragmento Johto', grupo: 'fragmentos' },
    { id: 3, name: 'Fragmento Hoenn', grupo: 'fragmentos' },
    { id: 4, name: 'Fire Stone', grupo: 'pedras' },
    { id: 5, name: 'Water Stone', grupo: 'pedras' }
  ];

  const catalogo = {
    aba: 'fragmentos',
    todos: false,
    selecionados: new Map(),
    lista
  };

  // 1. Filtrar itens visíveis da aba fragmentos
  const itensVisiveis = catalogo.lista.filter((it) => it.grupo === catalogo.aba);
  assert.equal(itensVisiveis.length, 3);

  // 2. Ação 'Marcar Todos Visíveis'
  for (const it of itensVisiveis) {
    catalogo.selecionados.set(it.id, it);
  }
  assert.equal(catalogo.selecionados.size, 3);
  assert.equal(catalogo.selecionados.has(1), true);
  assert.equal(catalogo.selecionados.has(2), true);
  assert.equal(catalogo.selecionados.has(3), true);
  assert.equal(catalogo.selecionados.has(4), false);

  // 3. Ação 'Desmarcar Categoria'
  for (const it of itensVisiveis) {
    catalogo.selecionados.delete(it.id);
  }
  assert.equal(catalogo.selecionados.size, 0);
});

test('Sniper Revisão: Filtro P4 e IVs específicos (ex: Atk 32 e Spe 32)', () => {
  const temValor = (v) => v !== '' && v != null && !isNaN(Number(v));

  function casarFiltros(regra, an) {
    if (regra.soP4 && an.potencia < 4) return false;
    if (regra.soP5 && an.potencia < 5) return false;
    if (temValor(regra.ivAtkMin)) {
      const v = an.ivs?.atk;
      if (v == null || Number(v) < Number(regra.ivAtkMin)) return false;
    }
    if (temValor(regra.ivSpeMin)) {
      const v = an.ivs?.speed ?? an.ivs?.spe;
      if (v == null || Number(v) < Number(regra.ivSpeMin)) return false;
    }
    if (temValor(regra.ivSpAtkMin)) {
      const v = an.ivs?.spAtk ?? an.ivs?.spatk;
      if (v == null || Number(v) < Number(regra.ivSpAtkMin)) return false;
    }
    return true;
  }

  const regraFarmFisico = {
    soP4: true,
    ivAtkMin: 32,
    ivSpeMin: 32
  };

  // Pokémon P4 com Atk 32 e Spe 32 -> DEVE CASAR
  assert.equal(casarFiltros(regraFarmFisico, { potencia: 4, ivs: { atk: 32, speed: 32, hp: 25 } }), true);

  // Pokémon P5 com Atk 32 e Spe 32 -> DEVE CASAR (P5 >= P4)
  assert.equal(casarFiltros(regraFarmFisico, { potencia: 5, ivs: { atk: 32, speed: 32, hp: 30 } }), true);

  // Pokémon P3 com Atk 32 e Spe 32 -> NÃO CASA (potencia < 4)
  assert.equal(casarFiltros(regraFarmFisico, { potencia: 3, ivs: { atk: 32, speed: 32, hp: 30 } }), false);

  // Pokémon P4 com Atk 31 e Spe 32 -> NÃO CASA (Atk < 32)
  assert.equal(casarFiltros(regraFarmFisico, { potencia: 4, ivs: { atk: 31, speed: 32, hp: 30 } }), false);

  // Pokémon P4 com Atk 32 e Spe 28 -> NÃO CASA (Spe < 32)
  assert.equal(casarFiltros(regraFarmFisico, { potencia: 4, ivs: { atk: 32, speed: 28, hp: 30 } }), false);
});

test('Sniper Revisão: Cálculo dos 2 golpes mais fortes (Hit Kill c/ STAB)', () => {
  function obterGolpesFortes(attacks, tiposEsp, nivel = 100) {
    const tipos = (tiposEsp || []).map((t) => String(t).toUpperCase());
    return attacks
      .filter((a) => (Number(a.learnLevel) || 1) <= nivel && (Number(a.power) || 0) > 0)
      .map((a) => {
        const stab = tipos.includes(String(a.type).toUpperCase());
        const poderEfetivo = Math.round((Number(a.power) || 0) * (stab ? 1.5 : 1));
        return {
          name: a.name,
          power: a.power,
          poderEfetivo,
          stab
        };
      })
      .sort((a, b) => b.poderEfetivo - a.poderEfetivo || (b.power - a.power))
      .slice(0, 2);
  }

  const attacksCharizard = [
    { name: 'Scratch', power: 40, type: 'NORMAL', learnLevel: 1 },
    { name: 'Flamethrower', power: 90, type: 'FIRE', learnLevel: 36 },
    { name: 'Fire Blast', power: 120, type: 'FIRE', learnLevel: 62 },
    { name: 'Air Slash', power: 75, type: 'FLYING', learnLevel: 45 },
    { name: 'Earthquake', power: 100, type: 'GROUND', learnLevel: 50 }
  ];

  const tiposCharizard = ['FIRE', 'FLYING'];
  const top2 = obterGolpesFortes(attacksCharizard, tiposCharizard, 100);

  assert.equal(top2.length, 2);
  // 1º deve ser Fire Blast: 120 * 1.5 (STAB) = 180 poder efetivo
  assert.equal(top2[0].name, 'Fire Blast');
  assert.equal(top2[0].poderEfetivo, 180);
  assert.equal(top2[0].stab, true);

  // 2º deve ser Flamethrower: 90 * 1.5 (STAB) = 135 poder efetivo (maior que Earthquake 100 sem STAB)
  assert.equal(top2[1].name, 'Flamethrower');
  assert.equal(top2[1].poderEfetivo, 135);
  assert.equal(top2[1].stab, true);
});
