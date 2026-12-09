import { CARDS, type Archetype, type CardCategory, type Rarity } from './cards';

export const GENERATED_ASSETS = {
  hollowStarSprite: '/src/assets/images/hollow_star_sprite.png',
  titleBackdrop: '/src/assets/images/title_hollow_star_1796445275422.jpg',
  arenaBoard: '/src/assets/images/arena_battle_board_1796445277589.jpg',
  cardBack: '/src/assets/images/card_back_hollow_star_1796445283098.jpg',
  // 3 Legendary Heroes
  heroColosso: '/src/assets/images/hero_colosso_bigorna_1796445279552.jpg',
  heroArauto: '/src/assets/images/hero_arauto_cinza_1796445281143.jpg',
  heroTita: '/src/assets/images/hero_tita_obsidiana_1796445282300.jpg',
  // Batch 1 — 6 Signature Painted Cards
  cardMestreForja: '/src/assets/images/card_mestre_forja_1796453527390.jpg',
  cardLaminaRubra: '/src/assets/images/card_lamina_rubra_1796453528428.jpg',
  cardCaoFuligem: '/src/assets/images/card_cao_fuligem_1796453530770.jpg',
  cardPiraCinzas: '/src/assets/images/card_pira_cinzas_1796453532005.jpg',
  cardGoliasRunico: '/src/assets/images/card_golias_runico_1796453534863.jpg',
  cardQuebraRocha: '/src/assets/images/card_quebra_rocha_1796453534676.jpg',
  // Batch 2 — 6 Priority Painted Cards (15/63 total integrated painted artworks)
  cardSentinelaAco: '/src/assets/images/card_sentinela_aco_1796458618315.jpg',
  cardPlacaTempera: '/src/assets/images/card_placa_tempera_1796458620711.jpg',
  cardEspectroBrasa: '/src/assets/images/card_espectro_brasa_1796458622840.jpg',
  cardMuralhaPedra: '/src/assets/images/card_muralha_pedra_1796458625584.jpg',
  cardCorvoCarniceiro: '/src/assets/images/card_corvo_carniceiro_1796458626684.jpg',
  cardRaposaAstuta: '/src/assets/images/card_raposa_astuta_1796458625807.jpg',
  // Batch 3 — 6 Priority Painted Cards (21/63 total integrated painted artworks)
  cardMarteloEscoria: '/src/assets/images/card_martelo_escoria_1796463411172.jpg',
  cardAprendizBigorna: '/src/assets/images/card_aprendiz_bigorna_1796463379857.jpg',
  cardFornalhaLinha: '/src/assets/images/card_fornalha_linha_1796463382819.jpg',
  cardPiromanteFenda: '/src/assets/images/card_piromante_fenda_1796463385850.jpg',
  cardDevoradorPedra: '/src/assets/images/card_devorador_pedra_1796463389870.jpg',
  cardLoboColunas: '/src/assets/images/card_lobo_colunas_1796463389243.jpg',
  // Batch 4 — 6 Painted Cards (#06, #10, #11, #12, #17, #18 — 27/63 total, Ferrúneos 12/12 complete)
  cardOperarioFundidor: '/src/assets/images/card_operario_fundidor_1796463919457.jpg',
  cardDesmontarPeca: '/src/assets/images/card_desmontar_peca_1796463923391.jpg',
  cardReparoCampo: '/src/assets/images/card_reparo_campo_1796463926485.jpg',
  cardFalhaTempera: '/src/assets/images/card_falha_tempera_1796463928880.jpg',
  cardRastreadorBrasas: '/src/assets/images/card_rastreador_brasas_1796463930957.jpg',
  cardVigiaCinzas: '/src/assets/images/card_vigia_cinzas_1796463931733.jpg',
  // Batch 5 — 6 Painted Cards (#19, #20, #21, #23, #24, #28 — 33/63 total, Vigília 12/12 complete)
  cardRajadaRepulsora: '/src/assets/images/card_rajada_repulsora_1796464213449.jpg',
  cardFagulhaRuptura: '/src/assets/images/card_fagulha_ruptura_1796464216912.jpg',
  cardFumacaCegante: '/src/assets/images/card_fumaca_cegante_1796464220040.jpg',
  cardVentoBrasa: '/src/assets/images/card_vento_brasa_1796464222426.jpg',
  cardExtincaoChamas: '/src/assets/images/card_extincao_chamas_1796464226662.jpg',
  cardGuardiaoMonolito: '/src/assets/images/card_guardiao_monolito_1796464225785.jpg',
  // Batch 6 — 6 Painted Orun Cards (#29, #30, #31, #32, #33, #35 — 39/63 total, #01-#35 consecutive)
  cardEscavadorRocha: '/src/assets/images/card_escavador_rocha_1796464929260.jpg',
  cardBaluarteBasalto: '/src/assets/images/card_baluarte_basalto_1796464932007.jpg',
  cardDemolidorColunas: '/src/assets/images/card_demolidor_colunas_1796464936663.jpg',
  cardArautoSismico: '/src/assets/images/card_arauto_sismico_1796464938955.jpg',
  cardTremorTerra: '/src/assets/images/card_tremor_terra_1796464942704.jpg',
  cardOferendaRocha: '/src/assets/images/card_oferenda_rocha_1796464942348.jpg',
  // Batch 7 — 6 Painted Cards (#36 closes Orun 12/12; #39-#43 Feras — 45/63 total, #01-#43 consecutive)
  cardFraturaTectonica: '/src/assets/images/card_fratura_tectonica_1796465197725.jpg',
  cardUrsoPedra: '/src/assets/images/card_urso_pedra_1796465202565.jpg',
  cardViboraFenda: '/src/assets/images/card_vibora_fenda_1796465205760.jpg',
  cardCorujaVigia: '/src/assets/images/card_coruja_vigia_1796465209575.jpg',
  cardJavaliCarga: '/src/assets/images/card_javali_carga_1796465215304.jpg',
  cardFalcaoBatedor: '/src/assets/images/card_falcao_batedor_1796465215103.jpg',
  // Batch 8 — 6 Painted Independent Cards (#44, #45, #47, #48, #49, #50 — 51/63 total, all 32/32 monsters done)
  cardJavaliEscavador: '/src/assets/images/card_javali_escavador_1796465436920.jpg',
  cardTartarugaCouracada: '/src/assets/images/card_tartaruga_couracada_1796465441257.jpg',
  cardTouroCampo: '/src/assets/images/card_touro_campo_1796465444806.jpg',
  cardSerpenteCinza: '/src/assets/images/card_serpente_cinza_1796465448062.jpg',
  cardTerrenoInstavel: '/src/assets/images/card_terreno_instavel_1796465451582.jpg',
  cardFossoEspinhos: '/src/assets/images/card_fosso_espinhos_1796465452014.jpg',
  // Batch 9 — 6 Painted Cards (#51-#54 Independent spells, #55-#56 Ferrúneos responses — 57/63 total, Ferrúneos 14/14 & all spells complete)
  cardInstintoMatilha: '/src/assets/images/card_instinto_matilha_1796465813930.jpg',
  cardTrocaTrilha: '/src/assets/images/card_troca_trilha_1796465816319.jpg',
  cardDissiparEncanto: '/src/assets/images/card_dissipar_encanto_1796465820026.jpg',
  cardFolegoCacador: '/src/assets/images/card_folego_cacador_1796465823323.jpg',
  cardRebitagemEmergencia: '/src/assets/images/card_rebitagem_emergencia_1796465827312.jpg',
  cardContrapesoForja: '/src/assets/images/card_contrapeso_forja_1796465827964.jpg',
  // Batch 10 (FINAL) — 6 Painted Response Cards (#57-#62 — 63/63 total, 100% catalog complete, 0 pending)
  cardPassoFuligem: '/src/assets/images/card_passo_fuligem_1796466045783.jpg',
  cardVeuCinzas: '/src/assets/images/card_veu_cinzas_1796466048879.jpg',
  cardLastroBasalto: '/src/assets/images/card_lastro_basalto_1796466051725.jpg',
  cardJuramentoMonolito: '/src/assets/images/card_juramento_monolito_1796466055082.jpg',
  cardInstintoSobrevivencia: '/src/assets/images/card_instinto_sobrevivencia_1796466058887.jpg',
  cardEsquivaInstintiva: '/src/assets/images/card_esquiva_instintiva_1796466059352.jpg',
  // Expansion Batch 1 — 6 Painted Cards (#64, #71, #78, #80, #100, #102 — 69/126 total, 57 pending)
  cardFilhoteBrumalio: '/src/assets/images/card_filhote_brumalio_1796473033998.jpg',
  heroQuimeraMuitasFormas: '/src/assets/images/hero_quimera_muitas_formas_1796473036564.jpg',
  heroMestreLacos: '/src/assets/images/hero_mestre_lacos_1796473038295.jpg',
  cardCorcelLuar: '/src/assets/images/card_corcel_luar_1796473041140.jpg',
  heroCoracaoFloresta: '/src/assets/images/hero_coracao_floresta_1796473042581.jpg',
  cardMudaArvoreMae: '/src/assets/images/card_muda_arvore_mae_1796473043071.jpg',
  // Expansion Batch 2 — 6 Painted Cards (#65, #68, #79, #84, #92, #103 — 75/126 total, 51 pending)
  cardFilhoteVidralida: '/src/assets/images/card_filhote_vidralida_1796588203279.jpg',
  cardBrumalioTempestuoso: '/src/assets/images/card_brumalio_tempestuoso_1796588205453.jpg',
  cardDomadoraTrilhas: '/src/assets/images/card_domadora_trilhas_1796588206585.jpg',
  cardGrifoCarga: '/src/assets/images/card_grifo_carga_1796588208631.jpg',
  cardBotaoOrvalho: '/src/assets/images/card_botao_orvalho_1796588210106.jpg',
  cardBosqueRaizes: '/src/assets/images/card_bosque_raizes_1796588210983.jpg',
  // Novas artes geradas da Expansão 126 (#66, #67, #69, #70, #72, #73, #74, #75, #76)
  cardPiscoNuvens: '/src/assets/images/card_pisco_nuvens_1796790437571.jpg',
  cardCriaQuimera: '/src/assets/images/card_cria_quimera_1796790449016.jpg',
  cardVidralidaPrismatica: '/src/assets/images/card_vidralida_prismatica_1796790461717.jpg',
  cardGrifoCorrentes: '/src/assets/images/card_grifo_correntes_1796790541347.jpg',
  cardMensageiroMiriades: '/src/assets/images/card_mensageiro_miriades_1796790542020.jpg',
  cardGuardiaoCriatura: '/src/assets/images/card_guardiao_criatura_1796790542994.jpg',
  cardRedeTobas: '/src/assets/images/card_rede_tobas_1796790554399.jpg',
  cardTrilhasLuz: '/src/assets/images/card_trilhas_luz_1796790553994.jpg',
  cardTrocaInstantanea: '/src/assets/images/card_troca_instantanea_1796790554893.jpg',
  // Mais 6 artes geradas (#77, #81, #82, #83, #85, #86)
  cardMetamorfoseRepentina: '/src/assets/images/card_metamorfose_repentina_1796790743062.jpg',
  cardCorujaCorreio: '/src/assets/images/card_coruja_correio_new_1796827803746.jpg',
  cardCaoRastro: '/src/assets/images/card_cao_rastro_1796790744221.jpg',
  cardJavaliAcorrentado: '/src/assets/images/card_javali_acorrentado_new_1796827813627.jpg',
  cardSalamandraAcampamento: '/src/assets/images/card_salamandra_acampamento_1796790745203.jpg',
  cardRaposaVeloz: '/src/assets/images/card_raposa_veloz_1796790743587.jpg',
  // Mais 6 artes geradas agora (#87, #88, #89, #90, #91, #93)
  cardUrsoCarga: '/src/assets/images/card_urso_carga_1796790955765.jpg',
  cardPatioCompanheiros: '/src/assets/images/card_patio_companheiros_1796790954927.jpg',
  cardAssobioReuniao: '/src/assets/images/card_assobio_reuniao_1796790955728.jpg',
  cardInterposicaoLeal: '/src/assets/images/card_interposicao_leal_1796790957594.jpg',
  cardChamadoVolta: '/src/assets/images/card_chamado_volta_1796790956874.jpg',
  cardFadaBrotoLunar: '/src/assets/images/card_fada_broto_lunar_1796790956316.jpg',
  // Mais 6 artes geradas agora (#94-#99 Seiva)
  cardGuardiaPolen: '/src/assets/images/card_guardia_polen_1796791098187.jpg',
  cardSemeadorRaiz: '/src/assets/images/card_semeador_raiz_1796791099081.jpg',
  cardGuardiaoMusgo: '/src/assets/images/card_guardiao_musgo_1796791098788.jpg',
  cardEntJovem: '/src/assets/images/card_ent_jovem_1796791098829.jpg',
  cardFadaOrvalho: '/src/assets/images/card_fada_orvalho_1796791100191.jpg',
  cardDamaLua: '/src/assets/images/card_dama_lua_1796791099567.jpg',
  // Mais 6 artes geradas agora (#101, #104, #105, #106, #107, #108)
  cardGuardiaoOutono: '/src/assets/images/card_guardiao_outono_1796791258788.jpg',
  cardReacaoPetalas: '/src/assets/images/card_reacao_petalas_1796791261217.jpg',
  cardRaizAncora: '/src/assets/images/card_raiz_ancora_1796791259646.jpg',
  cardCorvoPrata: '/src/assets/images/card_corvo_prata_1796791260875.jpg',
  cardTatuPedra: '/src/assets/images/card_tatu_pedra_1796791260979.jpg',
  cardCervoVidro: '/src/assets/images/card_cervo_vidro_1796791261421.jpg',
  // Mais 6 artes geradas agora (#109-#114)
  cardWyrmPantano: '/src/assets/images/card_wyrm_pantano_1796791424453.jpg',
  cardNinhoMultiespecie: '/src/assets/images/card_ninho_multiespecie_1796791424405.jpg',
  cardPocoPedra: '/src/assets/images/card_poco_pedra_1796791424788.jpg',
  cardEscamasRelicario: '/src/assets/images/card_escamas_relicario_1796791425846.jpg',
  cardCavaloSelvagem: '/src/assets/images/card_cavalo_selvagem_1796791426096.jpg',
  cardTexugoFerramentas: '/src/assets/images/card_texugo_ferramentas_1796791426224.jpg',
  // Mais 6 artes geradas agora (#115-#120)
  cardLoboTrilha: '/src/assets/images/card_lobo_trilha_1796791582597.jpg',
  cardFalcaoMensageiro: '/src/assets/images/card_falcao_mensageiro_1796791582244.jpg',
  cardSelaArtesanal: '/src/assets/images/card_sela_artesanal_1796791582275.jpg',
  cardSinoViagem: '/src/assets/images/card_sino_viagem_1796791583619.jpg',
  cardAbrigoViagem: '/src/assets/images/card_abrigo_viagem_1796791584363.jpg',
  cardCorcaMusgo: '/src/assets/images/card_corca_musgo_1796791583730.jpg',
  // Mais 6 artes geradas agora (#121-#126 - Final da Expansão)
  cardVagalumeRamo: '/src/assets/images/card_vagalume_ramo_1796791749866.jpg',
  cardGuerreiroLirio: '/src/assets/images/card_guerreiro_lirio_1796791749240.jpg',
  cardAranhaOrvalho: '/src/assets/images/card_aranha_orvalho_1796791749723.jpg',
  cardClareiraCogumelos: '/src/assets/images/card_clareira_cogumelos_1796791749253.jpg',
  cardNascenteRaizes: '/src/assets/images/card_nascente_raizes_1796791749637.jpg',
  cardDriftPolen: '/src/assets/images/card_drift_polen_1796791750949.jpg',
  // Mais 6 artes geradas agora (#127-#132)
  cardFerruneosBatedor: '/src/assets/images/card_ferruneos_batedor_1796826117877.jpg',
  cardFerruneosArqueiroMuralha: '/src/assets/images/card_ferruneos_arqueiro_muralha_1796826122940.jpg',
  cardVigiliaArqueiroCinzas: '/src/assets/images/card_vigilia_arqueiro_cinzas_1796826120490.jpg',
  cardVigiliaSentinelaFogueira: '/src/assets/images/card_vigilia_sentinela_fogueira_1796826120036.jpg',
  cardOrunBatedorObsidiana: '/src/assets/images/card_orun_batedor_obsidiana_1796826120030.jpg',
  cardOrunArqueiroFissura: '/src/assets/images/card_orun_arqueiro_fissura_1796826121457.jpg',
  // Mais 6 artes geradas agora (#133-#138)
  cardMiriadesArqueiroAviano: '/src/assets/images/card_miriades_arqueiro_aviano_new_1796827823725.jpg',
  cardMiriadesCacaEvoluida: '/src/assets/images/card_miriades_caca_evoluida_1796826309672.jpg',
  cardCompanhiaArqueiroTrilha: '/src/assets/images/card_companhia_arqueiro_trilha_new_1796827835377.jpg',
  cardCompanhiaGuardaEstrada: '/src/assets/images/card_companhia_guarda_estrada_1796826310856.jpg',
  cardSeivaArqueiroJovem: '/src/assets/images/card_seiva_arqueiro_jovem_1796826311181.jpg',
  cardSeivaGuardaCopas: '/src/assets/images/card_seiva_guarda_copas_new_1796827845409.jpg',
  // Mais 6 artes geradas agora (#139-#144)
  cardRecuperacaoForja: '/src/assets/images/card_recuperacao_forja_1796826518379.jpg',
  cardUltimaBrasa: '/src/assets/images/card_ultima_brasa_1796826519492.jpg',
  cardEstilhacosRunicos: '/src/assets/images/card_estilhacos_runicos_1796826519440.jpg',
  cardEspiralCrepusculo: '/src/assets/images/card_espiral_crepusculo_1796826519481.jpg',
  cardBuzinaCaravana: '/src/assets/images/card_buzina_caravana_1796826519811.jpg',
  cardPulsoSeiva: '/src/assets/images/card_pulso_seiva_1796826520411.jpg',
  // Mais 6 artes geradas agora (#145-#150)
  cardFerruneosTravaRebites: '/src/assets/images/card_ferruneos_trava_rebites_1796826559609.jpg',
  cardVigiliaCinzaAmortece: '/src/assets/images/card_vigilia_cinza_amortece_1796826573553.jpg',
  cardMiriadesReflexoForma: '/src/assets/images/card_miriades_reflexo_forma_1796826582738.jpg',
  cardCompanhiaGuardaRetaguarda: '/src/assets/images/card_companhia_guarda_retaguarda_1796826591941.jpg',
  cardSeivaCascaAncestral: '/src/assets/images/card_seiva_casca_ancestral_1796826602510.jpg',
  cardOrunGuardaBasalto: '/src/assets/images/card_orun_guarda_basalto_1796826612212.jpg',
} as const;

