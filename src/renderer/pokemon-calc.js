// Módulo universal de cálculo de notas, projeção de evoluções, Megas e vocação (Farm vs PvP).
// Compatível com Node.js (CommonJS) e navegador (window.PokemonCalc).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PokemonCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STAT_KEYS = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
  const EXPO_QUALIDADE = { hp: 0.95, atk: 0.8, def: 0.8, spAtk: 0.8, spDef: 0.8, speed: 0.95 };
  const BONUS_POTENCIA = [0, 0.05, 0.1, 0.25, 1];
  const multPotencia = (n) => 1 + (BONUS_POTENCIA[(Math.round(n) || 1) - 1] ?? 0);
  const multDeNascenca = (potencia, shiny) => multPotencia(potencia) * (shiny ? 3 : 1);
  const REF_BASE = { hp: 80, atk: 80, def: 80, spAtk: 80, spDef: 80, speed: 80 };
  const GANHO_MIN_EVOLUCAO = 0.1;
  const NOTA_MINIMA_VALE_A_PENA = 3.5;

  const EVOLUCOES_RAMIFICADAS = {"25":[{"para":26,"nivel":80},{"para":4026,"nivel":43100}],"44":[{"para":45,"nivel":70},{"para":182,"nivel":50}],"61":[{"para":62,"nivel":80},{"para":186,"nivel":70}],"79":[{"para":80,"nivel":60},{"para":199,"nivel":1000}],"102":[{"para":103,"nivel":100},{"para":4103,"nivel":34650}],"104":[{"para":105,"nivel":50},{"para":4105,"nivel":34650}],"109":[{"para":110,"nivel":60},{"para":5110,"nivel":69300}],"123":[{"para":212,"nivel":80},{"para":900,"nivel":27500}],"133":[{"para":134,"nivel":80,"fixo":true},{"para":135,"nivel":80,"fixo":true},{"para":136,"nivel":80,"fixo":true},{"para":196,"nivel":80,"fixo":true},{"para":197,"nivel":80,"fixo":true},{"para":470,"nivel":80,"fixo":true},{"para":471,"nivel":80,"fixo":true},{"para":700,"nivel":80,"fixo":true}],"156":[{"para":157,"nivel":80},{"para":6157,"nivel":86150}],"236":[{"para":237,"nivel":60},{"para":106,"nivel":60},{"para":107,"nivel":60}],"265":[{"para":266,"nivel":650},{"para":268,"nivel":500}],"281":[{"para":282,"nivel":100},{"para":475,"nivel":1500}],"290":[{"para":291,"nivel":700},{"para":292,"nivel":500}],"361":[{"para":362,"nivel":80},{"para":478,"nivel":1250}],"366":[{"para":367,"nivel":700},{"para":368,"nivel":550}],"412":[{"para":413,"nivel":2000},{"para":414,"nivel":1250},{"para":8413,"nivel":2000},{"para":9413,"nivel":2000}],"439":[{"para":122,"nivel":80},{"para":5122,"nivel":64000}],"502":[{"para":503,"nivel":100},{"para":6503,"nivel":86150}],"548":[{"para":549,"nivel":100},{"para":6549,"nivel":69300}],"550":[{"para":902,"nivel":69300},{"para":8902,"nivel":69300}],"627":[{"para":628,"nivel":100},{"para":6628,"nivel":69300}],"646":[{"para":8646,"nivel":8600},{"para":9646,"nivel":8600}],"704":[{"para":705,"nivel":40},{"para":6705,"nivel":64000}],"712":[{"para":713,"nivel":100},{"para":6713,"nivel":69300}],"723":[{"para":724,"nivel":100},{"para":6724,"nivel":86150}],"744":[{"para":745,"nivel":34650},{"para":8745,"nivel":34650},{"para":9745,"nivel":34650}],"790":[{"para":791,"nivel":7500},{"para":792,"nivel":7500}],"840":[{"para":841,"nivel":30450},{"para":842,"nivel":26150},{"para":1011,"nivel":40000}],"898":[{"para":8898,"nivel":64950},{"para":9898,"nivel":64950}],"935":[{"para":936,"nivel":120550},{"para":937,"nivel":120550}],"1017":[{"para":9017,"nivel":160300},{"para":8017,"nivel":160300},{"para":12017,"nivel":160300}],"5079":[{"para":5080,"nivel":69300},{"para":5199,"nivel":69300}],"13265":[{"para":266,"nivel":650},{"para":268,"nivel":500}],"13281":[{"para":282,"nivel":100},{"para":475,"nivel":1500}],"13290":[{"para":291,"nivel":700},{"para":292,"nivel":500}],"13361":[{"para":362,"nivel":80},{"para":478,"nivel":1250}],"13366":[{"para":367,"nivel":700},{"para":368,"nivel":550}]};
  const MEGAS_POR_DEX = {"3":[{"id":3003,"dex":3,"nome":"Mega Venusaur","pedra":"Venusaurite","tipos":["GRASS","POISON"],"bases":{"hp":80,"atk":100,"def":123,"spAtk":122,"spDef":120,"speed":80}}],"6":[{"id":3006,"dex":6,"nome":"Mega Charizard Y","pedra":"Charizardite Y","tipos":["FIRE","FLYING"],"bases":{"hp":78,"atk":104,"def":78,"spAtk":159,"spDef":115,"speed":100}},{"id":9006,"dex":6,"nome":"Mega Charizard X","pedra":"Charizardite X","tipos":["FIRE","DRAGON"],"bases":{"hp":78,"atk":130,"def":111,"spAtk":130,"spDef":85,"speed":100}}],"9":[{"id":3009,"dex":9,"nome":"Mega Blastoise","pedra":"Blastoisinite","tipos":["WATER"],"bases":{"hp":79,"atk":103,"def":120,"spAtk":135,"spDef":115,"speed":78}}],"15":[{"id":3015,"dex":15,"nome":"Mega Beedrill","pedra":"Beedrillite","tipos":["BUG","POISON"],"bases":{"hp":65,"atk":150,"def":40,"spAtk":15,"spDef":80,"speed":145}}],"18":[{"id":3018,"dex":18,"nome":"Mega Pidgeot","pedra":"Pidgeotite","tipos":["NORMAL","FLYING"],"bases":{"hp":83,"atk":80,"def":80,"spAtk":135,"spDef":80,"speed":121}}],"26":[{"id":3026,"dex":26,"nome":"Mega Raichu Y","pedra":"Raichunite Y","tipos":["ELECTRIC"],"bases":{"hp":60,"atk":100,"def":55,"spAtk":160,"spDef":80,"speed":130}},{"id":9026,"dex":26,"nome":"Mega Raichu X","pedra":"Raichunite X","tipos":["ELECTRIC"],"bases":{"hp":60,"atk":135,"def":95,"spAtk":90,"spDef":95,"speed":110}}],"36":[{"id":3036,"dex":36,"nome":"Mega Clefable","pedra":"Clefablite","tipos":["FAIRY","FLYING"],"bases":{"hp":95,"atk":80,"def":93,"spAtk":135,"spDef":110,"speed":70}}],"65":[{"id":3065,"dex":65,"nome":"Mega Alakazam","pedra":"Alakazite","tipos":["PSYCHIC"],"bases":{"hp":55,"atk":50,"def":65,"spAtk":175,"spDef":105,"speed":150}}],"71":[{"id":3071,"dex":71,"nome":"Mega Victreebel","pedra":"Victreebelite","tipos":["GRASS","POISON"],"bases":{"hp":80,"atk":125,"def":85,"spAtk":135,"spDef":95,"speed":70}}],"80":[{"id":3080,"dex":80,"nome":"Mega Slowbro","pedra":"Slowbronite","tipos":["WATER","PSYCHIC"],"bases":{"hp":95,"atk":75,"def":180,"spAtk":130,"spDef":80,"speed":30}}],"94":[{"id":3094,"dex":94,"nome":"Mega Gengar","pedra":"Gengarite","tipos":["GHOST","POISON"],"bases":{"hp":60,"atk":65,"def":80,"spAtk":170,"spDef":95,"speed":130}}],"115":[{"id":3115,"dex":115,"nome":"Mega Kangaskhan","pedra":"Kangaskhanite","tipos":["NORMAL"],"bases":{"hp":105,"atk":125,"def":100,"spAtk":60,"spDef":100,"speed":100}}],"121":[{"id":3121,"dex":121,"nome":"Mega Starmie","pedra":"Starminite","tipos":["WATER","PSYCHIC"],"bases":{"hp":60,"atk":140,"def":105,"spAtk":130,"spDef":105,"speed":120}}],"127":[{"id":3127,"dex":127,"nome":"Mega Pinsir","pedra":"Pinsirite","tipos":["BUG","FLYING"],"bases":{"hp":65,"atk":155,"def":120,"spAtk":65,"spDef":90,"speed":105}}],"130":[{"id":3130,"dex":130,"nome":"Mega Gyarados","pedra":"Gyaradosite","tipos":["WATER","DARK"],"bases":{"hp":95,"atk":155,"def":109,"spAtk":70,"spDef":130,"speed":81}}],"142":[{"id":3142,"dex":142,"nome":"Mega Aerodactyl","pedra":"Aerodactylite","tipos":["ROCK","FLYING"],"bases":{"hp":80,"atk":135,"def":85,"spAtk":70,"spDef":95,"speed":150}}],"149":[{"id":3149,"dex":149,"nome":"Mega Dragonite","pedra":"Dragonitite","tipos":["DRAGON","FLYING"],"bases":{"hp":91,"atk":124,"def":115,"spAtk":145,"spDef":125,"speed":100}}],"150":[{"id":3150,"dex":150,"nome":"Mega Mewtwo Y","pedra":"Mewtwonite Y","tipos":["PSYCHIC"],"bases":{"hp":106,"atk":150,"def":70,"spAtk":194,"spDef":120,"speed":140}},{"id":9150,"dex":150,"nome":"Mega Mewtwo X","pedra":"Mewtwonite X","tipos":["PSYCHIC","FIGHTING"],"bases":{"hp":106,"atk":190,"def":100,"spAtk":154,"spDef":100,"speed":130}}],"154":[{"id":3154,"dex":154,"nome":"Mega Meganium","pedra":"Meganiumite","tipos":["GRASS","FAIRY"],"bases":{"hp":80,"atk":92,"def":115,"spAtk":143,"spDef":115,"speed":80}}],"160":[{"id":3160,"dex":160,"nome":"Mega Feraligatr","pedra":"Feraligite","tipos":["WATER","DRAGON"],"bases":{"hp":85,"atk":160,"def":125,"spAtk":89,"spDef":93,"speed":78}}],"181":[{"id":3181,"dex":181,"nome":"Mega Ampharos","pedra":"Ampharosite","tipos":["ELECTRIC","DRAGON"],"bases":{"hp":90,"atk":95,"def":105,"spAtk":165,"spDef":110,"speed":45}}],"208":[{"id":3208,"dex":208,"nome":"Mega Steelix","pedra":"Steelixite","tipos":["STEEL","GROUND"],"bases":{"hp":75,"atk":125,"def":230,"spAtk":55,"spDef":95,"speed":30}}],"212":[{"id":3212,"dex":212,"nome":"Mega Scizor","pedra":"Scizorite","tipos":["BUG","STEEL"],"bases":{"hp":70,"atk":150,"def":140,"spAtk":65,"spDef":100,"speed":75}}],"214":[{"id":3214,"dex":214,"nome":"Mega Heracross","pedra":"Heracronite","tipos":["BUG","FIGHTING"],"bases":{"hp":80,"atk":185,"def":115,"spAtk":40,"spDef":105,"speed":75}}],"227":[{"id":3227,"dex":227,"nome":"Mega Skarmory","pedra":"Skarmorite","tipos":["STEEL","FLYING"],"bases":{"hp":65,"atk":140,"def":110,"spAtk":40,"spDef":100,"speed":110}}],"229":[{"id":3229,"dex":229,"nome":"Mega Houndoom","pedra":"Houndoominite","tipos":["DARK","FIRE"],"bases":{"hp":75,"atk":90,"def":90,"spAtk":140,"spDef":90,"speed":115}}],"248":[{"id":3248,"dex":248,"nome":"Mega Tyranitar","pedra":"Tyranitarite","tipos":["ROCK","DARK"],"bases":{"hp":100,"atk":164,"def":150,"spAtk":95,"spDef":120,"speed":71}}],"254":[{"id":3254,"dex":254,"nome":"Mega Sceptile","pedra":"Sceptilite","tipos":["GRASS","DRAGON"],"bases":{"hp":70,"atk":110,"def":75,"spAtk":145,"spDef":85,"speed":145}}],"257":[{"id":3257,"dex":257,"nome":"Mega Blaziken","pedra":"Blazikenite","tipos":["FIRE","FIGHTING"],"bases":{"hp":80,"atk":160,"def":80,"spAtk":130,"spDef":80,"speed":100}}],"260":[{"id":3260,"dex":260,"nome":"Mega Swampert","pedra":"Swampertite","tipos":["WATER","GROUND"],"bases":{"hp":100,"atk":150,"def":110,"spAtk":95,"spDef":110,"speed":70}}],"282":[{"id":3282,"dex":282,"nome":"Mega Gardevoir","pedra":"Gardevoirite","tipos":["PSYCHIC","FAIRY"],"bases":{"hp":68,"atk":85,"def":65,"spAtk":165,"spDef":135,"speed":100}}],"302":[{"id":3302,"dex":302,"nome":"Mega Sableye","pedra":"Sablenite","tipos":["DARK","GHOST"],"bases":{"hp":50,"atk":85,"def":125,"spAtk":85,"spDef":115,"speed":20}}],"303":[{"id":3303,"dex":303,"nome":"Mega Mawile","pedra":"Mawilite","tipos":["STEEL","FAIRY"],"bases":{"hp":50,"atk":105,"def":125,"spAtk":55,"spDef":95,"speed":50}}],"306":[{"id":3306,"dex":306,"nome":"Mega Aggron","pedra":"Aggronite","tipos":["STEEL"],"bases":{"hp":70,"atk":140,"def":230,"spAtk":60,"spDef":80,"speed":50}}],"308":[{"id":3308,"dex":308,"nome":"Mega Medicham","pedra":"Medichamite","tipos":["FIGHTING","PSYCHIC"],"bases":{"hp":60,"atk":100,"def":85,"spAtk":80,"spDef":85,"speed":100}}],"310":[{"id":3310,"dex":310,"nome":"Mega Manectric","pedra":"Manectite","tipos":["ELECTRIC"],"bases":{"hp":70,"atk":75,"def":80,"spAtk":135,"spDef":80,"speed":135}}],"319":[{"id":3319,"dex":319,"nome":"Mega Sharpedo","pedra":"Sharpedonite","tipos":["WATER","DARK"],"bases":{"hp":70,"atk":140,"def":70,"spAtk":110,"spDef":65,"speed":105}}],"323":[{"id":3323,"dex":323,"nome":"Mega Camerupt","pedra":"Cameruptite","tipos":["FIRE","GROUND"],"bases":{"hp":70,"atk":120,"def":100,"spAtk":145,"spDef":105,"speed":20}}],"334":[{"id":3334,"dex":334,"nome":"Mega Altaria","pedra":"Altarianite","tipos":["DRAGON","FAIRY"],"bases":{"hp":75,"atk":110,"def":110,"spAtk":110,"spDef":105,"speed":80}}],"354":[{"id":3354,"dex":354,"nome":"Mega Banette","pedra":"Banettite","tipos":["GHOST"],"bases":{"hp":64,"atk":165,"def":75,"spAtk":93,"spDef":83,"speed":75}}],"358":[{"id":3358,"dex":358,"nome":"Mega Chimecho","pedra":"Chimechite","tipos":["PSYCHIC","STEEL"],"bases":{"hp":75,"atk":50,"def":110,"spAtk":135,"spDef":120,"speed":65}}],"359":[{"id":3359,"dex":359,"nome":"Mega Absol","pedra":"Absolite","tipos":["DARK"],"bases":{"hp":65,"atk":150,"def":60,"spAtk":115,"spDef":60,"speed":115}}],"362":[{"id":3362,"dex":362,"nome":"Mega Glalie","pedra":"Glalitite","tipos":["ICE"],"bases":{"hp":80,"atk":120,"def":80,"spAtk":120,"spDef":80,"speed":100}}],"373":[{"id":3373,"dex":373,"nome":"Mega Salamence","pedra":"Salamencite","tipos":["DRAGON","FLYING"],"bases":{"hp":95,"atk":145,"def":130,"spAtk":120,"spDef":90,"speed":120}}],"376":[{"id":3376,"dex":376,"nome":"Mega Metagross","pedra":"Metagrossite","tipos":["STEEL","PSYCHIC"],"bases":{"hp":80,"atk":145,"def":150,"spAtk":105,"spDef":110,"speed":110}}],"380":[{"id":3380,"dex":380,"nome":"Mega Latias","pedra":"Latiasite","tipos":["DRAGON","PSYCHIC"],"bases":{"hp":80,"atk":100,"def":120,"spAtk":140,"spDef":150,"speed":110}}],"381":[{"id":3381,"dex":381,"nome":"Mega Latios","pedra":"Latiosite","tipos":["DRAGON","PSYCHIC"],"bases":{"hp":80,"atk":130,"def":100,"spAtk":160,"spDef":120,"speed":110}}],"382":[{"id":3382,"dex":382,"nome":"Primal Kyogre","pedra":"Blue Orb","tipos":["WATER"],"bases":{"hp":100,"atk":150,"def":90,"spAtk":180,"spDef":160,"speed":90}}],"383":[{"id":3383,"dex":383,"nome":"Primal Groudon","pedra":"Red Orb","tipos":["GROUND","FIRE"],"bases":{"hp":100,"atk":180,"def":160,"spAtk":150,"spDef":90,"speed":90}}],"384":[{"id":3384,"dex":384,"nome":"Mega Rayquaza","pedra":"Jade Orb","tipos":["DRAGON","FLYING"],"bases":{"hp":105,"atk":180,"def":100,"spAtk":180,"spDef":100,"speed":115}}],"398":[{"id":3398,"dex":398,"nome":"Mega Staraptor","pedra":"Staraptite","tipos":["FIGHTING","FLYING"],"bases":{"hp":85,"atk":140,"def":100,"spAtk":60,"spDef":90,"speed":110}}],"428":[{"id":3428,"dex":428,"nome":"Mega Lopunny","pedra":"Lopunnite","tipos":["NORMAL","FIGHTING"],"bases":{"hp":65,"atk":136,"def":94,"spAtk":54,"spDef":96,"speed":135}}],"445":[{"id":3445,"dex":445,"nome":"Mega Garchomp","pedra":"Garchompite","tipos":["DRAGON","GROUND"],"bases":{"hp":108,"atk":170,"def":115,"spAtk":120,"spDef":95,"speed":92}},{"id":9445,"dex":445,"nome":"Mega Garchomp Z","pedra":"Garchompite Z","tipos":["DRAGON"],"bases":{"hp":108,"atk":130,"def":85,"spAtk":141,"spDef":85,"speed":151}}],"448":[{"id":3448,"dex":448,"nome":"Mega Lucario","pedra":"Lucarionite","tipos":["FIGHTING","STEEL"],"bases":{"hp":70,"atk":145,"def":88,"spAtk":140,"spDef":70,"speed":112}},{"id":9448,"dex":448,"nome":"Mega Lucario Z","pedra":"Lucarionite Z","tipos":["FIGHTING","STEEL"],"bases":{"hp":70,"atk":100,"def":70,"spAtk":164,"spDef":70,"speed":151}}],"460":[{"id":3460,"dex":460,"nome":"Mega Abomasnow","pedra":"Abomasite","tipos":["GRASS","ICE"],"bases":{"hp":90,"atk":132,"def":105,"spAtk":132,"spDef":105,"speed":30}}],"475":[{"id":3475,"dex":475,"nome":"Mega Gallade","pedra":"Galladite","tipos":["PSYCHIC","FIGHTING"],"bases":{"hp":68,"atk":165,"def":95,"spAtk":65,"spDef":115,"speed":110}}],"478":[{"id":3478,"dex":478,"nome":"Mega Froslass","pedra":"Froslassite","tipos":["ICE","GHOST"],"bases":{"hp":70,"atk":80,"def":70,"spAtk":140,"spDef":100,"speed":120}}],"485":[{"id":3485,"dex":485,"nome":"Mega Heatran","pedra":"Heatranite","tipos":["FIRE","STEEL"],"bases":{"hp":91,"atk":120,"def":106,"spAtk":175,"spDef":141,"speed":67}}],"491":[{"id":3491,"dex":491,"nome":"Mega Darkrai","pedra":"Darkranite","tipos":["DARK"],"bases":{"hp":70,"atk":120,"def":130,"spAtk":165,"spDef":130,"speed":85}}],"500":[{"id":3500,"dex":500,"nome":"Mega Emboar","pedra":"Emboarite","tipos":["FIRE","FIGHTING"],"bases":{"hp":110,"atk":148,"def":75,"spAtk":110,"spDef":110,"speed":75}}],"530":[{"id":3530,"dex":530,"nome":"Mega Excadrill","pedra":"Excadrite","tipos":["GROUND","STEEL"],"bases":{"hp":110,"atk":165,"def":100,"spAtk":65,"spDef":65,"speed":103}}],"531":[{"id":3531,"dex":531,"nome":"Mega Audino","pedra":"Audinite","tipos":["NORMAL","FAIRY"],"bases":{"hp":103,"atk":60,"def":126,"spAtk":80,"spDef":126,"speed":50}}],"545":[{"id":3545,"dex":545,"nome":"Mega Scolipede","pedra":"Scolipite","tipos":["BUG","POISON"],"bases":{"hp":60,"atk":140,"def":149,"spAtk":75,"spDef":99,"speed":62}}],"560":[{"id":3560,"dex":560,"nome":"Mega Scrafty","pedra":"Scraftinite","tipos":["DARK","FIGHTING"],"bases":{"hp":65,"atk":130,"def":135,"spAtk":55,"spDef":135,"speed":68}}],"604":[{"id":3604,"dex":604,"nome":"Mega Eelektross","pedra":"Eelektrossite","tipos":["ELECTRIC"],"bases":{"hp":85,"atk":145,"def":80,"spAtk":135,"spDef":90,"speed":80}}],"609":[{"id":3609,"dex":609,"nome":"Mega Chandelure","pedra":"Chandelurite","tipos":["GHOST","FIRE"],"bases":{"hp":60,"atk":75,"def":110,"spAtk":175,"spDef":110,"speed":90}}],"623":[{"id":3623,"dex":623,"nome":"Mega Golurk","pedra":"Golurkite","tipos":["GROUND","GHOST"],"bases":{"hp":89,"atk":159,"def":105,"spAtk":70,"spDef":105,"speed":55}}],"652":[{"id":3652,"dex":652,"nome":"Mega Chesnaught","pedra":"Chesnaughtite","tipos":["GRASS","FIGHTING"],"bases":{"hp":88,"atk":137,"def":172,"spAtk":74,"spDef":115,"speed":44}}],"655":[{"id":3655,"dex":655,"nome":"Mega Delphox","pedra":"Delphoxite","tipos":["FIRE","PSYCHIC"],"bases":{"hp":75,"atk":69,"def":72,"spAtk":159,"spDef":125,"speed":134}}],"658":[{"id":3658,"dex":658,"nome":"Mega Greninja","pedra":"Greninjite","tipos":["WATER","DARK"],"bases":{"hp":72,"atk":125,"def":77,"spAtk":133,"spDef":81,"speed":142}}],"668":[{"id":3668,"dex":668,"nome":"Mega Pyroar","pedra":"Pyroarite","tipos":["FIRE","NORMAL"],"bases":{"hp":86,"atk":88,"def":92,"spAtk":129,"spDef":86,"speed":126}}],"670":[{"id":3670,"dex":670,"nome":"Mega Floette","pedra":"Floettite","tipos":["FAIRY"],"bases":{"hp":74,"atk":85,"def":87,"spAtk":155,"spDef":148,"speed":102}}],"678":[{"id":3678,"dex":678,"nome":"Mega Meowstic","pedra":"Meowsticite","tipos":["PSYCHIC"],"bases":{"hp":74,"atk":48,"def":76,"spAtk":143,"spDef":101,"speed":124}}],"687":[{"id":3687,"dex":687,"nome":"Mega Malamar","pedra":"Malamarite","tipos":["DARK","PSYCHIC"],"bases":{"hp":86,"atk":102,"def":88,"spAtk":98,"spDef":120,"speed":88}}],"689":[{"id":3689,"dex":689,"nome":"Mega Barbaracle","pedra":"Barbaracite","tipos":["ROCK","FIGHTING"],"bases":{"hp":72,"atk":140,"def":130,"spAtk":64,"spDef":106,"speed":88}}],"691":[{"id":3691,"dex":691,"nome":"Mega Dragalge","pedra":"Dragalgite","tipos":["POISON","DRAGON"],"bases":{"hp":65,"atk":85,"def":105,"spAtk":132,"spDef":163,"speed":44}}],"701":[{"id":3701,"dex":701,"nome":"Mega Hawlucha","pedra":"Hawluchanite","tipos":["FIGHTING","FLYING"],"bases":{"hp":78,"atk":137,"def":100,"spAtk":74,"spDef":93,"speed":118}}],"718":[{"id":3718,"dex":718,"nome":"Mega Zygarde","pedra":"Zygardite","tipos":["DRAGON","GROUND"],"bases":{"hp":216,"atk":70,"def":91,"spAtk":216,"spDef":85,"speed":100}}],"719":[{"id":3719,"dex":719,"nome":"Mega Diancie","pedra":"Diancite","tipos":["ROCK","FAIRY"],"bases":{"hp":50,"atk":160,"def":110,"spAtk":160,"spDef":110,"speed":110}}],"740":[{"id":3740,"dex":740,"nome":"Mega Crabominable","pedra":"Crabominite","tipos":["FIGHTING","ICE"],"bases":{"hp":97,"atk":157,"def":122,"spAtk":62,"spDef":107,"speed":33}}],"768":[{"id":3768,"dex":768,"nome":"Mega Golisopod","pedra":"Golisopite","tipos":["BUG","STEEL"],"bases":{"hp":75,"atk":150,"def":175,"spAtk":70,"spDef":120,"speed":40}}],"780":[{"id":3780,"dex":780,"nome":"Mega Drampa","pedra":"Drampanite","tipos":["NORMAL","DRAGON"],"bases":{"hp":78,"atk":85,"def":110,"spAtk":160,"spDef":116,"speed":36}}],"801":[{"id":3801,"dex":801,"nome":"Mega Magearna","pedra":"Magearnite","tipos":["STEEL","FAIRY"],"bases":{"hp":80,"atk":125,"def":115,"spAtk":170,"spDef":115,"speed":95}}],"807":[{"id":3807,"dex":807,"nome":"Mega Zeraora","pedra":"Zeraorite","tipos":["ELECTRIC"],"bases":{"hp":88,"atk":157,"def":75,"spAtk":147,"spDef":80,"speed":153}}],"870":[{"id":3870,"dex":870,"nome":"Mega Falinks","pedra":"Falinksite","tipos":["FIGHTING"],"bases":{"hp":65,"atk":135,"def":135,"spAtk":70,"spDef":65,"speed":100}}],"952":[{"id":3952,"dex":952,"nome":"Mega Scovillain","pedra":"Scovillainite","tipos":["GRASS","FIRE"],"bases":{"hp":65,"atk":138,"def":85,"spAtk":138,"spDef":85,"speed":75}}],"970":[{"id":3970,"dex":970,"nome":"Mega Glimmora","pedra":"Glimmoranite","tipos":["ROCK","POISON"],"bases":{"hp":83,"atk":90,"def":105,"spAtk":150,"spDef":96,"speed":101}}],"978":[{"id":3978,"dex":978,"nome":"Mega Tatsugiri","pedra":"Tatsugirinite","tipos":["DRAGON","WATER"],"bases":{"hp":68,"atk":65,"def":90,"spAtk":135,"spDef":125,"speed":92}}],"998":[{"id":3998,"dex":998,"nome":"Mega Baxcalibur","pedra":"Baxcalibrite","tipos":["DRAGON","ICE"],"bases":{"hp":115,"atk":175,"def":117,"spAtk":105,"spDef":101,"speed":87}}]};
  const ESPECIES = {"1":{"id":1,"nome":"Bulbasaur","tipos":["GRASS","POISON"],"baseHp":45,"baseAtk":49,"baseDef":49,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":45,"evolvesToId":2,"ancestrais":[]},"2":{"id":2,"nome":"Ivysaur","tipos":["GRASS","POISON"],"baseHp":60,"baseAtk":62,"baseDef":63,"baseSpAtk":80,"baseSpDef":80,"baseSpeed":60,"evolvesToId":3,"ancestrais":[{"id":1,"passos":1,"bases":{"hp":45,"atk":49,"def":49,"spAtk":65,"spDef":65,"speed":45}}]},"3":{"id":3,"nome":"Venusaur","tipos":["GRASS","POISON"],"baseHp":80,"baseAtk":82,"baseDef":83,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":2,"passos":1,"bases":{"hp":60,"atk":62,"def":63,"spAtk":80,"spDef":80,"speed":60}},{"id":1,"passos":2,"bases":{"hp":45,"atk":49,"def":49,"spAtk":65,"spDef":65,"speed":45}}]},"4":{"id":4,"nome":"Charmander","tipos":["FIRE"],"baseHp":39,"baseAtk":52,"baseDef":43,"baseSpAtk":60,"baseSpDef":50,"baseSpeed":65,"evolvesToId":5,"ancestrais":[]},"5":{"id":5,"nome":"Charmeleon","tipos":["FIRE"],"baseHp":58,"baseAtk":64,"baseDef":58,"baseSpAtk":80,"baseSpDef":65,"baseSpeed":80,"evolvesToId":6,"ancestrais":[{"id":4,"passos":1,"bases":{"hp":39,"atk":52,"def":43,"spAtk":60,"spDef":50,"speed":65}}]},"6":{"id":6,"nome":"Charizard","tipos":["FIRE","FLYING"],"baseHp":78,"baseAtk":84,"baseDef":78,"baseSpAtk":109,"baseSpDef":85,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":5,"passos":1,"bases":{"hp":58,"atk":64,"def":58,"spAtk":80,"spDef":65,"speed":80}},{"id":4,"passos":2,"bases":{"hp":39,"atk":52,"def":43,"spAtk":60,"spDef":50,"speed":65}}]},"7":{"id":7,"nome":"Squirtle","tipos":["WATER"],"baseHp":44,"baseAtk":48,"baseDef":65,"baseSpAtk":50,"baseSpDef":64,"baseSpeed":43,"evolvesToId":8,"ancestrais":[]},"8":{"id":8,"nome":"Wartortle","tipos":["WATER"],"baseHp":59,"baseAtk":63,"baseDef":80,"baseSpAtk":65,"baseSpDef":80,"baseSpeed":58,"evolvesToId":9,"ancestrais":[{"id":7,"passos":1,"bases":{"hp":44,"atk":48,"def":65,"spAtk":50,"spDef":64,"speed":43}}]},"9":{"id":9,"nome":"Blastoise","tipos":["WATER"],"baseHp":79,"baseAtk":83,"baseDef":100,"baseSpAtk":85,"baseSpDef":105,"baseSpeed":78,"evolvesToId":0,"ancestrais":[{"id":8,"passos":1,"bases":{"hp":59,"atk":63,"def":80,"spAtk":65,"spDef":80,"speed":58}},{"id":7,"passos":2,"bases":{"hp":44,"atk":48,"def":65,"spAtk":50,"spDef":64,"speed":43}}]},"10":{"id":10,"nome":"Caterpie","tipos":["BUG"],"baseHp":45,"baseAtk":30,"baseDef":35,"baseSpAtk":20,"baseSpDef":20,"baseSpeed":45,"evolvesToId":11,"ancestrais":[]},"11":{"id":11,"nome":"Metapod","tipos":["BUG"],"baseHp":50,"baseAtk":20,"baseDef":55,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":30,"evolvesToId":12,"ancestrais":[{"id":10,"passos":1,"bases":{"hp":45,"atk":30,"def":35,"spAtk":20,"spDef":20,"speed":45}}]},"12":{"id":12,"nome":"Butterfree","tipos":["BUG","FLYING"],"baseHp":60,"baseAtk":45,"baseDef":50,"baseSpAtk":90,"baseSpDef":80,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":11,"passos":1,"bases":{"hp":50,"atk":20,"def":55,"spAtk":25,"spDef":25,"speed":30}},{"id":10,"passos":2,"bases":{"hp":45,"atk":30,"def":35,"spAtk":20,"spDef":20,"speed":45}}]},"13":{"id":13,"nome":"Weedle","tipos":["BUG","POISON"],"baseHp":40,"baseAtk":35,"baseDef":30,"baseSpAtk":20,"baseSpDef":20,"baseSpeed":50,"evolvesToId":14,"ancestrais":[]},"14":{"id":14,"nome":"Kakuna","tipos":["BUG","POISON"],"baseHp":45,"baseAtk":25,"baseDef":50,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":35,"evolvesToId":15,"ancestrais":[{"id":13,"passos":1,"bases":{"hp":40,"atk":35,"def":30,"spAtk":20,"spDef":20,"speed":50}}]},"15":{"id":15,"nome":"Beedrill","tipos":["BUG","POISON"],"baseHp":65,"baseAtk":90,"baseDef":40,"baseSpAtk":45,"baseSpDef":80,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":14,"passos":1,"bases":{"hp":45,"atk":25,"def":50,"spAtk":25,"spDef":25,"speed":35}},{"id":13,"passos":2,"bases":{"hp":40,"atk":35,"def":30,"spAtk":20,"spDef":20,"speed":50}}]},"16":{"id":16,"nome":"Pidgey","tipos":["NORMAL","FLYING"],"baseHp":40,"baseAtk":45,"baseDef":40,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":56,"evolvesToId":17,"ancestrais":[]},"17":{"id":17,"nome":"Pidgeotto","tipos":["NORMAL","FLYING"],"baseHp":63,"baseAtk":60,"baseDef":55,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":71,"evolvesToId":18,"ancestrais":[{"id":16,"passos":1,"bases":{"hp":40,"atk":45,"def":40,"spAtk":35,"spDef":35,"speed":56}}]},"18":{"id":18,"nome":"Pidgeot","tipos":["NORMAL","FLYING"],"baseHp":83,"baseAtk":80,"baseDef":75,"baseSpAtk":70,"baseSpDef":70,"baseSpeed":101,"evolvesToId":0,"ancestrais":[{"id":17,"passos":1,"bases":{"hp":63,"atk":60,"def":55,"spAtk":50,"spDef":50,"speed":71}},{"id":16,"passos":2,"bases":{"hp":40,"atk":45,"def":40,"spAtk":35,"spDef":35,"speed":56}}]},"19":{"id":19,"nome":"Rattata","tipos":["NORMAL"],"baseHp":30,"baseAtk":56,"baseDef":35,"baseSpAtk":25,"baseSpDef":35,"baseSpeed":72,"evolvesToId":20,"ancestrais":[]},"20":{"id":20,"nome":"Raticate","tipos":["NORMAL"],"baseHp":55,"baseAtk":81,"baseDef":60,"baseSpAtk":50,"baseSpDef":70,"baseSpeed":97,"evolvesToId":0,"ancestrais":[{"id":19,"passos":1,"bases":{"hp":30,"atk":56,"def":35,"spAtk":25,"spDef":35,"speed":72}}]},"21":{"id":21,"nome":"Spearow","tipos":["NORMAL","FLYING"],"baseHp":40,"baseAtk":60,"baseDef":30,"baseSpAtk":31,"baseSpDef":31,"baseSpeed":70,"evolvesToId":22,"ancestrais":[]},"22":{"id":22,"nome":"Fearow","tipos":["NORMAL","FLYING"],"baseHp":65,"baseAtk":90,"baseDef":65,"baseSpAtk":61,"baseSpDef":61,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":21,"passos":1,"bases":{"hp":40,"atk":60,"def":30,"spAtk":31,"spDef":31,"speed":70}}]},"23":{"id":23,"nome":"Ekans","tipos":["POISON"],"baseHp":35,"baseAtk":60,"baseDef":44,"baseSpAtk":40,"baseSpDef":54,"baseSpeed":55,"evolvesToId":24,"ancestrais":[]},"24":{"id":24,"nome":"Arbok","tipos":["POISON"],"baseHp":60,"baseAtk":95,"baseDef":69,"baseSpAtk":65,"baseSpDef":79,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":23,"passos":1,"bases":{"hp":35,"atk":60,"def":44,"spAtk":40,"spDef":54,"speed":55}}]},"25":{"id":25,"nome":"Pikachu","tipos":["ELECTRIC"],"baseHp":35,"baseAtk":55,"baseDef":40,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":90,"evolvesToId":26,"ancestrais":[{"id":172,"passos":1,"bases":{"hp":20,"atk":40,"def":15,"spAtk":35,"spDef":35,"speed":60}}]},"26":{"id":26,"nome":"Raichu","tipos":["ELECTRIC"],"baseHp":60,"baseAtk":90,"baseDef":55,"baseSpAtk":90,"baseSpDef":80,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":25,"passos":1,"bases":{"hp":35,"atk":55,"def":40,"spAtk":50,"spDef":50,"speed":90}},{"id":172,"passos":2,"bases":{"hp":20,"atk":40,"def":15,"spAtk":35,"spDef":35,"speed":60}}]},"27":{"id":27,"nome":"Sandshrew","tipos":["GROUND"],"baseHp":50,"baseAtk":75,"baseDef":85,"baseSpAtk":20,"baseSpDef":30,"baseSpeed":40,"evolvesToId":28,"ancestrais":[]},"28":{"id":28,"nome":"Sandslash","tipos":["GROUND"],"baseHp":75,"baseAtk":100,"baseDef":110,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":27,"passos":1,"bases":{"hp":50,"atk":75,"def":85,"spAtk":20,"spDef":30,"speed":40}}]},"29":{"id":29,"nome":"Nidoran Female","tipos":["POISON"],"baseHp":55,"baseAtk":47,"baseDef":52,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":41,"evolvesToId":30,"ancestrais":[]},"30":{"id":30,"nome":"Nidorina","tipos":["POISON"],"baseHp":70,"baseAtk":62,"baseDef":67,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":56,"evolvesToId":31,"ancestrais":[{"id":29,"passos":1,"bases":{"hp":55,"atk":47,"def":52,"spAtk":40,"spDef":40,"speed":41}}]},"31":{"id":31,"nome":"Nidoqueen","tipos":["POISON","GROUND"],"baseHp":90,"baseAtk":92,"baseDef":87,"baseSpAtk":75,"baseSpDef":85,"baseSpeed":76,"evolvesToId":0,"ancestrais":[{"id":30,"passos":1,"bases":{"hp":70,"atk":62,"def":67,"spAtk":55,"spDef":55,"speed":56}},{"id":29,"passos":2,"bases":{"hp":55,"atk":47,"def":52,"spAtk":40,"spDef":40,"speed":41}}]},"32":{"id":32,"nome":"Nidoran Male","tipos":["POISON"],"baseHp":46,"baseAtk":57,"baseDef":40,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":50,"evolvesToId":33,"ancestrais":[]},"33":{"id":33,"nome":"Nidorino","tipos":["POISON"],"baseHp":61,"baseAtk":72,"baseDef":57,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":65,"evolvesToId":34,"ancestrais":[{"id":32,"passos":1,"bases":{"hp":46,"atk":57,"def":40,"spAtk":40,"spDef":40,"speed":50}}]},"34":{"id":34,"nome":"Nidoking","tipos":["POISON","GROUND"],"baseHp":81,"baseAtk":102,"baseDef":77,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":33,"passos":1,"bases":{"hp":61,"atk":72,"def":57,"spAtk":55,"spDef":55,"speed":65}},{"id":32,"passos":2,"bases":{"hp":46,"atk":57,"def":40,"spAtk":40,"spDef":40,"speed":50}}]},"35":{"id":35,"nome":"Clefairy","tipos":["FAIRY"],"baseHp":70,"baseAtk":45,"baseDef":48,"baseSpAtk":60,"baseSpDef":65,"baseSpeed":35,"evolvesToId":36,"ancestrais":[{"id":173,"passos":1,"bases":{"hp":50,"atk":25,"def":28,"spAtk":45,"spDef":55,"speed":15}}]},"36":{"id":36,"nome":"Clefable","tipos":["FAIRY"],"baseHp":95,"baseAtk":70,"baseDef":73,"baseSpAtk":95,"baseSpDef":90,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":35,"passos":1,"bases":{"hp":70,"atk":45,"def":48,"spAtk":60,"spDef":65,"speed":35}},{"id":173,"passos":2,"bases":{"hp":50,"atk":25,"def":28,"spAtk":45,"spDef":55,"speed":15}}]},"37":{"id":37,"nome":"Vulpix","tipos":["FIRE"],"baseHp":38,"baseAtk":41,"baseDef":40,"baseSpAtk":50,"baseSpDef":65,"baseSpeed":65,"evolvesToId":38,"ancestrais":[]},"38":{"id":38,"nome":"Ninetales","tipos":["FIRE"],"baseHp":73,"baseAtk":76,"baseDef":75,"baseSpAtk":81,"baseSpDef":100,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":37,"passos":1,"bases":{"hp":38,"atk":41,"def":40,"spAtk":50,"spDef":65,"speed":65}}]},"39":{"id":39,"nome":"Jigglypuff","tipos":["NORMAL","FAIRY"],"baseHp":115,"baseAtk":45,"baseDef":20,"baseSpAtk":45,"baseSpDef":25,"baseSpeed":20,"evolvesToId":40,"ancestrais":[{"id":174,"passos":1,"bases":{"hp":90,"atk":30,"def":15,"spAtk":40,"spDef":20,"speed":15}}]},"40":{"id":40,"nome":"Wigglytuff","tipos":["NORMAL","FAIRY"],"baseHp":140,"baseAtk":70,"baseDef":45,"baseSpAtk":85,"baseSpDef":50,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":39,"passos":1,"bases":{"hp":115,"atk":45,"def":20,"spAtk":45,"spDef":25,"speed":20}},{"id":174,"passos":2,"bases":{"hp":90,"atk":30,"def":15,"spAtk":40,"spDef":20,"speed":15}}]},"41":{"id":41,"nome":"Zubat","tipos":["POISON","FLYING"],"baseHp":40,"baseAtk":45,"baseDef":35,"baseSpAtk":30,"baseSpDef":40,"baseSpeed":55,"evolvesToId":42,"ancestrais":[]},"42":{"id":42,"nome":"Golbat","tipos":["POISON","FLYING"],"baseHp":75,"baseAtk":80,"baseDef":70,"baseSpAtk":65,"baseSpDef":75,"baseSpeed":90,"evolvesToId":169,"ancestrais":[{"id":41,"passos":1,"bases":{"hp":40,"atk":45,"def":35,"spAtk":30,"spDef":40,"speed":55}}]},"43":{"id":43,"nome":"Oddish","tipos":["GRASS","POISON"],"baseHp":45,"baseAtk":50,"baseDef":55,"baseSpAtk":75,"baseSpDef":65,"baseSpeed":30,"evolvesToId":44,"ancestrais":[]},"44":{"id":44,"nome":"Gloom","tipos":["GRASS","POISON"],"baseHp":60,"baseAtk":65,"baseDef":70,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":40,"evolvesToId":45,"ancestrais":[{"id":43,"passos":1,"bases":{"hp":45,"atk":50,"def":55,"spAtk":75,"spDef":65,"speed":30}}]},"45":{"id":45,"nome":"Vileplume","tipos":["GRASS","POISON"],"baseHp":75,"baseAtk":80,"baseDef":85,"baseSpAtk":110,"baseSpDef":90,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":44,"passos":1,"bases":{"hp":60,"atk":65,"def":70,"spAtk":85,"spDef":75,"speed":40}},{"id":43,"passos":2,"bases":{"hp":45,"atk":50,"def":55,"spAtk":75,"spDef":65,"speed":30}}]},"46":{"id":46,"nome":"Paras","tipos":["BUG","GRASS"],"baseHp":35,"baseAtk":70,"baseDef":55,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":25,"evolvesToId":47,"ancestrais":[]},"47":{"id":47,"nome":"Parasect","tipos":["BUG","GRASS"],"baseHp":60,"baseAtk":95,"baseDef":80,"baseSpAtk":60,"baseSpDef":80,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":46,"passos":1,"bases":{"hp":35,"atk":70,"def":55,"spAtk":45,"spDef":55,"speed":25}}]},"48":{"id":48,"nome":"Venonat","tipos":["BUG","POISON"],"baseHp":60,"baseAtk":55,"baseDef":50,"baseSpAtk":40,"baseSpDef":55,"baseSpeed":45,"evolvesToId":49,"ancestrais":[]},"49":{"id":49,"nome":"Venomoth","tipos":["BUG","POISON"],"baseHp":70,"baseAtk":65,"baseDef":60,"baseSpAtk":90,"baseSpDef":75,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":48,"passos":1,"bases":{"hp":60,"atk":55,"def":50,"spAtk":40,"spDef":55,"speed":45}}]},"50":{"id":50,"nome":"Diglett","tipos":["GROUND"],"baseHp":10,"baseAtk":55,"baseDef":25,"baseSpAtk":35,"baseSpDef":45,"baseSpeed":95,"evolvesToId":51,"ancestrais":[]},"51":{"id":51,"nome":"Dugtrio","tipos":["GROUND"],"baseHp":35,"baseAtk":100,"baseDef":50,"baseSpAtk":50,"baseSpDef":70,"baseSpeed":120,"evolvesToId":0,"ancestrais":[{"id":50,"passos":1,"bases":{"hp":10,"atk":55,"def":25,"spAtk":35,"spDef":45,"speed":95}}]},"52":{"id":52,"nome":"Meowth","tipos":["NORMAL"],"baseHp":40,"baseAtk":45,"baseDef":35,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":90,"evolvesToId":53,"ancestrais":[]},"53":{"id":53,"nome":"Persian","tipos":["NORMAL"],"baseHp":65,"baseAtk":70,"baseDef":60,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":115,"evolvesToId":0,"ancestrais":[{"id":52,"passos":1,"bases":{"hp":40,"atk":45,"def":35,"spAtk":40,"spDef":40,"speed":90}}]},"54":{"id":54,"nome":"Psyduck","tipos":["WATER"],"baseHp":50,"baseAtk":52,"baseDef":48,"baseSpAtk":65,"baseSpDef":50,"baseSpeed":55,"evolvesToId":55,"ancestrais":[]},"55":{"id":55,"nome":"Golduck","tipos":["WATER"],"baseHp":80,"baseAtk":82,"baseDef":78,"baseSpAtk":95,"baseSpDef":80,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":54,"passos":1,"bases":{"hp":50,"atk":52,"def":48,"spAtk":65,"spDef":50,"speed":55}}]},"56":{"id":56,"nome":"Mankey","tipos":["FIGHTING"],"baseHp":40,"baseAtk":80,"baseDef":35,"baseSpAtk":35,"baseSpDef":45,"baseSpeed":70,"evolvesToId":57,"ancestrais":[]},"57":{"id":57,"nome":"Primeape","tipos":["FIGHTING"],"baseHp":65,"baseAtk":105,"baseDef":60,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":56,"passos":1,"bases":{"hp":40,"atk":80,"def":35,"spAtk":35,"spDef":45,"speed":70}}]},"58":{"id":58,"nome":"Growlithe","tipos":["FIRE"],"baseHp":55,"baseAtk":70,"baseDef":45,"baseSpAtk":70,"baseSpDef":50,"baseSpeed":60,"evolvesToId":59,"ancestrais":[]},"59":{"id":59,"nome":"Arcanine","tipos":["FIRE"],"baseHp":90,"baseAtk":110,"baseDef":80,"baseSpAtk":100,"baseSpDef":80,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":58,"passos":1,"bases":{"hp":55,"atk":70,"def":45,"spAtk":70,"spDef":50,"speed":60}}]},"60":{"id":60,"nome":"Poliwag","tipos":["WATER"],"baseHp":40,"baseAtk":50,"baseDef":40,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":90,"evolvesToId":61,"ancestrais":[]},"61":{"id":61,"nome":"Poliwhirl","tipos":["WATER"],"baseHp":65,"baseAtk":65,"baseDef":65,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":90,"evolvesToId":62,"ancestrais":[{"id":60,"passos":1,"bases":{"hp":40,"atk":50,"def":40,"spAtk":40,"spDef":40,"speed":90}}]},"62":{"id":62,"nome":"Poliwrath","tipos":["WATER","FIGHTING"],"baseHp":90,"baseAtk":95,"baseDef":95,"baseSpAtk":70,"baseSpDef":90,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":61,"passos":1,"bases":{"hp":65,"atk":65,"def":65,"spAtk":50,"spDef":50,"speed":90}},{"id":60,"passos":2,"bases":{"hp":40,"atk":50,"def":40,"spAtk":40,"spDef":40,"speed":90}}]},"63":{"id":63,"nome":"Abra","tipos":["PSYCHIC"],"baseHp":25,"baseAtk":20,"baseDef":15,"baseSpAtk":105,"baseSpDef":55,"baseSpeed":90,"evolvesToId":64,"ancestrais":[]},"64":{"id":64,"nome":"Kadabra","tipos":["PSYCHIC"],"baseHp":40,"baseAtk":35,"baseDef":30,"baseSpAtk":120,"baseSpDef":70,"baseSpeed":105,"evolvesToId":65,"ancestrais":[{"id":63,"passos":1,"bases":{"hp":25,"atk":20,"def":15,"spAtk":105,"spDef":55,"speed":90}}]},"65":{"id":65,"nome":"Alakazam","tipos":["PSYCHIC"],"baseHp":55,"baseAtk":50,"baseDef":45,"baseSpAtk":135,"baseSpDef":95,"baseSpeed":120,"evolvesToId":0,"ancestrais":[{"id":64,"passos":1,"bases":{"hp":40,"atk":35,"def":30,"spAtk":120,"spDef":70,"speed":105}},{"id":63,"passos":2,"bases":{"hp":25,"atk":20,"def":15,"spAtk":105,"spDef":55,"speed":90}}]},"66":{"id":66,"nome":"Machop","tipos":["FIGHTING"],"baseHp":70,"baseAtk":80,"baseDef":50,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":35,"evolvesToId":67,"ancestrais":[]},"67":{"id":67,"nome":"Machoke","tipos":["FIGHTING"],"baseHp":80,"baseAtk":100,"baseDef":70,"baseSpAtk":50,"baseSpDef":60,"baseSpeed":45,"evolvesToId":68,"ancestrais":[{"id":66,"passos":1,"bases":{"hp":70,"atk":80,"def":50,"spAtk":35,"spDef":35,"speed":35}}]},"68":{"id":68,"nome":"Machamp","tipos":["FIGHTING"],"baseHp":90,"baseAtk":130,"baseDef":80,"baseSpAtk":65,"baseSpDef":85,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":67,"passos":1,"bases":{"hp":80,"atk":100,"def":70,"spAtk":50,"spDef":60,"speed":45}},{"id":66,"passos":2,"bases":{"hp":70,"atk":80,"def":50,"spAtk":35,"spDef":35,"speed":35}}]},"69":{"id":69,"nome":"Bellsprout","tipos":["GRASS","POISON"],"baseHp":50,"baseAtk":75,"baseDef":35,"baseSpAtk":70,"baseSpDef":30,"baseSpeed":40,"evolvesToId":70,"ancestrais":[]},"70":{"id":70,"nome":"Weepinbell","tipos":["GRASS","POISON"],"baseHp":65,"baseAtk":90,"baseDef":50,"baseSpAtk":85,"baseSpDef":45,"baseSpeed":55,"evolvesToId":71,"ancestrais":[{"id":69,"passos":1,"bases":{"hp":50,"atk":75,"def":35,"spAtk":70,"spDef":30,"speed":40}}]},"71":{"id":71,"nome":"Victreebel","tipos":["GRASS","POISON"],"baseHp":80,"baseAtk":105,"baseDef":65,"baseSpAtk":100,"baseSpDef":70,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":70,"passos":1,"bases":{"hp":65,"atk":90,"def":50,"spAtk":85,"spDef":45,"speed":55}},{"id":69,"passos":2,"bases":{"hp":50,"atk":75,"def":35,"spAtk":70,"spDef":30,"speed":40}}]},"72":{"id":72,"nome":"Tentacool","tipos":["WATER","POISON"],"baseHp":40,"baseAtk":40,"baseDef":35,"baseSpAtk":50,"baseSpDef":100,"baseSpeed":70,"evolvesToId":73,"ancestrais":[]},"73":{"id":73,"nome":"Tentacruel","tipos":["WATER","POISON"],"baseHp":80,"baseAtk":70,"baseDef":65,"baseSpAtk":80,"baseSpDef":120,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":72,"passos":1,"bases":{"hp":40,"atk":40,"def":35,"spAtk":50,"spDef":100,"speed":70}}]},"74":{"id":74,"nome":"Geodude","tipos":["ROCK","GROUND"],"baseHp":40,"baseAtk":80,"baseDef":100,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":20,"evolvesToId":75,"ancestrais":[]},"75":{"id":75,"nome":"Graveler","tipos":["ROCK","GROUND"],"baseHp":55,"baseAtk":95,"baseDef":115,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":35,"evolvesToId":76,"ancestrais":[{"id":74,"passos":1,"bases":{"hp":40,"atk":80,"def":100,"spAtk":30,"spDef":30,"speed":20}}]},"76":{"id":76,"nome":"Golem","tipos":["ROCK","GROUND"],"baseHp":80,"baseAtk":120,"baseDef":130,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":75,"passos":1,"bases":{"hp":55,"atk":95,"def":115,"spAtk":45,"spDef":45,"speed":35}},{"id":74,"passos":2,"bases":{"hp":40,"atk":80,"def":100,"spAtk":30,"spDef":30,"speed":20}}]},"77":{"id":77,"nome":"Ponyta","tipos":["FIRE"],"baseHp":50,"baseAtk":85,"baseDef":55,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":90,"evolvesToId":78,"ancestrais":[]},"78":{"id":78,"nome":"Rapidash","tipos":["FIRE"],"baseHp":65,"baseAtk":100,"baseDef":70,"baseSpAtk":80,"baseSpDef":80,"baseSpeed":105,"evolvesToId":0,"ancestrais":[{"id":77,"passos":1,"bases":{"hp":50,"atk":85,"def":55,"spAtk":65,"spDef":65,"speed":90}}]},"79":{"id":79,"nome":"Slowpoke","tipos":["WATER","PSYCHIC"],"baseHp":90,"baseAtk":65,"baseDef":65,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":15,"evolvesToId":80,"ancestrais":[]},"80":{"id":80,"nome":"Slowbro","tipos":["WATER","PSYCHIC"],"baseHp":95,"baseAtk":75,"baseDef":110,"baseSpAtk":100,"baseSpDef":80,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":79,"passos":1,"bases":{"hp":90,"atk":65,"def":65,"spAtk":40,"spDef":40,"speed":15}}]},"81":{"id":81,"nome":"Magnemite","tipos":["ELECTRIC","STEEL"],"baseHp":25,"baseAtk":35,"baseDef":70,"baseSpAtk":95,"baseSpDef":55,"baseSpeed":45,"evolvesToId":82,"ancestrais":[]},"82":{"id":82,"nome":"Magneton","tipos":["ELECTRIC","STEEL"],"baseHp":50,"baseAtk":60,"baseDef":95,"baseSpAtk":120,"baseSpDef":70,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":81,"passos":1,"bases":{"hp":25,"atk":35,"def":70,"spAtk":95,"spDef":55,"speed":45}}]},"83":{"id":83,"nome":"Farfetchd","tipos":["NORMAL","FLYING"],"baseHp":52,"baseAtk":90,"baseDef":55,"baseSpAtk":58,"baseSpDef":62,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"84":{"id":84,"nome":"Doduo","tipos":["NORMAL","FLYING"],"baseHp":35,"baseAtk":85,"baseDef":45,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":75,"evolvesToId":85,"ancestrais":[]},"85":{"id":85,"nome":"Dodrio","tipos":["NORMAL","FLYING"],"baseHp":60,"baseAtk":110,"baseDef":70,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":84,"passos":1,"bases":{"hp":35,"atk":85,"def":45,"spAtk":35,"spDef":35,"speed":75}}]},"86":{"id":86,"nome":"Seel","tipos":["WATER"],"baseHp":65,"baseAtk":45,"baseDef":55,"baseSpAtk":45,"baseSpDef":70,"baseSpeed":45,"evolvesToId":87,"ancestrais":[]},"87":{"id":87,"nome":"Dewgong","tipos":["WATER","ICE"],"baseHp":90,"baseAtk":70,"baseDef":80,"baseSpAtk":70,"baseSpDef":95,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":86,"passos":1,"bases":{"hp":65,"atk":45,"def":55,"spAtk":45,"spDef":70,"speed":45}}]},"88":{"id":88,"nome":"Grimer","tipos":["POISON"],"baseHp":80,"baseAtk":80,"baseDef":50,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":25,"evolvesToId":89,"ancestrais":[]},"89":{"id":89,"nome":"Muk","tipos":["POISON"],"baseHp":105,"baseAtk":105,"baseDef":75,"baseSpAtk":65,"baseSpDef":100,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":88,"passos":1,"bases":{"hp":80,"atk":80,"def":50,"spAtk":40,"spDef":50,"speed":25}}]},"90":{"id":90,"nome":"Shellder","tipos":["WATER"],"baseHp":30,"baseAtk":65,"baseDef":100,"baseSpAtk":45,"baseSpDef":25,"baseSpeed":40,"evolvesToId":91,"ancestrais":[]},"91":{"id":91,"nome":"Cloyster","tipos":["WATER","ICE"],"baseHp":50,"baseAtk":95,"baseDef":180,"baseSpAtk":85,"baseSpDef":45,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":90,"passos":1,"bases":{"hp":30,"atk":65,"def":100,"spAtk":45,"spDef":25,"speed":40}}]},"92":{"id":92,"nome":"Gastly","tipos":["GHOST","POISON"],"baseHp":30,"baseAtk":35,"baseDef":30,"baseSpAtk":100,"baseSpDef":35,"baseSpeed":80,"evolvesToId":93,"ancestrais":[]},"93":{"id":93,"nome":"Haunter","tipos":["GHOST","POISON"],"baseHp":45,"baseAtk":50,"baseDef":45,"baseSpAtk":115,"baseSpDef":55,"baseSpeed":95,"evolvesToId":94,"ancestrais":[{"id":92,"passos":1,"bases":{"hp":30,"atk":35,"def":30,"spAtk":100,"spDef":35,"speed":80}}]},"94":{"id":94,"nome":"Gengar","tipos":["GHOST","POISON"],"baseHp":60,"baseAtk":65,"baseDef":60,"baseSpAtk":130,"baseSpDef":75,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":93,"passos":1,"bases":{"hp":45,"atk":50,"def":45,"spAtk":115,"spDef":55,"speed":95}},{"id":92,"passos":2,"bases":{"hp":30,"atk":35,"def":30,"spAtk":100,"spDef":35,"speed":80}}]},"95":{"id":95,"nome":"Onix","tipos":["ROCK","GROUND"],"baseHp":35,"baseAtk":45,"baseDef":160,"baseSpAtk":30,"baseSpDef":45,"baseSpeed":70,"evolvesToId":208,"ancestrais":[]},"96":{"id":96,"nome":"Drowzee","tipos":["PSYCHIC"],"baseHp":60,"baseAtk":48,"baseDef":45,"baseSpAtk":43,"baseSpDef":90,"baseSpeed":42,"evolvesToId":97,"ancestrais":[]},"97":{"id":97,"nome":"Hypno","tipos":["PSYCHIC"],"baseHp":85,"baseAtk":73,"baseDef":70,"baseSpAtk":73,"baseSpDef":115,"baseSpeed":67,"evolvesToId":0,"ancestrais":[{"id":96,"passos":1,"bases":{"hp":60,"atk":48,"def":45,"spAtk":43,"spDef":90,"speed":42}}]},"98":{"id":98,"nome":"Krabby","tipos":["WATER"],"baseHp":30,"baseAtk":105,"baseDef":90,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":50,"evolvesToId":99,"ancestrais":[]},"99":{"id":99,"nome":"Kingler","tipos":["WATER"],"baseHp":55,"baseAtk":130,"baseDef":115,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":98,"passos":1,"bases":{"hp":30,"atk":105,"def":90,"spAtk":25,"spDef":25,"speed":50}}]},"100":{"id":100,"nome":"Voltorb","tipos":["ELECTRIC"],"baseHp":40,"baseAtk":30,"baseDef":50,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":100,"evolvesToId":101,"ancestrais":[]},"101":{"id":101,"nome":"Electrode","tipos":["ELECTRIC"],"baseHp":60,"baseAtk":50,"baseDef":70,"baseSpAtk":80,"baseSpDef":80,"baseSpeed":150,"evolvesToId":0,"ancestrais":[{"id":100,"passos":1,"bases":{"hp":40,"atk":30,"def":50,"spAtk":55,"spDef":55,"speed":100}}]},"102":{"id":102,"nome":"Exeggcute","tipos":["GRASS","PSYCHIC"],"baseHp":60,"baseAtk":40,"baseDef":80,"baseSpAtk":60,"baseSpDef":45,"baseSpeed":40,"evolvesToId":103,"ancestrais":[]},"103":{"id":103,"nome":"Exeggutor","tipos":["GRASS","PSYCHIC"],"baseHp":95,"baseAtk":95,"baseDef":85,"baseSpAtk":125,"baseSpDef":75,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":102,"passos":1,"bases":{"hp":60,"atk":40,"def":80,"spAtk":60,"spDef":45,"speed":40}}]},"104":{"id":104,"nome":"Cubone","tipos":["GROUND"],"baseHp":50,"baseAtk":50,"baseDef":95,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":35,"evolvesToId":105,"ancestrais":[]},"105":{"id":105,"nome":"Marowak","tipos":["GROUND"],"baseHp":60,"baseAtk":80,"baseDef":110,"baseSpAtk":50,"baseSpDef":80,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":104,"passos":1,"bases":{"hp":50,"atk":50,"def":95,"spAtk":40,"spDef":50,"speed":35}}]},"106":{"id":106,"nome":"Hitmonlee","tipos":["FIGHTING"],"baseHp":50,"baseAtk":120,"baseDef":53,"baseSpAtk":35,"baseSpDef":110,"baseSpeed":87,"evolvesToId":0,"ancestrais":[{"id":236,"passos":1,"bases":{"hp":35,"atk":35,"def":35,"spAtk":35,"spDef":35,"speed":35}}]},"107":{"id":107,"nome":"Hitmonchan","tipos":["FIGHTING"],"baseHp":50,"baseAtk":105,"baseDef":79,"baseSpAtk":35,"baseSpDef":110,"baseSpeed":76,"evolvesToId":0,"ancestrais":[{"id":236,"passos":1,"bases":{"hp":35,"atk":35,"def":35,"spAtk":35,"spDef":35,"speed":35}}]},"108":{"id":108,"nome":"Lickitung","tipos":["NORMAL"],"baseHp":90,"baseAtk":55,"baseDef":75,"baseSpAtk":60,"baseSpDef":75,"baseSpeed":30,"evolvesToId":0,"ancestrais":[]},"109":{"id":109,"nome":"Koffing","tipos":["POISON"],"baseHp":40,"baseAtk":65,"baseDef":95,"baseSpAtk":60,"baseSpDef":45,"baseSpeed":35,"evolvesToId":110,"ancestrais":[]},"110":{"id":110,"nome":"Weezing","tipos":["POISON"],"baseHp":65,"baseAtk":90,"baseDef":120,"baseSpAtk":85,"baseSpDef":70,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":109,"passos":1,"bases":{"hp":40,"atk":65,"def":95,"spAtk":60,"spDef":45,"speed":35}}]},"111":{"id":111,"nome":"Rhyhorn","tipos":["GROUND","ROCK"],"baseHp":80,"baseAtk":85,"baseDef":95,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":25,"evolvesToId":112,"ancestrais":[]},"112":{"id":112,"nome":"Rhydon","tipos":["GROUND","ROCK"],"baseHp":105,"baseAtk":130,"baseDef":120,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":40,"evolvesToId":464,"ancestrais":[{"id":111,"passos":1,"bases":{"hp":80,"atk":85,"def":95,"spAtk":30,"spDef":30,"speed":25}}]},"113":{"id":113,"nome":"Chansey","tipos":["NORMAL"],"baseHp":250,"baseAtk":5,"baseDef":5,"baseSpAtk":35,"baseSpDef":105,"baseSpeed":50,"evolvesToId":242,"ancestrais":[{"id":440,"passos":1,"bases":{"hp":100,"atk":5,"def":5,"spAtk":15,"spDef":65,"speed":30}}]},"114":{"id":114,"nome":"Tangela","tipos":["GRASS"],"baseHp":65,"baseAtk":55,"baseDef":115,"baseSpAtk":100,"baseSpDef":40,"baseSpeed":60,"evolvesToId":465,"ancestrais":[]},"115":{"id":115,"nome":"Kangaskhan","tipos":["NORMAL"],"baseHp":105,"baseAtk":95,"baseDef":80,"baseSpAtk":40,"baseSpDef":80,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"116":{"id":116,"nome":"Horsea","tipos":["WATER"],"baseHp":30,"baseAtk":40,"baseDef":70,"baseSpAtk":70,"baseSpDef":25,"baseSpeed":60,"evolvesToId":117,"ancestrais":[]},"117":{"id":117,"nome":"Seadra","tipos":["WATER"],"baseHp":55,"baseAtk":65,"baseDef":95,"baseSpAtk":95,"baseSpDef":45,"baseSpeed":85,"evolvesToId":230,"ancestrais":[{"id":116,"passos":1,"bases":{"hp":30,"atk":40,"def":70,"spAtk":70,"spDef":25,"speed":60}}]},"118":{"id":118,"nome":"Goldeen","tipos":["WATER"],"baseHp":45,"baseAtk":67,"baseDef":60,"baseSpAtk":35,"baseSpDef":50,"baseSpeed":63,"evolvesToId":119,"ancestrais":[]},"119":{"id":119,"nome":"Seaking","tipos":["WATER"],"baseHp":80,"baseAtk":92,"baseDef":65,"baseSpAtk":65,"baseSpDef":80,"baseSpeed":68,"evolvesToId":0,"ancestrais":[{"id":118,"passos":1,"bases":{"hp":45,"atk":67,"def":60,"spAtk":35,"spDef":50,"speed":63}}]},"120":{"id":120,"nome":"Staryu","tipos":["WATER"],"baseHp":30,"baseAtk":45,"baseDef":55,"baseSpAtk":70,"baseSpDef":55,"baseSpeed":85,"evolvesToId":121,"ancestrais":[]},"121":{"id":121,"nome":"Starmie","tipos":["WATER","PSYCHIC"],"baseHp":60,"baseAtk":75,"baseDef":85,"baseSpAtk":100,"baseSpDef":85,"baseSpeed":115,"evolvesToId":0,"ancestrais":[{"id":120,"passos":1,"bases":{"hp":30,"atk":45,"def":55,"spAtk":70,"spDef":55,"speed":85}}]},"122":{"id":122,"nome":"Mr. Mime","tipos":["PSYCHIC","FAIRY"],"baseHp":40,"baseAtk":45,"baseDef":65,"baseSpAtk":100,"baseSpDef":120,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":439,"passos":1,"bases":{"hp":20,"atk":25,"def":45,"spAtk":70,"spDef":90,"speed":60}}]},"123":{"id":123,"nome":"Scyther","tipos":["BUG","FLYING"],"baseHp":70,"baseAtk":110,"baseDef":80,"baseSpAtk":55,"baseSpDef":80,"baseSpeed":105,"evolvesToId":212,"ancestrais":[]},"124":{"id":124,"nome":"Jynx","tipos":["ICE","PSYCHIC"],"baseHp":65,"baseAtk":50,"baseDef":35,"baseSpAtk":115,"baseSpDef":95,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":238,"passos":1,"bases":{"hp":45,"atk":30,"def":15,"spAtk":85,"spDef":65,"speed":65}}]},"125":{"id":125,"nome":"Electabuzz","tipos":["ELECTRIC"],"baseHp":65,"baseAtk":83,"baseDef":57,"baseSpAtk":95,"baseSpDef":85,"baseSpeed":105,"evolvesToId":466,"ancestrais":[{"id":239,"passos":1,"bases":{"hp":45,"atk":63,"def":37,"spAtk":65,"spDef":55,"speed":95}}]},"126":{"id":126,"nome":"Magmar","tipos":["FIRE"],"baseHp":65,"baseAtk":95,"baseDef":57,"baseSpAtk":100,"baseSpDef":85,"baseSpeed":93,"evolvesToId":467,"ancestrais":[{"id":240,"passos":1,"bases":{"hp":45,"atk":75,"def":37,"spAtk":70,"spDef":55,"speed":83}}]},"127":{"id":127,"nome":"Pinsir","tipos":["BUG"],"baseHp":65,"baseAtk":125,"baseDef":100,"baseSpAtk":55,"baseSpDef":70,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"128":{"id":128,"nome":"Tauros","tipos":["NORMAL"],"baseHp":75,"baseAtk":100,"baseDef":95,"baseSpAtk":40,"baseSpDef":70,"baseSpeed":110,"evolvesToId":0,"ancestrais":[]},"129":{"id":129,"nome":"Magikarp","tipos":["WATER"],"baseHp":20,"baseAtk":10,"baseDef":55,"baseSpAtk":15,"baseSpDef":20,"baseSpeed":80,"evolvesToId":130,"ancestrais":[]},"130":{"id":130,"nome":"Gyarados","tipos":["WATER","FLYING"],"baseHp":95,"baseAtk":125,"baseDef":79,"baseSpAtk":60,"baseSpDef":100,"baseSpeed":81,"evolvesToId":0,"ancestrais":[{"id":129,"passos":1,"bases":{"hp":20,"atk":10,"def":55,"spAtk":15,"spDef":20,"speed":80}}]},"131":{"id":131,"nome":"Lapras","tipos":["WATER","ICE"],"baseHp":130,"baseAtk":85,"baseDef":80,"baseSpAtk":85,"baseSpDef":95,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"132":{"id":132,"nome":"Ditto","tipos":["NORMAL"],"baseHp":48,"baseAtk":48,"baseDef":48,"baseSpAtk":48,"baseSpDef":48,"baseSpeed":48,"evolvesToId":0,"ancestrais":[]},"133":{"id":133,"nome":"Eevee","tipos":["NORMAL"],"baseHp":55,"baseAtk":55,"baseDef":50,"baseSpAtk":45,"baseSpDef":65,"baseSpeed":55,"evolvesToId":134,"ancestrais":[]},"134":{"id":134,"nome":"Vaporeon","tipos":["WATER"],"baseHp":130,"baseAtk":65,"baseDef":60,"baseSpAtk":110,"baseSpDef":95,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"135":{"id":135,"nome":"Jolteon","tipos":["ELECTRIC"],"baseHp":65,"baseAtk":65,"baseDef":60,"baseSpAtk":110,"baseSpDef":95,"baseSpeed":130,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"136":{"id":136,"nome":"Flareon","tipos":["FIRE"],"baseHp":65,"baseAtk":130,"baseDef":60,"baseSpAtk":95,"baseSpDef":110,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"137":{"id":137,"nome":"Porygon","tipos":["NORMAL"],"baseHp":65,"baseAtk":60,"baseDef":70,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":40,"evolvesToId":233,"ancestrais":[]},"138":{"id":138,"nome":"Omanyte","tipos":["ROCK","WATER"],"baseHp":35,"baseAtk":40,"baseDef":100,"baseSpAtk":90,"baseSpDef":55,"baseSpeed":35,"evolvesToId":139,"ancestrais":[]},"139":{"id":139,"nome":"Omastar","tipos":["ROCK","WATER"],"baseHp":70,"baseAtk":60,"baseDef":125,"baseSpAtk":115,"baseSpDef":70,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":138,"passos":1,"bases":{"hp":35,"atk":40,"def":100,"spAtk":90,"spDef":55,"speed":35}}]},"140":{"id":140,"nome":"Kabuto","tipos":["ROCK","WATER"],"baseHp":30,"baseAtk":80,"baseDef":90,"baseSpAtk":55,"baseSpDef":45,"baseSpeed":55,"evolvesToId":141,"ancestrais":[]},"141":{"id":141,"nome":"Kabutops","tipos":["ROCK","WATER"],"baseHp":60,"baseAtk":115,"baseDef":105,"baseSpAtk":65,"baseSpDef":70,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":140,"passos":1,"bases":{"hp":30,"atk":80,"def":90,"spAtk":55,"spDef":45,"speed":55}}]},"142":{"id":142,"nome":"Aerodactyl","tipos":["ROCK","FLYING"],"baseHp":80,"baseAtk":105,"baseDef":65,"baseSpAtk":60,"baseSpDef":75,"baseSpeed":130,"evolvesToId":0,"ancestrais":[]},"143":{"id":143,"nome":"Snorlax","tipos":["NORMAL"],"baseHp":160,"baseAtk":110,"baseDef":65,"baseSpAtk":65,"baseSpDef":110,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":446,"passos":1,"bases":{"hp":135,"atk":85,"def":40,"spAtk":40,"spDef":85,"speed":5}}]},"144":{"id":144,"nome":"Articuno","tipos":["ICE","FLYING"],"baseHp":90,"baseAtk":85,"baseDef":100,"baseSpAtk":95,"baseSpDef":125,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"145":{"id":145,"nome":"Zapdos","tipos":["ELECTRIC","FLYING"],"baseHp":90,"baseAtk":90,"baseDef":85,"baseSpAtk":125,"baseSpDef":90,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"146":{"id":146,"nome":"Moltres","tipos":["FIRE","FLYING"],"baseHp":90,"baseAtk":100,"baseDef":90,"baseSpAtk":125,"baseSpDef":85,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"147":{"id":147,"nome":"Dratini","tipos":["DRAGON"],"baseHp":41,"baseAtk":64,"baseDef":45,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":50,"evolvesToId":148,"ancestrais":[]},"148":{"id":148,"nome":"Dragonair","tipos":["DRAGON"],"baseHp":61,"baseAtk":84,"baseDef":65,"baseSpAtk":70,"baseSpDef":70,"baseSpeed":70,"evolvesToId":149,"ancestrais":[{"id":147,"passos":1,"bases":{"hp":41,"atk":64,"def":45,"spAtk":50,"spDef":50,"speed":50}}]},"149":{"id":149,"nome":"Dragonite","tipos":["DRAGON","FLYING"],"baseHp":91,"baseAtk":134,"baseDef":95,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":148,"passos":1,"bases":{"hp":61,"atk":84,"def":65,"spAtk":70,"spDef":70,"speed":70}},{"id":147,"passos":2,"bases":{"hp":41,"atk":64,"def":45,"spAtk":50,"spDef":50,"speed":50}}]},"150":{"id":150,"nome":"Mewtwo","tipos":["PSYCHIC"],"baseHp":106,"baseAtk":110,"baseDef":90,"baseSpAtk":154,"baseSpDef":90,"baseSpeed":130,"evolvesToId":0,"ancestrais":[]},"151":{"id":151,"nome":"Mew","tipos":["PSYCHIC"],"baseHp":100,"baseAtk":100,"baseDef":100,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"152":{"id":152,"nome":"Chikorita","tipos":["GRASS"],"baseHp":45,"baseAtk":49,"baseDef":65,"baseSpAtk":49,"baseSpDef":65,"baseSpeed":45,"evolvesToId":153,"ancestrais":[]},"153":{"id":153,"nome":"Bayleef","tipos":["GRASS"],"baseHp":60,"baseAtk":62,"baseDef":80,"baseSpAtk":63,"baseSpDef":80,"baseSpeed":60,"evolvesToId":154,"ancestrais":[{"id":152,"passos":1,"bases":{"hp":45,"atk":49,"def":65,"spAtk":49,"spDef":65,"speed":45}}]},"154":{"id":154,"nome":"Meganium","tipos":["GRASS"],"baseHp":80,"baseAtk":82,"baseDef":100,"baseSpAtk":83,"baseSpDef":100,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":153,"passos":1,"bases":{"hp":60,"atk":62,"def":80,"spAtk":63,"spDef":80,"speed":60}},{"id":152,"passos":2,"bases":{"hp":45,"atk":49,"def":65,"spAtk":49,"spDef":65,"speed":45}}]},"155":{"id":155,"nome":"Cyndaquil","tipos":["FIRE"],"baseHp":39,"baseAtk":52,"baseDef":43,"baseSpAtk":60,"baseSpDef":50,"baseSpeed":65,"evolvesToId":156,"ancestrais":[]},"156":{"id":156,"nome":"Quilava","tipos":["FIRE"],"baseHp":58,"baseAtk":64,"baseDef":58,"baseSpAtk":80,"baseSpDef":65,"baseSpeed":80,"evolvesToId":157,"ancestrais":[{"id":155,"passos":1,"bases":{"hp":39,"atk":52,"def":43,"spAtk":60,"spDef":50,"speed":65}}]},"157":{"id":157,"nome":"Typhlosion","tipos":["FIRE"],"baseHp":78,"baseAtk":84,"baseDef":78,"baseSpAtk":109,"baseSpDef":85,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":156,"passos":1,"bases":{"hp":58,"atk":64,"def":58,"spAtk":80,"spDef":65,"speed":80}},{"id":155,"passos":2,"bases":{"hp":39,"atk":52,"def":43,"spAtk":60,"spDef":50,"speed":65}}]},"158":{"id":158,"nome":"Totodile","tipos":["WATER"],"baseHp":50,"baseAtk":65,"baseDef":64,"baseSpAtk":44,"baseSpDef":48,"baseSpeed":43,"evolvesToId":159,"ancestrais":[]},"159":{"id":159,"nome":"Croconaw","tipos":["WATER"],"baseHp":65,"baseAtk":80,"baseDef":80,"baseSpAtk":59,"baseSpDef":63,"baseSpeed":58,"evolvesToId":160,"ancestrais":[{"id":158,"passos":1,"bases":{"hp":50,"atk":65,"def":64,"spAtk":44,"spDef":48,"speed":43}}]},"160":{"id":160,"nome":"Feraligatr","tipos":["WATER"],"baseHp":85,"baseAtk":105,"baseDef":100,"baseSpAtk":79,"baseSpDef":83,"baseSpeed":78,"evolvesToId":0,"ancestrais":[{"id":159,"passos":1,"bases":{"hp":65,"atk":80,"def":80,"spAtk":59,"spDef":63,"speed":58}},{"id":158,"passos":2,"bases":{"hp":50,"atk":65,"def":64,"spAtk":44,"spDef":48,"speed":43}}]},"161":{"id":161,"nome":"Sentret","tipos":["NORMAL"],"baseHp":35,"baseAtk":46,"baseDef":34,"baseSpAtk":35,"baseSpDef":45,"baseSpeed":20,"evolvesToId":162,"ancestrais":[]},"162":{"id":162,"nome":"Furret","tipos":["NORMAL"],"baseHp":85,"baseAtk":76,"baseDef":64,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":161,"passos":1,"bases":{"hp":35,"atk":46,"def":34,"spAtk":35,"spDef":45,"speed":20}}]},"163":{"id":163,"nome":"Hoothoot","tipos":["NORMAL","FLYING"],"baseHp":60,"baseAtk":30,"baseDef":30,"baseSpAtk":36,"baseSpDef":56,"baseSpeed":50,"evolvesToId":164,"ancestrais":[]},"164":{"id":164,"nome":"Noctowl","tipos":["NORMAL","FLYING"],"baseHp":100,"baseAtk":50,"baseDef":50,"baseSpAtk":86,"baseSpDef":96,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":163,"passos":1,"bases":{"hp":60,"atk":30,"def":30,"spAtk":36,"spDef":56,"speed":50}}]},"165":{"id":165,"nome":"Ledyba","tipos":["BUG","FLYING"],"baseHp":40,"baseAtk":20,"baseDef":30,"baseSpAtk":40,"baseSpDef":80,"baseSpeed":55,"evolvesToId":166,"ancestrais":[]},"166":{"id":166,"nome":"Ledian","tipos":["BUG","FLYING"],"baseHp":55,"baseAtk":35,"baseDef":50,"baseSpAtk":55,"baseSpDef":110,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":165,"passos":1,"bases":{"hp":40,"atk":20,"def":30,"spAtk":40,"spDef":80,"speed":55}}]},"167":{"id":167,"nome":"Spinarak","tipos":["BUG","POISON"],"baseHp":40,"baseAtk":60,"baseDef":40,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":30,"evolvesToId":168,"ancestrais":[]},"168":{"id":168,"nome":"Ariados","tipos":["BUG","POISON"],"baseHp":70,"baseAtk":90,"baseDef":70,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":167,"passos":1,"bases":{"hp":40,"atk":60,"def":40,"spAtk":40,"spDef":40,"speed":30}}]},"169":{"id":169,"nome":"Crobat","tipos":["POISON","FLYING"],"baseHp":85,"baseAtk":90,"baseDef":80,"baseSpAtk":70,"baseSpDef":80,"baseSpeed":130,"evolvesToId":0,"ancestrais":[{"id":42,"passos":1,"bases":{"hp":75,"atk":80,"def":70,"spAtk":65,"spDef":75,"speed":90}},{"id":41,"passos":2,"bases":{"hp":40,"atk":45,"def":35,"spAtk":30,"spDef":40,"speed":55}}]},"170":{"id":170,"nome":"Chinchou","tipos":["WATER","ELECTRIC"],"baseHp":75,"baseAtk":38,"baseDef":38,"baseSpAtk":56,"baseSpDef":56,"baseSpeed":67,"evolvesToId":171,"ancestrais":[]},"171":{"id":171,"nome":"Lanturn","tipos":["WATER","ELECTRIC"],"baseHp":125,"baseAtk":58,"baseDef":58,"baseSpAtk":76,"baseSpDef":76,"baseSpeed":67,"evolvesToId":0,"ancestrais":[{"id":170,"passos":1,"bases":{"hp":75,"atk":38,"def":38,"spAtk":56,"spDef":56,"speed":67}}]},"172":{"id":172,"nome":"Pichu","tipos":["ELECTRIC"],"baseHp":20,"baseAtk":40,"baseDef":15,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":60,"evolvesToId":25,"ancestrais":[]},"173":{"id":173,"nome":"Cleffa","tipos":["FAIRY"],"baseHp":50,"baseAtk":25,"baseDef":28,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":15,"evolvesToId":35,"ancestrais":[]},"174":{"id":174,"nome":"Igglybuff","tipos":["NORMAL","FAIRY"],"baseHp":90,"baseAtk":30,"baseDef":15,"baseSpAtk":40,"baseSpDef":20,"baseSpeed":15,"evolvesToId":39,"ancestrais":[]},"175":{"id":175,"nome":"Togepi","tipos":["FAIRY"],"baseHp":35,"baseAtk":20,"baseDef":65,"baseSpAtk":40,"baseSpDef":65,"baseSpeed":20,"evolvesToId":176,"ancestrais":[]},"176":{"id":176,"nome":"Togetic","tipos":["FAIRY","FLYING"],"baseHp":55,"baseAtk":40,"baseDef":85,"baseSpAtk":80,"baseSpDef":105,"baseSpeed":40,"evolvesToId":468,"ancestrais":[{"id":175,"passos":1,"bases":{"hp":35,"atk":20,"def":65,"spAtk":40,"spDef":65,"speed":20}}]},"177":{"id":177,"nome":"Natu","tipos":["PSYCHIC","FLYING"],"baseHp":40,"baseAtk":50,"baseDef":45,"baseSpAtk":70,"baseSpDef":45,"baseSpeed":70,"evolvesToId":178,"ancestrais":[]},"178":{"id":178,"nome":"Xatu","tipos":["PSYCHIC","FLYING"],"baseHp":65,"baseAtk":75,"baseDef":70,"baseSpAtk":95,"baseSpDef":70,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":177,"passos":1,"bases":{"hp":40,"atk":50,"def":45,"spAtk":70,"spDef":45,"speed":70}}]},"179":{"id":179,"nome":"Mareep","tipos":["ELECTRIC"],"baseHp":55,"baseAtk":40,"baseDef":40,"baseSpAtk":65,"baseSpDef":45,"baseSpeed":35,"evolvesToId":180,"ancestrais":[]},"180":{"id":180,"nome":"Flaaffy","tipos":["ELECTRIC"],"baseHp":70,"baseAtk":55,"baseDef":55,"baseSpAtk":80,"baseSpDef":60,"baseSpeed":45,"evolvesToId":181,"ancestrais":[{"id":179,"passos":1,"bases":{"hp":55,"atk":40,"def":40,"spAtk":65,"spDef":45,"speed":35}}]},"181":{"id":181,"nome":"Ampharos","tipos":["ELECTRIC"],"baseHp":90,"baseAtk":75,"baseDef":85,"baseSpAtk":115,"baseSpDef":90,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":180,"passos":1,"bases":{"hp":70,"atk":55,"def":55,"spAtk":80,"spDef":60,"speed":45}},{"id":179,"passos":2,"bases":{"hp":55,"atk":40,"def":40,"spAtk":65,"spDef":45,"speed":35}}]},"182":{"id":182,"nome":"Bellossom","tipos":["GRASS"],"baseHp":75,"baseAtk":80,"baseDef":95,"baseSpAtk":90,"baseSpDef":100,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":44,"passos":1,"bases":{"hp":60,"atk":65,"def":70,"spAtk":85,"spDef":75,"speed":40}},{"id":43,"passos":2,"bases":{"hp":45,"atk":50,"def":55,"spAtk":75,"spDef":65,"speed":30}}]},"183":{"id":183,"nome":"Marill","tipos":["WATER","FAIRY"],"baseHp":70,"baseAtk":20,"baseDef":50,"baseSpAtk":20,"baseSpDef":50,"baseSpeed":40,"evolvesToId":184,"ancestrais":[{"id":298,"passos":1,"bases":{"hp":50,"atk":20,"def":40,"spAtk":20,"spDef":40,"speed":20}}]},"184":{"id":184,"nome":"Azumarill","tipos":["WATER","FAIRY"],"baseHp":100,"baseAtk":50,"baseDef":80,"baseSpAtk":60,"baseSpDef":80,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":183,"passos":1,"bases":{"hp":70,"atk":20,"def":50,"spAtk":20,"spDef":50,"speed":40}},{"id":298,"passos":2,"bases":{"hp":50,"atk":20,"def":40,"spAtk":20,"spDef":40,"speed":20}}]},"185":{"id":185,"nome":"Sudowoodo","tipos":["ROCK"],"baseHp":70,"baseAtk":100,"baseDef":115,"baseSpAtk":30,"baseSpDef":65,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":438,"passos":1,"bases":{"hp":50,"atk":80,"def":95,"spAtk":10,"spDef":45,"speed":10}}]},"186":{"id":186,"nome":"Politoed","tipos":["WATER"],"baseHp":90,"baseAtk":75,"baseDef":75,"baseSpAtk":90,"baseSpDef":100,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":61,"passos":1,"bases":{"hp":65,"atk":65,"def":65,"spAtk":50,"spDef":50,"speed":90}},{"id":60,"passos":2,"bases":{"hp":40,"atk":50,"def":40,"spAtk":40,"spDef":40,"speed":90}}]},"187":{"id":187,"nome":"Hoppip","tipos":["GRASS","FLYING"],"baseHp":35,"baseAtk":35,"baseDef":40,"baseSpAtk":35,"baseSpDef":55,"baseSpeed":50,"evolvesToId":188,"ancestrais":[]},"188":{"id":188,"nome":"Skiploom","tipos":["GRASS","FLYING"],"baseHp":55,"baseAtk":45,"baseDef":50,"baseSpAtk":45,"baseSpDef":65,"baseSpeed":80,"evolvesToId":189,"ancestrais":[{"id":187,"passos":1,"bases":{"hp":35,"atk":35,"def":40,"spAtk":35,"spDef":55,"speed":50}}]},"189":{"id":189,"nome":"Jumpluff","tipos":["GRASS","FLYING"],"baseHp":75,"baseAtk":55,"baseDef":70,"baseSpAtk":55,"baseSpDef":95,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":188,"passos":1,"bases":{"hp":55,"atk":45,"def":50,"spAtk":45,"spDef":65,"speed":80}},{"id":187,"passos":2,"bases":{"hp":35,"atk":35,"def":40,"spAtk":35,"spDef":55,"speed":50}}]},"190":{"id":190,"nome":"Aipom","tipos":["NORMAL"],"baseHp":55,"baseAtk":70,"baseDef":55,"baseSpAtk":40,"baseSpDef":55,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"191":{"id":191,"nome":"Sunkern","tipos":["GRASS"],"baseHp":30,"baseAtk":30,"baseDef":30,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":30,"evolvesToId":192,"ancestrais":[]},"192":{"id":192,"nome":"Sunflora","tipos":["GRASS"],"baseHp":75,"baseAtk":75,"baseDef":55,"baseSpAtk":105,"baseSpDef":85,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":191,"passos":1,"bases":{"hp":30,"atk":30,"def":30,"spAtk":30,"spDef":30,"speed":30}}]},"193":{"id":193,"nome":"Yanma","tipos":["BUG","FLYING"],"baseHp":65,"baseAtk":65,"baseDef":45,"baseSpAtk":75,"baseSpDef":45,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"194":{"id":194,"nome":"Wooper","tipos":["WATER","GROUND"],"baseHp":55,"baseAtk":45,"baseDef":45,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":15,"evolvesToId":195,"ancestrais":[]},"195":{"id":195,"nome":"Quagsire","tipos":["WATER","GROUND"],"baseHp":95,"baseAtk":85,"baseDef":85,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":35,"evolvesToId":0,"ancestrais":[{"id":194,"passos":1,"bases":{"hp":55,"atk":45,"def":45,"spAtk":25,"spDef":25,"speed":15}}]},"196":{"id":196,"nome":"Espeon","tipos":["PSYCHIC"],"baseHp":65,"baseAtk":65,"baseDef":60,"baseSpAtk":130,"baseSpDef":95,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"197":{"id":197,"nome":"Umbreon","tipos":["DARK"],"baseHp":95,"baseAtk":65,"baseDef":110,"baseSpAtk":60,"baseSpDef":130,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"198":{"id":198,"nome":"Murkrow","tipos":["DARK","FLYING"],"baseHp":60,"baseAtk":85,"baseDef":42,"baseSpAtk":85,"baseSpDef":42,"baseSpeed":91,"evolvesToId":0,"ancestrais":[]},"199":{"id":199,"nome":"Slowking","tipos":["WATER","PSYCHIC"],"baseHp":95,"baseAtk":75,"baseDef":80,"baseSpAtk":100,"baseSpDef":110,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":79,"passos":1,"bases":{"hp":90,"atk":65,"def":65,"spAtk":40,"spDef":40,"speed":15}}]},"200":{"id":200,"nome":"Misdreavus","tipos":["GHOST"],"baseHp":60,"baseAtk":60,"baseDef":60,"baseSpAtk":85,"baseSpDef":85,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"201":{"id":201,"nome":"Unown","tipos":["PSYCHIC"],"baseHp":48,"baseAtk":72,"baseDef":48,"baseSpAtk":72,"baseSpDef":48,"baseSpeed":48,"evolvesToId":0,"ancestrais":[]},"202":{"id":202,"nome":"Wobbuffet","tipos":["PSYCHIC"],"baseHp":190,"baseAtk":33,"baseDef":58,"baseSpAtk":33,"baseSpDef":58,"baseSpeed":33,"evolvesToId":0,"ancestrais":[{"id":360,"passos":1,"bases":{"hp":95,"atk":23,"def":48,"spAtk":23,"spDef":48,"speed":23}}]},"203":{"id":203,"nome":"Girafarig","tipos":["NORMAL","PSYCHIC"],"baseHp":70,"baseAtk":80,"baseDef":65,"baseSpAtk":90,"baseSpDef":65,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"204":{"id":204,"nome":"Pineco","tipos":["BUG"],"baseHp":50,"baseAtk":65,"baseDef":90,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":15,"evolvesToId":205,"ancestrais":[]},"205":{"id":205,"nome":"Forretress","tipos":["BUG","STEEL"],"baseHp":75,"baseAtk":90,"baseDef":140,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":204,"passos":1,"bases":{"hp":50,"atk":65,"def":90,"spAtk":35,"spDef":35,"speed":15}}]},"206":{"id":206,"nome":"Dunsparce","tipos":["NORMAL"],"baseHp":100,"baseAtk":70,"baseDef":70,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":45,"evolvesToId":0,"ancestrais":[]},"207":{"id":207,"nome":"Gligar","tipos":["GROUND","FLYING"],"baseHp":65,"baseAtk":75,"baseDef":105,"baseSpAtk":35,"baseSpDef":65,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"208":{"id":208,"nome":"Steelix","tipos":["STEEL","GROUND"],"baseHp":75,"baseAtk":85,"baseDef":200,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":95,"passos":1,"bases":{"hp":35,"atk":45,"def":160,"spAtk":30,"spDef":45,"speed":70}}]},"209":{"id":209,"nome":"Snubbull","tipos":["FAIRY"],"baseHp":60,"baseAtk":80,"baseDef":50,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":30,"evolvesToId":210,"ancestrais":[]},"210":{"id":210,"nome":"Granbull","tipos":["FAIRY"],"baseHp":90,"baseAtk":120,"baseDef":75,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":209,"passos":1,"bases":{"hp":60,"atk":80,"def":50,"spAtk":40,"spDef":40,"speed":30}}]},"211":{"id":211,"nome":"Qwilfish","tipos":["WATER","POISON"],"baseHp":65,"baseAtk":95,"baseDef":85,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"212":{"id":212,"nome":"Scizor","tipos":["BUG","STEEL"],"baseHp":70,"baseAtk":130,"baseDef":100,"baseSpAtk":55,"baseSpDef":80,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":123,"passos":1,"bases":{"hp":70,"atk":110,"def":80,"spAtk":55,"spDef":80,"speed":105}}]},"213":{"id":213,"nome":"Shuckle","tipos":["BUG","ROCK"],"baseHp":20,"baseAtk":10,"baseDef":230,"baseSpAtk":10,"baseSpDef":230,"baseSpeed":5,"evolvesToId":0,"ancestrais":[]},"214":{"id":214,"nome":"Heracross","tipos":["BUG","FIGHTING"],"baseHp":80,"baseAtk":125,"baseDef":75,"baseSpAtk":40,"baseSpDef":95,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"215":{"id":215,"nome":"Sneasel","tipos":["DARK","ICE"],"baseHp":55,"baseAtk":95,"baseDef":55,"baseSpAtk":35,"baseSpDef":75,"baseSpeed":115,"evolvesToId":461,"ancestrais":[]},"216":{"id":216,"nome":"Teddiursa","tipos":["NORMAL"],"baseHp":60,"baseAtk":80,"baseDef":50,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":40,"evolvesToId":217,"ancestrais":[]},"217":{"id":217,"nome":"Ursaring","tipos":["NORMAL"],"baseHp":90,"baseAtk":130,"baseDef":75,"baseSpAtk":75,"baseSpDef":75,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":216,"passos":1,"bases":{"hp":60,"atk":80,"def":50,"spAtk":50,"spDef":50,"speed":40}}]},"218":{"id":218,"nome":"Slugma","tipos":["FIRE"],"baseHp":40,"baseAtk":40,"baseDef":40,"baseSpAtk":70,"baseSpDef":40,"baseSpeed":20,"evolvesToId":219,"ancestrais":[]},"219":{"id":219,"nome":"Magcargo","tipos":["FIRE","ROCK"],"baseHp":60,"baseAtk":50,"baseDef":120,"baseSpAtk":90,"baseSpDef":80,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":218,"passos":1,"bases":{"hp":40,"atk":40,"def":40,"spAtk":70,"spDef":40,"speed":20}}]},"220":{"id":220,"nome":"Swinub","tipos":["ICE","GROUND"],"baseHp":50,"baseAtk":50,"baseDef":40,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":50,"evolvesToId":221,"ancestrais":[]},"221":{"id":221,"nome":"Piloswine","tipos":["ICE","GROUND"],"baseHp":100,"baseAtk":100,"baseDef":80,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":220,"passos":1,"bases":{"hp":50,"atk":50,"def":40,"spAtk":30,"spDef":30,"speed":50}}]},"222":{"id":222,"nome":"Corsola","tipos":["WATER","ROCK"],"baseHp":65,"baseAtk":55,"baseDef":95,"baseSpAtk":65,"baseSpDef":95,"baseSpeed":35,"evolvesToId":0,"ancestrais":[]},"223":{"id":223,"nome":"Remoraid","tipos":["WATER"],"baseHp":35,"baseAtk":65,"baseDef":35,"baseSpAtk":65,"baseSpDef":35,"baseSpeed":65,"evolvesToId":224,"ancestrais":[]},"224":{"id":224,"nome":"Octillery","tipos":["WATER"],"baseHp":75,"baseAtk":105,"baseDef":75,"baseSpAtk":105,"baseSpDef":75,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":223,"passos":1,"bases":{"hp":35,"atk":65,"def":35,"spAtk":65,"spDef":35,"speed":65}}]},"225":{"id":225,"nome":"Delibird","tipos":["ICE","FLYING"],"baseHp":45,"baseAtk":55,"baseDef":45,"baseSpAtk":65,"baseSpDef":45,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"226":{"id":226,"nome":"Mantine","tipos":["WATER","FLYING"],"baseHp":85,"baseAtk":40,"baseDef":70,"baseSpAtk":80,"baseSpDef":140,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":458,"passos":1,"bases":{"hp":45,"atk":20,"def":50,"spAtk":60,"spDef":120,"speed":50}}]},"227":{"id":227,"nome":"Skarmory","tipos":["STEEL","FLYING"],"baseHp":65,"baseAtk":80,"baseDef":140,"baseSpAtk":40,"baseSpDef":70,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"228":{"id":228,"nome":"Houndour","tipos":["DARK","FIRE"],"baseHp":45,"baseAtk":60,"baseDef":30,"baseSpAtk":80,"baseSpDef":50,"baseSpeed":65,"evolvesToId":229,"ancestrais":[]},"229":{"id":229,"nome":"Houndoom","tipos":["DARK","FIRE"],"baseHp":75,"baseAtk":90,"baseDef":50,"baseSpAtk":110,"baseSpDef":80,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":228,"passos":1,"bases":{"hp":45,"atk":60,"def":30,"spAtk":80,"spDef":50,"speed":65}}]},"230":{"id":230,"nome":"Kingdra","tipos":["WATER","DRAGON"],"baseHp":75,"baseAtk":95,"baseDef":95,"baseSpAtk":95,"baseSpDef":95,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":117,"passos":1,"bases":{"hp":55,"atk":65,"def":95,"spAtk":95,"spDef":45,"speed":85}},{"id":116,"passos":2,"bases":{"hp":30,"atk":40,"def":70,"spAtk":70,"spDef":25,"speed":60}}]},"231":{"id":231,"nome":"Phanpy","tipos":["GROUND"],"baseHp":90,"baseAtk":60,"baseDef":60,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":40,"evolvesToId":232,"ancestrais":[]},"232":{"id":232,"nome":"Donphan","tipos":["GROUND"],"baseHp":90,"baseAtk":120,"baseDef":120,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":231,"passos":1,"bases":{"hp":90,"atk":60,"def":60,"spAtk":40,"spDef":40,"speed":40}}]},"233":{"id":233,"nome":"Porygon2","tipos":["NORMAL"],"baseHp":85,"baseAtk":80,"baseDef":90,"baseSpAtk":105,"baseSpDef":95,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":137,"passos":1,"bases":{"hp":65,"atk":60,"def":70,"spAtk":85,"spDef":75,"speed":40}}]},"234":{"id":234,"nome":"Stantler","tipos":["NORMAL"],"baseHp":73,"baseAtk":95,"baseDef":62,"baseSpAtk":85,"baseSpDef":65,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"235":{"id":235,"nome":"Smeargle","tipos":["NORMAL"],"baseHp":55,"baseAtk":20,"baseDef":35,"baseSpAtk":20,"baseSpDef":45,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"236":{"id":236,"nome":"Tyrogue","tipos":["FIGHTING"],"baseHp":35,"baseAtk":35,"baseDef":35,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":35,"evolvesToId":237,"ancestrais":[]},"237":{"id":237,"nome":"Hitmontop","tipos":["FIGHTING"],"baseHp":50,"baseAtk":95,"baseDef":95,"baseSpAtk":35,"baseSpDef":110,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":236,"passos":1,"bases":{"hp":35,"atk":35,"def":35,"spAtk":35,"spDef":35,"speed":35}}]},"238":{"id":238,"nome":"Smoochum","tipos":["ICE","PSYCHIC"],"baseHp":45,"baseAtk":30,"baseDef":15,"baseSpAtk":85,"baseSpDef":65,"baseSpeed":65,"evolvesToId":124,"ancestrais":[]},"239":{"id":239,"nome":"Elekid","tipos":["ELECTRIC"],"baseHp":45,"baseAtk":63,"baseDef":37,"baseSpAtk":65,"baseSpDef":55,"baseSpeed":95,"evolvesToId":125,"ancestrais":[]},"240":{"id":240,"nome":"Magby","tipos":["FIRE"],"baseHp":45,"baseAtk":75,"baseDef":37,"baseSpAtk":70,"baseSpDef":55,"baseSpeed":83,"evolvesToId":126,"ancestrais":[]},"241":{"id":241,"nome":"Miltank","tipos":["NORMAL"],"baseHp":95,"baseAtk":80,"baseDef":105,"baseSpAtk":40,"baseSpDef":70,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"242":{"id":242,"nome":"Blissey","tipos":["NORMAL"],"baseHp":255,"baseAtk":10,"baseDef":10,"baseSpAtk":75,"baseSpDef":135,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":113,"passos":1,"bases":{"hp":250,"atk":5,"def":5,"spAtk":35,"spDef":105,"speed":50}},{"id":440,"passos":2,"bases":{"hp":100,"atk":5,"def":5,"spAtk":15,"spDef":65,"speed":30}}]},"243":{"id":243,"nome":"Raikou","tipos":["ELECTRIC"],"baseHp":90,"baseAtk":85,"baseDef":75,"baseSpAtk":115,"baseSpDef":100,"baseSpeed":115,"evolvesToId":0,"ancestrais":[]},"244":{"id":244,"nome":"Entei","tipos":["FIRE"],"baseHp":115,"baseAtk":115,"baseDef":85,"baseSpAtk":90,"baseSpDef":75,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"245":{"id":245,"nome":"Suicune","tipos":["WATER"],"baseHp":100,"baseAtk":75,"baseDef":115,"baseSpAtk":90,"baseSpDef":115,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"246":{"id":246,"nome":"Larvitar","tipos":["ROCK","GROUND"],"baseHp":50,"baseAtk":64,"baseDef":50,"baseSpAtk":45,"baseSpDef":50,"baseSpeed":41,"evolvesToId":247,"ancestrais":[]},"247":{"id":247,"nome":"Pupitar","tipos":["ROCK","GROUND"],"baseHp":70,"baseAtk":84,"baseDef":70,"baseSpAtk":65,"baseSpDef":70,"baseSpeed":51,"evolvesToId":248,"ancestrais":[{"id":246,"passos":1,"bases":{"hp":50,"atk":64,"def":50,"spAtk":45,"spDef":50,"speed":41}}]},"248":{"id":248,"nome":"Tyranitar","tipos":["ROCK","DARK"],"baseHp":100,"baseAtk":134,"baseDef":110,"baseSpAtk":95,"baseSpDef":100,"baseSpeed":61,"evolvesToId":0,"ancestrais":[{"id":247,"passos":1,"bases":{"hp":70,"atk":84,"def":70,"spAtk":65,"spDef":70,"speed":51}},{"id":246,"passos":2,"bases":{"hp":50,"atk":64,"def":50,"spAtk":45,"spDef":50,"speed":41}}]},"249":{"id":249,"nome":"Lugia","tipos":["PSYCHIC","FLYING"],"baseHp":106,"baseAtk":90,"baseDef":130,"baseSpAtk":90,"baseSpDef":154,"baseSpeed":110,"evolvesToId":0,"ancestrais":[]},"250":{"id":250,"nome":"Ho-oh","tipos":["FIRE","FLYING"],"baseHp":106,"baseAtk":130,"baseDef":90,"baseSpAtk":110,"baseSpDef":154,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"251":{"id":251,"nome":"Celebi","tipos":["PSYCHIC","GRASS"],"baseHp":100,"baseAtk":100,"baseDef":100,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"252":{"id":252,"nome":"Treecko","tipos":["GRASS"],"baseHp":40,"baseAtk":45,"baseDef":35,"baseSpAtk":65,"baseSpDef":55,"baseSpeed":70,"evolvesToId":253,"ancestrais":[]},"253":{"id":253,"nome":"Grovyle","tipos":["GRASS"],"baseHp":50,"baseAtk":65,"baseDef":45,"baseSpAtk":85,"baseSpDef":65,"baseSpeed":95,"evolvesToId":254,"ancestrais":[{"id":252,"passos":1,"bases":{"hp":40,"atk":45,"def":35,"spAtk":65,"spDef":55,"speed":70}}]},"254":{"id":254,"nome":"Sceptile","tipos":["GRASS"],"baseHp":70,"baseAtk":85,"baseDef":65,"baseSpAtk":105,"baseSpDef":85,"baseSpeed":120,"evolvesToId":0,"ancestrais":[{"id":253,"passos":1,"bases":{"hp":50,"atk":65,"def":45,"spAtk":85,"spDef":65,"speed":95}},{"id":252,"passos":2,"bases":{"hp":40,"atk":45,"def":35,"spAtk":65,"spDef":55,"speed":70}}]},"255":{"id":255,"nome":"Torchic","tipos":["FIRE"],"baseHp":45,"baseAtk":60,"baseDef":40,"baseSpAtk":70,"baseSpDef":50,"baseSpeed":45,"evolvesToId":256,"ancestrais":[]},"256":{"id":256,"nome":"Combusken","tipos":["FIRE","FIGHTING"],"baseHp":60,"baseAtk":85,"baseDef":60,"baseSpAtk":85,"baseSpDef":60,"baseSpeed":55,"evolvesToId":257,"ancestrais":[{"id":255,"passos":1,"bases":{"hp":45,"atk":60,"def":40,"spAtk":70,"spDef":50,"speed":45}}]},"257":{"id":257,"nome":"Blaziken","tipos":["FIRE","FIGHTING"],"baseHp":80,"baseAtk":120,"baseDef":70,"baseSpAtk":110,"baseSpDef":70,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":256,"passos":1,"bases":{"hp":60,"atk":85,"def":60,"spAtk":85,"spDef":60,"speed":55}},{"id":255,"passos":2,"bases":{"hp":45,"atk":60,"def":40,"spAtk":70,"spDef":50,"speed":45}}]},"258":{"id":258,"nome":"Mudkip","tipos":["WATER"],"baseHp":50,"baseAtk":70,"baseDef":50,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":40,"evolvesToId":259,"ancestrais":[]},"259":{"id":259,"nome":"Marshtomp","tipos":["WATER","GROUND"],"baseHp":70,"baseAtk":85,"baseDef":70,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":50,"evolvesToId":260,"ancestrais":[{"id":258,"passos":1,"bases":{"hp":50,"atk":70,"def":50,"spAtk":50,"spDef":50,"speed":40}}]},"260":{"id":260,"nome":"Swampert","tipos":["WATER","GROUND"],"baseHp":100,"baseAtk":110,"baseDef":90,"baseSpAtk":85,"baseSpDef":90,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":259,"passos":1,"bases":{"hp":70,"atk":85,"def":70,"spAtk":60,"spDef":70,"speed":50}},{"id":258,"passos":2,"bases":{"hp":50,"atk":70,"def":50,"spAtk":50,"spDef":50,"speed":40}}]},"261":{"id":261,"nome":"Poochyena","tipos":["DARK"],"baseHp":35,"baseAtk":55,"baseDef":35,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":35,"evolvesToId":262,"ancestrais":[]},"262":{"id":262,"nome":"Mightyena","tipos":["DARK"],"baseHp":70,"baseAtk":90,"baseDef":70,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":261,"passos":1,"bases":{"hp":35,"atk":55,"def":35,"spAtk":30,"spDef":30,"speed":35}}]},"263":{"id":263,"nome":"Zigzagoon","tipos":["NORMAL"],"baseHp":38,"baseAtk":30,"baseDef":41,"baseSpAtk":30,"baseSpDef":41,"baseSpeed":60,"evolvesToId":264,"ancestrais":[]},"264":{"id":264,"nome":"Linoone","tipos":["NORMAL"],"baseHp":78,"baseAtk":70,"baseDef":61,"baseSpAtk":50,"baseSpDef":61,"baseSpeed":100,"evolvesToId":862,"ancestrais":[{"id":263,"passos":1,"bases":{"hp":38,"atk":30,"def":41,"spAtk":30,"spDef":41,"speed":60}}]},"265":{"id":265,"nome":"Wurmple","tipos":["BUG"],"baseHp":45,"baseAtk":45,"baseDef":35,"baseSpAtk":20,"baseSpDef":30,"baseSpeed":20,"evolvesToId":266,"ancestrais":[]},"266":{"id":266,"nome":"Silcoon","tipos":["BUG"],"baseHp":50,"baseAtk":35,"baseDef":55,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":15,"evolvesToId":267,"ancestrais":[{"id":265,"passos":1,"bases":{"hp":45,"atk":45,"def":35,"spAtk":20,"spDef":30,"speed":20}}]},"267":{"id":267,"nome":"Beautifly","tipos":["BUG","FLYING"],"baseHp":60,"baseAtk":70,"baseDef":50,"baseSpAtk":100,"baseSpDef":50,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":266,"passos":1,"bases":{"hp":50,"atk":35,"def":55,"spAtk":25,"spDef":25,"speed":15}},{"id":265,"passos":2,"bases":{"hp":45,"atk":45,"def":35,"spAtk":20,"spDef":30,"speed":20}}]},"268":{"id":268,"nome":"Cascoon","tipos":["BUG"],"baseHp":50,"baseAtk":35,"baseDef":55,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":15,"evolvesToId":269,"ancestrais":[{"id":265,"passos":1,"bases":{"hp":45,"atk":45,"def":35,"spAtk":20,"spDef":30,"speed":20}}]},"269":{"id":269,"nome":"Dustox","tipos":["BUG","POISON"],"baseHp":60,"baseAtk":50,"baseDef":70,"baseSpAtk":50,"baseSpDef":90,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":268,"passos":1,"bases":{"hp":50,"atk":35,"def":55,"spAtk":25,"spDef":25,"speed":15}},{"id":265,"passos":2,"bases":{"hp":45,"atk":45,"def":35,"spAtk":20,"spDef":30,"speed":20}}]},"270":{"id":270,"nome":"Lotad","tipos":["WATER","GRASS"],"baseHp":40,"baseAtk":30,"baseDef":30,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":30,"evolvesToId":271,"ancestrais":[]},"271":{"id":271,"nome":"Lombre","tipos":["WATER","GRASS"],"baseHp":60,"baseAtk":50,"baseDef":50,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":50,"evolvesToId":272,"ancestrais":[{"id":270,"passos":1,"bases":{"hp":40,"atk":30,"def":30,"spAtk":40,"spDef":50,"speed":30}}]},"272":{"id":272,"nome":"Ludicolo","tipos":["WATER","GRASS"],"baseHp":80,"baseAtk":70,"baseDef":70,"baseSpAtk":90,"baseSpDef":100,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":271,"passos":1,"bases":{"hp":60,"atk":50,"def":50,"spAtk":60,"spDef":70,"speed":50}},{"id":270,"passos":2,"bases":{"hp":40,"atk":30,"def":30,"spAtk":40,"spDef":50,"speed":30}}]},"273":{"id":273,"nome":"Seedot","tipos":["GRASS"],"baseHp":40,"baseAtk":40,"baseDef":50,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":30,"evolvesToId":274,"ancestrais":[]},"274":{"id":274,"nome":"Nuzleaf","tipos":["GRASS","DARK"],"baseHp":70,"baseAtk":70,"baseDef":40,"baseSpAtk":60,"baseSpDef":40,"baseSpeed":60,"evolvesToId":275,"ancestrais":[{"id":273,"passos":1,"bases":{"hp":40,"atk":40,"def":50,"spAtk":30,"spDef":30,"speed":30}}]},"275":{"id":275,"nome":"Shiftry","tipos":["GRASS","DARK"],"baseHp":90,"baseAtk":100,"baseDef":60,"baseSpAtk":90,"baseSpDef":60,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":274,"passos":1,"bases":{"hp":70,"atk":70,"def":40,"spAtk":60,"spDef":40,"speed":60}},{"id":273,"passos":2,"bases":{"hp":40,"atk":40,"def":50,"spAtk":30,"spDef":30,"speed":30}}]},"276":{"id":276,"nome":"Taillow","tipos":["NORMAL","FLYING"],"baseHp":40,"baseAtk":55,"baseDef":30,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":85,"evolvesToId":277,"ancestrais":[]},"277":{"id":277,"nome":"Swellow","tipos":["NORMAL","FLYING"],"baseHp":60,"baseAtk":85,"baseDef":60,"baseSpAtk":75,"baseSpDef":50,"baseSpeed":125,"evolvesToId":0,"ancestrais":[{"id":276,"passos":1,"bases":{"hp":40,"atk":55,"def":30,"spAtk":30,"spDef":30,"speed":85}}]},"278":{"id":278,"nome":"Wingull","tipos":["WATER","FLYING"],"baseHp":40,"baseAtk":30,"baseDef":30,"baseSpAtk":55,"baseSpDef":30,"baseSpeed":85,"evolvesToId":279,"ancestrais":[]},"279":{"id":279,"nome":"Pelipper","tipos":["WATER","FLYING"],"baseHp":60,"baseAtk":50,"baseDef":100,"baseSpAtk":95,"baseSpDef":70,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":278,"passos":1,"bases":{"hp":40,"atk":30,"def":30,"spAtk":55,"spDef":30,"speed":85}}]},"280":{"id":280,"nome":"Ralts","tipos":["PSYCHIC","FAIRY"],"baseHp":28,"baseAtk":25,"baseDef":25,"baseSpAtk":45,"baseSpDef":35,"baseSpeed":40,"evolvesToId":281,"ancestrais":[]},"281":{"id":281,"nome":"Kirlia","tipos":["PSYCHIC","FAIRY"],"baseHp":38,"baseAtk":35,"baseDef":35,"baseSpAtk":65,"baseSpDef":55,"baseSpeed":50,"evolvesToId":282,"ancestrais":[{"id":280,"passos":1,"bases":{"hp":28,"atk":25,"def":25,"spAtk":45,"spDef":35,"speed":40}}]},"282":{"id":282,"nome":"Gardevoir","tipos":["PSYCHIC","FAIRY"],"baseHp":68,"baseAtk":65,"baseDef":65,"baseSpAtk":125,"baseSpDef":115,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":281,"passos":1,"bases":{"hp":38,"atk":35,"def":35,"spAtk":65,"spDef":55,"speed":50}},{"id":280,"passos":2,"bases":{"hp":28,"atk":25,"def":25,"spAtk":45,"spDef":35,"speed":40}}]},"283":{"id":283,"nome":"Surskit","tipos":["BUG","WATER"],"baseHp":40,"baseAtk":30,"baseDef":32,"baseSpAtk":50,"baseSpDef":52,"baseSpeed":65,"evolvesToId":284,"ancestrais":[]},"284":{"id":284,"nome":"Masquerain","tipos":["BUG","FLYING"],"baseHp":70,"baseAtk":60,"baseDef":62,"baseSpAtk":100,"baseSpDef":82,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":283,"passos":1,"bases":{"hp":40,"atk":30,"def":32,"spAtk":50,"spDef":52,"speed":65}}]},"285":{"id":285,"nome":"Shroomish","tipos":["GRASS"],"baseHp":60,"baseAtk":40,"baseDef":60,"baseSpAtk":40,"baseSpDef":60,"baseSpeed":35,"evolvesToId":286,"ancestrais":[]},"286":{"id":286,"nome":"Breloom","tipos":["GRASS","FIGHTING"],"baseHp":60,"baseAtk":130,"baseDef":80,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":285,"passos":1,"bases":{"hp":60,"atk":40,"def":60,"spAtk":40,"spDef":60,"speed":35}}]},"287":{"id":287,"nome":"Slakoth","tipos":["NORMAL"],"baseHp":60,"baseAtk":60,"baseDef":60,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":30,"evolvesToId":288,"ancestrais":[]},"288":{"id":288,"nome":"Vigoroth","tipos":["NORMAL"],"baseHp":80,"baseAtk":80,"baseDef":80,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":287,"passos":1,"bases":{"hp":60,"atk":60,"def":60,"spAtk":35,"spDef":35,"speed":30}}]},"289":{"id":289,"nome":"Slaking","tipos":["NORMAL"],"baseHp":150,"baseAtk":160,"baseDef":100,"baseSpAtk":95,"baseSpDef":65,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"290":{"id":290,"nome":"Nincada","tipos":["BUG","GROUND"],"baseHp":31,"baseAtk":45,"baseDef":90,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":40,"evolvesToId":291,"ancestrais":[]},"291":{"id":291,"nome":"Ninjask","tipos":["BUG","FLYING"],"baseHp":61,"baseAtk":90,"baseDef":45,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":160,"evolvesToId":0,"ancestrais":[{"id":290,"passos":1,"bases":{"hp":31,"atk":45,"def":90,"spAtk":30,"spDef":30,"speed":40}}]},"292":{"id":292,"nome":"Shedinja","tipos":["BUG","GHOST"],"baseHp":35,"baseAtk":90,"baseDef":45,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":290,"passos":1,"bases":{"hp":31,"atk":45,"def":90,"spAtk":30,"spDef":30,"speed":40}}]},"293":{"id":293,"nome":"Whismur","tipos":["NORMAL"],"baseHp":64,"baseAtk":51,"baseDef":23,"baseSpAtk":51,"baseSpDef":23,"baseSpeed":28,"evolvesToId":294,"ancestrais":[]},"294":{"id":294,"nome":"Loudred","tipos":["NORMAL"],"baseHp":84,"baseAtk":71,"baseDef":43,"baseSpAtk":71,"baseSpDef":43,"baseSpeed":48,"evolvesToId":295,"ancestrais":[{"id":293,"passos":1,"bases":{"hp":64,"atk":51,"def":23,"spAtk":51,"spDef":23,"speed":28}}]},"295":{"id":295,"nome":"Exploud","tipos":["NORMAL"],"baseHp":104,"baseAtk":91,"baseDef":63,"baseSpAtk":91,"baseSpDef":73,"baseSpeed":68,"evolvesToId":0,"ancestrais":[{"id":294,"passos":1,"bases":{"hp":84,"atk":71,"def":43,"spAtk":71,"spDef":43,"speed":48}},{"id":293,"passos":2,"bases":{"hp":64,"atk":51,"def":23,"spAtk":51,"spDef":23,"speed":28}}]},"296":{"id":296,"nome":"Makuhita","tipos":["FIGHTING"],"baseHp":72,"baseAtk":60,"baseDef":30,"baseSpAtk":20,"baseSpDef":30,"baseSpeed":25,"evolvesToId":0,"ancestrais":[]},"297":{"id":297,"nome":"Hariyama","tipos":["FIGHTING"],"baseHp":144,"baseAtk":120,"baseDef":60,"baseSpAtk":40,"baseSpDef":60,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"298":{"id":298,"nome":"Azurill","tipos":["NORMAL","FAIRY"],"baseHp":50,"baseAtk":20,"baseDef":40,"baseSpAtk":20,"baseSpDef":40,"baseSpeed":20,"evolvesToId":183,"ancestrais":[]},"299":{"id":299,"nome":"Nosepass","tipos":["ROCK"],"baseHp":30,"baseAtk":45,"baseDef":135,"baseSpAtk":45,"baseSpDef":90,"baseSpeed":30,"evolvesToId":476,"ancestrais":[]},"300":{"id":300,"nome":"Skitty","tipos":["NORMAL"],"baseHp":50,"baseAtk":45,"baseDef":45,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":50,"evolvesToId":301,"ancestrais":[]},"301":{"id":301,"nome":"Delcatty","tipos":["NORMAL"],"baseHp":70,"baseAtk":65,"baseDef":65,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":300,"passos":1,"bases":{"hp":50,"atk":45,"def":45,"spAtk":35,"spDef":35,"speed":50}}]},"302":{"id":302,"nome":"Sableye","tipos":["DARK","GHOST"],"baseHp":50,"baseAtk":75,"baseDef":75,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"303":{"id":303,"nome":"Mawile","tipos":["STEEL","FAIRY"],"baseHp":50,"baseAtk":85,"baseDef":85,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"304":{"id":304,"nome":"Aron","tipos":["STEEL","ROCK"],"baseHp":50,"baseAtk":70,"baseDef":100,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":30,"evolvesToId":305,"ancestrais":[]},"305":{"id":305,"nome":"Lairon","tipos":["STEEL","ROCK"],"baseHp":60,"baseAtk":90,"baseDef":140,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":40,"evolvesToId":306,"ancestrais":[{"id":304,"passos":1,"bases":{"hp":50,"atk":70,"def":100,"spAtk":40,"spDef":40,"speed":30}}]},"306":{"id":306,"nome":"Aggron","tipos":["STEEL","ROCK"],"baseHp":70,"baseAtk":110,"baseDef":180,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":305,"passos":1,"bases":{"hp":60,"atk":90,"def":140,"spAtk":50,"spDef":50,"speed":40}},{"id":304,"passos":2,"bases":{"hp":50,"atk":70,"def":100,"spAtk":40,"spDef":40,"speed":30}}]},"307":{"id":307,"nome":"Meditite","tipos":["FIGHTING","PSYCHIC"],"baseHp":30,"baseAtk":40,"baseDef":55,"baseSpAtk":40,"baseSpDef":55,"baseSpeed":60,"evolvesToId":308,"ancestrais":[]},"308":{"id":308,"nome":"Medicham","tipos":["FIGHTING","PSYCHIC"],"baseHp":60,"baseAtk":60,"baseDef":75,"baseSpAtk":60,"baseSpDef":75,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":307,"passos":1,"bases":{"hp":30,"atk":40,"def":55,"spAtk":40,"spDef":55,"speed":60}}]},"309":{"id":309,"nome":"Electrike","tipos":["ELECTRIC"],"baseHp":40,"baseAtk":45,"baseDef":40,"baseSpAtk":65,"baseSpDef":40,"baseSpeed":65,"evolvesToId":310,"ancestrais":[]},"310":{"id":310,"nome":"Manectric","tipos":["ELECTRIC"],"baseHp":70,"baseAtk":75,"baseDef":60,"baseSpAtk":105,"baseSpDef":60,"baseSpeed":105,"evolvesToId":0,"ancestrais":[{"id":309,"passos":1,"bases":{"hp":40,"atk":45,"def":40,"spAtk":65,"spDef":40,"speed":65}}]},"311":{"id":311,"nome":"Plusle","tipos":["ELECTRIC"],"baseHp":60,"baseAtk":50,"baseDef":40,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"312":{"id":312,"nome":"Minun","tipos":["ELECTRIC"],"baseHp":60,"baseAtk":40,"baseDef":50,"baseSpAtk":75,"baseSpDef":85,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"313":{"id":313,"nome":"Volbeat","tipos":["BUG"],"baseHp":65,"baseAtk":73,"baseDef":75,"baseSpAtk":47,"baseSpDef":85,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"314":{"id":314,"nome":"Illumise","tipos":["BUG"],"baseHp":65,"baseAtk":47,"baseDef":75,"baseSpAtk":73,"baseSpDef":85,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"315":{"id":315,"nome":"Roselia","tipos":["GRASS","POISON"],"baseHp":50,"baseAtk":60,"baseDef":45,"baseSpAtk":100,"baseSpDef":80,"baseSpeed":65,"evolvesToId":407,"ancestrais":[{"id":406,"passos":1,"bases":{"hp":40,"atk":30,"def":35,"spAtk":50,"spDef":70,"speed":55}}]},"316":{"id":316,"nome":"Gulpin","tipos":["POISON"],"baseHp":70,"baseAtk":43,"baseDef":53,"baseSpAtk":43,"baseSpDef":53,"baseSpeed":40,"evolvesToId":317,"ancestrais":[]},"317":{"id":317,"nome":"Swalot","tipos":["POISON"],"baseHp":100,"baseAtk":73,"baseDef":83,"baseSpAtk":73,"baseSpDef":83,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":316,"passos":1,"bases":{"hp":70,"atk":43,"def":53,"spAtk":43,"spDef":53,"speed":40}}]},"318":{"id":318,"nome":"Carvanha","tipos":["WATER","DARK"],"baseHp":45,"baseAtk":90,"baseDef":20,"baseSpAtk":65,"baseSpDef":20,"baseSpeed":65,"evolvesToId":319,"ancestrais":[]},"319":{"id":319,"nome":"Sharpedo","tipos":["WATER","DARK"],"baseHp":70,"baseAtk":120,"baseDef":40,"baseSpAtk":95,"baseSpDef":40,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":318,"passos":1,"bases":{"hp":45,"atk":90,"def":20,"spAtk":65,"spDef":20,"speed":65}}]},"320":{"id":320,"nome":"Wailmer","tipos":["WATER"],"baseHp":130,"baseAtk":70,"baseDef":35,"baseSpAtk":70,"baseSpDef":35,"baseSpeed":60,"evolvesToId":321,"ancestrais":[]},"321":{"id":321,"nome":"Wailord","tipos":["WATER"],"baseHp":170,"baseAtk":90,"baseDef":45,"baseSpAtk":90,"baseSpDef":45,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":320,"passos":1,"bases":{"hp":130,"atk":70,"def":35,"spAtk":70,"spDef":35,"speed":60}}]},"322":{"id":322,"nome":"Numel","tipos":["FIRE","GROUND"],"baseHp":60,"baseAtk":60,"baseDef":40,"baseSpAtk":65,"baseSpDef":45,"baseSpeed":35,"evolvesToId":323,"ancestrais":[]},"323":{"id":323,"nome":"Camerupt","tipos":["FIRE","GROUND"],"baseHp":70,"baseAtk":100,"baseDef":70,"baseSpAtk":105,"baseSpDef":75,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":322,"passos":1,"bases":{"hp":60,"atk":60,"def":40,"spAtk":65,"spDef":45,"speed":35}}]},"324":{"id":324,"nome":"Torkoal","tipos":["FIRE"],"baseHp":70,"baseAtk":85,"baseDef":140,"baseSpAtk":85,"baseSpDef":70,"baseSpeed":20,"evolvesToId":0,"ancestrais":[]},"325":{"id":325,"nome":"Spoink","tipos":["PSYCHIC"],"baseHp":60,"baseAtk":25,"baseDef":35,"baseSpAtk":70,"baseSpDef":80,"baseSpeed":60,"evolvesToId":326,"ancestrais":[]},"326":{"id":326,"nome":"Grumpig","tipos":["PSYCHIC"],"baseHp":80,"baseAtk":45,"baseDef":65,"baseSpAtk":90,"baseSpDef":110,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":325,"passos":1,"bases":{"hp":60,"atk":25,"def":35,"spAtk":70,"spDef":80,"speed":60}}]},"327":{"id":327,"nome":"Spinda","tipos":["NORMAL"],"baseHp":60,"baseAtk":60,"baseDef":60,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"328":{"id":328,"nome":"Trapinch","tipos":["GROUND"],"baseHp":45,"baseAtk":100,"baseDef":45,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":10,"evolvesToId":329,"ancestrais":[]},"329":{"id":329,"nome":"Vibrava","tipos":["GROUND","DRAGON"],"baseHp":50,"baseAtk":70,"baseDef":50,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":70,"evolvesToId":330,"ancestrais":[{"id":328,"passos":1,"bases":{"hp":45,"atk":100,"def":45,"spAtk":45,"spDef":45,"speed":10}}]},"330":{"id":330,"nome":"Flygon","tipos":["GROUND","DRAGON"],"baseHp":80,"baseAtk":100,"baseDef":80,"baseSpAtk":80,"baseSpDef":80,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":329,"passos":1,"bases":{"hp":50,"atk":70,"def":50,"spAtk":50,"spDef":50,"speed":70}},{"id":328,"passos":2,"bases":{"hp":45,"atk":100,"def":45,"spAtk":45,"spDef":45,"speed":10}}]},"331":{"id":331,"nome":"Cacnea","tipos":["GRASS"],"baseHp":50,"baseAtk":85,"baseDef":40,"baseSpAtk":85,"baseSpDef":40,"baseSpeed":35,"evolvesToId":332,"ancestrais":[]},"332":{"id":332,"nome":"Cacturne","tipos":["GRASS","DARK"],"baseHp":70,"baseAtk":115,"baseDef":60,"baseSpAtk":115,"baseSpDef":60,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":331,"passos":1,"bases":{"hp":50,"atk":85,"def":40,"spAtk":85,"spDef":40,"speed":35}}]},"333":{"id":333,"nome":"Swablu","tipos":["NORMAL","FLYING"],"baseHp":45,"baseAtk":40,"baseDef":60,"baseSpAtk":40,"baseSpDef":75,"baseSpeed":50,"evolvesToId":334,"ancestrais":[]},"334":{"id":334,"nome":"Altaria","tipos":["DRAGON","FLYING"],"baseHp":75,"baseAtk":70,"baseDef":90,"baseSpAtk":70,"baseSpDef":105,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":333,"passos":1,"bases":{"hp":45,"atk":40,"def":60,"spAtk":40,"spDef":75,"speed":50}}]},"335":{"id":335,"nome":"Zangoose","tipos":["NORMAL"],"baseHp":73,"baseAtk":115,"baseDef":60,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"336":{"id":336,"nome":"Seviper","tipos":["POISON"],"baseHp":73,"baseAtk":100,"baseDef":60,"baseSpAtk":100,"baseSpDef":60,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"337":{"id":337,"nome":"Lunatone","tipos":["ROCK","PSYCHIC"],"baseHp":90,"baseAtk":55,"baseDef":65,"baseSpAtk":95,"baseSpDef":85,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"338":{"id":338,"nome":"Solrock","tipos":["ROCK","PSYCHIC"],"baseHp":90,"baseAtk":95,"baseDef":85,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"339":{"id":339,"nome":"Barboach","tipos":["WATER","GROUND"],"baseHp":50,"baseAtk":48,"baseDef":43,"baseSpAtk":46,"baseSpDef":41,"baseSpeed":60,"evolvesToId":340,"ancestrais":[]},"340":{"id":340,"nome":"Whiscash","tipos":["WATER","GROUND"],"baseHp":110,"baseAtk":78,"baseDef":73,"baseSpAtk":76,"baseSpDef":71,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":339,"passos":1,"bases":{"hp":50,"atk":48,"def":43,"spAtk":46,"spDef":41,"speed":60}}]},"341":{"id":341,"nome":"Corphish","tipos":["WATER"],"baseHp":43,"baseAtk":80,"baseDef":65,"baseSpAtk":50,"baseSpDef":35,"baseSpeed":35,"evolvesToId":342,"ancestrais":[]},"342":{"id":342,"nome":"Crawdaunt","tipos":["WATER","DARK"],"baseHp":63,"baseAtk":120,"baseDef":85,"baseSpAtk":90,"baseSpDef":55,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":341,"passos":1,"bases":{"hp":43,"atk":80,"def":65,"spAtk":50,"spDef":35,"speed":35}}]},"343":{"id":343,"nome":"Baltoy","tipos":["GROUND","PSYCHIC"],"baseHp":40,"baseAtk":40,"baseDef":55,"baseSpAtk":40,"baseSpDef":70,"baseSpeed":55,"evolvesToId":344,"ancestrais":[]},"344":{"id":344,"nome":"Claydol","tipos":["GROUND","PSYCHIC"],"baseHp":60,"baseAtk":70,"baseDef":105,"baseSpAtk":70,"baseSpDef":120,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":343,"passos":1,"bases":{"hp":40,"atk":40,"def":55,"spAtk":40,"spDef":70,"speed":55}}]},"345":{"id":345,"nome":"Lileep","tipos":["ROCK","GRASS"],"baseHp":66,"baseAtk":41,"baseDef":77,"baseSpAtk":61,"baseSpDef":87,"baseSpeed":23,"evolvesToId":346,"ancestrais":[]},"346":{"id":346,"nome":"Cradily","tipos":["ROCK","GRASS"],"baseHp":86,"baseAtk":81,"baseDef":97,"baseSpAtk":81,"baseSpDef":107,"baseSpeed":43,"evolvesToId":0,"ancestrais":[{"id":345,"passos":1,"bases":{"hp":66,"atk":41,"def":77,"spAtk":61,"spDef":87,"speed":23}}]},"347":{"id":347,"nome":"Anorith","tipos":["ROCK","BUG"],"baseHp":45,"baseAtk":95,"baseDef":50,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":75,"evolvesToId":348,"ancestrais":[]},"348":{"id":348,"nome":"Armaldo","tipos":["ROCK","BUG"],"baseHp":75,"baseAtk":125,"baseDef":100,"baseSpAtk":70,"baseSpDef":80,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":347,"passos":1,"bases":{"hp":45,"atk":95,"def":50,"spAtk":40,"spDef":50,"speed":75}}]},"349":{"id":349,"nome":"Feebas","tipos":["WATER"],"baseHp":20,"baseAtk":15,"baseDef":20,"baseSpAtk":10,"baseSpDef":55,"baseSpeed":80,"evolvesToId":350,"ancestrais":[]},"350":{"id":350,"nome":"Milotic","tipos":["WATER"],"baseHp":95,"baseAtk":60,"baseDef":79,"baseSpAtk":100,"baseSpDef":125,"baseSpeed":81,"evolvesToId":0,"ancestrais":[{"id":349,"passos":1,"bases":{"hp":20,"atk":15,"def":20,"spAtk":10,"spDef":55,"speed":80}}]},"351":{"id":351,"nome":"Castform","tipos":["NORMAL"],"baseHp":70,"baseAtk":70,"baseDef":70,"baseSpAtk":70,"baseSpDef":70,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"352":{"id":352,"nome":"Kecleon","tipos":["NORMAL"],"baseHp":60,"baseAtk":90,"baseDef":70,"baseSpAtk":60,"baseSpDef":120,"baseSpeed":40,"evolvesToId":0,"ancestrais":[]},"353":{"id":353,"nome":"Shuppet","tipos":["GHOST"],"baseHp":44,"baseAtk":75,"baseDef":35,"baseSpAtk":63,"baseSpDef":33,"baseSpeed":45,"evolvesToId":354,"ancestrais":[]},"354":{"id":354,"nome":"Banette","tipos":["GHOST"],"baseHp":64,"baseAtk":115,"baseDef":65,"baseSpAtk":83,"baseSpDef":63,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":353,"passos":1,"bases":{"hp":44,"atk":75,"def":35,"spAtk":63,"spDef":33,"speed":45}}]},"355":{"id":355,"nome":"Duskull","tipos":["GHOST"],"baseHp":20,"baseAtk":40,"baseDef":90,"baseSpAtk":30,"baseSpDef":90,"baseSpeed":25,"evolvesToId":356,"ancestrais":[]},"356":{"id":356,"nome":"Dusclops","tipos":["GHOST"],"baseHp":40,"baseAtk":70,"baseDef":130,"baseSpAtk":60,"baseSpDef":130,"baseSpeed":25,"evolvesToId":477,"ancestrais":[{"id":355,"passos":1,"bases":{"hp":20,"atk":40,"def":90,"spAtk":30,"spDef":90,"speed":25}}]},"357":{"id":357,"nome":"Tropius","tipos":["GRASS","FLYING"],"baseHp":99,"baseAtk":68,"baseDef":83,"baseSpAtk":72,"baseSpDef":87,"baseSpeed":51,"evolvesToId":0,"ancestrais":[]},"358":{"id":358,"nome":"Chimecho","tipos":["PSYCHIC"],"baseHp":75,"baseAtk":50,"baseDef":80,"baseSpAtk":95,"baseSpDef":90,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":433,"passos":1,"bases":{"hp":45,"atk":30,"def":50,"spAtk":65,"spDef":50,"speed":45}}]},"359":{"id":359,"nome":"Absol","tipos":["DARK"],"baseHp":65,"baseAtk":130,"baseDef":60,"baseSpAtk":75,"baseSpDef":60,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"360":{"id":360,"nome":"Wynaut","tipos":["PSYCHIC"],"baseHp":95,"baseAtk":23,"baseDef":48,"baseSpAtk":23,"baseSpDef":48,"baseSpeed":23,"evolvesToId":202,"ancestrais":[]},"361":{"id":361,"nome":"Snorunt","tipos":["ICE"],"baseHp":50,"baseAtk":50,"baseDef":50,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":50,"evolvesToId":362,"ancestrais":[]},"362":{"id":362,"nome":"Glalie","tipos":["ICE"],"baseHp":80,"baseAtk":80,"baseDef":80,"baseSpAtk":80,"baseSpDef":80,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":361,"passos":1,"bases":{"hp":50,"atk":50,"def":50,"spAtk":50,"spDef":50,"speed":50}}]},"363":{"id":363,"nome":"Spheal","tipos":["WATER","ICE"],"baseHp":70,"baseAtk":40,"baseDef":50,"baseSpAtk":55,"baseSpDef":50,"baseSpeed":25,"evolvesToId":364,"ancestrais":[]},"364":{"id":364,"nome":"Sealeo","tipos":["WATER","ICE"],"baseHp":90,"baseAtk":60,"baseDef":70,"baseSpAtk":75,"baseSpDef":70,"baseSpeed":45,"evolvesToId":365,"ancestrais":[{"id":363,"passos":1,"bases":{"hp":70,"atk":40,"def":50,"spAtk":55,"spDef":50,"speed":25}}]},"365":{"id":365,"nome":"Walrein","tipos":["WATER","ICE"],"baseHp":110,"baseAtk":80,"baseDef":90,"baseSpAtk":95,"baseSpDef":90,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":364,"passos":1,"bases":{"hp":90,"atk":60,"def":70,"spAtk":75,"spDef":70,"speed":45}},{"id":363,"passos":2,"bases":{"hp":70,"atk":40,"def":50,"spAtk":55,"spDef":50,"speed":25}}]},"366":{"id":366,"nome":"Clamperl","tipos":["WATER"],"baseHp":35,"baseAtk":64,"baseDef":85,"baseSpAtk":74,"baseSpDef":55,"baseSpeed":32,"evolvesToId":367,"ancestrais":[]},"367":{"id":367,"nome":"Huntail","tipos":["WATER"],"baseHp":55,"baseAtk":104,"baseDef":105,"baseSpAtk":94,"baseSpDef":75,"baseSpeed":52,"evolvesToId":0,"ancestrais":[{"id":366,"passos":1,"bases":{"hp":35,"atk":64,"def":85,"spAtk":74,"spDef":55,"speed":32}}]},"368":{"id":368,"nome":"Gorebyss","tipos":["WATER"],"baseHp":55,"baseAtk":84,"baseDef":105,"baseSpAtk":114,"baseSpDef":75,"baseSpeed":52,"evolvesToId":0,"ancestrais":[{"id":366,"passos":1,"bases":{"hp":35,"atk":64,"def":85,"spAtk":74,"spDef":55,"speed":32}}]},"369":{"id":369,"nome":"Relicanth","tipos":["WATER","ROCK"],"baseHp":100,"baseAtk":90,"baseDef":130,"baseSpAtk":45,"baseSpDef":65,"baseSpeed":55,"evolvesToId":0,"ancestrais":[]},"370":{"id":370,"nome":"Luvdisc","tipos":["WATER"],"baseHp":43,"baseAtk":30,"baseDef":55,"baseSpAtk":40,"baseSpDef":65,"baseSpeed":97,"evolvesToId":0,"ancestrais":[]},"371":{"id":371,"nome":"Bagon","tipos":["DRAGON"],"baseHp":45,"baseAtk":75,"baseDef":60,"baseSpAtk":40,"baseSpDef":30,"baseSpeed":50,"evolvesToId":372,"ancestrais":[]},"372":{"id":372,"nome":"Shelgon","tipos":["DRAGON"],"baseHp":65,"baseAtk":95,"baseDef":100,"baseSpAtk":60,"baseSpDef":50,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":371,"passos":1,"bases":{"hp":45,"atk":75,"def":60,"spAtk":40,"spDef":30,"speed":50}}]},"373":{"id":373,"nome":"Salamence","tipos":["DRAGON","FLYING"],"baseHp":95,"baseAtk":135,"baseDef":80,"baseSpAtk":110,"baseSpDef":80,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"374":{"id":374,"nome":"Beldum","tipos":["STEEL","PSYCHIC"],"baseHp":40,"baseAtk":55,"baseDef":80,"baseSpAtk":35,"baseSpDef":60,"baseSpeed":30,"evolvesToId":375,"ancestrais":[]},"375":{"id":375,"nome":"Metang","tipos":["STEEL","PSYCHIC"],"baseHp":60,"baseAtk":75,"baseDef":100,"baseSpAtk":55,"baseSpDef":80,"baseSpeed":50,"evolvesToId":376,"ancestrais":[{"id":374,"passos":1,"bases":{"hp":40,"atk":55,"def":80,"spAtk":35,"spDef":60,"speed":30}}]},"376":{"id":376,"nome":"Metagross","tipos":["STEEL","PSYCHIC"],"baseHp":80,"baseAtk":135,"baseDef":130,"baseSpAtk":95,"baseSpDef":90,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":375,"passos":1,"bases":{"hp":60,"atk":75,"def":100,"spAtk":55,"spDef":80,"speed":50}},{"id":374,"passos":2,"bases":{"hp":40,"atk":55,"def":80,"spAtk":35,"spDef":60,"speed":30}}]},"377":{"id":377,"nome":"Regirock","tipos":["ROCK"],"baseHp":80,"baseAtk":100,"baseDef":200,"baseSpAtk":50,"baseSpDef":100,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"378":{"id":378,"nome":"Regice","tipos":["ICE"],"baseHp":80,"baseAtk":50,"baseDef":100,"baseSpAtk":100,"baseSpDef":200,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"379":{"id":379,"nome":"Registeel","tipos":["STEEL"],"baseHp":80,"baseAtk":75,"baseDef":150,"baseSpAtk":75,"baseSpDef":150,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"380":{"id":380,"nome":"Latias","tipos":["DRAGON","PSYCHIC"],"baseHp":80,"baseAtk":80,"baseDef":90,"baseSpAtk":110,"baseSpDef":130,"baseSpeed":110,"evolvesToId":0,"ancestrais":[]},"381":{"id":381,"nome":"Latios","tipos":["DRAGON","PSYCHIC"],"baseHp":80,"baseAtk":90,"baseDef":80,"baseSpAtk":130,"baseSpDef":110,"baseSpeed":110,"evolvesToId":0,"ancestrais":[]},"382":{"id":382,"nome":"Kyogre","tipos":["WATER"],"baseHp":100,"baseAtk":100,"baseDef":90,"baseSpAtk":150,"baseSpDef":140,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"383":{"id":383,"nome":"Groudon","tipos":["GROUND"],"baseHp":100,"baseAtk":150,"baseDef":140,"baseSpAtk":100,"baseSpDef":90,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"384":{"id":384,"nome":"Rayquaza","tipos":["DRAGON","FLYING"],"baseHp":105,"baseAtk":150,"baseDef":90,"baseSpAtk":150,"baseSpDef":90,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"385":{"id":385,"nome":"Jirachi","tipos":["STEEL","PSYCHIC"],"baseHp":100,"baseAtk":100,"baseDef":100,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"386":{"id":386,"nome":"Deoxys","tipos":["PSYCHIC"],"baseHp":50,"baseAtk":150,"baseDef":50,"baseSpAtk":150,"baseSpDef":50,"baseSpeed":150,"evolvesToId":0,"ancestrais":[]},"387":{"id":387,"nome":"Turtwig","tipos":["GRASS"],"baseHp":55,"baseAtk":68,"baseDef":64,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":31,"evolvesToId":388,"ancestrais":[]},"388":{"id":388,"nome":"Grotle","tipos":["GRASS"],"baseHp":75,"baseAtk":89,"baseDef":85,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":36,"evolvesToId":389,"ancestrais":[{"id":387,"passos":1,"bases":{"hp":55,"atk":68,"def":64,"spAtk":45,"spDef":55,"speed":31}}]},"389":{"id":389,"nome":"Torterra","tipos":["GRASS","GROUND"],"baseHp":95,"baseAtk":109,"baseDef":105,"baseSpAtk":75,"baseSpDef":85,"baseSpeed":56,"evolvesToId":0,"ancestrais":[{"id":388,"passos":1,"bases":{"hp":75,"atk":89,"def":85,"spAtk":55,"spDef":65,"speed":36}},{"id":387,"passos":2,"bases":{"hp":55,"atk":68,"def":64,"spAtk":45,"spDef":55,"speed":31}}]},"390":{"id":390,"nome":"Chimchar","tipos":["FIRE"],"baseHp":44,"baseAtk":58,"baseDef":44,"baseSpAtk":58,"baseSpDef":44,"baseSpeed":61,"evolvesToId":391,"ancestrais":[]},"391":{"id":391,"nome":"Monferno","tipos":["FIRE","FIGHTING"],"baseHp":64,"baseAtk":78,"baseDef":52,"baseSpAtk":78,"baseSpDef":52,"baseSpeed":81,"evolvesToId":392,"ancestrais":[{"id":390,"passos":1,"bases":{"hp":44,"atk":58,"def":44,"spAtk":58,"spDef":44,"speed":61}}]},"392":{"id":392,"nome":"Infernape","tipos":["FIRE","FIGHTING"],"baseHp":76,"baseAtk":104,"baseDef":71,"baseSpAtk":104,"baseSpDef":71,"baseSpeed":108,"evolvesToId":0,"ancestrais":[{"id":391,"passos":1,"bases":{"hp":64,"atk":78,"def":52,"spAtk":78,"spDef":52,"speed":81}},{"id":390,"passos":2,"bases":{"hp":44,"atk":58,"def":44,"spAtk":58,"spDef":44,"speed":61}}]},"393":{"id":393,"nome":"Piplup","tipos":["WATER"],"baseHp":53,"baseAtk":51,"baseDef":53,"baseSpAtk":61,"baseSpDef":56,"baseSpeed":40,"evolvesToId":394,"ancestrais":[]},"394":{"id":394,"nome":"Prinplup","tipos":["WATER"],"baseHp":64,"baseAtk":66,"baseDef":68,"baseSpAtk":81,"baseSpDef":76,"baseSpeed":50,"evolvesToId":395,"ancestrais":[{"id":393,"passos":1,"bases":{"hp":53,"atk":51,"def":53,"spAtk":61,"spDef":56,"speed":40}}]},"395":{"id":395,"nome":"Empoleon","tipos":["WATER","STEEL"],"baseHp":84,"baseAtk":86,"baseDef":88,"baseSpAtk":111,"baseSpDef":101,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":394,"passos":1,"bases":{"hp":64,"atk":66,"def":68,"spAtk":81,"spDef":76,"speed":50}},{"id":393,"passos":2,"bases":{"hp":53,"atk":51,"def":53,"spAtk":61,"spDef":56,"speed":40}}]},"396":{"id":396,"nome":"Starly","tipos":["NORMAL","FLYING"],"baseHp":40,"baseAtk":55,"baseDef":30,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":60,"evolvesToId":397,"ancestrais":[]},"397":{"id":397,"nome":"Staravia","tipos":["NORMAL","FLYING"],"baseHp":55,"baseAtk":75,"baseDef":50,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":80,"evolvesToId":398,"ancestrais":[{"id":396,"passos":1,"bases":{"hp":40,"atk":55,"def":30,"spAtk":30,"spDef":30,"speed":60}}]},"398":{"id":398,"nome":"Staraptor","tipos":["NORMAL","FLYING"],"baseHp":85,"baseAtk":120,"baseDef":70,"baseSpAtk":50,"baseSpDef":60,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":397,"passos":1,"bases":{"hp":55,"atk":75,"def":50,"spAtk":40,"spDef":40,"speed":80}},{"id":396,"passos":2,"bases":{"hp":40,"atk":55,"def":30,"spAtk":30,"spDef":30,"speed":60}}]},"399":{"id":399,"nome":"Bidoof","tipos":["NORMAL"],"baseHp":59,"baseAtk":45,"baseDef":40,"baseSpAtk":35,"baseSpDef":40,"baseSpeed":31,"evolvesToId":400,"ancestrais":[]},"400":{"id":400,"nome":"Bibarel","tipos":["NORMAL","WATER"],"baseHp":79,"baseAtk":85,"baseDef":60,"baseSpAtk":55,"baseSpDef":60,"baseSpeed":71,"evolvesToId":0,"ancestrais":[{"id":399,"passos":1,"bases":{"hp":59,"atk":45,"def":40,"spAtk":35,"spDef":40,"speed":31}}]},"401":{"id":401,"nome":"Kricketot","tipos":["BUG"],"baseHp":37,"baseAtk":25,"baseDef":41,"baseSpAtk":25,"baseSpDef":41,"baseSpeed":25,"evolvesToId":402,"ancestrais":[]},"402":{"id":402,"nome":"Kricketune","tipos":["BUG"],"baseHp":77,"baseAtk":85,"baseDef":51,"baseSpAtk":55,"baseSpDef":51,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":401,"passos":1,"bases":{"hp":37,"atk":25,"def":41,"spAtk":25,"spDef":41,"speed":25}}]},"403":{"id":403,"nome":"Shinx","tipos":["ELECTRIC"],"baseHp":45,"baseAtk":65,"baseDef":34,"baseSpAtk":40,"baseSpDef":34,"baseSpeed":45,"evolvesToId":404,"ancestrais":[]},"404":{"id":404,"nome":"Luxio","tipos":["ELECTRIC"],"baseHp":60,"baseAtk":85,"baseDef":49,"baseSpAtk":60,"baseSpDef":49,"baseSpeed":60,"evolvesToId":405,"ancestrais":[{"id":403,"passos":1,"bases":{"hp":45,"atk":65,"def":34,"spAtk":40,"spDef":34,"speed":45}}]},"405":{"id":405,"nome":"Luxray","tipos":["ELECTRIC"],"baseHp":80,"baseAtk":120,"baseDef":79,"baseSpAtk":95,"baseSpDef":79,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":404,"passos":1,"bases":{"hp":60,"atk":85,"def":49,"spAtk":60,"spDef":49,"speed":60}},{"id":403,"passos":2,"bases":{"hp":45,"atk":65,"def":34,"spAtk":40,"spDef":34,"speed":45}}]},"406":{"id":406,"nome":"Budew","tipos":["GRASS","POISON"],"baseHp":40,"baseAtk":30,"baseDef":35,"baseSpAtk":50,"baseSpDef":70,"baseSpeed":55,"evolvesToId":315,"ancestrais":[]},"407":{"id":407,"nome":"Roserade","tipos":["GRASS","POISON"],"baseHp":60,"baseAtk":70,"baseDef":65,"baseSpAtk":125,"baseSpDef":105,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":315,"passos":1,"bases":{"hp":50,"atk":60,"def":45,"spAtk":100,"spDef":80,"speed":65}},{"id":406,"passos":2,"bases":{"hp":40,"atk":30,"def":35,"spAtk":50,"spDef":70,"speed":55}}]},"408":{"id":408,"nome":"Cranidos","tipos":["ROCK"],"baseHp":67,"baseAtk":125,"baseDef":40,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":58,"evolvesToId":409,"ancestrais":[]},"409":{"id":409,"nome":"Rampardos","tipos":["ROCK"],"baseHp":97,"baseAtk":165,"baseDef":60,"baseSpAtk":65,"baseSpDef":50,"baseSpeed":58,"evolvesToId":0,"ancestrais":[{"id":408,"passos":1,"bases":{"hp":67,"atk":125,"def":40,"spAtk":30,"spDef":30,"speed":58}}]},"410":{"id":410,"nome":"Shieldon","tipos":["ROCK","STEEL"],"baseHp":30,"baseAtk":42,"baseDef":118,"baseSpAtk":42,"baseSpDef":88,"baseSpeed":30,"evolvesToId":411,"ancestrais":[]},"411":{"id":411,"nome":"Bastiodon","tipos":["ROCK","STEEL"],"baseHp":60,"baseAtk":52,"baseDef":168,"baseSpAtk":47,"baseSpDef":138,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":410,"passos":1,"bases":{"hp":30,"atk":42,"def":118,"spAtk":42,"spDef":88,"speed":30}}]},"412":{"id":412,"nome":"Burmy","tipos":["BUG"],"baseHp":40,"baseAtk":29,"baseDef":45,"baseSpAtk":29,"baseSpDef":45,"baseSpeed":36,"evolvesToId":413,"ancestrais":[]},"413":{"id":413,"nome":"Wormadam","tipos":["BUG","GRASS"],"baseHp":60,"baseAtk":59,"baseDef":85,"baseSpAtk":79,"baseSpDef":105,"baseSpeed":36,"evolvesToId":0,"ancestrais":[{"id":412,"passos":1,"bases":{"hp":40,"atk":29,"def":45,"spAtk":29,"spDef":45,"speed":36}}]},"414":{"id":414,"nome":"Mothim","tipos":["BUG","FLYING"],"baseHp":70,"baseAtk":94,"baseDef":50,"baseSpAtk":94,"baseSpDef":50,"baseSpeed":66,"evolvesToId":0,"ancestrais":[{"id":412,"passos":1,"bases":{"hp":40,"atk":29,"def":45,"spAtk":29,"spDef":45,"speed":36}}]},"415":{"id":415,"nome":"Combee","tipos":["BUG","FLYING"],"baseHp":30,"baseAtk":30,"baseDef":42,"baseSpAtk":30,"baseSpDef":42,"baseSpeed":70,"evolvesToId":416,"ancestrais":[]},"416":{"id":416,"nome":"Vespiquen","tipos":["BUG","FLYING"],"baseHp":70,"baseAtk":80,"baseDef":102,"baseSpAtk":80,"baseSpDef":102,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":415,"passos":1,"bases":{"hp":30,"atk":30,"def":42,"spAtk":30,"spDef":42,"speed":70}}]},"417":{"id":417,"nome":"Pachirisu","tipos":["ELECTRIC"],"baseHp":60,"baseAtk":45,"baseDef":70,"baseSpAtk":45,"baseSpDef":90,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"418":{"id":418,"nome":"Buizel","tipos":["WATER"],"baseHp":55,"baseAtk":65,"baseDef":35,"baseSpAtk":60,"baseSpDef":30,"baseSpeed":85,"evolvesToId":419,"ancestrais":[]},"419":{"id":419,"nome":"Floatzel","tipos":["WATER"],"baseHp":85,"baseAtk":105,"baseDef":55,"baseSpAtk":85,"baseSpDef":50,"baseSpeed":115,"evolvesToId":0,"ancestrais":[{"id":418,"passos":1,"bases":{"hp":55,"atk":65,"def":35,"spAtk":60,"spDef":30,"speed":85}}]},"420":{"id":420,"nome":"Cherubi","tipos":["GRASS"],"baseHp":45,"baseAtk":35,"baseDef":45,"baseSpAtk":62,"baseSpDef":53,"baseSpeed":35,"evolvesToId":421,"ancestrais":[]},"421":{"id":421,"nome":"Cherrim","tipos":["GRASS"],"baseHp":70,"baseAtk":60,"baseDef":70,"baseSpAtk":87,"baseSpDef":78,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":420,"passos":1,"bases":{"hp":45,"atk":35,"def":45,"spAtk":62,"spDef":53,"speed":35}}]},"422":{"id":422,"nome":"Shellos","tipos":["WATER"],"baseHp":76,"baseAtk":48,"baseDef":48,"baseSpAtk":57,"baseSpDef":62,"baseSpeed":34,"evolvesToId":423,"ancestrais":[]},"423":{"id":423,"nome":"Gastrodon","tipos":["WATER","GROUND"],"baseHp":111,"baseAtk":83,"baseDef":68,"baseSpAtk":92,"baseSpDef":82,"baseSpeed":39,"evolvesToId":0,"ancestrais":[{"id":422,"passos":1,"bases":{"hp":76,"atk":48,"def":48,"spAtk":57,"spDef":62,"speed":34}}]},"424":{"id":424,"nome":"Ambipom","tipos":["NORMAL"],"baseHp":75,"baseAtk":100,"baseDef":66,"baseSpAtk":60,"baseSpDef":66,"baseSpeed":115,"evolvesToId":0,"ancestrais":[]},"425":{"id":425,"nome":"Drifloon","tipos":["GHOST","FLYING"],"baseHp":90,"baseAtk":50,"baseDef":34,"baseSpAtk":60,"baseSpDef":44,"baseSpeed":70,"evolvesToId":426,"ancestrais":[]},"426":{"id":426,"nome":"Drifblim","tipos":["GHOST","FLYING"],"baseHp":150,"baseAtk":80,"baseDef":44,"baseSpAtk":90,"baseSpDef":54,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":425,"passos":1,"bases":{"hp":90,"atk":50,"def":34,"spAtk":60,"spDef":44,"speed":70}}]},"427":{"id":427,"nome":"Buneary","tipos":["NORMAL"],"baseHp":55,"baseAtk":66,"baseDef":44,"baseSpAtk":44,"baseSpDef":56,"baseSpeed":85,"evolvesToId":428,"ancestrais":[]},"428":{"id":428,"nome":"Lopunny","tipos":["NORMAL"],"baseHp":65,"baseAtk":76,"baseDef":84,"baseSpAtk":54,"baseSpDef":96,"baseSpeed":105,"evolvesToId":0,"ancestrais":[{"id":427,"passos":1,"bases":{"hp":55,"atk":66,"def":44,"spAtk":44,"spDef":56,"speed":85}}]},"429":{"id":429,"nome":"Mismagius","tipos":["GHOST"],"baseHp":60,"baseAtk":60,"baseDef":60,"baseSpAtk":105,"baseSpDef":105,"baseSpeed":105,"evolvesToId":0,"ancestrais":[]},"430":{"id":430,"nome":"Honchkrow","tipos":["DARK","FLYING"],"baseHp":100,"baseAtk":125,"baseDef":52,"baseSpAtk":105,"baseSpDef":52,"baseSpeed":71,"evolvesToId":0,"ancestrais":[]},"431":{"id":431,"nome":"Glameow","tipos":["NORMAL"],"baseHp":49,"baseAtk":55,"baseDef":42,"baseSpAtk":42,"baseSpDef":37,"baseSpeed":85,"evolvesToId":432,"ancestrais":[]},"432":{"id":432,"nome":"Purugly","tipos":["NORMAL"],"baseHp":71,"baseAtk":82,"baseDef":64,"baseSpAtk":64,"baseSpDef":59,"baseSpeed":112,"evolvesToId":0,"ancestrais":[{"id":431,"passos":1,"bases":{"hp":49,"atk":55,"def":42,"spAtk":42,"spDef":37,"speed":85}}]},"433":{"id":433,"nome":"Chingling","tipos":["PSYCHIC"],"baseHp":45,"baseAtk":30,"baseDef":50,"baseSpAtk":65,"baseSpDef":50,"baseSpeed":45,"evolvesToId":358,"ancestrais":[]},"434":{"id":434,"nome":"Stunky","tipos":["POISON","DARK"],"baseHp":63,"baseAtk":63,"baseDef":47,"baseSpAtk":41,"baseSpDef":41,"baseSpeed":74,"evolvesToId":435,"ancestrais":[]},"435":{"id":435,"nome":"Skuntank","tipos":["POISON","DARK"],"baseHp":103,"baseAtk":93,"baseDef":67,"baseSpAtk":71,"baseSpDef":61,"baseSpeed":84,"evolvesToId":0,"ancestrais":[{"id":434,"passos":1,"bases":{"hp":63,"atk":63,"def":47,"spAtk":41,"spDef":41,"speed":74}}]},"436":{"id":436,"nome":"Bronzor","tipos":["STEEL","PSYCHIC"],"baseHp":57,"baseAtk":24,"baseDef":86,"baseSpAtk":24,"baseSpDef":86,"baseSpeed":23,"evolvesToId":437,"ancestrais":[]},"437":{"id":437,"nome":"Bronzong","tipos":["STEEL","PSYCHIC"],"baseHp":67,"baseAtk":89,"baseDef":116,"baseSpAtk":79,"baseSpDef":116,"baseSpeed":33,"evolvesToId":0,"ancestrais":[{"id":436,"passos":1,"bases":{"hp":57,"atk":24,"def":86,"spAtk":24,"spDef":86,"speed":23}}]},"438":{"id":438,"nome":"Bonsly","tipos":["ROCK"],"baseHp":50,"baseAtk":80,"baseDef":95,"baseSpAtk":10,"baseSpDef":45,"baseSpeed":10,"evolvesToId":185,"ancestrais":[]},"439":{"id":439,"nome":"Mime Jr.","tipos":["PSYCHIC","FAIRY"],"baseHp":20,"baseAtk":25,"baseDef":45,"baseSpAtk":70,"baseSpDef":90,"baseSpeed":60,"evolvesToId":122,"ancestrais":[]},"440":{"id":440,"nome":"Happiny","tipos":["NORMAL"],"baseHp":100,"baseAtk":5,"baseDef":5,"baseSpAtk":15,"baseSpDef":65,"baseSpeed":30,"evolvesToId":113,"ancestrais":[]},"441":{"id":441,"nome":"Chatot","tipos":["NORMAL","FLYING"],"baseHp":76,"baseAtk":65,"baseDef":45,"baseSpAtk":92,"baseSpDef":42,"baseSpeed":91,"evolvesToId":0,"ancestrais":[]},"442":{"id":442,"nome":"Spiritomb","tipos":["GHOST","DARK"],"baseHp":50,"baseAtk":92,"baseDef":108,"baseSpAtk":92,"baseSpDef":108,"baseSpeed":35,"evolvesToId":0,"ancestrais":[]},"443":{"id":443,"nome":"Gible","tipos":["DRAGON","GROUND"],"baseHp":58,"baseAtk":70,"baseDef":45,"baseSpAtk":40,"baseSpDef":45,"baseSpeed":42,"evolvesToId":444,"ancestrais":[]},"444":{"id":444,"nome":"Gabite","tipos":["DRAGON","GROUND"],"baseHp":68,"baseAtk":90,"baseDef":65,"baseSpAtk":50,"baseSpDef":55,"baseSpeed":82,"evolvesToId":445,"ancestrais":[{"id":443,"passos":1,"bases":{"hp":58,"atk":70,"def":45,"spAtk":40,"spDef":45,"speed":42}}]},"445":{"id":445,"nome":"Garchomp","tipos":["DRAGON","GROUND"],"baseHp":108,"baseAtk":130,"baseDef":95,"baseSpAtk":80,"baseSpDef":85,"baseSpeed":102,"evolvesToId":0,"ancestrais":[{"id":444,"passos":1,"bases":{"hp":68,"atk":90,"def":65,"spAtk":50,"spDef":55,"speed":82}},{"id":443,"passos":2,"bases":{"hp":58,"atk":70,"def":45,"spAtk":40,"spDef":45,"speed":42}}]},"446":{"id":446,"nome":"Munchlax","tipos":["NORMAL"],"baseHp":135,"baseAtk":85,"baseDef":40,"baseSpAtk":40,"baseSpDef":85,"baseSpeed":5,"evolvesToId":143,"ancestrais":[]},"447":{"id":447,"nome":"Riolu","tipos":["FIGHTING"],"baseHp":40,"baseAtk":70,"baseDef":40,"baseSpAtk":35,"baseSpDef":40,"baseSpeed":60,"evolvesToId":448,"ancestrais":[]},"448":{"id":448,"nome":"Lucario","tipos":["STEEL","FIGHTING"],"baseHp":70,"baseAtk":110,"baseDef":70,"baseSpAtk":115,"baseSpDef":70,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":447,"passos":1,"bases":{"hp":40,"atk":70,"def":40,"spAtk":35,"spDef":40,"speed":60}}]},"449":{"id":449,"nome":"Hippopotas","tipos":["GROUND"],"baseHp":68,"baseAtk":72,"baseDef":78,"baseSpAtk":38,"baseSpDef":42,"baseSpeed":32,"evolvesToId":450,"ancestrais":[]},"450":{"id":450,"nome":"Hippowdon","tipos":["GROUND"],"baseHp":108,"baseAtk":112,"baseDef":118,"baseSpAtk":68,"baseSpDef":72,"baseSpeed":47,"evolvesToId":0,"ancestrais":[{"id":449,"passos":1,"bases":{"hp":68,"atk":72,"def":78,"spAtk":38,"spDef":42,"speed":32}}]},"451":{"id":451,"nome":"Skorupi","tipos":["POISON","BUG"],"baseHp":40,"baseAtk":50,"baseDef":90,"baseSpAtk":30,"baseSpDef":55,"baseSpeed":65,"evolvesToId":452,"ancestrais":[]},"452":{"id":452,"nome":"Drapion","tipos":["POISON","DARK"],"baseHp":70,"baseAtk":90,"baseDef":110,"baseSpAtk":60,"baseSpDef":75,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":451,"passos":1,"bases":{"hp":40,"atk":50,"def":90,"spAtk":30,"spDef":55,"speed":65}}]},"453":{"id":453,"nome":"Croagunk","tipos":["POISON","FIGHTING"],"baseHp":48,"baseAtk":61,"baseDef":40,"baseSpAtk":61,"baseSpDef":40,"baseSpeed":50,"evolvesToId":454,"ancestrais":[]},"454":{"id":454,"nome":"Toxicroak","tipos":["POISON","FIGHTING"],"baseHp":83,"baseAtk":106,"baseDef":65,"baseSpAtk":86,"baseSpDef":65,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":453,"passos":1,"bases":{"hp":48,"atk":61,"def":40,"spAtk":61,"spDef":40,"speed":50}}]},"455":{"id":455,"nome":"Carnivine","tipos":["GRASS"],"baseHp":74,"baseAtk":100,"baseDef":72,"baseSpAtk":90,"baseSpDef":72,"baseSpeed":46,"evolvesToId":0,"ancestrais":[]},"456":{"id":456,"nome":"Finneon","tipos":["WATER"],"baseHp":49,"baseAtk":49,"baseDef":56,"baseSpAtk":49,"baseSpDef":61,"baseSpeed":66,"evolvesToId":457,"ancestrais":[]},"457":{"id":457,"nome":"Lumineon","tipos":["WATER"],"baseHp":69,"baseAtk":69,"baseDef":76,"baseSpAtk":69,"baseSpDef":86,"baseSpeed":91,"evolvesToId":0,"ancestrais":[{"id":456,"passos":1,"bases":{"hp":49,"atk":49,"def":56,"spAtk":49,"spDef":61,"speed":66}}]},"458":{"id":458,"nome":"Mantyke","tipos":["WATER","FLYING"],"baseHp":45,"baseAtk":20,"baseDef":50,"baseSpAtk":60,"baseSpDef":120,"baseSpeed":50,"evolvesToId":226,"ancestrais":[]},"459":{"id":459,"nome":"Snover","tipos":["GRASS","ICE"],"baseHp":60,"baseAtk":62,"baseDef":50,"baseSpAtk":62,"baseSpDef":60,"baseSpeed":40,"evolvesToId":460,"ancestrais":[]},"460":{"id":460,"nome":"Abomasnow","tipos":["GRASS","ICE"],"baseHp":90,"baseAtk":92,"baseDef":75,"baseSpAtk":92,"baseSpDef":85,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":459,"passos":1,"bases":{"hp":60,"atk":62,"def":50,"spAtk":62,"spDef":60,"speed":40}}]},"461":{"id":461,"nome":"Weavile","tipos":["DARK","ICE"],"baseHp":70,"baseAtk":120,"baseDef":65,"baseSpAtk":45,"baseSpDef":85,"baseSpeed":125,"evolvesToId":0,"ancestrais":[{"id":215,"passos":1,"bases":{"hp":55,"atk":95,"def":55,"spAtk":35,"spDef":75,"speed":115}}]},"462":{"id":462,"nome":"Magnezone","tipos":["ELECTRIC","STEEL"],"baseHp":70,"baseAtk":70,"baseDef":115,"baseSpAtk":130,"baseSpDef":90,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"463":{"id":463,"nome":"Lickilicky","tipos":["NORMAL"],"baseHp":110,"baseAtk":85,"baseDef":95,"baseSpAtk":80,"baseSpDef":95,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"464":{"id":464,"nome":"Rhyperior","tipos":["GROUND","ROCK"],"baseHp":115,"baseAtk":140,"baseDef":130,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":112,"passos":1,"bases":{"hp":105,"atk":130,"def":120,"spAtk":45,"spDef":45,"speed":40}},{"id":111,"passos":2,"bases":{"hp":80,"atk":85,"def":95,"spAtk":30,"spDef":30,"speed":25}}]},"465":{"id":465,"nome":"Tangrowth","tipos":["GRASS"],"baseHp":100,"baseAtk":100,"baseDef":125,"baseSpAtk":110,"baseSpDef":50,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":114,"passos":1,"bases":{"hp":65,"atk":55,"def":115,"spAtk":100,"spDef":40,"speed":60}}]},"466":{"id":466,"nome":"Electivire","tipos":["ELECTRIC"],"baseHp":75,"baseAtk":123,"baseDef":67,"baseSpAtk":95,"baseSpDef":85,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":125,"passos":1,"bases":{"hp":65,"atk":83,"def":57,"spAtk":95,"spDef":85,"speed":105}},{"id":239,"passos":2,"bases":{"hp":45,"atk":63,"def":37,"spAtk":65,"spDef":55,"speed":95}}]},"467":{"id":467,"nome":"Magmortar","tipos":["FIRE"],"baseHp":75,"baseAtk":95,"baseDef":67,"baseSpAtk":125,"baseSpDef":95,"baseSpeed":83,"evolvesToId":0,"ancestrais":[{"id":126,"passos":1,"bases":{"hp":65,"atk":95,"def":57,"spAtk":100,"spDef":85,"speed":93}},{"id":240,"passos":2,"bases":{"hp":45,"atk":75,"def":37,"spAtk":70,"spDef":55,"speed":83}}]},"468":{"id":468,"nome":"Togekiss","tipos":["FAIRY","FLYING"],"baseHp":85,"baseAtk":50,"baseDef":95,"baseSpAtk":120,"baseSpDef":115,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":176,"passos":1,"bases":{"hp":55,"atk":40,"def":85,"spAtk":80,"spDef":105,"speed":40}},{"id":175,"passos":2,"bases":{"hp":35,"atk":20,"def":65,"spAtk":40,"spDef":65,"speed":20}}]},"469":{"id":469,"nome":"Yanmega","tipos":["BUG","FLYING"],"baseHp":86,"baseAtk":76,"baseDef":86,"baseSpAtk":116,"baseSpDef":56,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"470":{"id":470,"nome":"Leafeon","tipos":["GRASS"],"baseHp":65,"baseAtk":110,"baseDef":130,"baseSpAtk":60,"baseSpDef":65,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"471":{"id":471,"nome":"Glaceon","tipos":["ICE"],"baseHp":65,"baseAtk":60,"baseDef":110,"baseSpAtk":130,"baseSpDef":95,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"472":{"id":472,"nome":"Gliscor","tipos":["GROUND","FLYING"],"baseHp":75,"baseAtk":95,"baseDef":125,"baseSpAtk":45,"baseSpDef":75,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"473":{"id":473,"nome":"Mamoswine","tipos":["ICE","GROUND"],"baseHp":110,"baseAtk":130,"baseDef":80,"baseSpAtk":70,"baseSpDef":60,"baseSpeed":80,"evolvesToId":0,"ancestrais":[]},"474":{"id":474,"nome":"Porygon-Z","tipos":["NORMAL"],"baseHp":85,"baseAtk":80,"baseDef":70,"baseSpAtk":135,"baseSpDef":75,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"475":{"id":475,"nome":"Gallade","tipos":["PSYCHIC","FIGHTING"],"baseHp":68,"baseAtk":125,"baseDef":65,"baseSpAtk":65,"baseSpDef":115,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":281,"passos":1,"bases":{"hp":38,"atk":35,"def":35,"spAtk":65,"spDef":55,"speed":50}},{"id":280,"passos":2,"bases":{"hp":28,"atk":25,"def":25,"spAtk":45,"spDef":35,"speed":40}}]},"476":{"id":476,"nome":"Probopass","tipos":["ROCK","STEEL"],"baseHp":60,"baseAtk":55,"baseDef":145,"baseSpAtk":75,"baseSpDef":150,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":299,"passos":1,"bases":{"hp":30,"atk":45,"def":135,"spAtk":45,"spDef":90,"speed":30}}]},"477":{"id":477,"nome":"Dusknoir","tipos":["GHOST"],"baseHp":45,"baseAtk":100,"baseDef":135,"baseSpAtk":65,"baseSpDef":135,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":356,"passos":1,"bases":{"hp":40,"atk":70,"def":130,"spAtk":60,"spDef":130,"speed":25}},{"id":355,"passos":2,"bases":{"hp":20,"atk":40,"def":90,"spAtk":30,"spDef":90,"speed":25}}]},"478":{"id":478,"nome":"Froslass","tipos":["ICE","GHOST"],"baseHp":70,"baseAtk":80,"baseDef":70,"baseSpAtk":80,"baseSpDef":70,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":361,"passos":1,"bases":{"hp":50,"atk":50,"def":50,"spAtk":50,"spDef":50,"speed":50}}]},"479":{"id":479,"nome":"Rotom","tipos":["ELECTRIC","GHOST"],"baseHp":50,"baseAtk":50,"baseDef":77,"baseSpAtk":95,"baseSpDef":77,"baseSpeed":91,"evolvesToId":0,"ancestrais":[]},"480":{"id":480,"nome":"Uxie","tipos":["PSYCHIC"],"baseHp":75,"baseAtk":75,"baseDef":130,"baseSpAtk":75,"baseSpDef":130,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"481":{"id":481,"nome":"Mesprit","tipos":["PSYCHIC"],"baseHp":80,"baseAtk":105,"baseDef":105,"baseSpAtk":105,"baseSpDef":105,"baseSpeed":80,"evolvesToId":0,"ancestrais":[]},"482":{"id":482,"nome":"Azelf","tipos":["PSYCHIC"],"baseHp":75,"baseAtk":125,"baseDef":70,"baseSpAtk":125,"baseSpDef":70,"baseSpeed":115,"evolvesToId":0,"ancestrais":[]},"483":{"id":483,"nome":"Dialga","tipos":["STEEL","DRAGON"],"baseHp":100,"baseAtk":120,"baseDef":120,"baseSpAtk":150,"baseSpDef":100,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"484":{"id":484,"nome":"Palkia","tipos":["WATER","DRAGON"],"baseHp":90,"baseAtk":120,"baseDef":100,"baseSpAtk":150,"baseSpDef":120,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"485":{"id":485,"nome":"Heatran","tipos":["FIRE","STEEL"],"baseHp":91,"baseAtk":90,"baseDef":106,"baseSpAtk":130,"baseSpDef":106,"baseSpeed":77,"evolvesToId":0,"ancestrais":[]},"486":{"id":486,"nome":"Regigigas","tipos":["NORMAL"],"baseHp":110,"baseAtk":160,"baseDef":110,"baseSpAtk":80,"baseSpDef":110,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"487":{"id":487,"nome":"Giratina","tipos":["GHOST","DRAGON"],"baseHp":150,"baseAtk":100,"baseDef":120,"baseSpAtk":100,"baseSpDef":120,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"488":{"id":488,"nome":"Cresselia","tipos":["PSYCHIC"],"baseHp":120,"baseAtk":70,"baseDef":110,"baseSpAtk":75,"baseSpDef":120,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"489":{"id":489,"nome":"Phione","tipos":["WATER"],"baseHp":80,"baseAtk":80,"baseDef":80,"baseSpAtk":80,"baseSpDef":80,"baseSpeed":80,"evolvesToId":490,"ancestrais":[]},"490":{"id":490,"nome":"Manaphy","tipos":["WATER"],"baseHp":100,"baseAtk":100,"baseDef":100,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":489,"passos":1,"bases":{"hp":80,"atk":80,"def":80,"spAtk":80,"spDef":80,"speed":80}}]},"491":{"id":491,"nome":"Darkrai","tipos":["DARK"],"baseHp":70,"baseAtk":90,"baseDef":90,"baseSpAtk":135,"baseSpDef":90,"baseSpeed":125,"evolvesToId":0,"ancestrais":[]},"492":{"id":492,"nome":"Shaymin","tipos":["GRASS"],"baseHp":100,"baseAtk":100,"baseDef":100,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"493":{"id":493,"nome":"Arceus","tipos":["NORMAL"],"baseHp":120,"baseAtk":120,"baseDef":120,"baseSpAtk":120,"baseSpDef":120,"baseSpeed":120,"evolvesToId":0,"ancestrais":[]},"494":{"id":494,"nome":"Victini","tipos":["PSYCHIC","FIRE"],"baseHp":100,"baseAtk":100,"baseDef":100,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"495":{"id":495,"nome":"Snivy","tipos":["GRASS"],"baseHp":45,"baseAtk":45,"baseDef":55,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":63,"evolvesToId":496,"ancestrais":[]},"496":{"id":496,"nome":"Servine","tipos":["GRASS"],"baseHp":60,"baseAtk":60,"baseDef":75,"baseSpAtk":60,"baseSpDef":75,"baseSpeed":83,"evolvesToId":497,"ancestrais":[{"id":495,"passos":1,"bases":{"hp":45,"atk":45,"def":55,"spAtk":45,"spDef":55,"speed":63}}]},"497":{"id":497,"nome":"Serperior","tipos":["GRASS"],"baseHp":75,"baseAtk":75,"baseDef":95,"baseSpAtk":75,"baseSpDef":95,"baseSpeed":113,"evolvesToId":0,"ancestrais":[{"id":496,"passos":1,"bases":{"hp":60,"atk":60,"def":75,"spAtk":60,"spDef":75,"speed":83}},{"id":495,"passos":2,"bases":{"hp":45,"atk":45,"def":55,"spAtk":45,"spDef":55,"speed":63}}]},"498":{"id":498,"nome":"Tepig","tipos":["FIRE"],"baseHp":65,"baseAtk":63,"baseDef":45,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":45,"evolvesToId":499,"ancestrais":[]},"499":{"id":499,"nome":"Pignite","tipos":["FIRE","FIGHTING"],"baseHp":90,"baseAtk":93,"baseDef":55,"baseSpAtk":70,"baseSpDef":55,"baseSpeed":55,"evolvesToId":500,"ancestrais":[{"id":498,"passos":1,"bases":{"hp":65,"atk":63,"def":45,"spAtk":45,"spDef":45,"speed":45}}]},"500":{"id":500,"nome":"Emboar","tipos":["FIRE","FIGHTING"],"baseHp":110,"baseAtk":123,"baseDef":65,"baseSpAtk":100,"baseSpDef":65,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":499,"passos":1,"bases":{"hp":90,"atk":93,"def":55,"spAtk":70,"spDef":55,"speed":55}},{"id":498,"passos":2,"bases":{"hp":65,"atk":63,"def":45,"spAtk":45,"spDef":45,"speed":45}}]},"501":{"id":501,"nome":"Oshawott","tipos":["WATER"],"baseHp":55,"baseAtk":55,"baseDef":45,"baseSpAtk":63,"baseSpDef":45,"baseSpeed":45,"evolvesToId":502,"ancestrais":[]},"502":{"id":502,"nome":"Dewott","tipos":["WATER"],"baseHp":75,"baseAtk":75,"baseDef":60,"baseSpAtk":83,"baseSpDef":60,"baseSpeed":60,"evolvesToId":503,"ancestrais":[{"id":501,"passos":1,"bases":{"hp":55,"atk":55,"def":45,"spAtk":63,"spDef":45,"speed":45}}]},"503":{"id":503,"nome":"Samurott","tipos":["WATER"],"baseHp":95,"baseAtk":100,"baseDef":85,"baseSpAtk":108,"baseSpDef":70,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":502,"passos":1,"bases":{"hp":75,"atk":75,"def":60,"spAtk":83,"spDef":60,"speed":60}},{"id":501,"passos":2,"bases":{"hp":55,"atk":55,"def":45,"spAtk":63,"spDef":45,"speed":45}}]},"504":{"id":504,"nome":"Patrat","tipos":["NORMAL"],"baseHp":45,"baseAtk":55,"baseDef":39,"baseSpAtk":35,"baseSpDef":39,"baseSpeed":42,"evolvesToId":505,"ancestrais":[]},"505":{"id":505,"nome":"Watchog","tipos":["NORMAL"],"baseHp":60,"baseAtk":85,"baseDef":69,"baseSpAtk":60,"baseSpDef":69,"baseSpeed":77,"evolvesToId":0,"ancestrais":[{"id":504,"passos":1,"bases":{"hp":45,"atk":55,"def":39,"spAtk":35,"spDef":39,"speed":42}}]},"506":{"id":506,"nome":"Lillipup","tipos":["NORMAL"],"baseHp":45,"baseAtk":60,"baseDef":45,"baseSpAtk":25,"baseSpDef":45,"baseSpeed":55,"evolvesToId":507,"ancestrais":[]},"507":{"id":507,"nome":"Herdier","tipos":["NORMAL"],"baseHp":65,"baseAtk":80,"baseDef":65,"baseSpAtk":35,"baseSpDef":65,"baseSpeed":60,"evolvesToId":508,"ancestrais":[{"id":506,"passos":1,"bases":{"hp":45,"atk":60,"def":45,"spAtk":25,"spDef":45,"speed":55}}]},"508":{"id":508,"nome":"Stoutland","tipos":["NORMAL"],"baseHp":85,"baseAtk":110,"baseDef":90,"baseSpAtk":45,"baseSpDef":90,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":507,"passos":1,"bases":{"hp":65,"atk":80,"def":65,"spAtk":35,"spDef":65,"speed":60}},{"id":506,"passos":2,"bases":{"hp":45,"atk":60,"def":45,"spAtk":25,"spDef":45,"speed":55}}]},"509":{"id":509,"nome":"Purrloin","tipos":["DARK"],"baseHp":41,"baseAtk":50,"baseDef":37,"baseSpAtk":50,"baseSpDef":37,"baseSpeed":66,"evolvesToId":510,"ancestrais":[]},"510":{"id":510,"nome":"Liepard","tipos":["DARK"],"baseHp":64,"baseAtk":88,"baseDef":50,"baseSpAtk":88,"baseSpDef":50,"baseSpeed":106,"evolvesToId":0,"ancestrais":[{"id":509,"passos":1,"bases":{"hp":41,"atk":50,"def":37,"spAtk":50,"spDef":37,"speed":66}}]},"511":{"id":511,"nome":"Pansage","tipos":["GRASS"],"baseHp":50,"baseAtk":53,"baseDef":48,"baseSpAtk":53,"baseSpDef":48,"baseSpeed":64,"evolvesToId":512,"ancestrais":[]},"512":{"id":512,"nome":"Simisage","tipos":["GRASS"],"baseHp":75,"baseAtk":98,"baseDef":63,"baseSpAtk":98,"baseSpDef":63,"baseSpeed":101,"evolvesToId":0,"ancestrais":[{"id":511,"passos":1,"bases":{"hp":50,"atk":53,"def":48,"spAtk":53,"spDef":48,"speed":64}}]},"513":{"id":513,"nome":"Pansear","tipos":["FIRE"],"baseHp":50,"baseAtk":53,"baseDef":48,"baseSpAtk":53,"baseSpDef":48,"baseSpeed":64,"evolvesToId":514,"ancestrais":[]},"514":{"id":514,"nome":"Simisear","tipos":["FIRE"],"baseHp":75,"baseAtk":98,"baseDef":63,"baseSpAtk":98,"baseSpDef":63,"baseSpeed":101,"evolvesToId":0,"ancestrais":[{"id":513,"passos":1,"bases":{"hp":50,"atk":53,"def":48,"spAtk":53,"spDef":48,"speed":64}}]},"515":{"id":515,"nome":"Panpour","tipos":["WATER"],"baseHp":50,"baseAtk":53,"baseDef":48,"baseSpAtk":53,"baseSpDef":48,"baseSpeed":64,"evolvesToId":516,"ancestrais":[]},"516":{"id":516,"nome":"Simipour","tipos":["WATER"],"baseHp":75,"baseAtk":98,"baseDef":63,"baseSpAtk":98,"baseSpDef":63,"baseSpeed":101,"evolvesToId":0,"ancestrais":[{"id":515,"passos":1,"bases":{"hp":50,"atk":53,"def":48,"spAtk":53,"spDef":48,"speed":64}}]},"517":{"id":517,"nome":"Munna","tipos":["PSYCHIC"],"baseHp":76,"baseAtk":25,"baseDef":45,"baseSpAtk":67,"baseSpDef":55,"baseSpeed":24,"evolvesToId":518,"ancestrais":[]},"518":{"id":518,"nome":"Musharna","tipos":["PSYCHIC"],"baseHp":116,"baseAtk":55,"baseDef":85,"baseSpAtk":107,"baseSpDef":95,"baseSpeed":29,"evolvesToId":0,"ancestrais":[{"id":517,"passos":1,"bases":{"hp":76,"atk":25,"def":45,"spAtk":67,"spDef":55,"speed":24}}]},"519":{"id":519,"nome":"Pidove","tipos":["NORMAL","FLYING"],"baseHp":50,"baseAtk":55,"baseDef":50,"baseSpAtk":36,"baseSpDef":30,"baseSpeed":43,"evolvesToId":520,"ancestrais":[]},"520":{"id":520,"nome":"Tranquill","tipos":["NORMAL","FLYING"],"baseHp":62,"baseAtk":77,"baseDef":62,"baseSpAtk":50,"baseSpDef":42,"baseSpeed":65,"evolvesToId":521,"ancestrais":[{"id":519,"passos":1,"bases":{"hp":50,"atk":55,"def":50,"spAtk":36,"spDef":30,"speed":43}}]},"521":{"id":521,"nome":"Unfezant","tipos":["NORMAL","FLYING"],"baseHp":80,"baseAtk":115,"baseDef":80,"baseSpAtk":65,"baseSpDef":55,"baseSpeed":93,"evolvesToId":0,"ancestrais":[{"id":520,"passos":1,"bases":{"hp":62,"atk":77,"def":62,"spAtk":50,"spDef":42,"speed":65}},{"id":519,"passos":2,"bases":{"hp":50,"atk":55,"def":50,"spAtk":36,"spDef":30,"speed":43}}]},"522":{"id":522,"nome":"Blitzle","tipos":["ELECTRIC"],"baseHp":45,"baseAtk":60,"baseDef":32,"baseSpAtk":50,"baseSpDef":32,"baseSpeed":76,"evolvesToId":523,"ancestrais":[]},"523":{"id":523,"nome":"Zebstrika","tipos":["ELECTRIC"],"baseHp":75,"baseAtk":100,"baseDef":63,"baseSpAtk":80,"baseSpDef":63,"baseSpeed":116,"evolvesToId":0,"ancestrais":[{"id":522,"passos":1,"bases":{"hp":45,"atk":60,"def":32,"spAtk":50,"spDef":32,"speed":76}}]},"524":{"id":524,"nome":"Roggenrola","tipos":["ROCK"],"baseHp":55,"baseAtk":75,"baseDef":85,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":15,"evolvesToId":525,"ancestrais":[]},"525":{"id":525,"nome":"Boldore","tipos":["ROCK"],"baseHp":70,"baseAtk":105,"baseDef":105,"baseSpAtk":50,"baseSpDef":40,"baseSpeed":20,"evolvesToId":526,"ancestrais":[{"id":524,"passos":1,"bases":{"hp":55,"atk":75,"def":85,"spAtk":25,"spDef":25,"speed":15}}]},"526":{"id":526,"nome":"Gigalith","tipos":["ROCK"],"baseHp":85,"baseAtk":135,"baseDef":130,"baseSpAtk":60,"baseSpDef":80,"baseSpeed":25,"evolvesToId":0,"ancestrais":[{"id":525,"passos":1,"bases":{"hp":70,"atk":105,"def":105,"spAtk":50,"spDef":40,"speed":20}},{"id":524,"passos":2,"bases":{"hp":55,"atk":75,"def":85,"spAtk":25,"spDef":25,"speed":15}}]},"527":{"id":527,"nome":"Woobat","tipos":["PSYCHIC","FLYING"],"baseHp":65,"baseAtk":45,"baseDef":43,"baseSpAtk":55,"baseSpDef":43,"baseSpeed":72,"evolvesToId":528,"ancestrais":[]},"528":{"id":528,"nome":"Swoobat","tipos":["PSYCHIC","FLYING"],"baseHp":67,"baseAtk":57,"baseDef":55,"baseSpAtk":77,"baseSpDef":55,"baseSpeed":114,"evolvesToId":0,"ancestrais":[{"id":527,"passos":1,"bases":{"hp":65,"atk":45,"def":43,"spAtk":55,"spDef":43,"speed":72}}]},"529":{"id":529,"nome":"Drilbur","tipos":["GROUND"],"baseHp":60,"baseAtk":85,"baseDef":40,"baseSpAtk":30,"baseSpDef":45,"baseSpeed":68,"evolvesToId":530,"ancestrais":[]},"530":{"id":530,"nome":"Excadrill","tipos":["GROUND","STEEL"],"baseHp":110,"baseAtk":135,"baseDef":60,"baseSpAtk":50,"baseSpDef":65,"baseSpeed":88,"evolvesToId":0,"ancestrais":[{"id":529,"passos":1,"bases":{"hp":60,"atk":85,"def":40,"spAtk":30,"spDef":45,"speed":68}}]},"531":{"id":531,"nome":"Audino","tipos":["NORMAL"],"baseHp":103,"baseAtk":60,"baseDef":86,"baseSpAtk":60,"baseSpDef":86,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"532":{"id":532,"nome":"Timburr","tipos":["FIGHTING"],"baseHp":75,"baseAtk":80,"baseDef":55,"baseSpAtk":25,"baseSpDef":35,"baseSpeed":35,"evolvesToId":533,"ancestrais":[]},"533":{"id":533,"nome":"Gurdurr","tipos":["FIGHTING"],"baseHp":85,"baseAtk":105,"baseDef":85,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":40,"evolvesToId":534,"ancestrais":[{"id":532,"passos":1,"bases":{"hp":75,"atk":80,"def":55,"spAtk":25,"spDef":35,"speed":35}}]},"534":{"id":534,"nome":"Conkeldurr","tipos":["FIGHTING"],"baseHp":105,"baseAtk":140,"baseDef":95,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":533,"passos":1,"bases":{"hp":85,"atk":105,"def":85,"spAtk":40,"spDef":50,"speed":40}},{"id":532,"passos":2,"bases":{"hp":75,"atk":80,"def":55,"spAtk":25,"spDef":35,"speed":35}}]},"535":{"id":535,"nome":"Tympole","tipos":["WATER"],"baseHp":50,"baseAtk":50,"baseDef":40,"baseSpAtk":50,"baseSpDef":40,"baseSpeed":64,"evolvesToId":536,"ancestrais":[]},"536":{"id":536,"nome":"Palpitoad","tipos":["WATER","GROUND"],"baseHp":75,"baseAtk":65,"baseDef":55,"baseSpAtk":65,"baseSpDef":55,"baseSpeed":69,"evolvesToId":537,"ancestrais":[{"id":535,"passos":1,"bases":{"hp":50,"atk":50,"def":40,"spAtk":50,"spDef":40,"speed":64}}]},"537":{"id":537,"nome":"Seismitoad","tipos":["WATER","GROUND"],"baseHp":105,"baseAtk":95,"baseDef":75,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":74,"evolvesToId":0,"ancestrais":[{"id":536,"passos":1,"bases":{"hp":75,"atk":65,"def":55,"spAtk":65,"spDef":55,"speed":69}},{"id":535,"passos":2,"bases":{"hp":50,"atk":50,"def":40,"spAtk":50,"spDef":40,"speed":64}}]},"538":{"id":538,"nome":"Throh","tipos":["FIGHTING"],"baseHp":120,"baseAtk":100,"baseDef":85,"baseSpAtk":30,"baseSpDef":85,"baseSpeed":45,"evolvesToId":0,"ancestrais":[]},"539":{"id":539,"nome":"Sawk","tipos":["FIGHTING"],"baseHp":75,"baseAtk":125,"baseDef":75,"baseSpAtk":30,"baseSpDef":75,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"540":{"id":540,"nome":"Sewaddle","tipos":["BUG","GRASS"],"baseHp":45,"baseAtk":53,"baseDef":70,"baseSpAtk":40,"baseSpDef":60,"baseSpeed":42,"evolvesToId":541,"ancestrais":[]},"541":{"id":541,"nome":"Swadloon","tipos":["BUG","GRASS"],"baseHp":55,"baseAtk":63,"baseDef":90,"baseSpAtk":50,"baseSpDef":80,"baseSpeed":42,"evolvesToId":542,"ancestrais":[{"id":540,"passos":1,"bases":{"hp":45,"atk":53,"def":70,"spAtk":40,"spDef":60,"speed":42}}]},"542":{"id":542,"nome":"Leavanny","tipos":["BUG","GRASS"],"baseHp":75,"baseAtk":103,"baseDef":80,"baseSpAtk":70,"baseSpDef":80,"baseSpeed":92,"evolvesToId":0,"ancestrais":[{"id":541,"passos":1,"bases":{"hp":55,"atk":63,"def":90,"spAtk":50,"spDef":80,"speed":42}},{"id":540,"passos":2,"bases":{"hp":45,"atk":53,"def":70,"spAtk":40,"spDef":60,"speed":42}}]},"543":{"id":543,"nome":"Venipede","tipos":["BUG","POISON"],"baseHp":30,"baseAtk":45,"baseDef":59,"baseSpAtk":30,"baseSpDef":39,"baseSpeed":57,"evolvesToId":544,"ancestrais":[]},"544":{"id":544,"nome":"Whirlipede","tipos":["BUG","POISON"],"baseHp":40,"baseAtk":55,"baseDef":99,"baseSpAtk":40,"baseSpDef":79,"baseSpeed":47,"evolvesToId":545,"ancestrais":[{"id":543,"passos":1,"bases":{"hp":30,"atk":45,"def":59,"spAtk":30,"spDef":39,"speed":57}}]},"545":{"id":545,"nome":"Scolipede","tipos":["BUG","POISON"],"baseHp":60,"baseAtk":100,"baseDef":89,"baseSpAtk":55,"baseSpDef":69,"baseSpeed":112,"evolvesToId":0,"ancestrais":[{"id":544,"passos":1,"bases":{"hp":40,"atk":55,"def":99,"spAtk":40,"spDef":79,"speed":47}},{"id":543,"passos":2,"bases":{"hp":30,"atk":45,"def":59,"spAtk":30,"spDef":39,"speed":57}}]},"546":{"id":546,"nome":"Cottonee","tipos":["GRASS","FAIRY"],"baseHp":40,"baseAtk":27,"baseDef":60,"baseSpAtk":37,"baseSpDef":50,"baseSpeed":66,"evolvesToId":547,"ancestrais":[]},"547":{"id":547,"nome":"Whimsicott","tipos":["GRASS","FAIRY"],"baseHp":60,"baseAtk":67,"baseDef":85,"baseSpAtk":77,"baseSpDef":75,"baseSpeed":116,"evolvesToId":0,"ancestrais":[{"id":546,"passos":1,"bases":{"hp":40,"atk":27,"def":60,"spAtk":37,"spDef":50,"speed":66}}]},"548":{"id":548,"nome":"Petilil","tipos":["GRASS"],"baseHp":45,"baseAtk":35,"baseDef":50,"baseSpAtk":70,"baseSpDef":50,"baseSpeed":30,"evolvesToId":549,"ancestrais":[]},"549":{"id":549,"nome":"Lilligant","tipos":["GRASS"],"baseHp":70,"baseAtk":60,"baseDef":75,"baseSpAtk":110,"baseSpDef":75,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":548,"passos":1,"bases":{"hp":45,"atk":35,"def":50,"spAtk":70,"spDef":50,"speed":30}}]},"550":{"id":550,"nome":"Basculin","tipos":["WATER"],"baseHp":70,"baseAtk":92,"baseDef":65,"baseSpAtk":80,"baseSpDef":55,"baseSpeed":98,"evolvesToId":902,"ancestrais":[]},"551":{"id":551,"nome":"Sandile","tipos":["GROUND","DARK"],"baseHp":50,"baseAtk":72,"baseDef":35,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":65,"evolvesToId":552,"ancestrais":[]},"552":{"id":552,"nome":"Krokorok","tipos":["GROUND","DARK"],"baseHp":60,"baseAtk":82,"baseDef":45,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":74,"evolvesToId":553,"ancestrais":[{"id":551,"passos":1,"bases":{"hp":50,"atk":72,"def":35,"spAtk":35,"spDef":35,"speed":65}}]},"553":{"id":553,"nome":"Krookodile","tipos":["GROUND","DARK"],"baseHp":95,"baseAtk":117,"baseDef":80,"baseSpAtk":65,"baseSpDef":70,"baseSpeed":92,"evolvesToId":0,"ancestrais":[{"id":552,"passos":1,"bases":{"hp":60,"atk":82,"def":45,"spAtk":45,"spDef":45,"speed":74}},{"id":551,"passos":2,"bases":{"hp":50,"atk":72,"def":35,"spAtk":35,"spDef":35,"speed":65}}]},"554":{"id":554,"nome":"Darumaka","tipos":["FIRE"],"baseHp":70,"baseAtk":90,"baseDef":45,"baseSpAtk":15,"baseSpDef":45,"baseSpeed":50,"evolvesToId":555,"ancestrais":[]},"555":{"id":555,"nome":"Darmanitan","tipos":["FIRE"],"baseHp":105,"baseAtk":140,"baseDef":55,"baseSpAtk":30,"baseSpDef":55,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":554,"passos":1,"bases":{"hp":70,"atk":90,"def":45,"spAtk":15,"spDef":45,"speed":50}}]},"556":{"id":556,"nome":"Maractus","tipos":["GRASS"],"baseHp":75,"baseAtk":86,"baseDef":67,"baseSpAtk":106,"baseSpDef":67,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"557":{"id":557,"nome":"Dwebble","tipos":["BUG","ROCK"],"baseHp":50,"baseAtk":65,"baseDef":85,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":55,"evolvesToId":558,"ancestrais":[]},"558":{"id":558,"nome":"Crustle","tipos":["BUG","ROCK"],"baseHp":70,"baseAtk":105,"baseDef":125,"baseSpAtk":65,"baseSpDef":75,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":557,"passos":1,"bases":{"hp":50,"atk":65,"def":85,"spAtk":35,"spDef":35,"speed":55}}]},"559":{"id":559,"nome":"Scraggy","tipos":["DARK","FIGHTING"],"baseHp":50,"baseAtk":75,"baseDef":70,"baseSpAtk":35,"baseSpDef":70,"baseSpeed":48,"evolvesToId":560,"ancestrais":[]},"560":{"id":560,"nome":"Scrafty","tipos":["DARK","FIGHTING"],"baseHp":65,"baseAtk":90,"baseDef":115,"baseSpAtk":45,"baseSpDef":115,"baseSpeed":58,"evolvesToId":0,"ancestrais":[{"id":559,"passos":1,"bases":{"hp":50,"atk":75,"def":70,"spAtk":35,"spDef":70,"speed":48}}]},"561":{"id":561,"nome":"Sigilyph","tipos":["PSYCHIC","FLYING"],"baseHp":72,"baseAtk":58,"baseDef":80,"baseSpAtk":103,"baseSpDef":80,"baseSpeed":97,"evolvesToId":0,"ancestrais":[]},"562":{"id":562,"nome":"Yamask","tipos":["GHOST"],"baseHp":38,"baseAtk":30,"baseDef":85,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":30,"evolvesToId":563,"ancestrais":[]},"563":{"id":563,"nome":"Cofagrigus","tipos":["GHOST"],"baseHp":58,"baseAtk":50,"baseDef":145,"baseSpAtk":95,"baseSpDef":105,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":562,"passos":1,"bases":{"hp":38,"atk":30,"def":85,"spAtk":55,"spDef":65,"speed":30}}]},"564":{"id":564,"nome":"Tirtouga","tipos":["WATER","ROCK"],"baseHp":54,"baseAtk":78,"baseDef":103,"baseSpAtk":53,"baseSpDef":45,"baseSpeed":22,"evolvesToId":565,"ancestrais":[]},"565":{"id":565,"nome":"Carracosta","tipos":["WATER","ROCK"],"baseHp":74,"baseAtk":108,"baseDef":133,"baseSpAtk":83,"baseSpDef":65,"baseSpeed":32,"evolvesToId":0,"ancestrais":[{"id":564,"passos":1,"bases":{"hp":54,"atk":78,"def":103,"spAtk":53,"spDef":45,"speed":22}}]},"566":{"id":566,"nome":"Archen","tipos":["ROCK","FLYING"],"baseHp":55,"baseAtk":112,"baseDef":45,"baseSpAtk":74,"baseSpDef":45,"baseSpeed":70,"evolvesToId":567,"ancestrais":[]},"567":{"id":567,"nome":"Archeops","tipos":["ROCK","FLYING"],"baseHp":75,"baseAtk":140,"baseDef":65,"baseSpAtk":112,"baseSpDef":65,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":566,"passos":1,"bases":{"hp":55,"atk":112,"def":45,"spAtk":74,"spDef":45,"speed":70}}]},"568":{"id":568,"nome":"Trubbish","tipos":["POISON"],"baseHp":50,"baseAtk":50,"baseDef":62,"baseSpAtk":40,"baseSpDef":62,"baseSpeed":65,"evolvesToId":569,"ancestrais":[]},"569":{"id":569,"nome":"Garbodor","tipos":["POISON"],"baseHp":80,"baseAtk":95,"baseDef":82,"baseSpAtk":60,"baseSpDef":82,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":568,"passos":1,"bases":{"hp":50,"atk":50,"def":62,"spAtk":40,"spDef":62,"speed":65}}]},"570":{"id":570,"nome":"Zorua","tipos":["DARK"],"baseHp":40,"baseAtk":65,"baseDef":40,"baseSpAtk":80,"baseSpDef":40,"baseSpeed":65,"evolvesToId":571,"ancestrais":[]},"571":{"id":571,"nome":"Zoroark","tipos":["DARK"],"baseHp":60,"baseAtk":105,"baseDef":60,"baseSpAtk":120,"baseSpDef":60,"baseSpeed":105,"evolvesToId":0,"ancestrais":[{"id":570,"passos":1,"bases":{"hp":40,"atk":65,"def":40,"spAtk":80,"spDef":40,"speed":65}}]},"572":{"id":572,"nome":"Minccino","tipos":["NORMAL"],"baseHp":55,"baseAtk":50,"baseDef":40,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":75,"evolvesToId":573,"ancestrais":[]},"573":{"id":573,"nome":"Cinccino","tipos":["NORMAL"],"baseHp":75,"baseAtk":95,"baseDef":60,"baseSpAtk":65,"baseSpDef":60,"baseSpeed":115,"evolvesToId":0,"ancestrais":[{"id":572,"passos":1,"bases":{"hp":55,"atk":50,"def":40,"spAtk":40,"spDef":40,"speed":75}}]},"574":{"id":574,"nome":"Gothita","tipos":["PSYCHIC"],"baseHp":45,"baseAtk":30,"baseDef":50,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":45,"evolvesToId":575,"ancestrais":[]},"575":{"id":575,"nome":"Gothorita","tipos":["PSYCHIC"],"baseHp":60,"baseAtk":45,"baseDef":70,"baseSpAtk":75,"baseSpDef":85,"baseSpeed":55,"evolvesToId":576,"ancestrais":[{"id":574,"passos":1,"bases":{"hp":45,"atk":30,"def":50,"spAtk":55,"spDef":65,"speed":45}}]},"576":{"id":576,"nome":"Gothitelle","tipos":["PSYCHIC"],"baseHp":70,"baseAtk":55,"baseDef":95,"baseSpAtk":95,"baseSpDef":110,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":575,"passos":1,"bases":{"hp":60,"atk":45,"def":70,"spAtk":75,"spDef":85,"speed":55}},{"id":574,"passos":2,"bases":{"hp":45,"atk":30,"def":50,"spAtk":55,"spDef":65,"speed":45}}]},"577":{"id":577,"nome":"Solosis","tipos":["PSYCHIC"],"baseHp":45,"baseAtk":30,"baseDef":40,"baseSpAtk":105,"baseSpDef":50,"baseSpeed":20,"evolvesToId":578,"ancestrais":[]},"578":{"id":578,"nome":"Duosion","tipos":["PSYCHIC"],"baseHp":65,"baseAtk":40,"baseDef":50,"baseSpAtk":125,"baseSpDef":60,"baseSpeed":30,"evolvesToId":579,"ancestrais":[{"id":577,"passos":1,"bases":{"hp":45,"atk":30,"def":40,"spAtk":105,"spDef":50,"speed":20}}]},"579":{"id":579,"nome":"Reuniclus","tipos":["PSYCHIC"],"baseHp":110,"baseAtk":65,"baseDef":75,"baseSpAtk":125,"baseSpDef":85,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":578,"passos":1,"bases":{"hp":65,"atk":40,"def":50,"spAtk":125,"spDef":60,"speed":30}},{"id":577,"passos":2,"bases":{"hp":45,"atk":30,"def":40,"spAtk":105,"spDef":50,"speed":20}}]},"580":{"id":580,"nome":"Ducklett","tipos":["WATER","FLYING"],"baseHp":62,"baseAtk":44,"baseDef":50,"baseSpAtk":44,"baseSpDef":50,"baseSpeed":55,"evolvesToId":581,"ancestrais":[]},"581":{"id":581,"nome":"Swanna","tipos":["WATER","FLYING"],"baseHp":75,"baseAtk":87,"baseDef":63,"baseSpAtk":87,"baseSpDef":63,"baseSpeed":98,"evolvesToId":0,"ancestrais":[{"id":580,"passos":1,"bases":{"hp":62,"atk":44,"def":50,"spAtk":44,"spDef":50,"speed":55}}]},"582":{"id":582,"nome":"Vanillite","tipos":["ICE"],"baseHp":36,"baseAtk":50,"baseDef":50,"baseSpAtk":65,"baseSpDef":60,"baseSpeed":44,"evolvesToId":583,"ancestrais":[]},"583":{"id":583,"nome":"Vanillish","tipos":["ICE"],"baseHp":51,"baseAtk":65,"baseDef":65,"baseSpAtk":80,"baseSpDef":75,"baseSpeed":59,"evolvesToId":584,"ancestrais":[{"id":582,"passos":1,"bases":{"hp":36,"atk":50,"def":50,"spAtk":65,"spDef":60,"speed":44}}]},"584":{"id":584,"nome":"Vanilluxe","tipos":["ICE"],"baseHp":71,"baseAtk":95,"baseDef":85,"baseSpAtk":110,"baseSpDef":95,"baseSpeed":79,"evolvesToId":0,"ancestrais":[{"id":583,"passos":1,"bases":{"hp":51,"atk":65,"def":65,"spAtk":80,"spDef":75,"speed":59}},{"id":582,"passos":2,"bases":{"hp":36,"atk":50,"def":50,"spAtk":65,"spDef":60,"speed":44}}]},"585":{"id":585,"nome":"Deerling","tipos":["NORMAL","GRASS"],"baseHp":60,"baseAtk":60,"baseDef":50,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":75,"evolvesToId":586,"ancestrais":[]},"586":{"id":586,"nome":"Sawsbuck","tipos":["NORMAL","GRASS"],"baseHp":80,"baseAtk":100,"baseDef":70,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":585,"passos":1,"bases":{"hp":60,"atk":60,"def":50,"spAtk":40,"spDef":50,"speed":75}}]},"587":{"id":587,"nome":"Emolga","tipos":["ELECTRIC","FLYING"],"baseHp":55,"baseAtk":75,"baseDef":60,"baseSpAtk":75,"baseSpDef":60,"baseSpeed":103,"evolvesToId":0,"ancestrais":[]},"588":{"id":588,"nome":"Karrablast","tipos":["BUG"],"baseHp":50,"baseAtk":75,"baseDef":45,"baseSpAtk":40,"baseSpDef":45,"baseSpeed":60,"evolvesToId":589,"ancestrais":[]},"589":{"id":589,"nome":"Escavalier","tipos":["BUG","STEEL"],"baseHp":70,"baseAtk":135,"baseDef":105,"baseSpAtk":60,"baseSpDef":105,"baseSpeed":20,"evolvesToId":0,"ancestrais":[{"id":588,"passos":1,"bases":{"hp":50,"atk":75,"def":45,"spAtk":40,"spDef":45,"speed":60}}]},"590":{"id":590,"nome":"Foongus","tipos":["GRASS","POISON"],"baseHp":69,"baseAtk":55,"baseDef":45,"baseSpAtk":55,"baseSpDef":55,"baseSpeed":15,"evolvesToId":591,"ancestrais":[]},"591":{"id":591,"nome":"Amoonguss","tipos":["GRASS","POISON"],"baseHp":114,"baseAtk":85,"baseDef":70,"baseSpAtk":85,"baseSpDef":80,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":590,"passos":1,"bases":{"hp":69,"atk":55,"def":45,"spAtk":55,"spDef":55,"speed":15}}]},"592":{"id":592,"nome":"Frillish","tipos":["WATER","GHOST"],"baseHp":55,"baseAtk":40,"baseDef":50,"baseSpAtk":65,"baseSpDef":85,"baseSpeed":40,"evolvesToId":593,"ancestrais":[]},"593":{"id":593,"nome":"Jellicent","tipos":["WATER","GHOST"],"baseHp":100,"baseAtk":60,"baseDef":70,"baseSpAtk":85,"baseSpDef":105,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":592,"passos":1,"bases":{"hp":55,"atk":40,"def":50,"spAtk":65,"spDef":85,"speed":40}}]},"594":{"id":594,"nome":"Alomomola","tipos":["WATER"],"baseHp":165,"baseAtk":75,"baseDef":80,"baseSpAtk":40,"baseSpDef":45,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"595":{"id":595,"nome":"Joltik","tipos":["BUG","ELECTRIC"],"baseHp":50,"baseAtk":47,"baseDef":50,"baseSpAtk":57,"baseSpDef":50,"baseSpeed":65,"evolvesToId":596,"ancestrais":[]},"596":{"id":596,"nome":"Galvantula","tipos":["BUG","ELECTRIC"],"baseHp":70,"baseAtk":77,"baseDef":60,"baseSpAtk":97,"baseSpDef":60,"baseSpeed":108,"evolvesToId":0,"ancestrais":[{"id":595,"passos":1,"bases":{"hp":50,"atk":47,"def":50,"spAtk":57,"spDef":50,"speed":65}}]},"597":{"id":597,"nome":"Ferroseed","tipos":["GRASS","STEEL"],"baseHp":44,"baseAtk":50,"baseDef":91,"baseSpAtk":24,"baseSpDef":86,"baseSpeed":10,"evolvesToId":598,"ancestrais":[]},"598":{"id":598,"nome":"Ferrothorn","tipos":["GRASS","STEEL"],"baseHp":74,"baseAtk":94,"baseDef":131,"baseSpAtk":54,"baseSpDef":116,"baseSpeed":20,"evolvesToId":0,"ancestrais":[{"id":597,"passos":1,"bases":{"hp":44,"atk":50,"def":91,"spAtk":24,"spDef":86,"speed":10}}]},"599":{"id":599,"nome":"Klink","tipos":["STEEL"],"baseHp":40,"baseAtk":55,"baseDef":70,"baseSpAtk":45,"baseSpDef":60,"baseSpeed":30,"evolvesToId":600,"ancestrais":[]},"600":{"id":600,"nome":"Klang","tipos":["STEEL"],"baseHp":60,"baseAtk":80,"baseDef":95,"baseSpAtk":70,"baseSpDef":85,"baseSpeed":50,"evolvesToId":601,"ancestrais":[{"id":599,"passos":1,"bases":{"hp":40,"atk":55,"def":70,"spAtk":45,"spDef":60,"speed":30}}]},"601":{"id":601,"nome":"Klinklang","tipos":["STEEL"],"baseHp":60,"baseAtk":100,"baseDef":115,"baseSpAtk":70,"baseSpDef":85,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":600,"passos":1,"bases":{"hp":60,"atk":80,"def":95,"spAtk":70,"spDef":85,"speed":50}},{"id":599,"passos":2,"bases":{"hp":40,"atk":55,"def":70,"spAtk":45,"spDef":60,"speed":30}}]},"602":{"id":602,"nome":"Tynamo","tipos":["ELECTRIC"],"baseHp":35,"baseAtk":55,"baseDef":40,"baseSpAtk":45,"baseSpDef":40,"baseSpeed":60,"evolvesToId":603,"ancestrais":[]},"603":{"id":603,"nome":"Eelektrik","tipos":["ELECTRIC"],"baseHp":65,"baseAtk":85,"baseDef":70,"baseSpAtk":75,"baseSpDef":70,"baseSpeed":40,"evolvesToId":604,"ancestrais":[{"id":602,"passos":1,"bases":{"hp":35,"atk":55,"def":40,"spAtk":45,"spDef":40,"speed":60}}]},"604":{"id":604,"nome":"Eelektross","tipos":["ELECTRIC"],"baseHp":85,"baseAtk":115,"baseDef":80,"baseSpAtk":105,"baseSpDef":80,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":603,"passos":1,"bases":{"hp":65,"atk":85,"def":70,"spAtk":75,"spDef":70,"speed":40}},{"id":602,"passos":2,"bases":{"hp":35,"atk":55,"def":40,"spAtk":45,"spDef":40,"speed":60}}]},"605":{"id":605,"nome":"Elgyem","tipos":["PSYCHIC"],"baseHp":55,"baseAtk":55,"baseDef":55,"baseSpAtk":85,"baseSpDef":55,"baseSpeed":30,"evolvesToId":606,"ancestrais":[]},"606":{"id":606,"nome":"Beheeyem","tipos":["PSYCHIC"],"baseHp":75,"baseAtk":75,"baseDef":75,"baseSpAtk":125,"baseSpDef":95,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":605,"passos":1,"bases":{"hp":55,"atk":55,"def":55,"spAtk":85,"spDef":55,"speed":30}}]},"607":{"id":607,"nome":"Litwick","tipos":["GHOST","FIRE"],"baseHp":50,"baseAtk":30,"baseDef":55,"baseSpAtk":65,"baseSpDef":55,"baseSpeed":20,"evolvesToId":608,"ancestrais":[]},"608":{"id":608,"nome":"Lampent","tipos":["GHOST","FIRE"],"baseHp":60,"baseAtk":40,"baseDef":60,"baseSpAtk":95,"baseSpDef":60,"baseSpeed":55,"evolvesToId":609,"ancestrais":[{"id":607,"passos":1,"bases":{"hp":50,"atk":30,"def":55,"spAtk":65,"spDef":55,"speed":20}}]},"609":{"id":609,"nome":"Chandelure","tipos":["GHOST","FIRE"],"baseHp":60,"baseAtk":55,"baseDef":90,"baseSpAtk":145,"baseSpDef":90,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":608,"passos":1,"bases":{"hp":60,"atk":40,"def":60,"spAtk":95,"spDef":60,"speed":55}},{"id":607,"passos":2,"bases":{"hp":50,"atk":30,"def":55,"spAtk":65,"spDef":55,"speed":20}}]},"610":{"id":610,"nome":"Axew","tipos":["DRAGON"],"baseHp":46,"baseAtk":87,"baseDef":60,"baseSpAtk":30,"baseSpDef":40,"baseSpeed":57,"evolvesToId":611,"ancestrais":[]},"611":{"id":611,"nome":"Fraxure","tipos":["DRAGON"],"baseHp":66,"baseAtk":117,"baseDef":70,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":67,"evolvesToId":612,"ancestrais":[{"id":610,"passos":1,"bases":{"hp":46,"atk":87,"def":60,"spAtk":30,"spDef":40,"speed":57}}]},"612":{"id":612,"nome":"Haxorus","tipos":["DRAGON"],"baseHp":76,"baseAtk":147,"baseDef":90,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":97,"evolvesToId":0,"ancestrais":[{"id":611,"passos":1,"bases":{"hp":66,"atk":117,"def":70,"spAtk":40,"spDef":50,"speed":67}},{"id":610,"passos":2,"bases":{"hp":46,"atk":87,"def":60,"spAtk":30,"spDef":40,"speed":57}}]},"613":{"id":613,"nome":"Cubchoo","tipos":["ICE"],"baseHp":55,"baseAtk":70,"baseDef":40,"baseSpAtk":60,"baseSpDef":40,"baseSpeed":40,"evolvesToId":614,"ancestrais":[]},"614":{"id":614,"nome":"Beartic","tipos":["ICE"],"baseHp":95,"baseAtk":130,"baseDef":80,"baseSpAtk":70,"baseSpDef":80,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":613,"passos":1,"bases":{"hp":55,"atk":70,"def":40,"spAtk":60,"spDef":40,"speed":40}}]},"615":{"id":615,"nome":"Cryogonal","tipos":["ICE"],"baseHp":80,"baseAtk":50,"baseDef":50,"baseSpAtk":95,"baseSpDef":135,"baseSpeed":105,"evolvesToId":0,"ancestrais":[]},"616":{"id":616,"nome":"Shelmet","tipos":["BUG"],"baseHp":50,"baseAtk":40,"baseDef":85,"baseSpAtk":40,"baseSpDef":65,"baseSpeed":25,"evolvesToId":617,"ancestrais":[]},"617":{"id":617,"nome":"Accelgor","tipos":["BUG"],"baseHp":80,"baseAtk":70,"baseDef":40,"baseSpAtk":100,"baseSpDef":60,"baseSpeed":145,"evolvesToId":0,"ancestrais":[{"id":616,"passos":1,"bases":{"hp":50,"atk":40,"def":85,"spAtk":40,"spDef":65,"speed":25}}]},"618":{"id":618,"nome":"Stunfisk","tipos":["GROUND","ELECTRIC"],"baseHp":109,"baseAtk":66,"baseDef":84,"baseSpAtk":81,"baseSpDef":99,"baseSpeed":32,"evolvesToId":0,"ancestrais":[]},"619":{"id":619,"nome":"Mienfoo","tipos":["FIGHTING"],"baseHp":45,"baseAtk":85,"baseDef":50,"baseSpAtk":55,"baseSpDef":50,"baseSpeed":65,"evolvesToId":620,"ancestrais":[]},"620":{"id":620,"nome":"Mienshao","tipos":["FIGHTING"],"baseHp":65,"baseAtk":125,"baseDef":60,"baseSpAtk":95,"baseSpDef":60,"baseSpeed":105,"evolvesToId":0,"ancestrais":[{"id":619,"passos":1,"bases":{"hp":45,"atk":85,"def":50,"spAtk":55,"spDef":50,"speed":65}}]},"621":{"id":621,"nome":"Druddigon","tipos":["DRAGON"],"baseHp":77,"baseAtk":120,"baseDef":90,"baseSpAtk":60,"baseSpDef":90,"baseSpeed":48,"evolvesToId":0,"ancestrais":[]},"622":{"id":622,"nome":"Golett","tipos":["GROUND","GHOST"],"baseHp":59,"baseAtk":74,"baseDef":50,"baseSpAtk":35,"baseSpDef":50,"baseSpeed":35,"evolvesToId":623,"ancestrais":[]},"623":{"id":623,"nome":"Golurk","tipos":["GROUND","GHOST"],"baseHp":89,"baseAtk":124,"baseDef":80,"baseSpAtk":55,"baseSpDef":80,"baseSpeed":55,"evolvesToId":0,"ancestrais":[{"id":622,"passos":1,"bases":{"hp":59,"atk":74,"def":50,"spAtk":35,"spDef":50,"speed":35}}]},"624":{"id":624,"nome":"Pawniard","tipos":["DARK","STEEL"],"baseHp":45,"baseAtk":85,"baseDef":70,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":60,"evolvesToId":625,"ancestrais":[]},"625":{"id":625,"nome":"Bisharp","tipos":["DARK","STEEL"],"baseHp":65,"baseAtk":125,"baseDef":100,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":70,"evolvesToId":983,"ancestrais":[{"id":624,"passos":1,"bases":{"hp":45,"atk":85,"def":70,"spAtk":40,"spDef":40,"speed":60}}]},"626":{"id":626,"nome":"Bouffalant","tipos":["NORMAL"],"baseHp":95,"baseAtk":110,"baseDef":95,"baseSpAtk":40,"baseSpDef":95,"baseSpeed":55,"evolvesToId":0,"ancestrais":[]},"627":{"id":627,"nome":"Rufflet","tipos":["NORMAL","FLYING"],"baseHp":70,"baseAtk":83,"baseDef":50,"baseSpAtk":37,"baseSpDef":50,"baseSpeed":60,"evolvesToId":628,"ancestrais":[]},"628":{"id":628,"nome":"Braviary","tipos":["NORMAL","FLYING"],"baseHp":100,"baseAtk":123,"baseDef":75,"baseSpAtk":57,"baseSpDef":75,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":627,"passos":1,"bases":{"hp":70,"atk":83,"def":50,"spAtk":37,"spDef":50,"speed":60}}]},"629":{"id":629,"nome":"Vullaby","tipos":["DARK","FLYING"],"baseHp":70,"baseAtk":55,"baseDef":75,"baseSpAtk":45,"baseSpDef":65,"baseSpeed":60,"evolvesToId":630,"ancestrais":[]},"630":{"id":630,"nome":"Mandibuzz","tipos":["DARK","FLYING"],"baseHp":110,"baseAtk":65,"baseDef":105,"baseSpAtk":55,"baseSpDef":95,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":629,"passos":1,"bases":{"hp":70,"atk":55,"def":75,"spAtk":45,"spDef":65,"speed":60}}]},"631":{"id":631,"nome":"Heatmor","tipos":["FIRE"],"baseHp":85,"baseAtk":97,"baseDef":66,"baseSpAtk":105,"baseSpDef":66,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"632":{"id":632,"nome":"Durant","tipos":["BUG","STEEL"],"baseHp":58,"baseAtk":109,"baseDef":112,"baseSpAtk":48,"baseSpDef":48,"baseSpeed":109,"evolvesToId":0,"ancestrais":[]},"633":{"id":633,"nome":"Deino","tipos":["DARK","DRAGON"],"baseHp":52,"baseAtk":65,"baseDef":50,"baseSpAtk":45,"baseSpDef":50,"baseSpeed":38,"evolvesToId":634,"ancestrais":[]},"634":{"id":634,"nome":"Zweilous","tipos":["DARK","DRAGON"],"baseHp":72,"baseAtk":85,"baseDef":70,"baseSpAtk":65,"baseSpDef":70,"baseSpeed":58,"evolvesToId":635,"ancestrais":[{"id":633,"passos":1,"bases":{"hp":52,"atk":65,"def":50,"spAtk":45,"spDef":50,"speed":38}}]},"635":{"id":635,"nome":"Hydreigon","tipos":["DARK","DRAGON"],"baseHp":92,"baseAtk":105,"baseDef":90,"baseSpAtk":125,"baseSpDef":90,"baseSpeed":98,"evolvesToId":0,"ancestrais":[{"id":634,"passos":1,"bases":{"hp":72,"atk":85,"def":70,"spAtk":65,"spDef":70,"speed":58}},{"id":633,"passos":2,"bases":{"hp":52,"atk":65,"def":50,"spAtk":45,"spDef":50,"speed":38}}]},"636":{"id":636,"nome":"Larvesta","tipos":["BUG","FIRE"],"baseHp":55,"baseAtk":85,"baseDef":55,"baseSpAtk":50,"baseSpDef":55,"baseSpeed":60,"evolvesToId":637,"ancestrais":[]},"637":{"id":637,"nome":"Volcarona","tipos":["BUG","FIRE"],"baseHp":85,"baseAtk":60,"baseDef":65,"baseSpAtk":135,"baseSpDef":105,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":636,"passos":1,"bases":{"hp":55,"atk":85,"def":55,"spAtk":50,"spDef":55,"speed":60}}]},"638":{"id":638,"nome":"Cobalion","tipos":["STEEL","FIGHTING"],"baseHp":91,"baseAtk":90,"baseDef":129,"baseSpAtk":90,"baseSpDef":72,"baseSpeed":108,"evolvesToId":0,"ancestrais":[]},"639":{"id":639,"nome":"Terrakion","tipos":["ROCK","FIGHTING"],"baseHp":91,"baseAtk":129,"baseDef":90,"baseSpAtk":72,"baseSpDef":90,"baseSpeed":108,"evolvesToId":0,"ancestrais":[]},"640":{"id":640,"nome":"Virizion","tipos":["GRASS","FIGHTING"],"baseHp":91,"baseAtk":90,"baseDef":72,"baseSpAtk":90,"baseSpDef":129,"baseSpeed":108,"evolvesToId":0,"ancestrais":[]},"641":{"id":641,"nome":"Tornadus","tipos":["FLYING"],"baseHp":79,"baseAtk":115,"baseDef":70,"baseSpAtk":125,"baseSpDef":80,"baseSpeed":111,"evolvesToId":0,"ancestrais":[]},"642":{"id":642,"nome":"Thundurus","tipos":["ELECTRIC","FLYING"],"baseHp":79,"baseAtk":115,"baseDef":70,"baseSpAtk":125,"baseSpDef":80,"baseSpeed":111,"evolvesToId":0,"ancestrais":[]},"643":{"id":643,"nome":"Reshiram","tipos":["DRAGON","FIRE"],"baseHp":100,"baseAtk":120,"baseDef":100,"baseSpAtk":150,"baseSpDef":120,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"644":{"id":644,"nome":"Zekrom","tipos":["DRAGON","ELECTRIC"],"baseHp":100,"baseAtk":150,"baseDef":120,"baseSpAtk":120,"baseSpDef":100,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"645":{"id":645,"nome":"Landorus","tipos":["GROUND","FLYING"],"baseHp":89,"baseAtk":125,"baseDef":90,"baseSpAtk":115,"baseSpDef":80,"baseSpeed":101,"evolvesToId":0,"ancestrais":[]},"646":{"id":646,"nome":"Kyurem","tipos":["DRAGON","ICE"],"baseHp":125,"baseAtk":130,"baseDef":90,"baseSpAtk":130,"baseSpDef":90,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"647":{"id":647,"nome":"Keldeo","tipos":["WATER","FIGHTING"],"baseHp":91,"baseAtk":72,"baseDef":90,"baseSpAtk":129,"baseSpDef":90,"baseSpeed":108,"evolvesToId":0,"ancestrais":[]},"648":{"id":648,"nome":"Meloetta","tipos":["NORMAL","PSYCHIC"],"baseHp":100,"baseAtk":77,"baseDef":77,"baseSpAtk":128,"baseSpDef":128,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"649":{"id":649,"nome":"Genesect","tipos":["BUG","STEEL"],"baseHp":71,"baseAtk":120,"baseDef":95,"baseSpAtk":120,"baseSpDef":95,"baseSpeed":99,"evolvesToId":0,"ancestrais":[]},"650":{"id":650,"nome":"Chespin","tipos":["GRASS"],"baseHp":56,"baseAtk":61,"baseDef":65,"baseSpAtk":48,"baseSpDef":45,"baseSpeed":38,"evolvesToId":651,"ancestrais":[]},"651":{"id":651,"nome":"Quilladin","tipos":["GRASS"],"baseHp":61,"baseAtk":78,"baseDef":95,"baseSpAtk":56,"baseSpDef":58,"baseSpeed":57,"evolvesToId":652,"ancestrais":[{"id":650,"passos":1,"bases":{"hp":56,"atk":61,"def":65,"spAtk":48,"spDef":45,"speed":38}}]},"652":{"id":652,"nome":"Chesnaught","tipos":["GRASS","FIGHTING"],"baseHp":88,"baseAtk":107,"baseDef":122,"baseSpAtk":74,"baseSpDef":75,"baseSpeed":64,"evolvesToId":0,"ancestrais":[{"id":651,"passos":1,"bases":{"hp":61,"atk":78,"def":95,"spAtk":56,"spDef":58,"speed":57}},{"id":650,"passos":2,"bases":{"hp":56,"atk":61,"def":65,"spAtk":48,"spDef":45,"speed":38}}]},"653":{"id":653,"nome":"Fennekin","tipos":["FIRE"],"baseHp":40,"baseAtk":45,"baseDef":40,"baseSpAtk":62,"baseSpDef":60,"baseSpeed":60,"evolvesToId":654,"ancestrais":[]},"654":{"id":654,"nome":"Braixen","tipos":["FIRE"],"baseHp":59,"baseAtk":59,"baseDef":58,"baseSpAtk":90,"baseSpDef":70,"baseSpeed":73,"evolvesToId":655,"ancestrais":[{"id":653,"passos":1,"bases":{"hp":40,"atk":45,"def":40,"spAtk":62,"spDef":60,"speed":60}}]},"655":{"id":655,"nome":"Delphox","tipos":["FIRE","PSYCHIC"],"baseHp":75,"baseAtk":69,"baseDef":72,"baseSpAtk":114,"baseSpDef":100,"baseSpeed":104,"evolvesToId":0,"ancestrais":[{"id":654,"passos":1,"bases":{"hp":59,"atk":59,"def":58,"spAtk":90,"spDef":70,"speed":73}},{"id":653,"passos":2,"bases":{"hp":40,"atk":45,"def":40,"spAtk":62,"spDef":60,"speed":60}}]},"656":{"id":656,"nome":"Froakie","tipos":["WATER"],"baseHp":41,"baseAtk":56,"baseDef":40,"baseSpAtk":62,"baseSpDef":44,"baseSpeed":71,"evolvesToId":657,"ancestrais":[]},"657":{"id":657,"nome":"Frogadier","tipos":["WATER"],"baseHp":54,"baseAtk":63,"baseDef":52,"baseSpAtk":83,"baseSpDef":56,"baseSpeed":97,"evolvesToId":658,"ancestrais":[{"id":656,"passos":1,"bases":{"hp":41,"atk":56,"def":40,"spAtk":62,"spDef":44,"speed":71}}]},"658":{"id":658,"nome":"Greninja","tipos":["WATER","DARK"],"baseHp":72,"baseAtk":95,"baseDef":67,"baseSpAtk":103,"baseSpDef":71,"baseSpeed":122,"evolvesToId":0,"ancestrais":[{"id":657,"passos":1,"bases":{"hp":54,"atk":63,"def":52,"spAtk":83,"spDef":56,"speed":97}},{"id":656,"passos":2,"bases":{"hp":41,"atk":56,"def":40,"spAtk":62,"spDef":44,"speed":71}}]},"659":{"id":659,"nome":"Bunnelby","tipos":["NORMAL"],"baseHp":38,"baseAtk":36,"baseDef":38,"baseSpAtk":32,"baseSpDef":36,"baseSpeed":57,"evolvesToId":660,"ancestrais":[]},"660":{"id":660,"nome":"Diggersby","tipos":["NORMAL","GROUND"],"baseHp":85,"baseAtk":56,"baseDef":77,"baseSpAtk":50,"baseSpDef":77,"baseSpeed":78,"evolvesToId":0,"ancestrais":[{"id":659,"passos":1,"bases":{"hp":38,"atk":36,"def":38,"spAtk":32,"spDef":36,"speed":57}}]},"661":{"id":661,"nome":"Fletchling","tipos":["NORMAL","FLYING"],"baseHp":45,"baseAtk":50,"baseDef":43,"baseSpAtk":40,"baseSpDef":38,"baseSpeed":62,"evolvesToId":662,"ancestrais":[]},"662":{"id":662,"nome":"Fletchinder","tipos":["FIRE","FLYING"],"baseHp":62,"baseAtk":73,"baseDef":55,"baseSpAtk":56,"baseSpDef":52,"baseSpeed":84,"evolvesToId":663,"ancestrais":[{"id":661,"passos":1,"bases":{"hp":45,"atk":50,"def":43,"spAtk":40,"spDef":38,"speed":62}}]},"663":{"id":663,"nome":"Talonflame","tipos":["FIRE","FLYING"],"baseHp":78,"baseAtk":81,"baseDef":71,"baseSpAtk":74,"baseSpDef":69,"baseSpeed":126,"evolvesToId":0,"ancestrais":[{"id":662,"passos":1,"bases":{"hp":62,"atk":73,"def":55,"spAtk":56,"spDef":52,"speed":84}},{"id":661,"passos":2,"bases":{"hp":45,"atk":50,"def":43,"spAtk":40,"spDef":38,"speed":62}}]},"664":{"id":664,"nome":"Scatterbug","tipos":["BUG"],"baseHp":38,"baseAtk":35,"baseDef":40,"baseSpAtk":27,"baseSpDef":25,"baseSpeed":35,"evolvesToId":665,"ancestrais":[]},"665":{"id":665,"nome":"Spewpa","tipos":["BUG"],"baseHp":45,"baseAtk":22,"baseDef":60,"baseSpAtk":27,"baseSpDef":30,"baseSpeed":29,"evolvesToId":666,"ancestrais":[{"id":664,"passos":1,"bases":{"hp":38,"atk":35,"def":40,"spAtk":27,"spDef":25,"speed":35}}]},"666":{"id":666,"nome":"Vivillon","tipos":["BUG","FLYING"],"baseHp":80,"baseAtk":52,"baseDef":50,"baseSpAtk":90,"baseSpDef":50,"baseSpeed":89,"evolvesToId":0,"ancestrais":[{"id":665,"passos":1,"bases":{"hp":45,"atk":22,"def":60,"spAtk":27,"spDef":30,"speed":29}},{"id":664,"passos":2,"bases":{"hp":38,"atk":35,"def":40,"spAtk":27,"spDef":25,"speed":35}}]},"667":{"id":667,"nome":"Litleo","tipos":["FIRE","NORMAL"],"baseHp":62,"baseAtk":50,"baseDef":58,"baseSpAtk":73,"baseSpDef":54,"baseSpeed":72,"evolvesToId":668,"ancestrais":[]},"668":{"id":668,"nome":"Pyroar","tipos":["FIRE","NORMAL"],"baseHp":86,"baseAtk":68,"baseDef":72,"baseSpAtk":109,"baseSpDef":66,"baseSpeed":106,"evolvesToId":0,"ancestrais":[{"id":667,"passos":1,"bases":{"hp":62,"atk":50,"def":58,"spAtk":73,"spDef":54,"speed":72}}]},"669":{"id":669,"nome":"Flabebe","tipos":["FAIRY"],"baseHp":44,"baseAtk":38,"baseDef":39,"baseSpAtk":61,"baseSpDef":79,"baseSpeed":42,"evolvesToId":670,"ancestrais":[]},"670":{"id":670,"nome":"Floette","tipos":["FAIRY"],"baseHp":54,"baseAtk":45,"baseDef":47,"baseSpAtk":75,"baseSpDef":98,"baseSpeed":52,"evolvesToId":671,"ancestrais":[{"id":669,"passos":1,"bases":{"hp":44,"atk":38,"def":39,"spAtk":61,"spDef":79,"speed":42}}]},"671":{"id":671,"nome":"Florges","tipos":["FAIRY"],"baseHp":78,"baseAtk":65,"baseDef":68,"baseSpAtk":112,"baseSpDef":154,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":670,"passos":1,"bases":{"hp":54,"atk":45,"def":47,"spAtk":75,"spDef":98,"speed":52}},{"id":669,"passos":2,"bases":{"hp":44,"atk":38,"def":39,"spAtk":61,"spDef":79,"speed":42}}]},"672":{"id":672,"nome":"Skiddo","tipos":["GRASS"],"baseHp":66,"baseAtk":65,"baseDef":48,"baseSpAtk":62,"baseSpDef":57,"baseSpeed":52,"evolvesToId":673,"ancestrais":[]},"673":{"id":673,"nome":"Gogoat","tipos":["GRASS"],"baseHp":123,"baseAtk":100,"baseDef":62,"baseSpAtk":97,"baseSpDef":81,"baseSpeed":68,"evolvesToId":0,"ancestrais":[{"id":672,"passos":1,"bases":{"hp":66,"atk":65,"def":48,"spAtk":62,"spDef":57,"speed":52}}]},"674":{"id":674,"nome":"Pancham","tipos":["FIGHTING"],"baseHp":67,"baseAtk":82,"baseDef":62,"baseSpAtk":46,"baseSpDef":48,"baseSpeed":43,"evolvesToId":675,"ancestrais":[]},"675":{"id":675,"nome":"Pangoro","tipos":["FIGHTING","DARK"],"baseHp":95,"baseAtk":124,"baseDef":78,"baseSpAtk":69,"baseSpDef":71,"baseSpeed":58,"evolvesToId":0,"ancestrais":[{"id":674,"passos":1,"bases":{"hp":67,"atk":82,"def":62,"spAtk":46,"spDef":48,"speed":43}}]},"676":{"id":676,"nome":"Furfrou","tipos":["NORMAL"],"baseHp":75,"baseAtk":80,"baseDef":60,"baseSpAtk":65,"baseSpDef":90,"baseSpeed":102,"evolvesToId":0,"ancestrais":[]},"677":{"id":677,"nome":"Espurr","tipos":["PSYCHIC"],"baseHp":62,"baseAtk":48,"baseDef":54,"baseSpAtk":63,"baseSpDef":60,"baseSpeed":68,"evolvesToId":678,"ancestrais":[]},"678":{"id":678,"nome":"Meowstic","tipos":["PSYCHIC"],"baseHp":74,"baseAtk":48,"baseDef":76,"baseSpAtk":83,"baseSpDef":81,"baseSpeed":104,"evolvesToId":0,"ancestrais":[{"id":677,"passos":1,"bases":{"hp":62,"atk":48,"def":54,"spAtk":63,"spDef":60,"speed":68}}]},"679":{"id":679,"nome":"Honedge","tipos":["STEEL","GHOST"],"baseHp":45,"baseAtk":80,"baseDef":100,"baseSpAtk":35,"baseSpDef":37,"baseSpeed":28,"evolvesToId":680,"ancestrais":[]},"680":{"id":680,"nome":"Doublade","tipos":["STEEL","GHOST"],"baseHp":59,"baseAtk":110,"baseDef":150,"baseSpAtk":45,"baseSpDef":49,"baseSpeed":35,"evolvesToId":681,"ancestrais":[{"id":679,"passos":1,"bases":{"hp":45,"atk":80,"def":100,"spAtk":35,"spDef":37,"speed":28}}]},"681":{"id":681,"nome":"Aegislash","tipos":["STEEL","GHOST"],"baseHp":60,"baseAtk":50,"baseDef":140,"baseSpAtk":50,"baseSpDef":140,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":680,"passos":1,"bases":{"hp":59,"atk":110,"def":150,"spAtk":45,"spDef":49,"speed":35}},{"id":679,"passos":2,"bases":{"hp":45,"atk":80,"def":100,"spAtk":35,"spDef":37,"speed":28}}]},"682":{"id":682,"nome":"Spritzee","tipos":["FAIRY"],"baseHp":78,"baseAtk":52,"baseDef":60,"baseSpAtk":63,"baseSpDef":65,"baseSpeed":23,"evolvesToId":683,"ancestrais":[]},"683":{"id":683,"nome":"Aromatisse","tipos":["FAIRY"],"baseHp":101,"baseAtk":72,"baseDef":72,"baseSpAtk":99,"baseSpDef":89,"baseSpeed":29,"evolvesToId":0,"ancestrais":[{"id":682,"passos":1,"bases":{"hp":78,"atk":52,"def":60,"spAtk":63,"spDef":65,"speed":23}}]},"684":{"id":684,"nome":"Swirlix","tipos":["FAIRY"],"baseHp":62,"baseAtk":48,"baseDef":66,"baseSpAtk":59,"baseSpDef":57,"baseSpeed":49,"evolvesToId":685,"ancestrais":[]},"685":{"id":685,"nome":"Slurpuff","tipos":["FAIRY"],"baseHp":82,"baseAtk":80,"baseDef":86,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":72,"evolvesToId":0,"ancestrais":[{"id":684,"passos":1,"bases":{"hp":62,"atk":48,"def":66,"spAtk":59,"spDef":57,"speed":49}}]},"686":{"id":686,"nome":"Inkay","tipos":["DARK","PSYCHIC"],"baseHp":53,"baseAtk":54,"baseDef":53,"baseSpAtk":37,"baseSpDef":46,"baseSpeed":45,"evolvesToId":687,"ancestrais":[]},"687":{"id":687,"nome":"Malamar","tipos":["DARK","PSYCHIC"],"baseHp":86,"baseAtk":92,"baseDef":88,"baseSpAtk":68,"baseSpDef":75,"baseSpeed":73,"evolvesToId":0,"ancestrais":[{"id":686,"passos":1,"bases":{"hp":53,"atk":54,"def":53,"spAtk":37,"spDef":46,"speed":45}}]},"688":{"id":688,"nome":"Binacle","tipos":["ROCK","WATER"],"baseHp":42,"baseAtk":52,"baseDef":67,"baseSpAtk":39,"baseSpDef":56,"baseSpeed":50,"evolvesToId":689,"ancestrais":[]},"689":{"id":689,"nome":"Barbaracle","tipos":["ROCK","WATER"],"baseHp":72,"baseAtk":105,"baseDef":115,"baseSpAtk":54,"baseSpDef":86,"baseSpeed":68,"evolvesToId":0,"ancestrais":[{"id":688,"passos":1,"bases":{"hp":42,"atk":52,"def":67,"spAtk":39,"spDef":56,"speed":50}}]},"690":{"id":690,"nome":"Skrelp","tipos":["POISON","WATER"],"baseHp":50,"baseAtk":60,"baseDef":60,"baseSpAtk":60,"baseSpDef":60,"baseSpeed":30,"evolvesToId":691,"ancestrais":[]},"691":{"id":691,"nome":"Dragalge","tipos":["POISON","DRAGON"],"baseHp":65,"baseAtk":75,"baseDef":90,"baseSpAtk":97,"baseSpDef":123,"baseSpeed":44,"evolvesToId":0,"ancestrais":[{"id":690,"passos":1,"bases":{"hp":50,"atk":60,"def":60,"spAtk":60,"spDef":60,"speed":30}}]},"692":{"id":692,"nome":"Clauncher","tipos":["WATER"],"baseHp":50,"baseAtk":53,"baseDef":62,"baseSpAtk":58,"baseSpDef":63,"baseSpeed":44,"evolvesToId":693,"ancestrais":[]},"693":{"id":693,"nome":"Clawitzer","tipos":["WATER"],"baseHp":71,"baseAtk":73,"baseDef":88,"baseSpAtk":120,"baseSpDef":89,"baseSpeed":59,"evolvesToId":0,"ancestrais":[{"id":692,"passos":1,"bases":{"hp":50,"atk":53,"def":62,"spAtk":58,"spDef":63,"speed":44}}]},"694":{"id":694,"nome":"Helioptile","tipos":["ELECTRIC","NORMAL"],"baseHp":44,"baseAtk":38,"baseDef":33,"baseSpAtk":61,"baseSpDef":43,"baseSpeed":70,"evolvesToId":695,"ancestrais":[]},"695":{"id":695,"nome":"Heliolisk","tipos":["ELECTRIC","NORMAL"],"baseHp":62,"baseAtk":55,"baseDef":52,"baseSpAtk":109,"baseSpDef":94,"baseSpeed":109,"evolvesToId":0,"ancestrais":[{"id":694,"passos":1,"bases":{"hp":44,"atk":38,"def":33,"spAtk":61,"spDef":43,"speed":70}}]},"696":{"id":696,"nome":"Tyrunt","tipos":["ROCK","DRAGON"],"baseHp":58,"baseAtk":89,"baseDef":77,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":48,"evolvesToId":697,"ancestrais":[]},"697":{"id":697,"nome":"Tyrantrum","tipos":["ROCK","DRAGON"],"baseHp":82,"baseAtk":121,"baseDef":119,"baseSpAtk":69,"baseSpDef":59,"baseSpeed":71,"evolvesToId":0,"ancestrais":[{"id":696,"passos":1,"bases":{"hp":58,"atk":89,"def":77,"spAtk":45,"spDef":45,"speed":48}}]},"698":{"id":698,"nome":"Amaura","tipos":["ROCK","ICE"],"baseHp":77,"baseAtk":59,"baseDef":50,"baseSpAtk":67,"baseSpDef":63,"baseSpeed":46,"evolvesToId":699,"ancestrais":[]},"699":{"id":699,"nome":"Aurorus","tipos":["ROCK","ICE"],"baseHp":123,"baseAtk":77,"baseDef":72,"baseSpAtk":99,"baseSpDef":92,"baseSpeed":58,"evolvesToId":0,"ancestrais":[{"id":698,"passos":1,"bases":{"hp":77,"atk":59,"def":50,"spAtk":67,"spDef":63,"speed":46}}]},"700":{"id":700,"nome":"Sylveon","tipos":["FAIRY"],"baseHp":95,"baseAtk":65,"baseDef":65,"baseSpAtk":110,"baseSpDef":130,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":133,"passos":1,"bases":{"hp":55,"atk":55,"def":50,"spAtk":45,"spDef":65,"speed":55}}]},"701":{"id":701,"nome":"Hawlucha","tipos":["FIGHTING","FLYING"],"baseHp":78,"baseAtk":92,"baseDef":75,"baseSpAtk":74,"baseSpDef":63,"baseSpeed":118,"evolvesToId":0,"ancestrais":[]},"702":{"id":702,"nome":"Dedenne","tipos":["ELECTRIC","FAIRY"],"baseHp":67,"baseAtk":58,"baseDef":57,"baseSpAtk":81,"baseSpDef":67,"baseSpeed":101,"evolvesToId":0,"ancestrais":[]},"703":{"id":703,"nome":"Carbink","tipos":["ROCK","FAIRY"],"baseHp":50,"baseAtk":50,"baseDef":150,"baseSpAtk":50,"baseSpDef":150,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"704":{"id":704,"nome":"Goomy","tipos":["DRAGON"],"baseHp":45,"baseAtk":50,"baseDef":35,"baseSpAtk":55,"baseSpDef":75,"baseSpeed":40,"evolvesToId":705,"ancestrais":[]},"705":{"id":705,"nome":"Sliggoo","tipos":["DRAGON"],"baseHp":68,"baseAtk":75,"baseDef":53,"baseSpAtk":83,"baseSpDef":113,"baseSpeed":60,"evolvesToId":706,"ancestrais":[{"id":704,"passos":1,"bases":{"hp":45,"atk":50,"def":35,"spAtk":55,"spDef":75,"speed":40}}]},"706":{"id":706,"nome":"Goodra","tipos":["DRAGON"],"baseHp":90,"baseAtk":100,"baseDef":70,"baseSpAtk":110,"baseSpDef":150,"baseSpeed":80,"evolvesToId":0,"ancestrais":[{"id":705,"passos":1,"bases":{"hp":68,"atk":75,"def":53,"spAtk":83,"spDef":113,"speed":60}},{"id":704,"passos":2,"bases":{"hp":45,"atk":50,"def":35,"spAtk":55,"spDef":75,"speed":40}}]},"707":{"id":707,"nome":"Klefki","tipos":["STEEL","FAIRY"],"baseHp":57,"baseAtk":80,"baseDef":91,"baseSpAtk":80,"baseSpDef":87,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"708":{"id":708,"nome":"Phantump","tipos":["GHOST","GRASS"],"baseHp":43,"baseAtk":70,"baseDef":48,"baseSpAtk":50,"baseSpDef":60,"baseSpeed":38,"evolvesToId":709,"ancestrais":[]},"709":{"id":709,"nome":"Trevenant","tipos":["GHOST","GRASS"],"baseHp":85,"baseAtk":110,"baseDef":76,"baseSpAtk":65,"baseSpDef":82,"baseSpeed":56,"evolvesToId":0,"ancestrais":[{"id":708,"passos":1,"bases":{"hp":43,"atk":70,"def":48,"spAtk":50,"spDef":60,"speed":38}}]},"710":{"id":710,"nome":"Pumpkaboo","tipos":["GHOST","GRASS"],"baseHp":49,"baseAtk":66,"baseDef":70,"baseSpAtk":44,"baseSpDef":55,"baseSpeed":51,"evolvesToId":711,"ancestrais":[]},"711":{"id":711,"nome":"Gourgeist","tipos":["GHOST","GRASS"],"baseHp":65,"baseAtk":90,"baseDef":122,"baseSpAtk":58,"baseSpDef":75,"baseSpeed":84,"evolvesToId":0,"ancestrais":[{"id":710,"passos":1,"bases":{"hp":49,"atk":66,"def":70,"spAtk":44,"spDef":55,"speed":51}}]},"712":{"id":712,"nome":"Bergmite","tipos":["ICE"],"baseHp":55,"baseAtk":69,"baseDef":85,"baseSpAtk":32,"baseSpDef":35,"baseSpeed":28,"evolvesToId":713,"ancestrais":[]},"713":{"id":713,"nome":"Avalugg","tipos":["ICE"],"baseHp":95,"baseAtk":117,"baseDef":184,"baseSpAtk":44,"baseSpDef":46,"baseSpeed":28,"evolvesToId":0,"ancestrais":[{"id":712,"passos":1,"bases":{"hp":55,"atk":69,"def":85,"spAtk":32,"spDef":35,"speed":28}}]},"714":{"id":714,"nome":"Noibat","tipos":["FLYING","DRAGON"],"baseHp":40,"baseAtk":30,"baseDef":35,"baseSpAtk":45,"baseSpDef":40,"baseSpeed":55,"evolvesToId":715,"ancestrais":[]},"715":{"id":715,"nome":"Noivern","tipos":["FLYING","DRAGON"],"baseHp":85,"baseAtk":70,"baseDef":80,"baseSpAtk":97,"baseSpDef":80,"baseSpeed":123,"evolvesToId":0,"ancestrais":[{"id":714,"passos":1,"bases":{"hp":40,"atk":30,"def":35,"spAtk":45,"spDef":40,"speed":55}}]},"716":{"id":716,"nome":"Xerneas","tipos":["FAIRY"],"baseHp":126,"baseAtk":131,"baseDef":95,"baseSpAtk":131,"baseSpDef":98,"baseSpeed":99,"evolvesToId":0,"ancestrais":[]},"717":{"id":717,"nome":"Yveltal","tipos":["DARK","FLYING"],"baseHp":126,"baseAtk":131,"baseDef":95,"baseSpAtk":131,"baseSpDef":98,"baseSpeed":99,"evolvesToId":0,"ancestrais":[]},"718":{"id":718,"nome":"Zygarde","tipos":["DRAGON","GROUND"],"baseHp":108,"baseAtk":100,"baseDef":121,"baseSpAtk":81,"baseSpDef":95,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"719":{"id":719,"nome":"Diancie","tipos":["ROCK","FAIRY"],"baseHp":50,"baseAtk":100,"baseDef":150,"baseSpAtk":100,"baseSpDef":150,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"720":{"id":720,"nome":"Hoopa","tipos":["PSYCHIC","GHOST"],"baseHp":80,"baseAtk":110,"baseDef":60,"baseSpAtk":150,"baseSpDef":130,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"721":{"id":721,"nome":"Volcanion","tipos":["FIRE","WATER"],"baseHp":80,"baseAtk":110,"baseDef":120,"baseSpAtk":130,"baseSpDef":90,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"722":{"id":722,"nome":"Rowlet","tipos":["GRASS","FLYING"],"baseHp":68,"baseAtk":55,"baseDef":55,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":42,"evolvesToId":723,"ancestrais":[]},"723":{"id":723,"nome":"Dartrix","tipos":["GRASS","FLYING"],"baseHp":78,"baseAtk":75,"baseDef":75,"baseSpAtk":70,"baseSpDef":70,"baseSpeed":52,"evolvesToId":724,"ancestrais":[{"id":722,"passos":1,"bases":{"hp":68,"atk":55,"def":55,"spAtk":50,"spDef":50,"speed":42}}]},"724":{"id":724,"nome":"Decidueye","tipos":["GRASS","GHOST"],"baseHp":78,"baseAtk":107,"baseDef":75,"baseSpAtk":100,"baseSpDef":100,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":723,"passos":1,"bases":{"hp":78,"atk":75,"def":75,"spAtk":70,"spDef":70,"speed":52}},{"id":722,"passos":2,"bases":{"hp":68,"atk":55,"def":55,"spAtk":50,"spDef":50,"speed":42}}]},"725":{"id":725,"nome":"Litten","tipos":["FIRE"],"baseHp":45,"baseAtk":65,"baseDef":40,"baseSpAtk":60,"baseSpDef":40,"baseSpeed":70,"evolvesToId":726,"ancestrais":[]},"726":{"id":726,"nome":"Torracat","tipos":["FIRE"],"baseHp":65,"baseAtk":85,"baseDef":50,"baseSpAtk":80,"baseSpDef":50,"baseSpeed":90,"evolvesToId":727,"ancestrais":[{"id":725,"passos":1,"bases":{"hp":45,"atk":65,"def":40,"spAtk":60,"spDef":40,"speed":70}}]},"727":{"id":727,"nome":"Incineroar","tipos":["FIRE","DARK"],"baseHp":95,"baseAtk":115,"baseDef":90,"baseSpAtk":80,"baseSpDef":90,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":726,"passos":1,"bases":{"hp":65,"atk":85,"def":50,"spAtk":80,"spDef":50,"speed":90}},{"id":725,"passos":2,"bases":{"hp":45,"atk":65,"def":40,"spAtk":60,"spDef":40,"speed":70}}]},"728":{"id":728,"nome":"Popplio","tipos":["WATER"],"baseHp":50,"baseAtk":54,"baseDef":54,"baseSpAtk":66,"baseSpDef":56,"baseSpeed":40,"evolvesToId":729,"ancestrais":[]},"729":{"id":729,"nome":"Brionne","tipos":["WATER"],"baseHp":60,"baseAtk":69,"baseDef":69,"baseSpAtk":91,"baseSpDef":81,"baseSpeed":50,"evolvesToId":730,"ancestrais":[{"id":728,"passos":1,"bases":{"hp":50,"atk":54,"def":54,"spAtk":66,"spDef":56,"speed":40}}]},"730":{"id":730,"nome":"Primarina","tipos":["WATER","FAIRY"],"baseHp":80,"baseAtk":74,"baseDef":74,"baseSpAtk":126,"baseSpDef":116,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":729,"passos":1,"bases":{"hp":60,"atk":69,"def":69,"spAtk":91,"spDef":81,"speed":50}},{"id":728,"passos":2,"bases":{"hp":50,"atk":54,"def":54,"spAtk":66,"spDef":56,"speed":40}}]},"731":{"id":731,"nome":"Pikipek","tipos":["NORMAL","FLYING"],"baseHp":35,"baseAtk":75,"baseDef":30,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":65,"evolvesToId":732,"ancestrais":[]},"732":{"id":732,"nome":"Trumbeak","tipos":["NORMAL","FLYING"],"baseHp":55,"baseAtk":85,"baseDef":50,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":75,"evolvesToId":733,"ancestrais":[{"id":731,"passos":1,"bases":{"hp":35,"atk":75,"def":30,"spAtk":30,"spDef":30,"speed":65}}]},"733":{"id":733,"nome":"Toucannon","tipos":["NORMAL","FLYING"],"baseHp":80,"baseAtk":120,"baseDef":75,"baseSpAtk":75,"baseSpDef":75,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":732,"passos":1,"bases":{"hp":55,"atk":85,"def":50,"spAtk":40,"spDef":50,"speed":75}},{"id":731,"passos":2,"bases":{"hp":35,"atk":75,"def":30,"spAtk":30,"spDef":30,"speed":65}}]},"734":{"id":734,"nome":"Yungoos","tipos":["NORMAL"],"baseHp":48,"baseAtk":70,"baseDef":30,"baseSpAtk":30,"baseSpDef":30,"baseSpeed":45,"evolvesToId":735,"ancestrais":[]},"735":{"id":735,"nome":"Gumshoos","tipos":["NORMAL"],"baseHp":88,"baseAtk":110,"baseDef":60,"baseSpAtk":55,"baseSpDef":60,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":734,"passos":1,"bases":{"hp":48,"atk":70,"def":30,"spAtk":30,"spDef":30,"speed":45}}]},"736":{"id":736,"nome":"Grubbin","tipos":["BUG"],"baseHp":47,"baseAtk":62,"baseDef":45,"baseSpAtk":55,"baseSpDef":45,"baseSpeed":46,"evolvesToId":737,"ancestrais":[]},"737":{"id":737,"nome":"Charjabug","tipos":["BUG","ELECTRIC"],"baseHp":57,"baseAtk":82,"baseDef":95,"baseSpAtk":55,"baseSpDef":75,"baseSpeed":36,"evolvesToId":738,"ancestrais":[{"id":736,"passos":1,"bases":{"hp":47,"atk":62,"def":45,"spAtk":55,"spDef":45,"speed":46}}]},"738":{"id":738,"nome":"Vikavolt","tipos":["BUG","ELECTRIC"],"baseHp":77,"baseAtk":70,"baseDef":90,"baseSpAtk":145,"baseSpDef":75,"baseSpeed":43,"evolvesToId":0,"ancestrais":[{"id":737,"passos":1,"bases":{"hp":57,"atk":82,"def":95,"spAtk":55,"spDef":75,"speed":36}},{"id":736,"passos":2,"bases":{"hp":47,"atk":62,"def":45,"spAtk":55,"spDef":45,"speed":46}}]},"739":{"id":739,"nome":"Crabrawler","tipos":["FIGHTING"],"baseHp":47,"baseAtk":82,"baseDef":57,"baseSpAtk":42,"baseSpDef":47,"baseSpeed":63,"evolvesToId":740,"ancestrais":[]},"740":{"id":740,"nome":"Crabominable","tipos":["FIGHTING","ICE"],"baseHp":97,"baseAtk":132,"baseDef":77,"baseSpAtk":62,"baseSpDef":67,"baseSpeed":43,"evolvesToId":0,"ancestrais":[{"id":739,"passos":1,"bases":{"hp":47,"atk":82,"def":57,"spAtk":42,"spDef":47,"speed":63}}]},"741":{"id":741,"nome":"Oricorio","tipos":["FIRE","FLYING"],"baseHp":75,"baseAtk":70,"baseDef":70,"baseSpAtk":98,"baseSpDef":70,"baseSpeed":93,"evolvesToId":0,"ancestrais":[]},"742":{"id":742,"nome":"Cutiefly","tipos":["BUG","FAIRY"],"baseHp":40,"baseAtk":45,"baseDef":40,"baseSpAtk":55,"baseSpDef":40,"baseSpeed":84,"evolvesToId":743,"ancestrais":[]},"743":{"id":743,"nome":"Ribombee","tipos":["BUG","FAIRY"],"baseHp":60,"baseAtk":55,"baseDef":60,"baseSpAtk":95,"baseSpDef":70,"baseSpeed":124,"evolvesToId":0,"ancestrais":[{"id":742,"passos":1,"bases":{"hp":40,"atk":45,"def":40,"spAtk":55,"spDef":40,"speed":84}}]},"744":{"id":744,"nome":"Rockruff","tipos":["ROCK"],"baseHp":45,"baseAtk":65,"baseDef":40,"baseSpAtk":30,"baseSpDef":40,"baseSpeed":60,"evolvesToId":745,"ancestrais":[]},"745":{"id":745,"nome":"Lycanroc","tipos":["ROCK"],"baseHp":75,"baseAtk":115,"baseDef":65,"baseSpAtk":55,"baseSpDef":65,"baseSpeed":112,"evolvesToId":0,"ancestrais":[{"id":744,"passos":1,"bases":{"hp":45,"atk":65,"def":40,"spAtk":30,"spDef":40,"speed":60}}]},"746":{"id":746,"nome":"Wishiwashi","tipos":["WATER"],"baseHp":45,"baseAtk":20,"baseDef":20,"baseSpAtk":25,"baseSpDef":25,"baseSpeed":40,"evolvesToId":0,"ancestrais":[]},"747":{"id":747,"nome":"Mareanie","tipos":["POISON","WATER"],"baseHp":50,"baseAtk":53,"baseDef":62,"baseSpAtk":43,"baseSpDef":52,"baseSpeed":45,"evolvesToId":748,"ancestrais":[]},"748":{"id":748,"nome":"Toxapex","tipos":["POISON","WATER"],"baseHp":50,"baseAtk":63,"baseDef":152,"baseSpAtk":53,"baseSpDef":142,"baseSpeed":35,"evolvesToId":0,"ancestrais":[{"id":747,"passos":1,"bases":{"hp":50,"atk":53,"def":62,"spAtk":43,"spDef":52,"speed":45}}]},"749":{"id":749,"nome":"Mudbray","tipos":["GROUND"],"baseHp":70,"baseAtk":100,"baseDef":70,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":45,"evolvesToId":750,"ancestrais":[]},"750":{"id":750,"nome":"Mudsdale","tipos":["GROUND"],"baseHp":100,"baseAtk":125,"baseDef":100,"baseSpAtk":55,"baseSpDef":85,"baseSpeed":35,"evolvesToId":0,"ancestrais":[{"id":749,"passos":1,"bases":{"hp":70,"atk":100,"def":70,"spAtk":45,"spDef":55,"speed":45}}]},"751":{"id":751,"nome":"Dewpider","tipos":["WATER","BUG"],"baseHp":38,"baseAtk":40,"baseDef":52,"baseSpAtk":40,"baseSpDef":72,"baseSpeed":27,"evolvesToId":752,"ancestrais":[]},"752":{"id":752,"nome":"Araquanid","tipos":["WATER","BUG"],"baseHp":68,"baseAtk":70,"baseDef":92,"baseSpAtk":50,"baseSpDef":132,"baseSpeed":42,"evolvesToId":0,"ancestrais":[{"id":751,"passos":1,"bases":{"hp":38,"atk":40,"def":52,"spAtk":40,"spDef":72,"speed":27}}]},"753":{"id":753,"nome":"Fomantis","tipos":["GRASS"],"baseHp":40,"baseAtk":55,"baseDef":35,"baseSpAtk":50,"baseSpDef":35,"baseSpeed":35,"evolvesToId":754,"ancestrais":[]},"754":{"id":754,"nome":"Lurantis","tipos":["GRASS"],"baseHp":70,"baseAtk":105,"baseDef":90,"baseSpAtk":80,"baseSpDef":90,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":753,"passos":1,"bases":{"hp":40,"atk":55,"def":35,"spAtk":50,"spDef":35,"speed":35}}]},"755":{"id":755,"nome":"Morelull","tipos":["GRASS","FAIRY"],"baseHp":40,"baseAtk":35,"baseDef":55,"baseSpAtk":65,"baseSpDef":75,"baseSpeed":15,"evolvesToId":756,"ancestrais":[]},"756":{"id":756,"nome":"Shiinotic","tipos":["GRASS","FAIRY"],"baseHp":60,"baseAtk":45,"baseDef":80,"baseSpAtk":90,"baseSpDef":100,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":755,"passos":1,"bases":{"hp":40,"atk":35,"def":55,"spAtk":65,"spDef":75,"speed":15}}]},"757":{"id":757,"nome":"Salandit","tipos":["POISON","FIRE"],"baseHp":48,"baseAtk":44,"baseDef":40,"baseSpAtk":71,"baseSpDef":40,"baseSpeed":77,"evolvesToId":758,"ancestrais":[]},"758":{"id":758,"nome":"Salazzle","tipos":["POISON","FIRE"],"baseHp":68,"baseAtk":64,"baseDef":60,"baseSpAtk":111,"baseSpDef":60,"baseSpeed":117,"evolvesToId":0,"ancestrais":[{"id":757,"passos":1,"bases":{"hp":48,"atk":44,"def":40,"spAtk":71,"spDef":40,"speed":77}}]},"759":{"id":759,"nome":"Stufful","tipos":["NORMAL","FIGHTING"],"baseHp":70,"baseAtk":75,"baseDef":50,"baseSpAtk":45,"baseSpDef":50,"baseSpeed":50,"evolvesToId":760,"ancestrais":[]},"760":{"id":760,"nome":"Bewear","tipos":["NORMAL","FIGHTING"],"baseHp":120,"baseAtk":125,"baseDef":80,"baseSpAtk":55,"baseSpDef":60,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":759,"passos":1,"bases":{"hp":70,"atk":75,"def":50,"spAtk":45,"spDef":50,"speed":50}}]},"761":{"id":761,"nome":"Bounsweet","tipos":["GRASS"],"baseHp":42,"baseAtk":30,"baseDef":38,"baseSpAtk":30,"baseSpDef":38,"baseSpeed":32,"evolvesToId":762,"ancestrais":[]},"762":{"id":762,"nome":"Steenee","tipos":["GRASS"],"baseHp":52,"baseAtk":40,"baseDef":48,"baseSpAtk":40,"baseSpDef":48,"baseSpeed":62,"evolvesToId":763,"ancestrais":[{"id":761,"passos":1,"bases":{"hp":42,"atk":30,"def":38,"spAtk":30,"spDef":38,"speed":32}}]},"763":{"id":763,"nome":"Tsareena","tipos":["GRASS"],"baseHp":72,"baseAtk":120,"baseDef":98,"baseSpAtk":50,"baseSpDef":98,"baseSpeed":72,"evolvesToId":0,"ancestrais":[{"id":762,"passos":1,"bases":{"hp":52,"atk":40,"def":48,"spAtk":40,"spDef":48,"speed":62}},{"id":761,"passos":2,"bases":{"hp":42,"atk":30,"def":38,"spAtk":30,"spDef":38,"speed":32}}]},"764":{"id":764,"nome":"Comfey","tipos":["FAIRY"],"baseHp":51,"baseAtk":52,"baseDef":90,"baseSpAtk":82,"baseSpDef":110,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"765":{"id":765,"nome":"Oranguru","tipos":["NORMAL","PSYCHIC"],"baseHp":90,"baseAtk":60,"baseDef":80,"baseSpAtk":90,"baseSpDef":110,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"766":{"id":766,"nome":"Passimian","tipos":["FIGHTING"],"baseHp":100,"baseAtk":120,"baseDef":90,"baseSpAtk":40,"baseSpDef":60,"baseSpeed":80,"evolvesToId":0,"ancestrais":[]},"767":{"id":767,"nome":"Wimpod","tipos":["BUG","WATER"],"baseHp":25,"baseAtk":35,"baseDef":40,"baseSpAtk":20,"baseSpDef":30,"baseSpeed":80,"evolvesToId":768,"ancestrais":[]},"768":{"id":768,"nome":"Golisopod","tipos":["BUG","WATER"],"baseHp":75,"baseAtk":125,"baseDef":140,"baseSpAtk":60,"baseSpDef":90,"baseSpeed":40,"evolvesToId":0,"ancestrais":[{"id":767,"passos":1,"bases":{"hp":25,"atk":35,"def":40,"spAtk":20,"spDef":30,"speed":80}}]},"769":{"id":769,"nome":"Sandygast","tipos":["GHOST","GROUND"],"baseHp":55,"baseAtk":55,"baseDef":80,"baseSpAtk":70,"baseSpDef":45,"baseSpeed":15,"evolvesToId":770,"ancestrais":[]},"770":{"id":770,"nome":"Palossand","tipos":["GHOST","GROUND"],"baseHp":85,"baseAtk":75,"baseDef":110,"baseSpAtk":100,"baseSpDef":75,"baseSpeed":35,"evolvesToId":0,"ancestrais":[{"id":769,"passos":1,"bases":{"hp":55,"atk":55,"def":80,"spAtk":70,"spDef":45,"speed":15}}]},"771":{"id":771,"nome":"Pyukumuku","tipos":["WATER"],"baseHp":55,"baseAtk":60,"baseDef":130,"baseSpAtk":30,"baseSpDef":130,"baseSpeed":5,"evolvesToId":0,"ancestrais":[]},"772":{"id":772,"nome":"Type: Null","tipos":["NORMAL"],"baseHp":95,"baseAtk":95,"baseDef":95,"baseSpAtk":95,"baseSpDef":95,"baseSpeed":59,"evolvesToId":773,"ancestrais":[]},"773":{"id":773,"nome":"Silvally","tipos":["NORMAL"],"baseHp":95,"baseAtk":95,"baseDef":95,"baseSpAtk":95,"baseSpDef":95,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":772,"passos":1,"bases":{"hp":95,"atk":95,"def":95,"spAtk":95,"spDef":95,"speed":59}}]},"774":{"id":774,"nome":"Minior","tipos":["ROCK","FLYING"],"baseHp":60,"baseAtk":60,"baseDef":100,"baseSpAtk":60,"baseSpDef":100,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"775":{"id":775,"nome":"Komala","tipos":["NORMAL"],"baseHp":65,"baseAtk":115,"baseDef":65,"baseSpAtk":75,"baseSpDef":95,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"776":{"id":776,"nome":"Turtonator","tipos":["FIRE","DRAGON"],"baseHp":60,"baseAtk":78,"baseDef":135,"baseSpAtk":91,"baseSpDef":85,"baseSpeed":36,"evolvesToId":0,"ancestrais":[]},"777":{"id":777,"nome":"Togedemaru","tipos":["ELECTRIC","STEEL"],"baseHp":65,"baseAtk":98,"baseDef":63,"baseSpAtk":40,"baseSpDef":73,"baseSpeed":96,"evolvesToId":0,"ancestrais":[]},"778":{"id":778,"nome":"Mimikyu","tipos":["GHOST","FAIRY"],"baseHp":55,"baseAtk":90,"baseDef":80,"baseSpAtk":50,"baseSpDef":105,"baseSpeed":96,"evolvesToId":0,"ancestrais":[]},"779":{"id":779,"nome":"Bruxish","tipos":["WATER","PSYCHIC"],"baseHp":68,"baseAtk":105,"baseDef":70,"baseSpAtk":70,"baseSpDef":70,"baseSpeed":92,"evolvesToId":0,"ancestrais":[]},"780":{"id":780,"nome":"Drampa","tipos":["NORMAL","DRAGON"],"baseHp":78,"baseAtk":60,"baseDef":85,"baseSpAtk":135,"baseSpDef":91,"baseSpeed":36,"evolvesToId":0,"ancestrais":[]},"781":{"id":781,"nome":"Dhelmise","tipos":["GHOST","GRASS"],"baseHp":70,"baseAtk":131,"baseDef":100,"baseSpAtk":86,"baseSpDef":90,"baseSpeed":40,"evolvesToId":0,"ancestrais":[]},"782":{"id":782,"nome":"Jangmo-o","tipos":["DRAGON"],"baseHp":45,"baseAtk":55,"baseDef":65,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":45,"evolvesToId":783,"ancestrais":[]},"783":{"id":783,"nome":"Hakamo-o","tipos":["DRAGON","FIGHTING"],"baseHp":55,"baseAtk":75,"baseDef":90,"baseSpAtk":65,"baseSpDef":70,"baseSpeed":65,"evolvesToId":784,"ancestrais":[{"id":782,"passos":1,"bases":{"hp":45,"atk":55,"def":65,"spAtk":45,"spDef":45,"speed":45}}]},"784":{"id":784,"nome":"Kommo-o","tipos":["DRAGON","FIGHTING"],"baseHp":75,"baseAtk":110,"baseDef":125,"baseSpAtk":100,"baseSpDef":105,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":783,"passos":1,"bases":{"hp":55,"atk":75,"def":90,"spAtk":65,"spDef":70,"speed":65}},{"id":782,"passos":2,"bases":{"hp":45,"atk":55,"def":65,"spAtk":45,"spDef":45,"speed":45}}]},"785":{"id":785,"nome":"Tapu Koko","tipos":["ELECTRIC","FAIRY"],"baseHp":70,"baseAtk":115,"baseDef":85,"baseSpAtk":95,"baseSpDef":75,"baseSpeed":130,"evolvesToId":0,"ancestrais":[]},"786":{"id":786,"nome":"Tapu Lele","tipos":["PSYCHIC","FAIRY"],"baseHp":70,"baseAtk":85,"baseDef":75,"baseSpAtk":130,"baseSpDef":115,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"787":{"id":787,"nome":"Tapu Bulu","tipos":["GRASS","FAIRY"],"baseHp":70,"baseAtk":130,"baseDef":115,"baseSpAtk":85,"baseSpDef":95,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"788":{"id":788,"nome":"Tapu Fini","tipos":["WATER","FAIRY"],"baseHp":70,"baseAtk":75,"baseDef":115,"baseSpAtk":95,"baseSpDef":130,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"789":{"id":789,"nome":"Cosmog","tipos":["PSYCHIC"],"baseHp":43,"baseAtk":29,"baseDef":31,"baseSpAtk":29,"baseSpDef":31,"baseSpeed":37,"evolvesToId":790,"ancestrais":[]},"790":{"id":790,"nome":"Cosmoem","tipos":["PSYCHIC"],"baseHp":43,"baseAtk":29,"baseDef":131,"baseSpAtk":29,"baseSpDef":131,"baseSpeed":37,"evolvesToId":791,"ancestrais":[{"id":789,"passos":1,"bases":{"hp":43,"atk":29,"def":31,"spAtk":29,"spDef":31,"speed":37}}]},"791":{"id":791,"nome":"Solgaleo","tipos":["PSYCHIC","STEEL"],"baseHp":137,"baseAtk":137,"baseDef":107,"baseSpAtk":113,"baseSpDef":89,"baseSpeed":97,"evolvesToId":0,"ancestrais":[{"id":790,"passos":1,"bases":{"hp":43,"atk":29,"def":131,"spAtk":29,"spDef":131,"speed":37}},{"id":789,"passos":2,"bases":{"hp":43,"atk":29,"def":31,"spAtk":29,"spDef":31,"speed":37}}]},"792":{"id":792,"nome":"Lunala","tipos":["PSYCHIC","GHOST"],"baseHp":137,"baseAtk":113,"baseDef":89,"baseSpAtk":137,"baseSpDef":107,"baseSpeed":97,"evolvesToId":0,"ancestrais":[{"id":790,"passos":1,"bases":{"hp":43,"atk":29,"def":131,"spAtk":29,"spDef":131,"speed":37}},{"id":789,"passos":2,"bases":{"hp":43,"atk":29,"def":31,"spAtk":29,"spDef":31,"speed":37}}]},"793":{"id":793,"nome":"Nihilego","tipos":["ROCK","POISON"],"baseHp":109,"baseAtk":53,"baseDef":47,"baseSpAtk":127,"baseSpDef":131,"baseSpeed":103,"evolvesToId":0,"ancestrais":[]},"794":{"id":794,"nome":"Buzzwole","tipos":["BUG","FIGHTING"],"baseHp":107,"baseAtk":139,"baseDef":139,"baseSpAtk":53,"baseSpDef":53,"baseSpeed":79,"evolvesToId":0,"ancestrais":[]},"795":{"id":795,"nome":"Pheromosa","tipos":["BUG","FIGHTING"],"baseHp":71,"baseAtk":137,"baseDef":37,"baseSpAtk":137,"baseSpDef":37,"baseSpeed":151,"evolvesToId":0,"ancestrais":[]},"796":{"id":796,"nome":"Xurkitree","tipos":["ELECTRIC"],"baseHp":83,"baseAtk":89,"baseDef":71,"baseSpAtk":173,"baseSpDef":71,"baseSpeed":83,"evolvesToId":0,"ancestrais":[]},"797":{"id":797,"nome":"Celesteela","tipos":["STEEL","FLYING"],"baseHp":97,"baseAtk":101,"baseDef":103,"baseSpAtk":107,"baseSpDef":101,"baseSpeed":61,"evolvesToId":0,"ancestrais":[]},"798":{"id":798,"nome":"Kartana","tipos":["GRASS","STEEL"],"baseHp":59,"baseAtk":181,"baseDef":131,"baseSpAtk":59,"baseSpDef":31,"baseSpeed":109,"evolvesToId":0,"ancestrais":[]},"799":{"id":799,"nome":"Guzzlord","tipos":["DARK","DRAGON"],"baseHp":223,"baseAtk":101,"baseDef":53,"baseSpAtk":97,"baseSpDef":53,"baseSpeed":43,"evolvesToId":0,"ancestrais":[]},"800":{"id":800,"nome":"Necrozma","tipos":["PSYCHIC"],"baseHp":97,"baseAtk":107,"baseDef":101,"baseSpAtk":127,"baseSpDef":89,"baseSpeed":79,"evolvesToId":0,"ancestrais":[]},"801":{"id":801,"nome":"Magearna","tipos":["STEEL","FAIRY"],"baseHp":80,"baseAtk":95,"baseDef":115,"baseSpAtk":130,"baseSpDef":115,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"802":{"id":802,"nome":"Marshadow","tipos":["FIGHTING","GHOST"],"baseHp":90,"baseAtk":125,"baseDef":80,"baseSpAtk":90,"baseSpDef":90,"baseSpeed":125,"evolvesToId":0,"ancestrais":[]},"803":{"id":803,"nome":"Poipole","tipos":["POISON"],"baseHp":67,"baseAtk":73,"baseDef":67,"baseSpAtk":73,"baseSpDef":67,"baseSpeed":73,"evolvesToId":804,"ancestrais":[]},"804":{"id":804,"nome":"Naganadel","tipos":["POISON","DRAGON"],"baseHp":73,"baseAtk":73,"baseDef":73,"baseSpAtk":127,"baseSpDef":73,"baseSpeed":121,"evolvesToId":0,"ancestrais":[{"id":803,"passos":1,"bases":{"hp":67,"atk":73,"def":67,"spAtk":73,"spDef":67,"speed":73}}]},"805":{"id":805,"nome":"Stakataka","tipos":["ROCK","STEEL"],"baseHp":61,"baseAtk":131,"baseDef":211,"baseSpAtk":53,"baseSpDef":101,"baseSpeed":13,"evolvesToId":0,"ancestrais":[]},"806":{"id":806,"nome":"Blacephalon","tipos":["FIRE","GHOST"],"baseHp":53,"baseAtk":127,"baseDef":53,"baseSpAtk":151,"baseSpDef":79,"baseSpeed":107,"evolvesToId":0,"ancestrais":[]},"807":{"id":807,"nome":"Zeraora","tipos":["ELECTRIC"],"baseHp":88,"baseAtk":112,"baseDef":75,"baseSpAtk":102,"baseSpDef":80,"baseSpeed":143,"evolvesToId":0,"ancestrais":[]},"808":{"id":808,"nome":"Meltan","tipos":["STEEL"],"baseHp":46,"baseAtk":65,"baseDef":65,"baseSpAtk":55,"baseSpDef":35,"baseSpeed":34,"evolvesToId":0,"ancestrais":[]},"809":{"id":809,"nome":"Melmetal","tipos":["STEEL"],"baseHp":135,"baseAtk":143,"baseDef":143,"baseSpAtk":80,"baseSpDef":65,"baseSpeed":34,"evolvesToId":0,"ancestrais":[]},"810":{"id":810,"nome":"Grookey","tipos":["GRASS"],"baseHp":50,"baseAtk":65,"baseDef":50,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":65,"evolvesToId":811,"ancestrais":[]},"811":{"id":811,"nome":"Thwackey","tipos":["GRASS"],"baseHp":70,"baseAtk":85,"baseDef":70,"baseSpAtk":55,"baseSpDef":60,"baseSpeed":80,"evolvesToId":812,"ancestrais":[{"id":810,"passos":1,"bases":{"hp":50,"atk":65,"def":50,"spAtk":40,"spDef":40,"speed":65}}]},"812":{"id":812,"nome":"Rillaboom","tipos":["GRASS"],"baseHp":100,"baseAtk":125,"baseDef":90,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":811,"passos":1,"bases":{"hp":70,"atk":85,"def":70,"spAtk":55,"spDef":60,"speed":80}},{"id":810,"passos":2,"bases":{"hp":50,"atk":65,"def":50,"spAtk":40,"spDef":40,"speed":65}}]},"813":{"id":813,"nome":"Scorbunny","tipos":["FIRE"],"baseHp":50,"baseAtk":71,"baseDef":40,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":69,"evolvesToId":814,"ancestrais":[]},"814":{"id":814,"nome":"Raboot","tipos":["FIRE"],"baseHp":65,"baseAtk":86,"baseDef":60,"baseSpAtk":55,"baseSpDef":60,"baseSpeed":94,"evolvesToId":815,"ancestrais":[{"id":813,"passos":1,"bases":{"hp":50,"atk":71,"def":40,"spAtk":40,"spDef":40,"speed":69}}]},"815":{"id":815,"nome":"Cinderace","tipos":["FIRE"],"baseHp":80,"baseAtk":116,"baseDef":75,"baseSpAtk":65,"baseSpDef":75,"baseSpeed":119,"evolvesToId":0,"ancestrais":[{"id":814,"passos":1,"bases":{"hp":65,"atk":86,"def":60,"spAtk":55,"spDef":60,"speed":94}},{"id":813,"passos":2,"bases":{"hp":50,"atk":71,"def":40,"spAtk":40,"spDef":40,"speed":69}}]},"816":{"id":816,"nome":"Sobble","tipos":["WATER"],"baseHp":50,"baseAtk":40,"baseDef":40,"baseSpAtk":70,"baseSpDef":40,"baseSpeed":70,"evolvesToId":817,"ancestrais":[]},"817":{"id":817,"nome":"Drizzile","tipos":["WATER"],"baseHp":65,"baseAtk":60,"baseDef":55,"baseSpAtk":95,"baseSpDef":55,"baseSpeed":90,"evolvesToId":818,"ancestrais":[{"id":816,"passos":1,"bases":{"hp":50,"atk":40,"def":40,"spAtk":70,"spDef":40,"speed":70}}]},"818":{"id":818,"nome":"Inteleon","tipos":["WATER"],"baseHp":70,"baseAtk":85,"baseDef":65,"baseSpAtk":125,"baseSpDef":65,"baseSpeed":120,"evolvesToId":0,"ancestrais":[{"id":817,"passos":1,"bases":{"hp":65,"atk":60,"def":55,"spAtk":95,"spDef":55,"speed":90}},{"id":816,"passos":2,"bases":{"hp":50,"atk":40,"def":40,"spAtk":70,"spDef":40,"speed":70}}]},"819":{"id":819,"nome":"Skwovet","tipos":["NORMAL"],"baseHp":70,"baseAtk":55,"baseDef":55,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":25,"evolvesToId":820,"ancestrais":[]},"820":{"id":820,"nome":"Greedent","tipos":["NORMAL"],"baseHp":120,"baseAtk":95,"baseDef":95,"baseSpAtk":55,"baseSpDef":75,"baseSpeed":20,"evolvesToId":0,"ancestrais":[{"id":819,"passos":1,"bases":{"hp":70,"atk":55,"def":55,"spAtk":35,"spDef":35,"speed":25}}]},"821":{"id":821,"nome":"Rookidee","tipos":["FLYING"],"baseHp":38,"baseAtk":47,"baseDef":35,"baseSpAtk":33,"baseSpDef":35,"baseSpeed":57,"evolvesToId":822,"ancestrais":[]},"822":{"id":822,"nome":"Corvisquire","tipos":["FLYING"],"baseHp":68,"baseAtk":67,"baseDef":55,"baseSpAtk":43,"baseSpDef":55,"baseSpeed":77,"evolvesToId":823,"ancestrais":[{"id":821,"passos":1,"bases":{"hp":38,"atk":47,"def":35,"spAtk":33,"spDef":35,"speed":57}}]},"823":{"id":823,"nome":"Corviknight","tipos":["FLYING","STEEL"],"baseHp":98,"baseAtk":87,"baseDef":105,"baseSpAtk":53,"baseSpDef":85,"baseSpeed":67,"evolvesToId":0,"ancestrais":[{"id":822,"passos":1,"bases":{"hp":68,"atk":67,"def":55,"spAtk":43,"spDef":55,"speed":77}},{"id":821,"passos":2,"bases":{"hp":38,"atk":47,"def":35,"spAtk":33,"spDef":35,"speed":57}}]},"824":{"id":824,"nome":"Blipbug","tipos":["BUG"],"baseHp":25,"baseAtk":20,"baseDef":20,"baseSpAtk":25,"baseSpDef":45,"baseSpeed":45,"evolvesToId":825,"ancestrais":[]},"825":{"id":825,"nome":"Dottler","tipos":["BUG","PSYCHIC"],"baseHp":50,"baseAtk":35,"baseDef":80,"baseSpAtk":50,"baseSpDef":90,"baseSpeed":30,"evolvesToId":826,"ancestrais":[{"id":824,"passos":1,"bases":{"hp":25,"atk":20,"def":20,"spAtk":25,"spDef":45,"speed":45}}]},"826":{"id":826,"nome":"Orbeetle","tipos":["BUG","PSYCHIC"],"baseHp":60,"baseAtk":45,"baseDef":110,"baseSpAtk":80,"baseSpDef":120,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":825,"passos":1,"bases":{"hp":50,"atk":35,"def":80,"spAtk":50,"spDef":90,"speed":30}},{"id":824,"passos":2,"bases":{"hp":25,"atk":20,"def":20,"spAtk":25,"spDef":45,"speed":45}}]},"827":{"id":827,"nome":"Nickit","tipos":["DARK"],"baseHp":40,"baseAtk":28,"baseDef":28,"baseSpAtk":47,"baseSpDef":52,"baseSpeed":50,"evolvesToId":828,"ancestrais":[]},"828":{"id":828,"nome":"Thievul","tipos":["DARK"],"baseHp":70,"baseAtk":58,"baseDef":58,"baseSpAtk":87,"baseSpDef":92,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":827,"passos":1,"bases":{"hp":40,"atk":28,"def":28,"spAtk":47,"spDef":52,"speed":50}}]},"829":{"id":829,"nome":"Gossifleur","tipos":["GRASS"],"baseHp":40,"baseAtk":40,"baseDef":60,"baseSpAtk":40,"baseSpDef":60,"baseSpeed":10,"evolvesToId":830,"ancestrais":[]},"830":{"id":830,"nome":"Eldegoss","tipos":["GRASS"],"baseHp":60,"baseAtk":50,"baseDef":90,"baseSpAtk":80,"baseSpDef":120,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":829,"passos":1,"bases":{"hp":40,"atk":40,"def":60,"spAtk":40,"spDef":60,"speed":10}}]},"831":{"id":831,"nome":"Wooloo","tipos":["NORMAL"],"baseHp":42,"baseAtk":40,"baseDef":55,"baseSpAtk":40,"baseSpDef":45,"baseSpeed":48,"evolvesToId":832,"ancestrais":[]},"832":{"id":832,"nome":"Dubwool","tipos":["NORMAL"],"baseHp":72,"baseAtk":80,"baseDef":100,"baseSpAtk":60,"baseSpDef":90,"baseSpeed":88,"evolvesToId":0,"ancestrais":[{"id":831,"passos":1,"bases":{"hp":42,"atk":40,"def":55,"spAtk":40,"spDef":45,"speed":48}}]},"833":{"id":833,"nome":"Chewtle","tipos":["WATER"],"baseHp":50,"baseAtk":64,"baseDef":50,"baseSpAtk":38,"baseSpDef":38,"baseSpeed":44,"evolvesToId":834,"ancestrais":[]},"834":{"id":834,"nome":"Drednaw","tipos":["WATER","ROCK"],"baseHp":90,"baseAtk":115,"baseDef":90,"baseSpAtk":48,"baseSpDef":68,"baseSpeed":74,"evolvesToId":0,"ancestrais":[{"id":833,"passos":1,"bases":{"hp":50,"atk":64,"def":50,"spAtk":38,"spDef":38,"speed":44}}]},"835":{"id":835,"nome":"Yamper","tipos":["ELECTRIC"],"baseHp":59,"baseAtk":45,"baseDef":50,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":26,"evolvesToId":836,"ancestrais":[]},"836":{"id":836,"nome":"Boltund","tipos":["ELECTRIC"],"baseHp":69,"baseAtk":90,"baseDef":60,"baseSpAtk":90,"baseSpDef":60,"baseSpeed":121,"evolvesToId":0,"ancestrais":[{"id":835,"passos":1,"bases":{"hp":59,"atk":45,"def":50,"spAtk":40,"spDef":50,"speed":26}}]},"837":{"id":837,"nome":"Rolycoly","tipos":["ROCK"],"baseHp":30,"baseAtk":40,"baseDef":50,"baseSpAtk":40,"baseSpDef":50,"baseSpeed":30,"evolvesToId":838,"ancestrais":[]},"838":{"id":838,"nome":"Carkol","tipos":["ROCK","FIRE"],"baseHp":80,"baseAtk":60,"baseDef":90,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":50,"evolvesToId":839,"ancestrais":[{"id":837,"passos":1,"bases":{"hp":30,"atk":40,"def":50,"spAtk":40,"spDef":50,"speed":30}}]},"839":{"id":839,"nome":"Coalossal","tipos":["ROCK","FIRE"],"baseHp":110,"baseAtk":80,"baseDef":120,"baseSpAtk":80,"baseSpDef":90,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":838,"passos":1,"bases":{"hp":80,"atk":60,"def":90,"spAtk":60,"spDef":70,"speed":50}},{"id":837,"passos":2,"bases":{"hp":30,"atk":40,"def":50,"spAtk":40,"spDef":50,"speed":30}}]},"840":{"id":840,"nome":"Applin","tipos":["GRASS","DRAGON"],"baseHp":40,"baseAtk":40,"baseDef":80,"baseSpAtk":40,"baseSpDef":40,"baseSpeed":20,"evolvesToId":841,"ancestrais":[]},"841":{"id":841,"nome":"Flapple","tipos":["GRASS","DRAGON"],"baseHp":70,"baseAtk":110,"baseDef":80,"baseSpAtk":95,"baseSpDef":60,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":840,"passos":1,"bases":{"hp":40,"atk":40,"def":80,"spAtk":40,"spDef":40,"speed":20}}]},"842":{"id":842,"nome":"Appletun","tipos":["GRASS","DRAGON"],"baseHp":110,"baseAtk":85,"baseDef":80,"baseSpAtk":100,"baseSpDef":80,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":840,"passos":1,"bases":{"hp":40,"atk":40,"def":80,"spAtk":40,"spDef":40,"speed":20}}]},"843":{"id":843,"nome":"Silicobra","tipos":["GROUND"],"baseHp":52,"baseAtk":57,"baseDef":75,"baseSpAtk":35,"baseSpDef":50,"baseSpeed":46,"evolvesToId":844,"ancestrais":[]},"844":{"id":844,"nome":"Sandaconda","tipos":["GROUND"],"baseHp":72,"baseAtk":107,"baseDef":125,"baseSpAtk":65,"baseSpDef":70,"baseSpeed":71,"evolvesToId":0,"ancestrais":[{"id":843,"passos":1,"bases":{"hp":52,"atk":57,"def":75,"spAtk":35,"spDef":50,"speed":46}}]},"845":{"id":845,"nome":"Cramorant","tipos":["FLYING","WATER"],"baseHp":70,"baseAtk":85,"baseDef":55,"baseSpAtk":85,"baseSpDef":95,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"846":{"id":846,"nome":"Arrokuda","tipos":["WATER"],"baseHp":41,"baseAtk":63,"baseDef":40,"baseSpAtk":40,"baseSpDef":30,"baseSpeed":66,"evolvesToId":847,"ancestrais":[]},"847":{"id":847,"nome":"Barraskewda","tipos":["WATER"],"baseHp":61,"baseAtk":123,"baseDef":60,"baseSpAtk":60,"baseSpDef":50,"baseSpeed":136,"evolvesToId":0,"ancestrais":[{"id":846,"passos":1,"bases":{"hp":41,"atk":63,"def":40,"spAtk":40,"spDef":30,"speed":66}}]},"848":{"id":848,"nome":"Toxel","tipos":["ELECTRIC","POISON"],"baseHp":40,"baseAtk":38,"baseDef":35,"baseSpAtk":54,"baseSpDef":35,"baseSpeed":40,"evolvesToId":849,"ancestrais":[]},"849":{"id":849,"nome":"Toxtricity","tipos":["ELECTRIC","POISON"],"baseHp":75,"baseAtk":98,"baseDef":70,"baseSpAtk":114,"baseSpDef":70,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":848,"passos":1,"bases":{"hp":40,"atk":38,"def":35,"spAtk":54,"spDef":35,"speed":40}}]},"850":{"id":850,"nome":"Sizzlipede","tipos":["FIRE","BUG"],"baseHp":50,"baseAtk":65,"baseDef":45,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":45,"evolvesToId":851,"ancestrais":[]},"851":{"id":851,"nome":"Centiskorch","tipos":["FIRE","BUG"],"baseHp":100,"baseAtk":115,"baseDef":65,"baseSpAtk":90,"baseSpDef":90,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":850,"passos":1,"bases":{"hp":50,"atk":65,"def":45,"spAtk":50,"spDef":50,"speed":45}}]},"852":{"id":852,"nome":"Clobbopus","tipos":["FIGHTING"],"baseHp":50,"baseAtk":68,"baseDef":60,"baseSpAtk":50,"baseSpDef":50,"baseSpeed":32,"evolvesToId":853,"ancestrais":[]},"853":{"id":853,"nome":"Grapploct","tipos":["FIGHTING"],"baseHp":80,"baseAtk":118,"baseDef":90,"baseSpAtk":70,"baseSpDef":80,"baseSpeed":42,"evolvesToId":0,"ancestrais":[{"id":852,"passos":1,"bases":{"hp":50,"atk":68,"def":60,"spAtk":50,"spDef":50,"speed":32}}]},"854":{"id":854,"nome":"Sinistea","tipos":["GHOST"],"baseHp":40,"baseAtk":45,"baseDef":45,"baseSpAtk":74,"baseSpDef":54,"baseSpeed":50,"evolvesToId":855,"ancestrais":[]},"855":{"id":855,"nome":"Polteageist","tipos":["GHOST"],"baseHp":60,"baseAtk":65,"baseDef":65,"baseSpAtk":134,"baseSpDef":114,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":854,"passos":1,"bases":{"hp":40,"atk":45,"def":45,"spAtk":74,"spDef":54,"speed":50}}]},"856":{"id":856,"nome":"Hatenna","tipos":["PSYCHIC"],"baseHp":42,"baseAtk":30,"baseDef":45,"baseSpAtk":56,"baseSpDef":53,"baseSpeed":39,"evolvesToId":857,"ancestrais":[]},"857":{"id":857,"nome":"Hattrem","tipos":["PSYCHIC"],"baseHp":57,"baseAtk":40,"baseDef":65,"baseSpAtk":86,"baseSpDef":73,"baseSpeed":49,"evolvesToId":858,"ancestrais":[{"id":856,"passos":1,"bases":{"hp":42,"atk":30,"def":45,"spAtk":56,"spDef":53,"speed":39}}]},"858":{"id":858,"nome":"Hatterene","tipos":["PSYCHIC","FAIRY"],"baseHp":57,"baseAtk":90,"baseDef":95,"baseSpAtk":136,"baseSpDef":103,"baseSpeed":29,"evolvesToId":0,"ancestrais":[{"id":857,"passos":1,"bases":{"hp":57,"atk":40,"def":65,"spAtk":86,"spDef":73,"speed":49}},{"id":856,"passos":2,"bases":{"hp":42,"atk":30,"def":45,"spAtk":56,"spDef":53,"speed":39}}]},"859":{"id":859,"nome":"Impidimp","tipos":["DARK","FAIRY"],"baseHp":45,"baseAtk":45,"baseDef":30,"baseSpAtk":55,"baseSpDef":40,"baseSpeed":50,"evolvesToId":860,"ancestrais":[]},"860":{"id":860,"nome":"Morgrem","tipos":["DARK","FAIRY"],"baseHp":65,"baseAtk":60,"baseDef":45,"baseSpAtk":75,"baseSpDef":55,"baseSpeed":70,"evolvesToId":861,"ancestrais":[{"id":859,"passos":1,"bases":{"hp":45,"atk":45,"def":30,"spAtk":55,"spDef":40,"speed":50}}]},"861":{"id":861,"nome":"Grimmsnarl","tipos":["DARK","FAIRY"],"baseHp":95,"baseAtk":120,"baseDef":65,"baseSpAtk":95,"baseSpDef":75,"baseSpeed":60,"evolvesToId":0,"ancestrais":[{"id":860,"passos":1,"bases":{"hp":65,"atk":60,"def":45,"spAtk":75,"spDef":55,"speed":70}},{"id":859,"passos":2,"bases":{"hp":45,"atk":45,"def":30,"spAtk":55,"spDef":40,"speed":50}}]},"862":{"id":862,"nome":"Obstagoon","tipos":["DARK","NORMAL"],"baseHp":93,"baseAtk":90,"baseDef":101,"baseSpAtk":60,"baseSpDef":81,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":264,"passos":1,"bases":{"hp":78,"atk":70,"def":61,"spAtk":50,"spDef":61,"speed":100}},{"id":263,"passos":2,"bases":{"hp":38,"atk":30,"def":41,"spAtk":30,"spDef":41,"speed":60}}]},"863":{"id":863,"nome":"Perrserker","tipos":["STEEL"],"baseHp":70,"baseAtk":110,"baseDef":100,"baseSpAtk":50,"baseSpDef":60,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"864":{"id":864,"nome":"Cursola","tipos":["GHOST"],"baseHp":60,"baseAtk":95,"baseDef":50,"baseSpAtk":145,"baseSpDef":130,"baseSpeed":30,"evolvesToId":0,"ancestrais":[]},"865":{"id":865,"nome":"Sirfetch'd","tipos":["FIGHTING"],"baseHp":62,"baseAtk":135,"baseDef":95,"baseSpAtk":68,"baseSpDef":82,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"866":{"id":866,"nome":"Mr. Rime","tipos":["ICE","PSYCHIC"],"baseHp":80,"baseAtk":85,"baseDef":75,"baseSpAtk":110,"baseSpDef":100,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"867":{"id":867,"nome":"Runerigus","tipos":["GROUND","GHOST"],"baseHp":58,"baseAtk":95,"baseDef":145,"baseSpAtk":50,"baseSpDef":105,"baseSpeed":30,"evolvesToId":0,"ancestrais":[]},"868":{"id":868,"nome":"Milcery","tipos":["FAIRY"],"baseHp":45,"baseAtk":40,"baseDef":40,"baseSpAtk":50,"baseSpDef":61,"baseSpeed":34,"evolvesToId":869,"ancestrais":[]},"869":{"id":869,"nome":"Alcremie","tipos":["FAIRY"],"baseHp":65,"baseAtk":60,"baseDef":75,"baseSpAtk":110,"baseSpDef":121,"baseSpeed":64,"evolvesToId":0,"ancestrais":[{"id":868,"passos":1,"bases":{"hp":45,"atk":40,"def":40,"spAtk":50,"spDef":61,"speed":34}}]},"870":{"id":870,"nome":"Falinks","tipos":["FIGHTING"],"baseHp":65,"baseAtk":100,"baseDef":100,"baseSpAtk":70,"baseSpDef":60,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"871":{"id":871,"nome":"Pincurchin","tipos":["ELECTRIC"],"baseHp":48,"baseAtk":101,"baseDef":95,"baseSpAtk":91,"baseSpDef":85,"baseSpeed":15,"evolvesToId":0,"ancestrais":[]},"872":{"id":872,"nome":"Snom","tipos":["ICE","BUG"],"baseHp":30,"baseAtk":25,"baseDef":35,"baseSpAtk":45,"baseSpDef":30,"baseSpeed":20,"evolvesToId":873,"ancestrais":[]},"873":{"id":873,"nome":"Frosmoth","tipos":["ICE","BUG"],"baseHp":70,"baseAtk":65,"baseDef":60,"baseSpAtk":125,"baseSpDef":90,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":872,"passos":1,"bases":{"hp":30,"atk":25,"def":35,"spAtk":45,"spDef":30,"speed":20}}]},"874":{"id":874,"nome":"Stonjourner","tipos":["ROCK"],"baseHp":100,"baseAtk":125,"baseDef":135,"baseSpAtk":20,"baseSpDef":20,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"875":{"id":875,"nome":"Eiscue","tipos":["ICE"],"baseHp":75,"baseAtk":80,"baseDef":110,"baseSpAtk":65,"baseSpDef":90,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"876":{"id":876,"nome":"Indeedee","tipos":["PSYCHIC","NORMAL"],"baseHp":60,"baseAtk":65,"baseDef":55,"baseSpAtk":105,"baseSpDef":95,"baseSpeed":95,"evolvesToId":0,"ancestrais":[]},"877":{"id":877,"nome":"Morpeko","tipos":["ELECTRIC","DARK"],"baseHp":58,"baseAtk":95,"baseDef":58,"baseSpAtk":70,"baseSpDef":58,"baseSpeed":97,"evolvesToId":0,"ancestrais":[]},"878":{"id":878,"nome":"Cufant","tipos":["STEEL"],"baseHp":72,"baseAtk":80,"baseDef":49,"baseSpAtk":40,"baseSpDef":49,"baseSpeed":40,"evolvesToId":879,"ancestrais":[]},"879":{"id":879,"nome":"Copperajah","tipos":["STEEL"],"baseHp":122,"baseAtk":130,"baseDef":69,"baseSpAtk":80,"baseSpDef":69,"baseSpeed":30,"evolvesToId":0,"ancestrais":[{"id":878,"passos":1,"bases":{"hp":72,"atk":80,"def":49,"spAtk":40,"spDef":49,"speed":40}}]},"880":{"id":880,"nome":"Dracozolt","tipos":["ELECTRIC","DRAGON"],"baseHp":90,"baseAtk":100,"baseDef":90,"baseSpAtk":80,"baseSpDef":70,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"881":{"id":881,"nome":"Arctozolt","tipos":["ELECTRIC","ICE"],"baseHp":90,"baseAtk":100,"baseDef":90,"baseSpAtk":90,"baseSpDef":80,"baseSpeed":55,"evolvesToId":0,"ancestrais":[]},"882":{"id":882,"nome":"Dracovish","tipos":["WATER","DRAGON"],"baseHp":90,"baseAtk":90,"baseDef":100,"baseSpAtk":70,"baseSpDef":80,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"883":{"id":883,"nome":"Arctovish","tipos":["WATER","ICE"],"baseHp":90,"baseAtk":90,"baseDef":100,"baseSpAtk":80,"baseSpDef":90,"baseSpeed":55,"evolvesToId":0,"ancestrais":[]},"884":{"id":884,"nome":"Duraludon","tipos":["STEEL","DRAGON"],"baseHp":70,"baseAtk":95,"baseDef":115,"baseSpAtk":120,"baseSpDef":50,"baseSpeed":85,"evolvesToId":1018,"ancestrais":[]},"885":{"id":885,"nome":"Dreepy","tipos":["DRAGON","GHOST"],"baseHp":28,"baseAtk":60,"baseDef":30,"baseSpAtk":40,"baseSpDef":30,"baseSpeed":82,"evolvesToId":886,"ancestrais":[]},"886":{"id":886,"nome":"Drakloak","tipos":["DRAGON","GHOST"],"baseHp":68,"baseAtk":80,"baseDef":50,"baseSpAtk":60,"baseSpDef":50,"baseSpeed":102,"evolvesToId":887,"ancestrais":[{"id":885,"passos":1,"bases":{"hp":28,"atk":60,"def":30,"spAtk":40,"spDef":30,"speed":82}}]},"887":{"id":887,"nome":"Dragapult","tipos":["DRAGON","GHOST"],"baseHp":88,"baseAtk":120,"baseDef":75,"baseSpAtk":100,"baseSpDef":75,"baseSpeed":142,"evolvesToId":0,"ancestrais":[{"id":886,"passos":1,"bases":{"hp":68,"atk":80,"def":50,"spAtk":60,"spDef":50,"speed":102}},{"id":885,"passos":2,"bases":{"hp":28,"atk":60,"def":30,"spAtk":40,"spDef":30,"speed":82}}]},"888":{"id":888,"nome":"Zacian","tipos":["FAIRY"],"baseHp":92,"baseAtk":120,"baseDef":115,"baseSpAtk":80,"baseSpDef":115,"baseSpeed":138,"evolvesToId":0,"ancestrais":[]},"889":{"id":889,"nome":"Zamazenta","tipos":["FIGHTING"],"baseHp":92,"baseAtk":120,"baseDef":115,"baseSpAtk":80,"baseSpDef":115,"baseSpeed":138,"evolvesToId":0,"ancestrais":[]},"890":{"id":890,"nome":"Eternatus","tipos":["POISON","DRAGON"],"baseHp":140,"baseAtk":85,"baseDef":95,"baseSpAtk":145,"baseSpDef":95,"baseSpeed":130,"evolvesToId":0,"ancestrais":[]},"891":{"id":891,"nome":"Kubfu","tipos":["FIGHTING"],"baseHp":60,"baseAtk":90,"baseDef":60,"baseSpAtk":53,"baseSpDef":50,"baseSpeed":72,"evolvesToId":892,"ancestrais":[]},"892":{"id":892,"nome":"Urshifu","tipos":["FIGHTING","DARK"],"baseHp":100,"baseAtk":130,"baseDef":100,"baseSpAtk":63,"baseSpDef":60,"baseSpeed":97,"evolvesToId":0,"ancestrais":[{"id":891,"passos":1,"bases":{"hp":60,"atk":90,"def":60,"spAtk":53,"spDef":50,"speed":72}}]},"893":{"id":893,"nome":"Zarude","tipos":["DARK","GRASS"],"baseHp":105,"baseAtk":120,"baseDef":105,"baseSpAtk":70,"baseSpDef":95,"baseSpeed":105,"evolvesToId":0,"ancestrais":[]},"894":{"id":894,"nome":"Regieleki","tipos":["ELECTRIC"],"baseHp":80,"baseAtk":100,"baseDef":50,"baseSpAtk":100,"baseSpDef":50,"baseSpeed":200,"evolvesToId":0,"ancestrais":[]},"895":{"id":895,"nome":"Regidrago","tipos":["DRAGON"],"baseHp":200,"baseAtk":100,"baseDef":50,"baseSpAtk":100,"baseSpDef":50,"baseSpeed":80,"evolvesToId":0,"ancestrais":[]},"896":{"id":896,"nome":"Glastrier","tipos":["ICE"],"baseHp":100,"baseAtk":145,"baseDef":130,"baseSpAtk":65,"baseSpDef":110,"baseSpeed":30,"evolvesToId":0,"ancestrais":[]},"897":{"id":897,"nome":"Spectrier","tipos":["GHOST"],"baseHp":100,"baseAtk":65,"baseDef":60,"baseSpAtk":145,"baseSpDef":80,"baseSpeed":130,"evolvesToId":0,"ancestrais":[]},"898":{"id":898,"nome":"Calyrex","tipos":["PSYCHIC","GRASS"],"baseHp":100,"baseAtk":80,"baseDef":80,"baseSpAtk":80,"baseSpDef":80,"baseSpeed":80,"evolvesToId":0,"ancestrais":[]},"899":{"id":899,"nome":"Wyrdeer","tipos":["NORMAL","PSYCHIC"],"baseHp":103,"baseAtk":105,"baseDef":72,"baseSpAtk":105,"baseSpDef":75,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"900":{"id":900,"nome":"Kleavor","tipos":["BUG","ROCK"],"baseHp":70,"baseAtk":135,"baseDef":95,"baseSpAtk":45,"baseSpDef":70,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":123,"passos":1,"bases":{"hp":70,"atk":110,"def":80,"spAtk":55,"spDef":80,"speed":105}}]},"901":{"id":901,"nome":"Ursaluna","tipos":["GROUND","NORMAL"],"baseHp":130,"baseAtk":140,"baseDef":105,"baseSpAtk":45,"baseSpDef":80,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"902":{"id":902,"nome":"Basculegion","tipos":["WATER","GHOST"],"baseHp":120,"baseAtk":112,"baseDef":65,"baseSpAtk":80,"baseSpDef":75,"baseSpeed":78,"evolvesToId":0,"ancestrais":[{"id":550,"passos":1,"bases":{"hp":70,"atk":92,"def":65,"spAtk":80,"spDef":55,"speed":98}}]},"903":{"id":903,"nome":"Sneasler","tipos":["FIGHTING","POISON"],"baseHp":80,"baseAtk":130,"baseDef":60,"baseSpAtk":40,"baseSpDef":80,"baseSpeed":120,"evolvesToId":0,"ancestrais":[]},"904":{"id":904,"nome":"Overqwil","tipos":["DARK","POISON"],"baseHp":85,"baseAtk":115,"baseDef":95,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":85,"evolvesToId":0,"ancestrais":[]},"905":{"id":905,"nome":"Enamorus","tipos":["FAIRY","FLYING"],"baseHp":74,"baseAtk":115,"baseDef":70,"baseSpAtk":135,"baseSpDef":80,"baseSpeed":106,"evolvesToId":0,"ancestrais":[]},"906":{"id":906,"nome":"Sprigatito","tipos":["GRASS"],"baseHp":40,"baseAtk":61,"baseDef":54,"baseSpAtk":45,"baseSpDef":45,"baseSpeed":65,"evolvesToId":907,"ancestrais":[]},"907":{"id":907,"nome":"Floragato","tipos":["GRASS"],"baseHp":61,"baseAtk":80,"baseDef":63,"baseSpAtk":60,"baseSpDef":63,"baseSpeed":83,"evolvesToId":908,"ancestrais":[{"id":906,"passos":1,"bases":{"hp":40,"atk":61,"def":54,"spAtk":45,"spDef":45,"speed":65}}]},"908":{"id":908,"nome":"Meowscarada","tipos":["GRASS","DARK"],"baseHp":76,"baseAtk":110,"baseDef":70,"baseSpAtk":81,"baseSpDef":70,"baseSpeed":123,"evolvesToId":0,"ancestrais":[{"id":907,"passos":1,"bases":{"hp":61,"atk":80,"def":63,"spAtk":60,"spDef":63,"speed":83}},{"id":906,"passos":2,"bases":{"hp":40,"atk":61,"def":54,"spAtk":45,"spDef":45,"speed":65}}]},"909":{"id":909,"nome":"Fuecoco","tipos":["FIRE"],"baseHp":67,"baseAtk":45,"baseDef":59,"baseSpAtk":63,"baseSpDef":40,"baseSpeed":36,"evolvesToId":910,"ancestrais":[]},"910":{"id":910,"nome":"Crocalor","tipos":["FIRE"],"baseHp":81,"baseAtk":55,"baseDef":78,"baseSpAtk":90,"baseSpDef":58,"baseSpeed":49,"evolvesToId":911,"ancestrais":[{"id":909,"passos":1,"bases":{"hp":67,"atk":45,"def":59,"spAtk":63,"spDef":40,"speed":36}}]},"911":{"id":911,"nome":"Skeledirge","tipos":["FIRE","GHOST"],"baseHp":104,"baseAtk":75,"baseDef":100,"baseSpAtk":110,"baseSpDef":75,"baseSpeed":66,"evolvesToId":0,"ancestrais":[{"id":910,"passos":1,"bases":{"hp":81,"atk":55,"def":78,"spAtk":90,"spDef":58,"speed":49}},{"id":909,"passos":2,"bases":{"hp":67,"atk":45,"def":59,"spAtk":63,"spDef":40,"speed":36}}]},"912":{"id":912,"nome":"Quaxly","tipos":["WATER"],"baseHp":55,"baseAtk":65,"baseDef":45,"baseSpAtk":50,"baseSpDef":45,"baseSpeed":50,"evolvesToId":913,"ancestrais":[]},"913":{"id":913,"nome":"Quaxwell","tipos":["WATER"],"baseHp":70,"baseAtk":85,"baseDef":65,"baseSpAtk":65,"baseSpDef":60,"baseSpeed":65,"evolvesToId":914,"ancestrais":[{"id":912,"passos":1,"bases":{"hp":55,"atk":65,"def":45,"spAtk":50,"spDef":45,"speed":50}}]},"914":{"id":914,"nome":"Quaquaval","tipos":["WATER","FIGHTING"],"baseHp":85,"baseAtk":120,"baseDef":80,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":913,"passos":1,"bases":{"hp":70,"atk":85,"def":65,"spAtk":65,"spDef":60,"speed":65}},{"id":912,"passos":2,"bases":{"hp":55,"atk":65,"def":45,"spAtk":50,"spDef":45,"speed":50}}]},"915":{"id":915,"nome":"Lechonk","tipos":["NORMAL"],"baseHp":54,"baseAtk":45,"baseDef":40,"baseSpAtk":35,"baseSpDef":45,"baseSpeed":35,"evolvesToId":916,"ancestrais":[]},"916":{"id":916,"nome":"Oinkologne","tipos":["NORMAL"],"baseHp":110,"baseAtk":100,"baseDef":75,"baseSpAtk":59,"baseSpDef":80,"baseSpeed":65,"evolvesToId":0,"ancestrais":[{"id":915,"passos":1,"bases":{"hp":54,"atk":45,"def":40,"spAtk":35,"spDef":45,"speed":35}}]},"917":{"id":917,"nome":"Tarountula","tipos":["BUG"],"baseHp":35,"baseAtk":41,"baseDef":45,"baseSpAtk":29,"baseSpDef":40,"baseSpeed":20,"evolvesToId":918,"ancestrais":[]},"918":{"id":918,"nome":"Spidops","tipos":["BUG"],"baseHp":60,"baseAtk":79,"baseDef":92,"baseSpAtk":52,"baseSpDef":86,"baseSpeed":35,"evolvesToId":0,"ancestrais":[{"id":917,"passos":1,"bases":{"hp":35,"atk":41,"def":45,"spAtk":29,"spDef":40,"speed":20}}]},"919":{"id":919,"nome":"Nymble","tipos":["BUG"],"baseHp":33,"baseAtk":46,"baseDef":40,"baseSpAtk":21,"baseSpDef":25,"baseSpeed":45,"evolvesToId":920,"ancestrais":[]},"920":{"id":920,"nome":"Lokix","tipos":["BUG","DARK"],"baseHp":71,"baseAtk":102,"baseDef":78,"baseSpAtk":52,"baseSpDef":55,"baseSpeed":92,"evolvesToId":0,"ancestrais":[{"id":919,"passos":1,"bases":{"hp":33,"atk":46,"def":40,"spAtk":21,"spDef":25,"speed":45}}]},"921":{"id":921,"nome":"Pawmi","tipos":["ELECTRIC"],"baseHp":45,"baseAtk":50,"baseDef":20,"baseSpAtk":40,"baseSpDef":25,"baseSpeed":60,"evolvesToId":922,"ancestrais":[]},"922":{"id":922,"nome":"Pawmo","tipos":["ELECTRIC","FIGHTING"],"baseHp":60,"baseAtk":75,"baseDef":40,"baseSpAtk":50,"baseSpDef":40,"baseSpeed":85,"evolvesToId":923,"ancestrais":[{"id":921,"passos":1,"bases":{"hp":45,"atk":50,"def":20,"spAtk":40,"spDef":25,"speed":60}}]},"923":{"id":923,"nome":"Pawmot","tipos":["ELECTRIC","FIGHTING"],"baseHp":70,"baseAtk":115,"baseDef":70,"baseSpAtk":70,"baseSpDef":60,"baseSpeed":105,"evolvesToId":0,"ancestrais":[{"id":922,"passos":1,"bases":{"hp":60,"atk":75,"def":40,"spAtk":50,"spDef":40,"speed":85}},{"id":921,"passos":2,"bases":{"hp":45,"atk":50,"def":20,"spAtk":40,"spDef":25,"speed":60}}]},"924":{"id":924,"nome":"Tandemaus","tipos":["NORMAL"],"baseHp":50,"baseAtk":50,"baseDef":45,"baseSpAtk":40,"baseSpDef":45,"baseSpeed":75,"evolvesToId":925,"ancestrais":[]},"925":{"id":925,"nome":"Maushold","tipos":["NORMAL"],"baseHp":74,"baseAtk":75,"baseDef":70,"baseSpAtk":65,"baseSpDef":75,"baseSpeed":111,"evolvesToId":0,"ancestrais":[{"id":924,"passos":1,"bases":{"hp":50,"atk":50,"def":45,"spAtk":40,"spDef":45,"speed":75}}]},"926":{"id":926,"nome":"Fidough","tipos":["FAIRY"],"baseHp":37,"baseAtk":55,"baseDef":70,"baseSpAtk":30,"baseSpDef":55,"baseSpeed":65,"evolvesToId":927,"ancestrais":[]},"927":{"id":927,"nome":"Dachsbun","tipos":["FAIRY"],"baseHp":57,"baseAtk":80,"baseDef":115,"baseSpAtk":50,"baseSpDef":80,"baseSpeed":95,"evolvesToId":0,"ancestrais":[{"id":926,"passos":1,"bases":{"hp":37,"atk":55,"def":70,"spAtk":30,"spDef":55,"speed":65}}]},"928":{"id":928,"nome":"Smoliv","tipos":["GRASS","NORMAL"],"baseHp":41,"baseAtk":35,"baseDef":45,"baseSpAtk":58,"baseSpDef":51,"baseSpeed":30,"evolvesToId":929,"ancestrais":[]},"929":{"id":929,"nome":"Dolliv","tipos":["GRASS","NORMAL"],"baseHp":52,"baseAtk":53,"baseDef":60,"baseSpAtk":78,"baseSpDef":78,"baseSpeed":33,"evolvesToId":930,"ancestrais":[{"id":928,"passos":1,"bases":{"hp":41,"atk":35,"def":45,"spAtk":58,"spDef":51,"speed":30}}]},"930":{"id":930,"nome":"Arboliva","tipos":["GRASS","NORMAL"],"baseHp":78,"baseAtk":69,"baseDef":90,"baseSpAtk":125,"baseSpDef":109,"baseSpeed":39,"evolvesToId":0,"ancestrais":[{"id":929,"passos":1,"bases":{"hp":52,"atk":53,"def":60,"spAtk":78,"spDef":78,"speed":33}},{"id":928,"passos":2,"bases":{"hp":41,"atk":35,"def":45,"spAtk":58,"spDef":51,"speed":30}}]},"931":{"id":931,"nome":"Squawkabilly","tipos":["NORMAL","FLYING"],"baseHp":82,"baseAtk":96,"baseDef":51,"baseSpAtk":45,"baseSpDef":51,"baseSpeed":92,"evolvesToId":0,"ancestrais":[]},"932":{"id":932,"nome":"Nacli","tipos":["ROCK"],"baseHp":55,"baseAtk":55,"baseDef":75,"baseSpAtk":35,"baseSpDef":35,"baseSpeed":25,"evolvesToId":933,"ancestrais":[]},"933":{"id":933,"nome":"Naclstack","tipos":["ROCK"],"baseHp":60,"baseAtk":60,"baseDef":100,"baseSpAtk":35,"baseSpDef":65,"baseSpeed":35,"evolvesToId":934,"ancestrais":[{"id":932,"passos":1,"bases":{"hp":55,"atk":55,"def":75,"spAtk":35,"spDef":35,"speed":25}}]},"934":{"id":934,"nome":"Garganacl","tipos":["ROCK"],"baseHp":100,"baseAtk":100,"baseDef":130,"baseSpAtk":45,"baseSpDef":90,"baseSpeed":35,"evolvesToId":0,"ancestrais":[{"id":933,"passos":1,"bases":{"hp":60,"atk":60,"def":100,"spAtk":35,"spDef":65,"speed":35}},{"id":932,"passos":2,"bases":{"hp":55,"atk":55,"def":75,"spAtk":35,"spDef":35,"speed":25}}]},"935":{"id":935,"nome":"Charcadet","tipos":["FIRE"],"baseHp":40,"baseAtk":50,"baseDef":40,"baseSpAtk":50,"baseSpDef":40,"baseSpeed":35,"evolvesToId":936,"ancestrais":[]},"936":{"id":936,"nome":"Armarouge","tipos":["FIRE","PSYCHIC"],"baseHp":85,"baseAtk":60,"baseDef":100,"baseSpAtk":125,"baseSpDef":80,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":935,"passos":1,"bases":{"hp":40,"atk":50,"def":40,"spAtk":50,"spDef":40,"speed":35}}]},"937":{"id":937,"nome":"Ceruledge","tipos":["FIRE","GHOST"],"baseHp":75,"baseAtk":125,"baseDef":80,"baseSpAtk":60,"baseSpDef":100,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":935,"passos":1,"bases":{"hp":40,"atk":50,"def":40,"spAtk":50,"spDef":40,"speed":35}}]},"938":{"id":938,"nome":"Tadbulb","tipos":["ELECTRIC"],"baseHp":61,"baseAtk":31,"baseDef":41,"baseSpAtk":59,"baseSpDef":35,"baseSpeed":45,"evolvesToId":939,"ancestrais":[]},"939":{"id":939,"nome":"Bellibolt","tipos":["ELECTRIC"],"baseHp":109,"baseAtk":64,"baseDef":91,"baseSpAtk":103,"baseSpDef":83,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":938,"passos":1,"bases":{"hp":61,"atk":31,"def":41,"spAtk":59,"spDef":35,"speed":45}}]},"940":{"id":940,"nome":"Wattrel","tipos":["ELECTRIC","FLYING"],"baseHp":40,"baseAtk":40,"baseDef":35,"baseSpAtk":55,"baseSpDef":40,"baseSpeed":70,"evolvesToId":941,"ancestrais":[]},"941":{"id":941,"nome":"Kilowattrel","tipos":["ELECTRIC","FLYING"],"baseHp":70,"baseAtk":70,"baseDef":60,"baseSpAtk":105,"baseSpDef":60,"baseSpeed":125,"evolvesToId":0,"ancestrais":[{"id":940,"passos":1,"bases":{"hp":40,"atk":40,"def":35,"spAtk":55,"spDef":40,"speed":70}}]},"942":{"id":942,"nome":"Maschiff","tipos":["DARK"],"baseHp":60,"baseAtk":78,"baseDef":60,"baseSpAtk":40,"baseSpDef":51,"baseSpeed":51,"evolvesToId":943,"ancestrais":[]},"943":{"id":943,"nome":"Mabosstiff","tipos":["DARK"],"baseHp":80,"baseAtk":120,"baseDef":90,"baseSpAtk":60,"baseSpDef":70,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":942,"passos":1,"bases":{"hp":60,"atk":78,"def":60,"spAtk":40,"spDef":51,"speed":51}}]},"944":{"id":944,"nome":"Shroodle","tipos":["POISON","NORMAL"],"baseHp":40,"baseAtk":65,"baseDef":35,"baseSpAtk":40,"baseSpDef":35,"baseSpeed":75,"evolvesToId":945,"ancestrais":[]},"945":{"id":945,"nome":"Grafaiai","tipos":["POISON","NORMAL"],"baseHp":63,"baseAtk":95,"baseDef":65,"baseSpAtk":80,"baseSpDef":72,"baseSpeed":110,"evolvesToId":0,"ancestrais":[{"id":944,"passos":1,"bases":{"hp":40,"atk":65,"def":35,"spAtk":40,"spDef":35,"speed":75}}]},"946":{"id":946,"nome":"Bramblin","tipos":["GRASS","GHOST"],"baseHp":40,"baseAtk":65,"baseDef":30,"baseSpAtk":45,"baseSpDef":35,"baseSpeed":60,"evolvesToId":947,"ancestrais":[]},"947":{"id":947,"nome":"Brambleghast","tipos":["GRASS","GHOST"],"baseHp":55,"baseAtk":115,"baseDef":70,"baseSpAtk":80,"baseSpDef":70,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":946,"passos":1,"bases":{"hp":40,"atk":65,"def":30,"spAtk":45,"spDef":35,"speed":60}}]},"948":{"id":948,"nome":"Toedscool","tipos":["GROUND","GRASS"],"baseHp":40,"baseAtk":40,"baseDef":35,"baseSpAtk":50,"baseSpDef":100,"baseSpeed":70,"evolvesToId":949,"ancestrais":[]},"949":{"id":949,"nome":"Toedscruel","tipos":["GROUND","GRASS"],"baseHp":80,"baseAtk":70,"baseDef":65,"baseSpAtk":80,"baseSpDef":120,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":948,"passos":1,"bases":{"hp":40,"atk":40,"def":35,"spAtk":50,"spDef":100,"speed":70}}]},"950":{"id":950,"nome":"Klawf","tipos":["ROCK"],"baseHp":70,"baseAtk":100,"baseDef":115,"baseSpAtk":35,"baseSpDef":55,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"951":{"id":951,"nome":"Capsakid","tipos":["GRASS"],"baseHp":50,"baseAtk":62,"baseDef":40,"baseSpAtk":62,"baseSpDef":40,"baseSpeed":50,"evolvesToId":952,"ancestrais":[]},"952":{"id":952,"nome":"Scovillain","tipos":["GRASS","FIRE"],"baseHp":65,"baseAtk":108,"baseDef":65,"baseSpAtk":108,"baseSpDef":65,"baseSpeed":75,"evolvesToId":0,"ancestrais":[{"id":951,"passos":1,"bases":{"hp":50,"atk":62,"def":40,"spAtk":62,"spDef":40,"speed":50}}]},"953":{"id":953,"nome":"Rellor","tipos":["BUG"],"baseHp":41,"baseAtk":50,"baseDef":60,"baseSpAtk":31,"baseSpDef":58,"baseSpeed":30,"evolvesToId":954,"ancestrais":[]},"954":{"id":954,"nome":"Rabsca","tipos":["BUG","PSYCHIC"],"baseHp":75,"baseAtk":50,"baseDef":85,"baseSpAtk":115,"baseSpDef":100,"baseSpeed":45,"evolvesToId":0,"ancestrais":[{"id":953,"passos":1,"bases":{"hp":41,"atk":50,"def":60,"spAtk":31,"spDef":58,"speed":30}}]},"955":{"id":955,"nome":"Flittle","tipos":["PSYCHIC"],"baseHp":30,"baseAtk":35,"baseDef":30,"baseSpAtk":55,"baseSpDef":30,"baseSpeed":75,"evolvesToId":956,"ancestrais":[]},"956":{"id":956,"nome":"Espathra","tipos":["PSYCHIC"],"baseHp":95,"baseAtk":60,"baseDef":60,"baseSpAtk":101,"baseSpDef":60,"baseSpeed":105,"evolvesToId":0,"ancestrais":[{"id":955,"passos":1,"bases":{"hp":30,"atk":35,"def":30,"spAtk":55,"spDef":30,"speed":75}}]},"957":{"id":957,"nome":"Tinkatink","tipos":["FAIRY","STEEL"],"baseHp":50,"baseAtk":45,"baseDef":45,"baseSpAtk":35,"baseSpDef":64,"baseSpeed":58,"evolvesToId":958,"ancestrais":[]},"958":{"id":958,"nome":"Tinkatuff","tipos":["FAIRY","STEEL"],"baseHp":65,"baseAtk":55,"baseDef":55,"baseSpAtk":45,"baseSpDef":82,"baseSpeed":78,"evolvesToId":959,"ancestrais":[{"id":957,"passos":1,"bases":{"hp":50,"atk":45,"def":45,"spAtk":35,"spDef":64,"speed":58}}]},"959":{"id":959,"nome":"Tinkaton","tipos":["FAIRY","STEEL"],"baseHp":85,"baseAtk":75,"baseDef":77,"baseSpAtk":70,"baseSpDef":105,"baseSpeed":94,"evolvesToId":0,"ancestrais":[{"id":958,"passos":1,"bases":{"hp":65,"atk":55,"def":55,"spAtk":45,"spDef":82,"speed":78}},{"id":957,"passos":2,"bases":{"hp":50,"atk":45,"def":45,"spAtk":35,"spDef":64,"speed":58}}]},"960":{"id":960,"nome":"Wiglett","tipos":["WATER"],"baseHp":10,"baseAtk":55,"baseDef":25,"baseSpAtk":35,"baseSpDef":25,"baseSpeed":95,"evolvesToId":961,"ancestrais":[]},"961":{"id":961,"nome":"Wugtrio","tipos":["WATER"],"baseHp":35,"baseAtk":100,"baseDef":50,"baseSpAtk":50,"baseSpDef":70,"baseSpeed":120,"evolvesToId":0,"ancestrais":[{"id":960,"passos":1,"bases":{"hp":10,"atk":55,"def":25,"spAtk":35,"spDef":25,"speed":95}}]},"962":{"id":962,"nome":"Bombirdier","tipos":["FLYING","DARK"],"baseHp":70,"baseAtk":103,"baseDef":85,"baseSpAtk":60,"baseSpDef":85,"baseSpeed":82,"evolvesToId":0,"ancestrais":[]},"963":{"id":963,"nome":"Finizen","tipos":["WATER"],"baseHp":70,"baseAtk":45,"baseDef":40,"baseSpAtk":45,"baseSpDef":40,"baseSpeed":75,"evolvesToId":964,"ancestrais":[]},"964":{"id":964,"nome":"Palafin","tipos":["WATER"],"baseHp":100,"baseAtk":70,"baseDef":72,"baseSpAtk":53,"baseSpDef":62,"baseSpeed":100,"evolvesToId":0,"ancestrais":[{"id":963,"passos":1,"bases":{"hp":70,"atk":45,"def":40,"spAtk":45,"spDef":40,"speed":75}}]},"965":{"id":965,"nome":"Varoom","tipos":["STEEL","POISON"],"baseHp":45,"baseAtk":70,"baseDef":63,"baseSpAtk":30,"baseSpDef":45,"baseSpeed":47,"evolvesToId":966,"ancestrais":[]},"966":{"id":966,"nome":"Revavroom","tipos":["STEEL","POISON"],"baseHp":80,"baseAtk":119,"baseDef":90,"baseSpAtk":54,"baseSpDef":67,"baseSpeed":90,"evolvesToId":0,"ancestrais":[{"id":965,"passos":1,"bases":{"hp":45,"atk":70,"def":63,"spAtk":30,"spDef":45,"speed":47}}]},"967":{"id":967,"nome":"Cyclizar","tipos":["DRAGON","NORMAL"],"baseHp":70,"baseAtk":95,"baseDef":65,"baseSpAtk":85,"baseSpDef":65,"baseSpeed":121,"evolvesToId":0,"ancestrais":[]},"968":{"id":968,"nome":"Orthworm","tipos":["STEEL"],"baseHp":70,"baseAtk":85,"baseDef":145,"baseSpAtk":60,"baseSpDef":55,"baseSpeed":65,"evolvesToId":0,"ancestrais":[]},"969":{"id":969,"nome":"Glimmet","tipos":["ROCK","POISON"],"baseHp":48,"baseAtk":35,"baseDef":42,"baseSpAtk":105,"baseSpDef":60,"baseSpeed":60,"evolvesToId":970,"ancestrais":[]},"970":{"id":970,"nome":"Glimmora","tipos":["ROCK","POISON"],"baseHp":83,"baseAtk":55,"baseDef":90,"baseSpAtk":130,"baseSpDef":81,"baseSpeed":86,"evolvesToId":0,"ancestrais":[{"id":969,"passos":1,"bases":{"hp":48,"atk":35,"def":42,"spAtk":105,"spDef":60,"speed":60}}]},"971":{"id":971,"nome":"Greavard","tipos":["GHOST"],"baseHp":50,"baseAtk":61,"baseDef":60,"baseSpAtk":30,"baseSpDef":55,"baseSpeed":34,"evolvesToId":972,"ancestrais":[]},"972":{"id":972,"nome":"Houndstone","tipos":["GHOST"],"baseHp":72,"baseAtk":101,"baseDef":100,"baseSpAtk":50,"baseSpDef":97,"baseSpeed":68,"evolvesToId":0,"ancestrais":[{"id":971,"passos":1,"bases":{"hp":50,"atk":61,"def":60,"spAtk":30,"spDef":55,"speed":34}}]},"973":{"id":973,"nome":"Flamigo","tipos":["FLYING","FIGHTING"],"baseHp":82,"baseAtk":115,"baseDef":74,"baseSpAtk":75,"baseSpDef":64,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"974":{"id":974,"nome":"Cetoddle","tipos":["ICE"],"baseHp":108,"baseAtk":68,"baseDef":45,"baseSpAtk":30,"baseSpDef":40,"baseSpeed":43,"evolvesToId":975,"ancestrais":[]},"975":{"id":975,"nome":"Cetitan","tipos":["ICE"],"baseHp":170,"baseAtk":113,"baseDef":65,"baseSpAtk":45,"baseSpDef":55,"baseSpeed":73,"evolvesToId":0,"ancestrais":[{"id":974,"passos":1,"bases":{"hp":108,"atk":68,"def":45,"spAtk":30,"spDef":40,"speed":43}}]},"976":{"id":976,"nome":"Veluza","tipos":["WATER","PSYCHIC"],"baseHp":90,"baseAtk":102,"baseDef":73,"baseSpAtk":78,"baseSpDef":65,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"977":{"id":977,"nome":"Dondozo","tipos":["WATER"],"baseHp":150,"baseAtk":100,"baseDef":115,"baseSpAtk":65,"baseSpDef":65,"baseSpeed":35,"evolvesToId":0,"ancestrais":[]},"978":{"id":978,"nome":"Tatsugiri","tipos":["DRAGON","WATER"],"baseHp":68,"baseAtk":50,"baseDef":60,"baseSpAtk":120,"baseSpDef":95,"baseSpeed":82,"evolvesToId":0,"ancestrais":[]},"979":{"id":979,"nome":"Annihilape","tipos":["FIGHTING","GHOST"],"baseHp":110,"baseAtk":115,"baseDef":80,"baseSpAtk":50,"baseSpDef":90,"baseSpeed":90,"evolvesToId":0,"ancestrais":[]},"980":{"id":980,"nome":"Clodsire","tipos":["POISON","GROUND"],"baseHp":130,"baseAtk":75,"baseDef":60,"baseSpAtk":45,"baseSpDef":100,"baseSpeed":20,"evolvesToId":0,"ancestrais":[]},"981":{"id":981,"nome":"Farigiraf","tipos":["NORMAL","PSYCHIC"],"baseHp":120,"baseAtk":90,"baseDef":70,"baseSpAtk":110,"baseSpDef":70,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"982":{"id":982,"nome":"Dudunsparce","tipos":["NORMAL"],"baseHp":125,"baseAtk":100,"baseDef":80,"baseSpAtk":85,"baseSpDef":75,"baseSpeed":55,"evolvesToId":0,"ancestrais":[]},"983":{"id":983,"nome":"Kingambit","tipos":["DARK","STEEL"],"baseHp":100,"baseAtk":135,"baseDef":120,"baseSpAtk":60,"baseSpDef":85,"baseSpeed":50,"evolvesToId":0,"ancestrais":[{"id":625,"passos":1,"bases":{"hp":65,"atk":125,"def":100,"spAtk":60,"spDef":70,"speed":70}},{"id":624,"passos":2,"bases":{"hp":45,"atk":85,"def":70,"spAtk":40,"spDef":40,"speed":60}}]},"984":{"id":984,"nome":"Great Tusk","tipos":["GROUND","FIGHTING"],"baseHp":115,"baseAtk":131,"baseDef":131,"baseSpAtk":53,"baseSpDef":53,"baseSpeed":87,"evolvesToId":0,"ancestrais":[]},"985":{"id":985,"nome":"Scream Tail","tipos":["FAIRY","PSYCHIC"],"baseHp":115,"baseAtk":65,"baseDef":99,"baseSpAtk":65,"baseSpDef":115,"baseSpeed":111,"evolvesToId":0,"ancestrais":[]},"986":{"id":986,"nome":"Brute Bonnet","tipos":["GRASS","DARK"],"baseHp":111,"baseAtk":127,"baseDef":99,"baseSpAtk":79,"baseSpDef":99,"baseSpeed":55,"evolvesToId":0,"ancestrais":[]},"987":{"id":987,"nome":"Flutter Mane","tipos":["GHOST","FAIRY"],"baseHp":55,"baseAtk":55,"baseDef":55,"baseSpAtk":135,"baseSpDef":135,"baseSpeed":135,"evolvesToId":0,"ancestrais":[]},"988":{"id":988,"nome":"Slither Wing","tipos":["BUG","FIGHTING"],"baseHp":85,"baseAtk":135,"baseDef":79,"baseSpAtk":85,"baseSpDef":105,"baseSpeed":81,"evolvesToId":0,"ancestrais":[]},"989":{"id":989,"nome":"Sandy Shocks","tipos":["ELECTRIC","GROUND"],"baseHp":85,"baseAtk":81,"baseDef":97,"baseSpAtk":121,"baseSpDef":85,"baseSpeed":101,"evolvesToId":0,"ancestrais":[]},"990":{"id":990,"nome":"Iron Treads","tipos":["GROUND","STEEL"],"baseHp":90,"baseAtk":112,"baseDef":120,"baseSpAtk":72,"baseSpDef":70,"baseSpeed":106,"evolvesToId":0,"ancestrais":[]},"991":{"id":991,"nome":"Iron Bundle","tipos":["ICE","WATER"],"baseHp":56,"baseAtk":80,"baseDef":114,"baseSpAtk":124,"baseSpDef":60,"baseSpeed":136,"evolvesToId":0,"ancestrais":[]},"992":{"id":992,"nome":"Iron Hands","tipos":["FIGHTING","ELECTRIC"],"baseHp":154,"baseAtk":140,"baseDef":108,"baseSpAtk":50,"baseSpDef":68,"baseSpeed":50,"evolvesToId":0,"ancestrais":[]},"993":{"id":993,"nome":"Iron Jugulis","tipos":["DARK","FLYING"],"baseHp":94,"baseAtk":80,"baseDef":86,"baseSpAtk":122,"baseSpDef":80,"baseSpeed":108,"evolvesToId":0,"ancestrais":[]},"994":{"id":994,"nome":"Iron Moth","tipos":["FIRE","POISON"],"baseHp":80,"baseAtk":70,"baseDef":60,"baseSpAtk":140,"baseSpDef":110,"baseSpeed":110,"evolvesToId":0,"ancestrais":[]},"995":{"id":995,"nome":"Iron Thorns","tipos":["ROCK","ELECTRIC"],"baseHp":100,"baseAtk":134,"baseDef":110,"baseSpAtk":70,"baseSpDef":84,"baseSpeed":72,"evolvesToId":0,"ancestrais":[]},"996":{"id":996,"nome":"Frigibax","tipos":["DRAGON","ICE"],"baseHp":65,"baseAtk":75,"baseDef":45,"baseSpAtk":35,"baseSpDef":45,"baseSpeed":55,"evolvesToId":997,"ancestrais":[]},"997":{"id":997,"nome":"Arctibax","tipos":["DRAGON","ICE"],"baseHp":90,"baseAtk":95,"baseDef":66,"baseSpAtk":45,"baseSpDef":65,"baseSpeed":62,"evolvesToId":998,"ancestrais":[{"id":996,"passos":1,"bases":{"hp":65,"atk":75,"def":45,"spAtk":35,"spDef":45,"speed":55}}]},"998":{"id":998,"nome":"Baxcalibur","tipos":["DRAGON","ICE"],"baseHp":115,"baseAtk":145,"baseDef":92,"baseSpAtk":75,"baseSpDef":86,"baseSpeed":87,"evolvesToId":0,"ancestrais":[{"id":997,"passos":1,"bases":{"hp":90,"atk":95,"def":66,"spAtk":45,"spDef":65,"speed":62}},{"id":996,"passos":2,"bases":{"hp":65,"atk":75,"def":45,"spAtk":35,"spDef":45,"speed":55}}]},"999":{"id":999,"nome":"Gimmighoul","tipos":["GHOST"],"baseHp":45,"baseAtk":30,"baseDef":70,"baseSpAtk":75,"baseSpDef":70,"baseSpeed":10,"evolvesToId":1000,"ancestrais":[]},"1000":{"id":1000,"nome":"Gholdengo","tipos":["STEEL","GHOST"],"baseHp":87,"baseAtk":60,"baseDef":95,"baseSpAtk":133,"baseSpDef":91,"baseSpeed":84,"evolvesToId":0,"ancestrais":[{"id":999,"passos":1,"bases":{"hp":45,"atk":30,"def":70,"spAtk":75,"spDef":70,"speed":10}}]},"1001":{"id":1001,"nome":"Wo-Chien","tipos":["DARK","GRASS"],"baseHp":85,"baseAtk":85,"baseDef":100,"baseSpAtk":95,"baseSpDef":135,"baseSpeed":70,"evolvesToId":0,"ancestrais":[]},"1002":{"id":1002,"nome":"Chien-Pao","tipos":["DARK","ICE"],"baseHp":80,"baseAtk":120,"baseDef":80,"baseSpAtk":90,"baseSpDef":65,"baseSpeed":135,"evolvesToId":0,"ancestrais":[]},"1003":{"id":1003,"nome":"Ting-Lu","tipos":["DARK","GROUND"],"baseHp":155,"baseAtk":110,"baseDef":125,"baseSpAtk":55,"baseSpDef":80,"baseSpeed":45,"evolvesToId":0,"ancestrais":[]},"1004":{"id":1004,"nome":"Chi-Yu","tipos":["DARK","FIRE"],"baseHp":55,"baseAtk":80,"baseDef":80,"baseSpAtk":135,"baseSpDef":120,"baseSpeed":100,"evolvesToId":0,"ancestrais":[]},"1005":{"id":1005,"nome":"Roaring Moon","tipos":["DRAGON","DARK"],"baseHp":105,"baseAtk":139,"baseDef":71,"baseSpAtk":55,"baseSpDef":101,"baseSpeed":119,"evolvesToId":0,"ancestrais":[]},"1006":{"id":1006,"nome":"Iron Valiant","tipos":["FAIRY","FIGHTING"],"baseHp":74,"baseAtk":130,"baseDef":90,"baseSpAtk":120,"baseSpDef":60,"baseSpeed":116,"evolvesToId":0,"ancestrais":[]},"1007":{"id":1007,"nome":"Koraidon","tipos":["FIGHTING","DRAGON"],"baseHp":100,"baseAtk":135,"baseDef":115,"baseSpAtk":85,"baseSpDef":100,"baseSpeed":135,"evolvesToId":0,"ancestrais":[]},"1008":{"id":1008,"nome":"Miraidon","tipos":["ELECTRIC","DRAGON"],"baseHp":100,"baseAtk":85,"baseDef":100,"baseSpAtk":135,"baseSpDef":115,"baseSpeed":135,"evolvesToId":0,"ancestrais":[]},"1009":{"id":1009,"nome":"Walking Wake","tipos":["WATER","DRAGON"],"baseHp":99,"baseAtk":83,"baseDef":91,"baseSpAtk":125,"baseSpDef":83,"baseSpeed":109,"evolvesToId":0,"ancestrais":[]},"1010":{"id":1010,"nome":"Iron Leaves","tipos":["GRASS","PSYCHIC"],"baseHp":90,"baseAtk":130,"baseDef":88,"baseSpAtk":70,"baseSpDef":108,"baseSpeed":104,"evolvesToId":0,"ancestrais":[]},"1011":{"id":1011,"nome":"Dipplin","tipos":["GRASS","DRAGON"],"baseHp":80,"baseAtk":80,"baseDef":110,"baseSpAtk":95,"baseSpDef":80,"baseSpeed":40,"evolvesToId":1019,"ancestrais":[{"id":840,"passos":1,"bases":{"hp":40,"atk":40,"def":80,"spAtk":40,"spDef":40,"speed":20}}]},"1012":{"id":1012,"nome":"Poltchageist","tipos":["GRASS","GHOST"],"baseHp":40,"baseAtk":45,"baseDef":45,"baseSpAtk":74,"baseSpDef":54,"baseSpeed":50,"evolvesToId":1013,"ancestrais":[]},"1013":{"id":1013,"nome":"Sinistcha","tipos":["GRASS","GHOST"],"baseHp":71,"baseAtk":60,"baseDef":106,"baseSpAtk":121,"baseSpDef":80,"baseSpeed":70,"evolvesToId":0,"ancestrais":[{"id":1012,"passos":1,"bases":{"hp":40,"atk":45,"def":45,"spAtk":74,"spDef":54,"speed":50}}]},"1014":{"id":1014,"nome":"Okidogi","tipos":["POISON","FIGHTING"],"baseHp":88,"baseAtk":128,"baseDef":115,"baseSpAtk":58,"baseSpDef":86,"baseSpeed":80,"evolvesToId":0,"ancestrais":[]},"1015":{"id":1015,"nome":"Munkidori","tipos":["POISON","PSYCHIC"],"baseHp":88,"baseAtk":75,"baseDef":66,"baseSpAtk":130,"baseSpDef":90,"baseSpeed":106,"evolvesToId":0,"ancestrais":[]},"1016":{"id":1016,"nome":"Fezandipiti","tipos":["POISON","FAIRY"],"baseHp":88,"baseAtk":91,"baseDef":82,"baseSpAtk":70,"baseSpDef":125,"baseSpeed":99,"evolvesToId":0,"ancestrais":[]},"1017":{"id":1017,"nome":"Ogerpon","tipos":["GRASS"],"baseHp":80,"baseAtk":120,"baseDef":84,"baseSpAtk":60,"baseSpDef":96,"baseSpeed":110,"evolvesToId":0,"ancestrais":[]},"1018":{"id":1018,"nome":"Archaludon","tipos":["STEEL","DRAGON"],"baseHp":90,"baseAtk":105,"baseDef":130,"baseSpAtk":125,"baseSpDef":65,"baseSpeed":85,"evolvesToId":0,"ancestrais":[{"id":884,"passos":1,"bases":{"hp":70,"atk":95,"def":115,"spAtk":120,"spDef":50,"speed":85}}]},"1019":{"id":1019,"nome":"Hydrapple","tipos":["GRASS","DRAGON"],"baseHp":106,"baseAtk":80,"baseDef":110,"baseSpAtk":120,"baseSpDef":80,"baseSpeed":44,"evolvesToId":0,"ancestrais":[{"id":1011,"passos":1,"bases":{"hp":80,"atk":80,"def":110,"spAtk":95,"spDef":80,"speed":40}},{"id":840,"passos":2,"bases":{"hp":40,"atk":40,"def":80,"spAtk":40,"spDef":40,"speed":20}}]},"1020":{"id":1020,"nome":"Gouging Fire","tipos":["FIRE","DRAGON"],"baseHp":105,"baseAtk":115,"baseDef":121,"baseSpAtk":65,"baseSpDef":93,"baseSpeed":91,"evolvesToId":0,"ancestrais":[]},"1021":{"id":1021,"nome":"Raging Bolt","tipos":["ELECTRIC","DRAGON"],"baseHp":125,"baseAtk":73,"baseDef":91,"baseSpAtk":137,"baseSpDef":89,"baseSpeed":75,"evolvesToId":0,"ancestrais":[]},"1022":{"id":1022,"nome":"Iron Boulder","tipos":["ROCK","PSYCHIC"],"baseHp":90,"baseAtk":120,"baseDef":80,"baseSpAtk":68,"baseSpDef":108,"baseSpeed":124,"evolvesToId":0,"ancestrais":[]},"1023":{"id":1023,"nome":"Iron Crown","tipos":["STEEL","PSYCHIC"],"baseHp":90,"baseAtk":72,"baseDef":100,"baseSpAtk":122,"baseSpDef":108,"baseSpeed":98,"evolvesToId":0,"ancestrais":[]},"1024":{"id":1024,"nome":"Terapagos","tipos":["NORMAL"],"baseHp":90,"baseAtk":65,"baseDef":85,"baseSpAtk":65,"baseSpDef":85,"baseSpeed":60,"evolvesToId":0,"ancestrais":[]},"1025":{"id":1025,"nome":"Pecharunt","tipos":["POISON","GHOST"],"baseHp":88,"baseAtk":88,"baseDef":160,"baseSpAtk":88,"baseSpDef":88,"baseSpeed":88,"evolvesToId":0,"ancestrais":[]}};

  function basesDe(bases) {
    const b = bases || REF_BASE;
    return {
      hp: b.hp ?? b.baseHp ?? REF_BASE.hp,
      atk: b.atk ?? b.baseAtk ?? REF_BASE.atk,
      def: b.def ?? b.baseDef ?? REF_BASE.def,
      spAtk: b.spAtk ?? b.baseSpAtk ?? REF_BASE.spAtk,
      spDef: b.spDef ?? b.baseSpDef ?? REF_BASE.spDef,
      speed: b.speed ?? b.baseSpeed ?? REF_BASE.speed,
    };
  }

  function ivsDeSoma(soma) {
    const s = Math.min(192, Math.max(6, Math.round(Number(soma) || 6)));
    const med = Math.floor(s / 6);
    const rest = s - med * 6;
    const ivs = Object.fromEntries(STAT_KEYS.map((k) => [k, med]));
    for (let i = 0; i < rest; i++) ivs[STAT_KEYS[i % 6]]++;
    return ivs;
  }

  function somaStatsNascimento({ ivs: ivsRaw, iv, qualidade, potencia, shiny = false, bases }) {
    const b = basesDe(bases);
    const ivs = ivsRaw || (iv != null ? ivsDeSoma(iv) : ivsDeSoma(6));
    const q = Math.min(1.8, Math.max(0.8, Number(qualidade) || 1));
    const p = Math.min(5, Math.max(1, Math.round(Number(potencia) || 1)));
    const mult = multDeNascenca(p, shiny);
    let soma = 0;
    for (const k of STAT_KEYS) {
      const v = Number(ivs[k]) || 1;
      soma += Math.round((b[k] + 2 * v) * (q ** EXPO_QUALIDADE[k]) * mult);
    }
    return soma;
  }

  function calcularStatsNivel({ ivs: ivsRaw, iv, qualidade, potencia, shiny = false, bases, nivel = 100 }) {
    const b = basesDe(bases);
    const ivs = ivsRaw || (iv != null ? ivsDeSoma(iv) : ivsDeSoma(6));
    const q = Math.min(1.8, Math.max(0.8, Number(qualidade) || 1));
    const p = Math.min(5, Math.max(1, Math.round(Number(potencia) || 1)));
    const mult = multDeNascenca(p, shiny);
    const fatorNivel = (Number(nivel) || 100) / 100;
    const stats = {};
    for (const k of STAT_KEYS) {
      const v = Number(ivs[k]) || 1;
      stats[k] = Math.round((b[k] + 2 * v) * fatorNivel * (q ** EXPO_QUALIDADE[k]) * mult);
    }
    return stats;
  }

  function fatiasNascimentoPorStat(pk) {
    if (!pk) return [];
    const speciesId = Number(pk.speciesId || pk.id || 0);
    const esp = speciesId ? ESPECIES[speciesId] : null;
    const b = pk.bases ? basesDe(pk.bases) : (esp ? {
      hp: esp.baseHp, atk: esp.baseAtk, def: esp.baseDef,
      spAtk: esp.baseSpAtk, spDef: esp.baseSpDef, speed: esp.baseSpeed
    } : null);
    if (!b) return [];
    const q = Math.min(1.8, Math.max(0.8, Number(pk.quality ?? pk.qualidade) || 1));
    const p = Math.min(5, Math.max(1, Math.round(Number(pk.potencia) || 1)));
    const shiny = Boolean(pk.shiny || pk.isShiny);
    const ivs = pk.ivs || (pk.iv != null ? ivsDeSoma(pk.iv) : ivsDeSoma(96));
    const mult = multDeNascenca(p, shiny);
    const partes = [];
    let soma = 0;
    for (const k of STAT_KEYS) {
      const v = Number(ivs[k] ?? 16);
      const valor = Math.round((b[k] + 2 * v) * (q ** EXPO_QUALIDADE[k]) * mult);
      partes.push({ key: k, valor, iv: v, base: b[k] });
      soma += valor;
    }
    const div = soma > 0 ? soma : 1;
    return partes
      .map((x) => ({ ...x, pct: x.valor / div }))
      .sort((a, b2) => b2.pct - a.pct || b2.valor - a.valor);
  }

  function limitesForca({ bases } = {}) {
    const minIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 1]));
    const maxIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 32]));
    const min = somaStatsNascimento({ ivs: minIvs, qualidade: 0.8, potencia: 1, shiny: false, bases });
    const max = somaStatsNascimento({ ivs: maxIvs, qualidade: 1.8, potencia: 5, shiny: true, bases });
    return { min: Math.max(1, min), max: Math.max(min + 1, max) };
  }

  function notaDeForca(soma, limites) {
    const { min, max } = limites;
    const s = Math.min(max, Math.max(min, Number(soma) || min));
    if (max <= min) return 0;
    const lo = Math.log(min);
    const hi = Math.log(max);
    const bruta = (10 * (Math.log(Math.max(1, s)) - lo)) / (hi - lo);
    return Math.round(Math.min(10, Math.max(0, bruta)) * 1000) / 1000;
  }

  function scoreForca(params, { limitesRef = false } = {}) {
    const limites = limitesRef ? limitesForca() : limitesForca(params);
    return Math.min(1, Math.max(0, notaDeForca(somaStatsNascimento(params), limites) / 10));
  }

  function limitesScoreEspecie(bases) {
    const b = basesDe(bases);
    const minIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 1]));
    const maxIvs = Object.fromEntries(STAT_KEYS.map((k) => [k, 32]));
    const min = scoreForca({ ivs: minIvs, qualidade: 0.8, potencia: 1, shiny: false, bases: b }, { limitesRef: true });
    const max = scoreForca({ ivs: maxIvs, qualidade: 1.8, potencia: 5, shiny: true, bases: b }, { limitesRef: true });
    return { min, max: Math.max(min, max) };
  }

  function notaDeScore(score, limites) {
    const { min, max } = limites;
    const s = Math.min(max, Math.max(min, Number(score) || min));
    if (max <= min) return 0;
    return Math.round(((10 * (s - min)) / (max - min)) * 1000) / 1000;
  }

  function calcularNota({ ivs, iv, qualidade, potencia, shiny = false, bases, basesAncestrais = [] }) {
    const b = basesDe(bases);
    const limitesScore = limitesScoreEspecie(b);
    const score = scoreForca({ ivs, iv, qualidade, potencia, shiny, bases: b }, { limitesRef: true });
    let nota = notaDeScore(score, limitesScore);
    for (const { bases: bAnc, passos } of basesAncestrais || []) {
      const bNormal = basesDe(bAnc);
      const scoreAnc = scoreForca({ ivs, iv, qualidade, potencia, shiny, bases: bNormal }, { limitesRef: true });
      const notaAnc = notaDeScore(scoreAnc, limitesScoreEspecie(bNormal));
      const piso = Math.min(10, notaAnc + (Number(passos) || 1) * GANHO_MIN_EVOLUCAO);
      if (piso > nota) nota = piso;
    }
    return Math.round(nota * 1000) / 1000;
  }

  function classificarVocacao(bases) {
    const b = basesDe(bases);
    const dano = Math.max(b.atk, b.spAtk);
    const defesas = b.def + b.spDef;
    const bst = b.hp + b.atk + b.def + b.spAtk + b.spDef + b.speed;

    // Versátil: alto BST e tanto dano quanto bulk são expressivos
    if (bst >= 525 && dano >= 95 && b.hp >= 75 && defesas >= 155) {
      return {
        tag: 'versatil',
        titulo: '⚔️ Versátil (Farm & PvP)',
        desc: 'Excelente equilíbrio de dano e durabilidade. Muito forte em qualquer modo de jogo.'
      };
    }

    // Farm: alta velocidade e forte foco ofensivo
    if (b.speed >= 90 && dano >= 95) {
      return {
        tag: 'farm',
        titulo: '⚡ Especialista em Farm (Hunts)',
        desc: 'Alta velocidade e dano rápido. Limpa ondas de monstros com agilidade para maximizar abates/h.'
      };
    }

    // PvP / Boss: sobrevivência pesada
    if ((b.hp >= 75 && defesas >= 170) || (defesas >= 200) || (b.speed <= 65 && defesas >= 160)) {
      return {
        tag: 'pvp',
        titulo: '🛡️ Especialista em PvP & Bosses',
        desc: 'Grande resistência física e especial. Aguenta trocas duras de dano e sobrevive a golpes super efetivos.'
      };
    }

    // Heurística secundária:
    if (dano >= b.def && b.speed >= 75) {
      return {
        tag: 'farm',
        titulo: '⚡ Bom para Farm',
        desc: 'Foco ofensivo e ritmo veloz para avançar em hunts.'
      };
    }

    return {
      tag: 'pvp',
      titulo: '🛡️ Bom para PvP / Tanque',
      desc: 'Mais focado em aguentar dano e sobrevivência.'
    };
  }

  function classificarFuncao(bases) {
    const b = basesDe(bases);
    const hp = b.hp;
    const defTot = b.def + b.spDef;
    const atk = b.atk;
    const spAtk = b.spAtk;
    const speed = b.speed;
    const bulk = hp + defTot;

    // Tank / Muralha (focado em absorção e sobrevivência massiva)
    const ehTank = ((bulk >= 290 && atk < 125 && spAtk < 125) ||
                    (hp >= 120 && defTot >= 140) ||
                    (defTot >= 220 && atk < 110) ||
                    (hp >= 80 && defTot >= 190 && speed <= 60 && atk < 115) ||
                    (b.def >= 130 && atk < 95) ||
                    (b.spDef >= 130 && spAtk < 95));

    if (ehTank) {
      const subtipo = b.def >= b.spDef + 30 ? 'Tank Físico' : b.spDef >= b.def + 30 ? 'Tank Especial' : 'Tank Misto';
      return {
        id: 'tank',
        nome: 'Tank / Muralha',
        rotulo: '🛡️ Tank',
        subtipo,
        desc: 'Alta absorção de dano, sustentação e sobrevivência para o time.'
      };
    }

    const diffAtk = spAtk - atk;
    if (diffAtk >= 15) {
      return {
        id: 'dano_spatk',
        nome: 'Dano Especial',
        rotulo: '🔮 Dano Especial',
        subtipo: speed >= 100 ? 'Sweeper Especial' : 'Atacante Especial',
        desc: 'Focado em alto Ataque Especial para causar grande dano à distância.'
      };
    }

    if (diffAtk <= -15) {
      return {
        id: 'dano_atk',
        nome: 'Dano Físico',
        rotulo: '⚔️ Dano Físico',
        subtipo: speed >= 100 ? 'Sweeper Físico' : 'Atacante Físico',
        desc: 'Focado em alto Ataque Físico para pressão ofensiva pesada.'
      };
    }

    return {
      id: 'dano_misto',
      nome: 'Dano Misto',
      rotulo: '⚡ Dano Misto',
      subtipo: 'Atacante Híbrido',
      desc: 'Versátil, atacando com força tanto física quanto especial.'
    };
  }

  const TIERS_MAIN_NASCIMENTO = [
    { min: 1000, id: 'shiny_insano', rotulo: 'Shiny Insano', faixa: '≥ 1000', cor: '#f43f5e', ehMain: true },
    { min: 900, id: 'shiny_muito_bom', rotulo: 'Shiny Muito Bom', faixa: '900–999', cor: '#c084fc', ehMain: true },
    { min: 800, id: 'shiny_bom', rotulo: 'Shiny Bom', faixa: '800–899', cor: '#22d3ee', ehMain: true },
    { min: 700, id: 'shiny_ok', rotulo: 'Shiny Ok', faixa: '700–799', cor: '#a3e635', ehMain: true },
    { min: 600, id: 'shiny_ruim', rotulo: 'Shiny Ruim', faixa: '600–699', cor: '#f59e0b', ehMain: true },
    { min: 500, id: 'muito_bom', rotulo: 'Muito Bom', faixa: '500–599', cor: '#4ade80', ehMain: true },
    { min: 400, id: 'ok', rotulo: 'Ok', faixa: '400–499', cor: '#38bdf8', ehMain: false },
    { min: 0, id: 'ruim', rotulo: 'Ruim', faixa: '≤ 399', cor: '#94a3b8', ehMain: false }
  ];

  function classificarValorTierMain(valor) {
    const v = Math.round(Number(valor) || 0);
    return TIERS_MAIN_NASCIMENTO.find((t) => v >= t.min) || TIERS_MAIN_NASCIMENTO[TIERS_MAIN_NASCIMENTO.length - 1];
  }

  function classificarTierMainNascimento(pk) {
    if (!pk) return null;
    const aval = pk.melhorFormaFinal ? pk : avaliarPokemon(pk);
    const forma = aval?.melhorFormaFinal;
    const bases = forma?.bases || (pk.bases ? basesDe(pk.bases) : null);
    if (!bases) return null;
    const funcao = aval?.funcao || classificarFuncao(bases);
    const ivs = pk.ivs || (pk.ivTotal != null || pk.iv != null ? ivsDeSoma(pk.ivTotal ?? pk.iv) : ivsDeSoma(96));
    const q = Math.min(1.8, Math.max(0.8, Number(pk.qualidade ?? pk.quality) || 1));
    const p = Math.min(5, Math.max(1, Math.round(Number(pk.potencia) || 1)));
    const shiny = Boolean(pk.shiny || pk.isShiny);
    const mult = multDeNascenca(p, shiny);

    const ivAtk = Number(ivs.atk ?? 16);
    const ivSpAtk = Number(ivs.spAtk ?? ivs.spatk ?? 16);
    const atk = Math.round((Number(bases.atk) + 2 * ivAtk) * (q ** EXPO_QUALIDADE.atk) * mult);
    const spAtk = Math.round((Number(bases.spAtk) + 2 * ivSpAtk) * (q ** EXPO_QUALIDADE.spAtk) * mult);

    let valor = Math.max(atk, spAtk);
    let statChave = atk >= spAtk ? 'ATK' : 'SP.ATK';
    if (funcao.id === 'dano_atk') {
      valor = atk;
      statChave = 'ATK';
    } else if (funcao.id === 'dano_spatk') {
      valor = spAtk;
      statChave = 'SP.ATK';
    }

    const tier = classificarValorTierMain(valor);
    return {
      ...tier,
      valor,
      statChave,
      atk,
      spAtk,
      funcao,
      formaNome: forma?.nome || pk.nome || 'Pokémon'
    };
  }

  function analisarSinergiaStats(pk, criterios = {}) {
    if (!pk) return { aprovado: false, motivo: 'Pokémon inexistente' };
    const aval = avaliarPokemon(pk);
    if (!aval) return { aprovado: false, motivo: 'Falha ao avaliar' };

    const forma = aval.melhorFormaFinal;
    const bases = forma.bases || REF_BASE;
    const funcao = aval.funcao || classificarFuncao(bases);
    const ivs = pk.ivs || {};

    const minNota = Number(criterios.notaProjetadaMin ?? criterios.notaMin ?? 0);
    const minIvChave = Number(criterios.ivChaveMin ?? criterios.ivMin ?? 0);
    const minAtkNasc = Number(criterios.atkNascimentoMin) || 0;
    const funcaoDesejada = criterios.funcaoDesejada || '';

    // 1. Filtro de Função
    if (funcaoDesejada && funcaoDesejada !== 'qualquer' && funcao.id !== funcaoDesejada) {
      return {
        aprovado: false,
        motivo: `Função incompatível: é ${funcao.rotulo}, desejado ${funcaoDesejada}`,
        notaFinal: aval.notaFinal,
        funcao,
        formaFinalNome: forma.nome
      };
    }

    // 2. Filtro de Nota Projetada (ex: 3.3+)
    if (minNota > 0 && aval.notaFinal < minNota) {
      return {
        aprovado: false,
        motivo: `Nota final ${aval.notaFinal} abaixo do mínimo (${minNota})`,
        notaFinal: aval.notaFinal,
        funcao,
        formaFinalNome: forma.nome
      };
    }

    // 3. Filtro de IVs Chave (ex: 28+ no atributo principal da função)
    let ivPrincipal = 0;
    let nomeIvPrincipal = '';
    let ivsOk = true;

    if (funcao.id === 'tank') {
      const hp = Number(ivs.hp) || 0;
      const def = Number(ivs.def) || 0;
      const spDef = Number(ivs.spDef) || 0;
      ivPrincipal = Math.min(hp, def, spDef);
      nomeIvPrincipal = 'HP/DEF/SP.DEF';
      if (minIvChave > 0) {
        ivsOk = (hp >= minIvChave) && (def >= minIvChave) && (spDef >= minIvChave);
      }
    } else if (funcao.id === 'dano_spatk') {
      ivPrincipal = Number(ivs.spAtk) || 0;
      nomeIvPrincipal = 'Sp. Atk';
      if (minIvChave > 0) ivsOk = ivPrincipal >= minIvChave;
    } else if (funcao.id === 'dano_atk') {
      ivPrincipal = Number(ivs.atk) || 0;
      nomeIvPrincipal = 'Ataque';
      if (minIvChave > 0) ivsOk = ivPrincipal >= minIvChave;
    } else {
      const maxAtk = Math.max(Number(ivs.atk) || 0, Number(ivs.spAtk) || 0);
      ivPrincipal = maxAtk;
      nomeIvPrincipal = (Number(ivs.spAtk) >= Number(ivs.atk)) ? 'Sp. Atk' : 'Ataque';
      if (minIvChave > 0) ivsOk = maxAtk >= minIvChave;
    }

    if (!ivsOk) {
      return {
        aprovado: false,
        motivo: `IV de ${nomeIvPrincipal} (${ivPrincipal}/32) abaixo do mínimo (${minIvChave})`,
        notaFinal: aval.notaFinal,
        funcao,
        formaFinalNome: forma.nome,
        ivPrincipal
      };
    }

    const tierMain = classificarTierMainNascimento({ ...pk, melhorFormaFinal: forma, funcao });
    if (minAtkNasc > 0 && (!tierMain || tierMain.valor < minAtkNasc)) {
      return {
        aprovado: false,
        motivo: `${tierMain?.statChave || 'ATK/SP.ATK'} de nascimento (${tierMain?.valor ?? 0}) abaixo do mínimo para Main (${minAtkNasc})`,
        notaFinal: aval.notaFinal,
        funcao,
        formaFinalNome: forma.nome,
        ivPrincipal,
        tierMain
      };
    }

    const extraMain = tierMain ? ` · ${tierMain.statChave} Nasc ${tierMain.valor} (${tierMain.rotulo})` : '';
    const resumoFormatado = `${forma.nome} · Nota: ${aval.notaFinal} · Função: ${funcao.rotulo} · ${nomeIvPrincipal} ${ivPrincipal}/32 (HP ${ivs.hp || 0}, Spd ${ivs.speed || 0})${extraMain}`;

    return {
      aprovado: true,
      notaFinal: aval.notaFinal,
      funcao,
      formaFinalNome: forma.nome,
      ivPrincipal,
      nomeIvPrincipal,
      tierMain,
      resumoFormatado,
      stats: ivs
    };
  }

  function obterDestinosEvolucao(speciesId) {
    const esp = ESPECIES[speciesId];
    if (!esp) return [];
    const saida = [];
    const add = (para) => {
      if (para && para > 0 && para < 3000 && !saida.includes(para) && ESPECIES[para]) {
        saida.push(para);
      }
    };
    if (EVOLUCOES_RAMIFICADAS[speciesId]) {
      for (const r of EVOLUCOES_RAMIFICADAS[speciesId]) add(r.para);
    }
    if (esp.evolvesToId) add(esp.evolvesToId);
    return saida;
  }

  function obterFormasFinais(speciesId) {
    const esp = ESPECIES[speciesId];
    if (!esp) return [];
    const vistos = new Set();
    const finais = new Map();

    function dfs(currId, ehRaiz) {
      if (vistos.has(currId)) return;
      vistos.add(currId);
      const dests = obterDestinosEvolucao(currId);
      if (dests.length === 0) {
        finais.set(currId, ESPECIES[currId]);
        return;
      }
      for (const d of dests) {
        dfs(d, false);
      }
    }

    dfs(speciesId, true);
    return [...finais.values()];
  }

  function calcularMetricasCombate(stats, { shiny = false, vocacao = null } = {}) {
    const dano = Math.max(Number(stats.atk) || 0, Number(stats.spAtk) || 0);
    const speed = Number(stats.speed) || 0;
    const hp = Number(stats.hp) || 0;
    const def = Math.round(((Number(stats.def) || 0) + (Number(stats.spDef) || 0)) / 2);
    const hpCombate = Math.round(hp * 12);
    const poderCombate = Math.round(dano * 1.5 + speed * 1.0 + hp * 0.4 + def * 0.4);
    const poderFarm = Math.round((dano * 2.0 + speed * 1.5) * (shiny ? 1.5 : 1.0) * (vocacao?.tag === 'farm' ? 1.2 : 1.0));
    return { dano, speed, hp, def, hpCombate, poderCombate, poderFarm };
  }

  function projetarCombateNivel({ speciesId = 0, bases = null, tipos = [], attacks = [], ivs, iv, qualidade = 1, potencia = 1, shiny = false, nivel = 100 } = {}) {
    const esp = speciesId ? ESPECIES[Number(speciesId)] : null;
    const b = bases ? basesDe(bases) : (esp ? basesDe({
      hp: esp.baseHp, atk: esp.baseAtk, def: esp.baseDef,
      spAtk: esp.baseSpAtk, spDef: esp.baseSpDef, speed: esp.baseSpeed
    }) : REF_BASE);
    const nv = Math.max(1, Math.round(Number(nivel) || 100));
    const stats = calcularStatsNivel({ ivs, iv, qualidade, potencia, shiny, bases: b, nivel: nv });
    const vocacao = classificarVocacao(b);
    const funcao = classificarFuncao(b);
    const metricas = calcularMetricasCombate(stats, { shiny, vocacao });
    const tierMain = classificarTierMainNascimento({ bases: b, ivs, ivTotal: iv, qualidade, potencia, shiny, funcao });

    const tiposLista = (Array.isArray(tipos) && tipos.length ? tipos : (esp?.tipos || []))
      .map((t) => String(t).toUpperCase());
    const ivVel = Number(ivs?.speed ?? 16);
    // Estima dano/DPS bruto contra um alvo neutro do mesmo nível usando a fórmula base de dano do PvE.
    const defAlvoRef = Math.max(1, Math.round((80 + 32) * (nv / 100)));
    let melhorGolpe = null;
    for (const g of Array.isArray(attacks) ? attacks : []) {
      if (!g || (Number(g.learnLevel) || 1) > nv) continue;
      const pw = Math.max(15, Number(g.power) || 40);
      const fisico = g.category !== 'SPECIAL';
      const statAtq = fisico ? stats.atk : stats.spAtk;
      const stab = tiposLista.includes(String(g.type || '').toUpperCase());
      const danoHit = Math.max(1, Math.round((((2 * nv / 5 + 2) * pw * Math.max(1, statAtq)) / defAlvoRef / 50 + 2) * (stab ? 1.5 : 1)));
      const cdMs = Math.max(400, (Number(g.cooldownMs) || 2000) - ivVel * 40);
      const dps = Math.round((danoHit * 1000) / cdMs);
      if (!melhorGolpe || dps > melhorGolpe.dps) {
        melhorGolpe = { nome: g.name, power: pw, stab, danoHit, cdS: Math.round(cdMs / 100) / 10, dps };
      }
    }

    return {
      nivel: nv,
      stats,
      ...metricas,
      vocacao,
      funcao,
      tierMain,
      melhorGolpe
    };
  }

  function avaliarPokemon(pk) {
    if (!pk) return null;
    const speciesId = Number(pk.speciesId || pk.id || 1);
    const esp = ESPECIES[speciesId] || null;
    const qualidade = Number(pk.quality ?? pk.qualidade) || 1;
    const potencia = Number(pk.potencia) || 1;
    const shiny = Boolean(pk.shiny || pk.isShiny);
    const ivs = pk.ivs || (pk.iv != null ? ivsDeSoma(pk.iv) : null);
    const ivTotal = pk.iv ?? (ivs ? Object.values(ivs).reduce((a, b) => a + Number(b || 0), 0) : null);

    const basesAtuais = esp ? {
      hp: esp.baseHp, atk: esp.baseAtk, def: esp.baseDef,
      spAtk: esp.baseSpAtk, spDef: esp.baseSpDef, speed: esp.baseSpeed
    } : null;
    const notaAtual = pk.nota != null && Number(pk.nota) > 0
      ? Number(pk.nota)
      : (basesAtuais ? calcularNota({ ivs, iv: ivTotal, qualidade, potencia, shiny, bases: basesAtuais, basesAncestrais: esp?.ancestrais }) : 0);

    const formasFinaisRaw = obterFormasFinais(speciesId);
    const formasFinais = formasFinaisRaw.map((f) => {
      const basesFinais = {
        hp: f.baseHp, atk: f.baseAtk, def: f.baseDef,
        spAtk: f.baseSpAtk, spDef: f.baseSpDef, speed: f.baseSpeed
      };
      const notaFinal = calcularNota({
        ivs,
        iv: ivTotal,
        qualidade,
        potencia,
        shiny,
        bases: basesFinais,
        basesAncestrais: f.ancestrais
      });
      const stats100 = calcularStatsNivel({
        ivs,
        iv: ivTotal,
        qualidade,
        potencia,
        shiny,
        bases: basesFinais,
        nivel: 100
      });
      const valeAPena = notaFinal >= NOTA_MINIMA_VALE_A_PENA;

      // Cálculo de Megas para esta forma final
      const listaMegasRaw = MEGAS_POR_DEX[f.id] || [];
      const ancestraisParaMega = [
        { bases: basesFinais, passos: 1 },
        ...(f.ancestrais || []).map((a) => ({ bases: a.bases, passos: a.passos + 1 }))
      ];

      const megas = listaMegasRaw.map((m) => {
        const notaMega = calcularNota({
          ivs,
          iv: ivTotal,
          qualidade,
          potencia,
          shiny,
          bases: m.bases,
          basesAncestrais: ancestraisParaMega
        });
        const statsMega100 = calcularStatsNivel({
          ivs,
          iv: ivTotal,
          qualidade,
          potencia,
          shiny,
          bases: m.bases,
          nivel: 100
        });

        const vocacaoMega = classificarVocacao(m.bases);
        const funcaoMega = classificarFuncao(m.bases);

        // Detecta mudança de papel ofensivo (Físico vs Especial) entre forma normal e Mega
        const normalEhFisico = (basesFinais.atk || 0) >= (basesFinais.spAtk || 0);
        const megaEhFisico = (m.bases.atk || 0) >= (m.bases.spAtk || 0);
        const mudouTipoAtaque = normalEhFisico !== megaEhFisico;

        const statAtaqueNormal = normalEhFisico ? (stats100?.atk || 0) : (stats100?.spAtk || 0);
        const statAtaqueMega = megaEhFisico ? (statsMega100?.atk || 0) : (statsMega100?.spAtk || 0);
        const ivAtaqueUsado = megaEhFisico ? (Number(ivs?.atk) || 16) : (Number(ivs?.spAtk) || 16);
        const ivAtaqueAnterior = normalEhFisico ? (Number(ivs?.atk) || 16) : (Number(ivs?.spAtk) || 16);

        let alertaPegadinha = null;
        let valeAPenaMega = true;

        if (mudouTipoAtaque) {
          if (statAtaqueMega <= statAtaqueNormal || ivAtaqueUsado < 16) {
            valeAPenaMega = false;
            const tipoNovo = megaEhFisico ? 'Físico (Ataque)' : 'Especial (Sp. Atk)';
            const tipoAntigo = normalEhFisico ? 'Físico (Ataque)' : 'Especial (Sp. Atk)';
            alertaPegadinha = `⚠️ PEGADINHA DA MEGA: ${m.nome} muda todos os ataques para ${tipoNovo}, mas este exemplar tem IV ${ivAtaqueUsado} em ${megaEhFisico ? 'ATK' : 'SP.ATK'} (vs IV ${ivAtaqueAnterior} no ${tipoAntigo})! O ataque principal pós-Mega fica mais fraco (${statAtaqueMega} vs ${statAtaqueNormal}). Não vale a pena Mega Evoluir este exemplar!`;
          }
        }

        return {
          id: m.id,
          dex: m.dex,
          nome: m.nome,
          pedra: m.pedra,
          tipos: m.tipos,
          bases: m.bases,
          notaMega,
          stats100: statsMega100,
          vocacaoMega,
          funcaoMega,
          mudouTipoAtaque,
          statAtaqueNormal,
          statAtaqueMega,
          ivAtaqueUsado,
          valeAPenaMega,
          alertaPegadinha
        };
      });

      const vocacao = classificarVocacao(basesFinais);
      const funcao = classificarFuncao(basesFinais);

      return {
        speciesId: f.id,
        nome: f.nome,
        tipos: f.tipos,
        bases: basesFinais,
        notaFinal,
        valeAPena,
        ganhoNota: Math.round((notaFinal - notaAtual) * 1000) / 1000,
        stats100,
        megas,
        vocacao,
        funcao
      };
    });

    formasFinais.sort((a, b) => b.notaFinal - a.notaFinal);
    const melhorFormaFinal = formasFinais[0] || {
      speciesId,
      nome: esp?.nome || pk.nome || 'Pokémon',
      tipos: esp?.tipos || [],
      bases: basesAtuais,
      notaFinal: notaAtual,
      valeAPena: notaAtual >= NOTA_MINIMA_VALE_A_PENA,
      ganhoNota: 0,
      megas: [],
      vocacao: classificarVocacao(basesAtuais || REF_BASE),
      funcao: classificarFuncao(basesAtuais || REF_BASE)
    };

    const ehFormaFinal = formasFinais.length === 1 && formasFinais[0].speciesId === speciesId;
    const valeAPena = melhorFormaFinal.notaFinal >= NOTA_MINIMA_VALE_A_PENA;

    const nivel = Math.max(1, Number(pk.nivel || pk.level || 1));
    const statsAtuais = calcularStatsNivel({
      ivs,
      iv: ivTotal,
      qualidade,
      potencia,
      shiny,
      bases: basesAtuais || REF_BASE,
      nivel
    });
    const mAtuais = calcularMetricasCombate(statsAtuais, { shiny, vocacao: melhorFormaFinal.vocacao });
    const danoAtual = mAtuais.dano;
    const speedAtual = mAtuais.speed;
    const hpAtual = mAtuais.hp;
    const defAtual = mAtuais.def;
    const poderCombateAtual = mAtuais.poderCombate;
    const poderFarmAtual = mAtuais.poderFarm;

    return {
      id: pk.id,
      speciesId,
      nome: pk.nome || esp?.nome || 'Pokémon',
      nivel,
      statsAtuais,
      danoAtual,
      speedAtual,
      hpAtual,
      defAtual,
      poderCombateAtual,
      poderFarmAtual,
      qualidade,
      potencia,
      shiny,
      ivs,
      ivTotal,
      slot: pk.slot != null ? pk.slot : null,
      naEquipe: pk.slot != null,
      notaAtual: Math.round(notaAtual * 1000) / 1000,
      ehFormaFinal,
      formasFinais,
      melhorFormaFinal,
      notaFinal: melhorFormaFinal.notaFinal,
      valeAPena,
      contaIndex: pk.contaIndex,
      contaNome: pk.contaNome,
      megas: melhorFormaFinal.megas || [],
      temMega: (melhorFormaFinal.megas || []).length > 0,
      vocacao: melhorFormaFinal.vocacao,
      funcao: melhorFormaFinal.funcao,
      resumoFuncao: `${melhorFormaFinal.nome} nota ${melhorFormaFinal.notaFinal} função: ${melhorFormaFinal.funcao.nome}`
    };
  }

  function compararPokemons(pA, pB) {
    if (!pA || !pB) return null;
    const a = pA.melhorFormaFinal ? pA : avaliarPokemon(pA);
    const b = pB.melhorFormaFinal ? pB : avaliarPokemon(pB);

    const diffNotaFinal = Number((a.notaFinal - b.notaFinal).toFixed(3));
    const diffNotaAtual = Number((a.notaAtual - b.notaAtual).toFixed(3));
    const diffQualidade = Number((a.qualidade - b.qualidade).toFixed(3));

    const ivsA = a.ivs || {};
    const ivsB = b.ivs || {};
    const ivDiffs = {};
    for (const k of STAT_KEYS) {
      const vA = Number(ivsA[k]) || 0;
      const vB = Number(ivsB[k]) || 0;
      ivDiffs[k] = {
        a: vA,
        b: vB,
        diff: vA - vB,
        vencedor: vA > vB ? 'a' : vA < vB ? 'b' : 'empate'
      };
    }

    let vencedor = 'empate';
    if (diffNotaFinal > 0.02) vencedor = 'a';
    else if (diffNotaFinal < -0.02) vencedor = 'b';
    else if ((a.ivTotal || 0) > (b.ivTotal || 0)) vencedor = 'a';
    else if ((a.ivTotal || 0) < (b.ivTotal || 0)) vencedor = 'b';

    let resumo = '';
    const melhor = vencedor === 'a' ? a : b;
    const pior = vencedor === 'a' ? b : a;
    const diffPositiva = Math.abs(diffNotaFinal);

    if (vencedor === 'empate') {
      resumo = `Empate técnico! Ambos têm notas finais e potenciais muito equivalentes (${a.notaFinal.toFixed(2)} vs ${b.notaFinal.toFixed(2)}).`;
    } else {
      resumo = `🏆 ${melhor.nome} (#${melhor.speciesId}) é superior com +${diffPositiva.toFixed(2)} de nota projetada final. Ideal para a função ${melhor.funcao?.rotulo || 'Geral'}.`;
    }

    return {
      a,
      b,
      diffNotaFinal,
      diffNotaAtual,
      diffQualidade,
      ivDiffs,
      vencedor,
      resumo
    };
  }

  function sugerirEquipe(listaPokemons, opcoes = {}) {
    if (!Array.isArray(listaPokemons) || !listaPokemons.length) {
      return {
        slots: [],
        farmLead: null,
        farmLeadAtual: null,
        farmLeadPotencial: null,
        comparativoFarm: null,
        notaMedia: 0,
        tier: 'Nenhum',
        motivoFarm: 'Nenhum Pokémon disponível para formar equipe.',
        motivoFarmAtual: '',
        motivoFarmPotencial: '',
        modo: 'atual'
      };
    }

    const avaliados = listaPokemons.map((p) => (p.melhorFormaFinal ? p : avaliarPokemon(p)));
    const modo = opcoes && opcoes.modo === 'potencial' ? 'potencial' : 'atual';

    // 1. Pontuação para Lead de Farm Atual (Poder e dano real imediato no nível atual do monstro)
    const pontuarFarmAtual = (p) => {
      let score = Number(p.poderFarmAtual) || 0;
      if (p.vocacao?.tag === 'farm') score *= 1.25;
      if (p.funcao?.id === 'dano_spatk' || p.funcao?.id === 'dano_atk') score *= 1.15;
      // Pequeno bônus de qualidade e potência
      score *= (Number(p.qualidade) || 1.0) ** 0.5;
      return score;
    };

    // 2. Pontuação para Lead de Farm Projetado (Potencial máximo no Lv 100+ se upado no mesmo patamar)
    const pontuarFarmPotencial = (p) => {
      const ivs = p.ivs || {};
      const bases = p.melhorFormaFinal?.bases || p.bases || {};
      const isSpAtk = (Number(bases.spAtk) || 0) >= (Number(bases.atk) || 0);
      const atkIvChave = isSpAtk ? (Number(ivs.spAtk) || 0) : (Number(ivs.atk) || 0);
      const speedIv = Number(ivs.speed) || 0;
      const maxAtkBase = Math.max(Number(bases.atk) || 0, Number(bases.spAtk) || 0);
      const speedBase = Number(bases.speed) || 0;

      // A nota final é a medida mestre de qualidade competitiva do monstro (IVs somados + qualidade)
      let score = (p.notaFinal || 1) * 3.5;
      score += (atkIvChave / 32) * 2.5;
      score += (speedIv / 32) * 2.0;
      score += (maxAtkBase / 100) * 1.5;
      score += (speedBase / 100) * 1.5;

      // Penalidade se o monstro tem IV chave de ataque ruim (< 16): não compensa investir recursos nele
      if (atkIvChave < 16) score -= 3.0;

      // Durabilidade básica (HP e Defesa) para não ser papel molhado que morre em 1 hit nas hunts
      const hpBase = Number(bases.hp) || 50;
      const defBase = (Number(bases.def) || 50) + (Number(bases.spDef) || 50);
      score += ((hpBase + defBase / 2) / 100) * 0.8;

      if (p.vocacao?.tag === 'farm') score += 1.5;
      if (p.funcao?.id === 'dano_spatk' || p.funcao?.id === 'dano_atk') score += 1.0;
      if (p.shiny) score += 0.5;
      return score;
    };

    const ordenadosFarmAtual = [...avaliados].sort((x, y) => pontuarFarmAtual(y) - pontuarFarmAtual(x));
    const ordenadosFarmPotencial = [...avaliados].sort((x, y) => pontuarFarmPotencial(y) - pontuarFarmPotencial(x));

    const farmLeadAtual = ordenadosFarmAtual[0];
    const farmLeadPotencial = ordenadosFarmPotencial[0];

    const idDe = (p) => p.uid || `${p.speciesId}:${p.slot}:${p.nivel || 1}:${p.notaFinal}`;

    let motivoFarmAtual = '';
    let motivoFarmPotencial = '';
    let motivoFarm = '';
    let comparativoFarm = null;

    if (idDe(farmLeadAtual) === idDe(farmLeadPotencial)) {
      motivoFarmAtual = `🌾 ${farmLeadAtual.nome} (Nv. ${farmLeadAtual.nivel}) é o Lead Absoluto de Farm! Possui o maior dano real nas hunts atuais (${farmLeadAtual.danoAtual}) e a maior velocidade (${farmLeadAtual.speedAtual}).`;
      motivoFarmPotencial = `⭐ ${farmLeadPotencial.nome} já possui o melhor teto genético projetado da sua coleção (Nota ${farmLeadPotencial.notaFinal.toFixed(2)}).`;
      motivoFarm = `🌾 ${farmLeadAtual.nome} (Nv. ${farmLeadAtual.nivel}) foi eleito o Lead de Farm por apresentar maior velocidade (SPE ${farmLeadAtual.ivs?.speed || 16}/32) e dano real/projetado (Nota ${farmLeadAtual.notaFinal.toFixed(2)}), garantindo menor tempo para derrotar monstros (TTK mínimo).`;
      comparativoFarm = {
        mesmoLead: true,
        leadAtual: { nome: farmLeadAtual.nome, nivel: farmLeadAtual.nivel, dano: farmLeadAtual.danoAtual, speed: farmLeadAtual.speedAtual, poder: farmLeadAtual.poderFarmAtual },
        leadPotencial: { nome: farmLeadPotencial.nome, nivelAtual: farmLeadPotencial.nivel, nota: farmLeadPotencial.notaFinal },
        texto: `🌾 ${farmLeadAtual.nome} (Nv. ${farmLeadAtual.nivel}) é o campeão absoluto: melhor no nível atual e com o maior potencial de farm!`
      };
    } else {
      const nivelAlvo = Math.max(farmLeadAtual.nivel, farmLeadPotencial.nivel, 100);
      const statsProjetados = calcularStatsNivel({
        ivs: farmLeadPotencial.ivs,
        iv: farmLeadPotencial.ivTotal,
        qualidade: farmLeadPotencial.qualidade,
        potencia: farmLeadPotencial.potencia,
        shiny: farmLeadPotencial.shiny,
        bases: farmLeadPotencial.melhorFormaFinal.bases,
        nivel: nivelAlvo
      });
      const danoProjetado = Math.max(statsProjetados.atk, statsProjetados.spAtk);
      const speedProjetada = statsProjetados.speed;
      const danoAtualLead = farmLeadAtual.danoAtual || 1;
      const diffDanoPct = Math.round(((danoProjetado - danoAtualLead) / Math.max(1, danoAtualLead)) * 100);

      motivoFarmAtual = `🌾 Para o Farm Atual: ${farmLeadAtual.nome} (Nv. ${farmLeadAtual.nivel}) é o melhor no momento! Possui maior dano real (${farmLeadAtual.danoAtual}) e velocidade (${farmLeadAtual.speedAtual}) nas hunts hoje devido ao nível elevado.`;
      motivoFarmPotencial = `🚀 Se Upar para o Mesmo Nível: ${farmLeadPotencial.nome} (Nv. ${farmLeadPotencial.nivel}) tem maior potencial! Se você upar ${farmLeadPotencial.nome} até o Nv. ${nivelAlvo} (mesmo nível de ${farmLeadAtual.nome}), ele causará ${diffDanoPct >= 0 ? '+' : ''}${diffDanoPct}% a mais de dano (${danoProjetado} vs ${danoAtualLead}) com Velocidade ${speedProjetada} vs ${farmLeadAtual.speedAtual}, graças aos stats base e IVs superiores (Nota ${farmLeadPotencial.notaFinal.toFixed(2)} vs ${farmLeadAtual.notaFinal.toFixed(2)}).`;
      motivoFarm = `${motivoFarmAtual} | ${motivoFarmPotencial}`;
      comparativoFarm = {
        mesmoLead: false,
        leadAtual: { nome: farmLeadAtual.nome, nivel: farmLeadAtual.nivel, dano: farmLeadAtual.danoAtual, speed: farmLeadAtual.speedAtual, poder: farmLeadAtual.poderFarmAtual },
        leadPotencial: {
          nome: farmLeadPotencial.nome,
          nivelAtual: farmLeadPotencial.nivel,
          nivelComparado: nivelAlvo,
          danoProjetado,
          speedProjetada,
          diffDanoPct,
          nota: farmLeadPotencial.notaFinal
        },
        texto: `Para o farm atual o melhor é ${farmLeadAtual.nome} (Nv. ${farmLeadAtual.nivel}), mas se você upar ${farmLeadPotencial.nome} até o Nv. ${nivelAlvo}, ele causará ${diffDanoPct >= 0 ? '+' : ''}${diffDanoPct}% a mais de dano!`
      };
    }

    const farmLead = modo === 'potencial' ? farmLeadPotencial : farmLeadAtual;

    const escolhidos = new Set();
    const slots = [];

    // Slot 1: Farm / Lead Principal
    escolhidos.add(idDe(farmLead));
    slots.push({
      papelId: 'farm_lead',
      papelNome: '🌾 Farm / Lead Principal',
      descricao: modo === 'atual'
        ? `Líder de ataque no nível atual (Dano: ${farmLead.danoAtual}, Vel: ${farmLead.speedAtual}) para rush de hunts e TTK mínimo.`
        : 'Atacante veloz com alto dano projetado para rush de hunts, farm de XP e lucro de Ouro.',
      pokemon: farmLead,
      upgradeDisponivel: farmLead !== farmLeadPotencial ? {
        nome: farmLeadPotencial.nome,
        nivelAtual: farmLeadPotencial.nivel,
        nota: farmLeadPotencial.notaFinal,
        mensagem: `Se você treinar ${farmLeadPotencial.nome} (Nv. ${farmLeadPotencial.nivel}) até o Nv. ${farmLead.nivel}, ele causará mais dano e assumirá este slot!`
      } : null
    });

    const escolherMelhor = (papelId, papelNome, descricao, filtroFn, pontuacaoFn) => {
      const candidatos = avaliados.filter((p) => !escolhidos.has(idDe(p)));
      if (!candidatos.length) return;

      const pontuar = (p) => {
        if (modo === 'potencial') return (p.notaFinal || 0);
        return pontuacaoFn ? pontuacaoFn(p) : ((p.poderCombateAtual || 0) * 0.7 + (p.notaFinal || 0) * 30);
      };

      let compativeis = candidatos.filter(filtroFn);
      if (!compativeis.length) compativeis = candidatos;

      compativeis.sort((a, b) => pontuar(b) - pontuar(a));
      const match = compativeis[0];

      if (match) {
        escolhidos.add(idDe(match));

        // Procura se há um candidato da mesma função com maior potencial genético para upgrade futuro
        const melhorPotencialMesmaFuncao = candidatos
          .filter(filtroFn)
          .sort((a, b) => (b.notaFinal || 0) - (a.notaFinal || 0))[0];

        let upgradeDisponivel = null;
        if (melhorPotencialMesmaFuncao && idDe(melhorPotencialMesmaFuncao) !== idDe(match) && melhorPotencialMesmaFuncao.notaFinal > match.notaFinal + 0.15) {
          upgradeDisponivel = {
            nome: melhorPotencialMesmaFuncao.nome,
            nivelAtual: melhorPotencialMesmaFuncao.nivel,
            nota: melhorPotencialMesmaFuncao.notaFinal,
            mensagem: `Se você treinar ${melhorPotencialMesmaFuncao.nome} (Nv. ${melhorPotencialMesmaFuncao.nivel}), ele alcançará Nota ${melhorPotencialMesmaFuncao.notaFinal.toFixed(2)} e superará este slot!`
          };
        }

        slots.push({ papelId, papelNome, descricao, pokemon: match, upgradeDisponivel });
      }
    };

    // Slot 2: Tank Principal
    escolherMelhor(
      'tank_principal',
      '🛡️ Tank Principal',
      'Muralha defensiva com alto HP e Defesa para segurar chefes e hunts perigosas.',
      (p) => p.funcao?.id === 'tank',
      (p) => (p.hpAtual * 1.5 + p.defAtual * 2.0) + (p.notaFinal * 50)
    );

    // Slot 3: Tank Secundário / Suporte
    escolherMelhor(
      'tank_secundario',
      '🛡️ Tank Secundário / Suporte',
      'Segunda linha defensiva ou suporte para garantir estabilidade da equipe.',
      (p) => p.funcao?.id === 'tank',
      (p) => (p.hpAtual * 1.2 + p.defAtual * 1.8) + (p.notaFinal * 50)
    );

    // Slot 4: Dano Especial (Sp. Atk)
    escolherMelhor(
      'dano_spatk',
      '🔮 Dano Especial (Sp. Atk)',
      'Explosão de dano mágico/especial para derreter oponentes com fraqueza elemental.',
      (p) => p.funcao?.id === 'dano_spatk',
      (p) => (p.statsAtuais.spAtk * 2.0 + p.statsAtuais.speed * 1.2) + (p.notaFinal * 50)
    );

    // Slot 5: Dano Físico (Ataque)
    escolherMelhor(
      'dano_atk',
      '⚔️ Dano Físico (Ataque)',
      'Ataque físico devastador para derrubar alvos com baixa defesa física.',
      (p) => p.funcao?.id === 'dano_atk',
      (p) => (p.statsAtuais.atk * 2.0 + p.statsAtuais.speed * 1.2) + (p.notaFinal * 50)
    );

    // Slot 6: Versátil / Coringa / Mega
    escolherMelhor(
      'versatil',
      '⚡ Versátil / Coringa / Mega',
      'Fechamento de time flexível ou usuário de Mega Evolução de alta nota.',
      (p) => p.temMega || p.funcao?.id === 'dano_misto' || p.notaFinal >= 3.5,
      (p) => (p.poderCombateAtual * 1.5) + (p.notaFinal * 50)
    );

    // Se ainda restarem slots vazios até 6 (caso a coleção tenha menos funções distintas)
    while (slots.length < 6 && slots.length < avaliados.length) {
      escolherMelhor(
        `extra_${slots.length + 1}`,
        `⭐ Reforço #${slots.length + 1}`,
        'Destaque competitivo para compor a equipe.',
        () => true,
        (p) => (p.poderCombateAtual * 1.0) + (p.notaFinal * 50)
      );
    }

    const notas = slots.map((s) => s.pokemon.notaFinal || 0);
    const notaMedia = notas.length ? Number((notas.reduce((acc, v) => acc + v, 0) / notas.length).toFixed(3)) : 0;

    let tier = 'Tier B';
    if (notaMedia >= 3.7) tier = 'Tier S+ (Competitiva de Elite)';
    else if (notaMedia >= 3.5) tier = 'Tier S (Equipe Muito Forte)';
    else if (notaMedia >= 3.3) tier = 'Tier A (Equipe Sólida)';

    return {
      slots,
      farmLead,
      farmLeadAtual,
      farmLeadPotencial,
      comparativoFarm,
      notaMedia,
      tier,
      motivoFarm,
      motivoFarmAtual,
      motivoFarmPotencial,
      modo
    };
  }

  const COTACAO_COINS_POR_GEMA = 2_400_000;

  function estimarValorMercado(pk, precoCompra = 0) {
    if (!pk) return null;
    const p = pk.melhorFormaFinal ? pk : (avaliarPokemon(pk) || pk);

    const notaInformada = Math.max(Number(pk.notaFinal) || 0, Number(pk.nota) || 0, Number(pk.notaAtual) || 0);
    const notaCalculada = Number(p.notaFinal || p.melhorFormaFinal?.notaFinal || p.notaAtual || p.nota || 0);
    const nota = Math.max(notaInformada, notaCalculada) || 2.5;
    const qualidade = Number(p.qualidade ?? p.quality ?? 1.0);
    const potencia = Number(p.potencia ?? 1);
    const shiny = Boolean(p.shiny || p.isShiny);
    const ivs = p.ivs || {};

    // 1. Base por Faixa de Nota Competitiva
    let baseMinCoins = 6_000_000;
    let baseMaxCoins = 14_000_000;

    if (nota >= 3.7) {
      // Tier S+ (Elite)
      baseMinCoins = 90_000_000;
      baseMaxCoins = 160_000_000;
    } else if (nota >= 3.5) {
      // Tier S (Muito Forte / Vale a Pena)
      baseMinCoins = 58_000_000;
      baseMaxCoins = 85_000_000;
    } else if (nota >= 3.3) {
      // Tier A (Forte / Exemplo do Hypno 42M -> 45M a 50M)
      baseMinCoins = 42_000_000;
      baseMaxCoins = 50_000_000;
    } else if (nota >= 3.1) {
      // Tier B+
      baseMinCoins = 22_000_000;
      baseMaxCoins = 36_000_000;
    } else if (nota >= 2.8) {
      // Tier B
      baseMinCoins = 12_000_000;
      baseMaxCoins = 22_000_000;
    }

    // 2. Multiplicadores de Qualidade e Potência
    let mult = 1.0;
    if (qualidade >= 1.45) mult += 0.35;
    else if (qualidade >= 1.35) mult += 0.20;
    else if (qualidade >= 1.20) mult += 0.10;

    if (potencia >= 5) mult += 0.50;
    else if (potencia === 4) mult += 0.30;
    else if (potencia === 3) mult += 0.15;
    else if (potencia === 2) mult += 0.05;

    // IVs Altos (>= 28)
    const ivsAltos = Object.values(ivs).filter((v) => Number(v) >= 28).length;
    if (ivsAltos >= 4) mult += 0.30;
    else if (ivsAltos >= 2) mult += 0.15;
    else if (ivsAltos >= 1) mult += 0.05;

    // Shiny multiplica por 2.8x
    if (shiny) mult *= 2.8;

    let minCoins = Math.round((baseMinCoins * mult) / 1_000_000) * 1_000_000;
    let maxCoins = Math.round((baseMaxCoins * mult) / 1_000_000) * 1_000_000;

    // 3. Ajuste se preço de compra informado (ex.: comprei por 42M, revendo por 45M a 50M)
    const pc = Number(precoCompra) || 0;
    if (pc > 0) {
      const margemMin = Math.round(pc * 1.08 / 1_000_000) * 1_000_000;
      const margemMax = Math.round(pc * 1.20 / 1_000_000) * 1_000_000;
      minCoins = Math.max(minCoins, margemMin);
      maxCoins = Math.max(maxCoins, margemMax, minCoins + 2_000_000);
    }

    if (maxCoins < minCoins) maxCoins = minCoins + 2_000_000;

    // 4. Conversão para Gemas
    const minGemas = Math.max(1, Math.round(minCoins / COTACAO_COINS_POR_GEMA));
    const maxGemas = Math.max(minGemas, Math.round(maxCoins / COTACAO_COINS_POR_GEMA));

    const fmtCoinsCurto = (v) => {
      if (v >= 1_000_000) {
        const m = v / 1_000_000;
        return Number.isInteger(m) ? `${m}M` : `${m.toFixed(1)}M`;
      }
      return `${Math.round(v / 1000)}k`;
    };

    const textoCoins = `${fmtCoinsCurto(minCoins)} – ${fmtCoinsCurto(maxCoins)} Coins`;
    const textoGemas = minGemas === maxGemas ? `${minGemas} Gemas` : `${minGemas} – ${maxGemas} Gemas`;
    const resumo = `${textoCoins} ou ${textoGemas}`;

    return {
      minCoins,
      maxCoins,
      minGemas,
      maxGemas,
      textoCoins,
      textoGemas,
      resumo,
      cotacaoGemaCoins: COTACAO_COINS_POR_GEMA
    };
  }

  const TAXA_MERCADO_PADRAO = 15; // 15% de taxa cobrada pelo mercado do jogo

  function calcularPrecoVendaFlip({
    precoCompra,
    margemPct = 15,
    taxaMercadoPct = TAXA_MERCADO_PADRAO,
    moeda = 'gold',
    pokemon = null
  }) {
    let pc = Number(precoCompra) || 0;
    const m = Math.max(1, Number(margemPct) || 15);
    const t = Math.max(0, Math.min(50, Number(taxaMercadoPct) || TAXA_MERCADO_PADRAO));
    const ehGemas = moeda === 'orb';

    // 1. Preço de venda calculado estritamente pela margem sobre o custo de compra na respectiva moeda
    const divisor = Math.max(0.01, 1 - (t / 100));
    const lucroLiquidoDesejado = pc * (m / 100);
    const valorLiquidoDesejado = pc + lucroLiquidoDesejado;
    const precoBrutoMargem = pc > 0 ? (valorLiquidoDesejado / divisor) : 0;

    // 2. Piso e Teto Reais de Mercado (Valuation pela Espécie, Nota Competitiva, Qualidade, Potência, IVs e Shiny)
    let pisoMercado = 0;
    let tetoMercado = 0;
    let estMercado = null;

    if (pokemon) {
      const pcParaEst = ehGemas ? (pc * COTACAO_COINS_POR_GEMA) : pc;
      estMercado = estimarValorMercado(pokemon, pcParaEst);
      if (estMercado) {
        pisoMercado = ehGemas ? (estMercado.minGemas || 0) : (estMercado.minCoins || 0);
        tetoMercado = ehGemas ? (estMercado.maxGemas || 0) : (estMercado.maxCoins || 0);
      }
    }

    // REGRA DE OURO DO FLIP (Paridade Estrita de Moedas):
    // Se comprou em Gemas, vende em Gemas com piso em Gemas!
    // Se comprou em Coins, vende em Coins com piso em Coins!
    // NUNCA anunciar abaixo do Piso Real de Mercado!
    let precoVendaSugerido = Math.max(ehGemas ? Math.ceil(precoBrutoMargem) : Math.round(precoBrutoMargem), pisoMercado);

    if (precoVendaSugerido <= 0 && pisoMercado > 0) {
      precoVendaSugerido = pisoMercado;
    }

    if (!ehGemas && precoVendaSugerido >= 1_000_000) {
      precoVendaSugerido = Math.round(precoVendaSugerido / 100_000) * 100_000;
    }

    const taxaPaga = Math.round(precoVendaSugerido * (t / 100));
    const valorLiquidoRecebido = precoVendaSugerido - taxaPaga;
    const lucroLiquidoReal = valorLiquidoRecebido - pc;
    const margemRealPct = pc > 0 ? Number(((lucroLiquidoReal / pc) * 100).toFixed(1)) : m;

    const fmtMoeda = (val) => {
      if (ehGemas) return `${Math.round(val)} Gemas`;
      if (val >= 1_000_000) {
        const mi = val / 1_000_000;
        return Number.isInteger(mi) ? `${mi}M Coins` : `${mi.toFixed(1)}M Coins`;
      }
      return `${Number(val).toLocaleString('pt-BR')} Coins`;
    };

    return {
      precoCompra: pc,
      margemPct: m,
      taxaMercadoPct: t,
      pisoMercado,
      tetoMercado,
      estimativaMercado: estMercado,
      lucroLiquidoDesejado,
      precoVendaSugerido,
      taxaPaga,
      valorLiquidoRecebido,
      lucroLiquidoReal,
      margemRealPct,
      textoPrecoVenda: fmtMoeda(precoVendaSugerido),
      textoLucroLiquido: fmtMoeda(lucroLiquidoReal),
      moeda: ehGemas ? 'orb' : 'gold'
    };
  }

  function analisarDestinoPokemon({ pokemon, equipe = [], margemPct = 15, taxaMercadoPct = TAXA_MERCADO_PADRAO, precoCompra = 0, corteTime = 5, moeda = null }) {
    if (!pokemon) return null;

    const p = pokemon.melhorFormaFinal ? pokemon : (avaliarPokemon(pokemon) || pokemon);

    // BLINDAGEM ESTRITA: Pokémons na Equipe ou na Coleção são 100% INTOCÁVEIS
    const ehEquipe = pokemon.slot != null || pokemon.naEquipe === true || pokemon.inTeam === true || pokemon.equipe === true;
    const ehColecao = Boolean(pokemon.colecao || pokemon.inCollection || pokemon.locked || pokemon.favorito || pokemon.isCollection || pokemon.emColecao);

    if (ehEquipe || ehColecao) {
      const local = ehEquipe ? `Equipe Titular (Slot #${Number(pokemon.slot ?? 0) + 1})` : 'Coleção Protegida';
      return {
        pokemon: p,
        acao: 'MANTER',
        ehUpgrade: true,
        posicaoNoTime: ehEquipe ? (Number(pokemon.slot ?? 0) + 1) : 1,
        corteTime: corteTime || 5,
        motivo: `🛡️ INTOCÁVEL (${local}). Pokémons na equipe ou coleção nunca são colocados à venda! Mova manualmente para o Depot se desejar vender.`,
        membroSubstituido: null,
        flip: null,
        intocavel: true
      };
    }

    const extrairNota = (obj) => {
      if (!obj) return 0;
      if (obj.notaFinal != null) return Number(obj.notaFinal);
      if (obj.nota != null) return Number(obj.nota);
      const av = obj.melhorFormaFinal ? obj : avaliarPokemon(obj);
      return Number(av?.notaFinal || av?.notaAtual || 0);
    };

    const notaP = extrairNota(pokemon);

    const equipeAvaliados = (Array.isArray(equipe) ? equipe : [])
      .map((m) => ({
        ...(m.melhorFormaFinal ? m : (avaliarPokemon(m) || m)),
        nome: m.nome || m.speciesName || 'Pokémon',
        notaFinalCalc: extrairNota(m)
      }))
      .sort((a, b) => b.notaFinalCalc - a.notaFinalCalc);

    const tamanhoEquipe = equipeAvaliados.length;
    const corte = Math.min(Math.max(1, Number(corteTime) || 5), Math.max(tamanhoEquipe, 1));

    // Determina a posição que ele ocuparia no time ordenado (1 a N+1)
    let posicaoNoTime = 1;
    for (let i = 0; i < equipeAvaliados.length; i++) {
      if (notaP < equipeAvaliados[i].notaFinalCalc) {
        posicaoNoTime = i + 2;
      }
    }

    const membroCorte = equipeAvaliados[corte - 1] || null;
    const notaMembroCorte = membroCorte ? membroCorte.notaFinalCalc : 0;
    const membro4 = equipeAvaliados[3] || null;
    const notaMembro4 = membro4 ? membro4.notaFinalCalc : 0;

    let ehUpgrade = false;
    let motivo = '';
    let acao = 'VENDER';

    if (tamanhoEquipe < corte) {
      ehUpgrade = true;
      acao = 'MANTER';
      motivo = `Equipe incompleta (${tamanhoEquipe}/${corte} titulares). MANTER para compor o time!`;
    } else if (posicaoNoTime <= 4 || (membro4 && notaP > notaMembro4)) {
      ehUpgrade = true;
      acao = 'MANTER';
      const superado = membro4 ? `${membro4.nome} (Nota ${notaMembro4.toFixed(2)})` : 'o 4º titular';
      motivo = `Mais forte que o 4º titular! Supera ${superado} com Nota ${notaP.toFixed(2)}. MANTER PARA EQUIPE!`;
    } else if (posicaoNoTime <= corte || (membroCorte && notaP > notaMembroCorte)) {
      ehUpgrade = true;
      acao = 'MANTER';
      const superado = membroCorte ? `${membroCorte.nome} (Nota ${notaMembroCorte.toFixed(2)})` : 'o 5º titular';
      motivo = `Mais forte que o 5º titular (${superado}). MANTER para reserva ou troca tática!`;
    } else {
      ehUpgrade = false;
      acao = 'VENDER';
      const piorTitular = equipeAvaliados[corte - 1];
      const nomePior = piorTitular ? `${piorTitular.nome} (Nota ${piorTitular.notaFinalCalc.toFixed(2)})` : 'os titulares';
      motivo = `Inferior aos ${corte} titulares da equipe (abaixo de ${nomePior}). RECOMENDADO PARA VENDA (FLIP)!`;
    }

    const flip = calcularPrecoVendaFlip({
      precoCompra,
      margemPct,
      taxaMercadoPct,
      moeda: moeda || pokemon.moeda || 'gold',
      pokemon: p
    });

    return {
      pokemon: p,
      acao,
      ehUpgrade,
      posicaoNoTime,
      corteTime: corte,
      motivo,
      membroSubstituido: ehUpgrade ? (equipeAvaliados[corte - 1] || null) : null,
      flip
    };
  }

  function parseNumeroCompacto(txt) {
    const s = String(txt || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!s) return 0;
    const m = s.match(/^([0-9]+(?:[.,][0-9]+)*)(mil|mi|bi|[kmb])?$/i);
    if (!m) return Number(s.replace(/[^\d]/g, '')) || 0;
    let numStr = m[1];
    const suf = (m[2] || '').toLowerCase();
    if (suf) {
      // Com sufixo (ex: 2,1 mi ou 418 mil), ponto/vírgula único é decimal
      numStr = numStr.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
    } else if (/^\d{1,3}(?:\.\d{3})+$/.test(numStr)) {
      // Sem sufixo no formato milhar BR (ex: 1.200 ou 44.000.000)
      numStr = numStr.replace(/\./g, '');
    } else {
      numStr = numStr.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
    }
    const base = parseFloat(numStr) || 0;
    const mult = suf === 'bi' || suf === 'b'
      ? 1e9
      : suf === 'mi' || suf === 'm'
        ? 1e6
        : suf === 'mil' || suf === 'k'
          ? 1e3
          : 1;
    return Math.round(base * mult);
  }

  function projetarTrocaSimulador({ candidato, atual = null, nivelAlvo = 2000, usarFormaFinal = true } = {}) {
    if (!candidato) return null;
    const nvAlvo = Math.max(1, Math.min(500000, Math.round(Number(nivelAlvo) || 2000)));
    const nvCandAtual = Math.max(1, Math.round(Number(candidato.nivelAtual) || 100));
    const avalCand = avaliarPokemon({
      speciesId: candidato.speciesId,
      quality: candidato.qualidade ?? candidato.quality ?? 1,
      potencia: candidato.potencia ?? 1,
      shiny: Boolean(candidato.shiny),
      ivs: candidato.ivs
    });
    if (!avalCand) return null;

    const espOrig = ESPECIES[Number(candidato.speciesId)] || ESPECIES[4];
    const basesOrig = espOrig ? basesDe({
      hp: espOrig.baseHp, atk: espOrig.baseAtk, def: espOrig.baseDef,
      spAtk: espOrig.baseSpAtk, spDef: espOrig.baseSpDef, speed: espOrig.baseSpeed
    }) : REF_BASE;
    const formaAlvo = usarFormaFinal && avalCand.melhorFormaFinal
      ? avalCand.melhorFormaFinal
      : {
          speciesId: espOrig.id,
          nome: espOrig.nome,
          tipos: espOrig.tipos || [],
          bases: basesOrig,
          notaFinal: avalCand.notaAtual,
          megas: avalCand.melhorFormaFinal?.megas || [],
          vocacao: avalCand.vocacao,
          funcao: avalCand.funcao
        };

    const projCandNoAlvo = projetarCombateNivel({
      speciesId: formaAlvo.speciesId,
      bases: formaAlvo.bases,
      tipos: formaAlvo.tipos,
      attacks: candidato.attacks || [],
      ivs: candidato.ivs,
      qualidade: candidato.qualidade ?? candidato.quality ?? 1,
      potencia: candidato.potencia ?? 1,
      shiny: Boolean(candidato.shiny),
      nivel: nvAlvo
    });
    const projCandNaLoja = projetarCombateNivel({
      speciesId: espOrig.id,
      bases: basesOrig,
      ivs: candidato.ivs,
      qualidade: candidato.qualidade ?? candidato.quality ?? 1,
      potencia: candidato.potencia ?? 1,
      shiny: Boolean(candidato.shiny),
      nivel: nvCandAtual
    });

    // Fator de ganho caso o Pokémon comprado ainda vá evoluir para a forma final
    const forçaLoja = Math.max(1, projCandNaLoja.dano * projCandNaLoja.speed);
    const projFinalNoNvLoja = projetarCombateNivel({
      speciesId: formaAlvo.speciesId,
      bases: formaAlvo.bases,
      ivs: candidato.ivs,
      qualidade: candidato.qualidade ?? candidato.quality ?? 1,
      potencia: candidato.potencia ?? 1,
      shiny: Boolean(candidato.shiny),
      nivel: nvCandAtual
    });
    const fatorEvolucao = usarFormaFinal && formaAlvo.speciesId !== espOrig.id
      ? Math.max(1, (projFinalNoNvLoja.dano * projFinalNoNvLoja.speed) / forçaLoja)
      : 1;

    const pveLojaInformado = Number(candidato.poderPveAtual) || 0;
    let pvePorNivelMin = 0;
    let pvePorNivelMax = 0;
    if (pveLojaInformado > 0) {
      const razaoNv = nvAlvo / nvCandAtual;
      pvePorNivelMin = Math.round(pveLojaInformado * (razaoNv ** 2) * fatorEvolucao);
      pvePorNivelMax = Math.round(pveLojaInformado * (razaoNv ** 3) * fatorEvolucao);
    }

    let compAtual = null;
    let pveProporcionalAoAtual = 0;
    let veredito = { classe: 'neutro', titulo: `📊 Projeção no Nv. ${nvAlvo.toLocaleString('pt-BR')}`, detalhe: '' };

    if (atual && (atual.speciesId || atual.bases)) {
      const avalAtual = avaliarPokemon({
        speciesId: atual.speciesId,
        bases: atual.bases,
        quality: atual.qualidade ?? atual.quality ?? 1,
        potencia: atual.potencia ?? 1,
        shiny: Boolean(atual.shiny),
        ivs: atual.ivs,
        nivel: atual.nivel || nvAlvo
      });
      const formaAtualRef = avalAtual?.melhorFormaFinal || { bases: atual.bases || REF_BASE, nome: atual.nome || 'Seu Pokémon', notaFinal: avalAtual?.notaFinal || 0 };
      const projAtualNoAlvo = projetarCombateNivel({
        speciesId: formaAtualRef.speciesId || atual.speciesId,
        bases: formaAtualRef.bases,
        ivs: atual.ivs,
        qualidade: atual.qualidade ?? atual.quality ?? 1,
        potencia: atual.potencia ?? 1,
        shiny: Boolean(atual.shiny),
        nivel: nvAlvo
      });
      const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : 0);
      const diffAtaquePct = pct(projCandNoAlvo.dano, projAtualNoAlvo.dano);
      const diffSpeedPct = pct(projCandNoAlvo.speed, projAtualNoAlvo.speed);
      const diffHpPct = pct(projCandNoAlvo.hpCombate, projAtualNoAlvo.hpCombate);
      const diffDefPct = pct(projCandNoAlvo.def, projAtualNoAlvo.def);
      const diffFarmPct = pct(projCandNoAlvo.poderFarm, projAtualNoAlvo.poderFarm);

      const pveAtualInf = Number(atual.poderPve) || 0;
      if (pveAtualInf > 0 && projAtualNoAlvo.dano > 0 && projAtualNoAlvo.speed > 0) {
        const nvAtualReal = Math.max(1, Number(atual.nivel) || nvAlvo);
        const razaoNvAtual = nvAlvo / nvAtualReal;
        const pveAtualNoNvAlvo = pveAtualInf * (razaoNvAtual ** 2.5);
        const razaoForca = (projCandNoAlvo.dano * projCandNoAlvo.speed) / (projAtualNoAlvo.dano * projAtualNoAlvo.speed);
        pveProporcionalAoAtual = Math.round(pveAtualNoNvAlvo * razaoForca);
      }

      if (diffAtaquePct >= 5 && diffFarmPct >= 5) {
        veredito = {
          classe: 'aprovado',
          titulo: `✅ COMPENSA TROCAR! (${diffAtaquePct >= 0 ? '+' : ''}${diffAtaquePct}% Ataque · ${diffSpeedPct >= 0 ? '+' : ''}${diffSpeedPct}% Velocidade no Nv. ${nvAlvo.toLocaleString('pt-BR')})`,
          detalhe: `${formaAlvo.nome} supera ${atual.nome || 'seu atual'} quando os dois estão no Nv. ${nvAlvo.toLocaleString('pt-BR')}.`
        };
      } else if (diffAtaquePct <= -5 || diffFarmPct <= -5) {
        veredito = {
          classe: 'caro',
          titulo: `🔴 NÃO COMPENSA TROCAR (${diffAtaquePct >= 0 ? '+' : ''}${diffAtaquePct}% Ataque · ${diffSpeedPct >= 0 ? '+' : ''}${diffSpeedPct}% Velocidade no Nv. ${nvAlvo.toLocaleString('pt-BR')})`,
          detalhe: `${atual.nome || 'Seu Pokémon atual'} continua mais forte no mesmo nível.`
        };
      } else {
        veredito = {
          classe: 'alerta',
          titulo: `🟡 MUITO PARECIDO (${diffAtaquePct >= 0 ? '+' : ''}${diffAtaquePct}% Ataque · ${diffSpeedPct >= 0 ? '+' : ''}${diffSpeedPct}% Velocidade)`,
          detalhe: 'Diferença pequena: só troque se os golpes (AoE/STAB) ou custo valerem muito.'
        };
      }

      compAtual = {
        nome: atual.nome || formaAtualRef.nome || 'Seu Pokémon',
        speciesId: atual.speciesId || formaAtualRef.speciesId,
        nivelOriginal: Number(atual.nivel) || nvAlvo,
        notaFinal: avalAtual?.notaFinal || 0,
        poderPveInformado: pveAtualInf,
        projNoAlvo: projAtualNoAlvo,
        diffAtaquePct,
        diffSpeedPct,
        diffHpPct,
        diffDefPct,
        diffFarmPct
      };
    } else if (Number(atual?.poderPve) > 0 && pvePorNivelMax > 0) {
      const pveAlvo = Number(atual.poderPve);
      if (pvePorNivelMax > pveAlvo * 1.1) {
        veredito = {
          classe: 'aprovado',
          titulo: `✅ PODE SUPERAR SEU ATUAL NO NV. ${nvAlvo.toLocaleString('pt-BR')}`,
          detalhe: `Estimativa de PvE entre ${pvePorNivelMin.toLocaleString('pt-BR')} e ${pvePorNivelMax.toLocaleString('pt-BR')} contra ${pveAlvo.toLocaleString('pt-BR')} do seu atual (selecione seu Pokémon para comparar os stats exatos).`
        };
      } else if (pvePorNivelMax < pveAlvo * 0.9) {
        veredito = {
          classe: 'caro',
          titulo: `🔴 PROVAVELMENTE FICA ABAIXO DO SEU ATUAL NO NV. ${nvAlvo.toLocaleString('pt-BR')}`,
          detalhe: `Projeção até ${pvePorNivelMax.toLocaleString('pt-BR')} vs ${pveAlvo.toLocaleString('pt-BR')} do seu atual.`
        };
      } else {
        veredito = {
          classe: 'alerta',
          titulo: `🟡 PRÓXIMO DO SEU ATUAL NO NV. ${nvAlvo.toLocaleString('pt-BR')}`,
          detalhe: `Projeção próxima de ${pveAlvo.toLocaleString('pt-BR')}. Selecione seu Pokémon acima para comparar ATK, SPE e HP exatos.`
        };
      }
    } else {
      veredito = {
        classe: avalCand.valeAPena ? 'aprovado' : 'alerta',
        titulo: `${formaAlvo.nome} no Nv. ${nvAlvo.toLocaleString('pt-BR')} · Nota ${formaAlvo.notaFinal.toFixed(2)}`,
        detalhe: `Ataque principal ${projCandNoAlvo.dano.toLocaleString('pt-BR')} · Velocidade ${projCandNoAlvo.speed.toLocaleString('pt-BR')} · HP de Combate ${projCandNoAlvo.hpCombate.toLocaleString('pt-BR')}.`
      };
    }

    const megas = (avalCand.melhorFormaFinal?.megas || []).map((m) => {
      const pm = projetarCombateNivel({
        bases: m.bases,
        tipos: m.tipos || [],
        attacks: candidato.attacks || [],
        ivs: candidato.ivs,
        qualidade: candidato.qualidade ?? candidato.quality ?? 1,
        potencia: candidato.potencia ?? 1,
        shiny: Boolean(candidato.shiny),
        nivel: nvAlvo
      });
      const pctAtq = projCandNoAlvo.dano > 0 ? Math.round(((pm.dano - projCandNoAlvo.dano) / projCandNoAlvo.dano) * 100) : 0;
      const pctSpe = projCandNoAlvo.speed > 0 ? Math.round(((pm.speed - projCandNoAlvo.speed) / projCandNoAlvo.speed) * 100) : 0;
      return { ...m, proj: pm, pctAtq, pctSpe };
    });

    return {
      nivelAlvo: nvAlvo,
      nivelLoja: nvCandAtual,
      avaliacao: avalCand,
      formaAlvo,
      projNoAlvo: projCandNoAlvo,
      pveLojaInformado,
      pvePorNivelMin,
      pvePorNivelMax,
      pveProporcionalAoAtual,
      fatorEvolucao,
      compAtual,
      veredito,
      megas
    };
  }

  function parsearFichaTexto(texto) {
    const raw = String(texto || '').trim();
    if (!raw) return null;
    const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const nRaw = norm(raw);

    // Espécie: procura a espécie de nome mais longo presente no texto (ex: Mega Charizard X antes de Charizard)
    let speciesId = null;
    let melhorLen = 0;
    for (const esp of Object.values(ESPECIES)) {
      if (!esp || !esp.nome) continue;
      const nEsp = norm(esp.nome);
      if (nEsp.length > melhorLen) {
        const rx = new RegExp(`(?:^|[^a-z0-9])${nEsp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z0-9])`);
        if (rx.test(nRaw)) {
          melhorLen = nEsp.length;
          speciesId = esp.id;
        }
      }
    }

    const mNv = raw.match(/(?:Nv\.?|N[ií]vel|Lv\.?)\s*(\d+(?:\.\d{3})*)/i);
    const nivel = mNv ? Math.max(1, Number(mNv[1].replace(/\./g, ''))) : 100;

    const mPot = raw.match(/\bP([1-5])\b/i);
    const potencia = mPot ? Number(mPot[1]) : 1;

    const mQual = raw.match(/qualidade\s*[:\-]?\s*([0-9]+[.,][0-9]+)/i);
    const quality = mQual ? Math.max(0.8, Math.min(1.8, parseFloat(mQual[1].replace(',', '.')))) : 1.0;

    const shiny = /✨|\bshiny\b/i.test(raw);
    const tmAoe = /\baoe\b|tm\s*aoe/i.test(raw);
    const tmElemental = /z[\s\-]?move/i.test(raw);

    const extrairIv = (rxLista) => {
      for (const rx of rxLista) {
        const m = raw.match(rx);
        if (m) return Math.max(1, Math.min(32, Number(m[1])));
      }
      return null;
    };

    const ivsBrutos = {
      hp: extrairIv([/(?<![A-Za-z.])HP\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i, /\bIV\s*HP\s*[:\-]?\s*(\d{1,2})/i]),
      atk: extrairIv([/(?<!SP\.?\s*)(?<![A-Za-z.])ATK\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i, /\bAtaque\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i]),
      def: extrairIv([/(?<!SP\.?\s*)(?<![A-Za-z.])DEF\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i, /\bDefesa\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i]),
      spAtk: extrairIv([/\bSP\.?\s*ATK\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i]),
      spDef: extrairIv([/\bSP\.?\s*DEF\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i]),
      speed: extrairIv([/(?<![A-Za-z.])(?:SPD|SPE)\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i, /\bVelocidade\b[\s\S]{0,24}?\bIV\s*(\d{1,2})/i])
    };

    // Formato compacto: 31/31/20/11/23/21
    const mBarra = raw.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{1,2})\/(\d{1,2})\/(\d{1,2})\/(\d{1,2})\b/);
    if (mBarra) {
      const ks = ['hp', 'atk', 'def', 'spAtk', 'spDef', 'speed'];
      ks.forEach((k, idx) => {
        if (ivsBrutos[k] == null) ivsBrutos[k] = Math.max(1, Math.min(32, Number(mBarra[idx + 1])));
      });
    }

    const ivsEncontrados = STAT_KEYS.filter((k) => ivsBrutos[k] != null).length;
    const ivs = { ...ivsBrutos };
    for (const k of STAT_KEYS) if (ivs[k] == null) ivs[k] = 16;

    const mPve = raw.match(/Poder\s+no\s+PvE\s*[\r\n]*\s*⚔?\s*([0-9.,]+\s*(?:mil|mi|bi|[kmb])?)/i);
    const poderPve = mPve ? parseNumeroCompacto(mPve[1]) : 0;

    return {
      speciesId,
      nivel,
      potencia,
      quality,
      shiny,
      tmAoe,
      tmElemental,
      poderPve,
      ivs,
      encontrados: {
        especie: speciesId != null,
        nivel: Boolean(mNv),
        potencia: Boolean(mPot),
        qualidade: Boolean(mQual),
        shiny,
        poderPve: Boolean(mPve && poderPve > 0),
        ivs: ivsEncontrados
      }
    };
  }

  function avaliarCompraOferta({
    speciesId = 4,
    nivel = 100,
    quality = 1.0,
    potencia = 1,
    shiny = false,
    ivs = null,
    tmAoe = false,
    tmElemental = false,
    precoOferecido = 0,
    moeda = 'gold'
  } = {}) {
    const esp = ESPECIES[Number(speciesId)] || ESPECIES[4];
    const ivsNorm = ivs || { hp: 16, atk: 16, def: 16, spAtk: 16, spDef: 16, speed: 16 };
    const avaliacao = avaliarPokemon({
      speciesId: esp.id,
      nome: esp.nome,
      nivel: Number(nivel) || 100,
      quality: Number(quality) || 1.0,
      potencia: Number(potencia) || 1,
      shiny: Boolean(shiny),
      ivs: ivsNorm
    });
    if (!avaliacao) return null;

    const est = estimarValorMercado(avaliacao);
    let minCoins = est ? est.minCoins : 6_000_000;
    let maxCoins = est ? est.maxCoins : 14_000_000;
    if (tmElemental) { minCoins += 25_000_000; maxCoins += 50_000_000; }
    if (tmAoe) { minCoins += 35_000_000; maxCoins += 70_000_000; }

    const minGemas = Math.max(1, Math.round(minCoins / COTACAO_COINS_POR_GEMA));
    const maxGemas = Math.max(minGemas, Math.round(maxCoins / COTACAO_COINS_POR_GEMA));

    const val = Math.max(0, Number(precoOferecido) || 0);
    const precoCoins = moeda === 'orb' ? Math.round(val * COTACAO_COINS_POR_GEMA) : Math.round(val);
    const precoGemas = moeda === 'orb' ? val : Math.round((val / COTACAO_COINS_POR_GEMA) * 10) / 10;

    let veredito = 'JUSTO';
    let titulo = '🟡 Informe o valor oferecido para avaliar';
    let classe = 'neutro';
    let diffPct = 0;

    if (precoCoins > 0) {
      const meio = (minCoins + maxCoins) / 2;
      diffPct = Math.round(((precoCoins - meio) / Math.max(1, meio)) * 100);
      if (precoCoins <= minCoins * 0.9) {
        veredito = 'COMPENSA';
        titulo = `🟢 COMPENSA MUITO! (${Math.abs(diffPct)}% abaixo da média)`;
        classe = 'bom';
      } else if (precoCoins <= maxCoins) {
        veredito = 'JUSTO';
        titulo = '🟢 COMPENSA / PREÇO JUSTO (Dentro da faixa de mercado)';
        classe = 'bom';
      } else if (precoCoins <= maxCoins * 1.25) {
        veredito = 'NEGOCIAR';
        titulo = `🟡 NO LIMITE / NEGOCIAR (+${diffPct}% acima da média)`;
        classe = 'alerta';
      } else {
        veredito = 'CARO';
        titulo = `🔴 NÃO COMPENSA — ESTÁ CARO (+${diffPct}% acima da média)`;
        classe = 'caro';
      }
    }

    const pontosPositivos = [];
    const pontosAtencao = [];
    const notaF = avaliacao.melhorFormaFinal?.notaFinal || avaliacao.notaAtual || 0;

    if (potencia >= 4) pontosPositivos.push(`Potência P${potencia} (${potencia === 5 ? '+100%' : '+25%'} em todos os stats)`);
    else if (potencia === 1) pontosAtencao.push('Potência P1 (sem bônus de potência)');

    if (quality >= 1.45) pontosPositivos.push(`Qualidade ${Number(quality).toFixed(3).replace('.', ',')} (faixa Rara/Épica/Lendária)`);
    else if (quality < 1.0) pontosAtencao.push(`Qualidade ${Number(quality).toFixed(3).replace('.', ',')} (abaixo de 1,00 — fraca)`);

    if (shiny) pontosPositivos.push('Shiny (×3 em todos os stats)');
    else pontosAtencao.push('Não é Shiny (um Shiny P1 já tem ×3 nos stats)');

    if (tmElemental || tmAoe) {
      const tms = [tmElemental ? 'Z-Move' : '', tmAoe ? 'TM AoE' : ''].filter(Boolean).join(' + ');
      pontosPositivos.push(`Já possui ${tms} aplicado(s)`);
    } else {
      pontosAtencao.push('Sem Z-Move e sem TM AoE aplicados');
    }

    if (notaF >= 3.5) pontosPositivos.push(`Nota ${notaF.toFixed(3).replace('.', ',')} (passa do piso 3,5 do Mercado)`);
    else pontosAtencao.push(`Nota ${notaF.toFixed(3).replace('.', ',')} (abaixo do piso 3,5 — difícil de revender sem Shiny/P5)`);

    if (avaliacao.funcao?.id === 'tank') {
      if (ivsNorm.hp >= 28 && ivsNorm.def >= 28 && ivsNorm.spDef >= 28) {
        pontosPositivos.push(`Tank completo: HP (${ivsNorm.hp}), DEF (${ivsNorm.def}) e SP.DEF (${ivsNorm.spDef}) todos ≥ 28`);
      } else {
        pontosAtencao.push(`Para Tank, o ideal é HP, DEF e SP.DEF ≥ 28 (este tem HP ${ivsNorm.hp} / DEF ${ivsNorm.def} / SP.DEF ${ivsNorm.spDef})`);
      }
    }
    if (avaliacao.funcao?.id === 'dano_atk' && ivsNorm.atk < 20) pontosAtencao.push(`ATK IV ${ivsNorm.atk} baixo para atacante físico`);
    if (avaliacao.funcao?.id === 'dano_spatk' && ivsNorm.spAtk < 20) pontosAtencao.push(`SP.ATK IV ${ivsNorm.spAtk} baixo para atacante especial`);
    if (avaliacao.funcao?.id === 'dano_misto' && Math.min(ivsNorm.atk, ivsNorm.spAtk) < 15) {
      pontosAtencao.push(`IV ofensivo desigual (ATK ${ivsNorm.atk} / SP.ATK ${ivsNorm.spAtk})`);
    }

    return {
      avaliacao,
      minCoins,
      maxCoins,
      minGemas,
      maxGemas,
      precoCoins,
      precoGemas,
      veredito,
      titulo,
      classe,
      diffPct,
      pontosPositivos,
      pontosAtencao
    };
  }

  return {
    STAT_KEYS,
    NOTA_MINIMA_VALE_A_PENA,
    COTACAO_COINS_POR_GEMA,
    TAXA_MERCADO_PADRAO,
    ESPECIES,
    EVOLUCOES_RAMIFICADAS,
    MEGAS_POR_DEX,
    basesDe,
    ivsDeSoma,
    somaStatsNascimento,
    calcularStatsNivel,
    projetarCombateNivel,
    projetarTrocaSimulador,
    parseNumeroCompacto,
    fatiasNascimentoPorStat,
    scoreForca,
    limitesScoreEspecie,
    calcularNota,
    classificarVocacao,
    classificarFuncao,
    classificarValorTierMain,
    classificarTierMainNascimento,
    analisarSinergiaStats,
    obterDestinosEvolucao,
    obterFormasFinais,
    avaliarPokemon,
    compararPokemons,
    sugerirEquipe,
    estimarValorMercado,
    calcularPrecoVendaFlip,
    analisarDestinoPokemon,
    parsearFichaTexto,
    avaliarCompraOferta
  };
});
