// ------------------------------------------------------------------ 🎮 NEXO Minigame: Reconhecimento e Palpites Automáticos
// Integração visual e lógica com o solver do minigame diário.

const minigame = {
  k: null,
  tipo: '',
  estagio: 0,
  vista: {},
  fases: null,
  timerInterval: null,
  segundosRestantes: 0,
  candidatos: [],
  visualMatch: null,
  respostaConfirmada: null,
  ultimaResposta: null,
  ultimoAcertos: 0,
  contas: [
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null },
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null },
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null },
    { acertou: false, palpitou: false, ultimoPalpite: '', pts: 0, totalHoje: 0, posicao: null, diamantes: null, posicaoRodada: null }
  ],
  feed: [],
  disparosAgendados: []
};

const normalizarNomeMg = (s) => (window.MinigameSolver?.normalizarNome ? window.MinigameSolver.normalizarNome(s) : String(s || '').toLowerCase().trim());

function aoReceberMg(i, m) {
  if (!m || !m.op) return;
  if (!config?.minigame?.ativo && !$('#vista-minigame')?.classList.contains('ativa')) return;

  if (m.op === 'rodada') {
    minigame.k = m.k;
    minigame.tipo = m.tipo;
    minigame.estagio = m.estagio || 1;
    minigame.vista = m.vista || {};
    minigame.fases = m.fases || null;
    minigame.visualMatch = null;
    minigame.respostaConfirmada = null;
    minigame.contas.forEach((c) => {
      c.acertou = false;
      c.palpitou = false;
      c.ultimoPalpite = '';
      c.posicaoRodada = null;
    });
    limparDisparosMinigame();
    iniciarTimerMinigame();
    atualizarCandidatosMinigame();
    agendarPalpitesAutomaticos();
    desenharMinigame();
    tentarResolucaoVisualMinigame();
  } else if (m.op === 'estado') {
    if (m.k) minigame.k = m.k;
    if (m.tipo) minigame.tipo = m.tipo;
    if (m.estagio) minigame.estagio = m.estagio;
    if (m.vista) minigame.vista = { ...minigame.vista, ...m.vista };
    if (m.fases) minigame.fases = m.fases;
    if (m.eu) {
      if (typeof m.eu.total === 'number') minigame.contas[i].totalHoje = m.eu.total;
      if (typeof m.eu.posicao === 'number') minigame.contas[i].posicao = m.eu.posicao;
      if (m.eu.premio && typeof m.eu.premio.diamantes === 'number') {
        minigame.contas[i].diamantes = m.eu.premio.diamantes;
      }
      if (m.eu.acertou) {
        if (!minigame.contas[i].acertou) window.Sons?.tocarSom('minigame');
        minigame.contas[i].acertou = true;
        minigame.contas[i].pts = m.eu.pts || 0;
      }
    }
    iniciarTimerMinigame();
    desenharMinigame();
    desenharMinigameContas();
  } else if (m.op === 'fase') {
    minigame.k = m.k;
    minigame.estagio = m.estagio;
    minigame.vista = { ...minigame.vista, ...(m.vista || {}) };
    minigame.contas.forEach((c) => { if (!c.acertou) c.palpitou = false; });
    limparDisparosMinigame();
    iniciarTimerMinigame();
    atualizarCandidatosMinigame();
    agendarPalpitesAutomaticos();
    desenharMinigame();
    tentarResolucaoVisualMinigame();
  } else if (m.op === 'feed') {
    if (Array.isArray(m.l)) {
      m.l.forEach((linha) => {
        if (linha && linha[1] && linha[2]) {
          adicionarLinhaFeedMg(`${linha[1]}: "${linha[2]}"`);
        }
      });
    }
    if (Array.isArray(m.a)) {
      m.a.forEach(([nick, est]) => {
        adicionarLinhaFeedMg(`🌟 ${nick} acertou no estágio ${est}!`, 'acerto');
        contas.forEach((c, idx) => {
          const meuNick = (c.estado?.nick || config?.contas?.[idx]?.nome || '').toLowerCase();
          if (meuNick && String(nick).toLowerCase() === meuNick) {
            minigame.contas[idx].acertou = true;
          }
        });
      });
    }
    desenharMinigameContas();
  } else if (m.op === 'acerto') {
    minigame.contas[i].acertou = true;
    minigame.contas[i].pts = m.pts || 0;
    if (typeof m.total === 'number') minigame.contas[i].totalHoje = m.total;
    if (typeof m.posicao === 'number') minigame.contas[i].posicaoRodada = m.posicao;
    const posTexto = m.posicao ? ` (${m.posicao}º na sala)` : '';
    adicionarLinhaFeedMg(`🎉 ${config?.contas?.[i]?.nome || `Conta ${i + 1}`} acertou! (+${m.pts || 0} pts${posTexto})`, 'acerto');

    const palpiteVencedor = minigame.contas[i].ultimoPalpite;
    if (palpiteVencedor && especies && Array.isArray(especies.lista)) {
      const poke = especies.lista.find((p) => normalizarNomeMg(p.nome) === normalizarNomeMg(palpiteVencedor));
      if (poke) {
        const primeiraConfirmacao = !minigame.respostaConfirmada || minigame.respostaConfirmada.k !== minigame.k;
        minigame.respostaConfirmada = { k: minigame.k, nome: poke.nome, poke };
        minigame.candidatos = [poke];

        if (primeiraConfirmacao) {
          adicionarLinhaFeedMg(`🎯 [Resposta Confirmada] ${poke.nome}! Replicando para as outras contas…`, 'sistema');
        }

        limparDisparosMinigame();
        agendarPalpitesAutomaticos();
      }
    }

    desenharMinigameContas();
    desenharMinigame();
  } else if (m.op === 'revela') {
    minigame.estagio = 5;
    minigame.respostaConfirmada = null;
    limparDisparosMinigame();
    const resp = m.resposta;
    if (resp) {
      minigame.ultimaResposta = resp;
      minigame.ultimoAcertos = m.acertaram || 0;
      adicionarLinhaFeedMg(`🏆 Fim da Rodada #${m.k}! Resposta: ${resp.nome} (#${resp.dex || resp.pokeId}) - ${m.acertaram || 0} acertaram.`, 'revela');
    }
    if (m.eu) {
      if (m.eu.acertou) minigame.contas[i].acertou = true;
      if (typeof m.eu.pts === 'number') minigame.contas[i].pts = m.eu.pts;
    }
    iniciarTimerMinigame();
    desenharMinigame();
    desenharMinigameContas();
  } else if (m.op === 'hoje') {
    if (typeof m.total === 'number') minigame.contas[i].totalHoje = m.total;
    if (typeof m.posicao === 'number') minigame.contas[i].posicao = m.posicao;
    if (m.premio && typeof m.premio.diamantes === 'number') {
      minigame.contas[i].diamantes = m.premio.diamantes;
    }
    desenharMinigameContas();
  }
}