/**
 * Original transparent RGBA portraits for the two duelists (kept strictly separate
 * from BUILTIN_CARD_ART and the 150-card CARD_ART_MANIFEST so painted card counts stay exact).
 */
export const DUELIST_PORTRAITS = {
  player: '/src/assets/images/duelist_player_portrait.png',
  ai: '/src/assets/images/duelist_opponent_portrait.png',
} as const;

/**
 * Integrated painted raster artwork indexed by official card ID (1..126).
 */
export const BUILTIN_CARD_ART: Partial<Record<number, string>> = {
  1: GENERATED_ASSETS.heroColosso,
  2: GENERATED_ASSETS.cardMestreForja,
  3: GENERATED_ASSETS.cardMarteloEscoria,
  4: GENERATED_ASSETS.cardSentinelaAco,
  5: GENERATED_ASSETS.cardAprendizBigorna,
  6: GENERATED_ASSETS.cardOperarioFundidor,
  7: GENERATED_ASSETS.cardLaminaRubra,
  8: GENERATED_ASSETS.cardPlacaTempera,
  9: GENERATED_ASSETS.cardFornalhaLinha,
  10: GENERATED_ASSETS.cardDesmontarPeca,
  11: GENERATED_ASSETS.cardReparoCampo,
  12: GENERATED_ASSETS.cardFalhaTempera,
  13: GENERATED_ASSETS.cardEspectroBrasa,
  14: GENERATED_ASSETS.heroArauto,
  15: GENERATED_ASSETS.cardCaoFuligem,
  16: GENERATED_ASSETS.cardPiromanteFenda,
  17: GENERATED_ASSETS.cardRastreadorBrasas,
  18: GENERATED_ASSETS.cardVigiaCinzas,
  19: GENERATED_ASSETS.cardRajadaRepulsora,
  20: GENERATED_ASSETS.cardFagulhaRuptura,
  21: GENERATED_ASSETS.cardFumacaCegante,
  22: GENERATED_ASSETS.cardPiraCinzas,
  23: GENERATED_ASSETS.cardVentoBrasa,
  24: GENERATED_ASSETS.cardExtincaoChamas,
  25: GENERATED_ASSETS.heroTita,
  26: GENERATED_ASSETS.cardGoliasRunico,
  27: GENERATED_ASSETS.cardDevoradorPedra,
  28: GENERATED_ASSETS.cardGuardiaoMonolito,
  29: GENERATED_ASSETS.cardEscavadorRocha,
  30: GENERATED_ASSETS.cardBaluarteBasalto,
  31: GENERATED_ASSETS.cardDemolidorColunas,
  32: GENERATED_ASSETS.cardArautoSismico,
  33: GENERATED_ASSETS.cardTremorTerra,
  34: GENERATED_ASSETS.cardMuralhaPedra,
  35: GENERATED_ASSETS.cardOferendaRocha,
  36: GENERATED_ASSETS.cardFraturaTectonica,
  37: GENERATED_ASSETS.cardCorvoCarniceiro,
  38: GENERATED_ASSETS.cardLoboColunas,
  39: GENERATED_ASSETS.cardUrsoPedra,
  40: GENERATED_ASSETS.cardViboraFenda,
  41: GENERATED_ASSETS.cardCorujaVigia,
  42: GENERATED_ASSETS.cardJavaliCarga,
  43: GENERATED_ASSETS.cardFalcaoBatedor,
  44: GENERATED_ASSETS.cardJavaliEscavador,
  45: GENERATED_ASSETS.cardTartarugaCouracada,
  46: GENERATED_ASSETS.cardRaposaAstuta,
  47: GENERATED_ASSETS.cardTouroCampo,
  48: GENERATED_ASSETS.cardSerpenteCinza,
  49: GENERATED_ASSETS.cardTerrenoInstavel,
  50: GENERATED_ASSETS.cardFossoEspinhos,
  51: GENERATED_ASSETS.cardInstintoMatilha,
  52: GENERATED_ASSETS.cardTrocaTrilha,
  53: GENERATED_ASSETS.cardDissiparEncanto,
  54: GENERATED_ASSETS.cardFolegoCacador,
  55: GENERATED_ASSETS.cardRebitagemEmergencia,
  56: GENERATED_ASSETS.cardContrapesoForja,
  57: GENERATED_ASSETS.cardPassoFuligem,
  58: GENERATED_ASSETS.cardVeuCinzas,
  59: GENERATED_ASSETS.cardLastroBasalto,
  60: GENERATED_ASSETS.cardJuramentoMonolito,
  61: GENERATED_ASSETS.cardInstintoSobrevivencia,
  62: GENERATED_ASSETS.cardEsquivaInstintiva,
  63: GENERATED_ASSETS.cardQuebraRocha,
  // Expansão 126 — Lote 1
  64: GENERATED_ASSETS.cardFilhoteBrumalio,
  71: GENERATED_ASSETS.heroQuimeraMuitasFormas,
  78: GENERATED_ASSETS.heroMestreLacos,
  80: GENERATED_ASSETS.cardCorcelLuar,
  100: GENERATED_ASSETS.heroCoracaoFloresta,
  102: GENERATED_ASSETS.cardMudaArvoreMae,
  // Expansão 126 — Lote 2
  65: GENERATED_ASSETS.cardFilhoteVidralida,
  68: GENERATED_ASSETS.cardBrumalioTempestuoso,
  79: GENERATED_ASSETS.cardDomadoraTrilhas,
  84: GENERATED_ASSETS.cardGrifoCarga,
  92: GENERATED_ASSETS.cardBotaoOrvalho,
  103: GENERATED_ASSETS.cardBosqueRaizes,
  // Novas artes geradas (#66, #67, #69, #70, #72, #73, #74, #75, #76)
  66: GENERATED_ASSETS.cardPiscoNuvens,
  67: GENERATED_ASSETS.cardCriaQuimera,
  69: GENERATED_ASSETS.cardVidralidaPrismatica,
  70: GENERATED_ASSETS.cardGrifoCorrentes,
  72: GENERATED_ASSETS.cardMensageiroMiriades,
  73: GENERATED_ASSETS.cardGuardiaoCriatura,
  74: GENERATED_ASSETS.cardRedeTobas,
  75: GENERATED_ASSETS.cardTrilhasLuz,
  76: GENERATED_ASSETS.cardTrocaInstantanea,
  // Mais 6 artes geradas (#77, #81, #82, #83, #85, #86)
  77: GENERATED_ASSETS.cardMetamorfoseRepentina,
  81: GENERATED_ASSETS.cardCorujaCorreio,
  82: GENERATED_ASSETS.cardCaoRastro,
  83: GENERATED_ASSETS.cardJavaliAcorrentado,
  85: GENERATED_ASSETS.cardSalamandraAcampamento,
  86: GENERATED_ASSETS.cardRaposaVeloz,
  // Mais 6 artes geradas agora (#87, #88, #89, #90, #91, #93)
  87: GENERATED_ASSETS.cardUrsoCarga,
  88: GENERATED_ASSETS.cardPatioCompanheiros,
  89: GENERATED_ASSETS.cardAssobioReuniao,
  90: GENERATED_ASSETS.cardInterposicaoLeal,
  91: GENERATED_ASSETS.cardChamadoVolta,
  93: GENERATED_ASSETS.cardFadaBrotoLunar,
  // Mais 6 artes geradas agora (#94-#99 Seiva)
  94: GENERATED_ASSETS.cardGuardiaPolen,
  95: GENERATED_ASSETS.cardSemeadorRaiz,
  96: GENERATED_ASSETS.cardGuardiaoMusgo,
  97: GENERATED_ASSETS.cardEntJovem,
  98: GENERATED_ASSETS.cardFadaOrvalho,
  99: GENERATED_ASSETS.cardDamaLua,
  // Mais 6 artes geradas agora (#101, #104, #105, #106, #107, #108)
  101: GENERATED_ASSETS.cardGuardiaoOutono,
  104: GENERATED_ASSETS.cardReacaoPetalas,
  105: GENERATED_ASSETS.cardRaizAncora,
  106: GENERATED_ASSETS.cardCorvoPrata,
  107: GENERATED_ASSETS.cardTatuPedra,
  108: GENERATED_ASSETS.cardCervoVidro,
  // Mais 6 artes geradas agora (#109-#114)
  109: GENERATED_ASSETS.cardWyrmPantano,
  110: GENERATED_ASSETS.cardNinhoMultiespecie,
  111: GENERATED_ASSETS.cardPocoPedra,
  112: GENERATED_ASSETS.cardEscamasRelicario,
  113: GENERATED_ASSETS.cardCavaloSelvagem,
  114: GENERATED_ASSETS.cardTexugoFerramentas,
  // Mais 6 artes geradas agora (#115-#120)
  115: GENERATED_ASSETS.cardLoboTrilha,
  116: GENERATED_ASSETS.cardFalcaoMensageiro,
  117: GENERATED_ASSETS.cardSelaArtesanal,
  118: GENERATED_ASSETS.cardSinoViagem,
  119: GENERATED_ASSETS.cardAbrigoViagem,
  120: GENERATED_ASSETS.cardCorcaMusgo,
  // Mais 6 artes geradas agora (#121-#126 - Final da Expansão)
  121: GENERATED_ASSETS.cardVagalumeRamo,
  122: GENERATED_ASSETS.cardGuerreiroLirio,
  123: GENERATED_ASSETS.cardAranhaOrvalho,
  124: GENERATED_ASSETS.cardClareiraCogumelos,
  125: GENERATED_ASSETS.cardNascenteRaizes,
  126: GENERATED_ASSETS.cardDriftPolen,
  // Mais 6 artes geradas agora (#127-#132)
  127: GENERATED_ASSETS.cardFerruneosBatedor,
  128: GENERATED_ASSETS.cardFerruneosArqueiroMuralha,
  129: GENERATED_ASSETS.cardVigiliaArqueiroCinzas,
  130: GENERATED_ASSETS.cardVigiliaSentinelaFogueira,
  131: GENERATED_ASSETS.cardOrunBatedorObsidiana,
  132: GENERATED_ASSETS.cardOrunArqueiroFissura,
  // Mais 6 artes geradas agora (#133-#138)
  133: GENERATED_ASSETS.cardMiriadesArqueiroAviano,
  134: GENERATED_ASSETS.cardMiriadesCacaEvoluida,
  135: GENERATED_ASSETS.cardCompanhiaArqueiroTrilha,
  136: GENERATED_ASSETS.cardCompanhiaGuardaEstrada,
  137: GENERATED_ASSETS.cardSeivaArqueiroJovem,
  138: GENERATED_ASSETS.cardSeivaGuardaCopas,
  // Mais 6 artes geradas agora (#139-#144)
  139: GENERATED_ASSETS.cardRecuperacaoForja,
  140: GENERATED_ASSETS.cardUltimaBrasa,
  141: GENERATED_ASSETS.cardEstilhacosRunicos,
  142: GENERATED_ASSETS.cardEspiralCrepusculo,
  143: GENERATED_ASSETS.cardBuzinaCaravana,
  144: GENERATED_ASSETS.cardPulsoSeiva,
  // Mais 6 artes geradas agora (#145-#150)
  145: GENERATED_ASSETS.cardFerruneosTravaRebites,
  146: GENERATED_ASSETS.cardVigiliaCinzaAmortece,
  147: GENERATED_ASSETS.cardMiriadesReflexoForma,
  148: GENERATED_ASSETS.cardCompanhiaGuardaRetaguarda,
  149: GENERATED_ASSETS.cardSeivaCascaAncestral,
  150: GENERATED_ASSETS.cardOrunGuardaBasalto,
};

