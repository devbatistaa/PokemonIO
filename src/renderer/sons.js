// sons.js - Sistema de Sinais Sonoros Inteligentes da Central
// Gera efeitos sonoros cristalinos em tempo real via Web Audio API,
// sem travar a interface, sem latência e sem arquivos pesados externos.

(function () {
  let audioCtx = null;
  let masterGain = null;
  const ultimoTocado = new Map(); // tipo -> timestamp (para evitar saturação / spam)

  const DEBOUNCE_MS = {
    shinyVisto: 1500,
    shinyCapturado: 1000,
    dropRaro: 350,
    sniper: 500,
    captura: 300,
    topCatch: 500,
    alertaSemBolas: 6000,
    minigame: 350
  };

  const METADATA_SONS = {
    shinyVisto: {
      nome: 'Shiny Encontrado',
      icone: '🌟',
      descricao: 'Arpeggio cintilante estelar ao avistar um Pokémon Shiny em campo.'
    },
    shinyCapturado: {
      nome: 'Shiny Capturado',
      icone: '🏆',
      descricao: 'Fanfarra triunfante ao capturar com sucesso um Pokémon Shiny.'
    },
    dropRaro: {
      nome: 'Drop Raro / Valioso',
      icone: '💎',
      descricao: 'Acorde límpido de conquista (Boss Token, Chave de Casa, Shiny Stone, Bike, Ovo, Místico).'
    },
    sniper: {
      nome: 'Sniper (Compra no Mercado)',
      icone: '💰',
      descricao: 'Chime alegre de moedas / caixa registradora ("cha-ching") ao comprar um anúncio.'
    },
    topCatch: {
      nome: 'Top Catch (Nova Espécie)',
      icone: '🎯',
      descricao: 'Pokébola com acorde duplo indicando +1 ponto somado no placar semanal.'
    },
    captura: {
      nome: 'Captura Bem-Sucedida',
      icone: '🔴',
      descricao: 'Clique característico de Pokébola travando com ding agudo de sucesso.'
    },
    alertaSemBolas: {
      nome: 'Alerta (Sem Pokébolas)',
      icone: '⚠️',
      descricao: 'Tom duplo suave avisando que o estoque de Pokébolas zerou e a captura pausou.'
    },
    minigame: {
      nome: 'Mini Game (Acerto)',
      icone: '🎲',
      descricao: 'Pling límpido de resposta correta no Quiz ou Místico.'
    }
  };

  function obterContexto() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function aplicarVolume(vol) {
    obterContexto();
    if (masterGain && audioCtx) {
      const v = Math.max(0, Math.min(1, Number(vol) ?? 0.7));
      masterGain.gain.setValueAtTime(v, audioCtx.currentTime);
    }
  }

  // ------------------------------------------------------------- Geradores Web Audio

  /**
   * 🌟 Shiny Visto: Arpeggio estelar ascendente cintilante (5 notas com harmônicos brilhantes).
   */
  function sintetizarShinyVisto(ctx, destino) {
    const notas = [1318.5, 1661.2, 1975.5, 2637.0, 3322.4]; // E6, G#6, B6, E7, G#7
    const agora = ctx.currentTime;
    notas.forEach((freq, idx) => {
      const t = agora + idx * 0.052;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      // Curva percussiva rápida com decay cintilante
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

      // Harmônico superior de brilho
      const oscBrilho = ctx.createOscillator();
      const gainBrilho = ctx.createGain();
      oscBrilho.type = 'triangle';
      oscBrilho.frequency.setValueAtTime(freq * 2, t);
      gainBrilho.gain.setValueAtTime(0.001, t);
      gainBrilho.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
      gainBrilho.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(destino);
      oscBrilho.connect(gainBrilho);
      gainBrilho.connect(destino);

      osc.start(t);
      osc.stop(t + 0.35);
      oscBrilho.start(t);
      oscBrilho.stop(t + 0.2);
    });
  }

  /**
   * 🏆 Shiny Capturado: Fanfarra de vitória triunfante.
   */
  function sintetizarShinyCapturado(ctx, destino) {
    const agora = ctx.currentTime;
    // 3 notas de preparação rápida
    const preparo = [
      { f: 523.25, t: 0, d: 0.11 },     // C5
      { f: 659.25, t: 0.11, d: 0.11 },  // E5
      { f: 783.99, t: 0.22, d: 0.13 }   // G5
    ];
    preparo.forEach((p) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.f, agora + p.t);
      gain.gain.setValueAtTime(0.001, agora + p.t);
      gain.gain.exponentialRampToValueAtTime(0.3, agora + p.t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, agora + p.t + p.d);
      osc.connect(gain);
      gain.connect(destino);
      osc.start(agora + p.t);
      osc.stop(agora + p.t + p.d);
    });

    // Acorde de celebração triunfante sustentado
    const acorde = [1046.5, 1318.5, 1567.98]; // C6, E6, G6
    const tAcorde = agora + 0.36;
    acorde.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, tAcorde);
      gain.gain.setValueAtTime(0.001, tAcorde);
      gain.gain.exponentialRampToValueAtTime(0.28, tAcorde + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, tAcorde + 0.65);
      osc.connect(gain);
      gain.connect(destino);
      osc.start(tAcorde);
      osc.stop(tAcorde + 0.7);
    });
  }

  /**
   * 💎 Drop Raro: Sino de conquista límpido e metálico ("Ta-daa!").
   */
  function sintetizarDropRaro(ctx, destino) {
    const agora = ctx.currentTime;
    const seq = [
      { f: 739.99, t: 0, d: 0.09 },     // F#5
      { f: 880.00, t: 0.08, d: 0.11 }, // A5
      { f: 1174.66, t: 0.18, d: 0.55 }, // D6 (principal triunfante)
      { f: 1760.00, t: 0.18, d: 0.45 }  // A6 (harmônico brilhante)
    ];

    seq.forEach((item) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(item.f, agora + item.t);
      gain.gain.setValueAtTime(0.001, agora + item.t);
      gain.gain.exponentialRampToValueAtTime(0.32, agora + item.t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, agora + item.t + item.d);
      osc.connect(gain);
      gain.connect(destino);
      osc.start(agora + item.t);
      osc.stop(agora + item.t + item.d);
    });
  }

  /**
   * 💰 Sniper: Moedas / Caixa registradora alegre ("cha-ching").
   */
  function sintetizarSniper(ctx, destino) {
    const agora = ctx.currentTime;
    // Clique metálico 1 (moeda batendo)
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(987.77, agora); // B5
    g1.gain.setValueAtTime(0.001, agora);
    g1.gain.exponentialRampToValueAtTime(0.35, agora + 0.006);
    g1.gain.exponentialRampToValueAtTime(0.001, agora + 0.16);
    osc1.connect(g1);
    g1.connect(destino);
    osc1.start(agora);
    osc1.stop(agora + 0.18);

    // Chime alto e brilhante 2
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1318.51, agora + 0.07); // E6
    g2.gain.setValueAtTime(0.001, agora + 0.07);
    g2.gain.exponentialRampToValueAtTime(0.4, agora + 0.078);
    g2.gain.exponentialRampToValueAtTime(0.001, agora + 0.42);
    osc2.connect(g2);
    g2.connect(destino);
    osc2.start(agora + 0.07);
    osc2.stop(agora + 0.45);
  }

  /**
   * 🔴 Captura normal: Pokébola trava e plim de sucesso.
   */
  function sintetizarCaptura(ctx, destino) {
    const agora = ctx.currentTime;
    // Clique de fechamento
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(600, agora);
    osc1.frequency.exponentialRampToValueAtTime(300, agora + 0.04);
    g1.gain.setValueAtTime(0.001, agora);
    g1.gain.exponentialRampToValueAtTime(0.25, agora + 0.005);
    g1.gain.exponentialRampToValueAtTime(0.001, agora + 0.05);
    osc1.connect(g1);
    g1.connect(destino);
    osc1.start(agora);
    osc1.stop(agora + 0.06);

    // Ding agudo de sucesso
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(1046.5, agora + 0.08); // C6
    g2.gain.setValueAtTime(0.001, agora + 0.08);
    g2.gain.exponentialRampToValueAtTime(0.3, agora + 0.088);
    g2.gain.exponentialRampToValueAtTime(0.001, agora + 0.38);
    osc2.connect(g2);
    g2.connect(destino);
    osc2.start(agora + 0.08);
    osc2.stop(agora + 0.4);
  }

  /**
   * 🎯 Top Catch: Nova espécie semanal (+1 ponto).
   */
  function sintetizarTopCatch(ctx, destino) {
    const agora = ctx.currentTime;
    // Sucesso de captura base
    sintetizarCaptura(ctx, destino);

    // Segundo tom agudo de pontuação extra (+1 ponto na tabela)
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1567.98, agora + 0.20); // G6
    g.gain.setValueAtTime(0.001, agora + 0.20);
    g.gain.exponentialRampToValueAtTime(0.35, agora + 0.21);
    g.gain.exponentialRampToValueAtTime(0.001, agora + 0.52);
    osc.connect(g);
    g.connect(destino);
    osc.start(agora + 0.20);
    osc.stop(agora + 0.55);
  }

  /**
   * ⚠️ Alerta (Sem Bolas): Dois tons suaves de atenção (Ab4 -> E4).
   */
  function sintetizarAlertaSemBolas(ctx, destino) {
    const agora = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(415.3, agora); // Ab4
    g1.gain.setValueAtTime(0.001, agora);
    g1.gain.exponentialRampToValueAtTime(0.28, agora + 0.015);
    g1.gain.exponentialRampToValueAtTime(0.001, agora + 0.16);
    osc1.connect(g1);
    g1.connect(destino);
    osc1.start(agora);
    osc1.stop(agora + 0.18);

    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(329.63, agora + 0.17); // E4
    g2.gain.setValueAtTime(0.001, agora + 0.17);
    g2.gain.exponentialRampToValueAtTime(0.26, agora + 0.185);
    g2.gain.exponentialRampToValueAtTime(0.001, agora + 0.42);
    osc2.connect(g2);
    g2.connect(destino);
    osc2.start(agora + 0.17);
    osc2.stop(agora + 0.45);
  }

  /**
   * 🎲 Minigame: Plim de resposta certa.
   */
  function sintetizarMinigame(ctx, destino) {
    const agora = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, agora); // A5
    osc.frequency.exponentialRampToValueAtTime(1108.73, agora + 0.06); // C#6
    g.gain.setValueAtTime(0.001, agora);
    g.gain.exponentialRampToValueAtTime(0.25, agora + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, agora + 0.28);
    osc.connect(g);
    g.connect(destino);
    osc.start(agora);
    osc.stop(agora + 0.3);
  }

  const GERADORES = {
    shinyVisto: sintetizarShinyVisto,
    shinyCapturado: sintetizarShinyCapturado,
    dropRaro: sintetizarDropRaro,
    sniper: sintetizarSniper,
    captura: sintetizarCaptura,
    topCatch: sintetizarTopCatch,
    alertaSemBolas: sintetizarAlertaSemBolas,
    minigame: sintetizarMinigame
  };

  function tocarSintetizado(tipo) {
    const gerador = GERADORES[tipo];
    if (!gerador) return false;
    const ctx = obterContexto();
    if (!ctx || !masterGain) return false;
    try {
      gerador(ctx, masterGain);
      return true;
    } catch (e) {
      console.warn('[sons] Falha ao tocar som sintetizado:', e);
      return false;
    }
  }

  /**
   * Toca um som respeitando configuração (se ativo, se evento permitido e volume) e debounce.
   */
  function tocarSom(tipo, forcar = false) {
    const configSom = window.__pcConfig?.som;
    if (!forcar) {
      if (!configSom || configSom.ativo === false) return;
      if (configSom.eventos && configSom.eventos[tipo] === false) return;

      const agora = Date.now();
      const ult = ultimoTocado.get(tipo) || 0;
      const deb = DEBOUNCE_MS[tipo] || 250;
      if (agora - ult < deb) return;
      ultimoTocado.set(tipo, agora);
    }

    aplicarVolume(configSom?.volume ?? 0.7);
    tocarSintetizado(tipo);
  }

  /**
   * Testa um som na hora, forçando execução mesmo que desativado na config.
   */
  function testarSom(tipo) {
    const configSom = window.__pcConfig?.som;
    aplicarVolume(configSom?.volume ?? 0.7);
    tocarSintetizado(tipo);
  }

  window.Sons = {
    tocarSom,
    testarSom,
    aplicarVolume,
    METADATA: METADATA_SONS,
    TIPOS: Object.keys(GERADORES)
  };
})();