function atualizarCandidatosMinigame() {
  if (!especies || !especies.lista || !especies.lista.length) return;

  if (minigame.respostaConfirmada && minigame.respostaConfirmada.k === minigame.k && minigame.respostaConfirmada.poke) {
    minigame.candidatos = [minigame.respostaConfirmada.poke];
    return;
  }

  if (minigame.visualMatch && minigame.visualMatch.k === minigame.k && minigame.visualMatch.confianca >= 0.85) {
    const poke = especies.lista.find((p) => p.id === minigame.visualMatch.topId);
    if (poke) {
      minigame.candidatos = [poke];
      return;
    }
  }

  minigame.candidatos = window.MinigameSolver ? window.MinigameSolver.resolverCandidatos(minigame.vista, especies.lista) : [];
}

async function tentarResolucaoVisualMinigame() {
  if (!minigame.k || !minigame.vista || !minigame.vista.img) return;
  if (!['sombra', 'zoom'].includes(minigame.tipo)) return;
  if (minigame.estagio < 1 || minigame.estagio > 4) return;

  if (minigame.visualMatch && minigame.visualMatch.k === minigame.k && minigame.visualMatch.confianca >= 0.95) return;

  const kAtual = minigame.k;
  const estAtual = minigame.estagio;
  const tipoAtual = minigame.tipo;
  const imgAtual = minigame.vista.img;

  const pistasIds = (minigame.candidatos || []).map((c) => c.id).filter(Boolean);

  try {
    const res = await window.central.resolverMinigameVisual({
      tipo: tipoAtual,
      img: imgAtual,
      candidatosIds: pistasIds.length > 0 && pistasIds.length < 500 ? pistasIds : null
    });

    if (!res || !res.ok || minigame.k !== kAtual) return;

    if (res.topId && especies && Array.isArray(especies.lista)) {
      const poke = especies.lista.find((p) => p.id === res.topId);
      if (poke) {
        minigame.visualMatch = {
          k: kAtual,
          estagio: estAtual,
          topId: res.topId,
          nome: poke.nome,
          confianca: res.confianca,
          tipo: tipoAtual
        };

        if (res.confianca >= 0.85) {
          const confPct = Math.round(res.confianca * 100);
          adicionarLinhaFeedMg(`🔍 [Visual] ${tipoAtual === 'sombra' ? 'Silhueta' : 'Recorte'} identificado: ${poke.nome} (${confPct}% certeza no estágio ${estAtual})!`, 'sistema');

          const segundo = res.matches && res.matches[1];
          const segundoPoke = segundo && segundo.score >= 0.85 && (res.confianca - segundo.score) <= 0.03
            ? especies.lista.find((p) => p.id === segundo.id)
            : null;

          if (segundoPoke && config?.minigame?.dividirDuasOpcoes) {
            minigame.candidatos = [poke, segundoPoke];
          } else {
            minigame.candidatos = [poke];
          }

          desenharMinigame();
          agendarPalpitesAutomaticos();
        }
      }
    }
  } catch (err) {
    console.error('Erro na resolução visual do minigame:', err);
  }
}

