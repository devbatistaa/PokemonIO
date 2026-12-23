// Preload de cada conta do jogo. Instala o motor no contexto da página ANTES dos scripts do jogo
// (para enxergar o WebSocket desde a conexão) e faz a ponte motor <-> central.
const { contextBridge, ipcRenderer } = require('electron');

// Tudo dentro desta função roda no mundo da página. Ela é serializada pelo Electron, então não
// pode usar nada de fora dela.
function motor() {
  if (window.__pcMotor) return;

  const JANELA_SORTEIO_MS = 3000;
  const S = (window.__pcMotor = {
    ativo: false,
    regras: [],
    margemMs: 150,
    varreduraSeg: 20,
    ws: null,
    desvio: null,           // Date.now() - servidorAgora
    gold: -1,
    gemas: -1,
    diamantes: -1,
    itens: {},              // itemId -> nome, do catálogo do welcome
    ofertas: new Map(),     // offerId -> { estado, em, regraId, timer }
    pendentes: new Map(),   // offerId -> { an, regra, qtd } esperando a central liberar
    ultimoDisparo: null,    // { id, regraId, qtd, em, nome }
    twitch: null,
    kick: null,
    timerVarredura: null
  });

  // Telemetria da sessão (o que o Dashboard mostra).
  const novaTelemetria = () => ({
    inicio: Date.now(),
    goldGanho: 0,
    xpTreinador: 0,
    xpPokemon: 0,
    abates: 0,
    capturas: 0,
    shiniesVistos: 0,
    shiniesCapturados: 0,
    drops: { boss: 0, chave: 0, shinyStone: 0, bike: 0, ovoShiny: 0, mystic: 0 },
    // O que a hunt consumiu nesta sessão: bolas pelo arremesso, poções e revives pela queda no estoque.
    gastos: { bolas: 0, pocoes: 0, revives: 0, porBola: {}, porPocao: {} },
    amostras: []
  });
  const T = (S.tel = novaTelemetria());
  // evXp/evOuro: o jogo já mandou XP/ouro no evento de abate; aí o saldo do estado só serve de reserva.
  const perfil = { nick: '', nivel: null, hunt: '', huntSlug: '', huntNome: '', ultimoGold: null, ultimoXp: null, xpProx: null, evXp: false, evOuro: false };
  let trocaHuntPendente = null;
  let timerTrocaHunt = null;
  let jogoPronto = false;
  const vistos = new Map();       // chave do pokémon/slot -> quando (evita contar o mesmo evento duas vezes)
  const diag = { estado: null, eventos: {}, amostras: {}, shinySonda: [] };
  const sondaSlots = new Map(); // slot -> { mob, spawn, em, evs: [] }

  function registrarSondaMob(mobs) {
    if (!Array.isArray(mobs) || !mobs.length) return;
    amostrar('campoMobs', mobs.slice(0, 3));
    const agora = Date.now();
    for (const m of mobs) {
      if (!m || m.s == null) continue;
      const slot = Number(m.s);
      const prev = sondaSlots.get(slot) || { mob: null, spawn: null, em: 0, evs: [] };
      prev.mob = m;
      prev.em = agora;
      sondaSlots.set(slot, prev);
      if ((m.hp != null || m.mhp != null || m.xr != null) && (m.shiny || m.isShiny || m.lookShiny || m.sh)) {
        amostrar('mobShinyPreBola', m);
      }
    }
    if (sondaSlots.size > 250) {
      for (const [kSlot, reg] of sondaSlots) {
        if (agora - reg.em > 900_000) sondaSlots.delete(kSlot);
      }
    }
  }

  function registrarSondaEvento(k, e) {
    if (!e || k === 'bola') return;
    const slot = e.slot ?? e.s;
    if (slot != null) {
      const nSlot = Number(slot);
      const prev = sondaSlots.get(nSlot) || { mob: null, spawn: null, em: 0, evs: [] };
      prev.em = Date.now();
      if (k === 'spawn') {
        prev.spawn = e;
        prev.evs = [];
      } else {
        prev.evs.push({ k, e });
        if (prev.evs.length > 8) prev.evs.shift();
      }
      sondaSlots.set(nSlot, prev);
    }
    if (e.shiny || e.isShiny || e.lookShiny || e.sh || (e.pokemon && (e.pokemon.shiny || e.pokemon.isShiny))) {
      if (!['capturado', 'captura', 'catch', 'fugiu'].includes(k)) {
        amostrar(k === 'spawn' ? 'spawnShinyPreBola' : 'eventoShinyPreBola', { k, e });
      }
    }
  }

  function gravarSondaShinyBola(e) {
    const slot = e.slot ?? e.s;
    const snap = slot != null ? sondaSlots.get(Number(slot)) : null;
    const temFlag = (obj) => Boolean(obj && (obj.shiny || obj.isShiny || obj.lookShiny || obj.sh === 1 || obj.sh === true || (obj.pokemon && (obj.pokemon.shiny || obj.pokemon.isShiny))));
    const tinhaMob = temFlag(snap?.mob);
    const tinhaSpawn = temFlag(snap?.spawn);
    const tinhaEv = Array.isArray(snap?.evs) && snap.evs.some((x) => temFlag(x.e));
    const tinhaAntes = Boolean(tinhaMob || tinhaSpawn || tinhaEv);
    const reg = {
      em: Date.now(),
      slot: slot ?? null,
      tinhaShinyAntes: tinhaAntes,
      mobAntes: snap?.mob || null,
      spawnAntes: snap?.spawn || null,
      eventosAntes: snap?.evs || [],
      eventoBola: e
    };
    diag.shinySonda = Array.isArray(diag.shinySonda) ? diag.shinySonda : [];
    diag.shinySonda.unshift(reg);
    if (diag.shinySonda.length > 10) diag.shinySonda.length = 10;
    postar('diagnostico', diag);
    log('shiny', `🔬 [Sonda Shiny] ${tinhaAntes ? 'SIM! O jogo enviou shiny ANTES da bola!' : 'NÃO: só revelou shiny no evento bola.'} (gravado em telemetria-debug.json)`);
  }
  // Pokémon em campo e estoque que a hunt consome (o cartão do Dashboard).
  const ativo = { id: null, nome: '', nivel: null, hp: null, hpMax: null, looktype: null, shiny: false, especieId: null, xp: null, xpProx: null, xpFalta: null };
  const estoque = { pocao: null, bola: null, ultimaBola: null };
  let diaSazonalAtual = null;

  const postar = (tipo, dados) => window.postMessage({ __pcMotor: true, tipo, dados }, '*');
  const log = (nivel, msg, extra) => postar('log', { em: Date.now(), nivel, msg, ...(extra || {}) });
  const agoraServidor = () => Date.now() - (S.desvio ?? 0);

  // ---------------------------------------------------------- WebSocket do jogo
  const WSOriginal = window.WebSocket;
  const sendOriginal = WSOriginal.prototype.send;

  let ultimoMinigameStr = '';
  const RX_MG_TEXTO = /mini|quiz|pokedex|detetive|zoom|sombra|silhueta|palpite|estagio|stage|round|rodada/i;
  const TIPOS_COMUNS_WS = new Set(['ping', 'pong', 'estado', 'welcome', 'market', 'campo', 'batalha', 'chat']);
  function rastrearMinigame(p, direcao, rawStr = null) {
    if (!p) return;
    try {
      const t = p.t || '';
      if (t === 'ping' || t === 'pong') return;
      if (t === 'chat' && p.canal !== 'mg' && !/mg|mini|quiz|palpite/i.test(p.canal || '')) return;
      const ehMgExplicit = t === 'mg';
      const podeSerComum = TIPOS_COMUNS_WS.has(t);
      if (!ehMgExplicit && podeSerComum) {
        const probe = typeof rawStr === 'string' ? rawStr : JSON.stringify(p);
        if (t === 'welcome') { if (!/mini|quiz/i.test(probe)) return; }
        else if (!RX_MG_TEXTO.test(probe)) return;
      }
      const str = typeof rawStr === 'string' ? rawStr : (typeof p === 'string' ? p : JSON.stringify(p));
      const ehRelevante = ehMgExplicit || !podeSerComum || RX_MG_TEXTO.test(str);
      if (ehRelevante) {
        if (str === ultimoMinigameStr) return;
        ultimoMinigameStr = str;
        postar('minigame', { direcao, em: Date.now(), pacote: p });
      }
    } catch { }
  }

  function anexar(ws) {
    if (!ws || ws.__pc) return;
    ws.__pc = true;
    S.ws = ws;
    ws.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string') return;
      let p;
      try { p = JSON.parse(ev.data); } catch { return; }
      try {
        aoPacote(p);
        if (p && p.t === 'mg') postar('mg', p);
        rastrearMinigame(p, 'recebido', ev.data);
      } catch (e) { log('erro', 'Falha ao ler pacote: ' + e.message); }
    });
    ws.addEventListener('open', () => {
      status();
      if (S.ativo) {
        setTimeout(() => {
          if (S.ativo && S.ws === ws && !S.timerVarredura) reiniciarVarredura();
        }, 2500);
      }
    });
    ws.addEventListener('close', () => { if (S.ws === ws) S.ws = null; jogoPronto = false; status(); });
    status();
  }

  window.WebSocket = class extends WSOriginal {
    constructor(...args) { super(...args); anexar(this); }
  };
  let ultimoUsoLojaManualEm = 0;
  function lojaAbertaNoDom() {
    try {
      const titulo = document.querySelector('#modal-titulo');
      if (!titulo) return false;
      const st = window.getComputedStyle(titulo);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      const r = titulo.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      return /mercado da comunidade/i.test(String(titulo.textContent || ''));
    } catch { }
    return false;
  }
  let cacheLojaDomEm = 0;
  let cacheLojaDomVal = false;
  function usuarioNaLojaOuMercado() {
    const agora = Date.now();
    if (agora - ultimoUsoLojaManualEm < 4_000) return true;
    if (agora - cacheLojaDomEm < 700) return cacheLojaDomVal;
    cacheLojaDomEm = agora;
    cacheLojaDomVal = lojaAbertaNoDom();
    return cacheLojaDomVal;
  }

  function rastrearMercadoEnvio(p) {
    if (!p) return;
    try {
      const t = String(p.t || '');
      if (t.startsWith('market.') || t.startsWith('shop.')) {
        ultimoUsoLojaManualEm = Date.now();
      }
      if (t.includes('market') || t.includes('mercado') || t.includes('anuncio') || t.includes('loja') || p.preco != null || p.price != null) {
        postar('pacoteMercadoEnviado', { pacote: p, em: Date.now() });
      }
    } catch { }
  }

  const RX_ENVIO_INTERESSE = /mg|mini|quiz|palpite|market|mercado|shop|anuncio|loja|preco|price/i;
  WSOriginal.prototype.send = function (...args) {
    anexar(this);
    try {
      const raw = args[0];
      if (typeof raw === 'string' && RX_ENVIO_INTERESSE.test(raw)) {
        let parsed = null;
        try { parsed = JSON.parse(raw); } catch { parsed = { raw }; }
        rastrearMinigame(parsed, 'enviado', raw);
        rastrearMercadoEnvio(parsed);
      }
    } catch { }
    return sendOriginal.apply(this, args);
  };

  function enviar(obj) {
    const ws = S.ws;
    if (!ws || ws.readyState !== 1) return false;
    sendOriginal.call(ws, JSON.stringify(obj));
    return true;
  }

  // ---------------------------------------------------------- Leitura dos pacotes
  function aoPacote(p) {
    if (!p || typeof p !== 'object') return;
    const t = p.t || '';
    const est = p.estado || (p.payload && p.payload.estado) || (t === 'estado' ? p : null);

    const sa = Number((est && est.servidorAgora) ?? p.servidorAgora);
    if (sa > 1e12) S.desvio = Date.now() - sa;

    const fonteSaldo = est || p;
    if (typeof fonteSaldo.gold === 'number') {
      // Gold/h sai da variação do saldo: só o que entra conta (gasto e compra não descontam).
      if (!perfil.evOuro && perfil.ultimoGold != null && fonteSaldo.gold > perfil.ultimoGold) T.goldGanho += fonteSaldo.gold - perfil.ultimoGold;
      perfil.ultimoGold = fonteSaldo.gold;
      S.gold = fonteSaldo.gold;
    }
    if (typeof fonteSaldo.orbs === 'number') S.gemas = fonteSaldo.orbs;
    if (typeof fonteSaldo.diamonds === 'number') S.diamantes = fonteSaldo.diamonds;
    if (est) lerPerfil(est);
    if (est) estadoCru = { ...estadoCru, ...est };
    if (est && t !== 'welcome') {
      mesclarEstado(est);
      jogoPronto = true;
    } else if (t === 'estado' && p.pokemons) {
      verificarDeltaColecao(p.pokemons, false);
    }
    if (est && est.pokemons && !mesclador) {
      verificarDeltaColecao(est.pokemons, t === 'welcome' || Boolean(est.cheio));
    }

    // O Tipo do Dia sazonal (shared/dia-sazonal.mjs): vem no estado, no welcome ou avulso
    const saz = (est && est.diaSazonal) || p.diaSazonal || (t === 'diaSazonal' ? p : null);
    if (saz && (saz.tipo || saz.tipoSazonal)) {
      const tipo = String(saz.tipo || saz.tipoSazonal).toUpperCase();
      const fim = Number(saz.fim) || 0;
      if (!diaSazonalAtual || diaSazonalAtual.tipo !== tipo) {
        diaSazonalAtual = { tipo, fim };
        postar('diaSazonal', diaSazonalAtual);
      }
    }

    const mobsRecebidos = p.mobs || (p.campo && p.campo.mobs);
    if (p.campo && typeof p.campo === 'object') amostrar('campoKeys', Object.keys(p.campo));
    registrarSondaMob(mobsRecebidos);
    anotarCaidos(mobsRecebidos);
    atualizarMobsTorre(mobsRecebidos);
    if (t === 'batalha' && Array.isArray(p.ev)) for (const e of p.ev) if (e) aoEventoBatalha(e);
    if (perfil.torre && ROTINAS.torreAutoTrocar && (mobsRecebidos || t === 'batalha' || (est && 'torre' in est))) {
      avaliarTrocaPokemonTorre();
    }

    // Bônus Twitch/Kick armazenado no estado local
    const tw = (est && est.twitch) ?? p.twitch;
    if (tw !== undefined) S.twitch = tw;
    const kk = (est && est.kick) ?? p.kick;
    if (kk !== undefined) S.kick = kk;

    if (t === 'welcome') {
      const estavaPronto = jogoPronto;
      jogoPronto = true;
      if (!estavaPronto && S.ativo) reiniciarVarredura();
      if (Array.isArray(p.catalogoBolas)) {
        lojaBolas = p.catalogoBolas.filter((b) => b && b.compravel && Number(b.priceGold) > 0)
          .map((b) => ({ id: Number(b.id), nome: b.nome || BOLAS[b.id] || `Bola ${b.id}`, preco: Number(b.priceGold) }));
      }
      for (const lista of [p.itensNossos, p.mercado && p.mercado.catalogo]) {
        if (Array.isArray(lista)) for (const it of lista) if (it && it.id) S.itens[it.id] = it.name || it.nome || '';
      }
      if (Array.isArray(p.hunts)) {
        amostrar('hunt', p.hunts.find((h) => h && h.area === 'outland') || p.hunts[0]);
        for (const h of p.hunts) if (h && h.slug) huntsPorSlug.set(h.slug, h);
      }
      dadosHunts.tabelaTipos = p.tabelaTipos || dadosHunts.tabelaTipos;
      dadosHunts.tiposBoost = p.tiposBoost || dadosHunts.tiposBoost;
      if (p.chanceBossToken != null) dadosHunts.chanceBossToken = Number(p.chanceBossToken);
      if (Array.isArray(p.outlandTiers)) dadosHunts.outlandTiers = p.outlandTiers;
      if (p.casas) dadosHunts.chanceFragChave = Number(p.casas.fragmento && p.casas.fragmento.chanceDrop) || null;
      if (p.shinyStone) dadosHunts.chanceFragShiny = Number(p.shinyStone.chanceDrop) || null;
      if (p.bicicletas) dadosHunts.chanceFragBicicleta = Number(p.bicicletas.fragmento && p.bicicletas.fragmento.chanceDrop) || null;
      if (p.estado) mesclarEstado({ ...p.estado, cheio: true });
      // Fragmentos, tickets, Mega Stones etc. só existem aqui (o catálogo público não os conhece).
      if (Array.isArray(p.itensNossos)) {
        postar('itensNossos', p.itensNossos.filter((it) => it && it.id).map((it) => ({
          id: it.id, name: it.name || it.nome || '', icon: it.icon || '', category: it.category || it.categoria || ''
        })));
      }
      if (p.bosses) perfil.bossesCatalogo = p.bosses;
      status();
      if (S.ativo) setTimeout(varrer, 500);
      return;
    }

    if (t === 'torre' && p.info && typeof p.info === 'object') {
      perfil.torreInfo = p.info;
    }
    if (t === 'pvp') {
      perfil.pvp = { ...(perfil.pvp || {}), ...p, atualizadoEm: Date.now() };
    }
    if (t === 'raid') {
      perfil.raid = { ...(perfil.raid || {}), ...p, atualizadoEm: Date.now() };
    }
    if (t === 'showdown') {
      perfil.showdown = { ...(perfil.showdown || {}), ...p, atualizadoEm: Date.now() };
    }

    if (t === 'market' || t.startsWith('market.') || t.startsWith('market')) return aoMercado(p);
    if (t === 'mktSorteio' || t === 'marketComprado') return tratarEventoSorteio(t, p);

    // Avisos do jogo (notificações de sorteio, entrada ou recusa)
    if (t === 'aviso' || t === 'alerta' || t === 'notificacao' || t === 'toast') {
      const msg = p.msg || p.mensagem || p.texto || p.aviso || p.chave || '';
      tratarAvisoMercado(msg, p);
    }

    // Para calibrar: o que o servidor manda logo depois de um disparo (é aí que vem o aviso do sorteio).
    if (S.ultimoDisparo && Date.now() - S.ultimoDisparo.em < 25000 && t !== 'estado' && t !== 'campo') {
      const chave = t + ':' + (p.aba || (Array.isArray(p.ev) ? p.ev.map((e) => e && e.k).join(',') : ''));
      if (!diag.aposDisparo) diag.aposDisparo = {};
      if (!diag.aposDisparo[chave] && Object.keys(diag.aposDisparo).length < 40) {
        diag.aposDisparo[chave] = JSON.stringify(p).slice(0, 400);
        postar('diagnostico', diag);
      }
    }

    if ((t === 'erro' || t === 'error') && S.ultimoDisparo && Date.now() - S.ultimoDisparo.em < 25000) {
      const motivo = p.msg || p.mensagem || p.chave || p.erro || p.error || 'recusado pelo servidor';
      const idAlvo = Number(p.id || p.anuncioId || p.offerId || S.ultimoDisparo.id);
      log('recusado', `${S.ultimoDisparo.nome}: ${motivo}`, { id: idAlvo });
      const ehSorteio = /sorte|sortei|perdeu|lottery|ja finalizado|finalizado|encerrado|vendido/i.test(motivo);
      fecharSorteio(idAlvo, ehSorteio ? 'perdeu' : 'recusado', motivo);
    }

    if (t === 'batalha' && Array.isArray(p.ev)) {
      for (const e of p.ev) {
        if (!e) continue;
        const ek = String(e.k || e.t || '');
        if (ek === 'mktSorteio' || ek === 'marketComprado') {
          tratarEventoSorteio(ek, e);
        }
      }
    }
  }

  // ---------------------------------------------------------- Telemetria
  const primeiroNumero = (...vals) => vals.find((v) => typeof v === 'number' && isFinite(v));
  const titulo = (slug) => String(slug).split(/[_-]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  function lerPerfil(est) {
    const eu = est.eu || est.treinador || {};
    if (!diag.estado) {
      // Para calibrar: os nomes dos campos que o jogo realmente manda (sem os valores).
      diag.estado = { estado: Object.keys(est).slice(0, 120), eu: Object.keys(eu).slice(0, 80) };
      postar('diagnostico', diag);
    }
    const nick = est.nick || eu.nick || est.nome || eu.nome;
    if (typeof nick === 'string') perfil.nick = nick;
    const nivel = primeiroNumero(est.nivel, eu.nivel, est.level, eu.level, est.lvl);
    if (nivel != null) perfil.nivel = nivel;

    const xp = primeiroNumero(est.xpTotal, eu.xpTotal, est.xp, eu.xp, est.xpTreinador, eu.xpTreinador);
    if (xp != null) {
      if (!perfil.evXp && perfil.ultimoXp != null && xp > perfil.ultimoXp) T.xpTreinador += xp - perfil.ultimoXp;
      perfil.ultimoXp = xp;
    }
    const xpProxPerfil = primeiroNumero(est.xpProximo, eu.xpProximo, est.xpNext, eu.xpNext, est.nextXp, eu.nextXp, est.nextLevelXp, eu.nextLevelXp, est.xpProximoNivel, eu.xpProximoNivel, est.xpToNext, eu.xpToNext);
    if (xpProxPerfil != null) perfil.xpProx = xpProxPerfil;

    lerAtivo(est);
    lerEstoque(est);
    if ('prey' in est && est.prey && typeof est.prey === 'object') perfil.prey = est.prey;
    if (est.automation && 'preyCartela2' in est.automation) {
      perfil.preyCartela2 = Number(est.automation.preyCartela2) > 0;
    }
    if ('torre' in est) {
      perfil.torre = est.torre || null;
      if (!perfil.torre) mobsVivosTorre.clear();
    }
    if ('outlandTier' in est) perfil.outlandTier = Number(est.outlandTier) || 0;
    if (est.noCentro === true || est.huntSlug === 'centro_pokemon') perfil.huntSlug = 'centro_pokemon';
    else if (est.huntSlug) {
      const eraSlug = perfil.huntSlug;
      perfil.huntSlug = est.huntSlug;
      if (trocaHuntPendente && trocaHuntPendente === est.huntSlug) {
        trocaHuntPendente = null;
        if (timerTrocaHunt) { clearInterval(timerTrocaHunt); timerTrocaHunt = null; }
        postar('huntMudou', { slug: est.huntSlug });
      } else if (eraSlug !== est.huntSlug) {
        postar('huntMudou', { slug: est.huntSlug });
      }
    }
  }

  // Guarda um pedaço do formato real dos blocos usados no cartão, para calibrar os campos.
  function amostrar(chave, valor) {
    if (valor === undefined || diag.amostras[chave]) return;
    diag.amostras[chave] = JSON.stringify(valor).slice(0, 700);
    postar('diagnostico', diag);
  }

  function lerAtivo(est) {
    const lista = Array.isArray(est.pokemons) ? est.pokemons : null;
    amostrar('activeId', est.activeId);
    if (lista && lista.length) amostrar('pokemon', lista.find((x) => x && x.id === est.activeId) || lista[0]);
    if (est.activeId != null) ativo.id = est.activeId;
    const pk = lista && lista.find((x) => x && x.id === ativo.id);
    if (!pk) return;
    ativo.nome = pk.apelido || pk.nome || pk.especie || pk.speciesName || pk.name || ativo.nome;
    const nv = primeiroNumero(pk.level, pk.nivel, pk.lvl);
    if (nv != null) ativo.nivel = nv;
    const hp = primeiroNumero(pk.hp, pk.hpAtual, pk.vida);
    const hpMax = primeiroNumero(pk.maxHp, pk.hpMax, pk.vidaMax, pk.hpMaximo);
    if (hp != null) ativo.hp = hp;
    if (hpMax != null) ativo.hpMax = hpMax;
    ativo.shiny = Boolean(pk.shiny || pk.isShiny);
    ativo.especieId = primeiroNumero(pk.speciesId, pk.especieId, pk.pokeId, pk.especie_id);
    const pkXp = primeiroNumero(pk.xp, pk.exp, pk.experience, pk.xpAtual, pk.currentXp);
    const pkXpProx = primeiroNumero(pk.xpProximo, pk.xpNext, pk.expNext, pk.nextXp, pk.nextLevelXp, pk.xpMax, pk.maxXp, pk.xpNecessario, pk.xpProximoNivel, pk.xpToNext);
    const pkXpFalta = primeiroNumero(pk.xpFalta, pk.xpRemaining, pk.remainingXp, pk.toNextLevel);
    if (pkXp != null) ativo.xp = pkXp;
    if (pkXpProx != null) ativo.xpProx = pkXpProx;
    if (pkXpFalta != null) ativo.xpFalta = pkXpFalta;
    const look = primeiroNumero(pk.looktype, pk.lookType, pk.lt, pk.look);
    if (look != null) gerarSprite(look);
  }

  // Quantidade por id, aceitando lista [{id, qtd}] ou objeto {id: qtd}.
  function quantidades(bloco) {
    const out = {};
    if (Array.isArray(bloco)) {
      for (const it of bloco) if (it && it.id != null) out[it.id] = Number(it.qtd ?? it.quantidade ?? it.q ?? it.n ?? 0);
    } else if (bloco && typeof bloco === 'object') {
      for (const [id, v] of Object.entries(bloco)) out[id] = typeof v === 'number' ? v : Number(v && (v.qtd ?? v.quantidade ?? v.q ?? 0));
    }
    return out;
  }

  const BOLAS = { 1: 'Poké Ball', 2: 'Great Ball', 3: 'Super Ball', 4: 'Ultra Ball', 5: 'Beast Ball' };

  // Nomes das poções que o catálogo do welcome às vezes não traz.
  const NOMES_POCAO = { 200: 'Small Potion', 201: 'Great Potion', 202: 'Ultra Potion', 203: 'Hyper Potion', 204: 'Ultimate Potion', 70070: 'Golden Potion' };
  let automacao = null;
  const estoqueAnterior = {}; // id -> quantidade na última leitura (para medir o gasto)

  function lerEstoque(est) {
    if (est.automation && typeof est.automation === 'object') automacao = est.automation;
    const bolas = est.balls ? quantidades(est.balls) : null;
    const itens = est.items ? quantidades(est.items) : null;
    if (itens) {
      for (const id of Object.keys(POCOES_LOJA)) if (itens[id] != null) itensInventario[id] = itens[id];
      for (const id of Object.keys(REVIVES_LOJA)) if (itens[id] != null) itensInventario[id] = itens[id];
    }
    if (bolas) Object.assign(bolasInventario, bolas);
    if (est.loja && 'vip' in est.loja) perfil.vip = Boolean(est.loja.vip);

    // A bola e a poção mostradas são as que a automação do jogo vai gastar: a primeira da lista com estoque.
    if (bolas) {
      const ordem = (automacao && Array.isArray(automacao.ballIds) && automacao.ballIds.length) ? automacao.ballIds : [5, 4, 3, 2, 1];
      const id = ordem.find((b) => (bolas[b] || 0) > 0) ?? ordem[0];
      estoque.bola = { id: Number(id), nome: BOLAS[id] || `Bola ${id}`, qtd: bolas[id] || 0 };
    }
    if (itens) {
      const pocoes = new Set([200, 201, 202, 203, 204, 70070, ...((automacao && automacao.potionIds) || [])].map(Number));
      const revives = new Set([205, 206, ...((automacao && automacao.reviveIds) || [])].map(Number));
      for (const id of [...pocoes, ...revives]) {
        const atual = itens[id] || 0;
        const antes = estoqueAnterior[id];
        if (antes != null && atual < antes) {
          const usado = antes - atual;
          if (pocoes.has(id)) { T.gastos.pocoes += usado; T.gastos.porPocao[id] = (T.gastos.porPocao[id] || 0) + usado; }
          else T.gastos.revives += usado;
        }
        estoqueAnterior[id] = atual;
      }
      const ordem = (automacao && Array.isArray(automacao.potionIds) && automacao.potionIds.length) ? automacao.potionIds : [70070, 204, 203, 202, 201, 200];
      const id = ordem.find((x) => (itens[x] || 0) > 0);
      estoque.pocao = id != null
        ? { nome: S.itens[id] || NOMES_POCAO[id] || 'Poção', qtd: itens[id] }
        : { nome: 'Poção', qtd: 0 };
    }
    lerBuffs(est);
  }

  // ---------------------------------------------------------- Buffs ativos (a faixa "Sessão" do jogo)
  const buffs = { xpTr: null, xpPk: null, itens: [] };
  let loja = null;
  let guild = null;

  // O estado chega em pedaços: guarda o último de cada bloco, para um pedaço só com a loja não
  // apagar as partes do bônus (Twitch, Kick, guild...) da faixa.
  let bonusXp = null;
  let kickBloco = null;
  const ROTULO_BUFF = {
    vip: 'VIP', xp: 'XP Boost', pokexp: 'XP Pokémon', loot: 'Loot', captura: 'Captura', shiny: 'Shiny Lure',
    twitch: 'Twitch', kick: 'Kick', guild: 'Guild', guildBoost: 'Boost da Guild', evento: 'Evento', atrasados: 'Atrasados'
  };
  // O mesmo boost tem nomes diferentes na loja e no bônus de XP: junta pelo tipo.
  function tipoDoBuff(id) {
    const k = String(id || '').toLowerCase();
    if (k.includes('vip')) return 'vip';
    if (k.includes('atrasad')) return 'atrasados';
    if (k.includes('twitch')) return 'twitch';
    if (k.includes('kick')) return 'kick';
    if (k.includes('guild') && (k.includes('boost') || k.includes('banco'))) return 'guildBoost';
    if (k.includes('guild')) return 'guild';
    if (k.includes('event')) return 'evento';
    if (k.includes('pok')) return 'pokexp';
    if (k.includes('loot')) return 'loot';
    if (k.includes('captur') || k.includes('catch')) return 'captura';
    if (k.includes('shiny') || k.includes('lure')) return 'shiny';
    if (k === 'xp' || k.includes('exp') || k.includes('xpboost')) return 'xp';
    return k || 'outro';
  }

  function lerBuffs(est) {
    if (est.loja && typeof est.loja === 'object') loja = est.loja;
    if (est.guild !== undefined) guild = est.guild;
    if (est.bonusXp !== undefined) bonusXp = est.bonusXp;
    if (est.kick !== undefined) kickBloco = est.kick;
    if (est.bonusXp) diag.amostras.bonusXpUltimo = JSON.stringify(est.bonusXp).slice(0, 700);
    amostrar('loja', est.loja);

    const agora = agoraServidor();
    const b = bonusXp;
    if (b && typeof b === 'object') {
      buffs.xpTr = Number(b.tr) || null;
      buffs.xpPk = Number(b.pk) || null;
    }

    const porTipo = new Map();
    const juntar = (id, dados) => {
      const tipo = tipoDoBuff(id);
      const atual = porTipo.get(tipo) || { id: tipo, rotulo: ROTULO_BUFF[tipo] || String(id), tr: null, pk: null, ate: null };
      for (const [k, v] of Object.entries(dados)) if (v != null && atual[k] == null) atual[k] = v;
      porTipo.set(tipo, atual);
    };
    // Bônus de XP do servidor: cada parte com o multiplicador dela (é dali que sai o % de cada uma).
    for (const x of (b && Array.isArray(b.partes) ? b.partes : [])) {
      if (Number(x.ate) > 0 && x.ate <= agora) continue;
      juntar(x.id, { tr: Number(x.tr) || null, pk: Number(x.pk) || null, ate: Number(x.ate) || null, lives: x.lives || null });
    }
    // Loja: VIP, boosts com o prazo (inclusive os que não mexem no XP: loot, captura, shiny).
    if (loja && loja.vip) juntar('vip', { ate: Number(loja.vipAte) || null });
    for (const [chave, ate] of Object.entries((loja && loja.boosts) || {})) {
      if (Number(ate) > agora) juntar(chave, { ate: Number(ate) });
    }
    if (loja && loja.atrasados) juntar('atrasados', { tr: Number(loja.atrasados.mult) || null });
    if (guild && Number(guild.boostAte) > agora) juntar('guildBoost', { ate: Number(guild.boostAte) });

    // Resgates de pontos do canal na Kick (kick.bonus: { tipo: até quando }): cada um é um boost à parte.
    // O de XP é o mesmo "kick" do bônus de XP; captura e shiny não mexem no XP e só aparecem aqui.
    const pctKick = Number(kickBloco && kickBloco.pct) || 15;
    for (const [tipo, ate] of Object.entries((kickBloco && kickBloco.bonus) || {})) {
      if (!(Number(ate) > agora)) continue;
      const t = String(tipo).toLowerCase();
      if (t.includes('xp') || t.includes('exp')) {
        juntar('kick', { ate: Number(ate), tr: 1 + pctKick / 100, pk: 1 + pctKick / 100 });
        const k = porTipo.get('kick'); if (k) k.rotulo = 'Kick · XP';
      } else {
        const id = t.includes('shiny') || t.includes('lure') ? 'kickShiny' : t.includes('captur') || t.includes('catch') ? 'kickCaptura' : 'kick_' + t;
        porTipo.set(id, {
          id, rotulo: id === 'kickShiny' ? 'Kick · Secret Lure' : id === 'kickCaptura' ? 'Kick · Captura' : `Kick · ${tipo}`,
          tr: null, pk: null, ate: Number(ate), efeitoTexto: `+${pctKick}%`
        });
      }
    }

    const ordem = ['vip', 'xp', 'pokexp', 'twitch', 'kick', 'guild', 'guildBoost', 'evento', 'atrasados', 'loot', 'captura', 'shiny', 'kickCaptura', 'kickShiny'];
    buffs.itens = [...porTipo.values()].sort((a, b2) => {
      const ia = ordem.indexOf(a.id); const ib = ordem.indexOf(b2.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
  }


  // Desenha o pokémon com o módulo de sprites do próprio jogo e manda os quadros para a central.
  let modSprites = null;
  let lookPedido = null;
  async function gerarSprite(looktype) {
    if (looktype === lookPedido) return;
    lookPedido = looktype;
    ativo.looktype = looktype;
    try {
      modSprites = modSprites || (await import('/sprites.mjs'));
      const sprite = await modSprites.carregarOutfit(looktype);
      const quadros = sprite ? modSprites.quadrosDe(sprite, 3) : [];
      const imagens = [];
      for (const q of quadros.slice(0, 8)) {
        const img = sprite.imagens[q.pagina];
        if (!img) continue;
        const cv = document.createElement('canvas');
        cv.width = q.w;
        cv.height = q.h;
        const ctx = cv.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, q.x, q.y, q.w, q.h, 0, 0, q.w, q.h);
        imagens.push(cv.toDataURL('image/png'));
      }
      if (lookPedido === looktype) postar('sprite', { looktype, especieId: ativo.especieId, shiny: ativo.shiny, quadros: imagens });
    } catch (err) {
      log('aviso', 'Não consegui desenhar o sprite do pokémon: ' + err.message);
    }
  }

  const huntsPorSlug = new Map();
  // ---------------------------------------------------------- Onde caçar (aba Hunts da central)
  // Os números de XP/h, ouro/h e abates/h são os do Hunt Analyser do próprio jogo (o mesmo do Mapa),
  // com o estado completo da conta e os boosts dela. Por cima, o que é desta conta: liberada pelo
  // nível do treinador, a vantagem de tipo do pokémon ativo e o ritmo real medido na hunt atual.
  const dadosHunts = { tabelaTipos: null, tiposBoost: [] };
  let mesclador = null;
  let filaEstado = [];
  let estadoCompleto = null;
  // Última leitura crua do estado: a aba Controle usa só se o estado mesclado ainda não existir.
  let estadoCru = {};
  let ritmoHunt = null;
  import('/shared/estado-delta.mjs').then((m) => {
    mesclador = m.criarMescladorDeEstado();
    for (const parte of filaEstado.splice(0)) mesclarEstado(parte);
  }).catch(() => { filaEstado = null; });
  const ehPokemonNaColecao = (pk) => Boolean(
    pk && (pk.naColecao === true || pk.colecao === true || pk.inCollection === true || pk.isCollection === true || pk.emColecao === true || pk.pasta != null)
  );
  const colecaoPorId = new Map();
  let colecaoSemeada = false;
  const colecaoNotificada = new Map();

  function acharPokemonPorIdEstado(id) {
    if (id == null) return null;
    const lista = (estadoCompleto && Array.isArray(estadoCompleto.pokemons) && estadoCompleto.pokemons)
      || (estadoCru && Array.isArray(estadoCru.pokemons) && estadoCru.pokemons)
      || [];
    return lista.find((p) => p && Number(p.id) === Number(id)) || null;
  }

  function marcarColecaoNotificada(id) {
    if (id == null) return true;
    const agora = Date.now();
    const chave = `id:${id}`;
    const ant = colecaoNotificada.get(chave) || 0;
    if (agora - ant < 15_000) return false;
    colecaoNotificada.set(chave, agora);
    if (colecaoNotificada.size > 100) {
      for (const [k, ts] of colecaoNotificada) {
        if (agora - ts > 60_000) colecaoNotificada.delete(k);
      }
    }
    return true;
  }

  function notificarColecaoUnica(dados) {
    if (!marcarColecaoNotificada(dados?.id)) return false;
    postar('colecaoAdicionada', dados);
    return true;
  }

  function verificarDeltaColecao(lista, ehCheio = false) {
    if (!Array.isArray(lista)) return;
    if (!colecaoSemeada || ehCheio) {
      for (const pk of lista) {
        if (pk && pk.id != null) colecaoPorId.set(pk.id, ehPokemonNaColecao(pk));
      }
      colecaoSemeada = true;
      return;
    }
    for (const pk of lista) {
      if (!pk || pk.id == null) continue;
      const esta = ehPokemonNaColecao(pk);
      const antes = colecaoPorId.get(pk.id);
      if (esta && antes !== true) {
        colecaoPorId.set(pk.id, true);
        const esp = tiposDasEspecies?.get(pk.speciesId);
        const nomePk = pk.apelido || pk.nome || pk.name || esp?.nome || '';
        notificarColecaoUnica({
          id: pk.id,
          pokeId: primeiroNumero(pk.speciesId, pk.especieId, pk.pokeId),
          nome: nomePk,
          shiny: Boolean(pk.shiny || pk.isShiny)
        });
      } else if (antes !== esta) {
        colecaoPorId.set(pk.id, esta);
      }
    }
  }

  function mesclarEstado(parte) {
    if (!mesclador) { if (filaEstado) filaEstado.push(parte); return; }
    try {
      const eu = mesclador(parte);
      if (eu) {
        estadoCompleto = eu;
        if (Array.isArray(eu.pokemons)) {
          verificarDeltaColecao(eu.pokemons, Boolean(parte && parte.cheio));
        }
      }
    } catch { /* pedaço fora de ordem */ }
  }

  // Catálogo de espécies com a MESMA receita do jogo (carregarCatalogoEspecies do app.js, que espelha o
  // content.mjs do servidor): espelho + novos + Outland novos + formas (Rattata de Alola #4019, Heat Rotom
  // #8479…), renumeração da Outland legada para #2001+, looktypes do lab, auditoria dos atributos base e as
  // variantes da Outland herdando os atributos da espécie-base. Os módulos de /shared são os do próprio jogo.
  // Sem as formas e sem a renumeração, hunts com espécies novas davam erro no cálculo e sumiam da aba.
    // ---------------------------------------------------------- Troca Automática por Vantagem na Torre Eterna
    const ROTINAS = { torreAutoTrocar: true };
    const mobsVivosTorre = new Map();
    let ultimaTrocaTorreEm = 0;
    let ultimaTrocaTorreId = 0;

    const TABELA_TIPOS_TORRE = {
      NORMAL: { ROCK: 0.5, GHOST: 0, STEEL: 0.5 },
      FIRE: { FIRE: 0.5, WATER: 0.5, GRASS: 2, ICE: 2, BUG: 2, ROCK: 0.5, DRAGON: 0.5, STEEL: 2 },
      WATER: { FIRE: 2, WATER: 0.5, GRASS: 0.5, GROUND: 2, ROCK: 2, DRAGON: 0.5 },
      ELECTRIC: { WATER: 2, ELECTRIC: 0.5, GRASS: 0.5, GROUND: 0, FLYING: 2, DRAGON: 0.5 },
      GRASS: { FIRE: 0.5, WATER: 2, GRASS: 0.5, POISON: 0.5, GROUND: 2, FLYING: 0.5, BUG: 0.5, ROCK: 2, DRAGON: 0.5, STEEL: 0.5 },
      ICE: { FIRE: 0.5, WATER: 0.5, GRASS: 2, ICE: 0.5, GROUND: 2, FLYING: 2, DRAGON: 2, STEEL: 0.5 },
      FIGHTING: { NORMAL: 2, ICE: 2, POISON: 0.5, FLYING: 0.5, PSYCHIC: 0.5, BUG: 0.5, ROCK: 2, GHOST: 0, DARK: 2, STEEL: 2, FAIRY: 0.5 },
      POISON: { GRASS: 2, POISON: 0.5, GROUND: 0.5, ROCK: 0.5, GHOST: 0.5, STEEL: 0, FAIRY: 2 },
      GROUND: { FIRE: 2, ELECTRIC: 2, GRASS: 0.5, POISON: 2, FLYING: 0, BUG: 0.5, ROCK: 2, STEEL: 2 },
      FLYING: { ELECTRIC: 0.5, GRASS: 2, FIGHTING: 2, BUG: 2, ROCK: 0.5, STEEL: 0.5 },
      PSYCHIC: { FIGHTING: 2, POISON: 2, PSYCHIC: 0.5, DARK: 0, STEEL: 0.5 },
      BUG: { FIRE: 0.5, GRASS: 2, FIGHTING: 0.5, POISON: 0.5, FLYING: 0.5, PSYCHIC: 2, GHOST: 0.5, DARK: 2, STEEL: 0.5, FAIRY: 0.5 },
      ROCK: { FIRE: 2, ICE: 2, FIGHTING: 0.5, GROUND: 0.5, FLYING: 2, BUG: 2, STEEL: 0.5 },
      GHOST: { NORMAL: 0, PSYCHIC: 2, GHOST: 2, DARK: 0.5 },
      DRAGON: { DRAGON: 2, STEEL: 0.5, FAIRY: 0 },
      DARK: { FIGHTING: 0.5, PSYCHIC: 2, GHOST: 2, DARK: 0.5, FAIRY: 0.5 },
      STEEL: { FIRE: 0.5, WATER: 0.5, ELECTRIC: 0.5, ICE: 2, ROCK: 2, STEEL: 0.5, FAIRY: 2 },
      FAIRY: { FIRE: 0.5, FIGHTING: 2, POISON: 0.5, DRAGON: 2, DARK: 2, STEEL: 0.5 }
    };
    const DIAGONAL_TIPOS_TORRE = {
      FIRE: 0.5, WATER: 0.5, ELECTRIC: 0.5, GRASS: 0.5, ICE: 0.5, POISON: 0.5, PSYCHIC: 0.5, DARK: 0.5, STEEL: 0.5,
      GHOST: 2, DRAGON: 2
    };

    const extrairTiposEntidade = (obj) => {
      if (!obj) return [];
      const diretos = Array.isArray(obj.tipos) ? obj.tipos
        : (Array.isArray(obj.types) ? obj.types : [obj.type1, obj.type2]);
      const limpos = diretos
        .map((t) => (typeof t === 'string' ? t : t?.type || t?.name || '').trim().toUpperCase())
        .filter(Boolean);
      if (limpos.length) return limpos;
      const spId = primeiroNumero(obj.speciesId, obj.especieId, obj.pokeId, obj.especie_id);
      if (spId && tiposDasEspecies?.has(spId)) {
        return (tiposDasEspecies.get(spId).tipos || []).map((t) => String(t).toUpperCase()).filter(Boolean);
      }
      return [];
    };

    const multTipoTorre = (atq, def1, def2) => {
      const tab = (dadosHunts.tabelaTipos && Object.keys(dadosHunts.tabelaTipos).length) ? dadosHunts.tabelaTipos : TABELA_TIPOS_TORRE;
      const a = String(atq || '').toUpperCase();
      if (!a || !def1) return 1;
      const linha = tab[a] || {};
      const contra = (d) => {
        const u = String(d || '').toUpperCase();
        if (!u) return 1;
        return u === a ? (DIAGONAL_TIPOS_TORRE[a] ?? 1) : (linha[u] ?? 1);
      };
      let v = contra(def1);
      if (def2 && def2 !== def1) v *= contra(def2);
      return v;
    };

    function atualizarMobsTorre(mobs) {
      if (!perfil.torre) {
        if (mobsVivosTorre.size) mobsVivosTorre.clear();
        return;
      }
      if (!Array.isArray(mobs)) return;
      const agora = Date.now();
      for (const m of mobs) {
        if (!m || m.s == null) continue;
        const slot = Number(m.s);
        if (Number(m.xr) > 0 || (m.hp != null && Number(m.hp) <= 0)) {
          mobsVivosTorre.delete(slot);
        } else {
          mobsVivosTorre.set(slot, { ...m, slot, em: agora });
        }
      }
    }

    function atualizarMobTorreSpawn(e) {
      if (!perfil.torre || !e) return;
      const slot = e.slot ?? e.s ?? e.pokemon?.s ?? e.pokemon?.slot;
      if (slot == null) return;
      const dadosMob = e.pokemon ? { ...e, ...e.pokemon } : e;
      mobsVivosTorre.set(Number(slot), { ...dadosMob, slot: Number(slot), em: Date.now() });
    }

    function avaliarTrocaPokemonTorre() {
      if (!perfil.torre || !ROTINAS.torreAutoTrocar) return;
      if (!tiposDasEspecies && typeof fetch === 'function') {
        carregarTipos().then(() => avaliarTrocaPokemonTorre()).catch(() => {});
      }
      const agora = Date.now();
      if (agora - ultimaTrocaTorreEm < 1800) return;

      const vivos = pokemonsDaConta().filter((pk) => {
        if (!pk || pk.id == null || !naEquipe(pk)) return false;
        const hp = primeiroNumero(pk.hp, pk.hpAtual, pk.vida);
        return hp == null || hp > 0;
      });
      if (vivos.length < 2) return;

      for (const [slot, reg] of mobsVivosTorre) {
        if (agora - (reg.em || 0) > 120_000) mobsVivosTorre.delete(slot);
      }
      const inimigos = [...mobsVivosTorre.values()]
        .filter((m) => !(Number(m.xr) > 0) && (m.hp == null || Number(m.hp) > 0))
        .map((m) => ({
          chefe: Boolean(m.chefe || m.boss || m.isBoss),
          tipos: extrairTiposEntidade(m),
          nome: m.nome || m.name || ''
        }))
        .filter((m) => m.tipos.length > 0);
      if (!inimigos.length) return;

      const servidorAtivoId = Number(ativoDaConta() || ativo.id || 0);
      const ativoId = (ultimaTrocaTorreId && agora - ultimaTrocaTorreEm < 8000) ? ultimaTrocaTorreId : servidorAtivoId;
      const maxNivel = Math.max(1, ...vivos.map((p) => Number(p.level ?? p.nivel ?? p.lvl) || 1));

      const avaliados = vivos.map((pk) => {
        const defTipos = extrairTiposEntidade(pk);
        const spId = primeiroNumero(pk.speciesId, pk.especieId, pk.pokeId, pk.especie_id);
        const esp = spId ? tiposDasEspecies?.get(spId) : null;
        const ataquesRaw = Array.isArray(pk.attacks) ? pk.attacks : (Array.isArray(esp?.attacks) ? esp.attacks : []);
        const atqSet = new Set([
          ...ataquesRaw.map((a) => String(typeof a === 'string' ? a : (a?.type || '')).trim().toUpperCase()).filter(Boolean),
          ...defTipos
        ]);
        if (!atqSet.size) atqSet.add('NORMAL');

        let soma = 0;
        let pesoTot = 0;
        let melhorMult = 1;
        for (const m of inimigos) {
          let bestOff = 0.25;
          for (const atq of atqSet) {
            const mult = multTipoTorre(atq, m.tipos[0], m.tipos[1]);
            const comStab = defTipos.includes(atq) ? mult * 1.15 : mult;
            if (comStab > bestOff) bestOff = comStab;
            if (mult > melhorMult) melhorMult = mult;
          }
          let worstDef = 1;
          if (defTipos.length) {
            worstDef = 0.25;
            for (const mt of m.tipos) {
              const md = multTipoTorre(mt, defTipos[0], defTipos[1]);
              if (md > worstDef) worstDef = md;
            }
          }
          const peso = m.chefe ? 1.6 : 1;
          soma += (bestOff / Math.max(0.45, Math.sqrt(Math.max(0.25, worstDef)))) * peso;
          pesoTot += peso;
        }
        const nv = Math.max(1, Number(pk.level ?? pk.nivel ?? pk.lvl) || 1);
        const score = (soma / Math.max(1, pesoTot)) * (0.75 + 0.25 * (nv / maxNivel));
        return { pk, id: Number(pk.id), score, melhorMult };
      }).sort((a, b) => b.score - a.score);

      const melhor = avaliados[0];
      const atual = avaliados.find((x) => x.id === ativoId);
      const deveTrocar = !atual || (melhor.id !== atual.id && melhor.score >= atual.score * 1.18);
      if (!deveTrocar) return;

      if (enviar({ t: 'team.active', pokemonId: melhor.id })) {
        ultimaTrocaTorreEm = agora;
        ultimaTrocaTorreId = melhor.id;
        ativo.id = melhor.id;
        const multFmt = melhor.melhorMult >= 2 ? `${melhor.melhorMult}×` : 'melhor cobertura';
        log('info', `🗼 [Torre] Trocou para ${nomeDoPokemon(melhor.pk)} (${multFmt} contra os inimigos do andar ${perfil.torre?.andar || '?'}).`);
      }
    }

  let tiposDasEspecies = null;
  async function carregarTipos() {
    if (tiposDasEspecies) return tiposDasEspecies;
    const baixarJson = (arq) => fetch(`/assets/${arq}`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [base, novos, outland, formas, lab, ovr] = await Promise.all(['creatures.json', 'creatures-novos.json',
      'creatures-outland-novos.json', 'creatures-formas.json', 'creatures-sprites-lab.json', 'creatures-audit-overrides.json'].map(baixarJson));
    const lista = [];
    for (const j of [base, novos, outland, formas]) if (j && Array.isArray(j.creatures)) lista.push(...j.creatures.map((c) => ({ ...c })));
    try { (await import('/shared/outland.mjs')).aplicarRemapOutlandLista(lista); } catch { /* módulo mudou: segue sem renumerar */ }
    const acharTodos = (id) => lista.filter((c) => c.pokeId === id);
    for (const p of (lab && lab.patches) || []) for (const c of acharTodos(p.pokeId)) if (p.looktype) c.looktype = p.looktype;
    for (const o of (ovr && ovr.overrides) || []) {
      for (const c of acharTodos(o.pokeId)) {
        for (const k of ['baseHp', 'baseAtk', 'baseDef', 'baseSpAtk', 'baseSpDef', 'baseSpeed']) if (typeof o[k] === 'number') c[k] = o[k];
        if (Array.isArray(o.attacks)) c.attacks = o.attacks.map((x) => ({ ...x }));
      }
    }
    try { (await import('/shared/herdar-base-outland.mjs')).herdarBaseOutland(lista); } catch { /* idem */ }
    // Como no jogo, a última ficha de cada número vale (o laço do app.js faz especies.set em ordem).
    const mapa = new Map();
    for (const c of lista) if (c && c.pokeId) mapa.set(c.pokeId, { ...c, tipos: [c.type1, c.type2].filter(Boolean), nome: c.name || '' });
    return (tiposDasEspecies = mapa);
  }


  // A aba do mapa de uma hunt, pela mesma regra do jogo: a hunt que declara `regiao` manda nela; a
  // Outland vai pela área; o resto pela geração do pokémon com mais pontos de spawn, dentro da área
  // (Kanto e Johto na área kanto; Hoenn em diante na área orre).
  const FAIXA_GERACAO = [[1, 151, 'kanto'], [152, 251, 'johto'], [252, 386, 'hoenn'], [387, 493, 'sinnoh'], [494, 649, 'unova'],
  [650, 721, 'kalos'], [722, 809, 'alola'], [810, 905, 'galar'], [906, 1025, 'paldea']];
  function regiaoDaHunt(h) {
    if (h.regiao) return h.regiao;
    if (h.area === 'outland') return 'outland';
    const peso = new Map();
    for (const e of h.especies || []) {
      const id = Number(e.pokeId);
      const dex = id <= 1025 ? id : id % 1000;
      const g = (FAIXA_GERACAO.find(([a, b]) => dex >= a && dex <= b) || [])[2];
      if (g) peso.set(g, (peso.get(g) || 0) + (Number(e.pontos) || 1));
    }
    let ger = ''; let max = -1;
    for (const [g, n] of peso) if (n > max) { ger = g; max = n; }
    if (h.area === 'kanto') return ger === 'johto' ? 'johto' : 'kanto';
    return ger && ger !== 'kanto' && ger !== 'johto' ? ger : 'hoenn';
  }

  // As regiões do mapa do jogo, na ordem em que aparecem, com o nível que o treinador precisa para entrar.
  const REGIOES = [
    { id: 'kanto', rotulo: 'Kanto', nivel: 1 }, { id: 'outland', rotulo: 'Outland', nivel: 150 },
    { id: 'johto', rotulo: 'Johto', nivel: 200 }, { id: 'hoenn', rotulo: 'Hoenn', nivel: 500 },
    { id: 'sinnoh', rotulo: 'Sinnoh', nivel: 1000 }, { id: 'unova', rotulo: 'Unova', nivel: 5000 },
    { id: 'kalos', rotulo: 'Kalos', nivel: 10000 }, { id: 'alola', rotulo: 'Alola', nivel: 25000 },
    { id: 'galar', rotulo: 'Galar', nivel: 40000 }, { id: 'paldea', rotulo: 'Paldea', nivel: 75000 }
  ];

  // Degrau da Outland que vale para a conta (o escolhido, podado pelo nível), como na ficha do jogo.
  function degrauOutland(tiers, eu) {
    const nivel = Number(eu.level) || 0;
    const escolhido = tiers.find((x) => x.tier === Number(eu.outlandTier)) || tiers[0];
    if (escolhido && nivel >= escolhido.nivel) return escolhido;
    for (let i = tiers.length - 1; i >= 0; i--) if (nivel >= tiers[i].nivel) return tiers[i];
    return tiers[0] || { tier: 1, mult: 1, rotulo: 'Outland 1' };
  }

  async function analisarHunts(pokemonId = null) {
    const an = await import('/hunt-analyser.mjs');
    let tiersPadrao = []; let chanceOvo = () => 0;
    try { tiersPadrao = (await import('/shared/outland-tiers.mjs')).OUTLAND_TIERS || []; } catch { /* sem a tabela */ }
    try { chanceOvo = (await import('/shared/ovo-shiny.mjs')).chanceFragmentoOvoShiny || chanceOvo; } catch { /* sem o ovo */ }
    let diagonal = {};
    try { diagonal = (await import('/shared/tipo-efetividade.mjs')).DIAGONAL_DE_TIPOS || {}; } catch { /* sem diagonal */ }
    const catalogo = await carregarTipos();
    const eu = { ...(estadoCompleto || {}) };
    if (pokemonId != null) eu.activeId = pokemonId;
    const nivelTreinador = Number(eu.level ?? perfil.nivel) || 0;
    const tiers = dadosHunts.outlandTiers || tiersPadrao;
    const degrau = degrauOutland(tiers, eu);
    const mult = Number(degrau && degrau.mult) || 1;
    const rotuloDegrau = (degrau && degrau.rotulo) || `Outland ${degrau ? degrau.tier : 1}`;
    const ctx = {
      especies: catalogo, tabelaTipos: dadosHunts.tabelaTipos || {}, eu,
      tiposBoost: dadosHunts.tiposBoost || [], farmEventoPct: Number(eu.evento && eu.evento.farmPct) || 0
    };
    const saida = [];
    for (const h of huntsPorSlug.values()) {
      if (!h || !Array.isArray(h.especies) || !h.especies.length || h.slug === 'centro_pokemon') continue;
      // O pokémon principal (mais pontos de spawn) define as fraquezas e resistências da ficha.
      const principal = [...h.especies].sort((a, b) => b.pontos - a.pontos)[0];
      const espPrincipal = catalogo.get(principal && principal.pokeId) || {};
      let r;
      try {
        const faltam = h.especies.filter((e) => !catalogo.has(e.pokeId)).map((e) => e.nome || e.pokeId);
        if (faltam.length) throw new Error(`espécie fora do catálogo: ${faltam.slice(0, 3).join(', ')}`);
        r = an.analisarHunt(h, ctx, espPrincipal.tipos || []);
      } catch (err) {
        // Antes a hunt sumia sem aviso. Agora fica registrada (Registro e telemetria-debug.json) para corrigir.
        diag.huntsComErro = diag.huntsComErro || {};
        if (!diag.huntsComErro[h.slug]) { diag.huntsComErro[h.slug] = String(err && err.message || err); log('aviso', `Hunts: não deu para calcular ${h.nome || h.slug} (${diag.huntsComErro[h.slug]}).`); postar('diagnostico', diag); }
        continue;
      }
      const nivel = Number(h.nivel ?? h.level) || 0;
      // Drops de cada espécie (do mais comum ao mais raro) e, na Outland, os raros pelo degrau da conta.
      const totalPontosSpawn = h.especies.reduce((acc, e) => acc + (Number(e.pontos) || 1), 0) || 1;
      const drops = h.especies.map((e) => {
        const esp = catalogo.get(e.pokeId);
        const itens = esp ? an.listaDropsEspecie(esp).slice(0, 8).map((d) => ({ n: d.name, pct: d.pct })) : [];
        const pontos = Number(e.pontos) || 1;
        const pctSpawn = Math.round((pontos / totalPontosSpawn) * 100);
        return { pokeId: e.pokeId, nome: (esp && esp.name) || e.nome || '', itens, pontos, pctSpawn };
      }).filter((d) => d.itens.length);
      const raros = [];
      if (h.area === 'outland') {
        raros.push({ n: 'Bronze Boss Token', chance: (dadosHunts.chanceBossToken ?? 0.0001) * mult });
        raros.push({ n: 'Fragmento de Chave', chance: (dadosHunts.chanceFragChave ?? 0.000004) * mult });
        raros.push({ n: 'Fragmento de Shiny Stone', chance: (dadosHunts.chanceFragShiny ?? 0.000004) * mult });
        raros.push({ n: 'Fragmento de Bicicleta', chance: (dadosHunts.chanceFragBicicleta ?? 0.000004) * mult });
        raros.push({ n: 'Osso do Sacrifício', chance: (dadosHunts.chanceOssoSacrificio ?? 0.000004) * mult });
      }
      const ovo = Number(chanceOvo({ area: h.area, nivel })) || 0;
      if (ovo > 0) raros.push({ n: 'Fragmento de Ovo Shiny', chance: ovo });
      const reg = regiaoDaHunt(h);
      const nvReg = (REGIOES.find((x) => x.id === reg) || { nivel: 0 }).nivel;
      saida.push({
        slug: h.slug, nome: h.nome || h.name || h.slug, area: h.area || '', regiao: reg,
        nivel, liberada: nivelTreinador === 0 || (nivel <= nivelTreinador && nvReg <= nivelTreinador),
        xpTrH: r.xpTreinadorH, xpPkH: r.xpPokemonH, goldH: r.goldH, killsH: r.killsH,
        fracos: r.tiposFracos || [], resiste: r.tiposResiste || [], tiposPrincipal: espPrincipal.tipos || [],
        drops, raros,
        // As espécies da hunt com os tipos e dados de combate para simulação real de farm e risco:
        especies: h.especies.map((e) => {
          const c = catalogo.get(e.pokeId) || {};
          return {
            pokeId: e.pokeId,
            pontos: Number(e.pontos) || 1,
            nome: c.nome || c.name || '',
            experience: Number(c.experience) || 0,
            tipos: c.tipos || [c.type1, c.type2].filter(Boolean),
            baseHp: Number(c.baseHp) || 80,
            baseAtk: Number(c.baseAtk) || 80,
            baseDef: Number(c.baseDef) || 80,
            baseSpAtk: Number(c.baseSpAtk) || 80,
            baseSpDef: Number(c.baseSpDef) || 80,
            baseSpeed: Number(c.baseSpeed) || 80,
            evolvesToId: c.evolvesToId || null,
            raridade: c.raridade || c.rarity || '',
            catchRate: Number(c.catchRate ?? c.captureRate) || null,
            attacks: Array.isArray(c.attacks) ? c.attacks.map((a) => ({
              name: a.name, power: Number(a.power) || 40, type: a.type, category: a.category,
              cooldownMs: Number(a.cooldownMs) || 2000, learnLevel: Number(a.learnLevel) || 1
            })) : []
          };
        }),
        atual: h.slug === perfil.huntSlug
      });
    }
    // Ritmo real: abates/h desde que a conta entrou na hunt atual (só depois de 3 min, antes disso é ruído).
    let ritmo = null;
    if (ritmoHunt && ritmoHunt.slug === perfil.huntSlug && Date.now() - ritmoHunt.em >= 180_000) {
      const killsReal = ((T.abates - ritmoHunt.abates) / (Date.now() - ritmoHunt.em)) * 3_600_000;
      const daAtual = saida.find((x) => x.atual);
      if (daAtual && daAtual.killsH) ritmo = { killsReal: Math.round(killsReal), fator: Math.round((killsReal / daAtual.killsH) * 100) / 100, slug: perfil.huntSlug };
    }
    // Seus pokémons (equipe e depot), com stats completos para a simulação de combate e trilha de up:
    const ativoId = eu.activeId ?? ativo.id;
    const pokemons = (Array.isArray(eu.pokemons) ? eu.pokemons : [])
      .filter((x) => x && x.id != null)
      .map((x) => {
        const esp = catalogo.get(x.speciesId) || {};
        const s = x.stats || x.status || x.currentStats || x.atributos || {};
        const hp = primeiroNumero(s.hp, x.hp, s.health);
        const atk = primeiroNumero(s.atk, s.attack, x.atk, x.attack);
        const def = primeiroNumero(s.def, s.defense, x.def, x.defense);
        const spAtk = primeiroNumero(s.spAtk, s.spatk, s.specialAttack, x.spAtk, x.spatk);
        const spDef = primeiroNumero(s.spDef, s.spdef, s.specialDefense, x.spDef, x.spdef);
        const speed = primeiroNumero(s.speed, s.spd, s.velocidade, x.speed, x.spd);
        const statsCompletos = (atk != null && def != null && speed != null) ? {
          hp: Number(hp || 80),
          atk: Number(atk),
          def: Number(def),
          spAtk: Number(spAtk ?? atk),
          spDef: Number(spDef ?? def),
          speed: Number(speed)
        } : (x.stats || null);
        return {
          id: x.id,
          nome: x.apelido || x.nome || esp.nome || '',
          speciesId: x.speciesId,
          nivel: Number(x.level ?? x.nivel) || 0,
          tipos: x.tipos || esp.tipos || [esp.type1, esp.type2].filter(Boolean),
          shiny: Boolean(x.shiny || x.isShiny),
          ativo: x.id === ativoId,
          quality: Number(x.quality ?? x.qualidade) || 1,
          potencia: Number(x.potencia) || 1,
          tmAoe: Boolean(x.tmAoe || x.aoe || x.discoAoe),
          ivs: x.ivs || null,
          iv: primeiroNumero(x.iv, x.ivTotal) ?? (x.ivs ? Object.values(x.ivs).reduce((s, v) => s + (Number(v) || 0), 0) : null),
          stats: statsCompletos,
          hpCombate: primeiroNumero(x.hpCombate, x.maxHp, x.hpMax, x.vidaMax, x.hpMaximo) ?? null,
          maxHp: primeiroNumero(x.maxHp, x.hpMax, x.vidaMax, x.hpMaximo) ?? null,
          attacks: Array.isArray(esp.attacks) ? esp.attacks : [],
          bases: {
            hp: esp.baseHp || 80,
            atk: esp.baseAtk || 80,
            def: esp.baseDef || 80,
            spAtk: esp.baseSpAtk || 80,
            spDef: esp.baseSpDef || 80,
            speed: esp.baseSpeed || 80
          }
        };
      })
      .sort((a, b) => Number(b.ativo) - Number(a.ativo) || b.nivel - a.nivel)
      .slice(0, 300);
    return {
      hunts: saida,
      nivelTreinador,
      pokemons,
      ativoId,
      tabelaTipos: ctx.tabelaTipos,
      diagonal,
      ritmo,
      diaSazonal: diaSazonalAtual || (eu && eu.diaSazonal) || null,
      tiposBoost: ctx.tiposBoost || [],
      multXpPk: (buffs && buffs.xpPk > 0) ? buffs.xpPk : (typeof an.multXpPokemon === 'function' ? an.multXpPokemon(eu, Date.now(), ctx.tiposBoost) : 1),
      multXpTr: (buffs && buffs.xpTr > 0) ? buffs.xpTr : (typeof an.multXpTreinador === 'function' ? an.multXpTreinador(eu, Date.now(), ctx.tiposBoost) : 1),
      bonusLootPct: typeof an.bonusLootPct === 'function' ? an.bonusLootPct(eu, Date.now(), ctx.tiposBoost, ctx.farmEventoPct) : (ctx.farmEventoPct || 0),
      farmEventoPct: ctx.farmEventoPct || 0,
      outland: { tier: degrau && degrau.tier, rotulo: rotuloDegrau, mult },
      outlandTier: perfil.outlandTier || (degrau && degrau.tier) || 101,
      outlandTiers: tiers,
      em: Date.now()
    };
  }




  // "Parasect · Kanto · Nv 50" / "Furious Scizor · Outland 2 · Nv 150": o mesmo jeito do Modo Economia.
  // O número da Outland só entra em hunt da Outland (o tier fica guardado no estado mesmo fora dela).
  function descreverHunt() {
    const slug = perfil.huntSlug;
    if (!slug) return '';
    if (slug === 'centro_pokemon') return 'Centro Pokémon';
    const h = huntsPorSlug.get(slug);
    const nome = (h && (h.nome || h.name)) || perfil.huntNome || titulo(slug);
    if (!h) return nome;
    const area = String(h.area || h.regiao || '');
    const tierAtual = Number(perfil.outlandTier) || 1;
    const tiersLista = Array.isArray(dadosHunts.outlandTiers) ? dadosHunts.outlandTiers : [];
    const tierObj = tiersLista.find((x) => Number(x.tier) === tierAtual);
    const rotuloOutland = tierObj ? tierObj.rotulo : `Outland ${tierAtual > 100 ? tierAtual - 100 : tierAtual}`;
    const regiao = area === 'outland' ? rotuloOutland : titulo(h.regiao || area);
    const nivel = primeiroNumero(h.nivel, h.level, h.nivelRecomendado);
    return [nome, regiao, nivel ? `Nv ${nivel.toLocaleString('pt-BR')}` : null].filter(Boolean).join(' · ');
  }

  // Drops raros do Dashboard. Primeiro pelo id do item (os fragmentos têm id fixo no jogo), depois pelo nome,
  // sem acento. Os nomes do jogo vêm em inglês: "Bicycle Fragment" antes não casava com "bicicleta"/"bike", e
  // "Mega Shiny Stone Fragment" era contado como fragmento de Shiny Stone.
  const DROP_POR_ID = { 70011: 'chave', 70012: 'shinyStone', 70013: 'bike', 70017: 'ovoShiny' };
  function classificarDrop(d, qtd) {
    let catRara = null;
    const porId = DROP_POR_ID[Number(d && (d.itemId ?? d.id))];
    if (porId) {
      T.drops[porId] += qtd;
      catRara = porId;
    } else {
      const n = String(nomeDoItem(d) || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (n.includes('boss token')) { T.drops.boss += qtd; catRara = 'boss'; }
      else if (n.includes('mystic ticket')) { T.drops.mystic += qtd; catRara = 'mystic'; }
      else if (n.includes('ovo shiny') || n.includes('shiny egg')) { T.drops.ovoShiny += qtd; catRara = 'ovoShiny'; }
      else if (n.includes('mega')) { /* fragmentos de Mega Stone não entram nos raros do Dashboard */ }
      else if (n.includes('shiny stone')) { T.drops.shinyStone += qtd; catRara = 'shinyStone'; }
      else if (n.includes('chave') || n.includes('key fragment')) { T.drops.chave += qtd; catRara = 'chave'; }
      else if (/bicicleta|bicycle|bike/.test(n) && /fragment/.test(n)) { T.drops.bike += qtd; catRara = 'bike'; }
      else if (/fragment|token|ticket/.test(n)) {
        // Raro que o app ainda não conhece: fica no diagnóstico (telemetria-debug.json) para ajustar.
        diag.dropsSemClasse = diag.dropsSemClasse || {};
        if (!(n in diag.dropsSemClasse) && Object.keys(diag.dropsSemClasse).length < 40) { diag.dropsSemClasse[n] = Number(d && (d.itemId ?? d.id)) || null; postar('diagnostico', diag); }
      }
    }
    if (catRara) {
      postar('dropRaro', { categoria: catRara, nome: nomeDoItem(d), qtd });
    }
  }

  const nomeDoItem = (d) => d.nome || d.name || d.itemNome || S.itens[d.itemId] || '';
  const ehShiny = (e) => Boolean(e.shiny || e.isShiny || e.lookShiny || (e.pokemon && (e.pokemon.shiny || e.pokemon.isShiny)));

  function primeiraVez(chave) {
    const agora = Date.now();
    if (vistos.has(chave) && agora - vistos.get(chave) < 5000) return false;
    vistos.set(chave, agora);
    if (vistos.size > 300) for (const [k, em] of vistos) if (agora - em > 10000) vistos.delete(k);
    return true;
  }

  function aoEventoBatalha(e) {
    const k = String(e.k || e.t || '');
    if (k && !diag.eventos[k] && Object.keys(diag.eventos).length < 60) {
      diag.eventos[k] = JSON.stringify(e).slice(0, 300);
      postar('diagnostico', diag);
    }
    registrarSondaEvento(k, e);
    const alvo = (e.pokemon && e.pokemon.id) || e.slot || e.s || '';

    if (k === 'hunt' && e.slug) {
      perfil.huntSlug = e.slug;
      perfil.huntNome = e.nome || '';
      ritmoHunt = { slug: e.slug, em: Date.now(), abates: T.abates };
      if (trocaHuntPendente && trocaHuntPendente === e.slug) {
        trocaHuntPendente = null;
        if (timerTrocaHunt) { clearInterval(timerTrocaHunt); timerTrocaHunt = null; }
      }
      postar('huntMudou', { slug: e.slug, nome: e.nome || '' });
      status();
    }
    else if (k === 'centro') {
      perfil.huntSlug = 'centro_pokemon';
      status();
    }

    // HP do nosso pokémon: o golpe do selvagem traz o HP que sobrou no alvo (o nosso).
    if (k === 'ataque' && e.por === 'selvagem' && typeof e.hpAlvo === 'number') ativo.hp = e.hpAlvo;
    if (k === 'ataque' && e.por !== 'selvagem' && typeof e.hpAlvo === 'number' && e.hpAlvo <= 0) {
      const slotAlvo = e.slot ?? e.s;
      if (slotAlvo != null) mobsVivosTorre.delete(Number(slotAlvo));
    }
    if (k === 'spawn' && perfil.torre) atualizarMobTorreSpawn(e);
    if (k === 'levelup' && e.quem === 'pokemon' && (e.id == null || e.id === ativo.id) && typeof e.level === 'number') {
      ativo.nivel = e.level;
      postar('levelup', { id: e.id || ativo.id, nivel: e.level, quem: e.quem });
    }
    if (k === 'bola') {
      // Cada arremesso gasta uma bola: é o número exato do "Gastos" do jogo.
      T.gastos.bolas++;
      if (e.ballId != null) T.gastos.porBola[e.ballId] = (T.gastos.porBola[e.ballId] || 0) + 1;
    }
    if (k === 'morte' && e.quem === 'selvagem' && e.slot != null && !e.safari) anotarCaidos([{ s: e.slot, xr: 30000 }]);
    if ((k === 'morte' || k === 'kill' || k === 'derrota' || k === 'monstro_morto') && (!e.quem || e.quem === 'selvagem')) {
      const slotMorreu = e.slot ?? e.s;
      if (slotMorreu != null) mobsVivosTorre.delete(Number(slotMorreu));
    }
    if (k === 'morte' && e.quem === 'jogador' && perfil.torre) {
      const pkMorreu = acharPokemonPorIdEstado(e.id || ativo.id);
      if (pkMorreu) pkMorreu.hp = 0;
      if ((e.id || ativo.id) === ativo.id) ativo.hp = 0;
    }
    if (k === 'bola') aoResultadoBola(e);
    if (k === 'bola' && e.ballId != null) {
      estoque.ultimaBola = Number(e.ballId);
      if (estoque.bola && estoque.bola.id === estoque.ultimaBola && estoque.bola.qtd > 0) estoque.bola.qtd--;
    }

    if ((k === 'morte' || k === 'kill' || k === 'derrota' || k === 'monstro_morto') && (!e.quem || e.quem === 'selvagem')) {
      T.abates++;
      if (trocaHuntPendente && perfil.huntSlug !== trocaHuntPendente) {
        enviar({ t: 'hunt.select', slug: trocaHuntPendente });
      }
      const xpTr = Number(e.xpTreinador ?? e.xp ?? 0);
      const xpPk = Number(e.xpPokemon ?? e.xp ?? 0);
      if (xpTr > 0) { perfil.evXp = true; T.xpTreinador += xpTr; }
      if (xpPk > 0) T.xpPokemon += xpPk;
      const ouro = Number(e.ouro ?? e.gold ?? 0);
      if (ouro > 0) { perfil.evOuro = true; T.goldGanho += ouro; }
      if (Array.isArray(e.drops)) for (const d of e.drops) if (d) classificarDrop(d, Number(d.qtd || d.quantidade || 1));
    } else if (k === 'xp') {
      const v = Number(e.qtd || e.valor || e.xp || 0);
      if (v > 0 && (e.tipo === 'treinador' || e.dest === 'treinador')) { if (!perfil.evXp) T.xpTreinador += v; }
      else if (v > 0) T.xpPokemon += v;
    } else if (k === 'preyRoletou' || k === 'preyEscolheu') {
      if (e.cartela != null && e.c) {
        if (!perfil.prey || typeof perfil.prey !== 'object') perfil.prey = { dia: e.dia || '', cartelas: [] };
        if (!Array.isArray(perfil.prey.cartelas)) perfil.prey.cartelas = [];
        perfil.prey.cartelas[Number(e.cartela)] = e.c;
      }
    } else if (k === 'torreFim') {
      perfil.torre = null;
      mobsVivosTorre.clear();
      if (perfil.torreInfo) perfil.torreInfo = { ...perfil.torreInfo, ativa: false, usadaHoje: true };
    } else if (k === 'drop' || k === 'item') {
      classificarDrop(e, Number(e.qtd || e.quantidade || 1));
    }

    // Avisos do mercado e sorteios no fluxo de eventos de batalha
    if (k === 'aviso') tratarAvisoMercado(e.msg || e.texto || e.mensagem, e);
    if (k === 'colecao' || k === 'collection') {
      const removido = e.naColecao === false || e.colecao === false || e.inCollection === false || e.removido === true || e.paraDepot === true;
      const idPk = e.id ?? e.pokemon?.id ?? null;
      if (removido) {
        if (idPk != null) colecaoPorId.set(idPk, false);
      } else {
        const adicionado = e.naColecao === true || e.colecao === true || e.inCollection === true || e.pasta != null;
        if (adicionado || e.naColecao == null) {
          if (idPk != null) colecaoPorId.set(idPk, true);
          const pkEstado = acharPokemonPorIdEstado(idPk);
          const pkEv = e.pokemon || pkEstado || {};
          notificarColecaoUnica({
            id: idPk,
            pokeId: primeiroNumero(pkEv.speciesId, pkEv.especieId, pkEv.pokeId, e.speciesId, e.pokeId),
            nome: pkEv.apelido || pkEv.nome || pkEv.name || e.nome || '',
            msg: String(e.msg || e.texto || e.mensagem || '')
          });
        }
      }
    } else if (k === 'aviso') {
      const txtAviso = String(e.msg || e.texto || e.mensagem || '');
      const ehRemocao = /removid|retirad|depot|dep[oó]sito|saiu\s+da\s+cole/i.test(txtAviso);
      const ehAdicao = /(adicionad|enviad|movid|guardad)[oa]s?\s+(?:[àa]|para\s+a?)\s*cole[cç][aã]o|added\s+to\s+collection/i.test(txtAviso);
      if (ehAdicao && !ehRemocao) {
        postar('colecaoAdicionada', {
          pokeId: primeiroNumero(e.speciesId, e.pokeId),
          nome: e.nome || '',
          msg: txtAviso
        });
      }
    }

    // O shiny só se revela no arremesso da bola: é aí que ele conta como "visto".
    if (k === 'bola' && ehShiny(e) && primeiraVez('visto:' + alvo)) {
      gravarSondaShinyBola(e);
      T.shiniesVistos++;
      postar('shinyVisto', { alvo, shiny: true, nome: (e.pokemon && (e.pokemon.nome || e.pokemon.name)) || '', huntSlug: perfil.huntSlug });
    }
    const capturou = k === 'capturado' || k === 'captura' || k === 'catch' || (k === 'bola' && (e.sucesso === true || e.sucesso === 1 || e.success));
    if (capturou && primeiraVez('cap:' + alvo)) {
      T.capturas++;
      if (ehShiny(e)) {
        T.shiniesCapturados++;
        if (T.shiniesVistos < T.shiniesCapturados) T.shiniesVistos = T.shiniesCapturados;
      }
      aoCapturado(e);
    }
  }

  // Taxa por hora: janela dos últimos 15 min (ou a sessão inteira, se for mais curta).
  function porHora(campo) {
    const agora = Date.now();
    const janela = T.amostras.filter((a) => agora - a.em <= 15 * 60_000);
    const base = janela.length ? janela[0] : { em: T.inicio, gold: 0, xp: 0 };
    const dt = agora - base.em;
    if (dt < 30_000) return null;
    const atual = campo === 'gold' ? T.goldGanho : T.xpTreinador;
    return Math.round(((atual - base[campo]) / dt) * 3_600_000);
  }
  setInterval(() => {
    T.amostras.push({ em: Date.now(), gold: T.goldGanho, xp: T.xpTreinador });
    if (T.amostras.length > 40) T.amostras.shift();
  }, 30_000);

  function aoMercado(p) {
    const aba = p.aba || (p.t && p.t.startsWith('market.') ? p.t.replace('market.', '') : '');
    if (p.erro || p.error) {
      const motivo = p.msg || p.mensagem || p.erro || p.error || 'recusado pelo servidor';
      if (S.ultimoDisparo && Date.now() - S.ultimoDisparo.em < 25000) {
        const d = S.ultimoDisparo;
        if (!d.retentou && Date.now() - d.em < 3000 && /reten|ainda n[aã]o|aguard|libera|not.*ready|wait/i.test(motivo)) {
          d.retentou = true;
          log('info', `${d.nome}: servidor pediu aguardar liberação (${motivo}); tentando novamente em 450 ms...`, { id: d.id });
          setTimeout(() => {
            if (!S.ws || S.ws.readyState !== 1) return;
            enviar({ t: 'market.comprar', id: d.id, qtd: d.qtd, preco: d.preco, moeda: d.moeda, sorteioUi: 1 });
          }, 250);
          return;
        }
        const idAlvo = Number(p.id || p.anuncioId || p.offerId || d.id);
        log('recusado', `${d.nome}: ${motivo}`, { id: idAlvo });
        const ehSorteio = /sorte|sortei|perdeu|lottery|ja finalizado|finalizado|encerrado|vendido/i.test(motivo);
        fecharSorteio(idAlvo, ehSorteio ? 'perdeu' : 'recusado', motivo);
      }
      return;
    }
    if (p.msg || p.mensagem || p.aviso) tratarAvisoMercado(p.msg || p.mensagem || p.aviso, p);
    if (aba === 'historicoGlobal') return aoHistoricoGlobal(p);
    if (aba === 'meus' || p.t === 'market.meus') {
      const rawAnuncios = (Array.isArray(p.linhas) ? p.linhas : (Array.isArray(p.anuncios) ? p.anuncios : (Array.isArray(p.itens) ? p.itens : (Array.isArray(p.elementos) ? p.elementos : (Array.isArray(p.lista) ? p.lista : (Array.isArray(p.meus) ? p.meus : []))))));
      const listaAnuncios = rawAnuncios.map((x) => lerAnuncio(x));
      const anunciosAbertos = listaAnuncios.filter((x) => x && x.id && x.aberto !== false && x.estado !== 'vendido' && x.estado !== 'cancelado');
      const ativas = anunciosAbertos.length;
      S.anunciosAtivosCount = ativas;
      postar('vagasLoja', { ativas, limite: 3, anuncios: listaAnuncios });
      return;
    }
    if (aba.startsWith('historico') || aba === 'cancelado') return;

    if (aba === 'itens' && p.resumo) {
      // As médias chegam por categoria: junta, para não perder as das outras.
      if (p.medias && typeof p.medias === 'object') S.medias = { ...(S.medias || {}), ...p.medias };
      if (coleta && coleta.atual && !ehResumoGeral(p.resumo)) aoResumoDaColeta(p);
      if (!S.ativo && !S.radar) return;
      if (usuarioNaLojaOuMercado()) return;
      pedirItensAbaixoDaMedia(p.resumo);
      for (const r of regrasAtivas('item')) {
        if (r.modo === 'media') continue;
        const idsAlvo = [];
        if (r.todosItens) {
          for (const chave of Object.keys(p.resumo)) idsAlvo.push(Number(chave));
        } else if (Array.isArray(r.itemIds) && r.itemIds.length > 0) {
          idsAlvo.push(...r.itemIds.map(Number));
        } else {
          const unicoId = Number(r.itemId) || idPorNome(r.alvo);
          if (unicoId) {
            idsAlvo.push(unicoId);
          } else if (r.alvo && typeof r.alvo === 'string' && r.alvo.includes(',')) {
            for (const n of r.alvo.split(',')) {
              const subId = idPorNome(n.trim());
              if (subId) idsAlvo.push(subId);
            }
          }
        }

        for (const id of idsAlvo) {
          if (!id) continue;
          const resumo = p.resumo[id] || p.resumo[String(id)];
          if (!resumo) continue;
          if (Number(r.maxGold) > 0 && Number(resumo.minGold) > 0 && resumo.minGold <= r.maxGold) {
            enviar({ t: 'market.item', itemId: id, moeda: 'gold' });
          }
          if (Number(r.maxGemas) > 0 && Number(resumo.minOrb) > 0 && resumo.minOrb <= r.maxGemas) {
            enviar({ t: 'market.item', itemId: id, moeda: 'orb' });
          }
        }
      }
      return;
    }

    let lista = [];
    if (aba === 'item' && Array.isArray(p.linhas)) {
      const itemId = Number(p.itemId || 0);
      lista = p.linhas.map((l) => ({ ...l, itemId: l.itemId || itemId, moeda: l.moeda || p.moeda }));
      const anLidos = lista.map((l) => {
        const an = lerAnuncio(l);
        if (an.id) ofertasPorId.set(an.id, an);
        return an;
      });
      if (ofertasPorId.size > 500) {
        for (const k of ofertasPorId.keys()) {
          ofertasPorId.delete(k);
          if (ofertasPorId.size <= 300) break;
        }
      }
      postar('ofertasItem', { itemId, moeda: p.moeda || 'gold', linhas: anLidos, em: Date.now() });
    } else {
      for (const k of ['anuncios', 'itens', 'linhas']) if (Array.isArray(p[k])) lista = lista.concat(p[k]);
      if (p.anuncio && typeof p.anuncio === 'object') lista.push(p.anuncio);
    }
    if ((S.ativo || S.radar) && lista.length) {
      verificarSorteiosAbertos(lista);
      avaliar(lista);
    }
  }

  // ---------------------------------------------------------- Histórico global do mercado (aba Mercado)
  // A central pede a página 0 de tempos em tempos, só com a aba Mercado aberta. O formato da resposta é
  // INFERIDO (não há captura): cada linha é validada sozinha, e uma linha ruim sai sem derrubar a página.
  // Quando o formato não bate, o exemplo vai para o arquivo de depuração (telemetria-debug.json).
  function aoHistoricoGlobal(p) {
    if (Number(p.pagina) > 0) return;
    if (!Array.isArray(p.linhas)) amostrar('historicoEnvelope', p);
    const brutas = Array.isArray(p.linhas) ? p.linhas : [];
    amostrar('historicoGlobal', brutas[0]);
    const linhas = [];
    let descartadas = 0;
    for (const l of brutas) {
      const v = validarLinhaGlobal(l);
      if (v) linhas.push(v);
      else { descartadas++; amostrar('historicoDescartado', l); }
    }
    postar('historicoGlobal', { pagina: 0, temMais: Boolean(p.temMais), linhas, descartadas, em: Date.now() });
  }

  // Uma linha do histórico global, ou nulo se não bater com o formato. Vendedor e comprador não saem
  // daqui: são dados de outros jogadores e a tela não precisa deles.
  function validarLinhaGlobal(l) {
    if (!l || typeof l !== 'object') return null;
    const id = Number(l.id);
    const moeda = l.moeda === 'gold' || l.moeda === 'orb' ? l.moeda : null;
    const bruto = Number(l.bruto);
    let em = Number(l.em);
    // Pelo formato provável, em é milissegundos. Se vier em segundos, converte.
    if (Number.isFinite(em) && em > 1e9 && em < 1e11) em *= 1000;
    if (!(Number.isInteger(id) && id > 0) || !moeda || !(bruto >= 0) || !(em >= 1e12)) return null;
    return {
      id, tipo: typeof l.tipo === 'string' ? l.tipo : '', moeda,
      descricao: typeof l.descricao === 'string' ? l.descricao.slice(0, 200) : '',
      bruto: Math.round(bruto), em: Math.round(em),
      nome: l.ficha && typeof l.ficha.nome === 'string' ? l.ficha.nome.slice(0, 80) : ''
    };
  }

  // Pedido da central. Sem conexão com o jogo, avisa a central para mostrar "indisponível".
  function pedirHistoricoGlobal() {
    if (usuarioNaLojaOuMercado()) return;
    if (!enviar({ t: 'market.historicoGlobal', pagina: 0 })) postar('historicoGlobal', { falhou: true, em: Date.now() });
  }

  // ---------------------------------------------------------- Regras
  const norm = (s) => String(s || '').trim().toLowerCase();

  // Nome do item → id. Procura nos itens que a conta recebeu do jogo, nos que apareceram em anúncios do
  // mercado e no catálogo público (/assets/items.json). Antes só a lista da conta valia: um item do RMT que não
  // está nela (ex.: "AoE TM Disk Piece", id 40530) deixava a regra sem id, e o sniper nunca pedia os anúncios.
  const ITENS_PADRAO_RMT = [
    { id: 91001, name: 'Fragmento de Boss Token' },
    { id: 91002, name: 'Boss Token Fragment' },
    { id: 91003, name: 'Bronze Boss Token' },
    { id: 91004, name: 'Silver Boss Token' },
    { id: 91005, name: 'Gold Boss Token' },
    { id: 91006, name: 'Platinum Boss Token' },
    { id: 91007, name: 'Diamond Boss Token' },
    { id: 70011, name: 'Key Fragment' },
    { id: 70012, name: 'Shiny Stone Fragment' },
    { id: 70013, name: 'Bicycle Fragment' },
    { id: 70014, name: 'Mega Stone Fragment' },
    { id: 70015, name: 'Mega Shiny Stone Fragment' },
    { id: 70017, name: 'Shiny Egg Fragment' },
    { id: 5309, name: 'Solid Earth Piece' },
    { id: 40530, name: 'AoE TM Disk Piece' },
    { id: 40575, name: 'AoE TM Disk' },
    { id: 59194, name: 'TM Disk Piece' }
  ];
  const itensPublicos = new Map(); // nome normalizado -> id
  for (const it of ITENS_PADRAO_RMT) {
    itensPublicos.set(norm(it.name), it.id);
    if (!S.itens[it.id]) S.itens[it.id] = it.name;
  }
  fetch('/assets/items.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    for (const it of (j && (j.items || j)) || []) {
      if (it && it.id && it.name) {
        itensPublicos.set(norm(it.name), Number(it.id));
        if (!S.itens[it.id]) S.itens[it.id] = it.name;
      }
    }
  }).catch(() => { });
  function idPorNome(nome) {
    const alvo = norm(nome);
    if (!alvo) return 0;
    for (const [id, n] of Object.entries(S.itens)) if (norm(n) === alvo) return Number(id);
    const pub = itensPublicos.get(alvo);
    if (pub) return pub;
    for (const [nPub, idPub] of itensPublicos.entries()) {
      if (/boss.*frag|frag.*boss/i.test(alvo) && /boss.*frag|frag.*boss/i.test(nPub)) return idPub;
      if (/boss.*token|token.*boss/i.test(alvo) && !/frag/i.test(alvo) && /boss.*token/i.test(nPub) && !/frag/i.test(nPub)) {
        if (nPub.includes(alvo) || alvo.includes(nPub)) return idPub;
      }
    }
    return 0;
  }

  // Regras em jogo agora: as do sniper (se ligado) e o radar de ofertas da aba Mercado (se ligado).
  function regrasEmJogo() {
    const lista = S.ativo ? S.regras.slice() : [];
    if (S.radar) lista.push(S.radar);
    return lista;
  }
  function regrasAtivas(tipo) {
    return regrasEmJogo().filter((r) => r.ativa && r.tipo === tipo && r.tipo !== 'diamante' && !(Number(r.maxQtd) > 0 && (r.compradas || 0) >= r.maxQtd));
  }

  const ofertasPorId = new Map();

  function lerAnuncio(a) {
    const ficha = a.ficha || {};
    const itemId = Number(a.itemId || ficha.itemId || 0);
    const speciesId = Number(ficha.speciesId ?? a.speciesId ?? a.especieId ?? 0);
    // Diamantes saíram do mercado do jogo; se algum anúncio de diamante aparecer, ele não vira pokémon nem item.
    const ehDiamante = a.tipo === 'diamante' || Boolean(ficha.diamante);
    const ehPokemonExplicito = speciesId > 0 || a.tipo === 'pokemon' || Boolean(a.pokemonNome);
    const ehItem = !ehDiamante && !ehPokemonExplicito && (itemId > 0 || a.tipo === 'item' || Boolean(a.itemNome) || Boolean(a.categoria) || Boolean(a.category) || !ficha.nome);
    // Anúncio de item com nome: o app aprende o nome daquele id (serve para regras escritas pelo nome).
    if (ehItem && itemId && !S.itens[itemId] && (ficha.nome || a.itemNome)) S.itens[itemId] = ficha.nome || a.itemNome;
    const nome = ehDiamante ? 'Diamantes' : ehItem
      ? (S.itens[itemId] || a.itemNome || a.nome || `Item #${itemId}`)
      : (a.pokemonNome || ficha.nome || a.nome || '');
    const notaBruta = ficha.nota ?? a.nota;
    const ivs = ficha.ivs || a.ivs;
    const ivTotal = primeiroNumero(ficha.ivTotal, a.ivTotal, ivs && typeof ivs === 'object'
      ? Object.values(ivs).reduce((t, v) => t + (Number(v) || 0), 0) : undefined);
    if (!ehItem) amostrar('anuncioPokemon', a);
    const moedaBruta = norm(a.moeda || 'gold');
    const moeda = moedaBruta === 'coins' ? 'gold' : (moedaBruta === 'gemas' || moedaBruta === 'orbs' ? 'orb' : moedaBruta);
    let compravelEm = Number(a.compravelEm || 0);
    if (compravelEm > 1e9 && compravelEm < 1e11) compravelEm *= 1000;
    const rawTipos = Array.isArray(ficha.tipos) && ficha.tipos.length
      ? ficha.tipos
      : (Array.isArray(a.tipos) && a.tipos.length
          ? a.tipos
          : [ficha.type1 || a.type1, ficha.type2 || a.type2].filter(Boolean));
    const tipos = rawTipos.map((t) => String(t || '').trim().toUpperCase()).filter(Boolean);
    return {
      speciesId,
      tipos,
      bases: ficha.bases || a.bases || null,
      nivel: primeiroNumero(ficha.level, a.level, ficha.nivel, a.nivel),
      qualidade: primeiroNumero(ficha.quality, a.quality, ficha.qualidade, a.qualidade),
      ivTotal: ivTotal ?? null,
      ivs: ivs && typeof ivs === 'object' ? ivs : null,
      tmElemental: Boolean(ficha.tmElemental || a.tmElemental),
      tmAoe: Boolean(ficha.tmAoe || a.tmAoe),
      id: Number(a.id),
      ehItem,
      ehDiamante,
      itemId,
      nome,
      preco: Number(a.preco) || 0,
      qtd: Number(a.qtd) || 1,
      moeda,
      compravelEm,
      shiny: Boolean(a.shiny || ficha.shiny || a.isShiny || ficha.isShiny),
      potencia: Number(a.potencia || ficha.potencia || 1),
      nota: notaBruta == null ? null : Number(notaBruta),
      vendedor: String(a.vendedor || a.seller || a.autor || a.dono || a.nick || a.nomeVendedor || '').trim(),
      eu: Boolean(a.eu || a.meu),
      aberto: !(a.estado && a.estado !== 'aberto') && !a.comprador
    };
  }

  // Faixa mín–máx: campo vazio não filtra; valor desconhecido no anúncio não passa num filtro ligado.
  const temValor = (v) => v !== '' && v != null && isFinite(Number(v)) && Number(v) !== 0;
  function dentro(valor, min, max) {
    if (temValor(min) && !(valor != null && valor >= Number(min))) return false;
    if (temValor(max) && !(valor != null && valor <= Number(max))) return false;
    return true;
  }
  // Pela numeração do jogo: variantes de Outland são #2001–#2999, Megas #3001–#3999, cópias de Orre 13000 + dex.
  const dexBase = (id) => (id > 13000 && id < 14100 ? id - 13000 : id);
  const ehOutland = (an) => an.speciesId >= 2001 && an.speciesId <= 2999;
  const ehMega = (an) => (an.speciesId >= 3001 && an.speciesId <= 3999) || /^mega /i.test(an.nome);
  function obterTiposDoAnuncio(an) {
    if (Array.isArray(an?.tipos) && an.tipos.length) return an.tipos;
    if (tiposDasEspecies && an?.speciesId) {
      const esp = tiposDasEspecies.get(an.speciesId) || tiposDasEspecies.get(dexBase(an.speciesId));
      if (esp && Array.isArray(esp.tipos) && esp.tipos.length) {
        return esp.tipos.map((t) => String(t || '').trim().toUpperCase()).filter(Boolean);
      }
    }
    return [];
  }
  const LENDARIOS = new Set([144, 145, 146, 150, 151, 243, 244, 245, 249, 250, 251, 377, 378, 379, 380, 381, 382, 383, 384, 385,
    386, 480, 481, 482, 483, 484, 485, 486, 487, 488, 489, 490, 491, 492, 493, 494, 638, 639, 640, 641, 642, 643, 644, 645, 646,
    647, 648, 649, 716, 717, 718, 719, 720, 721, 772, 773, 785, 786, 787, 788, 789, 790, 791, 792, 793, 794, 795, 796, 797, 798,
    799, 800, 801, 802, 803, 804, 805, 806, 807, 808, 809, 888, 889, 890, 891, 892, 893, 894, 895, 896, 897, 898, 905, 1001, 1002,
    1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1014, 1015, 1016, 1017, 1024, 1025]);
  const ehLendario = (an) => LENDARIOS.has(dexBase(an.speciesId));

  // ---------------------------------------------------------- Regra "abaixo da média"
  // Média de venda de 7 dias do item na moeda do anúncio: { media, unidades } (vem no resumo da vitrine).
  const mediaDe = (itemId, moeda) => {
    const m = S.medias && (S.medias[itemId] || S.medias[String(itemId)]);
    const x = m && m[moeda];
    return x && Number(x.media) > 0 ? { media: Number(x.media), unidades: Number(x.unidades) || 0 } : null;
  };
  const moedaAceita = (regra, moeda) => (regra.moedaMedia || 'orb') === 'ambas' || (regra.moedaMedia || 'orb') === moeda;
  // Preço máximo aceito: média × (1 − desconto), e só se a média tiver vendas suficientes na semana.
  function limiteDaMedia(regra, itemId, moeda) {
    if (!moedaAceita(regra, moeda)) return null;
    const m = mediaDe(itemId, moeda);
    if (!m || m.unidades < (Number(regra.minVendas) || 0)) return null;
    const desconto = Math.min(95, Math.max(1, Number(regra.desconto) || 30));
    let limite = Math.floor(m.media * (1 - desconto / 100));
    const teto = Number(moeda === 'orb' ? regra.maxGemas : regra.maxGold) || 0;
    if (teto > 0) limite = Math.min(limite, teto);
    return limite > 0 ? limite : null;
  }
  const regraDoItem = (regra, itemId, nome) => {
    if (regra.todosItens || norm(regra.alvo) === 'todos' || norm(regra.alvo) === 'todos os itens') return true;

    const idNum = Number(itemId);
    if (Array.isArray(regra.itemIds) && regra.itemIds.length > 0) {
      if (regra.itemIds.includes(idNum)) return true;
    }

    const id = Number(regra.itemId) || idPorNome(regra.alvo);
    if (id && id === idNum) return true;

    if (regra.alvo && typeof regra.alvo === 'string') {
      const nomesAlvo = regra.alvo.split(',').map((s) => norm(s.trim())).filter(Boolean);
      const nNome = norm(nome || '');
      if (nomesAlvo.includes(nNome)) return true;

      for (const na of nomesAlvo) {
        if (/boss.*frag|frag.*boss/i.test(na) && /boss.*frag|frag.*boss/i.test(nNome)) return true;
        if (/boss.*token|token.*boss/i.test(na) && !/frag/i.test(na) && /boss.*token/i.test(nNome) && !/frag/i.test(nNome)) {
          if (nNome.includes(na) || na.includes(nNome)) return true;
        }
      }
    }

    if (regra.modo === 'media' && !id && !regra.alvo && (!regra.itemIds || !regra.itemIds.length)) return true;

    return false;
  };

  // Pelo resumo (o menor preço de cada item), pede os vendedores só dos itens que já estão abaixo do limite.
  function pedirItensAbaixoDaMedia(resumo) {
    const pedidos = [];
    for (const r of regrasAtivas('item')) {
      if (r.modo !== 'media') continue;
      for (const [chave, res] of Object.entries(resumo)) {
        const id = Number(chave);
        if (!res || !regraDoItem(r, id, S.itens[id])) continue;
        for (const [moeda, campo] of [['orb', 'minOrb'], ['gold', 'minGold']]) {
          const limite = limiteDaMedia(r, id, moeda);
          if (limite && Number(res[campo]) > 0 && Number(res[campo]) <= limite && !pedidos.some((x) => x.id === id && x.moeda === moeda)) {
            pedidos.push({ id, moeda });
          }
        }
      }
    }
    // Poucos pedidos por varredura, espaçados, para não martelar o servidor.
    pedidos.slice(0, 8).forEach((x, n) => setTimeout(() => enviar({ t: 'market.item', itemId: x.id, moeda: x.moeda }), 250 * n));
  }

  function classificarFuncaoLocal(bases) {
    const hp = Number(bases.hp ?? bases.baseHp) || 80;
    const atk = Number(bases.atk ?? bases.baseAtk) || 80;
    const def = Number(bases.def ?? bases.baseDef) || 80;
    const spAtk = Number(bases.spAtk ?? bases.baseSpAtk) || 80;
    const spDef = Number(bases.spDef ?? bases.baseSpDef) || 80;
    const bulk = hp + def + spDef;
    const defTot = def + spDef;
    const ehTank = (bulk >= 290 && atk < 125 && spAtk < 125) ||
                   (hp >= 120 && defTot >= 140) ||
                   (def >= 130 && atk < 95);
    if (ehTank) return { id: 'tank', nome: 'tank', rotulo: '🛡️ Tank' };
    if (spAtk - atk >= 15) return { id: 'dano_spatk', nome: 'dano_spatk', rotulo: '🔮 Dano Especial' };
    if (atk - spAtk >= 15) return { id: 'dano_atk', nome: 'dano_atk', rotulo: '⚔️ Dano Físico' };
    return { id: 'dano_misto', nome: 'dano_misto', rotulo: '⚡ Dano Misto' };
  }

  function avaliarSinergiaLocal(an, regra) {
    const c = window.__pcCalc || window.PokemonCalc;
    if (c && typeof c.analisarSinergiaStats === 'function') {
      return c.analisarSinergiaStats(an, {
        funcaoDesejada: regra.funcaoDesejada,
        notaProjetadaMin: regra.notaProjetadaMin,
        ivChaveMin: regra.ivChaveMin,
        atkNascimentoMin: regra.atkNascimentoMin
      });
    }

    const minNota = Number(regra.notaProjetadaMin || 0);
    const minIvChave = Number(regra.ivChaveMin || 0);
    const minAtkNasc = Number(regra.atkNascimentoMin || 0);
    const funcaoDesejada = regra.funcaoDesejada || '';
    const ivs = an.ivs || {};

    let espFinal = null;
    if (tiposDasEspecies && an.speciesId) {
      let curr = tiposDasEspecies.get(an.speciesId);
      const vistos = new Set([an.speciesId]);
      while (curr && curr.evolvesToId && curr.evolvesToId > 0 && curr.evolvesToId < 3000 && !vistos.has(curr.evolvesToId)) {
        vistos.add(curr.evolvesToId);
        const prox = tiposDasEspecies.get(curr.evolvesToId);
        if (!prox) break;
        curr = prox;
      }
      espFinal = curr;
    }

    const bases = espFinal ? {
      hp: espFinal.baseHp, atk: espFinal.baseAtk, def: espFinal.baseDef,
      spAtk: espFinal.baseSpAtk, spDef: espFinal.baseSpDef, speed: espFinal.baseSpeed
    } : (an.bases || null);

    const funcao = classificarFuncaoLocal(bases || { hp: 80, atk: 80, def: 80, spAtk: 80, spDef: 80, speed: 80 });

    if (funcaoDesejada && funcaoDesejada !== 'qualquer' && funcao.id !== funcaoDesejada) {
      return { aprovado: false };
    }

    if (minNota > 0 && an.nota != null && an.nota > 0) {
      if (an.nota < minNota) return { aprovado: false };
    }

    if (minIvChave > 0 && an.ivs) {
      let ok = false;
      if (funcao.id === 'tank') {
        ok = (Number(ivs.hp) >= minIvChave) && (Number(ivs.def) >= minIvChave) && (Number(ivs.spDef) >= minIvChave);
      } else if (funcao.id === 'dano_spatk') {
        ok = Number(ivs.spAtk ?? ivs.spatk) >= minIvChave;
      } else if (funcao.id === 'dano_atk') {
        ok = Number(ivs.atk) >= minIvChave;
      } else {
        ok = Math.max(Number(ivs.atk) || 0, Number(ivs.spAtk ?? ivs.spatk) || 0) >= minIvChave;
      }
      if (!ok) return { aprovado: false };
    }

    let detalheMain = '';
    if (minAtkNasc > 0) {
      if (!bases) return { aprovado: false };
      const q = Math.min(1.8, Math.max(0.8, Number(an.qualidade) || 1));
      const p = Math.min(5, Math.max(1, Math.round(Number(an.potencia) || 1)));
      const mult = (1 + ([0, 0.05, 0.1, 0.25, 1][p - 1] ?? 0)) * (an.shiny ? 3 : 1);
      const ivMed = an.ivTotal != null ? Math.round(Number(an.ivTotal) / 6) : 16;
      const ivAtk = Number(ivs.atk ?? ivMed);
      const ivSpAtk = Number(ivs.spAtk ?? ivs.spatk ?? ivMed);
      const atkNasc = Math.round((Number(bases.atk) + 2 * ivAtk) * (q ** 0.8) * mult);
      const spAtkNasc = Math.round((Number(bases.spAtk) + 2 * ivSpAtk) * (q ** 0.8) * mult);
      const valorMain = funcao.id === 'dano_atk'
        ? atkNasc
        : (funcao.id === 'dano_spatk' ? spAtkNasc : Math.max(atkNasc, spAtkNasc));
      if (valorMain < minAtkNasc) return { aprovado: false };
      const statChave = funcao.id === 'dano_spatk' || (funcao.id !== 'dano_atk' && spAtkNasc > atkNasc) ? 'SP.ATK' : 'ATK';
      detalheMain = ` · ${statChave} Nasc: ${valorMain}`;
    }

    const nomeFinal = espFinal?.nome || an.nome;
    const resumo = `${nomeFinal} · Nota: ${an.nota || '—'} · Função: ${funcao.rotulo}${detalheMain}`;
    return { aprovado: true, funcao, notaFinal: an.nota, resumoFormatado: resumo };
  }

  function estimarValorMercadoLocal(an) {
    const c = window.__pcCalc || window.PokemonCalc;
    if (c && typeof c.estimarValorMercado === 'function') {
      try {
        const res = c.estimarValorMercado(an);
        if (res && res.minCoins > 0) return res;
      } catch { }
    }
    const nota = Number(an.nota || 2.5);
    const qualidade = Number(an.qualidade ?? 1.0);
    const potencia = Number(an.potencia ?? 1);
    const shiny = Boolean(an.shiny);
    const ivs = an.ivs || {};

    let baseMinCoins = 6_000_000;
    let baseMaxCoins = 14_000_000;
    if (nota >= 3.7) { baseMinCoins = 90_000_000; baseMaxCoins = 160_000_000; }
    else if (nota >= 3.5) { baseMinCoins = 58_000_000; baseMaxCoins = 85_000_000; }
    else if (nota >= 3.3) { baseMinCoins = 42_000_000; baseMaxCoins = 50_000_000; }
    else if (nota >= 3.1) { baseMinCoins = 22_000_000; baseMaxCoins = 36_000_000; }
    else if (nota >= 2.8) { baseMinCoins = 12_000_000; baseMaxCoins = 22_000_000; }

    let mult = 1.0;
    if (qualidade >= 1.45) mult += 0.35;
    else if (qualidade >= 1.35) mult += 0.20;
    else if (qualidade >= 1.20) mult += 0.10;

    if (potencia >= 5) mult += 0.50;
    else if (potencia === 4) mult += 0.30;
    else if (potencia === 3) mult += 0.15;
    else if (potencia === 2) mult += 0.05;

    const ivsAltos = Object.values(ivs).filter((v) => Number(v) >= 28).length;
    if (ivsAltos >= 4) mult += 0.30;
    else if (ivsAltos >= 2) mult += 0.15;
    else if (ivsAltos >= 1) mult += 0.05;

    if (shiny) mult *= 2.8;

    const minCoins = Math.round((baseMinCoins * mult) / 1_000_000) * 1_000_000;
    const maxCoins = Math.round((baseMaxCoins * mult) / 1_000_000) * 1_000_000;
    const minGemas = Math.max(1, Math.round(minCoins / 2_400_000));
    const maxGemas = Math.max(minGemas, Math.round(maxCoins / 2_400_000));
    return { minCoins, maxCoins, minGemas, maxGemas };
  }

  function casa(regra, an) {
    // Diamantes saíram do Mercado da Comunidade: regras antigas do tipo 'diamante' não casam com nada.
    if (regra.tipo === 'diamante') return false;
    if (regra.tipo === 'flip') {
      if (an.ehItem || an.ehDiamante || !an.speciesId || an.speciesId <= 0) return false;
      if (regra.semOutland !== false && ehOutland(an)) return false;
      if (regra.alvo && regra.alvo !== 'Auto-Flip Pechinchas' && norm(regra.alvo) !== norm(an.nome)) return false;
      const est = estimarValorMercadoLocal(an);
      if (!est) return false;
      const descMin = Math.min(95, Math.max(10, Number(regra.descontoFlip) || 70));
      const refCoins = Number(est.minCoins) || 0;
      const refGemas = Number(est.minGemas) || 0;
      if (an.moeda === 'gold') {
        if (refCoins <= 0) return false;
        const precoMax = Math.floor(refCoins * (1 - descMin / 100));
        if (an.preco > precoMax) return false;
        if (Number(regra.maxGold) > 0 && an.preco > Number(regra.maxGold)) return false;
        const descReal = Math.round(((refCoins - an.preco) / refCoins) * 100);
        an.__flipInfo = { ref: refCoins, descMin, descReal, est };
        return true;
      } else if (an.moeda === 'orb') {
        if (refGemas <= 0) return false;
        const precoMax = Math.floor(refGemas * (1 - descMin / 100));
        if (an.preco > precoMax) return false;
        if (Number(regra.maxGemas) > 0 && an.preco > Number(regra.maxGemas)) return false;
        const descReal = Math.round(((refGemas - an.preco) / refGemas) * 100);
        an.__flipInfo = { ref: refGemas, descMin, descReal, est };
        return true;
      }
      return false;
    }
    if (regra.tipo === 'item') {
      if (!an.ehItem) return false;
      if (!regraDoItem(regra, an.itemId, an.nome)) return false;
      if (regra.modo === 'media') {
        const limite = limiteDaMedia(regra, an.itemId, an.moeda);
        return limite != null && an.preco <= limite;
      }
    } else {
      // Regra de Pokémon: itens, diamantes ou anúncios sem espécie válida NUNCA passam
      if (an.ehItem || an.ehDiamante || !an.speciesId || an.speciesId <= 0) return false;
      if (regra.especieId && an.speciesId) {
        const espAlvo = Number(regra.especieId);
        if (an.speciesId !== espAlvo && (ehOutland(an) || ehMega(an) || dexBase(an.speciesId) !== espAlvo)) return false;
      } else if (regra.alvo) {
        const nomesAlvo = String(regra.alvo).split(',').map((s) => norm(s)).filter(Boolean);
        const nNome = norm(an.nome);
        if (nomesAlvo.length && !nomesAlvo.some((na) => nNome === na || nNome.includes(na))) return false;
      }
      if (regra.semOutland !== false && ehOutland(an)) return false;
      const tiposFiltro = Array.isArray(regra.tiposPokemon)
        ? regra.tiposPokemon.map((t) => String(t || '').trim().toUpperCase()).filter(Boolean)
        : (regra.tipoPokemon ? [String(regra.tipoPokemon).trim().toUpperCase()] : []);
      if (tiposFiltro.length) {
        const tiposAn = obterTiposDoAnuncio(an);
        if (!tiposAn.length || !tiposFiltro.some((t) => tiposAn.includes(t))) return false;
      }
      if (regra.soShiny && !an.shiny) return false;
      if (regra.soP4 && an.potencia < 4) return false;
      if (regra.soP5 && an.potencia < 5) return false;
      if (regra.soMega && !ehMega(an)) return false;
      if (regra.soLendario && !ehLendario(an)) return false;
      if (regra.soTmElemental && !an.tmElemental) return false;
      if (regra.soTmAoe && !an.tmAoe) return false;
      if (!dentro(an.nivel, regra.nivelMin, regra.nivelMax)) return false;
      if (!dentro(an.potencia, regra.potenciaMin, regra.potenciaMax)) return false;
      if (!dentro(an.ivTotal, regra.ivMin, regra.ivMax)) return false;
      if (!dentro(an.qualidade, regra.qualidadeMin, regra.qualidadeMax)) return false;
      if (!dentro(an.nota, regra.notaMin, regra.notaMax)) return false;

      // Filtros de IVs Específicos Mínimos (ex: Atk 32, Spe 32, etc.)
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
      if (temValor(regra.ivHpMin)) {
        const v = an.ivs?.hp;
        if (v == null || Number(v) < Number(regra.ivHpMin)) return false;
      }
      if (temValor(regra.ivDefMin)) {
        const v = an.ivs?.def;
        if (v == null || Number(v) < Number(regra.ivDefMin)) return false;
      }
      if (temValor(regra.ivSpDefMin)) {
        const v = an.ivs?.spDef ?? an.ivs?.spdef;
        if (v == null || Number(v) < Number(regra.ivSpDefMin)) return false;
      }

      // Análise Competitiva Inteligente (Função, Nota Projetada Final, IVs Chave e Tier Main)
      if (regra.funcaoDesejada || Number(regra.notaProjetadaMin) > 0 || Number(regra.ivChaveMin) > 0 || Number(regra.atkNascimentoMin) > 0) {
        const analise = avaliarSinergiaLocal(an, regra);
        if (!analise.aprovado) return false;
        an.__analise = analise;
      }
    }
    if (an.moeda === 'gold') return Number(regra.maxGold) > 0 && an.preco <= Number(regra.maxGold);
    if (an.moeda === 'orb') return Number(regra.maxGemas) > 0 && an.preco <= Number(regra.maxGemas);
    return false;
  }

  function saldoDe(moeda) {
    return moeda === 'gold' ? S.gold : moeda === 'orb' ? S.gemas : -1;
  }
  // Quanto já está comprometido em compras que ainda vão sair (aguardando a central, agendadas, ou disparadas
  // há menos de 20 s, que o jogo só desconta depois de confirmar). Sem isso, dois anúncios na mesma varredura
  // passavam do saldo.
  function reservado(moeda) {
    let total = 0;
    for (const p of S.pendentes.values()) if (p.an.moeda === moeda) total += p.an.preco * p.qtd;
    const agora = Date.now();
    for (const o of S.ofertas.values()) {
      if (o.moeda !== moeda || !o.custo) continue;
      if (o.estado === 'agendado' || (o.estado === 'disparado' && agora - (o.disparadoEm || 0) < 20_000)) total += o.custo;
    }
    return total;
  }

  function avaliar(lista) {
    const agora = Date.now();
    for (const bruto of lista) {
      const an = lerAnuncio(bruto);
      if (!an.id || !an.aberto) continue;
      if (an.eu || (perfil.nick && an.vendedor && norm(an.vendedor) === norm(perfil.nick))) continue;
      const existente = S.ofertas.get(an.id);
      if (existente) {
        if (existente.estado === 'sem_saldo' && agora - existente.em > 30_000) {
          S.ofertas.delete(an.id);
        } else if (existente.estado === 'aguardando' && agora - existente.em > 15_000) {
          S.ofertas.delete(an.id);
        } else if (existente.estado === 'falhou' && agora - existente.em > 10_000) {
          S.ofertas.delete(an.id);
        } else {
          continue;
        }
      }
      // Procura regras ativas que casem com o anúncio e que ainda tenham cota disponível (não atingiram maxQtd)
      const regrasCandidatas = regrasEmJogo().filter((r) => {
        if (!r.ativa || !casa(r, an)) return false;
        if (Number(r.maxQtd) > 0 && (r.compradas || 0) >= Number(r.maxQtd)) return false;
        return true;
      });
      if (!regrasCandidatas.length) continue;
      const regra = regrasCandidatas[0];

      let regraParaUsar = regra;
      if (regra.tipo === 'flip') {
        const vagasOcupadas = S.anunciosAtivosCount || 0;
        const limiteVagas = Number(regra.limiteVagasLoja) || 3;
        if (vagasOcupadas >= limiteVagas) {
          if (regra.pedirAprovacaoSeLotado !== false) {
            regraParaUsar = {
              ...regra,
              aprovar: true,
              __motivoLotado: `Loja cheia (${vagasOcupadas}/${limiteVagas} vagas). Pechincha de ${an.__flipInfo?.descReal || 70}% off aguardando sua aprovação para guardar no Depot!`
            };
          } else {
            continue;
          }
        }
      }

      let qtd = an.ehItem || an.ehDiamante ? an.qtd : 1;
      if (Number(regraParaUsar.maxQtd) > 0) qtd = Math.min(qtd, Number(regraParaUsar.maxQtd) - (regraParaUsar.compradas || 0));
      const saldo = saldoDe(an.moeda);
      if (saldo >= 0 && an.preco > 0) qtd = Math.min(qtd, Math.floor(Math.max(0, saldo - reservado(an.moeda)) / an.preco));
      if (qtd <= 0) {
        // Se a quantidade zerou por falta de saldo, anota sem_saldo para não reavaliar à toa
        if (saldo >= 0 && an.preco > 0 && Math.floor(Math.max(0, saldo - reservado(an.moeda)) / an.preco) <= 0) {
          S.ofertas.set(an.id, { estado: 'sem_saldo', em: Date.now() });
          log('aviso', `${an.nome} por ${preco(an.preco)} ${rotuloMoeda(an.moeda)}: saldo ou limite da regra insuficiente.`, { id: an.id });
        }
        continue;
      }
      if (precisaAprovacao(regraParaUsar, an)) sugerir(an, regraParaUsar, qtd);
      else reivindicar(an, regraParaUsar, qtd);
    }
  }

  function precisaAprovacao(regra, an) {
    if (!regra) return false;
    if (regra.aprovar) return true;
    const limiar = an?.moeda === 'orb'
      ? Number(regra.aprovarApartirGemas) || 0
      : Number(regra.aprovarApartirGold) || 0;
    return limiar > 0 && Number(an?.preco) >= limiar;
  }

  // Regra com "pedir aprovação": a oferta vira sugestão na central e só é comprada se o jogador aprovar.
  const sugestoes = new Map(); // offerId -> { an, regra, qtd, em }
  function sugerir(an, regra, qtd) {
    S.ofertas.set(an.id, { estado: 'sugerido', em: Date.now(), regraId: regra.id });
    sugestoes.set(an.id, { an, regra, qtd, em: Date.now() });
    const md = an.ehItem ? mediaDe(an.itemId, an.moeda) : null;
    postar('sugestao', {
      id: an.id,
      nome: an.nome,
      speciesId: an.speciesId || 0,
      itemId: an.itemId,
      preco: an.preco,
      moeda: an.moeda,
      qtd,
      nivel: an.nivel || 1,
      qualidade: an.qualidade || 1,
      potencia: an.potencia || 1,
      shiny: Boolean(an.shiny),
      ivs: an.ivs || null,
      ivTotal: an.ivTotal || null,
      nota: an.nota || null,
      tmElemental: an.tmElemental || false,
      tmAoe: an.tmAoe || false,
      media: md ? Math.round(md.media) : null,
      pctMedia: md ? Math.round((an.preco / md.media) * 100) : null,
      compravelEm: an.compravelEm || 0,
      agoraServidor: agoraServidor(),
      regraId: regra.id,
      tipoRegra: regra.tipo || (an.speciesId ? 'pokemon' : 'item'),
      flipInfo: an.__flipInfo || null,
      motivoLotado: regra.__motivoLotado || null,
      resumoFormatado: an.__analise?.resumoFormatado || (an.__flipInfo ? `💰 Pechincha: ${an.nome} (${an.__flipInfo.descReal}% off)` : null),
      funcao: an.__analise?.funcao || null,
      notaFinal: an.__analise?.notaFinal || null,
      analise: an.__analise || null
    });
    const nomeExibicao = an.__analise ? an.__analise.resumoFormatado : an.nome;
    const precoUnitario = preco(an.preco);
    const precoTotal = preco(an.preco * qtd);
    const detalhePreco = qtd > 1
      ? `${precoUnitario} ${rotuloMoeda(an.moeda)} cada (Total: ${precoTotal} ${rotuloMoeda(an.moeda)})`
      : `${precoUnitario} ${rotuloMoeda(an.moeda)}`;

    let detalheMedia = '';
    if (md && md.media > 0) {
      const pct = Math.round((an.preco / md.media) * 100);
      const diff = 100 - pct;
      if (diff > 0) {
        detalheMedia = ` [🔥 ${diff}% mais barato que a média · economiza ${preco(Math.round(md.media - an.preco))} por un]`;
      } else if (diff < 0) {
        detalheMedia = ` [⚠️ ${Math.abs(diff)}% acima da média de ${preco(Math.round(md.media))}]`;
      } else {
        detalheMedia = ` [preço na média: ${preco(Math.round(md.media))}]`;
      }
    }
    if (regra.__motivoLotado) {
      log('aviso', `🚨 [Loja Lotada] ${an.nome}: ${regra.__motivoLotado}`, { id: an.id });
    }
    if (regra.id !== 'radar') {
      log('info', `Sugestão: ${qtd}× ${nomeExibicao} por ${detalhePreco}${detalheMedia} — aguardando sua aprovação.`, {
        id: an.id,
        regraId: regra.id,
        ehItem: an.ehItem,
        itemId: an.itemId,
        nomeItem: an.nome
      });
    }
    // Sugestão velha: o anúncio provavelmente já foi vendido.
    for (const [id, sg] of sugestoes) if (Date.now() - sg.em > 30 * 60_000) sugestoes.delete(id);
  }

  // A central arbitra entre as contas: envia o anúncio completo para sincronização multi-conta imediata.
  function reivindicar(an, regra, qtd) {
    S.ofertas.set(an.id, { estado: 'aguardando', em: Date.now(), regraId: regra.id });
    S.pendentes.set(an.id, { an, regra, qtd });
    postar('reivindicar', { id: an.id, an });
  }

  const rotuloMoeda = (m) => (m === 'orb' ? 'Gemas' : 'Coins');

  // ---------------------------------------------------------- Histórico de sorteios
  const sorteios = new Map(); // offerId -> registro

  function tratarEventoSorteio(kind, e = {}) {
    const id = Number(e.id || e.anuncioId || e.offerId || (S.ultimoDisparo && S.ultimoDisparo.id) || 0);
    if (kind === 'marketComprado') {
      const d = (id && S.ultimoDisparo?.id === id) ? S.ultimoDisparo : S.ultimoDisparo;
      const regSort = id ? sorteios.get(id) : null;
      const nome = regSort?.nome || d?.nome || e.descricao || 'Oferta';
      const qtd = Math.max(1, Number(e.qtd) || regSort?.qtd || d?.qtd || 1);
      const precoUn = regSort?.preco || d?.preco || 0;
      const moeda = regSort?.moeda || d?.moeda || 'gold';
      const texto = precoUn > 0
        ? `Comprado: ${qtd}× ${nome} por ${preco(precoUn)} ${rotuloMoeda(moeda)}${qtd > 1 ? ' cada' : ''}`
        : (e.descricao || `Comprado: ${nome}`);
      log('comprado', texto, id ? { id } : {});
      if (id) fecharSorteio(id, 'ganhou', e.descricao || 'Compra confirmada', { total: Number(e.total) > 0 ? Number(e.total) : undefined, qtd });
      const regraId = regSort?.regraId || (d && Date.now() - d.em < 90_000 ? d.regraId : null);
      if (regraId) {
        postar('comprado', { regraId, qtd, id, nome });
        const rUsada = regrasEmJogo().find((x) => x.id === regraId);
        if (rUsada && rUsada.tipo === 'flip') setTimeout(() => enviar({ t: 'market.meus' }), 1200);
      }
      return;
    }
    if (kind === 'mktSorteio') {
      if (!id) return;
      if (e.fase === 'entrou') {
        const reg = sorteios.get(id);
        if (reg) {
          reg.tipo = 'sorteio';
          const ate = Number(e.sorteioAte || e.fechaEm || 0);
          if (ate > 0) {
            clearTimeout(reg.timer);
            const esperaMs = Math.max(10_000, (ate - agoraServidor()) + 15_000);
            reg.timer = setTimeout(() => fecharSorteio(id, 'sem resposta', 'Sem resposta do servidor após fim do sorteio'), esperaMs);
          }
          if (!reg.entrouNotificado) {
            reg.entrouNotificado = true;
            log('info', `🎲 Entrou no sorteio de ${reg.nome}. Aguardando resultado...`, { id });
          }
        }
        return;
      }
      if (e.fase === 'fim') {
        if (e.ok) {
          tratarEventoSorteio('marketComprado', { ...e, id });
        } else if (e.perdeu) {
          fecharSorteio(id, 'perdeu', e.msg || 'Não contemplado no sorteio');
        } else {
          const motivo = e.msg || e.chave || 'Recusado no sorteio';
          fecharSorteio(id, 'recusado', motivo);
          log('recusado', `${sorteios.get(id)?.nome || `#${id}`}: ${motivo}`, { id });
        }
      }
    }
  }

  function tratarAvisoMercado(msg, dados = {}) {
    const texto = String(msg || dados.msg || dados.mensagem || dados.texto || '');
    if (!texto) return;

    if (/market\.sorteio\b|sorteio/i.test(texto) && !/perdeu|encerra|fim/i.test(texto)) {
      if (S.ultimoDisparo) log('info', `Entrou no sorteio do anúncio (${S.ultimoDisparo.nome}).`, { id: S.ultimoDisparo.id });
    }
    if (/sorteioPerdeu|perdeu|não foi contemplado|outro jogador|lottery.*lost|sorteio.*encerrado/i.test(texto)) {
      const id = Number(dados.id || dados.anuncioId || (S.ultimoDisparo && S.ultimoDisparo.id));
      if (id) fecharSorteio(id, 'perdeu', texto || 'Sorteio não contemplado');
    }
    if (/marketComprado|compra realizada|comprou com sucesso|venceu o sorteio|ganhou o sorteio/i.test(texto) || dados.k === 'marketComprado') {
      tratarEventoSorteio('marketComprado', { ...dados, descricao: dados.descricao || texto });
    }
  }

  function verificarSorteiosAbertos(listaAtual) {
    if (!sorteios.size) return;
    const agoraSrv = agoraServidor();
    const agoraLoc = Date.now();
    const idsPresentes = new Set((listaAtual || []).map((x) => Number(x.id || 0)).filter(Boolean));
    for (const [id, r] of sorteios) {
      if (r.resultado !== 'aguardando') continue;
      const temLib = Number(r.compravelEm) > 0;
      const prazoAbertura = (temLib ? Number(r.compravelEm) : r.em) + JANELA_SORTEIO_MS + 2500;
      const refAgora = temLib ? agoraSrv : agoraLoc;
      if (refAgora > prazoAbertura) {
        if (!idsPresentes.has(id)) {
          fecharSorteio(id, 'perdeu', 'Sorteio concluído (vendido para outro jogador)');
        }
      }
    }
  }

  function abrirSorteio(reg) {
    const r = { ...reg, em: Date.now(), resultado: 'aguardando', motivo: '' };
    sorteios.set(reg.id, r);
    postar('sorteio', r);
    // Sem confirmação nem recusa em 25 s: encerra com motivo claro para não travar a tela
    r.timer = setTimeout(() => fecharSorteio(reg.id, 'sem resposta', 'Sem resposta do servidor após 25s'), 25_000);
  }
  function fecharSorteio(id, resultado, motivo, extra) {
    const r = sorteios.get(id);
    if (!r || r.resultado !== 'aguardando') return;
    clearTimeout(r.timer);
    r.resultado = resultado;
    r.motivo = motivo;
    // Dados que o jogo confirma no resultado (por exemplo, o total cobrado numa compra).
    Object.assign(r, extra || {});
    const { timer, ...publico } = r;
    postar('sorteio', publico);
    if (resultado === 'perdeu') {
      log('info', `Sorteio encerrado: ${r.nome} (${motivo || 'não contemplado'}).`, { id });
    } else if (resultado === 'sem resposta') {
      log('aviso', `Sorteio expirou sem resposta: ${r.nome}.`, { id });
    }
    if (sorteios.size > 200) sorteios.delete(sorteios.keys().next().value);
  }
  const preco = (n) => Number(n).toLocaleString('pt-BR');

  // ---------------------------------------------------------- Disparo
  // Um pedido por anúncio, dentro da janela do sorteio, pelo relógio do SERVIDOR.
  function agendar(an, regra, qtd) {
    const reg = { estado: 'agendado', em: Date.now(), regraId: regra.id, timer: null, moeda: an.moeda, custo: an.preco * qtd };
    S.ofertas.set(an.id, reg);

    const aprovado = Boolean(regra.__aprovado);
    // Origem para o histórico de compras: o sniper automático, ou uma oferta que você aprovou.
    const origem = aprovado ? (regra.id === 'radar' ? 'radar aprovado' : 'regra aprovada') : 'sniper';
    const tagAuto = !aprovado ? '⚡ [AUTO-BUY] ' : '';
    const alvo = an.ehDiamante ? 'diamante' : an.ehItem ? 'item' : 'pokemon';
    const passo = () => {
      if (!S.ativo && !aprovado) { reg.estado = 'cancelado'; return; }
      const alvo = an.compravelEm ? an.compravelEm + S.margemMs : 0;
      const falta = alvo - agoraServidor();
      // Acorda 1 s antes para recalcular com o desvio mais recente; o disparo final é curto.
      if (falta > 1500) { reg.timer = setTimeout(passo, falta - 1000); return; }
      if (falta > 0) { reg.timer = setTimeout(disparar, falta); return; }
      disparar();
    };

    const disparar = () => {
      if (!aprovado) {
        if (!S.ativo) { reg.estado = 'cancelado'; return; }
        const r = S.regras.find((x) => x.id === regra.id);
        if (!r || !r.ativa) { reg.estado = 'cancelado'; return; }
      }
      const ok = enviar({ t: 'market.comprar', id: an.id, qtd, preco: an.preco, moeda: an.moeda, sorteioUi: 1 });
      reg.estado = ok ? 'disparado' : 'falhou';
      if (ok) reg.disparadoEm = Date.now();
      if (!ok) { log('erro', `Sem conexão para comprar ${an.nome}.`, { id: an.id }); return; }
      S.ultimoDisparo = { id: an.id, regraId: regra.id, qtd, em: Date.now(), nome: an.nome, preco: an.preco, moeda: an.moeda, origem, alvo };
      const atraso = an.compravelEm ? agoraServidor() - an.compravelEm : null;
      const quando = atraso == null ? 'sem retenção'
        : atraso <= JANELA_SORTEIO_MS ? `+${Math.round(atraso)} ms após liberar (dentro do sorteio)`
          : `${atraso < 120_000 ? `${Math.round(atraso / 1000)} s` : `${Math.round(atraso / 60_000)} min`} após liberar (compra direta)`;
      const nomeLog = an.__analise ? an.__analise.resumoFormatado : an.nome;
      const detalheDisp = qtd > 1
        ? `${preco(an.preco)} ${rotuloMoeda(an.moeda)} cada (Total: ${preco(an.preco * qtd)} ${rotuloMoeda(an.moeda)})`
        : `${preco(an.preco)} ${rotuloMoeda(an.moeda)}`;
      log('disparo', `${tagAuto}${qtd}× ${nomeLog} por ${detalheDisp} — ${quando}`, { id: an.id });
      abrirSorteio({
        id: an.id, nome: an.nome, speciesId: an.speciesId || 0, shiny: Boolean(an.shiny),
        preco: an.preco, moeda: an.moeda, qtd, origem, alvo, regraId: regra.id,
        compravelEm: an.compravelEm || 0,
        tipo: atraso != null && atraso <= JANELA_SORTEIO_MS ? 'sorteio' : 'direta'
      });
    };

    const espera = an.compravelEm ? Math.max(0, an.compravelEm - agoraServidor()) : 0;
    const md = an.ehItem ? mediaDe(an.itemId, an.moeda) : null;
    const pct = md && md.media > 0 ? Math.round((an.preco / md.media) * 100) : null;
    const daMedia = pct != null
      ? (pct < 100
          ? ` (${100 - pct}% mais barato · média: ${preco(Math.round(md.media))})`
          : (pct > 100 ? ` (${pct - 100}% acima da média)` : ' (preço na média)'))
      : '';
    const nomeAgendado = an.__analise ? an.__analise.resumoFormatado : an.nome;
    log('agendado', `${tagAuto}${nomeAgendado} por ${preco(an.preco)} ${rotuloMoeda(an.moeda)}${daMedia}` +
      (espera > 0 ? ` — libera em ${Math.ceil(espera / 1000)} s` : ''), { id: an.id });
    passo();
  }

  // ---------------------------------------------------------- Varredura
  function varrer() {
    if (!S.ativo || !S.ws || S.ws.readyState !== 1) return;
    if (usuarioNaLojaOuMercado()) return;
    enviar({ t: 'market.meus' });
    if (regrasAtivas('item').length) enviar({ t: 'market.itens', elementos: [], categoria: '' });
    const regrasPokeEFlip = [...regrasAtivas('pokemon'), ...regrasAtivas('flip')];
    const pedidosUnicos = [];
    const chavesVistas = new Set();
    const faixa = (v) => (temValor(v) ? String(v) : '');
    for (const r of regrasPokeEFlip) {
      const ehFlip = r.tipo === 'flip';
      const alvoLivre = r.alvo && r.alvo !== 'Auto-Flip Pechinchas' ? r.alvo : '';
      const espId = Number(r.especieId) || 0;
      const buscaBase = espId ? '' : (ehFlip ? alvoLivre : (r.alvo || ''));
      // Se o usuário digitou múltiplos nomes separados por vírgula sem especieId, não manda a vírgula literal como busca ao servidor
      const busca = buscaBase.includes(',') ? '' : buscaBase;
      const temGold = Number(r.maxGold) > 0;
      const temGemas = Number(r.maxGemas) > 0;
      const moedaFiltro = (temGold && !temGemas) ? 'gold' : (temGemas && !temGold) ? 'orb' : '';
      const precoMaxFiltro = moedaFiltro === 'gold'
        ? String(Math.floor(Number(r.maxGold)))
        : (moedaFiltro === 'orb' ? String(Math.floor(Number(r.maxGemas))) : '');
      const tiposFiltro = !ehFlip
        ? (Array.isArray(r.tiposPokemon)
            ? r.tiposPokemon.map((t) => String(t || '').trim().toUpperCase()).filter(Boolean)
            : (r.tipoPokemon ? [String(r.tipoPokemon).trim().toUpperCase()] : []))
        : [];
      const elementos = tiposFiltro.length === 1 ? tiposFiltro : [];
      const buscaGenerica = !espId && !busca;
      const consultas = buscaGenerica
        ? [
            { ordem: 'recentes', pagina: 0 },
            { ordem: 'recentes', pagina: 1 },
            { ordem: 'baratos', pagina: 0 }
          ]
        : [
            { ordem: 'recentes', pagina: 0 },
            { ordem: 'baratos', pagina: 0 }
          ];
      for (const { ordem, pagina } of consultas) {
        const payload = {
          t: 'market.listar',
          tipo: 'pokemon',
          ordem,
          moeda: moedaFiltro,
          busca,
          criterios: [],
          elementos,
          tiposUnidos: true,
          categoria: '',
          soShiny: Boolean(!ehFlip && r.soShiny),
          soP5: Boolean(!ehFlip && r.soP5),
          soMega: Boolean(!ehFlip && r.soMega),
          soLendario: Boolean(!ehFlip && r.soLendario),
          soTmElemental: Boolean(!ehFlip && r.soTmElemental),
          soTmAoe: Boolean(!ehFlip && r.soTmAoe),
          semOutland: r.semOutland !== false,
          nivelMin: ehFlip ? '' : faixa(r.nivelMin), nivelMax: ehFlip ? '' : faixa(r.nivelMax),
          potenciaMin: ehFlip ? '' : faixa(r.potenciaMin), potenciaMax: ehFlip ? '' : faixa(r.potenciaMax),
          ivMin: ehFlip ? '' : faixa(r.ivMin), ivMax: ehFlip ? '' : faixa(r.ivMax),
          qualidadeMin: ehFlip ? '' : faixa(r.qualidadeMin), qualidadeMax: ehFlip ? '' : faixa(r.qualidadeMax),
          notaMin: ehFlip ? '' : faixa(r.notaMin), notaMax: ehFlip ? '' : faixa(r.notaMax),
          precoMin: '',
          precoMax: ehFlip ? '' : precoMaxFiltro,
          pagina,
          especieId: espId
        };
        const chave = JSON.stringify(payload);
        if (!chavesVistas.has(chave)) {
          chavesVistas.add(chave);
          pedidosUnicos.push(payload);
        }
      }
    }
    pedidosUnicos.forEach((payload, i) => {
      setTimeout(() => {
        if (!S.ativo || usuarioNaLojaOuMercado()) return;
        enviar(payload);
      }, 150 * (i + 1));
    });
    // Esquece anúncios antigos para não crescer sem limite.
    const corte = Date.now() - 10 * 60_000;
    for (const [id, o] of S.ofertas) if (o.em < corte && o.estado !== 'agendado') S.ofertas.delete(id);
  }

  function reiniciarVarredura() {
    clearInterval(S.timerVarredura);
    S.timerVarredura = null;
    if (!S.ativo) return;
    S.timerVarredura = setInterval(varrer, Math.max(5, Number(S.varreduraSeg) || 20) * 1000);
    varrer();
  }

  // ---------------------------------------------------------- Preços para a aba Mercado (só itens raros)
  // Uma categoria por vez, nas mesmas categorias do Mercado da Comunidade do jogo. A resposta de preços
  // não diz a categoria: por isso vai uma de cada vez. (Diamantes saíram do mercado do jogo.)
  const CATEGORIAS_RARAS = ['box', 'casa', 'bicicleta', 'skin', 'fragment', 'boss', 'ticket'];
  // O resumo de TODOS os itens (pedido do radar/sniper) traz os comuns, de id baixo; o das categorias raras, não.
  const ehResumoGeral = (resumo) => Object.keys(resumo).some((k) => Number(k) < 1000);
  let coleta = null;
  function coletarPrecos() {
    if (coleta) clearTimeout(coleta.timer);
    coleta = { fila: CATEGORIAS_RARAS.slice(), atual: null, resumo: {}, medias: {}, categoria: {}, emItens: {}, timer: null };
    proximaColeta();
  }
  function proximaColeta() {
    const c = coleta;
    if (!c) return;
    clearTimeout(c.timer);
    let ok;
    if (c.fila.length) {
      if (usuarioNaLojaOuMercado()) {
        c.timer = setTimeout(proximaColeta, 5000);
        return;
      }
      c.atual = c.fila.shift();
      ok = enviar({ t: 'market.itens', categoria: c.atual });
    } else {
      coleta = null;
      // emItens: a hora em que cada item chegou na resposta da sua categoria (a tabela mostra "há N min").
      postar('precos', { resumo: c.resumo, medias: c.medias, categoria: c.categoria, emItens: c.emItens, em: Date.now() });
      return;
    }
    if (!ok) { coleta = null; postar('precos', { erro: 'Conta sem conexão com o jogo.' }); return; }
    c.timer = setTimeout(proximaColeta, 5000); // sem resposta: segue para a próxima
  }
  function aoResumoDaColeta(p) {
    const c = coleta;
    Object.assign(c.resumo, p.resumo);
    Object.assign(c.medias, p.medias || {});
    const agora = Date.now();
    for (const k of Object.keys(p.resumo)) { c.categoria[k] = c.atual; c.emItens[k] = agora; }
    proximaColeta();
  }
  // ---------------------------------------------------------- Reposição automática (aba Captura)
  // Quando a bola ou a poção escolhida fica abaixo do limite, compra a quantidade escolhida na LOJA do
  // jogo, por Coins (o mesmo pedido do botão Comprar da loja: { t: 'shop.buy', kind, id, qty }). Só compra
  // se tiver Coins para o lote inteiro, espera o estoque subir antes de pedir de novo e respeita o limite
  // de compras por sessão (0 = sempre que precisar).
  const POCOES_LOJA = { 200: { nome: 'Small Potion', preco: 50 }, 201: { nome: 'Great Potion', preco: 150 }, 202: { nome: 'Ultra Potion', preco: 400 }, 203: { nome: 'Hyper Potion', preco: 800 }, 204: { nome: 'Ultimate Potion', preco: 1500 }, 70070: { nome: 'Golden Potion', preco: 2500 } };
  const REVIVES_LOJA = { 205: { nome: 'Revive', preco: 1500 }, 206: { nome: 'Max Revive', preco: 3000 } };
  let lojaBolas = [];
  const itensInventario = {};
  let reservaCoinsRep = 0;
  const REP = {
    bola: { ativo: false, id: 1, abaixoDe: 50, qtd: 1000, limite: 0, compras: 0, pedidoEm: 0, estoqueAntes: null, aviso: null, ultima: null },
    pocao: { ativo: false, id: 200, abaixoDe: 50, qtd: 1000, limite: 0, compras: 0, pedidoEm: 0, estoqueAntes: null, aviso: null, ultima: null },
    revive: { ativo: false, id: 205, abaixoDe: 20, qtd: 50, limite: 0, compras: 0, pedidoEm: 0, estoqueAntes: null, aviso: null, ultima: null }
  };
  function produto(tipo, id) {
    if (tipo === 'bola') { const b = lojaBolas.find((x) => x.id === Number(id)); return b ? { nome: b.nome, preco: b.preco } : null; }
    if (tipo === 'pocao') return POCOES_LOJA[id] || null;
    if (tipo === 'revive') return REVIVES_LOJA[id] || null;
    return null;
  }
  // O estoque vem do ESTADO COMPLETO da conta (o mesmo que o jogo usa: `eu.items[id] ?? 0`): item que não
  // aparece no inventário vale 0. Antes, poção zerada nunca era lida e a reposição nunca disparava.
  function estoqueDe(tipo, id) {
    const fonte = estadoCompleto && (tipo === 'bola' ? estadoCompleto.balls : estadoCompleto.items);
    if (fonte && typeof fonte === 'object') {
      const v = fonte[id] ?? fonte[String(id)];
      if (v == null) return 0;
      return typeof v === 'number' ? v : Number(v.qtd ?? v.quantidade ?? v.q ?? 0) || 0;
    }
    return tipo === 'bola' ? bolasInventario[id] : itensInventario[id];
  }
  function conferirReposicao() {
    if (!S.ws || S.ws.readyState !== 1) return;
    for (const tipo of ['bola', 'pocao', 'revive']) {
      const r = REP[tipo];
      if (!r.ativo) continue;
      const tem = estoqueDe(tipo, r.id);
      if (tem == null) continue; // ainda não leu o inventário
      // Pedido em andamento: confirma quando o estoque sobe; sem subir em 20 s, libera para tentar de novo.
      if (r.pedidoEm) {
        if (tem > (r.estoqueAntes ?? tem)) {
          r.compras++;
          r.ultima = { qtd: r.qtd, em: Date.now() };
          r.pedidoEm = 0;
          log('comprado', `Reposição: comprou ${preco(r.qtd)}× ${produto(tipo, r.id)?.nome || ''} na loja (${r.compras}${r.limite ? '/' + r.limite : ''}).`);
          // Compra confirmada pelo aumento do estoque: entra no histórico de compras (em Coins).
          const comprado = produto(tipo, r.id);
          const precoUnit = comprado ? comprado.preco : 0;
          postar('compra', {
            id: `loja-${tipo}-${r.id}`, em: Date.now(), origem: 'reposição na loja', alvo: 'item', tipo: 'loja',
            nome: comprado ? comprado.nome : `Item ${r.id}`, qtd: r.qtd, preco: precoUnit, total: precoUnit * r.qtd,
            moeda: 'gold', resultado: 'ganhou'
          });
        } else if (Date.now() - r.pedidoEm > 20_000) {
          r.pedidoEm = 0;
          r.aviso = 'A loja não confirmou a última compra; tenta de novo em seguida.';
        }
        continue;
      }
      if (tem >= r.abaixoDe) { r.aviso = null; continue; }
      if (r.limite > 0 && r.compras >= r.limite) { r.aviso = `Limite de ${r.limite} compra(s) nesta sessão atingido.`; continue; }
      const prod = produto(tipo, r.id);
      if (!prod) { r.aviso = 'Este item não está à venda na loja.'; continue; }
      const custo = prod.preco * r.qtd;
      if (!(S.gold >= custo)) { r.aviso = `Sem Coins para ${preco(r.qtd)}× ${prod.nome} (precisa de ${preco(custo)}).`; continue; }
      if (reservaCoinsRep > 0 && (S.gold - custo) < reservaCoinsRep) {
        r.aviso = `Reserva de ${preco(reservaCoinsRep)} Coins ativa (sobraria ${preco(Math.max(0, S.gold - custo))}).`;
        continue;
      }
      if (!enviar({ t: 'shop.buy', kind: tipo === 'bola' ? 'ball' : 'item', id: Number(r.id), qty: Number(r.qtd) })) continue;
      r.pedidoEm = Date.now();
      r.estoqueAntes = tem;
      r.aviso = null;
      log('info', `Reposição: ${prod.nome} em ${preco(tem)} (abaixo de ${preco(r.abaixoDe)}), comprando ${preco(r.qtd)} por ${preco(custo)} Coins.`);
    }
  }
  setInterval(conferirReposicao, 3000);

  // ---------------------------------------------------------- Lançar bolas (aba Captura da central)
  // Uma bola em cada pokémon derrotado enquanto ele está caído no chão, com o mesmo pedido do clique
  // do jogo ({ t: 'ball.throw', ballId, slot }). O servidor aceita uma bola por caído: se ela falhar,
  // o pokémon foge. "Até capturar" desliga sozinho na primeira captura; "pra sempre" segue até você
  // desligar. Sem a bola escolhida, ou com a conta desconectada, fica em pausa e volta sozinho.
  // A bola sai NA HORA em que o pokémon cai (como o "Lançar sem Parar" do VIP); o intervalo mínimo só
  // evita mandar vários no mesmo milissegundo quando o time derruba vários de uma vez.
  const INTERVALO_LANCE_MS = 150;
  const bolasInventario = {};
  const CAP = {
    ativo: false, modo: 'capturar', ballId: 1,
    fila: [], jaLancou: new Map(), ultimo: 0, pausa: null,
    lancadas: 0, capturas: 0, chance: null, ultimaEm: 0, ultimaCaptura: null, desdeCaptura: 0,
    respostas: 0, perdidos: 0
  };

  let timerLance = null;
  function agendarProximoLance(ms = 50) {
    if (timerLance || !CAP.ativo || !CAP.fila.length) return;
    timerLance = setTimeout(() => {
      timerLance = null;
      lancarProxima();
    }, ms);
  }

  function anotarCaidos(mobs) {
    if (!CAP.ativo || !Array.isArray(mobs)) return;
    const agora = Date.now();
    if (CAP.jaLancou.size > 120) {
      for (const [slot, ts] of CAP.jaLancou) {
        if (agora - ts > 60_000) CAP.jaLancou.delete(slot);
      }
    }
    for (const m of mobs) {
      if (!m || m.s == null || !(Number(m.xr) > 3000)) continue;
      // O jogo reaproveita os slots: o mesmo número só vale de novo depois que o corpo anterior sumiu.
      const antes = CAP.jaLancou.get(m.s);
      if (antes && agora - antes < 32_000) continue;
      CAP.jaLancou.set(m.s, agora);
      CAP.fila.push({ slot: m.s, ate: agora + Number(m.xr) - 1500 });
    }
    lancarProxima();
  }

  function lancarProxima() {
    if (!CAP.ativo) return;
    const agora = Date.now();
    // Caído que passou do tempo sem levar bola: conta como perdido (aparece no rodapé da aba Captura).
    while (CAP.fila.length && CAP.fila[0].ate < agora) { CAP.fila.shift(); CAP.perdidos++; }
    if (!CAP.fila.length) return;
    const faltaMs = INTERVALO_LANCE_MS - (agora - CAP.ultimo);
    if (faltaMs > 0) { agendarProximoLance(Math.max(15, faltaMs)); return; }
    if (!((bolasInventario[CAP.ballId] || 0) > 0)) {
      if (CAP.pausa !== 'sem_bola') {
        postar('alerta', { motivo: 'sem_bola', ballId: CAP.ballId });
      }
      CAP.pausa = 'sem_bola';
      CAP.fila = [];
      return;
    }
    const { slot } = CAP.fila.shift();
    if (!enviar({ t: 'ball.throw', ballId: CAP.ballId, slot })) { CAP.pausa = 'desconectada'; CAP.fila = []; return; }
    CAP.pausa = null;
    CAP.ultimo = agora;
    CAP.ultimaEm = agora;
    CAP.lancadas++;
    CAP.desdeCaptura++;
    if (CAP.fila.length) agendarProximoLance(INTERVALO_LANCE_MS);
  }

  function aoResultadoBola(e) {
    if (CAP.ativo) CAP.respostas++;
    if (e.chance != null) CAP.chance = Number(e.chance);
    if (e.ballId != null && bolasInventario[e.ballId] > 0) bolasInventario[e.ballId]--;
  }

  function aoCapturado(e) {
    const pk = e.pokemon || {};
    if (CAP.ativo || CAP.desdeCaptura) {
      CAP.capturas++;
      CAP.ultimaCaptura = { nome: pk.nome || pk.name || '', shiny: Boolean(pk.shiny || pk.isShiny), bolas: CAP.desdeCaptura, em: Date.now() };
      CAP.desdeCaptura = 0;
    }
    const pokeId = primeiroNumero(pk.speciesId, pk.especieId, pk.pokeId, pk.especie_id, pk.species, e.speciesId, e.pokeId, e.species);
    const destinoStr = String(e.destino ?? e.dest ?? e.guardado ?? pk.destino ?? pk.lugar ?? '').toLowerCase();
    const msgCap = String(e.msg ?? e.mensagem ?? e.texto ?? '').toLowerCase();
    const paraColecao = Boolean(
      e.colecao === true || e.naColecao === true || e.paraColecao === true || e.emColecao === true
      || e.inCollection === true || e.collection === true || e.foiColecao === true || e.novoColecao === true
      || pk.colecao === true || pk.naColecao === true || pk.paraColecao === true || pk.emColecao === true
      || pk.inCollection === true || pk.collection === true || e.pasta != null || pk.pasta != null
      || /cole[cç][aã]o|collection/.test(destinoStr)
      || /cole[cç][aã]o|collection/.test(msgCap)
      || ((e.k === 'capturado' || e.t === 'capturado') && e.paraDepot === false && !e.vendidoAuto && pk.slot == null)
    );
    if (paraColecao && pk.id != null) {
      colecaoPorId.set(pk.id, true);
      marcarColecaoNotificada(pk.id);
    }
    postar('capturouPokemon', {
      pokeId,
      nome: pk.nome || pk.name || e.nome || e.name || '',
      shiny: Boolean(pk.shiny || pk.isShiny),
      colecao: paraColecao,
      huntSlug: perfil.huntSlug,
      huntNome: perfil.huntNome,
      bolasGastas: CAP.desdeCaptura
    });
    if (CAP.ativo && CAP.modo === 'capturar') {
      CAP.ativo = false;
      CAP.fila = [];
      log('comprado', `Captura: ${pk.nome || 'pokémon'} capturado. "Jogar até capturar" desligou sozinho.`);
      postar('captura', { desligou: true, ultimaCaptura: CAP.ultimaCaptura });
    }
    status();
  }

  // ---------------------------------------------------------- Controle pelo celular (aba Controle do painel)
  // A conta manda à central uma lista pronta (hunts, time, depósito e mochila), no máximo a cada 5 s e só
  // quando ela muda. O conteúdo não tem horário nem contador, para dar para comparar com a última enviada.
  const euDaConta = () => estadoCompleto || (estadoCru.eu || estadoCru.treinador || estadoCru);
  // Slots do time que o jogo aceita. O estado não traz o limite nem a base dos números: confirmar no jogo.
  const SLOTS_TIME = [1, 2, 3, 4, 5, 6];
  const nivelDoTreinador = () => Number(euDaConta().level ?? perfil.nivel) || 0;
  // Liberada quando o nível da hunt e o da região cabem no treinador (sem nível lido, libera tudo).
  const nivelDaRegiao = (id) => (REGIOES.find((r) => r.id === id) || { nivel: 0 }).nivel;
  const huntLiberada = (h) => {
    const n = nivelDoTreinador();
    if (n === 0) return true;
    return (Number(h.nivel ?? h.level) || 0) <= n && nivelDaRegiao(regiaoDaHunt(h)) <= n;
  };
  const pokemonsDaConta = () => (Array.isArray(euDaConta().pokemons) ? euDaConta().pokemons : []).filter((x) => x && x.id != null);
  const ativoDaConta = () => euDaConta().activeId ?? ativo.id;
  // Pokémon no time tem slot; sem slot, está no depósito.
  const naEquipe = (x) => primeiroNumero(x.slot) != null;
  const nomeDoPokemon = (x) => x.apelido || x.nome || x.especie || x.speciesName || x.name || 'Pokémon';
  const nomeDoItemControle = (id) => S.itens[id] || NOMES_POCAO[id] || (POCOES_LOJA[id] && POCOES_LOJA[id].nome) || `Item ${id}`;
  const nomeDaBola = (id) => BOLAS[id] || (lojaBolas.find((b) => b.id === Number(id)) || {}).nome || `Bola ${id}`;
  const quantidadeDe = (tipo, id) => quantidades(tipo === 'ball' ? euDaConta().balls : euDaConta().items)[id] || 0;
  const slotLivre = () => {
    const usados = new Set(pokemonsDaConta().filter(naEquipe).map((x) => primeiroNumero(x.slot)));
    return SLOTS_TIME.find((s) => !usados.has(s)) ?? null;
  };

  function montarControle() {
    const eu = euDaConta();
    const n = nivelDoTreinador();
    // Por região, na ordem do mapa do jogo, e dentro da região do nível mais baixo para o mais alto.
    const ordemRegiao = (id) => { const i = REGIOES.findIndex((r) => r.id === id); return i < 0 ? REGIOES.length : i; };
    const hunts = [...huntsPorSlug.values()]
      .filter((h) => h && h.slug && h.slug !== 'centro_pokemon')
      .map((h) => ({
        slug: String(h.slug), nome: String(h.nome || h.name || h.slug), nivel: Number(h.nivel ?? h.level) || 0,
        regiao: regiaoDaHunt(h), liberada: huntLiberada(h), atual: h.slug === perfil.huntSlug
      }))
      .sort((a, b) => ordemRegiao(a.regiao) - ordemRegiao(b.regiao) || a.nivel - b.nivel);
    // Região trancada quando o treinador ainda não chegou ao nível dela (sem nível lido, nada é trancado).
    const regioes = REGIOES.map((r) => ({ id: r.id, rotulo: r.rotulo, nivel: r.nivel, trancada: n > 0 && n < r.nivel }));
    const ativoId = ativoDaConta();
    const pokemons = pokemonsDaConta().map((x) => ({
      id: Number(x.id),
      speciesId: primeiroNumero(x.speciesId, x.especieId, x.pokeId),
      nome: nomeDoPokemon(x),
      nivel: primeiroNumero(x.level, x.nivel, x.lvl) ?? null,
      hp: primeiroNumero(x.hp, x.hpAtual, x.vida) ?? null,
      hpMax: primeiroNumero(x.maxHp, x.hpMax, x.vidaMax, x.hpMaximo) ?? null,
      shiny: Boolean(x.shiny || x.isShiny),
      ativo: Number(x.id) === Number(ativoId),
      slot: primeiroNumero(x.slot) ?? null,
      quality: Number(x.quality ?? x.qualidade) || 1,
      potencia: Number(x.potencia) || 1,
      ivs: x.ivs || null,
      iv: primeiroNumero(x.iv, x.ivTotal) ?? (x.ivs ? Object.values(x.ivs).reduce((s, v) => s + (Number(v) || 0), 0) : null),
      nota: x.nota != null ? Number(x.nota) : null,
      stats: x.stats || null,
      refino: x.refino || null,
      looktype: primeiroNumero(x.looktype, x.lookType, x.lt, x.look),
      lookShiny: x.lookShiny ?? null,
      tipos: Array.isArray(x.tipos) ? x.tipos : null
    }));
    const equipe = pokemons.filter((x) => x.slot != null).sort((a, b) => a.slot - b.slot);
    const deposito = pokemons.filter((x) => x.slot == null)
      .sort((a, b) => (b.nivel || 0) - (a.nivel || 0))
      .map((x) => ({ id: x.id, nome: x.nome, nivel: x.nivel }));
    const itens = Object.entries(quantidades(eu.items)).filter(([, q]) => q > 0)
      .map(([id, q]) => ({ id: Number(id), nome: nomeDoItemControle(Number(id)), qtd: q, tipo: 'item' }));
    const bolas = Object.entries(quantidades(eu.balls)).filter(([, q]) => q > 0)
      .map(([id, q]) => ({ id: Number(id), nome: nomeDaBola(Number(id)), qtd: q, tipo: 'ball' }));
    return { hunts, regioes, equipe, deposito, todosPokemons: pokemons, mochila: [...itens, ...bolas] };
  }

  let controleEnviado = null;
  let controleEm = 0;
  function enviarControle() {
    const agora = Date.now();
    if (agora - controleEm < 5000) return;
    controleEm = agora;
    const dados = montarControle();
    const chave = JSON.stringify(dados);
    if (chave === controleEnviado) return;
    controleEnviado = chave;
    postar('controle', dados);
  }
  setInterval(enviarControle, 5000);

  // Ações que o celular pede. A central manda { tipo: 'acaoJogo', acao, params, pedido }. Antes de mandar a
  // mensagem ao jogo, confere com o estado da conta: hunt liberada, pokémon na equipe ou no depósito, slot
  // livre e item com quantidade na mochila. Devolve { ok, motivo }.
  function acaoDoCelular(c) {
    const p = c.params || {};
    const falha = (motivo) => ({ ok: false, motivo });
    const mandar = (msg, texto) => {
      if (!enviar(msg)) return falha('Conta sem conexão com o jogo.');
      log('info', `Celular: ${texto}.`);
      return { ok: true, motivo: null };
    };
    const pokemon = () => pokemonsDaConta().find((x) => Number(x.id) === Number(p.pokemonId));
    switch (c.acao) {
      case 'hunt': {
        const h = huntsPorSlug.get(String(p.slug));
        if (!h || h.slug === 'centro_pokemon') return falha('Essa hunt não existe nesta conta.');
        if (!huntLiberada(h)) return falha('Hunt bloqueada: o treinador ainda não chegou ao nível dela ou ao da região.');
        if (h.slug === perfil.huntSlug) return falha('A conta já está nesta hunt.');
        trocaHuntPendente = h.slug;
        if (timerTrocaHunt) clearInterval(timerTrocaHunt);
        let tentativas = 0;
        timerTrocaHunt = setInterval(() => {
          tentativas++;
          if (!trocaHuntPendente || perfil.huntSlug === trocaHuntPendente || tentativas > 12) {
            trocaHuntPendente = null;
            clearInterval(timerTrocaHunt);
            timerTrocaHunt = null;
            return;
          }
          enviar({ t: 'hunt.select', slug: h.slug });
        }, 500);
        return mandar({ t: 'hunt.select', slug: h.slug }, `trocou para a hunt ${h.nome || h.name || h.slug}`);
      }
      case 'outlandTier': {
        const tier = Number(p.tier);
        if (!Number.isFinite(tier) || tier <= 0) return falha('Degrau da Outland inválido.');
        const tiers = Array.isArray(dadosHunts.outlandTiers) ? dadosHunts.outlandTiers : [];
        const ficha = tiers.find((x) => Number(x.tier) === tier);
        const nivelAtual = Number(estadoCompleto?.level ?? perfil.nivel) || 0;
        if (ficha && nivelAtual > 0 && nivelAtual < Number(ficha.nivel || 0)) {
          return falha(`${ficha.rotulo || 'Esse degrau'} libera apenas no nível ${ficha.nivel}.`);
        }
        const ok = enviar({ t: 'outland.tier', tier });
        if (!ok) return falha('Conta sem conexão com o jogo.');
        perfil.outlandTier = tier;
        log('info', `Farm Drops: alterou degrau para ${(ficha && ficha.rotulo) || `Outland ${tier > 100 ? tier - 100 : tier}`}.`);
        return { ok: true, motivo: null };
      }
      case 'ativo': {
        const pk = pokemon();
        if (!pk) return falha('Esse pokémon não está nesta conta.');
        if (!naEquipe(pk)) return falha('Esse pokémon está no depósito: ponha-o no time antes.');
        if (Number(ativoDaConta()) === Number(pk.id)) return falha('Ele já é o pokémon ativo.');
        return mandar({ t: 'team.active', pokemonId: Number(pk.id) }, `${nomeDoPokemon(pk)} virou o pokémon ativo`);
      }
      case 'paraTime': {
        const pk = pokemon();
        if (!pk) return falha('Esse pokémon não está nesta conta.');
        if (naEquipe(pk)) return falha('Esse pokémon já está no time.');
        const slot = slotLivre();
        if (slot == null) return falha('O time está cheio: tire um pokémon antes.');
        return mandar({ t: 'team.move', pokemonId: Number(pk.id), slot }, `${nomeDoPokemon(pk)} foi para o time`);
      }
      case 'usarItem': {
        const id = Number(p.itemId);
        if (!(quantidadeDe('item', id) > 0)) return falha('Esse item não está na mochila.');
        return mandar({ t: 'item.use', itemId: id }, `usou ${nomeDoItemControle(id)}`);
      }
      case 'descartar': {
        // Bola: o valor do campo "tipo" no jogo ainda não foi confirmado, então só itens são descartados.
        if (p.tipo !== 'item') return falha(p.tipo === 'ball' ? 'Descartar bola ainda não está liberado pelo celular.' : 'Tipo de item inválido.');
        const id = Number(p.id);
        const qtd = Number(p.qtd);
        if (!(qtd > 0) || !(quantidadeDe('item', id) >= qtd)) return falha('A mochila não tem essa quantidade.');
        return mandar({ t: 'bolsa.descartar', tipo: 'item', id, qtd }, `descartou ${qtd}× ${nomeDoItemControle(id)}`);
      }
      case 'centro':
        return mandar({ t: 'centro.ir' }, 'foi ao Centro Pokémon');
      case 'curar':
        return mandar({ t: 'centro.curar' }, 'curou os pokémons no Centro Pokémon');
      case 'preyRoletar':
        return mandar({ t: 'prey.roletar', cartela: Number(p.cartela) || 0, categoria: 'tudo', dia: String(p.dia || ''), n: 0 },
          `roletou cartela ${Number(p.cartela || 0) + 1} do Prey`);
      case 'preyEscolher':
        if (!(Number(p.pk) > 0)) return falha('Pokémon do Prey inválido.');
        return mandar({ t: 'prey.escolher', cartela: Number(p.cartela) || 0, dia: String(p.dia || ''), pk: Number(p.pk) },
          `escolheu Pokémon #${Number(p.pk)} na cartela ${Number(p.cartela || 0) + 1} do Prey`);
      case 'torreInfo':
        if (!enviar({ t: 'torre.info' })) return falha('Conta sem conexão com o jogo.');
        return { ok: true, motivo: null };
      case 'torreEntrar':
        return mandar({ t: 'torre.entrar', alvo: Number(p.alvo) || 20 }, `entrou na Torre Eterna (alvo ${Number(p.alvo) || 20})`);
      case 'torreEscolher': {
        const msgTorre = { t: 'torre.escolher', opcao: String(p.opcao || 'dano') };
        if (p.pokemonId != null) msgTorre.pokemonId = Number(p.pokemonId);
        return mandar(msgTorre, `escolheu ${msgTorre.opcao} na Torre Eterna`);
      }
      case 'passeResgatar':
        return mandar({ t: 'passe.resgatar' }, 'solicitou resgate do Passe Diário');
      case 'bossAuto':
        return mandar({ t: 'boss.auto', ativo: Boolean(p.ativo), key: String(p.key || '') },
          p.ativo ? `ativou Auto-Boss (${p.key})` : 'desativou Auto-Boss');
      case 'safariEntrar':
        return mandar({ t: 'safari.entrar', tickets: Math.max(6, Number(p.tickets) || 6) },
          `entrou no Safari (${Math.max(6, Number(p.tickets) || 6)} tickets)`);
      case 'misticoEntrar':
        return mandar({ t: 'mistico.entrar' }, 'entrou no evento Místico');
      case 'misticoBola':
        return mandar({ t: 'mistico.bola', ballId: Number(p.ballId) || 4 }, `lançou bola #${Number(p.ballId) || 4} no Místico`);
      case 'pvpEntrar':
        return mandar({ t: 'pvp.fila.entrar' }, 'entrou na fila do PvP');
      case 'pvpSair':
        return mandar({ t: 'pvp.fila.sair' }, 'saiu da fila do PvP');
      case 'pvpTimeSalvar':
        return mandar({ t: 'pvp.time.salvar', pokemonIds: Array.isArray(p.pokemonIds) ? p.pokemonIds.map(Number) : [], casas: p.casas || {} },
          'atualizou time automático do PvP');
      case 'raidInscrever':
        return mandar({ t: 'raid.inscrever' }, 'inscreveu na Raid');
      case 'raidEquipe':
        return mandar({ t: 'raid.equipe', pokemonIds: Array.isArray(p.pokemonIds) ? p.pokemonIds.map(Number) : [] },
          'escalou equipe automática da Raid');
      case 'showdownInscrever':
        return mandar({ t: 'showdown.inscrever', id: Number(p.id) || 0 }, 'inscreveu no Showdown');
      case 'casaUsar':
        return mandar({ t: 'casa.usar', casaId: p.casaId, usar: p.usar !== false },
          `${p.usar !== false ? 'ativou' : 'desativou'} casa ${p.casaId}`);
      case 'pokemonEvoluir':
        return mandar({ t: 'pokemon.evoluir', pokemonId: Number(p.pokemonId), alvoId: Number(p.alvoId) },
          `evoluiu Pokémon #${p.pokemonId}`);
      case 'marketEstender':
        return mandar({ t: 'market.estender', id: p.id, dias: Number(p.dias) || 1 },
          `estendeu anúncio #${p.id} por ${Number(p.dias) || 1}d`);
      default:
        return falha('Ação desconhecida.');
    }
  }

  const PRECOS_POCAO_GASTO = { 200: 50, 201: 150, 202: 400, 203: 800, 204: 1500, 70070: 2500 };

  // ---------------------------------------------------------- Status e comandos da central
  function status() {
    let agendados = 0;
    for (const o of S.ofertas.values()) if (o.estado === 'agendado') agendados++;
    let custoConsumiveis = (T.gastos.revives || 0) * 600;
    for (const [id, qtd] of Object.entries(T.gastos.porPocao || {})) {
      custoConsumiveis += (Number(qtd) || 0) * (PRECOS_POCAO_GASTO[Number(id)] || 150);
    }
    const goldLiquido = T.goldGanho - custoConsumiveis;
    postar('status', {
      tel: {
        inicio: T.inicio,
        nick: perfil.nick,
        nivel: perfil.nivel,
        outlandTier: perfil.outlandTier || 0,
        hunt: descreverHunt(),
        huntSlug: perfil.huntSlug,
        xpH: porHora('xp'),
        goldH: porHora('gold'),
        goldGanho: T.goldGanho,
        goldLiquido,
        torreTokens: estoqueDe('item', 70000) ?? perfil.torreInfo?.tokens ?? 0,
        xpTreinador: T.xpTreinador,
        xpPokemon: T.xpPokemon,
        xpAtual: perfil.ultimoXp,
        xpProx: perfil.xpProx,
        abates: T.abates,
        capturas: T.capturas,
        shiniesVistos: T.shiniesVistos,
        shiniesCapturados: T.shiniesCapturados,
        drops: T.drops,
        ativo: {
          nome: ativo.nome,
          nivel: ativo.nivel,
          hp: ativo.hp,
          hpMax: ativo.hpMax,
          looktype: ativo.looktype,
          shiny: ativo.shiny,
          xp: ativo.xp,
          xpProx: ativo.xpProx,
          xpFalta: ativo.xpFalta
        },
        estoque: { pocao: estoque.pocao, bola: estoque.bola },
        gastos: T.gastos,
        buffs: {
          xpTr: buffs.xpTr,
          xpPk: buffs.xpPk,
          itens: buffs.itens,
          agoraServidor: agoraServidor(),
          twitchBonus: (S.twitch && S.twitch.bonus) || null,
          kickBonus: (S.kick && S.kick.bonus) || null
        }
      },
      conectado: Boolean(S.ws && S.ws.readyState === 1),
      captura: {
        ativo: CAP.ativo, modo: CAP.modo, ballId: CAP.ballId, pausa: CAP.pausa,
        lancadas: CAP.lancadas, capturas: CAP.capturas, chance: CAP.chance, ultimaEm: CAP.ultimaEm,
        respostas: CAP.respostas, perdidos: CAP.perdidos,
        ultimaCaptura: CAP.ultimaCaptura, vip: Boolean(perfil.vip), bolas: { ...bolasInventario },
        pocoes: Object.fromEntries(Object.keys(POCOES_LOJA).map((id) => [id, estoqueDe('pocao', id)]).filter(([, q]) => q != null)),
        revives: Object.fromEntries(Object.keys(REVIVES_LOJA).map((id) => [id, estoqueDe('revive', id)]).filter(([, q]) => q != null)),
        lojaBolas,
        reposicao: Object.fromEntries(['bola', 'pocao', 'revive'].map((k) => [k, { compras: REP[k].compras, aviso: REP[k].aviso, ultima: REP[k].ultima, pendente: Boolean(REP[k].pedidoEm) }]))
      },
      desvioMs: S.desvio,
      gold: S.gold,
      gemas: S.gemas,
      diamantes: S.diamantes,
      ativo: S.ativo,
      agendados,
      huntSlug: perfil.huntSlug,
      prey: perfil.prey ? {
        dia: perfil.prey.dia || '',
        liberadas: perfil.preyCartela2 ? 2 : 1,
        cartelas: Array.isArray(perfil.prey.cartelas) ? perfil.prey.cartelas : []
      } : null,
      torre: perfil.torre || null,
      torreInfo: perfil.torreInfo || null,
      extras: {
        noCentro: Boolean(estadoCompleto?.noCentro),
        passe: estadoCompleto?.passe || null,
        boss: estadoCompleto?.boss || null,
        bosses: perfil.bossesCatalogo || estadoCompleto?.bosses || null,
        safari: estadoCompleto?.safari || null,
        mistico: estadoCompleto?.mistico || null,
        pvp: perfil.pvp || estadoCompleto?.pvp || null,
        raid: perfil.raid || estadoCompleto?.raid || null,
        showdown: perfil.showdown || estadoCompleto?.showdown || null,
        casa: estadoCompleto?.casa ? { lista: estadoCompleto.casa.lista || [], dentro: Boolean(estadoCompleto.casa.dentro) } : null,
        meusAnuncios: Array.isArray(estadoCompleto?.meusAnuncios) ? estadoCompleto.meusAnuncios : null,
        pokedexQtd: estadoCompleto?.pokedex && typeof estadoCompleto.pokedex === 'object' ? Object.keys(estadoCompleto.pokedex).length : 0,
        itensEspeciais: {
          ticketMistico: estoqueDe('item', 70090) || 0,
          ticketSafari: estoqueDe('item', 70095) || 0,
          tokensBoss: estoqueDe('item', 70000) || 0,
          pedras: { ...(estadoCompleto?.items || itensInventario) }
        }
      }
    });
  }
  setInterval(status, 3000);

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || !ev.data.__pcCentral) return;
    const c = ev.data.cmd || {};
    if (c.tipo === 'captura') {
      reservaCoinsRep = Math.max(0, Number(c.reservaCoins) || 0);
      for (const k of ['bola', 'pocao', 'revive']) {
        const cfg = (c.reposicao && c.reposicao[k]) || {};
        const r = REP[k];
        if (!r) continue;
        const antes = r.ativo;
        r.ativo = Boolean(cfg.ativo);
        r.id = Number(cfg.id) || r.id;
        r.abaixoDe = Math.max(1, Number(cfg.abaixoDe) || (k === 'revive' ? 20 : 50));
        r.qtd = Math.max(1, Math.min(100000, Number(cfg.qtd) || (k === 'revive' ? 50 : 1000)));
        r.limite = Math.max(0, Number(cfg.limite) || 0);
        if (r.ativo !== antes) {
          const nomeTipo = k === 'bola' ? 'bola' : (k === 'pocao' ? 'poção' : 'revive');
          log('info', `Reposição de ${nomeTipo} ${r.ativo ? 'ligada' : 'desligada'}.`);
        }
      }
      const estava = CAP.ativo;
      CAP.modo = c.modo === 'sempre' ? 'sempre' : (c.modo === 'topCatch' ? 'topCatch' : (c.modo === 'farmDrops' ? 'farmDrops' : 'capturar'));
      CAP.ativo = Boolean(c.ativo) && (CAP.modo !== 'farmDrops' || Boolean(c.lancarBolas));
      CAP.ballId = Number(c.ballId) || 1;
      CAP.pausa = null;
      if (!CAP.ativo) CAP.fila = [];
      if (CAP.ativo !== estava) {
        const modoDesc = CAP.modo === 'topCatch'
          ? 'Farm Top Catch'
          : CAP.modo === 'farmDrops'
            ? 'Farm de Drops'
            : CAP.modo === 'sempre'
              ? 'pra sempre'
              : 'até capturar';
        log('info', CAP.ativo ? `Lançar bolas ligado (${modoDesc}, ${BOLAS[CAP.ballId] || 'bola ' + CAP.ballId}).` : 'Lançar bolas desligado.');
      }
      status();
    } else if (c.tipo === 'sniper') {
      const estavaAtivo = S.ativo;
      S.ativo = Boolean(c.ativo);
      S.regras = Array.isArray(c.regras) ? c.regras : [];
      // Suporta margemMs ou delayAposLiberarMs; 0 é válido (disparo imediato na liberação).
      const valMargem = c.margemMs != null ? c.margemMs : c.delayAposLiberarMs;
      S.margemMs = Number.isFinite(Number(valMargem)) && valMargem !== '' ? Math.min(2500, Math.max(0, Number(valMargem))) : 800;
      S.varreduraSeg = Number(c.varreduraSeg) || Number(c.varreduraSegundos) || 20;
      S.mesmoSorteio = c.mesmoSorteio !== false;
      if (!S.ativo) {
        for (const o of S.ofertas.values()) if (o.timer) clearTimeout(o.timer);
        S.ofertas.clear();
        S.pendentes.clear();
        sugestoes.clear();
      } else {
        // Ao atualizar regras com o sniper ligado, libera ofertas que antes falharam ou viraram sugestão para reavaliar.
        for (const [id, o] of S.ofertas) {
          if (o && !['agendado', 'disparado', 'aguardando'].includes(o.estado)) S.ofertas.delete(id);
        }
        sugestoes.clear();
        if (!tiposDasEspecies) carregarTipos().catch(() => {});
      }
      if (S.ativo !== estavaAtivo) log('info', S.ativo ? 'Sniper ligado nesta conta.' : 'Sniper desligado nesta conta.');
      reiniciarVarredura();
      status();
    } else if (c.tipo === 'catalogoItens') {
      if (Array.isArray(c.itens)) {
        for (const it of c.itens) {
          if (it && it.id && it.name) {
            itensPublicos.set(norm(it.name), Number(it.id));
            if (!S.itens[it.id]) S.itens[it.id] = it.name;
          }
        }
      }
    } else if (c.tipo === 'reivindicacao') {
      const p = S.pendentes.get(c.id);
      S.pendentes.delete(c.id);
      if (!p || (!S.ativo && !p.regra.__aprovado)) return;
      if (c.ok) agendar(p.an, p.regra, p.qtd);
      else {
        S.ofertas.set(p.an.id, { estado: 'outra_conta', em: Date.now() });
        log('info', `${p.an.nome}: outra conta sua já está neste anúncio, esta fica de fora.`, { id: p.an.id });
      }
    } else if (c.tipo === 'avaliarAnuncio') {
      if ((S.ativo || S.radar) && c.anuncio) {
        const anId = Number(c.anuncio.id);
        const jaTinha = anId ? S.ofertas.has(anId) : false;
        avaliar([c.anuncio]);
        if (anId && !jaTinha && !S.ofertas.has(anId)) {
          log('info', `${c.anuncio.nome || `Anúncio #${anId}`}: não entrou no sorteio compartilhado (nenhuma regra ativa desta conta casou ou limite atingido).`, { id: anId });
        }
      }
    } else if (c.tipo === 'aprovarSugestao') {
      const sg = sugestoes.get(c.id);
      sugestoes.delete(c.id);
      if (!sg) { log('aviso', 'Essa sugestão expirou: o anúncio não está mais na memória. Ele aparece de novo na próxima varredura se ainda estiver à venda.', { id: c.id }); return; }
      // Saldo pode ter mudado desde a sugestão.
      const saldo = saldoDe(sg.an.moeda);
      const qtd = saldo >= 0 && sg.an.preco > 0 ? Math.min(sg.qtd, Math.floor(saldo / sg.an.preco)) : sg.qtd;
      if (qtd <= 0) { log('aviso', `${sg.an.nome}: saldo insuficiente para comprar.`, { id: c.id }); return; }
      log('info', `Aprovado: ${qtd}× ${sg.an.nome}.`, { id: c.id });
      reivindicar(sg.an, { ...sg.regra, aprovar: false, __aprovado: true }, qtd);
    } else if (c.tipo === 'analisarHunts') {
      analisarHunts(c.pokemonId).then((r) => postar('hunts', r), (err) => postar('hunts', { erro: err.message }));
    } else if (c.tipo === 'radar') {
      S.radar = c.ativo ? {
        id: 'radar', ativa: true, tipo: 'item', alvo: '', itemId: 0, modo: 'media', aprovar: true,
        desconto: Number(c.desconto) || 30, moedaMedia: c.moedaMedia || 'orb', minVendas: Number(c.minVendas) || 0,
        maxGold: 0, maxGemas: 0, maxQtd: 0
      } : null;
    } else if (c.tipo === 'ignorarSugestao') {
      sugestoes.delete(c.id);
    } else if (c.tipo === 'varrerPrecos') {
      coletarPrecos();
    } else if (c.tipo === 'resetSessao') {
      Object.assign(T, novaTelemetria());
      status();
    } else if (c.tipo === 'pedirHistoricoGlobal') {
      pedirHistoricoGlobal();
    } else if (c.tipo === 'pedirLives') {
      postar('lives', { twitch: S.twitch, kick: S.kick });
    } else if (c.tipo === 'acaoJogo') {
      let r;
      try { r = acaoDoCelular(c); } catch (err) { r = { ok: false, motivo: 'Falha ao executar: ' + err.message }; }
      postar('acaoResultado', { pedido: c.pedido, ok: r.ok, motivo: r.motivo });
    } else if (c.tipo === 'minigamePalpite') {
      const ok = enviar({ t: 'mg.palpite', k: Number(c.k), texto: String(c.texto) });
      log('info', `[Mini Game] Palpite enviado: ${c.texto} (${ok ? 'ok' : 'falha'})`);
    } else if (c.tipo === 'minigameEntrar') {
      enviar({ t: 'mg.entrar', idioma: c.idioma || 'pt' });
      enviar({ t: 'mg.hoje' });
    } else if (c.tipo === 'minigameSair') {
      enviar({ t: 'mg.sair' });
    } else if (c.tipo === 'sincronizarMercado' || c.tipo === 'pedirMeusAnuncios') {
      enviar({ t: 'market.meus' });
    } else if (c.tipo === 'pedirOfertasItem') {
      const idIt = Number(c.itemId);
      if (idIt > 0) enviar({ t: 'market.item', itemId: idIt, moeda: c.moeda === 'orb' ? 'orb' : 'gold' });
    } else if (c.tipo === 'comprarOfertaDireta') {
      const an = ofertasPorId.get(Number(c.id));
      if (!an) { log('aviso', 'Essa oferta já expirou ou saiu da listagem.'); return; }
      const saldo = saldoDe(an.moeda);
      const qtd = an.ehItem ? (saldo >= 0 && an.preco > 0 ? Math.min(an.qtd, Math.floor(saldo / an.preco)) : an.qtd) : 1;
      if (qtd <= 0) { log('aviso', `${an.nome}: saldo insuficiente para comprar.`, { id: an.id }); return; }
      log('info', `Compra direta pelo catálogo: ${qtd}× ${an.nome}.`, { id: an.id });
      reivindicar(an, { id: 'catalogo_direto', aprovar: false, __aprovado: true }, qtd);
    } else if (c.tipo === 'rotinas') {
      ROTINAS.torreAutoTrocar = c.torreAutoTrocar !== false;
      if (ROTINAS.torreAutoTrocar && perfil.torre) {
        if (!tiposDasEspecies && typeof fetch === 'function') carregarTipos().then(() => avaliarTrocaPokemonTorre()).catch(() => {});
        else avaliarTrocaPokemonTorre();
      }
    } else if (c.tipo === 'pedirControle') {
      controleEnviado = null;
      controleEm = 0;
      enviarControle();
    } else if (c.tipo === 'anunciarPokemon') {
      const { id, preco, moeda } = c;
      if (id && preco > 0) {
        const ok = enviar({ t: 'market.criar', id, pokemonId: id, preco: Math.round(preco), moeda: moeda || 'gold' });
        log('info', `[Flip Mercado] Anunciando Pokémon #${id} por ${preco} ${moeda || 'gold'} (${ok ? 'enviado' : 'falha ao enviar'})`, { id });
        setTimeout(() => enviar({ t: 'market.meus' }), 1200);
      }
    }
  });
}

contextBridge.executeInMainWorld({ func: motor });

// Motor -> central
window.addEventListener('message', (ev) => {
  if (ev.source !== window || !ev.data || !ev.data.__pcMotor) return;
  ipcRenderer.sendToHost('motor', ev.data.tipo, ev.data.dados);
});

// Central -> motor
ipcRenderer.on('central', (_e, cmd) => {
  window.postMessage({ __pcCentral: true, cmd }, '*');
});