/** Balanced default upward-biased focal fallback for custom imported artwork. */
export const DEFAULT_CARD_ART_CROP_CLASS = 'object-[50%_38%]';

/**
 * Individual per-card focal framing positions (and full-bleed edge scale fixes)
 * audited visually against every 3:4 painted illustration so primary subjects sit
 * clearly inside the card art window without blind global shifting or clipping.
 */
export const CARD_ART_CROP_CLASS: Partial<Record<number, string>> = {
  // Ferrúneos (#01–#12)
  1: 'object-[50%_18%]',
  2: 'object-[50%_40%]',
  3: 'object-[50%_20%]',
  4: 'scale-[1.13] object-[50%_44%]',
  5: 'object-[50%_38%]',
  6: 'object-[50%_44%]',
  7: 'object-[50%_58%]',
  8: 'object-[50%_50%]',
  9: 'object-[50%_68%]',
  10: 'object-[50%_48%]',
  11: 'object-[50%_62%]',
  12: 'object-[50%_54%]',
  // Vigília de Véspera (#13–#24)
  13: 'object-[50%_26%]',
  14: 'object-[50%_20%]',
  15: 'object-[50%_44%]',
  16: 'object-[50%_38%]',
  17: 'object-[50%_46%]',
  18: 'object-[50%_42%]',
  19: 'object-[50%_58%]',
  20: 'object-[50%_46%]',
  21: 'object-[50%_50%]',
  22: 'object-[50%_72%]',
  23: 'object-[50%_50%]',
  24: 'object-[50%_76%]',
  // Despertos de Orun (#25–#36)
  25: 'object-[50%_20%]',
  26: 'object-[50%_26%]',
  27: 'object-[50%_38%]',
  28: 'object-[50%_44%]',
  29: 'object-[50%_62%]',
  30: 'object-[50%_34%]',
  31: 'object-[50%_38%]',
  32: 'object-[50%_38%]',
  33: 'object-[50%_28%]',
  34: 'object-[50%_58%]',
  35: 'object-[50%_58%]',
  36: 'object-[50%_42%]',
  // Independentes & Feras (#37–#54)
  37: 'object-[50%_38%]',
  38: 'object-[50%_68%]',
  39: 'object-[50%_52%]',
  40: 'object-[50%_46%]',
  41: 'object-[50%_26%]',
  42: 'object-[50%_48%]',
  43: 'object-[50%_24%]',
  44: 'object-[50%_68%]',
  45: 'object-[50%_62%]',
  46: 'object-[50%_82%]',
  47: 'scale-[1.10] object-center',
  48: 'object-[50%_72%]',
  49: 'object-[50%_64%]',
  50: 'object-[50%_58%]',
  51: 'object-[50%_46%]',
  52: 'object-[50%_56%]',
  53: 'object-[50%_46%]',
  54: 'scale-[1.10] object-[50%_58%]',
  // Respostas (#55–#62) e Quebra-Rocha (#63)
  55: 'object-[50%_52%]',
  56: 'object-[50%_54%]',
  57: 'object-[50%_58%]',
  58: 'object-[50%_48%]',
  59: 'object-[50%_38%]',
  60: 'object-[50%_44%]',
  61: 'object-center',
  62: 'object-[50%_54%]',
  63: 'object-[50%_38%]',
  // Expansão 126 — Lote 1 (#64, #71, #78, #80, #100, #102)
  64: 'object-[50%_36%]',
  71: 'object-[50%_26%]',
  78: 'object-[50%_24%]',
  80: 'object-[50%_34%]',
  100: 'object-[50%_46%]',
  102: 'object-[50%_42%]',
  // Expansão 126 — Lote 2 (#65, #68, #79, #84, #92, #103)
  65: 'object-[50%_38%]',
  68: 'object-[50%_24%]',
  79: 'object-[50%_26%]',
  84: 'object-[50%_40%]',
  92: 'object-[50%_38%]',
  103: 'object-[50%_46%]',
  // Expansão 126 — Lote 3 e novas artes geradas (#66, #67, #69, #70, #72, #73, #74, #75, #76)
  66: 'object-[50%_38%]',
  67: 'object-[50%_35%]',
  69: 'object-[50%_42%]',
  70: 'object-[50%_32%]',
  72: 'object-[50%_38%]',
  73: 'object-[50%_40%]',
  74: 'object-[50%_45%]',
  75: 'object-[50%_40%]',
  76: 'object-[50%_42%]',
  77: 'object-[50%_36%]',
  81: 'object-center',
  82: 'object-[50%_42%]',
  83: 'object-center',
  85: 'object-[50%_45%]',
  86: 'object-[50%_42%]',
  // Mais 6 artes geradas agora (#87, #88, #89, #90, #91, #93)
  87: 'object-[50%_38%]',
  88: 'object-[50%_40%]',
  89: 'object-[50%_42%]',
  90: 'object-[50%_38%]',
  91: 'object-[50%_36%]',
  93: 'object-[50%_40%]',
  // Mais 6 artes geradas agora (#94-#99 Seiva)
  94: 'object-[50%_38%]',
  95: 'object-[50%_42%]',
  96: 'object-[50%_40%]',
  97: 'object-[50%_36%]',
  98: 'object-[50%_38%]',
  99: 'object-[50%_40%]',
  // Mais 6 artes geradas agora (#101, #104, #105, #106, #107, #108)
  101: 'object-[50%_36%]',
  104: 'object-[50%_40%]',
  105: 'object-[50%_42%]',
  106: 'object-[50%_38%]',
  107: 'object-[50%_42%]',
  108: 'object-[50%_35%]',
  // Mais 6 artes geradas agora (#109-#114)
  109: 'object-[50%_38%]',
  110: 'object-[50%_40%]',
  111: 'object-[50%_45%]',
  112: 'object-[50%_42%]',
  113: 'object-[50%_36%]',
  114: 'object-[50%_40%]',
  // Mais 6 artes geradas agora (#115-#120)
  115: 'object-[50%_38%]',
  116: 'object-[50%_35%]',
  117: 'object-[50%_42%]',
  118: 'object-[50%_40%]',
  119: 'object-[50%_38%]',
  120: 'object-[50%_36%]',
  // Mais 6 artes geradas agora (#121-#126 - Final da Expansão)
  121: 'object-[50%_38%]',
  122: 'object-[50%_35%]',
  123: 'object-[50%_40%]',
  124: 'object-[50%_42%]',
  125: 'object-[50%_38%]',
  126: 'object-[50%_36%]',
  // Mais 6 artes geradas agora (#127-#132)
  127: 'object-[50%_38%]',
  128: 'object-[50%_35%]',
  129: 'object-[50%_42%]',
  130: 'object-[50%_40%]',
  131: 'object-[50%_38%]',
  132: 'object-[50%_36%]',
  // Mais 6 artes geradas agora (#133-#138)
  133: 'scale-[1.18] object-center',
  134: 'object-[50%_38%]',
  135: 'object-center',
  136: 'object-[50%_35%]',
  137: 'object-[50%_38%]',
  138: 'object-center',
  // Mais 6 artes geradas agora (#139-#144)
  139: 'object-[50%_38%]',
  140: 'object-[50%_40%]',
  141: 'object-[50%_36%]',
  142: 'object-[50%_42%]',
  143: 'object-[50%_38%]',
  144: 'object-[50%_36%]',
  // Mais 6 artes geradas agora (#145-#150)
  145: 'object-[50%_38%]',
  146: 'object-[50%_42%]',
  147: 'object-[50%_36%]',
  148: 'object-[50%_38%]',
  149: 'object-[50%_40%]',
  150: 'object-[50%_36%]',
};

