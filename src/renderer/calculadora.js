// ------------------------------------------------------------------ 🧮 NEXO Calculadora: Avaliador Competitivo, Simulador e Comparador
// Análise de IVs, Qualidade, Potência e recomendações táticas de equipe.

const calculadora = {
  abaAtiva: 'capturados',
  filtros: {
    conta: -1,
    apenasBons: true,
    local: 'todos',
    funcao: 'todas',
    ordenacao: 'notaFinalDesc',
    busca: ''
  },
  simulador: {
    speciesId: 4,
    qualidade: 1.400,
    potencia: 2,
    shiny: false,
    ivs: { hp: 25, atk: 25, def: 25, spAtk: 25, spDef: 25, speed: 25 }
  }
};

function aoAbrirCalculadora() {
  if (calculadora.abaAtiva === 'capturados') {
    desenharCalculadora();
  } else {
    desenharSimulador();
  }
}

function obterTodosPokemonsCapturados() {
  if (!window.PokemonCalc) return [];
  const lista = [];
  contas.forEach((c, idx) => {
    let pks = [];
    if (c.controle?.todosPokemons && Array.isArray(c.controle.todosPokemons)) {
      pks = c.controle.todosPokemons;
    } else if (c.controle) {
      const eq = Array.isArray(c.controle.equipe) ? c.controle.equipe : [];
      const dp = Array.isArray(c.controle.deposito) ? c.controle.deposito : [];
      pks = [...eq, ...dp];
    } else if (c.estado?.pokemons && Array.isArray(c.estado.pokemons)) {
      pks = c.estado.pokemons;
    }

    pks.forEach((pk, pkIdx) => {
      if (!pk || pk.id == null) return;
      const avaliado = window.PokemonCalc.avaliarPokemon({
        ...pk,
        contaIndex: idx,
        contaNome: config?.contas?.[idx]?.nome || `Conta ${idx + 1}`
      });
      if (avaliado) {
        avaliado.uid = `${idx}_${pk.id}_${pkIdx}`;
        lista.push(avaliado);
      }
    });
  });
  return lista;
}