function limparDisparosMinigame() {
  minigame.disparosAgendados.forEach(clearTimeout);
  minigame.disparosAgendados = [];
}

function agendarPalpitesAutomaticos() {
  if (!config?.minigame?.ativo) return;
  if (!minigame.k || minigame.estagio < 1 || minigame.estagio > 4) return;
  if (!minigame.candidatos || minigame.candidatos.length === 0) return;

  const cands = minigame.candidatos;
  const temRespostaCerta = Boolean(minigame.respostaConfirmada && minigame.respostaConfirmada.k === minigame.k);
  const dividir = !temRespostaCerta && config.minigame.dividirDuasOpcoes && cands.length === 2;
  if (cands.length > 1 && !dividir) return;

  const alvoA = cands[0]?.nome;
  const alvoB = (dividir && cands[1]?.nome) ? cands[1].nome : alvoA;

  let ordem = 0;
  [0, 1, 2, 3].forEach((idx) => {
    if (!config.minigame.contas[idx]) return;
    const c = minigame.contas[idx];
    if (c.acertou || c.palpitou) return;
    if (!contas[idx] || !contas[idx].pronta) return;

    const palpite = (dividir && ordem % 2 === 1) ? alvoB : alvoA;

    let delay = 0;
    if (temRespostaCerta) {
      delay = ordem * 500 + Math.floor(Math.random() * 250) + 250;
    } else if (config.minigame.delayAleatorio) {
      delay = ordem * 1100 + Math.floor(Math.random() * 500) + 700;
    } else {
      delay = ordem * 300 + 400;
    }

    ordem++;

    const t = setTimeout(() => {
      if (minigame.contas[idx].acertou) return;
      enviarPalpiteMinigame(idx, minigame.k, palpite);
    }, delay);

    minigame.disparosAgendados.push(t);
  });
}