/**
 * Resolves the Tailwind focal/scale framing classes for a card inside its clipped artwork window.
 * Custom user-imported art always receives the neutral default fallback rather than a built-in crop.
 */
export function getCardArtCropClass(cardId: number, customArtUrl?: string): string {
  if (customArtUrl) return DEFAULT_CARD_ART_CROP_CLASS;
  return CARD_ART_CROP_CLASS[cardId] ?? DEFAULT_CARD_ART_CROP_CLASS;
}

export type CardArtStatus = 'painted' | 'pending_illustration';

export interface CardArtManifestEntry {
  cardId: number;
  code: string;
  name: string;
  archetype: Archetype;
  category: CardCategory;
  rarity: Rarity;
  status: CardArtStatus;
  assetPath: string | null;
}

/**
 * Formal artwork manifest covering all 150 cards truthfully (75 painted, 75 pending_illustration).
 * Never marks procedural SVG fallbacks as completed painted illustrations.
 */
export const CARD_ART_MANIFEST: CardArtManifestEntry[] = CARDS.map((card) => {
  const assetPath = BUILTIN_CARD_ART[card.id] ?? null;
  return {
    cardId: card.id,
    code: card.code,
    name: card.name,
    archetype: card.archetype,
    category: card.category,
    rarity: card.rarity,
    status: assetPath ? 'painted' : 'pending_illustration',
    assetPath,
  };
});