function montarCardPokemon(p) {
  const card = el('div', { class: `calc-poke-card ${p.valeAPena ? 'aprovado' : 'reprovado'}` });

  const spriteBox = el('div', { class: 'calc-card-sprite-wrap' },
    spriteDaEspecie(p.speciesId, 'calc-sprite'),
    p.shiny ? el('span', { class: 'calc-shiny-icone', title: 'Shiny (×3 Stats)' }, '✨') : null
  );

  const corConta = CORES_CONTAS[p.contaIndex % CORES_CONTAS.length];
  const contaNome = config?.contas?.[p.contaIndex]?.nome || `Conta ${p.contaIndex + 1}`;
  const slotTexto = p.naEquipe ? `Time #${p.slot + 1}` : 'Depósito';

  const infoBox = el('div', { class: 'calc-card-ident' },
    el('div', { class: 'calc-card-linha-nome' },
      el('h4', { class: 'calc-card-nome' }, `${p.nome} #${p.speciesId}`),
      el('span', { class: 'calc-card-nivel' }, `Nv. ${p.nivel || 1}`)
    ),
    el('div', { class: 'calc-card-tags' },
      el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff;` }, contaNome),
      el('span', { class: `calc-tag-slot ${p.naEquipe ? 'equipe' : ''}` }, slotTexto),
      el('span', { class: `calc-tag-funcao funcao-${p.funcao?.id || 'dano_misto'}` }, p.funcao?.rotulo || '⚡ Dano Misto')
    ),
    el('div', { class: 'calc-card-poder-linha' },
      el('span', { class: 'calc-badge-dano-atual', title: 'Maior Ataque no Nível Atual' }, `⚔️ Dano: ${p.danoAtual || 0}`),
      el('span', { class: 'calc-badge-vel-atual', title: 'Velocidade no Nível Atual' }, `⚡ Vel: ${p.speedAtual || 0}`),
      el('span', { class: 'calc-badge-poder-atual', title: 'Poder de Combate Geral' }, `💥 Poder: ${p.poderCombateAtual || 0}`)
    ),
    el('div', { class: 'calc-card-qual-pot' },
      el('span', { class: 'calc-badge-q', title: 'Qualidade do Pokémon' }, `Q: ${p.qualidade.toFixed(3)}`),
      el('span', { class: 'calc-badge-p', title: 'Potência' }, `P${p.potencia}`),
      el('span', { class: 'calc-badge-iv-tot', title: 'Total de IVs' }, `IV: ${p.ivTotal || 0}/192`)
    )
  );

  const topo = el('div', { class: 'calc-card-topo' }, spriteBox, infoBox);

  const ivs = p.ivs || {};
  const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const rotulos = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SPA', spDef: 'SPD', speed: 'SPE' };
  const ivsBox = el('div', { class: 'calc-ivs-chips' },
    ...keys.map((k) => {
      const val = Number(ivs[k]) || 1;
      return el('div', { class: `calc-iv-chip ${val >= 28 ? 'top' : ''}` },
        el('span', {}, rotulos[k]),
        el('b', {}, String(val))
      );
    })
  );

  const finalForma = p.melhorFormaFinal;
  const finalSprite = spriteDaEspecie(finalForma.speciesId, 'calc-final-sprite');

  const projecaoBox = el('div', { class: 'calc-card-projecao' },
    el('div', { class: 'calc-proj-col' },
      el('small', {}, 'Nota Atual'),
      el('b', {}, p.notaAtual.toFixed(3))
    ),
    el('span', { class: 'calc-proj-seta' }, '➔'),
    el('div', { class: 'calc-proj-col' },
      el('small', {}, p.ehFormaFinal ? 'Forma Final' : `Evolução (${finalForma.nome})`),
      el('div', { class: 'calc-proj-final-destaque' },
        finalSprite,
        el('b', { class: `calc-nota-destaque ${finalForma.notaFinal >= 3.5 ? '' : 'reprovada'}` },
          finalForma.notaFinal.toFixed(3)
        )
      )
    )
  );

  let megaBox = null;
  if (p.temMega && p.megas.length > 0) {
    megaBox = el('div', { class: 'calc-card-mega-box' },
      el('div', { class: 'calc-mega-header' },
        el('span', { class: 'calc-mega-icone' }, '🔮'),
        el('span', { class: 'calc-mega-titulo' }, 'Mega Evolução:')
      ),
      el('div', { class: 'calc-mega-itens' },
        ...p.megas.map((m) => {
          const trapBox = m.alertaPegadinha
            ? el('div', { class: 'calc-mega-alerta-trap' },
                el('span', { class: 'calc-trap-ico' }, '⚠️'),
                el('span', { class: 'calc-trap-msg' }, m.alertaPegadinha)
              )
            : null;

          return el('div', { class: `calc-mega-item ${m.alertaPegadinha ? 'trap' : ''}` },
            el('div', { class: 'calc-mega-item-linha' },
              el('b', {}, m.nome),
              el('span', { class: 'calc-mega-pedra' }, `(${m.pedra})`),
              el('span', { class: `calc-mega-nota-badge ${m.alertaPegadinha ? 'reprovada' : ''}` }, `Nota: ${m.notaMega.toFixed(3)}`)
            ),
            trapBox
          );
        })
      )
    );
  }

  const vocacaoBox = el('div', { class: `calc-card-vocacao vocacao-${p.vocacao?.tag || 'versatil'}` },
    el('div', { class: 'calc-vocacao-topo' },
      el('b', {}, p.vocacao?.titulo || '⚔️ Versátil')
    ),
    el('span', { class: 'calc-vocacao-desc' }, p.vocacao?.desc || '')
  );

  const veredictoTexto = p.valeAPena
    ? `✅ VALE A PENA TREINAR (${finalForma.notaFinal.toFixed(2)})`
    : `❌ NÃO COMPENSA (${finalForma.notaFinal.toFixed(2)} < 3.5)`;

  const btnComparar = el('button', {
    class: 'calc-btn-comparar-card',
    title: 'Comparar este Pokémon com outro',
    onclick: (e) => {
      e.stopPropagation();
      abrirComparador(p);
    }
  }, '⚖️ Comparar');

  const btnSimular = el('button', {
    class: 'calc-btn-simular-card',
    onclick: () => {
      calculadora.simulador.speciesId = p.speciesId;
      calculadora.simulador.qualidade = p.qualidade;
      calculadora.simulador.potencia = p.potencia;
      calculadora.simulador.shiny = p.shiny;
      calculadora.simulador.ivs = { ...(p.ivs || { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 }) };
      ativarAbaCalculadora('simulador');
    }
  }, 'Simular');

  const veredictoBox = el('div', { class: `calc-card-veredicto ${p.valeAPena ? 'aprovado' : 'reprovado'}` },
    el('span', {}, veredictoTexto),
    el('div', { style: 'display: flex; gap: 6px; align-items: center;' },
      btnComparar,
      btnSimular
    )
  );

  let valorMercadoBox = null;
  if (window.PokemonCalc?.estimarValorMercado) {
    const est = window.PokemonCalc.estimarValorMercado(p);
    if (est) {
      valorMercadoBox = el('div', { class: 'calc-card-valor-mercado' },
        el('div', { class: 'calc-valor-mercado-topo' },
          el('span', {}, '🏷️ Valor Estimado de Venda:'),
          el('span', { class: 'calc-valor-cotacao' }, '1 Gema ≈ 2.4M Coins')
        ),
        el('div', { class: 'calc-valor-mercado-linha' },
          el('b', { class: 'calc-valor-coins' }, est.textoCoins),
          el('span', { class: 'calc-valor-divisor' }, 'ou'),
          el('b', { class: 'calc-valor-gemas' }, est.textoGemas)
        )
      );
    }
  }

  const filhosCard = [topo, ivsBox, projecaoBox];
  if (megaBox) filhosCard.push(megaBox);
  if (valorMercadoBox) filhosCard.push(valorMercadoBox);
  filhosCard.push(vocacaoBox, veredictoBox);

  card.append(...filhosCard);
  return card;
}

function desenharCalculadora() {
  const container = $('#calc-grade-pokemons');
  if (!container) return;

  const todos = obterTodosPokemonsCapturados();
  const total = todos.length;
  const aprovados = todos.filter((p) => p.valeAPena).length;
  const reprovados = total - aprovados;

  const elTotal = $('#calc-resumo-total');
  if (elTotal) elTotal.textContent = `Total: ${total} Pokémon`;
  const elAp = $('#calc-resumo-aprovados');
  if (elAp) elAp.textContent = `✅ ${aprovados} Valem a pena (≥ 3.5)`;
  const elRep = $('#calc-resumo-reprovados');
  if (elRep) elRep.textContent = `❌ ${reprovados} Abaixo de 3.5`;

  const equipe = todos.filter((p) => p.naEquipe);
  const baseComposicao = equipe.length ? equipe : todos;
  const tanks = baseComposicao.filter((p) => p.funcao?.id === 'tank').length;
  const fisicos = baseComposicao.filter((p) => p.funcao?.id === 'dano_atk').length;
  const especiais = baseComposicao.filter((p) => p.funcao?.id === 'dano_spatk').length;
  const mistos = baseComposicao.filter((p) => p.funcao?.id === 'dano_misto').length;
  const elFuncoes = $('#calc-resumo-funcoes');
  if (elFuncoes) {
    const rotuloOrigem = equipe.length ? 'Time' : 'Total';
    elFuncoes.textContent = `${rotuloOrigem}: 🛡️ ${tanks} Tank${tanks !== 1 ? 's' : ''} · ⚔️ ${fisicos} Físico${fisicos !== 1 ? 's' : ''} · 🔮 ${especiais} Especial${especiais !== 1 ? 'is' : ''} · ⚡ ${mistos} Misto${mistos !== 1 ? 's' : ''}`;
  }

  const wrapContas = $('#calc-filtros-contas');
  if (wrapContas) {
    const btnTodas = el('button', {
      class: `calc-filtro-conta ${calculadora.filtros.conta === -1 ? 'ativa' : ''}`,
      'data-conta': '-1',
      onclick: () => {
        calculadora.filtros.conta = -1;
        desenharCalculadora();
      }
    }, `Todas as Contas (${total})`);

    const botoesContas = contas.map((c, idx) => {
      const nomeConta = config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
      const pksConta = todos.filter((p) => p.contaIndex === idx);
      const cor = CORES_CONTAS[idx % CORES_CONTAS.length];
      return el('button', {
        class: `calc-filtro-conta ${calculadora.filtros.conta === idx ? 'ativa' : ''}`,
        'data-conta': String(idx),
        onclick: () => {
          calculadora.filtros.conta = idx;
          desenharCalculadora();
        }
      },
        el('span', { class: 'calc-dot-conta', style: `background: ${cor};` }),
        `${nomeConta} (${pksConta.length})`
      );
    });

    wrapContas.replaceChildren(btnTodas, ...botoesContas);
  }

  let lista = [...todos];

  if (calculadora.filtros.conta >= 0) {
    lista = lista.filter((p) => p.contaIndex === calculadora.filtros.conta);
  }
  if (calculadora.filtros.apenasBons) {
    lista = lista.filter((p) => p.valeAPena);
  }
  if (calculadora.filtros.local === 'equipe') {
    lista = lista.filter((p) => p.naEquipe);
  } else if (calculadora.filtros.local === 'deposito') {
    lista = lista.filter((p) => !p.naEquipe);
  }
  if (calculadora.filtros.funcao && calculadora.filtros.funcao !== 'todas') {
    lista = lista.filter((p) => p.funcao?.id === calculadora.filtros.funcao);
  }
  if (calculadora.filtros.busca) {
    const q = calculadora.filtros.busca.toLowerCase();
    lista = lista.filter((p) => (p.nome || '').toLowerCase().includes(q) || String(p.speciesId) === q);
  }

  const ord = calculadora.filtros.ordenacao;
  lista.sort((a, b) => {
    if (ord === 'notaFinalDesc') return b.notaFinal - a.notaFinal || (b.ivTotal || 0) - (a.ivTotal || 0);
    if (ord === 'poderAtualDesc') return (b.poderCombateAtual || 0) - (a.poderCombateAtual || 0);
    if (ord === 'danoAtualDesc') return (b.danoAtual || 0) - (a.danoAtual || 0);
    if (ord === 'notaAtualDesc') return b.notaAtual - a.notaAtual;
    if (ord === 'ganhoDesc') return (b.melhorFormaFinal?.ganhoNota || 0) - (a.melhorFormaFinal?.ganhoNota || 0);
    if (ord === 'qualidadeDesc') return b.qualidade - a.qualidade;
    if (ord === 'potenciaDesc') return b.potencia - a.potencia;
    if (ord === 'ivDesc') return (b.ivTotal || 0) - (a.ivTotal || 0);
    if (ord === 'nomeAsc') return (a.nome || '').localeCompare(b.nome || '');
    return 0;
  });

  if (lista.length === 0) {
    container.replaceChildren(
      el('div', { class: 'nota', style: 'grid-column: 1 / -1; text-align: center; padding: 40px 20px;' },
        total === 0
          ? 'Nenhum Pokémon carregado ainda. Aguardando conexão das contas com o jogo…'
          : 'Nenhum Pokémon encontrado com os filtros selecionados.'
      )
    );
    return;
  }

  if (calculadora.filtros.conta === -1) {
    const secoes = [];
    contas.forEach((c, idx) => {
      const pksConta = lista.filter((p) => p.contaIndex === idx);
      if (!pksConta.length) return;
      const nomeConta = config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
      const cor = CORES_CONTAS[idx % CORES_CONTAS.length];
      const bonsConta = pksConta.filter((p) => p.valeAPena).length;

      const header = el('div', { class: 'calc-secao-conta-header', style: `border-left-color: ${cor};` },
        el('div', { class: 'calc-secao-conta-titulo' },
          el('span', { class: 'calc-dot-conta grande', style: `background: ${cor};` }),
          el('h3', {}, nomeConta),
          el('span', { class: 'calc-secao-meta' }, `${pksConta.length} exibidos · ${bonsConta} valem a pena (≥ 3.5)`)
        ),
        el('button', {
          class: 'calc-btn-focar-conta',
          onclick: () => {
            calculadora.filtros.conta = idx;
            desenharCalculadora();
          }
        }, 'Ver só esta conta')
      );

      const grade = el('div', { class: 'calc-grade-pokemons-inner' }, ...pksConta.map(montarCardPokemon));
      secoes.push(el('div', { class: 'calc-secao-conta' }, header, grade));
    });

    container.replaceChildren(...secoes);
  } else {
    const idxConta = calculadora.filtros.conta;
    const nomeConta = config?.contas?.[idxConta]?.nome || `Conta ${idxConta + 1}`;
    const cor = CORES_CONTAS[idxConta % CORES_CONTAS.length];

    const avisoConta = el('div', { class: 'calc-aviso-conta-isolada', style: `border-left-color: ${cor};` },
      el('span', { class: 'calc-dot-conta grande', style: `background: ${cor};` }),
      el('span', {}, `Exibindo apenas: `),
      el('b', {}, nomeConta),
      el('span', { class: 'nota' }, `(${lista.length} Pokémon encontrados)`),
      el('button', {
        class: 'calc-btn-voltar-todas',
        onclick: () => {
          calculadora.filtros.conta = -1;
          desenharCalculadora();
        }
      }, 'Ver todas as contas')
    );

    const grade = el('div', { class: 'calc-grade-pokemons-inner' }, ...lista.map(montarCardPokemon));
    container.replaceChildren(avisoConta, grade);
  }
}

function desenharSimulador() {
  if (!window.PokemonCalc) return;
  const sim = calculadora.simulador;
  const esp = window.PokemonCalc.ESPECIES[sim.speciesId] || window.PokemonCalc.ESPECIES[4];
  if (!esp) return;

  const res = window.PokemonCalc.avaliarPokemon({
    speciesId: esp.id,
    nome: esp.nome,
    quality: sim.qualidade,
    potencia: sim.potencia,
    shiny: sim.shiny,
    ivs: sim.ivs
  });

  const elNome = $('#calc-sim-nome');
  if (elNome) elNome.textContent = `${esp.nome} #${esp.id}`;

  const imgSim = $('#calc-sim-img');
  if (imgSim) {
    const spr = spriteDaEspecie(esp.id, 'calc-sim-sprite');
    imgSim.replaceWith(spr);
    spr.id = 'calc-sim-img';
  }

  const tiposWrap = $('#calc-sim-tipos');
  if (tiposWrap) {
    tiposWrap.replaceChildren(...(esp.tipos || []).map((t) => el('span', { class: `chip-tipo tipo-${t.toLowerCase()}` }, t)));
  }
  const elBases = $('#calc-sim-bases');
  if (elBases) elBases.textContent = `Bases: HP ${esp.baseHp} · ATK ${esp.baseAtk} · DEF ${esp.baseDef} · SPA ${esp.baseSpAtk} · SPD ${esp.baseSpDef} · SPE ${esp.baseSpeed}`;

  const elQVal = $('#calc-sim-qualidade-val');
  if (elQVal) elQVal.textContent = sim.qualidade.toFixed(3);
  const elQInp = $('#calc-sim-qualidade');
  if (elQInp) elQInp.value = sim.qualidade;

  const bonusP = ['', '(0%)', '(+5%)', '(+10%)', '(+25%)', '(+100%)'];
  const elPVal = $('#calc-sim-potencia-val');
  if (elPVal) elPVal.textContent = `P${sim.potencia} ${bonusP[sim.potencia] || ''}`;
  document.querySelectorAll('#calc-sim-potencia-botoes button').forEach((b) => {
    b.classList.toggle('ativa', Number(b.dataset.potencia) === sim.potencia);
  });

  const elShiny = $('#calc-sim-shiny');
  if (elShiny) elShiny.checked = sim.shiny;

  const keys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const rotulos = { hp: 'HP', atk: 'Ataque', def: 'Defesa', spAtk: 'Sp. Atk', spDef: 'Sp. Def', speed: 'Velocidade' };
  const ivTotal = Object.values(sim.ivs).reduce((a, b) => a + Number(b || 0), 0);
  const elIvTot = $('#calc-sim-iv-total');
  if (elIvTot) elIvTot.textContent = `Total: ${ivTotal}/192`;

  const ivsGrid = $('#calc-sim-ivs-grid');
  if (ivsGrid) {
    ivsGrid.replaceChildren(...keys.map((k) => {
      const val = Number(sim.ivs[k]) || 1;
      const inp = el('input', {
        type: 'range', min: '1', max: '32', step: '1', value: String(val),
        oninput: (e) => {
          sim.ivs[k] = Number(e.target.value);
          desenharSimulador();
        }
      });
      return el('div', { class: 'calc-iv-item' },
        el('div', { class: 'calc-iv-item-topo' },
          el('span', {}, rotulos[k]),
          el('b', {}, String(val))
        ),
        inp
      );
    }));
  }

  const veredictoBox = $('#calc-sim-veredicto');
  const melhor = res.melhorFormaFinal;
  const tagFuncaoHtml = res.funcao ? `<span class="calc-badge-funcao funcao-${res.funcao.id}">${res.funcao.rotulo}</span> · ` : '';
  if (veredictoBox) {
    if (res.valeAPena) {
      veredictoBox.className = 'calc-sim-veredicto-caixa aprovado';
      veredictoBox.innerHTML = `✅ <strong>VALE A PENA TREINAR!</strong><br><small>Atinge <strong>Nota ${melhor.notaFinal.toFixed(3)}</strong> na forma final <strong>${melhor.nome}</strong> (supera o critério mínimo de 3.5).</small><div class="calc-sim-vocacao-destaque">${tagFuncaoHtml}${res.vocacao?.titulo || ''} · <span class="nota">${res.vocacao?.desc || ''}</span></div>`;
    } else {
      veredictoBox.className = 'calc-sim-veredicto-caixa reprovado';
      veredictoBox.innerHTML = `❌ <strong>NÃO COMPENSA TREINAR</strong><br><small>Atinge apenas <strong>Nota ${melhor.notaFinal.toFixed(3)}</strong> na forma final <strong>${melhor.nome}</strong> (mínimo necessário é 3.5).</small><div class="calc-sim-vocacao-destaque">${tagFuncaoHtml}${res.vocacao?.titulo || ''} · <span class="nota">${res.vocacao?.desc || ''}</span></div>`;
    }
  }

  const cardAtual = $('#calc-sim-card-atual');
  if (cardAtual) {
    const statsAtual = window.PokemonCalc.calcularStatsNivel({
      bases: { hp: esp.baseHp, atk: esp.baseAtk, def: esp.baseDef, spAtk: esp.baseSpAtk, spDef: esp.baseSpDef, speed: esp.baseSpeed },
      ivs: sim.ivs,
      qualidade: sim.qualidade,
      potencia: sim.potencia,
      shiny: sim.shiny,
      nivel: 100
    });

    cardAtual.replaceChildren(
      el('div', { class: 'calc-comp-topo' },
        spriteDaEspecie(esp.id, 'calc-comp-sprite'),
        el('div', {},
          el('div', { class: 'calc-comp-nome' }, `${esp.nome} #${esp.id}`),
          el('div', { class: 'calc-comp-nota-linha' },
            el('span', { class: 'calc-comp-nota-rotulo' }, 'Nota:'),
            el('span', { class: 'calc-comp-nota-val' }, res.notaAtual.toFixed(3))
          )
        )
      ),
      el('div', { class: 'calc-comp-stats-lista' },
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'HP:'), el('b', {}, String(statsAtual.hp))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'ATK:'), el('b', {}, String(statsAtual.atk))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'DEF:'), el('b', {}, String(statsAtual.def))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPA:'), el('b', {}, String(statsAtual.spAtk))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPD:'), el('b', {}, String(statsAtual.spDef))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPE:'), el('b', {}, String(statsAtual.speed)))
      )
    );
  }

  const cardFinal = $('#calc-sim-card-final');
  if (cardFinal) {
    const statsFinal = melhor.stats100 || {};
    cardFinal.replaceChildren(
      el('div', { class: 'calc-comp-topo' },
        spriteDaEspecie(melhor.speciesId, 'calc-comp-sprite'),
        el('div', {},
          el('div', { class: 'calc-comp-nome' }, `${melhor.nome} #${melhor.speciesId}`),
          el('div', { class: 'calc-comp-nota-linha' },
            el('span', { class: 'calc-comp-nota-rotulo' }, 'Nota Projetada:'),
            el('span', { class: `calc-comp-nota-val ${melhor.notaFinal >= 3.5 ? '' : 'reprovada'}` }, melhor.notaFinal.toFixed(3))
          )
        )
      ),
      el('div', { class: 'calc-comp-stats-lista' },
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'HP:'), el('b', {}, String(statsFinal.hp || 0))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'ATK:'), el('b', {}, String(statsFinal.atk || 0))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'DEF:'), el('b', {}, String(statsFinal.def || 0))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPA:'), el('b', {}, String(statsFinal.spAtk || 0))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPD:'), el('b', {}, String(statsFinal.spDef || 0))),
        el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPE:'), el('b', {}, String(statsFinal.speed || 0)))
      )
    );
  }

  const megaSimWrap = $('#calc-sim-mega-wrap');
  if (megaSimWrap) {
    if (res.temMega && res.megas.length > 0) {
      megaSimWrap.hidden = false;
      const megaCards = res.megas.map((m) => {
        return el('div', { class: 'calc-comp-bloco calc-mega-sim-bloco' },
          el('div', { class: 'calc-comp-topo' },
            spriteDaEspecie(m.id, 'calc-comp-sprite'),
            el('div', {},
              el('div', { class: 'calc-comp-nome' }, m.nome),
              el('div', { class: 'calc-mega-pedra-linha' }, `Pedra: ${m.pedra}`),
              el('div', { class: 'calc-comp-nota-linha' },
                el('span', { class: 'calc-comp-nota-rotulo' }, 'Nota Mega:'),
                el('span', { class: 'calc-comp-nota-val' }, m.notaMega.toFixed(3))
              )
            )
          ),
          el('div', { class: 'calc-comp-stats-lista' },
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'HP:'), el('b', {}, String(m.stats100.hp))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'ATK:'), el('b', {}, String(m.stats100.atk))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'DEF:'), el('b', {}, String(m.stats100.def))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPA:'), el('b', {}, String(m.stats100.spAtk))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPD:'), el('b', {}, String(m.stats100.spDef))),
            el('div', { class: 'calc-comp-stat-item' }, el('span', {}, 'SPE:'), el('b', {}, String(m.stats100.speed)))
          )
        );
      });
      $('#calc-sim-mega-grid')?.replaceChildren(...megaCards);
    } else {
      megaSimWrap.hidden = true;
    }
  }

  const ramWrap = $('#calc-sim-ramificacoes-wrap');
  if (ramWrap) {
    if (res.formasFinais.length > 1) {
      ramWrap.hidden = false;
      const grid = $('#calc-sim-ramificacoes-grid');
      grid?.replaceChildren(...res.formasFinais.map((f) => {
        return el('div', { class: `calc-ramificacao-item ${f.notaFinal >= 3.5 ? 'aprovado' : ''}` },
          spriteDaEspecie(f.speciesId, ''),
          el('b', {}, f.nome),
          el('span', { class: `ram-nota ${f.notaFinal >= 3.5 ? '' : 'reprovada'}` }, f.notaFinal.toFixed(3)),
          el('span', { class: 'calc-mini-vocacao' }, f.vocacao?.titulo.split(' ')[0] || '')
        );
      }));
    } else {
      ramWrap.hidden = true;
    }
  }
}