function enviarPalpiteMinigame(i, k, texto) {
  if (!contas[i] || !contas[i].webview || !contas[i].pronta) return;
  if (minigame.contas[i].acertou) return;
  minigame.contas[i].palpitou = true;
  minigame.contas[i].ultimoPalpite = texto;
  contas[i].webview.send('central', { tipo: 'minigamePalpite', k, texto });
  adicionarLinhaFeedMg(`[${config?.contas?.[i]?.nome || `Conta ${i + 1}`}] Palpite: "${texto}"`);
  desenharMinigameContas();
}

function garantirEntradaMinigame() {
  if (!config?.minigame?.ativo) return;
  contas.forEach((c, idx) => {
    if (config.minigame.contas[idx] && c.pronta && c.webview) {
      c.webview.send('central', { tipo: 'minigameEntrar', idioma: 'pt' });
    }
  });
}

function iniciarTimerMinigame() {
  if (minigame.timerInterval) clearInterval(minigame.timerInterval);

  const tick = () => {
    const agora = Date.now();
    let tempoRestante = 20;
    let duracaoTotal = 20;
    let modoIntervalo = false;

    if (minigame.fases && Number.isFinite(minigame.fases.inicio)) {
      const { estagios, palpitesAte, fim } = minigame.fases;
      if (minigame.estagio >= 1 && minigame.estagio <= 4) {
        const ate = minigame.estagio < 4 ? estagios[minigame.estagio] : palpitesAte;
        const de = estagios[minigame.estagio - 1] || agora;
        tempoRestante = Math.max(0, Math.ceil((ate - agora) / 1000));
        duracaoTotal = Math.max(1, Math.round((ate - de) / 1000));
      } else {
        modoIntervalo = true;
        tempoRestante = Math.max(0, Math.ceil((fim - agora) / 1000));
        duracaoTotal = Math.max(1, Math.round((fim - (palpitesAte || (fim - 40000))) / 1000));
      }
    } else {
      if (minigame.segundosRestantes > 0) {
        minigame.segundosRestantes--;
        tempoRestante = minigame.segundosRestantes;
      } else {
        tempoRestante = 0;
      }
    }

    minigame.segundosRestantes = tempoRestante;

    const elTimer = $('#mg-timer');
    const elBarra = $('#mg-barra');
    const elContadorInt = $('#mg-intervalo-contador');
    const elSubInt = $('#mg-intervalo-sub');

    if (elTimer) {
      elTimer.textContent = `${tempoRestante}s`;
      elTimer.classList.toggle('urgente', tempoRestante <= 5 && !modoIntervalo);
    }

    if (elContadorInt) {
      elContadorInt.textContent = `${tempoRestante}s`;
    }

    if (elSubInt) {
      if (tempoRestante > 0) {
        elSubInt.textContent = `A próxima rodada começará automaticamente em ${tempoRestante} segundos.`;
      } else {
        elSubInt.textContent = 'Iniciando nova rodada a qualquer momento…';
      }
    }

    if (elBarra) {
      const pct = Math.max(0, Math.min(100, (tempoRestante / duracaoTotal) * 100));
      elBarra.style.width = `${pct}%`;
    }

    if (tempoRestante <= 0 && !minigame.fases) {
      clearInterval(minigame.timerInterval);
    }
  };

  tick();
  minigame.timerInterval = setInterval(tick, 1000);
}

function adicionarLinhaFeedMg(texto, classe = '') {
  minigame.feed.unshift({ hora: new Date().toLocaleTimeString('pt-BR'), texto, classe });
  if (minigame.feed.length > 80) minigame.feed.pop();
  desenharMinigameFeed();
}

function desenharMinigameFeed() {
  if (!$('#vista-minigame')?.classList.contains('ativa')) return;
  const elFeed = $('#mg-feed-sala');
  if (!elFeed) return;
  elFeed.replaceChildren(...minigame.feed.map((f) =>
    el('div', { class: 'mg-feed-linha' + (f.classe ? ` ${f.classe}` : '') },
      el('span', { style: 'color: var(--suave);' }, f.hora),
      el('span', {}, f.texto)
    )
  ));
}