export const PAINTED_CARD_IDS: number[] = CARD_ART_MANIFEST.filter(
  (entry) => entry.status === 'painted'
).map((entry) => entry.cardId);

export const PENDING_CARD_IDS: number[] = CARD_ART_MANIFEST.filter(
  (entry) => entry.status === 'pending_illustration'
).map((entry) => entry.cardId);

export const BUILTIN_CARD_ART_COUNT = PAINTED_CARD_IDS.length;

export function getCardArtStatus(
  cardId: number,
  customArtMap?: Record<number, string>
): CardArtStatus {
  if (customArtMap?.[cardId] || BUILTIN_CARD_ART[cardId]) {
    return 'painted';
  }
  return 'pending_illustration';
}

export function resolveCardArtworkUrl(
  cardId: number,
  customArtMap?: Record<number, string>
): string | undefined {
  return customArtMap?.[cardId] ?? BUILTIN_CARD_ART[cardId];
}

/**
 * Exclusive panoramic illustrations (16:9) generated for the Narrative Prologue.
 * Kept strictly separated from BUILTIN_CARD_ART and the 150-card CARD_ART_MANIFEST.
 */
export const PROLOGUE_GENERATED_ASSETS = {
  worldBefore: '/src/assets/images/prologue_world_before_1796834114858.jpg',
  hollowStarfall: '/src/assets/images/prologue_hollow_starfall_1796834116678.jpg',
  scarredWorld: '/src/assets/images/prologue_scarred_world_1796834120346.jpg',
  orunAwakening: '/src/assets/images/prologue_orun_awakening_1796834117866.jpg',
  firstForge: '/src/assets/images/prologue_first_forge_1796834121390.jpg',
  vigiliaSurvivors: '/src/assets/images/prologue_vigilia_survivors_1796834119517.jpg',
  factionsWar: '/src/assets/images/prologue_factions_war_1796834695517.jpg',
  theChoice: '/src/assets/images/prologue_the_choice_1796834695067.jpg',
} as const;