function parseValorCompra(txt) {
  const s = String(txt || '').trim().toLowerCase().replace(/\s+/g, '').replace(',', '.');
  if (!s) return 0;
  const m = s.match(/^([0-9]+(?:\.[0-9]+)?)([kmb])?$/);
  if (!m) return Number(s.replace(/[^\d]/g, '')) || 0;
  const base = parseFloat(m[1]) || 0;
  const mult = m[2] === 'b' ? 1e9 : m[2] === 'm' ? 1e6 : m[2] === 'k' ? 1e3 : 1;
  return Math.round(base * mult);
}

const avaliadorCompra = {
  speciesId: 154,
  nivel: 116,
  quality: 1.485,
  potencia: 4,
  shiny: false,
  tmElemental: false,
  tmAoe: false,
  ivs: { hp: 31, atk: 31, def: 20, spAtk: 11, spDef: 23, speed: 21 },
  preco: '',
  moeda: 'orb'
};

function sincronizarInputsAvaliador() {
  const setVal = (id, v) => { const x = $(id); if (x) x.value = v; };
  const setChk = (id, v) => { const x = $(id); if (x) x.checked = Boolean(v); };
  setVal('#calc-av-nivel', avaliadorCompra.nivel);
  setVal('#calc-av-qualidade', Number(avaliadorCompra.quality).toFixed(3));
  setVal('#calc-av-potencia', String(avaliadorCompra.potencia));
  setChk('#calc-av-shiny', avaliadorCompra.shiny);
  setChk('#calc-av-zmove', avaliadorCompra.tmElemental);
  setChk('#calc-av-aoe', avaliadorCompra.tmAoe);
  for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) {
    setVal(`#calc-av-iv-${k}`, avaliadorCompra.ivs[k] ?? 16);
  }
}

