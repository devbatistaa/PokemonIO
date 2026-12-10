// ------------------------------------------------------------------ 📺 Lives (Twitch & Kick) — Seleção de canais e reprodução em 160p30
(function () {
  'use strict';

  const abertas = new Map(); // chave "plataforma:canal" -> { plataforma, canal, contaIdx, card, webview, mudo }
  let bausColetados = 0;
  let timerBau = null;
  let timerRecompensa = null;

  function cfgLives() {
    window.config = window.config || {};
    if (!window.config.livesFiltro) {
      window.config.livesFiltro = { twitch: [], kick: [], personalizados: { twitch: [], kick: [] } };
    }
    const f = window.config.livesFiltro;
    if (!Array.isArray(f.twitch)) f.twitch = [];
    if (!Array.isArray(f.kick)) f.kick = [];
    if (!f.personalizados) f.personalizados = { twitch: [], kick: [] };
    if (!Array.isArray(f.personalizados.twitch)) f.personalizados.twitch = [];
    if (!Array.isArray(f.personalizados.kick)) f.personalizados.kick = [];
    return f;
  }

  function salvarFiltroLives() {
    if (typeof window.salvar === 'function') {
      window.salvar({ livesFiltro: cfgLives() });
    }
  }

  function extrairNomeCanal(entrada) {
    let s = String(entrada || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || /twitch\.tv\/|kick\.com\//i.test(s)) {
      s = s.replace(/^https?:\/\//i, '').replace(/^(?:www\.)?(?:twitch\.tv|kick\.com)\//i, '');
      s = s.split(/[/?#]/)[0] || '';
    }
    return s.replace(/^@/, '').trim().toLowerCase();
  }

  function normalizarCanais(rawLista, plataforma) {
    const mapa = new Map();
    const adicionar = (nomeRaw, aoVivo = false, viewers = 0) => {
      const canal = extrairNomeCanal(nomeRaw);
      if (!canal) return;
      const atual = mapa.get(canal);
      if (!atual || (aoVivo && !atual.aoVivo)) {
        mapa.set(canal, { plataforma, canal, aoVivo: Boolean(aoVivo), viewers: Number(viewers) || 0 });
      }
    };

    if (Array.isArray(rawLista)) {
      for (const x of rawLista) {
        if (typeof x === 'string') adicionar(x, true, 0);
        else if (x && typeof x === 'object') {
          adicionar(x.canal || x.login || x.nome || x.name || x.slug || x.channel, x.aoVivo ?? x.live ?? x.online ?? true, x.viewers ?? x.espectadores);
        }
      }
    } else if (rawLista && typeof rawLista === 'object') {
      const lista = rawLista.canais || rawLista.lista || rawLista.streamers || rawLista.lives || [];
      if (Array.isArray(lista)) {
        for (const x of lista) {
          if (typeof x === 'string') adicionar(x, true, 0);
          else if (x && typeof x === 'object') {
            adicionar(x.canal || x.login || x.nome || x.name || x.slug || x.channel, x.aoVivo ?? x.live ?? x.online ?? true, x.viewers ?? x.espectadores);
          }
        }
      }
    }

    const pers = cfgLives().personalizados[plataforma] || [];
    for (const c of pers) {
      if (!mapa.has(c)) mapa.set(c, { plataforma, canal: c, aoVivo: false, viewers: 0 });
    }

    return [...mapa.values()].sort((a, b) => Number(b.aoVivo) - Number(a.aoVivo) || a.canal.localeCompare(b.canal));
  }

  function canaisPorPlataforma() {
    const rawTw = [];
    const rawKk = [];
    for (const c of window.contas || []) {
      const l = c?.lives;
      if (!l) continue;
      if (l.twitch) rawTw.push(...(Array.isArray(l.twitch) ? l.twitch : (l.twitch.canais || l.twitch.lista || l.twitch.streamers || [])));
      if (l.kick) rawKk.push(...(Array.isArray(l.kick) ? l.kick : (l.kick.canais || l.kick.lista || l.kick.streamers || [])));
    }
    return {
      twitch: normalizarCanais(rawTw, 'twitch'),
      kick: normalizarCanais(rawKk, 'kick')
    };
  }

  function atualizarSeloLives() {
    const selo = document.getElementById('selo-lives');
    if (!selo) return;
    selo.textContent = String(abertas.size);
    selo.hidden = abertas.size === 0;
  }

  function desenharListasLives() {
    const { twitch, kick } = canaisPorPlataforma();
    const filtro = cfgLives();

    const renderLista = (plat, lista, containerId) => {
      const box = document.getElementById(containerId);
      if (!box) return;
      if (!lista.length) {
        box.replaceChildren(el('small', { class: 'nota' }, `Nenhum canal ${plat === 'twitch' ? 'Twitch' : 'Kick'} carregado ainda. Adicione manualmente acima ou clique em Atualizar.`));
        return;
      }
      const selecionados = new Set(filtro[plat] || []);
      box.replaceChildren(...lista.map((item) => {
        const chk = el('input', { type: 'checkbox' });
        chk.checked = selecionados.has(item.canal);
        chk.addEventListener('change', () => {
          const arr = new Set(cfgLives()[plat]);
          if (chk.checked) arr.add(item.canal);
          else arr.delete(item.canal);
          cfgLives()[plat] = [...arr];
          salvarFiltroLives();
        });
        return el('label', { class: `live-canal-chip ${item.aoVivo ? 'ao-vivo' : ''}` },
          chk,
          item.aoVivo ? el('span', { class: 'dot-live', title: 'Ao vivo' }) : null,
          el('span', {}, item.canal),
          item.viewers > 0 ? el('small', { class: 'nota' }, `(${item.viewers})`) : null
        );
      }));
    };

    renderLista('twitch', twitch, 'lives-tw-lista');
    renderLista('kick', kick, 'lives-kk-lista');
  }

  function qualidadeEscolhida() {
    return document.getElementById('lives-qualidade')?.value || window.config?.qualidadeLives || '160p30';
  }

  function abrirCanal(plataforma, canal) {
    const ch = String(canal || '').trim().toLowerCase();
    if (!ch) return;
    const chave = `${plataforma}:${ch}`;
    if (abertas.has(chave)) return;

    const contaIdx = Number(document.getElementById('lives-conta')?.value) || 0;
    const particao = `persist:conta${contaIdx + 1}`;
    const q = qualidadeEscolhida();
    const url = plataforma === 'twitch' ? `https://www.twitch.tv/${ch}` : `https://kick.com/${ch}`;

    const wv = document.createElement('webview');
    wv.setAttribute('src', url);
    wv.setAttribute('partition', particao);
    wv.setAttribute('allowpopups', '');

    const reg = { plataforma, canal: ch, contaIdx, webview: wv, mudo: true, qualidadeAplicada: false };

    const btnSom = el('button', {
      type: 'button',
      title: 'Ligar/desligar som desta live',
      onclick: () => {
        reg.mudo = !reg.mudo;
        try { wv.setAudioMuted(reg.mudo); } catch { /* noop */ }
        btnSom.textContent = reg.mudo ? '🔇' : '🔊';
      }
    }, '🔇');

    const btnReload = el('button', {
      type: 'button',
      title: 'Recarregar live',
      onclick: () => { try { wv.reload(); } catch { /* noop */ } }
    }, '🔄');

    const btnFechar = el('button', {
      type: 'button',
      title: 'Fechar esta live',
      onclick: () => fecharCanal(chave)
    }, '✕');

    const card = el('div', { class: 'live-card-wv' },
      el('div', { class: 'live-card-topo' },
        el('strong', {}, `${plataforma === 'twitch' ? '🟣' : '🟢'} ${ch} · ${q}`),
        el('div', { class: 'live-card-acoes' }, btnSom, btnReload, btnFechar)
      ),
      wv
    );
    reg.card = card;

    wv.addEventListener('dom-ready', () => {
      try { wv.setAudioMuted(reg.mudo); } catch { /* noop */ }
      if (plataforma === 'twitch' && q !== 'auto') {
        const jsTwitch = `
          try {
            const qAtual = localStorage.getItem('video-quality');
            const alvo = JSON.stringify({ default: ${JSON.stringify(q)} });
            localStorage.setItem('mature', 'true');
            if (qAtual !== alvo) {
              localStorage.setItem('video-quality', alvo);
              if (!window.__pcQualidadeRecarregada) {
                window.__pcQualidadeRecarregada = true;
                location.reload();
              }
            }
          } catch {}
        `;
        wv.executeJavaScript(jsTwitch).catch(() => {});
      } else if (plataforma === 'kick' && q !== 'auto') {
        const jsKick = `
          (() => {
            try {
              localStorage.setItem('videoQuality', '160p');
              localStorage.setItem('kick_video_quality', '160p');
              localStorage.setItem('stream_quality', '160p');
              localStorage.setItem('player_quality', '160p');
            } catch {}

            const aplicarMenorQualidadeKick = async () => {
              const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
              try {
                const acharOpcaoMenor = () => {
                  const itens = Array.from(document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], [role="option"], button, li'))
                    .map((el) => {
                      const t = (el.innerText || el.textContent || '').trim();
                      const m = t.match(/\\b(144|160|240|360|480)p\\b/i);
                      return m ? { el, res: Number(m[1]) } : null;
                    })
                    .filter(Boolean)
                    .sort((a, b) => a.res - b.res);
                  return itens[0] || null;
                };

                let menor = acharOpcaoMenor();
                if (!menor) {
                  const cfgBtn = document.querySelector(
                    'button[aria-label*="quality" i], button[aria-label*="qualidade" i], button[aria-label*="settings" i], button[aria-label*="configura" i], [data-testid*="quality" i], [data-testid*="settings" i]'
                  );
                  if (!cfgBtn) return false;
                  cfgBtn.click();
                  await esperar(400);
                  menor = acharOpcaoMenor();
                  if (!menor) {
                    const subQual = Array.from(document.querySelectorAll('[role="menuitem"], button, div')).find((el) => {
                      const t = (el.innerText || '').trim().toLowerCase();
                      return t === 'quality' || t === 'qualidade' || t.startsWith('quality') || t.startsWith('qualidade');
                    });
                    if (subQual) {
                      subQual.click();
                      await esperar(350);
                      menor = acharOpcaoMenor();
                    }
                  }
                  if (menor && menor.el) {
                    menor.el.click();
                    await esperar(200);
                    return true;
                  }
                  cfgBtn.click();
                } else if (menor.el) {
                  menor.el.click();
                  return true;
                }
              } catch {}
              return false;
            };

            setTimeout(() => aplicarMenorQualidadeKick(), 2500);
            setTimeout(() => aplicarMenorQualidadeKick(), 6000);
          })()
        `;
        wv.executeJavaScript(jsKick).catch(() => {});
      }
    });

    abertas.set(chave, reg);
    document.getElementById('lives-abertas-grade')?.appendChild(card);
    atualizarSeloLives();
  }

  function fecharCanal(chave) {
    const reg = abertas.get(chave);
    if (!reg) return;
    abertas.delete(chave);
    reg.card?.remove();
    atualizarSeloLives();
  }

  function fecharTodasLives() {
    for (const chave of [...abertas.keys()]) fecharCanal(chave);
  }

  async function coletarBausTwitch() {
    const chk = document.getElementById('lives-auto-bau');
    if (chk && !chk.checked) return;
    const js = `
      (() => {
        try {
          const icon = document.querySelector('.claimable-bonus__icon');
          const btn = (icon && icon.closest('button')) ||
            document.querySelector('[data-test-selector="community-points-summary"] button[aria-label*="Claim" i], [data-test-selector="community-points-summary"] button[aria-label*="Resgatar" i], .community-points-summary button[aria-label*="Claim" i], .community-points-summary button[aria-label*="Resgatar" i]');
          if (btn && !btn.disabled) {
            btn.click();
            return true;
          }
        } catch {}
        return false;
      })()
    `;
    for (const reg of abertas.values()) {
      if (reg.plataforma !== 'twitch' || !reg.webview) continue;
      try {
        const clicou = await reg.webview.executeJavaScript(js);
        if (clicou) {
          bausColetados++;
          const st = document.getElementById('lives-bau-status');
          if (st) st.textContent = `🎁 ${bausColetados} baú(s) +50 pts coletado(s)`;
        }
      } catch { /* webview ainda carregando */ }
    }
  }

  async function resgatarRecompensas(tipoAlvo) {
    const tipo = tipoAlvo || document.getElementById('lives-auto-recompensa')?.value || '';
    if (!tipo) return;
    const termos = tipo === 'xp'
      ? ['+15% xp', '15% xp', 'xp']
      : tipo === 'capture'
        ? ['capture', 'captura']
        : ['shiny'];

    const jsTwitch = `
      (async () => {
        const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
        const termos = ${JSON.stringify(termos)};
        try {
          const acharPainelRecompensas = () => document.querySelector(
            '[data-test-selector="rewards-list"], .rewards-list, [class*="reward-center"], [aria-label*="Channel Points" i][role="dialog"], [aria-label*="Pontos do Canal" i][role="dialog"]'
          );
          const acharBotaoRecompensa = () => {
            const raiz = acharPainelRecompensas() || document.body;
            const candidatos = Array.from(raiz.querySelectorAll('button, [role="button"]'));
            return candidatos.find((b) => {
              if (b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
              const txt = (b.innerText || b.textContent || b.getAttribute('aria-label') || '').toLowerCase();
              return txt.includes('15%') && termos.some((t) => txt.includes(t));
            });
          };

          let alvoBtn = acharBotaoRecompensa();
          let sumarioBtn = null;
          let abriuMenu = false;

          if (!alvoBtn) {
            const resumo = document.querySelector('[data-test-selector="community-points-summary"], .community-points-summary');
            if (resumo) {
              const botoesResumo = Array.from(resumo.querySelectorAll('button')).filter((b) => !b.querySelector('.claimable-bonus__icon'));
              sumarioBtn = botoesResumo.find((b) => /point|ponto|reward|recompensa/i.test(b.getAttribute('aria-label') || '')) || botoesResumo[botoesResumo.length - 1] || null;
            }
            if (!sumarioBtn) {
              sumarioBtn = document.querySelector('button[aria-label*="Channel Points" i], button[aria-label*="Pontos do Canal" i]');
            }
            if (!sumarioBtn) return 'sem_botao_pontos';
            sumarioBtn.click();
            abriuMenu = true;
            await esperar(850);
            alvoBtn = acharBotaoRecompensa();
          }

          if (!alvoBtn) {
            if (abriuMenu && sumarioBtn && acharPainelRecompensas()) sumarioBtn.click();
            return 'indisponivel';
          }

          alvoBtn.click();
          await esperar(600);

          const confirmBtn = Array.from(document.querySelectorAll('button')).find((b) => {
            if (b === alvoBtn || b.disabled || b.getAttribute('aria-disabled') === 'true') return false;
            const t = (b.innerText || b.textContent || '').trim().toLowerCase();
            return t === 'redeem' || t === 'resgatar' || t.startsWith('redeem') || t.startsWith('resgatar');
          });
          if (confirmBtn) confirmBtn.click();
          await esperar(300);

          if (abriuMenu && sumarioBtn && acharPainelRecompensas()) {
            sumarioBtn.click();
          }
          return 'resgatado';
        } catch {
          return 'erro';
        }
      })()
    `;

    const jsKick = `
      (async () => {
        const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
        const termos = ${JSON.stringify(termos)};
        try {
          const acharBotaoRecompensa = () => {
            const candidatos = Array.from(document.querySelectorAll('[role="dialog"] button, [data-testid*="reward"] button, button'));
            return candidatos.find((b) => {
              if (b.disabled) return false;
              const txt = (b.innerText || b.getAttribute('aria-label') || '').toLowerCase();
              return txt.includes('15%') && termos.some((t) => txt.includes(t));
            });
          };

          let alvoBtn = acharBotaoRecompensa();
          let abriuMenu = false;
          let sumarioBtn = null;

          if (!alvoBtn) {
            sumarioBtn = document.querySelector(
              '[data-testid="channel-points-button"], button[aria-label*="channel points" i], button[aria-label*="pontos" i], button[aria-label*="rewards" i], button[aria-label*="recompensas" i]'
            ) || Array.from(document.querySelectorAll('#channel-chatroom button, [data-testid="chatroom"] button, footer button')).find((b) => {
              const al = (b.getAttribute('aria-label') || '').toLowerCase();
              return al.includes('point') || al.includes('ponto') || al.includes('reward') || al.includes('recompensa') || /^\\d[\\d.,kKmM]*$/.test((b.innerText || '').trim());
            });
            if (!sumarioBtn) return 'sem_botao_pontos';
            sumarioBtn.click();
            abriuMenu = true;
            await esperar(750);
            alvoBtn = acharBotaoRecompensa();
          }

          if (!alvoBtn) {
            if (abriuMenu && sumarioBtn) sumarioBtn.click();
            return 'indisponivel';
          }

          alvoBtn.click();
          await esperar(500);

          const confirmBtn = Array.from(document.querySelectorAll('button')).find((b) => {
            if (b.disabled) return false;
            const t = (b.innerText || '').trim().toLowerCase();
            return t === 'redeem' || t === 'resgatar' || t.startsWith('redeem ') || t.startsWith('resgatar ');
          });
          if (confirmBtn) confirmBtn.click();
          await esperar(300);

          if (abriuMenu && sumarioBtn) {
            const aindaTem = acharBotaoRecompensa();
            if (aindaTem) sumarioBtn.click();
          }
          return 'resgatado';
        } catch {
          return 'erro';
        }
      })()
    `;

    let resgatesTw = 0;
    let resgatesKk = 0;
    for (const reg of abertas.values()) {
      if (!reg.webview) continue;
      try {
        if (reg.plataforma === 'twitch') {
          const r = await reg.webview.executeJavaScript(jsTwitch);
          if (r === 'resgatado') resgatesTw++;
        } else if (reg.plataforma === 'kick') {
          const r = await reg.webview.executeJavaScript(jsKick);
          if (r === 'resgatado') resgatesKk++;
        }
      } catch { /* noop */ }
    }
    const st = document.getElementById('lives-bau-status');
    const total = resgatesTw + resgatesKk;
    if (st && total > 0) {
      st.textContent = `⚡ Resgatado: ${resgatesTw} Twitch · ${resgatesKk} Kick`;
    }
  }

  function abrirSelecionadas(plataformas = ['twitch', 'kick']) {
    const filtro = cfgLives();
    for (const plat of plataformas) {
      for (const canal of filtro[plat] || []) {
        abrirCanal(plat, canal);
      }
    }
  }

  function receberLives(i, dados) {
    if (window.contas?.[i]) window.contas[i].lives = dados;
    desenharListasLives();
  }

  function montarLives() {
    const selConta = document.getElementById('lives-conta');
    if (selConta) {
      selConta.replaceChildren(...(window.config?.contas || []).map((c, i) =>
        el('option', { value: String(i) }, c.nome || `Conta ${i + 1}`)
      ));
      selConta.value = String(window.config?.contaLives || 0);
      selConta.addEventListener('change', () => {
        if (typeof window.salvar === 'function') window.salvar({ contaLives: Number(selConta.value) || 0 });
      });
    }

    const selQual = document.getElementById('lives-qualidade');
    if (selQual) {
      selQual.value = window.config?.qualidadeLives || '160p30';
      selQual.addEventListener('change', () => {
        if (typeof window.salvar === 'function') window.salvar({ qualidadeLives: selQual.value });
      });
    }

    const addCanal = (plat, inpId) => {
      const inp = document.getElementById(inpId);
      if (!inp) return;
      const partes = String(inp.value || '').split(',').map((s) => extrairNomeCanal(s)).filter(Boolean);
      if (!partes.length) return;
      const f = cfgLives();
      const pers = new Set(f.personalizados[plat]);
      const sel = new Set(f[plat]);
      for (const c of partes) { pers.add(c); sel.add(c); }
      f.personalizados[plat] = [...pers];
      f[plat] = [...sel];
      inp.value = '';
      salvarFiltroLives();
      desenharListasLives();
    };

    document.getElementById('lives-tw-add-btn')?.addEventListener('click', () => addCanal('twitch', 'lives-tw-add-inp'));
    document.getElementById('lives-kk-add-btn')?.addEventListener('click', () => addCanal('kick', 'lives-kk-add-inp'));

    document.getElementById('lives-tw-todas')?.addEventListener('click', () => {
      cfgLives().twitch = canaisPorPlataforma().twitch.map((x) => x.canal);
      salvarFiltroLives();
      desenharListasLives();
    });
    document.getElementById('lives-tw-nenhuma')?.addEventListener('click', () => {
      cfgLives().twitch = [];
      salvarFiltroLives();
      desenharListasLives();
    });
    document.getElementById('lives-kk-todas')?.addEventListener('click', () => {
      cfgLives().kick = canaisPorPlataforma().kick.map((x) => x.canal);
      salvarFiltroLives();
      desenharListasLives();
    });
    document.getElementById('lives-kk-nenhuma')?.addEventListener('click', () => {
      cfgLives().kick = [];
      salvarFiltroLives();
      desenharListasLives();
    });

    document.getElementById('lives-atualizar')?.addEventListener('click', () => {
      for (const c of window.contas || []) {
        if (c?.pronta) c.webview?.send('central', { tipo: 'pedirLives' });
      }
      desenharListasLives();
    });
    document.getElementById('lives-abrir-selecionadas')?.addEventListener('click', () => abrirSelecionadas(['twitch', 'kick']));
    document.getElementById('lives-abrir-twitch')?.addEventListener('click', () => abrirSelecionadas(['twitch']));
    document.getElementById('lives-abrir-kick')?.addEventListener('click', () => abrirSelecionadas(['kick']));
    document.getElementById('lives-fechar-todas')?.addEventListener('click', fecharTodasLives);

    const chkBau = document.getElementById('lives-auto-bau');
    if (chkBau) {
      chkBau.checked = window.config?.livesAutoBau !== false;
      chkBau.addEventListener('change', () => {
        if (typeof window.salvar === 'function') window.salvar({ livesAutoBau: chkBau.checked });
      });
    }
    const selAutoRec = document.getElementById('lives-auto-recompensa');
    if (selAutoRec) {
      selAutoRec.value = window.config?.livesAutoRecompensa || '';
      selAutoRec.addEventListener('change', () => {
        if (typeof window.salvar === 'function') window.salvar({ livesAutoRecompensa: selAutoRec.value });
      });
    }
    document.getElementById('lives-resgatar-agora')?.addEventListener('click', () => resgatarRecompensas());

    clearInterval(timerBau);
    timerBau = setInterval(coletarBausTwitch, 15_000);
    clearInterval(timerRecompensa);
    timerRecompensa = setInterval(() => {
      const tipo = document.getElementById('lives-auto-recompensa')?.value;
      if (tipo) resgatarRecompensas(tipo);
    }, 300_000);

    desenharListasLives();
  }

  window.montarLives = montarLives;
  window.receberLives = receberLives;
})();
