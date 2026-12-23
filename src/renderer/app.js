// ------------------------------------------------------------------ 🚀 NEXO Bootstrapper & IPC Dispatcher
// Orquestrador modular central que inicializa os subsistemas e despacha mensagens IPC do motor.

// Comunicação com o motor do jogo através das webviews
function listaTermosTelegram(str) {
  return String(str || '')
    .split(',')
    .map((s) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .filter(Boolean);
}

function notificarTelegramEvento(i, tipo, dados) {
  const tg = window.config?.telegram;
  if (!tg || !tg.ativo || !tg.token || !tg.chatId || !window.central?.enviarTelegram) return;
  if (Array.isArray(tg.contas) && tg.contas[i] === false) return;
  const nomeCfg = window.config?.contas?.[i]?.nome;
  const nickJogo = window.contas?.[i]?.estado?.nick;
  const contaNome = (nomeCfg && !/^Conta \d+$/i.test(nomeCfg)) ? nomeCfg : (nickJogo || nomeCfg || `Conta ${i + 1}`);
  const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  if (tipo === 'shinyVisto') {
    if (tg.notificarShinyVisto !== false) {
      window.central.enviarTelegram({ texto: `${contaNome} - ✨ Shiny avistado: ${dados?.nome || 'Selvagem'}` });
    }
    return;
  }

  if (tipo === 'colecaoAdicionada') {
    if (tg.notificarColecao !== false) {
      const espCol = dados?.pokeId ? window.PokemonCalc?.ESPECIES?.[Number(dados.pokeId)] : null;
      const textoCol = dados?.nome || espCol?.nome || dados?.msg || 'Pokémon';
      window.central.enviarTelegram({ texto: `${contaNome} - 📚 Adicionado à Coleção: ${textoCol}` });
    }
    return;
  }

  if (tipo === 'capturouPokemon') {
    if (dados?.colecao && tg.notificarColecao !== false) {
      const local = dados.huntNome || dados.huntSlug || '';
      window.central.enviarTelegram({ texto: `${contaNome} - 📚 Adicionado à Coleção: ${dados.nome || 'Pokémon'}${local ? ` (${local})` : ''}` });
    }
    if (dados?.shiny && tg.notificarShinyCapturado !== false) {
      const local = dados.huntNome || dados.huntSlug || '';
      window.central.enviarTelegram({ texto: `${contaNome} - 🌟 Shiny capturado: ${dados.nome || 'Pokémon'}${local ? ` (${local})` : ''}` });
      return;
    }
    const termos = listaTermosTelegram(tg.tiposPokemonFiltro);
    if (!termos.length) return;
    const esp = window.PokemonCalc?.ESPECIES?.[Number(dados?.pokeId)] || null;
    const tipos = Array.isArray(dados?.tipos) && dados.tipos.length ? dados.tipos : (esp?.tipos || []);
    const nomeNorm = norm(dados?.nome || esp?.nome || '');
    const tiposNorm = tipos.map(norm);
    const casou = termos.some((t) => nomeNorm.includes(t) || tiposNorm.some((tp) => tp.includes(t)));
    if (casou) {
      window.central.enviarTelegram({
        texto: `${contaNome} - 🎯 Captura: ${dados?.nome || esp?.nome || `#${dados?.pokeId}`}${tipos.length ? ` (${tipos.join('/')})` : ''}`
      });
    }
    return;
  }

  if (tipo === 'dropRaro') {
    if (tg.notificarDropsRaros === false) return;
    const nomeItem = dados?.nome || dados?.categoria || 'Item Raro';
    const termos = listaTermosTelegram(tg.itensFiltro);
    if (termos.length) {
      const alvoNorm = norm(`${nomeItem} ${dados?.categoria || ''}`);
      if (!termos.some((t) => alvoNorm.includes(t))) return;
    }
    window.central.enviarTelegram({ texto: `${contaNome} - 💎 Drop raro: ${dados?.qtd || 1}× ${nomeItem}` });
    return;
  }

  if (tipo === 'outlandTierUp') {
    if (tg.notificarOutlandTier === false) return;
    const nvStr = dados?.nivel ? `Nv ${Number(dados.nivel).toLocaleString('pt-BR')} · ` : '';
    const multStr = dados?.mult ? `×${dados.mult} drops` : '';
    window.central.enviarTelegram({
      texto: `${contaNome} - 🏝️ ${dados?.rotulo || 'Outland'} liberada! (${nvStr}${multStr})`
    });
    return;
  }

  if (tipo === 'alertaFarm') {
    if (tg.notificarAlertasFarm === false) return;
    window.central.enviarTelegram({
      texto: `${contaNome} - 🚨 ${dados?.titulo || 'Alerta'}: ${dados?.msg || ''}`
    });
    return;
  }

  if (tipo === 'topCatchMarco') {
    if (tg.notificarTopCatchMarcos === false) return;
    const total = Number(dados?.total) || 0;
    if (!total) return;
    const marcos = String(tg.topCatchMarcosFiltro ?? '200, 300, 400, 500, 600')
      .split(',')
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (!marcos.includes(total)) return;
    const ultimo = dados?.ultimoNome ? ` (${dados.ultimoNome})` : '';
    window.central.enviarTelegram({ texto: `${contaNome} - 🏆 Top Catch atingiu ${total} espécies!${ultimo}` });
    return;
  }

  if (tipo === 'sugestao') {
    if (tg.aprovarSniperTelegram) return; // Pergunta completa com botões é enviada em receberSugestao()
    if (!tg.notificarSniper || dados?.regraId === 'radar') return;
    const precoStr = `${Number(dados?.preco || 0).toLocaleString('pt-BR')} ${dados?.moeda === 'orb' ? 'Gemas' : 'Coins'}`;
    window.central.enviarTelegram({ texto: `${contaNome} - 🎯 Sniper: ${dados?.nome || 'Oferta'} por ${precoStr}` });
  }
}
window.notificarTelegramEvento = notificarTelegramEvento;

const relatorioTgEstado = {
  timer: null,
  snapshots: [null, null, null, null]
};

function garantirSnapshotRelatorio(i, tel) {
  if (!tel || !window.RelatorioTelegram) return;
  const atual = relatorioTgEstado.snapshots[i];
  const inicioTel = Number(tel.inicio) || 0;
  if (!atual || (atual.inicioSessao && inicioTel && atual.inicioSessao !== inicioTel)) {
    const tcQtd = Object.keys(window.config?.topCatch?.contas?.[i]?.capturados || {}).length;
    relatorioTgEstado.snapshots[i] = window.RelatorioTelegram.criarSnapshot(tel, Date.now(), { topCatchQtd: tcQtd });
  }
}

function registrarDropNoRelatorio(i, nome, qtd = 1) {
  if (!nome || !(Number(qtd) > 0)) return;
  const tel = window.contas?.[i]?.estado?.tel;
  if (!relatorioTgEstado.snapshots[i]) {
    const tcQtd = Object.keys(window.config?.topCatch?.contas?.[i]?.capturados || {}).length;
    relatorioTgEstado.snapshots[i] = window.RelatorioTelegram
      ? window.RelatorioTelegram.criarSnapshot(tel, Date.now(), { topCatchQtd: tcQtd })
      : { em: Date.now(), inicioSessao: Number(tel?.inicio) || 0, drops: {}, extras: {} };
  }
  const ex = relatorioTgEstado.snapshots[i].extras || (relatorioTgEstado.snapshots[i].extras = {});
  ex[nome] = (Number(ex[nome]) || 0) + (Number(qtd) || 1);
}

async function enviarRelatorioTelegram({ manual = false, token = null, chatId = null } = {}) {
  const tg = window.config?.telegram || {};
  const tk = token != null ? token : tg.token;
  const cid = chatId != null ? chatId : tg.chatId;
  if (!tk || !cid || !window.central?.enviarTelegram || !window.RelatorioTelegram) {
    return { ok: false, motivo: 'Configure o Token e o Chat ID do Telegram primeiro.' };
  }
  if (!manual && (!tg.ativo || !tg.relatorioAtivo)) {
    return { ok: false, motivo: 'Relatório periódico desativado.' };
  }

  const agora = Date.now();
  const intervaloMin = Math.max(15, Number(tg.relatorioIntervaloMin) || 60);
  const contasInfo = [0, 1, 2, 3].map((idx) => {
    const c = window.contas?.[idx];
    const e = c?.estado || {};
    const tel = e.tel || null;
    const tc = window.config?.topCatch?.contas?.[idx];
    const sn = window.config?.sniper?.contas?.[idx];
    const nomeCfg = window.config?.contas?.[idx]?.nome;
    const nome = (nomeCfg && !/^Conta \d+$/i.test(nomeCfg)) ? nomeCfg : (tel?.nick || nomeCfg || `Conta ${idx + 1}`);
    const habilitada = !Array.isArray(tg.contas) || tg.contas[idx] !== false;
    const especiesSemana = Object.keys(tc?.capturados || {}).length;
    return {
      idx,
      nome,
      habilitada,
      conectado: Boolean(e.conectado),
      gold: e.gold,
      gemas: e.gemas,
      diamantes: e.diamantes,
      captura: e.captura || null,
      topCatch: tc ? { ativo: Boolean(tc.ativo), pausadoShiny: Boolean(tc.pausadoShiny), especiesSemana } : null,
      sniper: { ativo: Boolean(e.ativo || sn?.ativo), agendados: Number(e.agendados) || 0 },
      tel,
      snapshot: relatorioTgEstado.snapshots[idx]
    };
  });

  const texto = window.RelatorioTelegram.formatarRelatorioTelegram({ contasInfo, intervaloMin, agora });
  const r = await window.central.enviarTelegram({ token: tk, chatId: cid, texto });
  if (r?.ok && !manual) {
    for (const item of contasInfo) {
      if (item.conectado && item.tel) {
        relatorioTgEstado.snapshots[item.idx] = window.RelatorioTelegram.criarSnapshot(item.tel, agora, {
          topCatchQtd: item.topCatch?.especiesSemana || 0
        });
      }
    }
  }
  return r;
}

function reiniciarRelatorioTelegram() {
  if (relatorioTgEstado.timer) {
    clearInterval(relatorioTgEstado.timer);
    relatorioTgEstado.timer = null;
  }
  const tg = window.config?.telegram;
  if (!tg || !tg.ativo || !tg.relatorioAtivo || !tg.token || !tg.chatId) return;
  const intervaloMs = Math.max(15, Number(tg.relatorioIntervaloMin) || 60) * 60_000;
  for (let i = 0; i < 4; i++) {
    const tel = window.contas?.[i]?.estado?.tel;
    if (tel) garantirSnapshotRelatorio(i, tel);
  }
  relatorioTgEstado.timer = setInterval(() => {
    enviarRelatorioTelegram({ manual: false });
  }, intervaloMs);
}

window.reiniciarRelatorioTelegram = reiniciarRelatorioTelegram;
window.enviarRelatorioTelegramAgora = (opts = {}) => enviarRelatorioTelegram({ ...opts, manual: true });

function aoMotor(i, tipo, dados) {
  const conta = window.contas?.[i];
  if (!conta) return;

  if (tipo === 'status') {
    if (!conta.estado || conta.estado.conectado !== dados.conectado) {
      console.info(`[central] ${window.config?.contas?.[i]?.nome || `Conta ${i + 1}`}: ${dados.conectado ? 'conectada ao servidor' : 'sem conexão'}`);
    }
    if (dados.conectado && window.config?.sniper?.contas?.[i]?.ativo && !dados.ativo) {
      const agoraSync = Date.now();
      if (!conta._ultimoSyncSniper || agoraSync - conta._ultimoSyncSniper > 5000) {
        conta._ultimoSyncSniper = agoraSync;
        if (typeof window.enviarSniper === 'function') window.enviarSniper();
      }
    }
    const prevBuffs = conta.estado?.tel?.buffs;
    const prevAtivoNivel = Number(conta.estado?.tel?.ativo?.nivel) || 0;
    const prevNivelTr = Number(conta.estado?.tel?.nivel) || 0;
    conta.estado = { ...dados, recebidoEm: Date.now() };
    if (dados.conectado && dados.tel) {
      window.historicoRendimento?.registrar?.(i, dados.tel);
    }
    if (dados.conectado && dados.tel?.buffs) {
      window.central?.buffsLivesLeves?.(i, dados.tel.buffs);
    }
    if (dados.conectado && dados.tel) garantirSnapshotRelatorio(i, dados.tel);
    if (typeof window.aoAtualizarStatusFarmDrops === 'function') {
      window.aoAtualizarStatusFarmDrops(i, dados, prevNivelTr);
    }
    if (window._monitorSaudeFarm) {
      const capCfg = window.config?.captura?.contas?.[i] || {};
      const fdCfg = window.config?.farmDrops?.contas?.[i] || {};
      const alertas = window._monitorSaudeFarm.avaliar(i, dados, { ...capCfg, lancarBolas: fdCfg.lancarBolas });
      for (const al of alertas) {
        if (typeof window.adicionarLog === 'function') {
          window.adicionarLog(i, { nivel: 'aviso', msg: `🚨 [${al.titulo}] ${al.msg}` });
        }
        notificarTelegramEvento(i, 'alertaFarm', al);
      }
    }
    if (dados.torre?.escolha && typeof window.executarCicloRotinas === 'function') {
      window.executarCicloRotinas(i);
    }
    if (conta.info) {
      conta.info.textContent = dados.conectado
        ? `${window.fmt(dados.gold)} Coins · ${window.fmt(dados.gemas)} Gemas · ${window.fmt(dados.diamantes)} 💎` +
          (dados.ativo ? ` · ${dados.agendados} na fila` : '')
        : 'desconectado';
    }
    atualizarResumo();
    if (!window.janelaOculta && document.querySelector('#vista-dashboard')?.classList.contains('ativa')) {
      if (typeof window.pedirDashboard === 'function') window.pedirDashboard();
    }

    const novosBuffs = dados.tel?.buffs;
    const novoAtivoNivel = Number(dados.tel?.ativo?.nivel) || 0;
    const mudouBuffXp = Boolean(
      prevBuffs && novosBuffs && (
        (Number(novosBuffs.xpPk) || 0) !== (Number(prevBuffs.xpPk) || 0) ||
        (Number(novosBuffs.xpTr) || 0) !== (Number(prevBuffs.xpTr) || 0)
      )
    );
    const mudouNivelAtivo = novoAtivoNivel > 0 && novoAtivoNivel !== prevAtivoNivel;
    if ((mudouBuffXp || mudouNivelAtivo) && document.querySelector('#vista-hunts.ativa') && Number(document.querySelector('#hunts-conta')?.value) === i) {
      if (mudouNivelAtivo) {
        const dHunts = window.hunts?.dados?.[i];
        const pkAtivo = dHunts?.pokemons?.find((p) => p.ativo);
        if (pkAtivo && pkAtivo.nivel !== novoAtivoNivel) {
          const nivelAnt = Number(pkAtivo.nivel) || 0;
          if (novoAtivoNivel > nivelAnt && nivelAnt > 0 && pkAtivo.stats) {
            const fator = novoAtivoNivel / nivelAnt;
            for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) {
              if (Number(pkAtivo.stats[k]) > 0) pkAtivo.stats[k] = Math.round(pkAtivo.stats[k] * fator);
            }
            if (Number(pkAtivo.hpCombate) > 0) pkAtivo.hpCombate = Math.round(pkAtivo.hpCombate * fator);
            if (Number(pkAtivo.maxHp) > 0) pkAtivo.maxHp = Math.round(pkAtivo.maxHp * fator);
          }
          pkAtivo.nivel = novoAtivoNivel;
          const agora = Date.now();
          if (!conta._ultimoPedirHuntsNivel || agora - conta._ultimoPedirHuntsNivel > 5000) {
            conta._ultimoPedirHuntsNivel = agora;
            if (typeof window.pedirHunts === 'function') window.pedirHunts(i);
          }
        }
      }
      if (typeof window.desenharHunts === 'function') window.desenharHunts();
    } else if (document.querySelector('#vista-hunts.ativa') && !document.querySelector('#hunts-painel-sessao')?.hidden && Number(document.querySelector('#hunts-conta')?.value) === i) {
      if (typeof window.desenharSessaoAoVivoHunts === 'function') window.desenharSessaoAoVivoHunts(i);
    }
  } else if (tipo === 'captura') {
    if (dados.desligou && window.config?.captura?.contas?.[i]) {
      window.config.captura.contas[i] = { ...window.config.captura.contas[i], ativo: false };
      if (typeof window.salvar === 'function') window.salvar({ captura: window.config.captura });
      if (typeof window.desenharCaptura === 'function') window.desenharCaptura();
    }
  } else if (tipo === 'capturouPokemon') {
    notificarTelegramEvento(i, tipo, dados);
    const novaEspecie = typeof window.aoCapturarPokemonTopCatch === 'function' ? window.aoCapturarPokemonTopCatch(i, dados) : false;
    if (dados.shiny) {
      window.Sons?.tocarSom('shinyCapturado');
    } else if (novaEspecie) {
      window.Sons?.tocarSom('topCatch');
    } else {
      window.Sons?.tocarSom('captura');
    }
    if (document.querySelector('#vista-topcatch')?.classList.contains('ativa') && typeof window.desenharTopCatch === 'function') {
      window.desenharTopCatch();
    }
  } else if (tipo === 'colecaoAdicionada') {
    notificarTelegramEvento(i, tipo, dados);
  } else if (tipo === 'shinyVisto') {
    notificarTelegramEvento(i, tipo, dados);
    const contaNome = window.config?.contas?.[i]?.nome || `Conta ${i + 1}`;
    window.Sons?.tocarSom('shinyVisto');
    if (typeof window.adicionarLog === 'function') {
      window.adicionarLog(i, {
        nivel: 'shiny',
        msg: `✨ [Shiny] Um Pokémon Shiny (${dados.nome || 'selvagem'}) foi visto em campo!`
      });
    }
    if (typeof window.dispararNotificacao === 'function') {
      window.dispararNotificacao({
        titulo: `✨ Shiny Avistado! (${contaNome})`,
        corpo: `Conta: ${contaNome} avistou um Shiny (${dados.nome || 'selvagem'})!`,
        tag: `shiny_${Date.now()}`,
        focar: 'dashboard'
      });
    }
  } else if (tipo === 'dropRaro') {
    registrarDropNoRelatorio(i, dados?.nome || dados?.categoria || 'Item Raro', dados?.qtd || 1);
    notificarTelegramEvento(i, tipo, dados);
    const contaNome = window.config?.contas?.[i]?.nome || `Conta ${i + 1}`;
    window.Sons?.tocarSom('dropRaro');
    if (typeof window.adicionarLog === 'function') {
      window.adicionarLog(i, {
        nivel: 'drop',
        msg: `💎 [Drop Raro] ${dados.qtd || 1}× ${dados.nome || dados.categoria || 'Item Raro'} obtido!`
      });
    }
    if (typeof window.itemCasouComRegras === 'function' && window.itemCasouComRegras(dados.nome, dados.itemId, i)) {
      if (typeof window.dispararNotificacao === 'function') {
        window.dispararNotificacao({
          titulo: `💎 Drop Raro! (${contaNome})`,
          corpo: `Conta: ${contaNome} | Item: ${dados.nome || 'Item Raro'}`,
          tag: `drop_${Date.now()}`,
          focar: 'dashboard'
        });
      }
    }
  } else if (tipo === 'alerta') {
    if (dados.motivo === 'sem_bola') {
      window.Sons?.tocarSom('alertaSemBolas');
      if (typeof window.adicionarLog === 'function') {
        window.adicionarLog(i, {
          nivel: 'aviso',
          msg: `⚠️ [Captura] Pokébolas esgotadas! Captura pausada.`
        });
      }
    }
  } else if (tipo === 'controle') {
    conta.controle = dados;
    if ($('#vista-calculadora')?.classList.contains('ativa') && typeof window.desenharCalculadora === 'function') {
      window.desenharCalculadora();
    }
  } else if (tipo === 'acaoResultado') {
    const resolver = window.acoesJogoEmCurso?.get(dados.pedido);
    if (resolver) {
      window.acoesJogoEmCurso.delete(dados.pedido);
      resolver(dados);
    }
  } else if (tipo === 'sprite') {
    if (typeof window.receberSprite === 'function') window.receberSprite(conta, dados);
  } else if (tipo === 'itensNossos') {
    window.central?.salvarItensNossos?.(dados);
    if (window.catalogo) window.catalogo.nossos = dados;
  } else if (tipo === 'sugestao') {
    notificarTelegramEvento(i, tipo, dados);
    if (typeof window.receberSugestao === 'function') window.receberSugestao(i, dados);
  } else if (tipo === 'sorteio') {
    if (typeof window.registrarSorteio === 'function') window.registrarSorteio(i, dados);
  } else if (tipo === 'compra') {
    if (typeof window.guardarCompra === 'function') {
      window.guardarCompra({ ...dados, conta: i, origem: dados.origem || 'mercado', tipo: 'compra' });
    }
  } else if (tipo === 'historicoGlobal') {
    if (typeof window.receberHistoricoGlobal === 'function') window.receberHistoricoGlobal(i, dados);
  } else if (tipo === 'diaSazonal') {
    if (dados && dados.tipo) {
      window.diaSazonalAtual = dados;
      if (window.hunts?.dados) {
        window.hunts.dados.forEach((hd) => { if (hd) hd.diaSazonal = dados; });
      }
      if (typeof window.desenharHunts === 'function') {
        window.desenharHunts();
      }
    }
  } else if (tipo === 'levelup') {
    if (typeof window.aoLevelUp === 'function') window.aoLevelUp(i, dados);
  } else if (tipo === 'hunts') {
    if (typeof window.receberHunts === 'function') window.receberHunts(i, dados);
  } else if (tipo === 'huntMudou') {
    if (conta.estado) {
      conta.estado.huntSlug = dados.slug;
      if (dados.nome) conta.estado.hunt = dados.nome;
    }
    if (window.hunts?.dados?.[i]) window.hunts.dados[i].atualSlug = dados.slug;
    if (Number($('#hunts-conta')?.value) === i) {
      if (typeof window.desenharHunts === 'function') window.desenharHunts();
      if (typeof window.pedirHunts === 'function') window.pedirHunts();
    }
  } else if (tipo === 'precos') {
    if (typeof window.receberPrecos === 'function') window.receberPrecos(i, dados);
  } else if (tipo === 'diagnostico') {
    conta.diagnostico = dados;
    window.central?.salvarDebugTelemetria?.(window.contas.map((c) => c.diagnostico || null));
  } else if (tipo === 'mg') {
    if (typeof window.aoReceberMg === 'function') window.aoReceberMg(i, dados);
  } else if (tipo === 'minigame') {
    window.central?.salvarDebugMinigame?.({ conta: i, ...dados });
  } else if (tipo === 'lives') {
    if (typeof window.receberLives === 'function') window.receberLives(i, dados);
  } else if (tipo === 'pacoteMercadoEnviado') {
    window.central?.salvarDebugMercado?.({ conta: i, ...dados });
  } else if (tipo === 'vagasLoja') {
    if (!conta.mercado) conta.mercado = {};
    conta.mercado.vagasAtivas = Number(dados.ativas) || 0;
    conta.mercado.limiteVagas = Number(dados.limite) || 3;
    conta.mercado.anuncios = Array.isArray(dados.anuncios) ? dados.anuncios : [];
    if (typeof window.desenharDockContas === 'function') window.desenharDockContas();
    if (typeof window.desenharMeusAnuncios === 'function') window.desenharMeusAnuncios();
  } else if (tipo === 'ofertasItem') {
    if (typeof window.receberOfertasItem === 'function') window.receberOfertasItem(i, dados);
  } else if (tipo === 'log') {
    if (typeof window.adicionarLog === 'function') window.adicionarLog(i, dados);
    if (typeof window.notificarLogTelegramCompra === 'function') window.notificarLogTelegramCompra(i, dados);
    if (['disparo', 'comprado', 'recusado', 'agendado'].includes(dados.nivel)) {
      conta.ultimoSniper = dados;
      if (typeof window.pedirDashboard === 'function') window.pedirDashboard();
    }
  } else if (tipo === 'reivindicar') {
    const corte = Date.now() - 10 * 60_000;
    const mapaReivindicados = window.reivindicados || (window.reivindicados = new Map());
    for (const [id, r] of mapaReivindicados) if (r.em < corte) mapaReivindicados.delete(id);
    const dono = mapaReivindicados.get(dados.id);
    const permiteMultiplo = window.config?.sniper?.mesmoSorteio !== false;

    // Se mesmoSorteio estiver desligado e outra conta já pegou o anúncio, esta fica de fora
    if (!permiteMultiplo && dono && dono.conta !== i) {
      conta.webview?.send('central', { tipo: 'reivindicacao', id: dados.id, ok: false });
      return;
    }

    if (!dono) mapaReivindicados.set(dados.id, { conta: i, em: Date.now() });

    conta.webview?.send('central', { tipo: 'reivindicacao', id: dados.id, ok: true });

    // Compartilhamento em tempo real do anúncio com as outras contas
    if (dados.an && permiteMultiplo && Array.isArray(window.contas)) {
      window.contas.forEach((outra, idx) => {
        if (idx !== i && outra?.pronta && window.config?.sniper?.contas?.[idx]?.ativo) {
          outra.webview?.send('central', { tipo: 'avaliarAnuncio', anuncio: dados.an });
        }
      });
    }
  } else if (tipo === 'comprado') {
    if (window.config?.sniper?.contas?.[i]?.regras) {
      const regras = window.config.sniper.contas[i].regras.map((r) =>
        r.id === dados.regraId ? { ...r, compradas: (r.compradas || 0) + (dados.qtd || 1) } : r);
      if (typeof window.salvarConta === 'function') {
        window.salvarConta(i, { regras }).then(() => {
          if (typeof window.desenharRegras === 'function') window.desenharRegras();
          if (typeof window.enviarSniper === 'function') window.enviarSniper();
        });
      }
    }
    const ehPokemon = Boolean(dados.speciesId || dados.tipo === 'pokemon' || dados.alvo === 'pokemon');
    const deveNotificar = ehPokemon || (typeof window.itemCasouComRegras === 'function' && window.itemCasouComRegras(dados.nome, dados.itemId, i));
    if (deveNotificar) {
      window.Sons?.tocarSom('sniper');
      const contaNome = window.config?.contas?.[i]?.nome || `Conta ${i + 1}`;
      const desc = dados.nome || (ehPokemon ? 'Pokémon' : 'Item');
      if (typeof window.dispararNotificacao === 'function') {
        window.dispararNotificacao({
          titulo: `💰 Compra Realizada! (${contaNome})`,
          corpo: `Conta: ${contaNome} | Comprou ${desc} no mercado com sucesso!`,
          tag: `compra_${dados.id || Date.now()}`,
          focar: 'sniper'
        });
      }
    }
  }
}