function desenharAvaliadorCompra() {
  if (!window.PokemonCalc || typeof window.PokemonCalc.avaliarCompraOferta !== 'function') return;
  const esp = window.PokemonCalc.ESPECIES[avaliadorCompra.speciesId] || window.PokemonCalc.ESPECIES[154] || window.PokemonCalc.ESPECIES[4];
  if (!esp) return;

  const elNome = $('#calc-av-nome');
  if (elNome) elNome.textContent = `${esp.nome} #${esp.id}`;
  const imgAv = $('#calc-av-img');
  if (imgAv) {
    const spr = spriteDaEspecie(esp.id, 'calc-sim-sprite');
    imgAv.replaceWith(spr);
    spr.id = 'calc-av-img';
  }
  const tiposWrap = $('#calc-av-tipos');
  if (tiposWrap) {
    tiposWrap.replaceChildren(...(esp.tipos || []).map((t) => el('span', { class: `chip-tipo tipo-${t.toLowerCase()}` }, t)));
  }

  const precoNum = parseValorCompra(avaliadorCompra.preco);
  const res = window.PokemonCalc.avaliarCompraOferta({
    speciesId: esp.id,
    nivel: avaliadorCompra.nivel,
    quality: avaliadorCompra.quality,
    potencia: avaliadorCompra.potencia,
    shiny: avaliadorCompra.shiny,
    ivs: avaliadorCompra.ivs,
    tmAoe: avaliadorCompra.tmAoe,
    tmElemental: avaliadorCompra.tmElemental,
    precoOferecido: precoNum,
    moeda: avaliadorCompra.moeda
  });

  const box = $('#calc-av-resultado');
  if (!box || !res) return;

  const fmtCoins = (v) => {
    if (v >= 1e9) return `${(v / 1e9).toFixed(2).replace('.', ',')}B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',')}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace('.', ',')}K`;
    return String(Math.round(v));
  };

  const notaAtual = res.avaliacao.notaAtual?.toFixed(3).replace('.', ',') || '—';
  const notaFinal = res.avaliacao.melhorFormaFinal?.notaFinal?.toFixed(3).replace('.', ',') || notaAtual;
  const ivTot = Object.values(avaliadorCompra.ivs).reduce((s, v) => s + (Number(v) || 0), 0);

  box.replaceChildren(
    el('div', { class: `calc-av-veredito-banner ${res.classe}` }, res.titulo),
    el('div', { class: 'calc-av-metricas' },
      el('div', { class: 'calc-av-metrica' },
        el('small', {}, 'Faixa Justa Estimada'),
        el('b', {}, `${fmtCoins(res.minCoins)} – ${fmtCoins(res.maxCoins)} Coins (${res.minGemas}–${res.maxGemas} 💎)`)
      ),
      el('div', { class: 'calc-av-metrica' },
        el('small', {}, 'Valor Oferecido'),
        el('b', {}, res.precoCoins > 0 ? `${fmtCoins(res.precoCoins)} Coins (${res.precoGemas} 💎)` : 'Informe o valor ao lado')
      ),
      el('div', { class: 'calc-av-metrica' },
        el('small', {}, 'Nota / Vocação'),
        el('b', {}, `Nota ${notaFinal} · ${res.avaliacao.funcao?.rotulo || '—'}`)
      ),
      el('div', { class: 'calc-av-metrica' },
        el('small', {}, 'IVs Somados'),
        el('b', {}, `${ivTot}/192 (${res.avaliacao.melhorFormaFinal?.nome || esp.nome})`)
      )
    ),
    res.pontosPositivos.length ? el('div', {},
      el('strong', { style: 'font-size: 12px; color: #86efac;' }, '✅ Pontos Positivos'),
      el('ul', { class: 'calc-av-lista' }, ...res.pontosPositivos.map((p) => el('li', {}, p)))
    ) : null,
    res.pontosAtencao.length ? el('div', {},
      el('strong', { style: 'font-size: 12px; color: #fca5a5;' }, '⚠️ Pontos de Atenção'),
      el('ul', { class: 'calc-av-lista' }, ...res.pontosAtencao.map((p) => el('li', {}, p)))
    ) : null
  );
}