export type PrologueArtSourceKind = 'generated' | 'reused' | 'reserved';

export interface PrologueArtManifestEntry {
  sceneId: string;
  title: string;
  sourceKind: PrologueArtSourceKind;
  aspectRatio: '16:9' | 'triptych_portrait';
  assetPaths: string[];
  referenceCardIds: number[];
  notes: string;
}

export const PROLOGUE_ART_MANIFEST: PrologueArtManifestEntry[] = [
  {
    sceneId: 'cena-01',
    title: 'Antes da Queda',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.worldBefore],
    referenceCardIds: [],
    notes: 'Ilustração panorâmica exclusiva 16:9 retratando o mundo intacto antes da catástrofe.',
  },
  {
    sceneId: 'cena-02',
    title: 'A Queda',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.hollowStarfall],
    referenceCardIds: [],
    notes: 'Baseada na iconografia oficial do vazio circular em titleBackdrop (Estrela Oca).',
  },
  {
    sceneId: 'cena-03',
    title: 'O Mundo Marcado',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.scarredWorld],
    referenceCardIds: [22],
    notes: 'Referência visual de Estrela Oca e #22 Pira de Cinzas para fendas, estilhaços e cinzas.',
  },
  {
    sceneId: 'cena-04',
    title: 'Despertos de Orun',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.orunAwakening],
    referenceCardIds: [25],
    notes: 'Referência visual fiel a #25 Titã de Obsidiana despertando nas cordilheiras.',
  },
  {
    sceneId: 'cena-05',
    title: 'Os Ferrúneos',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.firstForge],
    referenceCardIds: [1, 2],
    notes: 'Referências oficiais de #01 Colosso da Bigorna e #02 Mestre da Forja na Primeira Forja.',
  },
  {
    sceneId: 'cena-06',
    title: 'Vigília de Véspera',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.vigiliaSurvivors],
    referenceCardIds: [14, 22],
    notes: 'Referências oficiais de #14 Arauto da Cinza (figura histórica sem fala) e #22 Pira de Cinzas.',
  },
  {
    sceneId: 'cena-07',
    title: 'Os Outros Povos',
    sourceKind: 'reused',
    aspectRatio: 'triptych_portrait',
    assetPaths: [
      GENERATED_ASSETS.heroQuimeraMuitasFormas,
      GENERATED_ASSETS.heroMestreLacos,
      GENERATED_ASSETS.heroCoracaoFloresta,
    ],
    referenceCardIds: [71, 78, 100],
    notes: 'Tríptico sem moldura com bordas transparentes integrando #71, #78 e #100 lado a lado em proporção preservada.',
  },
  {
    sceneId: 'cena-08',
    title: 'O Duelo de Colunas',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.factionsWar],
    referenceCardIds: [1, 14, 25],
    notes: 'Pintura panorâmica exclusiva 16:9 retratando o confronto aberto entre as facções em linhas alinhadas.',
  },
  {
    sceneId: 'cena-09',
    title: 'A Escolha',
    sourceKind: 'generated',
    aspectRatio: '16:9',
    assetPaths: [PROLOGUE_GENERATED_ASSETS.theChoice],
    referenceCardIds: [],
    notes: 'Pintura panorâmica exclusiva 16:9 de santuário diante do vale partido e seis estandartes antes da escolha.',
  },
];