function desenharMinigameContas() {
  if (!$('#vista-minigame')?.classList.contains('ativa')) return;
  const grid = $('#mg-contas-grid');
  if (!grid) return;

  grid.replaceChildren(...[0, 1, 2, 3].map((idx) => {
    const c = minigame.contas[idx];
    const nomeConta = config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
    const ativa = Boolean(config?.minigame?.contas?.[idx]);

    let statusTexto = '⏳ Aguardando…';
    let classeExtra = '';
    if (!ativa) {
      statusTexto = '⏸️ Pausada no minigame';
    } else if (c.acertou) {
      const posSala = c.posicaoRodada ? ` em ${c.posicaoRodada}º na sala` : '';
      statusTexto = `✅ Acertou${posSala}! (+${c.pts || 0} pts)`;
      classeExtra = ' acertou';
    } else if (c.palpitou) {
      statusTexto = `📤 Palpitou: "${c.ultimoPalpite}"`;
      classeExtra = ' palpitou';
    }

    const chk = el('input', {
      type: 'checkbox',
      checked: ativa,
      onchange: async (e) => {
        config.minigame.contas[idx] = e.target.checked;
        await salvar({ minigame: config.minigame });
        if (e.target.checked) garantirEntradaMinigame();
      }
    });

    let elPosicao = null;
    if (typeof c.posicao === 'number' && c.posicao > 0) {
      const pos = c.posicao;
      let badgeTexto = `#${pos}º`;
      let badgeClasse = 'mg-conta-posicao';

      if (pos === 1) {
        badgeTexto = `🥇 #1º (${c.diamantes || 10} 💎)`;
        badgeClasse += ' top3';
      } else if (pos === 2) {
        badgeTexto = `🥈 #2º (${c.diamantes || 5} 💎)`;
        badgeClasse += ' top3';
      } else if (pos === 3) {
        badgeTexto = `🥉 #3º (${c.diamantes || 1} 💎)`;
        badgeClasse += ' top3';
      } else if (pos <= 50) {
        const dia = c.diamantes ? ` (${c.diamantes} 💎)` : ' (1 💎)';
        badgeTexto = `🏅 #${pos}º${dia}`;
        badgeClasse += ' top50';
      } else {
        badgeTexto = `#${pos}º`;
      }

      elPosicao = el('span', {
        class: badgeClasse,
        title: `Posição #${pos} no Ranking Geral do Dia (Top 50 ganha Diamantes à meia-noite)`
      }, badgeTexto);
    } else {
      elPosicao = el('span', { class: 'mg-conta-posicao sem-rank', title: 'Sem posição no placar do dia ainda' }, '—');
    }

    return el('div', { class: 'mg-conta-card' + classeExtra },
      el('div', { class: 'mg-conta-topo' },
        el('label', { style: 'display: flex; align-items: center; gap: 8px; cursor: pointer;' },
          chk,
          el('span', { class: 'mg-conta-nome' }, nomeConta)
        ),
        el('div', { class: 'mg-conta-meta' },
          elPosicao,
          el('span', { class: 'mg-conta-pts-dia' }, `${c.totalHoje || 0} pts`)
        )
      ),
      el('span', { class: 'mg-conta-status' }, statusTexto)
    );
  }));
}