function ativarAbaCalculadora(aba) {
  calculadora.abaAtiva = aba;
  $('#calc-aba-capturados')?.classList.toggle('ativa', aba === 'capturados');
  $('#calc-aba-simulador')?.classList.toggle('ativa', aba === 'simulador');
  $('#calc-aba-avaliar')?.classList.toggle('ativa', aba === 'avaliar');
  const painelCap = $('#calc-painel-capturados');
  if (painelCap) painelCap.hidden = aba !== 'capturados';
  const painelSim = $('#calc-painel-simulador');
  if (painelSim) painelSim.hidden = aba !== 'simulador';
  const painelAv = $('#calc-painel-avaliar');
  if (painelAv) painelAv.hidden = aba !== 'avaliar';
  if (aba === 'capturados') desenharCalculadora();
  else if (aba === 'simulador') desenharSimulador();
  else desenharAvaliadorCompra();
}

function inicializarCalculadoraUI() {
  $('#calc-aba-capturados')?.addEventListener('click', () => ativarAbaCalculadora('capturados'));
  $('#calc-aba-simulador')?.addEventListener('click', () => ativarAbaCalculadora('simulador'));
  $('#calc-aba-avaliar')?.addEventListener('click', () => ativarAbaCalculadora('avaliar'));

  const lerFichaColada = () => {
    const txt = $('#calc-av-colar')?.value || '';
    const parsed = window.PokemonCalc?.parsearFichaTexto?.(txt);
    const st = $('#calc-av-parse-status');
    if (!parsed) {
      if (st) st.textContent = 'Cole o texto da ficha primeiro.';
      return;
    }
    if (parsed.speciesId) avaliadorCompra.speciesId = parsed.speciesId;
    avaliadorCompra.nivel = parsed.nivel;
    avaliadorCompra.quality = parsed.quality;
    avaliadorCompra.potencia = parsed.potencia;
    avaliadorCompra.shiny = parsed.shiny;
    avaliadorCompra.tmAoe = parsed.tmAoe;
    avaliadorCompra.tmElemental = parsed.tmElemental;
    avaliadorCompra.ivs = parsed.ivs;
    sincronizarInputsAvaliador();
    desenharAvaliadorCompra();
    if (st) st.textContent = parsed.speciesId ? '✅ Ficha lida com sucesso!' : '⚠️ Espécie não identificada no texto — selecione manualmente.';
  };
  $('#calc-av-btn-ler')?.addEventListener('click', lerFichaColada);
  $('#calc-av-colar')?.addEventListener('paste', () => setTimeout(lerFichaColada, 20));
  $('#calc-av-escolher-especie')?.addEventListener('click', () => {
    if (typeof window.abrirEspecies === 'function') {
      window.abrirEspecies((esp) => {
        if (esp && esp.id) {
          avaliadorCompra.speciesId = esp.id;
          desenharAvaliadorCompra();
        }
      });
    }
  });
  $('#calc-av-nivel')?.addEventListener('input', (e) => { avaliadorCompra.nivel = Number(e.target.value) || 1; desenharAvaliadorCompra(); });
  $('#calc-av-qualidade')?.addEventListener('input', (e) => { avaliadorCompra.quality = Number(e.target.value) || 1; desenharAvaliadorCompra(); });
  $('#calc-av-potencia')?.addEventListener('change', (e) => { avaliadorCompra.potencia = Number(e.target.value) || 1; desenharAvaliadorCompra(); });
  $('#calc-av-shiny')?.addEventListener('change', (e) => { avaliadorCompra.shiny = e.target.checked; desenharAvaliadorCompra(); });
  $('#calc-av-zmove')?.addEventListener('change', (e) => { avaliadorCompra.tmElemental = e.target.checked; desenharAvaliadorCompra(); });
  $('#calc-av-aoe')?.addEventListener('change', (e) => { avaliadorCompra.tmAoe = e.target.checked; desenharAvaliadorCompra(); });
  for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) {
    $(`#calc-av-iv-${k}`)?.addEventListener('input', (e) => {
      avaliadorCompra.ivs[k] = Math.max(1, Math.min(32, Number(e.target.value) || 1));
      desenharAvaliadorCompra();
    });
  }
  $('#calc-av-preco')?.addEventListener('input', (e) => { avaliadorCompra.preco = e.target.value; desenharAvaliadorCompra(); });
  $('#calc-av-moeda')?.addEventListener('change', (e) => { avaliadorCompra.moeda = e.target.value; desenharAvaliadorCompra(); });

  $('#calc-filtro-apenas-bons')?.addEventListener('change', (e) => {
    calculadora.filtros.apenasBons = e.target.checked;
    desenharCalculadora();
  });

  $('#calc-filtro-local')?.addEventListener('change', (e) => {
    calculadora.filtros.local = e.target.value;
    desenharCalculadora();
  });

  $('#calc-filtro-funcao')?.addEventListener('change', (e) => {
    calculadora.filtros.funcao = e.target.value;
    desenharCalculadora();
  });

  $('#calc-filtro-ordenacao')?.addEventListener('change', (e) => {
    calculadora.filtros.ordenacao = e.target.value;
    desenharCalculadora();
  });

  $('#calc-busca-nome')?.addEventListener('input', (e) => {
    calculadora.filtros.busca = e.target.value.trim();
    desenharCalculadora();
  });

  $('#calc-btn-atualizar')?.addEventListener('click', () => desenharCalculadora());

  $('#calc-sim-escolher-especie')?.addEventListener('click', () => {
    if (typeof window.abrirEspecies === 'function') {
      window.abrirEspecies((esp) => {
        if (esp && esp.id) {
          calculadora.simulador.speciesId = esp.id;
          desenharSimulador();
        }
      });
    }
  });

  $('#calc-sim-qualidade')?.addEventListener('input', (e) => {
    calculadora.simulador.qualidade = Number(e.target.value);
    desenharSimulador();
  });

  document.querySelectorAll('.calc-presets-btn button[data-qualidade]').forEach((b) => {
    b.addEventListener('click', (e) => {
      calculadora.simulador.qualidade = Number(e.target.dataset.qualidade);
      desenharSimulador();
    });
  });

  document.querySelectorAll('#calc-sim-potencia-botoes button').forEach((b) => {
    b.addEventListener('click', (e) => {
      calculadora.simulador.potencia = Number(e.target.dataset.potencia);
      desenharSimulador();
    });
  });

  $('#calc-sim-shiny')?.addEventListener('change', (e) => {
    calculadora.simulador.shiny = e.target.checked;
    desenharSimulador();
  });

  $('#calc-sim-iv-min')?.addEventListener('click', () => {
    for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) calculadora.simulador.ivs[k] = 1;
    desenharSimulador();
  });

  $('#calc-sim-iv-med')?.addEventListener('click', () => {
    for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) calculadora.simulador.ivs[k] = 16;
    desenharSimulador();
  });

  $('#calc-sim-iv-max')?.addEventListener('click', () => {
    for (const k of ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed']) calculadora.simulador.ivs[k] = 32;
    desenharSimulador();
  });

  $('#calc-btn-abrir-comparador')?.addEventListener('click', () => abrirComparador());
  $('#calc-comparador-fechar')?.addEventListener('click', () => fecharComparador());
  $('#calc-comp-select-1')?.addEventListener('change', () => desenharComparacao());
  $('#calc-comp-select-2')?.addEventListener('change', () => desenharComparacao());

  $('#calc-btn-sugerir-equipe')?.addEventListener('click', () => abrirSugestaoEquipe());
  $('#calc-equipe-fechar')?.addEventListener('click', () => fecharSugestaoEquipe());
  $('#calc-equipe-select-conta')?.addEventListener('change', () => desenharSugestaoEquipeUI());

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      fecharComparador();
      fecharSugestaoEquipe();
    }
  });

  $('#calc-modal-comparador')?.addEventListener('click', (e) => {
    if (e.target.id === 'calc-modal-comparador') fecharComparador();
  });

  $('#calc-modal-equipe')?.addEventListener('click', (e) => {
    if (e.target.id === 'calc-modal-equipe') fecharSugestaoEquipe();
  });
}