function atualizarResumo() {
  const r = $('#resumo-contas');
  if (r && Array.isArray(window.contas)) {
    r.replaceChildren(...window.contas.map((c, i) =>
      el('span', {},
        el('span', { class: 'ponto' + (c.estado && c.estado.conectado ? ' on' : '') }),
        window.config?.contas?.[i]?.nome || `Conta ${i + 1}`
      )
    ));
  }
  if (typeof window.desenharDockContas === 'function') {
    window.desenharDockContas();
  }
}

// ------------------------------------------------------------------ 🚀 INICIALIZAÇÃO DA APLICAÇÃO

(async function iniciar() {
  try {
    if (window.central?.getConfig) {
      const cfg = (await window.central.getConfig()) || {};
      window.config = cfg;
      config = cfg;
      window.__pcConfig = cfg;
    }

    if (window.Sons && window.config?.som?.volume != null) {
      window.Sons.aplicarVolume(window.config.som.volume ?? 0.7);
    }
    if (typeof window.aplicarTemaInterface === 'function') {
      window.aplicarTemaInterface(window.config?.tema || 'nexo');
    }

    window.central?.onNotificacaoClicada?.(({ focar }) => {
      if (focar && typeof window.irPara === 'function') window.irPara(focar);
    });

    if (typeof window.Notification !== 'undefined' && window.Notification.permission === 'default') {
      window.Notification.requestPermission().catch(() => {});
    }

    if (typeof window.inicializarNavegacaoAbas === 'function') {
      window.inicializarNavegacaoAbas();
    }

    // Inicialização dos módulos do jogo
    if (typeof window.montarContas === 'function') window.montarContas();
    if (typeof window.desenharSom === 'function') window.desenharSom();
    if (typeof window.montarSniper === 'function') window.montarSniper();
    atualizarResumo();
    if (typeof window.enviarSniper === 'function') window.enviarSniper();
    if (typeof window.montarConfig === 'function') window.montarConfig();
    if (typeof window.montarEscala === 'function') window.montarEscala();
    if (typeof window.montarTema === 'function') window.montarTema();
    if (typeof window.montarConfigSom === 'function') window.montarConfigSom();
    if (typeof window.montarCaptura === 'function') window.montarCaptura();
    if (typeof window.montarTopCatch === 'function') window.montarTopCatch();
    if (typeof window.montarHunts === 'function') window.montarHunts();
    if (typeof window.montarLives === 'function') window.montarLives();
    if (typeof window.montarMercado === 'function') window.montarMercado();
    if (typeof window.montarMinigame === 'function') window.montarMinigame();
    if (typeof window.inicializarCalculadoraUI === 'function') window.inicializarCalculadoraUI();

    if (typeof window.carregarHistoricos === 'function') {
      await window.carregarHistoricos();
    }

    if (typeof window.desenharSorteios === 'function') window.desenharSorteios();
    if (typeof window.desenharRelatorioDiarioMercado === 'function') window.desenharRelatorioDiarioMercado();
    if (typeof window.desenharHistoricoGlobal === 'function') window.desenharHistoricoGlobal();

    if (typeof window.carregarCatalogo === 'function') {
      window.carregarCatalogo().then(() => {
        if (typeof window.desenharRegras === 'function') window.desenharRegras();
        if (typeof window.enviarCatalogoWebviews === 'function') window.enviarCatalogoWebviews();
      });
    }

    if (typeof window.desenharDashboard === 'function') {
      window.desenharDashboard();
      setInterval(() => {
        if (typeof window.atualizarRelogioDashboard === 'function') window.atualizarRelogioDashboard();
      }, 1000);
    }

    if (typeof window.mostrarNovidades === 'function') window.mostrarNovidades();
    if (window.FarmAlerts && !window._monitorSaudeFarm) {
      window._monitorSaudeFarm = window.FarmAlerts.criarMonitorSaudeFarm();
    }

    const atualizarVisibilidade = (visivel) => {
      window.janelaOculta = !visivel;
      document.body.classList.toggle('janela-oculta', window.janelaOculta);
      if (visivel) {
        if (document.querySelector('#vista-dashboard')?.classList.contains('ativa') && typeof window.desenharDashboard === 'function') {
          window.desenharDashboard();
        }
        if (document.querySelector('#vista-captura')?.classList.contains('ativa') && typeof window.desenharCaptura === 'function') {
          window.desenharCaptura(true);
        }
      }
    };
    window.janelaOculta = Boolean(document.hidden);
    document.addEventListener('visibilitychange', () => atualizarVisibilidade(!document.hidden));
    window.addEventListener('focus', () => {
      if (!document.hidden && window.janelaOculta) atualizarVisibilidade(true);
    });
    window.central?.onVisibilidadeJanela?.((visivel) => atualizarVisibilidade(Boolean(visivel)));

    reiniciarRelatorioTelegram();

    window.central?.onAcaoTelegramSniper?.((acao) => {
      if (!acao || !acao.offerId) return;
      if (typeof window.resolverSugestaoTelegram === 'function') {
        window.resolverSugestaoTelegram(acao.offerId, Boolean(acao.aprovar));
      }
    });

    // Botões de controle da janela (minimizar, maximizar, fechar)
    for (const b of document.querySelectorAll('.janela-botoes button')) {
      b.addEventListener('click', () => window.central?.janela?.(b.dataset.janela));
    }

    window.central?.onJanela?.(({ maximizada }) => {
      document.body.classList.toggle('maximizada', maximizada);
    });

    if (typeof window.montarAlcas === 'function') window.montarAlcas();

    // Sistema de Atualização Automática
    const mostrarAtualizacao = (a) => {
      const b = $('#atualizacao');
      if (!b) return;
      const v = a.versao ? ` ${a.versao}` : '';
      const noTopo = a.estado === 'baixando' || a.estado === 'pronta';
      b.hidden = !noTopo;
      b.classList.toggle('pronta', a.estado === 'pronta');
      b.textContent = a.estado === 'pronta' ? `Reiniciar e atualizar para a${v}` : `Baixando atualização${v} · ${a.pct || 0}%`;
      b.disabled = a.estado !== 'pronta';

      const textos = {
        procurando: 'Procurando…',
        atualizado: 'Você está na versão mais recente.',
        baixando: `Baixando a${v}: ${a.pct || 0}%`,
        pronta: `A${v} está pronta: clique em "Reiniciar e atualizar" no topo.`,
        erro: a.erro || 'Não deu para procurar agora.',
        dev: 'Só o app instalado se atualiza (este está rodando pelo código).'
      };

      const estadoEl = $('#estado-atualizacao');
      if (estadoEl) {
        estadoEl.textContent = textos[a.estado] || '';
        estadoEl.className = 'nota' + (a.estado === 'erro' ? ' erro' : a.estado === 'atualizado' || a.estado === 'pronta' ? ' ok' : '');
      }

      const btnChecar = $('#checar-atualizacao');
      if (btnChecar) {
        btnChecar.disabled = a.estado === 'procurando' || a.estado === 'baixando';
      }
    };

    window.central?.onAtualizacao?.(mostrarAtualizacao);

    $('#atualizacao')?.addEventListener('click', () => window.central?.instalarAtualizacao?.());
    $('#checar-atualizacao')?.addEventListener('click', async () => {
      if (window.central?.checarAtualizacao) {
        mostrarAtualizacao(await window.central.checarAtualizacao());
      }
    });

    if (window.central?.infoAtualizacao) {
      window.central.infoAtualizacao().then((a) => {
        window.versaoApp = a.versao || '';
        const versaoEl = $('#versao-app');
        if (versaoEl) versaoEl.textContent = a.versao;
        if (a.estado !== 'parado') mostrarAtualizacao(a);
      });
    }

    if (window.central?.totalDownloads) {
      window.central.totalDownloads().then((d) => {
        if (!d || !(d.total > 0)) return;
        const downEl = $('#downloads-app');
        if (downEl) {
          downEl.textContent = `${window.fmt(d.total)} downloads no GitHub`;
          downEl.hidden = false;
        }
      }).catch(() => {});
    }

    $('.topo')?.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, select, input')) return;
      window.central?.janela?.('maximizar');
    });

  } catch (err) {
    console.error('[iniciar] Erro fatal durante a inicialização:', err);
  }
})();

// Exportações para window
window.aoMotor = aoMotor;
window.atualizarResumo = atualizarResumo;