function desenharMinigame() {
  if (!$('#vista-minigame')?.classList.contains('ativa')) return;
  const elNum = $('#mg-rodada-num');
  if (elNum) elNum.textContent = minigame.k ? `#${minigame.k}` : '#----';

  const emIntervalo = minigame.estagio === 5 || minigame.tipo === 'intervalo' || !minigame.tipo;
  const tipoEfetivo = emIntervalo ? 'intervalo' : minigame.tipo;

  const MODOS = {
    sombra: {
      titulo: 'Sombra Misteriosa',
      tag: 'MODO SILHUETA (100% VISUAL)',
      desc: 'Descubra o Pokémon pela silhueta escura. O reconhecedor visual analisa no Estágio 1!',
      icone: '👤',
      classe: 'sombra'
    },
    zoom: {
      titulo: 'Zoom Misterioso',
      tag: 'MODO RECORTE ZOOM (VISUAL)',
      desc: 'Descubra o Pokémon pelo recorte aproximado do desenho colorido.',
      icone: '🔍',
      classe: 'zoom'
    },
    dex: {
      titulo: 'Pokédex Detetive',
      tag: 'MODO DETETIVE (PISTAS)',
      desc: 'Descubra o Pokémon pelas pistas de tipos, região, estatísticas e letras.',
      icone: '🕵️',
      classe: 'dex'
    },
    intervalo: {
      titulo: 'Aguardando Próxima Rodada…',
      tag: 'AGUARDANDO RODADA',
      desc: 'A rodada anterior terminou. A próxima começará automaticamente em instantes.',
      icone: '⏳',
      classe: 'intervalo'
    }
  };

  const modoCfg = MODOS[tipoEfetivo] || MODOS.intervalo;

  const banner = $('#mg-modo-banner');
  if (banner) {
    banner.classList.remove('sombra', 'zoom', 'dex', 'intervalo');
    banner.classList.add(modoCfg.classe);
  }
  const elIcone = $('#mg-modo-icone');
  if (elIcone) elIcone.textContent = modoCfg.icone;
  const elTag = $('#mg-modo-tag');
  if (elTag) elTag.textContent = modoCfg.tag;
  const elTitulo = $('#mg-modo-titulo');
  if (elTitulo) elTitulo.textContent = modoCfg.titulo;
  const elDesc = $('#mg-modo-desc');
  if (elDesc) elDesc.textContent = modoCfg.desc;

  for (let s = 1; s <= 5; s++) {
    const elStep = $(`#mg-step-${s}`);
    const elLinha = $(`#mg-step-linha-${s}`);
    if (elStep) {
      elStep.classList.remove('ativo', 'passado');
      if (minigame.estagio === s) elStep.classList.add('ativo');
      else if (minigame.estagio > s) elStep.classList.add('passado');
    }
    if (elLinha) {
      elLinha.classList.toggle('concluida', minigame.estagio > s);
    }
  }

  const elCardInt = $('#mg-card-intervalo');
  if (elCardInt) {
    elCardInt.hidden = !emIntervalo;
  }
  const elRevAnt = $('#mg-revelado-anterior');
  if (elRevAnt) {
    if (emIntervalo && minigame.ultimaResposta) {
      elRevAnt.hidden = false;
      const elAntNome = $('#mg-ant-nome');
      const elAntDet = $('#mg-ant-detalhes');
      const elAntTag = $('#mg-ant-resultado-tag');
      const elAntSprite = $('#mg-ant-sprite');

      if (elAntNome) elAntNome.textContent = minigame.ultimaResposta.nome;
      if (elAntDet) elAntDet.textContent = `#${minigame.ultimaResposta.dex || minigame.ultimaResposta.pokeId} · ${minigame.ultimoAcertos || 0} acertaram na sala`;

      const algumaAcertou = minigame.contas.some((c) => c.acertou);
      if (elAntTag) {
        elAntTag.textContent = algumaAcertou ? '✓ Você acertou!' : 'Não pontuou';
        elAntTag.style.borderColor = algumaAcertou ? '#48bb78' : '#718096';
        elAntTag.style.color = algumaAcertou ? '#68d391' : '#a0aec0';
      }

      if (elAntSprite && minigame.ultimaResposta.pokeId && especies?.sprites) {
        const urlSprite = especies.sprites.get(minigame.ultimaResposta.pokeId);
        if (urlSprite) {
          elAntSprite.innerHTML = `<img src="${urlSprite}" alt="" style="width: 32px; height: 32px; image-rendering: pixelated;">`;
        }
      }
    } else {
      elRevAnt.hidden = true;
    }
  }

  const elPalcoTitulo = $('#mg-palco-titulo');
  if (elPalcoTitulo) {
    if (minigame.tipo === 'sombra') elPalcoTitulo.textContent = 'Silhueta Misteriosa';
    else if (minigame.tipo === 'zoom') elPalcoTitulo.textContent = 'Recorte Zoom do Desenho';
    else if (minigame.tipo === 'dex') elPalcoTitulo.textContent = 'Modo Detetive (Pistas Pokédex)';
    else elPalcoTitulo.textContent = 'Palco do Desafio';
  }

  const elImg = $('#mg-img-vista');
  const elPh = $('#mg-img-placeholder');
  if (elImg && elPh) {
    if (minigame.vista && minigame.vista.img && !emIntervalo) {
      elPh.hidden = true;
      elImg.hidden = false;
      elImg.src = minigame.vista.img.startsWith('data:') ? minigame.vista.img : `https://pokeidle.io${minigame.vista.img}`;
    } else {
      elPh.hidden = false;
      elImg.hidden = true;
      if (minigame.tipo === 'dex') {
        elPh.innerHTML = '<span class="mg-placeholder-ico">🕵️</span><span>Modo Detetive: Sem imagem.<br>Analise as pistas ao lado!</span>';
      } else if (emIntervalo) {
        elPh.innerHTML = '<span class="mg-placeholder-ico">⏳</span><span>Aguardando início da próxima rodada…</span>';
      } else {
        elPh.innerHTML = '<span class="mg-placeholder-ico">🎮</span><span>Aguardando imagem…</span>';
      }
    }
  }

  const elRegiao = $('#mg-pista-regiao');
  if (elRegiao) elRegiao.textContent = minigame.vista.regiao ? minigame.vista.regiao.toUpperCase() : '—';

  const elTipos = $('#mg-pista-tipos');
  if (elTipos) {
    const tiposCores = window.MinigameSolver ? window.MinigameSolver.TIPOS_CORES : {};
    if (Array.isArray(minigame.vista.tipos) && minigame.vista.tipos.length) {
      elTipos.replaceChildren(...minigame.vista.tipos.map((t) =>
        el('span', { class: 'mg-tipo-chip', style: `background: ${tiposCores[t.toUpperCase()] || '#555'}` }, t.toUpperCase())
      ));
    } else {
      elTipos.replaceChildren(el('span', {}, '—'));
    }
  }

  const elLetras = $('#mg-pista-letras');
  if (elLetras) {
    if (minigame.vista.letra && minigame.vista.tamanho) {
      elLetras.textContent = window.MinigameSolver ? window.MinigameSolver.formatarPadrao(minigame.vista.letra, minigame.vista.tamanho) : `${minigame.vista.letra} (${minigame.vista.tamanho} letras)`;
    } else {
      elLetras.textContent = '—';
    }
  }

  const elVisual = $('#mg-pista-visual');
  if (elVisual) {
    if (minigame.visualMatch && minigame.visualMatch.k === minigame.k) {
      const conf = Math.round(minigame.visualMatch.confianca * 100);
      elVisual.textContent = `${minigame.visualMatch.nome} (${conf}% certeza)`;
    } else if (['sombra', 'zoom'].includes(minigame.tipo) && minigame.vista?.img && !emIntervalo) {
      elVisual.textContent = 'Analisando visualmente…';
    } else {
      elVisual.textContent = '—';
    }
  }

  const elCount = $('#mg-candidatos-count');
  if (elCount) elCount.textContent = String(minigame.candidatos.length);

  const elDestaque = $('#mg-destaque-certeiro');
  if (elDestaque) {
    if (minigame.candidatos.length === 1 && !emIntervalo) {
      const top = minigame.candidatos[0];
      elDestaque.hidden = false;
      $('#mg-certeiro-nome').textContent = top.nome;
      $('#mg-certeiro-detalhes').textContent = `#${top.id} · ${(top.tipos || []).join('/')} · ${top.raridade || ''}`;
      $('#mg-enviar-certeiro').onclick = () => {
        [0, 1, 2, 3].forEach((idx) => enviarPalpiteMinigame(idx, minigame.k, top.nome));
      };
    } else {
      elDestaque.hidden = true;
    }
  }

  const elLista = $('#mg-lista-candidatos');
  if (elLista) {
    if (emIntervalo) {
      elLista.replaceChildren(el('p', { class: 'nota' }, 'Rodada finalizada. Aguardando o início da próxima…'));
    } else if (minigame.candidatos.length === 0) {
      elLista.replaceChildren(el('p', { class: 'nota' }, 'Aguardando pistas para filtrar Pokémon…'));
    } else {
      const items = minigame.candidatos.slice(0, 30).map((pk) => {
        return el('div', { class: 'mg-candidato-item' },
          el('div', { class: 'mg-candidato-info' },
            el('span', { class: 'mg-candidato-id' }, `#${pk.id}`),
            el('b', {}, pk.nome),
            el('small', { style: 'color: var(--suave); margin-left: 6px;' }, (pk.tipos || []).join('/'))
          ),
          el('button', {
            class: 'discreto mg-candidato-palpitar',
            onclick: () => {
              [0, 1, 2, 3].forEach((idx) => enviarPalpiteMinigame(idx, minigame.k, pk.nome));
            }
          }, 'Palpitar')
        );
      });
      if (minigame.candidatos.length > 30) {
        items.push(el('p', { class: 'nota', style: 'text-align: center; margin-top: 6px;' }, `+ ${minigame.candidatos.length - 30} outros candidatos possíveis…`));
      }
      elLista.replaceChildren(...items);
    }
  }

  desenharMinigameContas();
}

