// Motor de Formatação e Cálculo de Delta do Relatório Periódico no Telegram
// Compatível com Node.js (CommonJS) e navegador (window.RelatorioTelegram).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.RelatorioTelegram = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROTULOS_DROPS = [
    ['boss', 'Boss Token'],
    ['chave', 'Frag. Chave'],
    ['shinyStone', 'Frag. Shiny Stone'],
    ['bike', 'Frag. Bicicleta'],
    ['ovoShiny', 'Frag. Ovo Shiny'],
    ['mystic', 'Mystic Ticket']
  ];

  function fmtCurto(n) {
    const num = Number(n);
    if (!Number.isFinite(num) || num < 0) return '0';
    if (num >= 1e9) return `${(num / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}B`;
    if (num >= 1e6) return `${(num / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}M`;
    if (num >= 1e4) return `${(num / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
    return Math.round(num).toLocaleString('pt-BR');
  }

  function fmtDuracaoPeriodo(min) {
    const m = Math.max(1, Math.round(Number(min) || 60));
    if (m < 60) return `últimos ${m} min`;
    const h = m / 60;
    if (Number.isInteger(h)) return h === 1 ? 'última 1h' : `últimas ${h}h`;
    return `últimos ${m} min`;
  }

  function fmtEtaMin(xpFalta, xpPorHora) {
    if (!(xpFalta > 0) || !(xpPorHora > 0)) return '';
    const horas = xpFalta / xpPorHora;
    const min = Math.round(horas * 60);
    if (min < 1) return '<1 min';
    if (min < 60) return `~${min} min`;
    const h = Math.floor(min / 60);
    const r = min % 60;
    return r > 0 ? `~${h}h ${r}m` : `~${h}h`;
  }

  const NOMES_BOLAS = { 1: 'Poké Ball', 2: 'Great Ball', 3: 'Super Ball', 4: 'Ultra Ball', 5: 'Beast Ball' };

  function fmtTempoRestante(ms) {
    const seg = Math.floor(Math.max(0, ms) / 1000);
    if (seg < 60) return `${seg}s`;
    const min = Math.floor(seg / 60);
    if (min < 60) return `${min}m`;
    const h = Math.floor(min / 60);
    const r = min % 60;
    return r > 0 ? `${h}h${String(r).padStart(2, '0')}m` : `${h}h`;
  }

  function criarSnapshot(tel, agora = Date.now(), extra = {}) {
    const t = tel || {};
    const drops = t.drops || {};
    const copiaDrops = {};
    for (const [k] of ROTULOS_DROPS) copiaDrops[k] = Number(drops[k]) || 0;
    return {
      em: agora,
      inicioSessao: Number(t.inicio) || 0,
      goldGanho: Number(t.goldGanho) || 0,
      xpTreinador: Number(t.xpTreinador) || 0,
      xpPokemon: Number(t.xpPokemon) || 0,
      abates: Number(t.abates) || 0,
      capturas: Number(t.capturas) || 0,
      bolasGastas: Number(t.gastos?.bolas) || 0,
      topCatchQtd: Number(extra?.topCatchQtd) || 0,
      nivelTreinador: Number(t.nivel) || 0,
      nivelPokemon: Number(t.ativo?.nivel) || 0,
      nomePokemon: String(t.ativo?.nome || ''),
      shiniesVistos: Number(t.shiniesVistos) || 0,
      shiniesCapturados: Number(t.shiniesCapturados) || 0,
      drops: copiaDrops,
      extras: {}
    };
  }

  function calcularDeltaCampo(atual, anterior, mesmaSessao) {
    const a = Number(atual) || 0;
    const b = mesmaSessao ? (Number(anterior) || 0) : 0;
    return a >= b ? (a - b) : a;
  }

  function calcularTextoProximoNivel(tel, deltaXpPk, deltaXpTr, horasPeriodo, snap = null) {
    if (!tel) return '';
    const at = tel.ativo || {};
    const nomePk = at.nome || 'Pokémon ativo';
    const nvPk = Number(at.nivel) || 0;
    const nvTr = Number(tel.nivel) || 0;
    const partes = [];

    const mesmoPk = !snap?.nomePokemon || !at.nome || snap.nomePokemon === at.nome;
    const subiuPk = (snap && snap.nivelPokemon > 0 && nvPk > snap.nivelPokemon && mesmoPk)
      ? (nvPk - snap.nivelPokemon)
      : 0;
    const subiuTr = (snap && snap.nivelTreinador > 0 && nvTr > snap.nivelTreinador)
      ? (nvTr - snap.nivelTreinador)
      : 0;

    let faltaPk = null;
    if (typeof at.xpFalta === 'number' && isFinite(at.xpFalta) && at.xpFalta > 0) {
      faltaPk = Math.round(at.xpFalta);
    } else if (typeof at.xp === 'number' && typeof at.xpProx === 'number' && at.xpProx > at.xp) {
      faltaPk = Math.round(at.xpProx - at.xp);
    }
    const xpPkHora = horasPeriodo > 0 && deltaXpPk > 0 ? Math.round(deltaXpPk / horasPeriodo) : 0;
    if (nvPk > 0 || faltaPk != null) {
      const tagUpPk = subiuPk > 0 ? `🎉 Upou +${subiuPk} nv (${snap.nivelPokemon.toLocaleString('pt-BR')} → ${nvPk.toLocaleString('pt-BR')})` : `${nomePk} Nv ${nvPk.toLocaleString('pt-BR')}`;
      if (faltaPk != null) {
        const eta = fmtEtaMin(faltaPk, xpPkHora);
        partes.push(`🧬 ${subiuPk > 0 ? `${nomePk}: ${tagUpPk}` : tagUpPk} · faltam ${fmtCurto(faltaPk)} XP p/ Nv ${(nvPk + 1).toLocaleString('pt-BR')}${eta ? ` (${eta})` : ''}`);
      } else {
        partes.push(`🧬 ${subiuPk > 0 ? `${nomePk}: ${tagUpPk}` : `Ativo: ${tagUpPk}`}`);
      }
    }

    let faltaTr = null;
    if (typeof tel.xpAtual === 'number' && typeof tel.xpProx === 'number' && tel.xpProx > tel.xpAtual) {
      faltaTr = Math.round(tel.xpProx - tel.xpAtual);
    }
    const xpTrHora = (Number(tel.xpH) > 0 ? Number(tel.xpH) : (horasPeriodo > 0 && deltaXpTr > 0 ? Math.round(deltaXpTr / horasPeriodo) : 0));
    if (nvTr > 0 && (faltaTr != null || subiuTr > 0)) {
      const tagUpTr = subiuTr > 0 ? `🎉 Upou +${subiuTr} nv (${snap.nivelTreinador.toLocaleString('pt-BR')} → ${nvTr.toLocaleString('pt-BR')})` : `Treinador Nv ${nvTr.toLocaleString('pt-BR')}`;
      if (faltaTr != null) {
        const eta = fmtEtaMin(faltaTr, xpTrHora);
        partes.push(`🎓 ${subiuTr > 0 ? `Treinador: ${tagUpTr}` : tagUpTr}: faltam ${fmtCurto(faltaTr)} XP p/ Nv ${(nvTr + 1).toLocaleString('pt-BR')}${eta ? ` (${eta})` : ''}`);
      } else {
        partes.push(`🎓 Treinador: ${tagUpTr}`);
      }
    }

    return partes.join('\n');
  }

  function resumirBuffs(tel, agora) {
    const b = tel?.buffs;
    if (!b) return '';
    const refAgora = Number(b.agoraServidor) || agora;
    const itens = Array.isArray(b.itens) ? b.itens : [];
    const ativos = [];
    for (const it of itens) {
      if (!it || !it.rotulo) continue;
      if (it.ate != null && Number(it.ate) <= refAgora) continue;
      const tempo = it.ate != null ? ` (${fmtTempoRestante(Number(it.ate) - refAgora)})` : '';
      const ef = it.efeitoTexto && !it.rotulo.includes(it.efeitoTexto) ? ` ${it.efeitoTexto}` : '';
      ativos.push(`${it.rotulo}${ef}${tempo}`);
    }
    const mults = [];
    if (Number(b.xpPk) > 1) mults.push(`XP Poké ${Number(b.xpPk).toFixed(2).replace('.', ',')}×`);
    if (Number(b.xpTr) > 1 && Math.abs((Number(b.xpTr) || 1) - (Number(b.xpPk) || 1)) >= 0.05) {
      mults.push(`XP Tr ${Number(b.xpTr).toFixed(2).replace('.', ',')}×`);
    }
    if (!ativos.length && !mults.length) return '';
    const lista = ativos.slice(0, 5).join(' · ') + (ativos.length > 5 ? ` +${ativos.length - 5}` : '');
    return `⏱️ Buffs${mults.length ? ` [${mults.join(' · ')}]` : ''}: ${lista || 'ativos'}`;
  }

  function resumirAutomacaoEstoque(item, deltaBolas) {
    const partes = [];
    const tc = item.topCatch;
    const cap = item.captura;
    const tel = item.tel;
    if (tc?.ativo) {
      const ganhoTc = item.snapshot && tc.especiesSemana >= (item.snapshot.topCatchQtd || 0)
        ? tc.especiesSemana - (item.snapshot.topCatchQtd || 0)
        : 0;
      const txtTc = `🏆 Top Catch: ${tc.pausadoShiny ? 'Pausa Shiny' : 'Ativo'} (${tc.especiesSemana || 0} esp.${ganhoTc > 0 ? ` · +${ganhoTc} na hora` : ''})`;
      partes.push(txtTc);
    }
    if (cap) {
      const ballId = Number(cap.ballId) || Number(tel?.estoque?.bola?.id) || 4;
      const nomeBola = NOMES_BOLAS[ballId] || tel?.estoque?.bola?.nome || `Bola #${ballId}`;
      const qtdBola = cap.bolas?.[ballId] ?? tel?.estoque?.bola?.qtd;
      const statusCap = cap.pausa === 'sem_bola' ? '⚠️ SEM BOLA' : (cap.ativo ? 'Captura ON' : 'Captura OFF');
      const txtBola = qtdBola != null ? `${nomeBola}: ${fmtCurto(qtdBola)}` : nomeBola;
      partes.push(`🎯 ${statusCap} (${txtBola}${deltaBolas > 0 ? ` · -${fmtCurto(deltaBolas)} bolas` : ''})`);
    }
    if (item.sniper?.ativo) {
      partes.push(`⚡ Sniper ON${item.sniper.agendados ? ` (${item.sniper.agendados} fila)` : ''}`);
    }
    return partes.join(' · ');
  }

  function resumirRarosPeriodo(tel, snap, mesmaSessao) {
    const lista = [];
    const drops = tel?.drops || {};
    const snapDrops = snap?.drops || {};
    const nomesContados = new Set();

    for (const [chave, rotulo] of ROTULOS_DROPS) {
      const qtd = calcularDeltaCampo(drops[chave], snapDrops[chave], mesmaSessao);
      if (qtd > 0) {
        lista.push(`${qtd}× ${rotulo}`);
        nomesContados.add(rotulo.toLowerCase());
      }
    }

    const extras = snap?.extras || {};
    for (const [nome, qtd] of Object.entries(extras)) {
      if (!(qtd > 0)) continue;
      const lower = String(nome).toLowerCase();
      if (nomesContados.has(lower)) continue;
      if (lower.includes('boss token') && nomesContados.has('boss token')) continue;
      if (lower.includes('ovo shiny') && nomesContados.has('frag. ovo shiny')) continue;
      if (lower.includes('shiny stone') && nomesContados.has('frag. shiny stone')) continue;
      if (lower.includes('bicicleta') && nomesContados.has('frag. bicicleta')) continue;
      if (lower.includes('chave') && nomesContados.has('frag. chave')) continue;
      lista.push(`${qtd}× ${nome}`);
    }

    const shCap = calcularDeltaCampo(tel?.shiniesCapturados, snap?.shiniesCapturados, mesmaSessao);
    const shVisto = calcularDeltaCampo(tel?.shiniesVistos, snap?.shiniesVistos, mesmaSessao);
    if (shCap > 0) lista.push(`🌟 ${shCap}× Shiny capturado`);
    else if (shVisto > 0) lista.push(`✨ ${shVisto}× Shiny visto`);

    return lista;
  }

  function formatarRelatorioTelegram({ contasInfo = [], intervaloMin = 60, agora = Date.now() } = {}) {
    const cab = `📊 Relatório PokeIdle (${fmtDuracaoPeriodo(intervaloMin)})`;
    const blocos = [cab];
    let totalGold = 0;
    let totalXpPk = 0;
    let totalAbates = 0;
    let totalCap = 0;
    let onlineN = 0;
    let habilitadasN = 0;

    for (const item of contasInfo) {
      if (!item || item.habilitada === false) continue;
      habilitadasN++;
      const nome = item.nome || `Conta ${(item.idx ?? 0) + 1}`;
      if (!item.conectado || !item.tel) {
        blocos.push(`⚪ ${nome}\nStatus: offline / desconectada`);
        continue;
      }
      onlineN++;

      const tel = item.tel;
      const snap = item.snapshot || null;
      const mesmaSessao = Boolean(snap && snap.inicioSessao && snap.inicioSessao === (Number(tel.inicio) || 0));
      const msDecorrido = snap ? Math.max(60_000, agora - (Number(snap.em) || agora)) : Math.max(60_000, agora - (Number(tel.inicio) || agora));
      const horas = msDecorrido / 3_600_000;

      const deltaGold = snap ? calcularDeltaCampo(tel.goldGanho, snap.goldGanho, mesmaSessao) : (Number(tel.goldGanho) || 0);
      const deltaXpPk = snap ? calcularDeltaCampo(tel.xpPokemon, snap.xpPokemon, mesmaSessao) : (Number(tel.xpPokemon) || 0);
      const deltaXpTr = snap ? calcularDeltaCampo(tel.xpTreinador, snap.xpTreinador, mesmaSessao) : (Number(tel.xpTreinador) || 0);
      const deltaAbates = snap ? calcularDeltaCampo(tel.abates, snap.abates, mesmaSessao) : (Number(tel.abates) || 0);
      const deltaCap = snap ? calcularDeltaCampo(tel.capturas, snap.capturas, mesmaSessao) : (Number(tel.capturas) || 0);
      const deltaBolas = snap ? calcularDeltaCampo(tel.gastos?.bolas, snap.bolasGastas, mesmaSessao) : (Number(tel.gastos?.bolas) || 0);

      totalGold += deltaGold;
      totalXpPk += deltaXpPk;
      totalAbates += deltaAbates;
      totalCap += deltaCap;

      const saldos = [];
      if (typeof item.gold === 'number') saldos.push(`${fmtCurto(item.gold)} C`);
      if (typeof item.gemas === 'number' && item.gemas > 0) saldos.push(`${fmtCurto(item.gemas)} G`);
      if (typeof item.diamantes === 'number' && item.diamantes > 0) saldos.push(`${fmtCurto(item.diamantes)} 💎`);

      const rota = tel.hunt || tel.huntSlug || 'sem hunt definida';
      const goldHora = Number(tel.goldH) > 0 ? Number(tel.goldH) : Math.round(deltaGold / horas);
      const xpHoraTr = Number(tel.xpH) > 0 ? Number(tel.xpH) : Math.round(deltaXpTr / horas);
      const xpHoraPk = Math.round(deltaXpPk / horas);

      const linhaXp = Math.abs(deltaXpPk - deltaXpTr) < 1000
        ? `⚡ XP: +${fmtCurto(deltaXpPk)} (${fmtCurto(xpHoraTr)}/h)`
        : `⚡ XP Poké: +${fmtCurto(deltaXpPk)} (${fmtCurto(xpHoraPk)}/h) · Treinador: +${fmtCurto(deltaXpTr)} (${fmtCurto(xpHoraTr)}/h)`;

      const linhas = [
        `🟢 ${nome}${saldos.length ? ` · Saldo: ${saldos.join(' · ')}` : ''}`,
        `📍 ${rota}${deltaAbates > 0 ? ` · ${fmtCurto(deltaAbates)} abates` : ''}${deltaCap > 0 ? ` · ${fmtCurto(deltaCap)} cap.` : ''}`,
        `🪙 Gold: +${fmtCurto(deltaGold)} (${fmtCurto(goldHora)}/h) · ${linhaXp}`
      ];

      const proxNivel = calcularTextoProximoNivel(tel, deltaXpPk, deltaXpTr, horas, snap);
      if (proxNivel) linhas.push(proxNivel);

      const linhaBuffs = resumirBuffs(tel, agora);
      if (linhaBuffs) linhas.push(linhaBuffs);

      const linhaAuto = resumirAutomacaoEstoque(item, deltaBolas);
      if (linhaAuto) linhas.push(linhaAuto);

      const raros = resumirRarosPeriodo(tel, snap, mesmaSessao);
      linhas.push(`💎 Raros: ${raros.length ? raros.join(', ') : 'nenhum neste período'}`);

      blocos.push(linhas.join('\n'));
    }

    if (onlineN > 1) {
      blocos.push(`📌 Total (${onlineN}/${habilitadasN} on): +${fmtCurto(totalGold)} Gold · +${fmtCurto(totalXpPk)} XP Poké · ${fmtCurto(totalAbates)} abates · ${fmtCurto(totalCap)} cap.`);
    }

    if (blocos.length === 1) {
      blocos.push('Nenhuma conta marcada/conectada no momento.');
    }
    return blocos.join('\n\n').slice(0, 4000);
  }

  function precisaAprovacaoSniper(regra, precoAnuncio, moeda) {
    if (!regra) return false;
    if (regra.aprovar) return true;
    const limiar = moeda === 'orb'
      ? Number(regra.aprovarApartirGemas) || 0
      : Number(regra.aprovarApartirGold) || 0;
    return limiar > 0 && Number(precoAnuncio) >= limiar;
  }

  function interpretarRespostaSniperTelegram(texto) {
    const norm = String(texto || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/^[!/]+/, '')
      .replace(/[.!?]+$/g, '')
      .trim();
    if (!norm) return null;
    if (['sim', 's', 'comprar', 'compra', 'pode comprar', 'ok', 'yes', 'y', '👍', '✅'].includes(norm)) {
      return 'comprar';
    }
    if (['nao', 'n', 'ignorar', 'ignora', 'cancelar', 'cancela', 'recusar', 'passa', 'no', '❌', '👎'].includes(norm)) {
      return 'ignorar';
    }
    return null;
  }

  function fmtIvsLinhaTelegram(ivs, ivTotal) {
    const temObj = ivs && typeof ivs === 'object';
    const num = (v) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);
    const hp = temObj ? num(ivs.hp) : null;
    const atk = temObj ? num(ivs.atk) : null;
    const def = temObj ? num(ivs.def) : null;
    const spa = temObj ? num(ivs.spatk ?? ivs.spa ?? ivs.spAtk) : null;
    const spd = temObj ? num(ivs.spdef ?? ivs.spd ?? ivs.spDef) : null;
    const spe = temObj ? num(ivs.spd_speed ?? ivs.spe ?? ivs.speed ?? (ivs.spdef != null ? ivs.spd : null)) : null;

    const somaCalc = [hp, atk, def, spa, spd, spe].every((x) => x != null)
      ? (hp + atk + def + spa + spd + spe)
      : null;
    const total = num(ivTotal) ?? somaCalc;
    const partes = [];
    if (hp != null) partes.push(`HP ${hp}`);
    if (atk != null) partes.push(`ATK ${atk}`);
    if (def != null) partes.push(`DEF ${def}`);
    if (spa != null) partes.push(`SpA ${spa}`);
    if (spd != null) partes.push(`SpD ${spd}`);
    if (spe != null) partes.push(`SPE ${spe}`);
    if (!partes.length && total == null) return '';
    const cab = total != null ? `📊 IVs (${total}/192)` : '📊 IVs';
    return partes.length ? `${cab}: ${partes.join(' · ')}` : cab;
  }

  function resumirMediaPokemonHistorico(linhas = [], nomePokemon = '') {
    const alvo = String(nomePokemon || '').trim().toLowerCase();
    if (!alvo || !Array.isArray(linhas) || !linhas.length) return null;
    const esc = alvo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rxNome = new RegExp(`(^|\\b)${esc}(\\b|$)`, 'i');
    let somaCoins = 0;
    let qtdCoins = 0;
    let somaGemas = 0;
    let qtdGemas = 0;
    for (const l of linhas) {
      if (!l || l.tipo !== 'pokemon') continue;
      const nomeL = String(l.nome || '').trim().toLowerCase();
      const descL = String(l.descricao || '');
      const bate = nomeL ? nomeL === alvo : rxNome.test(descL);
      if (!bate) continue;
      const bruto = Number(l.bruto) || 0;
      if (!(bruto > 0)) continue;
      if (l.moeda === 'orb') {
        somaGemas += bruto;
        qtdGemas++;
      } else if (l.moeda === 'gold') {
        somaCoins += bruto;
        qtdCoins++;
      }
    }
    const totalVendas = qtdCoins + qtdGemas;
    if (!totalVendas) return null;
    return {
      totalVendas,
      qtdCoins,
      mediaCoins: qtdCoins ? Math.round(somaCoins / qtdCoins) : 0,
      qtdGemas,
      mediaGemas: qtdGemas ? Math.round(somaGemas / qtdGemas) : 0
    };
  }

  const TIPOS_PT = {
    NORMAL: 'Normal',
    FIRE: 'Fogo',
    WATER: 'Água',
    GRASS: 'Planta',
    ELECTRIC: 'Elétrico',
    ICE: 'Gelo',
    FIGHTING: 'Lutador',
    POISON: 'Veneno',
    GROUND: 'Terra',
    FLYING: 'Voador',
    PSYCHIC: 'Psíquico',
    BUG: 'Inseto',
    ROCK: 'Pedra',
    GHOST: 'Fantasma',
    DRAGON: 'Dragão',
    DARK: 'Sombrio',
    STEEL: 'Aço',
    FAIRY: 'Fada'
  };

  function formatarTiposTelegram(tipos) {
    if (!Array.isArray(tipos) || !tipos.length) return '';
    return tipos
      .map((t) => {
        const up = String(t || '').trim().toUpperCase();
        if (!up) return '';
        const pt = TIPOS_PT[up];
        return pt ? `${pt} (${up})` : up;
      })
      .filter(Boolean)
      .join(' / ');
  }

  function formatarPerguntaSniperTelegram(s, contaNome = 'Conta 1') {
    if (!s) return '';
    const ehPokemon = Boolean(
      (s.speciesId && Number(s.speciesId) > 0) ||
      s.funcao ||
      s.notaFinal ||
      s.tipoRegra === 'pokemon' ||
      s.tipoRegra === 'flip'
    );
    const moedaRotulo = s.moeda === 'orb' ? 'Gemas' : 'Coins';
    const precoUnit = Number(s.preco) || 0;
    const qtd = Math.max(1, Number(s.qtd) || 1);
    const precoStr = `${fmtCurto(precoUnit)} ${moedaRotulo} (${Math.round(precoUnit).toLocaleString('pt-BR')})`;

    const linhas = [`🎯 ${contaNome} — Sniper achou uma oferta!`];

    if (ehPokemon) {
      const tagShiny = s.shiny ? '✨ Shiny ' : '';
      const nv = Number(s.nivel) || 1;
      linhas.push(`🧬 Pokémon: ${tagShiny}${s.nome || 'Pokémon'} · Nv ${nv.toLocaleString('pt-BR')}`);
      const tiposStr = formatarTiposTelegram(s.tipos);
      const tiposFinaisStr = formatarTiposTelegram(s.tiposFinais);
      if (tiposStr) {
        const evoluiTipo = tiposFinaisStr && tiposFinaisStr !== tiposStr ? ` → Evolução: ${tiposFinaisStr}` : '';
        linhas.push(`🏷️ Tipo: ${tiposStr}${evoluiTipo}`);
      } else if (tiposFinaisStr) {
        linhas.push(`🏷️ Tipo: ${tiposFinaisStr}`);
      }
      if (s.funcao && (s.funcao.rotulo || s.funcao.nome)) {
        linhas.push(`🎭 Função no time: ${s.funcao.rotulo || s.funcao.nome}`);
      }
      if (s.tierMain && Number(s.tierMain.valor) > 0) {
        linhas.push(`🌟 Tier Main (${s.tierMain.statChave} Nasc.): ${s.tierMain.valor} · ${s.tierMain.rotulo}`);
      }
      const meta = [];
      if (s.potencia) meta.push(`P${s.potencia}`);
      if (s.qualidade) meta.push(`Q ${Number(s.qualidade).toFixed(2)}`);
      const nota = Number(s.notaFinal || s.nota) || 0;
      if (nota > 0) meta.push(`Nota ${nota.toFixed(2)}`);
      if (s.tmElemental) meta.push('TM Elemental');
      if (s.tmAoe) meta.push('TM AoE');
      if (meta.length) linhas.push(`⭐ Atributos: ${meta.join(' · ')}`);
      const ivLinha = fmtIvsLinhaTelegram(s.ivs, s.ivTotal);
      if (ivLinha) linhas.push(ivLinha);
    } else {
      linhas.push(`📦 Item: ${qtd > 1 ? `${qtd}× ` : ''}${s.nome || 'Item'}`);
    }

    if (qtd > 1) {
      linhas.push(`💰 Preço: ${precoStr} cada (Total: ${fmtCurto(precoUnit * qtd)} ${moedaRotulo})`);
    } else {
      linhas.push(`💰 Preço: ${precoStr}`);
    }
    if (s.pctMedia && s.media) {
      linhas.push(`📉 Média de mercado: ${fmtCurto(s.media)} ${moedaRotulo} (${s.pctMedia}% da média)`);
    }
    if (ehPokemon && s.estMercado && s.estMercado.minCoins > 0) {
      const est = s.estMercado;
      linhas.push(`💵 Valor estimado: ${est.textoCoins} (${est.textoGemas})`);
      const cotacao = Number(est.cotacaoGemaCoins) || 2_400_000;
      const precoCoins = s.moeda === 'orb' ? precoUnit * cotacao : precoUnit;
      if (precoCoins > 0) {
        if (precoCoins < est.minCoins) {
          const pctAbaixo = Math.round(((est.minCoins - precoCoins) / est.minCoins) * 100);
          linhas.push(`✅ Avaliação: ${pctAbaixo > 0 ? `~${pctAbaixo}% abaixo do valor estimado` : 'abaixo do valor estimado'}`);
        } else if (precoCoins <= est.maxCoins) {
          linhas.push('⚖️ Avaliação: dentro da faixa estimada de mercado');
        } else {
          const pctAcima = Math.round(((precoCoins - est.maxCoins) / est.maxCoins) * 100);
          linhas.push(`⚠️ Avaliação: ${pctAcima > 0 ? `~${pctAcima}% acima do valor estimado` : 'acima do valor estimado'}`);
        }
      }
    }
    if (ehPokemon && s.mediaMercadoPokemon && s.mediaMercadoPokemon.totalVendas > 0) {
      const m = s.mediaMercadoPokemon;
      const partes = [];
      if (m.mediaCoins > 0) partes.push(`${fmtCurto(m.mediaCoins)} Coins (${m.qtdCoins}×)`);
      if (m.mediaGemas > 0) partes.push(`${fmtCurto(m.mediaGemas)} Gemas (${m.qtdGemas}×)`);
      if (partes.length) {
        linhas.push(`📊 Vendas recentes (24h): média ${partes.join(' · ')}`);
      }
    }
    if (s.motivoLotado) {
      linhas.push(`ℹ️ ${s.motivoLotado}`);
    }

    linhas.push('');
    linhas.push('❓ Deseja comprar no jogo? Responda "sim" ou "não", ou use os botões abaixo.');
    return linhas.join('\n').slice(0, 4000);
  }

  function formatarResultadoCompraTelegram({ contaNome = 'Conta 1', nome = 'Oferta', tipo = 'direta', resultado = 'ganhou', preco = 0, total = 0, moeda = 'gold', motivo = '' } = {}) {
    const moedaRotulo = moeda === 'orb' ? 'Gemas' : 'Coins';
    const valorNum = Number(total) > 0 ? Number(total) : (Number(preco) || 0);
    const valorStr = valorNum > 0 ? ` (${fmtCurto(valorNum)} ${moedaRotulo})` : '';
    const extraMotivo = motivo ? ` — ${motivo}` : '';

    if (resultado === 'aguardando') {
      if (tipo === 'sorteio') {
        return `🎲 ${contaNome} — Entrou no sorteio de ${nome}${valorStr}! Aguardando resultado...`;
      }
      return '';
    }
    if (resultado === 'ganhou') {
      return tipo === 'sorteio'
        ? `🎉 ${contaNome} — GANHOU o sorteio de ${nome}${valorStr}!`
        : `✅ ${contaNome} — Compra realizada com sucesso: ${nome}${valorStr}!`;
    }
    if (resultado === 'perdeu') {
      return `😔 ${contaNome} — Perdeu o sorteio de ${nome}${valorStr}${extraMotivo}.`;
    }
    if (resultado === 'recusado' || resultado === 'sem resposta') {
      return `❌ ${contaNome} — Compra não concluída (${nome}${valorStr})${extraMotivo}.`;
    }
    return `⚠️ ${contaNome} — ${nome}: ${motivo || resultado}`;
  }

  return {
    ROTULOS_DROPS,
    fmtCurto,
    criarSnapshot,
    calcularTextoProximoNivel,
    resumirRarosPeriodo,
    formatarRelatorioTelegram,
    precisaAprovacaoSniper,
    interpretarRespostaSniperTelegram,
    resumirMediaPokemonHistorico,
    formatarPerguntaSniperTelegram,
    formatarResultadoCompraTelegram
  };
});