function abrirComparador(pA = null, pB = null) {
  const todos = obterTodosPokemonsCapturados();
  if (!todos.length) {
    alert('Nenhum Pokémon capturado disponível para comparar.');
    return;
  }

  const modal = $('#calc-modal-comparador');
  if (!modal) return;

  const sel1 = $('#calc-comp-select-1');
  const sel2 = $('#calc-comp-select-2');
  if (!sel1 || !sel2) return;

  sel1.innerHTML = '';
  sel2.innerHTML = '';

  todos.forEach((pk) => {
    const desc = `[${pk.contaNome || 'Conta'}] ${pk.nome} #${pk.speciesId} (Nv.${pk.nivel || 1} | Nota ${pk.notaFinal.toFixed(2)} | Q:${pk.qualidade.toFixed(3)})`;
    const opt1 = el('option', { value: pk.uid }, desc);
    const opt2 = el('option', { value: pk.uid }, desc);
    sel1.appendChild(opt1);
    sel2.appendChild(opt2);
  });

  if (pA && pA.uid) {
    sel1.value = pA.uid;
  } else {
    sel1.value = todos[0].uid;
  }

  if (pB && pB.uid) {
    sel2.value = pB.uid;
  } else if (todos.length > 1) {
    const outro = todos.find(pk => pk.uid !== sel1.value) || todos[0];
    sel2.value = outro.uid;
  } else {
    sel2.value = sel1.value;
  }

  modal.hidden = false;
  desenharComparacao();
}

function fecharComparador() {
  const modal = $('#calc-modal-comparador');
  if (modal) modal.hidden = true;
}