function atualizarSeloMinigame() {
  const selo = $('#selo-minigame');
  if (!selo) return;
  const on = Boolean(config?.minigame?.ativo);
  selo.textContent = on ? 'on' : 'off';
  selo.classList.toggle('on', on);
}

let timerEntradaMinigame = null;
function atualizarLoopEntradaMinigame() {
  if (timerEntradaMinigame) { clearInterval(timerEntradaMinigame); timerEntradaMinigame = null; }
  if (config?.minigame?.ativo) {
    garantirEntradaMinigame();
    timerEntradaMinigame = setInterval(garantirEntradaMinigame, 30_000);
  }
}

function montarMinigame() {
  const mgCfg = config?.minigame || { ativo: false, contas: [true, true, true, true], delayAleatorio: true, dividirDuasOpcoes: true };
  if (!config) config = {};
  config.minigame = mgCfg;

  const chkAtivo = $('#mg-ativo');
  if (chkAtivo) {
    chkAtivo.checked = Boolean(mgCfg.ativo);
    chkAtivo.addEventListener('change', async (e) => {
      config.minigame.ativo = e.target.checked;
      await salvar({ minigame: config.minigame });
      atualizarSeloMinigame();
      atualizarLoopEntradaMinigame();
      if (e.target.checked) {
        agendarPalpitesAutomaticos();
      }
    });
  }

  const chkDelay = $('#mg-delay');
  if (chkDelay) {
    chkDelay.checked = Boolean(mgCfg.delayAleatorio);
    chkDelay.addEventListener('change', async (e) => {
      config.minigame.delayAleatorio = e.target.checked;
      await salvar({ minigame: config.minigame });
    });
  }

  const chkDividir = $('#mg-dividir');
  if (chkDividir) {
    chkDividir.checked = Boolean(mgCfg.dividirDuasOpcoes);
    chkDividir.addEventListener('change', async (e) => {
      config.minigame.dividirDuasOpcoes = e.target.checked;
      await salvar({ minigame: config.minigame });
    });
  }

  if (typeof window.carregarEspecies === 'function') {
    window.carregarEspecies().then(() => {
      atualizarCandidatosMinigame();
      desenharMinigame();
    });
  }

  desenharMinigame();
  desenharMinigameContas();
  atualizarSeloMinigame();
  atualizarLoopEntradaMinigame();
}

window.minigame = minigame;
window.aoReceberMg = aoReceberMg;
window.desenharMinigame = desenharMinigame;
window.montarMinigame = montarMinigame;
window.atualizarSeloMinigame = atualizarSeloMinigame;
window.garantirEntradaMinigame = garantirEntradaMinigame;
