// O que mudou em cada versão. A central mostra um cartão com as versões novas desde a última que você
// viu (uma vez por versão). Para a próxima atualização: acrescente a versão no topo da lista.
window.NOVIDADES = [
  {
    versao: '1.2.0',
    itens: [
      ['🗼 Torre Eterna Inteligente', 'Troca automática do Pokémon ativo pela melhor vantagem de tipo contra os inimigos do andar, escolha direcionada de qual Pokémon recebe a recompensa do chefe (Reviver / AoE), previsão de probabilidade por andar baseada na rotação/equipe e resposta automática das escolhas.'],
      ['📈 Gráficos de Rendimento ao Vivo & Layouts de Tela', 'Dashboard com gráfico temporal multi-contas (XP/h, Lucro/h e Abates/h), ranking comparativo e minicurvas por conta, além de 6 layouts de exibição na aba Jogo (2×2, Colunas, Linhas, 1+3 Destaque e Tela Cheia) com zoom automático.'],
      ['🔴 Captura em Tela Única com Switches', 'Todos os controles de Captura, Top Catch, Farm de Drops, Prey por região, Passe Diário, Bosses/Safari, Fila PvP, Raid, Showdown, Treinador e Fila /hunt reunidos em uma única tela por conta com switches individuais.'],
      ['⚡ Modo Leve de Lives & Consultor de Mercado', 'Lives em segundo plano via protocolo sem abrir vídeo pesado (0% GPU) com multi-seleção de bônus (XP, Captura, Shiny, Drops) e nova sub-aba 🧠 Consultor no Mercado com análise da carteira e extensão de anúncios (< 6h).'],
      ['🎯 Sniper de Mercado Revisado', 'Suporte completo aos eventos oficiais de sorteio (mktSorteio e sorteioUi), varredura ordenada pelos mais baratos + recentes, filtro de anúncios próprios e alertas de saúde de farm no Telegram.']
    ]
  },
  {
    versao: '1.1.0',
    itens: [
      ['💎 Farm de Drops na Outland (Aba Captura)', 'Novo modo dedicado para farmar Boss Tokens, Fragmentos e Osso do Sacrifício: escolhe automaticamente rotas seguras 4× (ou 2×) ou um Pokémon específico da Outland, sobe sozinho para o maior degrau desbloqueado ao upar e avisa no Telegram.'],
      ['📊 Relatório Horário & Coleção no Telegram', 'Resumo por conta e consolidado agora inclui avanço de nível (+X nv), XP para o próximo nível, saldos de Coins/Gemas/Bolas, buffs ativos com tempo restante, status de Top Catch/Sniper e aviso imediato quando um Pokémon vai para a Coleção.'],
      ['🧮 Nova Calculadora de Status & Compra', 'Simulador direto para projetar qualquer Pokémon do nível atual até o Nv 2.000 (inclusive colando ficha/IVs direto do jogo), comparando o potencial real de PvE e valor de mercado antes de comprar.'],
      ['⚡ Calibração de Hunts & Shiny/h + Kick', 'Previsões de captura, tempo por Shiny visto e seleção de rotas alinhadas aos dados reais do servidor, além de verificação automática de login/status online das lives na Kick pela extensão.'],
      ['🧹 Remoção do Painel Local de Celular', 'Removido o servidor local antigo de controle pelo celular, mantendo o foco total na automação e controle via Telegram.']
    ]
  },
  {
    versao: '1.0.0',
    itens: [
      ['🤖 Telegram Interativo, Relatório & Retorno de Compra', 'Relatório periódico automático (rota, gold/h, XP/h, XP p/ próximo nível e raros), aprovação de ofertas do Sniper direto pelo Telegram (botões ou "sim"/"não") com valor estimado, vendas 24h, tipo e retorno de sorteio/compra.'],
      ['🌟 Filtro Main (500+) & Filtro por Tipo no Sniper', 'Classificação pelo ATK/SP.ATK de nascimento na evolução final (preset +Main 500+), filtro por Tipo de Pokémon (Ginásio) e limiar de aprovação por preço (abaixo compra auto, acima pergunta).'],
      ['🎨 Novo Layout + Sniper, Captura & Config por Conta', 'Interface renovada em estilo pixel art oficial, abas individuais por conta, Resumo do Sniper com gráficos de sorteio e Captura integrada ao Top Catch em 3 colunas.'],
      ['🔄 Atualização Automática (GitHub Releases)', 'App configurado para buscar e instalar novas versões automaticamente direto do repositório oficial da equipe.']
    ]
  },
  {
    versao: '0.6.8',
    itens: [
      ['✨ Caça Shiny durante Buff (Top Catch)', 'Na aba Captura (⚙️ Opções do Top Catch), marque "Pausar Top Catch no Buff Shiny" e digite o nome do Pokémon alvo (ex.: Slakoth). Quando o buff Shiny Lure (marcos de 200/300/400) ativar, a conta pausa o Top Catch, vai para o mapa do alvo e volta automaticamente ao terminar o buff.'],
      ['🏆 Top Catch: 1º Nível → 2º 4× → 3º 2×', 'As rotas agora seguem ordem de nível primeiro, depois 4× e 2×, sem pular de nível antes de completar todas as espécies do mapa (tempo máx. padrão "Sem limite"), com watchdog anti-travamento e bloco "🕒 Últimas Capturas".'],
      ['🎯 Sniper Multi-Conta, "Ambos" e Peso dos Stats', 'Anúncios iguais que casam em mais de uma conta ficam agrupados em 1 card com seletor de conta e botão "Ambos". Os cards e detalhes também mostram o peso de cada stat na nota (soma de nascimento).'],
      ['📺 Lives (Twitch & Kick) + Anti-Tela Azul', 'Seleção de canais e resolução mínima (160p30) na Twitch e Kick, resgate automático de bônus (+15% XP/Captura/Shiny) nas duas plataformas e aceleração de GPU desativada por padrão no Windows para evitar tela azul.'],
      ['🛍️ Loja no Jogo & Carregamento Limpo', 'Pausa as varreduras do Sniper enquanto você usa a loja/mercado dentro do jogo e limpa cache/Service Worker das contas ao abrir ou clicar em ↻ (mantendo o login).']
    ]
  },
  {
    versao: '0.4.3',
    itens: [
      ['💥 Rotas com Fraqueza Dupla (4×)', 'O recomendador de hunts agora analisa Fraquezas Duplas (4× de dano, 5.5× amplificado no jogo) e prioriza rotas de 1-hit kill com 0 dano recebido.'],
      ['⚡ Escolha Inteligente de Investida', 'A investida de auto-ataque agora escolhe automaticamente o melhor tipo entre os tipos do seu pokémon (ex: Terra contra Elétrico em vez de Fogo).'],
      ['📊 Coluna e Filtro 4× na Central', 'Nova coluna de Vantagem na tabela, selos de 4× nos cards de Top XP/Ouro e filtro "💥 Só 4× (Fraqueza Dupla)" com ordenação dedicada.']
    ]
  },
  {
    versao: '0.4.2',
    itens: [
      ['🔊 Sinais Sonoros Inteligentes', 'Sinais sonoros distintos e cristalinos para Shiny, Drops Raros, Sniper, Captura/Top Catch e Alertas.'],
      ['🔇 Silenciamento do Jogo', 'Opção de mutar os sons genéricos e repetitivos dos jogos para ouvir apenas os avisos da Central.'],
      ['⚙️ Painel de Sons', 'Controle de volume geral, testes instantâneos e chaves liga/desliga individuais para cada evento na Configuração.']
    ]
  },
  {
    versao: '0.4.1',
    itens: [
      ['🏆 Farm Top Catch', 'Automação semanal de captura rota por rota de espécies únicas.'],
      ['🎯 Correção da Pokébola', 'Lançamento e reposição sincronizados para Ultra Ball e outras bolas.'],
      ['🗺️ Outland no Top Catch', 'Rotas de Outland agora são incluídas no ciclo semanal após Kanto (Nv 150+).']
    ]
  },
  {
    versao: '0.3.2',
    itens: [
      ['Controle pelo celular', 'No painel do celular, o botão Controlar em cada conta: trocar a hunt, ativar pokémon ou pôr no time, usar e descartar itens da mochila, ir ao Centro e curar, e ligar ou desligar o sniper e a captura. Tudo acontece na conta, no PC, na hora. Compra e venda no mercado ficam fora do celular.'],
      ['Hunts por região', 'No celular, todas as hunts aparecem separadas por região, como no mapa do jogo, com cadeado nas que ainda estão bloqueadas.'],
      ['Downloads', 'A Config mostra, discreto ao lado da versão, quantas vezes o PokeIdle Central foi baixado no GitHub.']
    ]
  },
  {
    versao: '0.3.0',
    itens: [
      ['Grátis e de código aberto', 'O PokeIdle Central agora é grátis e de código aberto (GPL-3.0): sem ativação, com o código no GitHub. Também roda no Linux.'],
      ['Histórico do mercado', 'Suas compras e sorteios ficam guardados entre aberturas, com filtros e o total gasto. E o Mercado mostra as vendas recentes e os itens mais vendidos nas últimas 24 h.'],
      ['Preços com data', 'Cada preço do Mercado mostra quando foi lido e diferencia "sem oferta", "não lido" e "desatualizado".'],
      ['Painel no celular', 'Na Config, ligue o painel e escaneie o QR: os números das contas no celular, na mesma rede Wi-Fi, só para ver.'],
      ['Tela', 'Escala da interface (Automático, 100%, 90%, 80%, 75%) e a janela abre onde você deixou.'],
      ['Lives', 'Botões "Abrir só Twitch" e "Abrir só Kick".'],
      ['Golden Potion', 'A reposição automática agora compra a Golden Potion (2.500 Coins).'],
      ['Correções', 'Hunts com os pokémons e formas novas do jogo; Fragmento de Bicicleta volta a contar no Dashboard; regra de item pelo nome no Sniper (ex.: AoE TM Disk Piece); o Sniper reserva o saldo entre compras. A compra de diamantes saiu, porque o jogo tirou os diamantes do mercado.']
    ]
  },
  {
    versao: '0.2.32',
    itens: [
      ['Reposição de poção', 'Corrigido: a poção não era comprada quando o estoque chegava a zero. Agora a reposição lê o estoque igual ao jogo e compra mesmo com 0.'],
      ['Hunts no padrão novo do jogo', 'A aba Hunts usa as regiões do mapa atual (Kanto, Outland, Johto, Hoenn, Sinnoh, Unova, Kalos, Alola, Galar e Paldea), com filtro de nível e XP/h calculado com a XP de cada espécie.'],
      ['Ficha da hunt', 'Clique numa hunt para ver as fraquezas e resistências do pokémon principal, os drops de cada espécie com a chance e os raros: na Outland pelo seu degrau, e o Fragmento de Ovo Shiny de Unova em diante.']
    ]
  },
  {
    versao: '0.2.31',
    itens: [
      ['Reposição automática', 'Na aba Captura, cada conta pode comprar bola e poção sozinha na loja do jogo, por Coins, quando o estoque ficar abaixo do número que você escolher. Escolha qual bola e qual poção, a quantidade de cada compra e quantas vezes pode comprar (0 = sempre que precisar). Só compra se tiver Coins para o lote inteiro.'],
      ['Registro de compras', 'A compra de diamantes no Sniper agora aparece completa no Registro, com quantidade, nome e preço.']
    ]
  },
  {
    versao: '0.2.3',
    itens: [
      ['Bola na hora', 'Na aba Captura, a bola agora sai no instante em que o pokémon cai, como o "Lançar sem Parar" do VIP. Mesmo matando rápido, nenhum caído fica sem bola, e o rodapé avisa se algum escapar.'],
      ['Mercado só com itens raros', 'A tabela de preços mostra só Boxes, Casas, Bicicletas, Skins, Fragmentos, Boss Tokens, Tickets e Diamantes, com filtro por categoria e os mais baratos em relação à média primeiro.'],
      ['Diamantes', 'O preço do diamante (por unidade, em Coins e em Gemas) aparece no Mercado, e o Sniper ganhou o tipo de regra "Diamantes": teto por diamante ou abaixo da média, com compra parcial do lote.']
    ]
  },
  {
    versao: '0.2.2',
    itens: [
      ['Aba Captura', 'Lança uma bola em cada pokémon derrotado enquanto ele está caído no chão, em cada conta. Escolha "Jogar até capturar" (desliga sozinho na primeira captura) ou "Jogar pra sempre", e a bola, puxando a quantidade do inventário. Funciona com o app minimizado, em qualquer aba.'],
      ['Abre na aba Jogo', 'O app agora abre sempre na aba Jogo, para as contas carregarem e a verificação anti-robô aparecer.'],
      ['Ícone da Super Ball', 'A Super Ball voltou a aparecer com o ícone certo no Dashboard.'],
      ['Novidades', 'Este cartão: depois de cada atualização ele mostra o que mudou.']
    ]
  },
  {
    versao: '0.2.1',
    itens: [
      ['Sem notificações do Windows', 'Ofertas do radar esperando aprovação aparecem como um número na aba Mercado.'],
      ['Procurar atualização', 'Na aba Config, um botão para procurar versão nova na hora.']
    ]
  },
  {
    versao: '0.2.0',
    itens: [
      ['Instalador', 'O app vem com instalador e atualização automática.'],
      ['Visual novo', 'Tema escuro, Dashboard 2×2 sem rolagem, imagens da Pokédex e janela com cantos arredondados.']
    ]
  }
];