function desenharComparacao() {
  const todos = obterTodosPokemonsCapturados();
  const sel1 = $('#calc-comp-select-1');
  const sel2 = $('#calc-comp-select-2');
  const container = $('#calc-comp-resultado');
  if (!sel1 || !sel2 || !container) return;

  const uid1 = sel1.value;
  const uid2 = sel2.value;
  const pkA = todos.find(p => p.uid === uid1);
  const pkB = todos.find(p => p.uid === uid2);

  if (!pkA || !pkB || !window.PokemonCalc) {
    container.innerHTML = '<p class="vazio">Selecione dois Pokémon para comparar.</p>';
    return;
  }

  const comp = window.PokemonCalc.compararPokemons(pkA, pkB);
  if (!comp) return;

  const renderCardComp = (pk, ehVencedor, lado) => {
    const finalForma = pk.melhorFormaFinal;
    const spriteEl = spriteDaEspecie(pk.speciesId, 'calc-comp-sprite');
    const evolSprite = spriteDaEspecie(finalForma.speciesId, 'calc-comp-evol-sprite');
    const corConta = CORES_CONTAS[pk.contaIndex % CORES_CONTAS.length];

    const ivKeys = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
    const ivRotulos = { hp: 'HP', atk: 'ATK', def: 'DEF', spAtk: 'SPA', spDef: 'SPD', speed: 'SPE' };

    const ivCols = ivKeys.map(k => {
      const diffInfo = comp.ivDiffs[k];
      const v = diffInfo[lado];
      const venceuStat = diffInfo.vencedor === lado;
      const perdeuStat = diffInfo.vencedor !== 'empate' && diffInfo.vencedor !== lado;
      return el('div', { class: `calc-comp-iv-col ${venceuStat ? 'melhor' : perdeuStat ? 'pior' : ''}` },
        el('span', { class: 'calc-comp-iv-stat-nome' }, ivRotulos[k]),
        el('b', { class: 'calc-comp-iv-val' }, String(v))
      );
    });

    return el('div', { class: `calc-comp-card-pokemon ${ehVencedor ? 'vencedor' : ''}` },
      ehVencedor ? el('div', { class: 'calc-comp-selo-vencedor' }, '🏆 Superior') : null,
      el('div', { class: 'calc-comp-poke-header' },
        el('div', { class: 'calc-comp-sprite-wrap' }, spriteEl),
        el('div', { class: 'calc-comp-poke-info' },
          el('h4', {},
            `${pk.nome} #${pk.speciesId}`,
            pk.shiny ? el('span', {}, ' ✨') : null
          ),
          el('div', { style: 'display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px;' },
            el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff;` }, pk.contaNome || `Conta ${pk.contaIndex + 1}`),
            el('span', { class: `calc-tag-funcao funcao-${pk.funcao?.id || 'dano_misto'}` }, pk.funcao?.rotulo || '⚡ Dano Misto'),
            el('span', { class: 'calc-badge-q' }, `Q: ${pk.qualidade.toFixed(3)}`),
            el('span', { class: 'calc-badge-p' }, `P${pk.potencia}`)
          )
        )
      ),
      el('div', { class: 'calc-comp-evolucao-bloco' },
        evolSprite,
        el('div', { class: 'calc-comp-evol-info' },
          el('span', { class: 'calc-comp-evol-nome' }, pk.ehFormaFinal ? 'Forma Final' : `Evolui para: ${finalForma.nome}`),
          el('span', { class: `calc-comp-evol-nota ${finalForma.notaFinal >= 3.5 ? '' : 'reprovada'}` },
            `Nota Final: ${finalForma.notaFinal.toFixed(3)}`
          )
        ),
        el('div', { style: 'text-align: right;' },
          el('small', { style: 'color: var(--texto-suave); font-size: 11px;' }, 'Nota Atual'),
          el('div', { style: 'font-weight: 700; font-size: 13px;' }, pk.notaAtual.toFixed(3))
        )
      ),
      el('div', { class: 'calc-comp-ivs-grid' }, ...ivCols)
    );
  };

  const cardA = renderCardComp(comp.a, comp.vencedor === 'a', 'a');
  const cardB = renderCardComp(comp.b, comp.vencedor === 'b', 'b');

  const grade = el('div', { class: 'calc-comp-grade' }, cardA, cardB);

  const resumoBanner = el('div', { class: 'calc-comp-resumo-banner' },
    el('span', { style: 'font-size: 20px;' }, '💡'),
    el('span', {}, comp.resumo)
  );

  container.innerHTML = '';
  container.appendChild(grade);
  container.appendChild(resumoBanner);
}

function abrirSugestaoEquipe(contaIndex = null) {
  const modal = $('#calc-modal-equipe');
  if (!modal) return;

  const selConta = $('#calc-equipe-select-conta');
  if (selConta) {
    selConta.innerHTML = '';
    const optTodas = el('option', { value: '-1' }, 'Todas as Contas Juntas');
    selConta.appendChild(optTodas);
    contas.forEach((c, idx) => {
      const nome = config?.contas?.[idx]?.nome || `Conta ${idx + 1}`;
      selConta.appendChild(el('option', { value: String(idx) }, nome));
    });

    if (contaIndex != null) {
      selConta.value = String(contaIndex);
    } else if (calculadora.filtros.conta >= 0) {
      selConta.value = String(calculadora.filtros.conta);
    } else {
      selConta.value = '-1';
    }
  }

  modal.hidden = false;
  desenharSugestaoEquipeUI();
}

function fecharSugestaoEquipe() {
  const modal = $('#calc-modal-equipe');
  if (modal) modal.hidden = true;
}

function desenharSugestaoEquipeUI() {
  const container = $('#calc-equipe-conteudo');
  const selConta = $('#calc-equipe-select-conta');
  if (!container || !window.PokemonCalc) return;

  const contaEscolhida = selConta ? Number(selConta.value) : -1;
  let pks = obterTodosPokemonsCapturados();
  if (contaEscolhida >= 0) {
    pks = pks.filter(p => p.contaIndex === contaEscolhida);
  }

  if (!pks.length) {
    container.innerHTML = '<p class="vazio" style="padding: 30px; text-align: center;">Nenhum Pokémon capturado encontrado para esta seleção de conta.</p>';
    return;
  }

  const modo = calculadora.modoEquipe || 'atual';
  const sugestao = window.PokemonCalc.sugerirEquipe(pks, { modo });
  container.innerHTML = '';

  // 1. Barra de Seleção de Critério / Modo
  const barraModos = el('div', { class: 'calc-equipe-modos-bar' },
    el('div', { class: 'calc-equipe-modos-tit' },
      el('span', { style: 'font-size: 16px;' }, '🎯'),
      el('span', {}, 'Critério da Sugestão:')
    ),
    el('div', { class: 'calc-equipe-modos-botoes' },
      el('button', {
        class: `calc-btn-modo-equipe ${modo === 'atual' ? 'ativo' : ''}`,
        onclick: () => {
          calculadora.modoEquipe = 'atual';
          desenharSugestaoEquipeUI();
        }
      }, '⚡ Poder & Nível Atual (Pronto para Hunts)'),
      el('button', {
        class: `calc-btn-modo-equipe ${modo === 'potencial' ? 'ativo' : ''}`,
        onclick: () => {
          calculadora.modoEquipe = 'potencial';
          desenharSugestaoEquipeUI();
        }
      }, '🌟 Potencial Máximo (Meta de Treino Lv 100+)')
    )
  );
  container.appendChild(barraModos);

  // 2. Painel de Destaque do Lead de Farm (Duplo ou Único)
  if (sugestao.comparativoFarm && !sugestao.comparativoFarm.mesmoLead) {
    const lAtual = sugestao.farmLeadAtual;
    const lPot = sugestao.farmLeadPotencial;
    const comp = sugestao.comparativoFarm;

    const spriteAtual = spriteDaEspecie(lAtual.melhorFormaFinal?.speciesId || lAtual.speciesId, 'calc-farm-duplo-sprite');
    const spritePot = spriteDaEspecie(lPot.melhorFormaFinal?.speciesId || lPot.speciesId, 'calc-farm-duplo-sprite');

    const corContaAtual = CORES_CONTAS[lAtual.contaIndex % CORES_CONTAS.length];
    const corContaPot = CORES_CONTAS[lPot.contaIndex % CORES_CONTAS.length];

    const cardAtual = el('div', { class: 'calc-card-farm-duplo card-farm-atual' },
      el('div', { class: 'calc-farm-duplo-badge-topo badge-ouro' }, '🌾 LEAD RECOMENDADO PARA FARM AGORA'),
      el('div', { class: 'calc-farm-duplo-header' },
        spriteAtual,
        el('div', { class: 'calc-farm-duplo-titulos' },
          el('h4', { class: 'calc-farm-duplo-nome' },
            `${lAtual.nome} #${lAtual.speciesId}${lAtual.shiny ? ' ✨' : ''}`,
            el('span', { class: 'calc-tag-conta', style: `background: ${corContaAtual}; color: #fff; font-size: 10px; margin-left: 6px;` }, lAtual.contaNome || `Conta ${lAtual.contaIndex + 1}`)
          ),
          el('div', { class: 'calc-farm-duplo-pills' },
            el('span', { class: 'calc-pill-nivel' }, `Nv. ${lAtual.nivel}`),
            el('span', { class: 'calc-pill-dano' }, `⚔️ Dano: ${lAtual.danoAtual || 0}`),
            el('span', { class: 'calc-pill-vel' }, `⚡ Vel: ${lAtual.speedAtual || 0}`),
            el('span', { class: 'calc-pill-poder' }, `💥 Poder Farm: ${lAtual.poderFarmAtual || 0}`)
          )
        )
      ),
      el('p', { class: 'calc-farm-duplo-motivo' }, sugestao.motivoFarmAtual)
    );

    const cardPot = el('div', { class: 'calc-card-farm-duplo card-farm-potencial' },
      el('div', { class: 'calc-farm-duplo-badge-topo badge-ciano' }, '🚀 MAIOR POTENCIAL SE UPAR NO MESMO NÍVEL'),
      el('div', { class: 'calc-farm-duplo-header' },
        spritePot,
        el('div', { class: 'calc-farm-duplo-titulos' },
          el('h4', { class: 'calc-farm-duplo-nome' },
            `${lPot.nome} #${lPot.speciesId}${lPot.shiny ? ' ✨' : ''}`,
            el('span', { class: 'calc-tag-conta', style: `background: ${corContaPot}; color: #fff; font-size: 10px; margin-left: 6px;` }, lPot.contaNome || `Conta ${lPot.contaIndex + 1}`)
          ),
          el('div', { class: 'calc-farm-duplo-pills' },
            el('span', { class: 'calc-pill-nivel' }, `Nv. ${lPot.nivel}`),
            el('span', { class: 'calc-pill-nota' }, `⭐ Nota ${lPot.notaFinal.toFixed(2)}`),
            el('span', { class: 'calc-pill-projecao' }, `Projeção Nv. ${comp.leadPotencial.nivelComparado}: ⚔️ ${comp.leadPotencial.danoProjetado} (+${comp.leadPotencial.diffDanoPct}%) · ⚡ ${comp.leadPotencial.speedProjetada}`)
          )
        )
      ),
      el('p', { class: 'calc-farm-duplo-motivo' }, sugestao.motivoFarmPotencial)
    );

    const bannerDuplo = el('div', { class: 'calc-banner-farm-duplo-wrap' },
      el('div', { class: 'calc-banner-farm-duplo-grid' }, cardAtual, cardPot),
      el('div', { class: 'calc-banner-farm-duplo-resumo' },
        el('span', { style: 'font-size: 18px;' }, '💡'),
        el('span', {}, comp.texto)
      )
    );
    container.appendChild(bannerDuplo);
  } else if (sugestao.farmLead) {
    const lead = sugestao.farmLead;
    const leadSprite = spriteDaEspecie(lead.melhorFormaFinal?.speciesId || lead.speciesId, 'calc-farm-lead-sprite');
    const corConta = CORES_CONTAS[lead.contaIndex % CORES_CONTAS.length];

    const bannerFarm = el('div', { class: 'calc-banner-farm-lead' },
      leadSprite,
      el('div', { class: 'calc-farm-lead-info' },
        el('span', { class: 'calc-farm-lead-tag' }, '🌾 LEAD ABSOLUTO DE FARM & RUSH'),
        el('h3', { class: 'calc-farm-lead-nome' },
          `${lead.nome} #${lead.speciesId}`,
          lead.shiny ? el('span', {}, ' ✨') : null,
          el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff; font-size: 11px; margin-left: 6px;` }, lead.contaNome || `Conta ${lead.contaIndex + 1}`)
        ),
        el('p', { class: 'calc-farm-lead-motivo' }, sugestao.motivoFarm),
        el('div', { style: 'display: flex; gap: 10px; margin-top: 6px; font-size: 12px; color: #fde047; flex-wrap: wrap;' },
          el('span', {}, `Nv. ${lead.nivel}`),
          el('span', {}, `⚔️ Dano: ${lead.danoAtual || 0}`),
          el('span', {}, `⚡ Vel: ${lead.speedAtual || 0}`),
          el('span', {}, `⭐ Nota Projetada: ${lead.notaFinal.toFixed(2)}`),
          el('span', {}, `🎯 Função: ${lead.funcao?.rotulo || 'Dano'}`)
        )
      )
    );
    container.appendChild(bannerFarm);
  }

  // 3. Barra de Resumo e Classificação Geral da Equipe
  const resumoBar = el('div', { class: 'calc-equipe-resumo-bar' },
    el('span', {}, `Equipe Sugerida (${sugestao.slots.length}/6 Pokémons) — Modo: ${modo === 'atual' ? '⚡ Poder Atual' : '🌟 Potencial Máximo'}`),
    el('span', { class: 'calc-equipe-tier-badge' }, `Classificação: ${sugestao.tier} (Média ${sugestao.notaMedia.toFixed(2)})`)
  );
  container.appendChild(resumoBar);

  // 4. Grade dos 6 Slots da Equipe
  const slotsGrid = el('div', { class: 'calc-grid-equipe-slots' },
    ...sugestao.slots.map((slot) => {
      const p = slot.pokemon;
      const finalForma = p.melhorFormaFinal;
      const sprite = spriteDaEspecie(finalForma.speciesId, 'calc-slot-sprite');
      const corConta = CORES_CONTAS[p.contaIndex % CORES_CONTAS.length];

      const upgradeEl = slot.upgradeDisponivel
        ? el('div', { class: 'calc-slot-upgrade-aviso' },
            el('span', { class: 'calc-slot-upgrade-ico' }, '💡'),
            el('span', { class: 'calc-slot-upgrade-txt' }, slot.upgradeDisponivel.mensagem)
          )
        : null;

      return el('div', { class: 'calc-slot-card' },
        el('div', { class: 'calc-slot-header' },
          el('span', { class: 'calc-slot-papel' }, slot.papelNome),
          el('span', { class: 'calc-tag-conta', style: `background: ${corConta}; color: #fff; font-size: 10px;` }, p.contaNome || `Conta ${p.contaIndex + 1}`)
        ),
        el('div', { class: 'calc-slot-corpo' },
          sprite,
          el('div', { class: 'calc-slot-dados' },
            el('div', { style: 'display: flex; justify-content: space-between; align-items: center;' },
              el('span', { class: 'calc-slot-nome' }, `${p.nome} #${p.speciesId}${p.shiny ? ' ✨' : ''}`),
              el('span', { class: 'calc-slot-nivel' }, `Nv. ${p.nivel}`)
            ),
            el('div', { style: 'display: flex; gap: 6px; align-items: center; margin: 2px 0;' },
              el('span', { class: 'calc-slot-nota' }, `Nota ${finalForma.notaFinal.toFixed(2)} (${finalForma.nome})`),
              el('span', { class: `calc-tag-funcao funcao-${p.funcao?.id || 'dano_misto'}`, style: 'font-size: 10px; padding: 1px 5px;' }, p.funcao?.rotulo || '⚡ Dano Misto')
            ),
            el('div', { class: 'calc-slot-mini-stats' },
              el('span', {}, `⚔️ ${p.danoAtual || 0}`),
              el('span', {}, `⚡ ${p.speedAtual || 0}`),
              el('span', {}, `🛡️ ${p.defAtual || 0}`)
            )
          )
        ),
        el('p', { class: 'calc-slot-desc' }, slot.descricao),
        upgradeEl
      );
    })
  );
  container.appendChild(slotsGrid);
}

window.calculadora = calculadora;
window.aoAbrirCalculadora = aoAbrirCalculadora;
window.desenharCalculadora = desenharCalculadora;
window.desenharSimulador = desenharSimulador;
window.ativarAbaCalculadora = ativarAbaCalculadora;
window.inicializarCalculadoraUI = inicializarCalculadoraUI;
window.obterTodosPokemonsCapturados = obterTodosPokemonsCapturados;
window.abrirComparador = abrirComparador;
window.fecharComparador = fecharComparador;
window.abrirSugestaoEquipe = abrirSugestaoEquipe;
window.fecharSugestaoEquipe = fecharSugestaoEquipe;
window.desenharSugestaoEquipeUI = desenharSugestaoEquipeUI;
