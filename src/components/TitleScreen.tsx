import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Compass,
  FlaskConical,
  History,
  Layers,
  Package,
  ScrollText,
  Settings,
  Swords,
} from 'lucide-react';
import { CARDS, CardDefinition, DeckDefinition } from '../data/cards';
import { GENERATED_ASSETS } from '../data/assets';
import { AiOpponentMode } from '../utils/storage';
import { CardArtwork } from './CardArtwork';
import { HollowStarEmblem, PointsCoinIcon } from './GameIcons';

interface TitleScreenProps {
  points: number;
  ownedUniqueCount: number;
  allDecks: DeckDefinition[];
  selectedPlayerDeckId: string;
  selectedAiDeckId: string;
  aiOpponentMode: AiOpponentMode;
  activeRoguelikeStage?: number | null;
  onSelectPlayerDeck: (id: string) => void;
  onSelectAiOpponentOption: (value: string) => void;
  onStartDuel: () => void;
  onOpenRoguelike: () => void;
  onOpenCollection: () => void;
  onOpenPacks: () => void;
  onOpenPrologue: () => void;
  onOpenTutorial: () => void;
  onStartTutorial: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenBalanceLab: () => void;
  recoveredNotice?: boolean;
  onDismissRecoveredNotice?: () => void;
  deckErrorNotice?: string | null;
  onDismissDeckError?: () => void;
}

interface NavCardCornerBracketsProps {
  strokeClass: string;
}

/** Crisp dark-metal 4-corner engraved brackets with distortion-free strokes across all card sizes. */
const NavCardCornerBrackets: React.FC<NavCardCornerBracketsProps> = ({ strokeClass }) => {
  const base = `pointer-events-none absolute w-4 h-4 xl:w-[18px] xl:h-[18px] z-20 transition-colors duration-300 ${strokeClass}`;
  return (
    <>
      <svg aria-hidden="true" viewBox="0 0 18 18" className={`${base} top-[6px] left-[6px]`} fill="none">
        <path d="M1 16 V1 H16" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4.5 11 V4.5 H11" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.65" />
      </svg>
      <svg aria-hidden="true" viewBox="0 0 18 18" className={`${base} top-[6px] right-[6px]`} fill="none">
        <path d="M2 1 H17 V16" stroke="currentColor" strokeWidth="1.5" />
        <path d="M7 4.5 H13.5 V11" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.65" />
      </svg>
      <svg aria-hidden="true" viewBox="0 0 18 18" className={`${base} bottom-[6px] left-[6px]`} fill="none">
        <path d="M1 2 V17 H16" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4.5 7 V13.5 H11" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.65" />
      </svg>
      <svg aria-hidden="true" viewBox="0 0 18 18" className={`${base} bottom-[6px] right-[6px]`} fill="none">
        <path d="M2 17 H17 V2" stroke="currentColor" strokeWidth="1.5" />
        <path d="M7 13.5 H13.5 V7" stroke="currentColor" strokeWidth="0.7" strokeOpacity="0.65" />
      </svg>
    </>
  );
};

export const TitleScreen: React.FC<TitleScreenProps> = ({
  points,
  ownedUniqueCount,
  allDecks,
  selectedPlayerDeckId,
  selectedAiDeckId,
  aiOpponentMode,
  activeRoguelikeStage,
  onSelectPlayerDeck,
  onSelectAiOpponentOption,
  onStartDuel,
  onOpenRoguelike,
  onOpenCollection,
  onOpenPacks,
  onOpenPrologue,
  onOpenTutorial,
  onStartTutorial,
  onOpenHistory,
  onOpenSettings,
  onOpenBalanceLab,
  recoveredNotice,
  onDismissRecoveredNotice,
  deckErrorNotice,
  onDismissDeckError,
}) => {
  const [bgFailed, setBgFailed] = useState(false);

  // Preserve exact existing Enter / Space duel launch keyboard contract
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'SELECT' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (target && target.tagName === 'BUTTON' && target.getAttribute('data-start') !== 'true') {
          return;
        }
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        onStartDuel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStartDuel]);

  // Resolve real official card entries for the 4 navigation cards
  const navArtCards = useMemo(() => {
    const byId = (id: number): CardDefinition =>
      CARDS.find((c) => c.id === id) ?? CARDS[0];
    return {
      duel: byId(1), // #1 Colosso da Bigorna
      roguelike: byId(71), // #71 Quimera das Muitas Formas
      collection: byId(78), // #78 Mestre dos Laços
      packs: byId(100), // #100 Coração da Floresta
    };
  }, []);

  const aiSelectValue = aiOpponentMode === 'random' ? '__random__' : selectedAiDeckId;
  const availablePacks = Math.floor(points / 350);

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#0A0B0E] text-[#F1EBE0] flex flex-col justify-between select-none">
      {/* §5 Isolated cinematic backdrop layer (ONLY this layer moves; UI remains fixed) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        {!bgFailed ? (
          <img
            src={GENERATED_ASSETS.titleBackdrop}
            alt="Monólito fraturado da Estrela Oca"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="title-backdrop-breathe w-full h-full object-cover object-[62%_44%]"
          />
        ) : (
          <div className="w-full h-full bg-[radial-gradient(circle_at_68%_46%,#2C221A_0%,#14171D_48%,#090A0D_100%)]" />
        )}

        {/* Independent slow-drifting atmospheric mist & ambient lighting */}
        <div className="title-mist-layer-a absolute -inset-[8%]" />
        <div className="title-mist-layer-b absolute -inset-[8%]" />

        {/* Directional readability scrim & dark edge vignette */}
        <div className="title-scrim-main absolute inset-0" />
        <div className="title-vignette absolute inset-0" />
      </div>

      {/* §6 Top utility header: optional recovery notice + refined metallic resource counters */}
      <header className="relative z-20 flex flex-wrap items-center justify-end gap-3 px-6 sm:px-8 lg:px-12 pt-5 pb-2">
        {recoveredNotice && (
          <div className="mr-auto flex items-center gap-3 px-3.5 py-1.5 rounded-[2px] bg-[#241813]/92 border border-[#E58A43]/60 text-xs text-[#F1EBE0] shadow-[0_8px_22px_rgba(0,0,0,0.6)]">
            <span>Progresso local restaurado com segurança após leitura inválida.</span>
            {onDismissRecoveredNotice && (
              <button
                type="button"
                onClick={onDismissRecoveredNotice}
                className="underline text-[#F2B45B] hover:text-[#FCE0A8] shrink-0 cursor-pointer"
              >
                Dispensar
              </button>
            )}
          </div>
        )}

        <div className="title-metal-panel inline-flex items-center border border-[#8E7B5B]/35 rounded-[2px] divide-x divide-[#8E7B5B]/25 text-xs tabular-nums">
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-[#D6C9A7]"
            title="Pontos acumulados para abrir pacotes"
          >
            <PointsCoinIcon size={15} />
            <strong className="text-[#F5EFE4] font-semibold tracking-wide">{points}</strong>
            <span className="text-[11px] text-[#B8AF9E]">Pontos</span>
          </div>
          <div
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-[#D6C9A7]"
            title="Cartas únicas desbloqueadas na coleção"
          >
            <Layers size={13} className="text-[#81A7A0]" />
            <span className="text-[11px] text-[#B8AF9E]">Coleção</span>
            <strong className="text-[#F5EFE4] font-semibold tracking-wide">
              {ownedUniqueCount}/{CARDS.length}
            </strong>
          </div>
        </div>
      </header>

      {/* §2 Two-sector primary menu layout (left ~30–33% identity/config, right ~67–70% 4-card fan) */}
      <main className="relative z-10 flex-1 flex items-center w-full max-w-[1540px] mx-auto px-6 sm:px-8 lg:px-8 xl:px-12 2xl:px-14 py-6 lg:py-2 min-h-0">
        <div className="w-full flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-10 lg:gap-6 xl:gap-9">
          {/* Left Sector (~30–34% desktop width): identity, short lore/rules line, refined deck selectors */}
          <section
            aria-label="Identidade e configuração do duelo"
            className="w-full lg:w-[30%] lg:min-w-[274px] lg:max-w-[392px] shrink-0 space-y-6"
          >
            <div className="space-y-3">
              <div className="flex items-center gap-3.5">
                <HollowStarEmblem
                  size={54}
                  className="shrink-0 drop-shadow-[0_6px_22px_rgba(0,0,0,0.9)]"
                />
                <span
                  aria-hidden="true"
                  className="h-px flex-1 max-w-[112px] bg-gradient-to-r from-[#C89B54]/65 via-[#8E7B5B]/30 to-transparent"
                />
              </div>

              <div className="space-y-1.5">
                <h1 className="font-display text-4xl sm:text-5xl xl:text-[54px] font-bold tracking-[0.065em] text-[#F6F1E7] leading-[1.01] title-text-shadow">
                  ESTRELA OCA
                </h1>
                <p className="font-display text-xs sm:text-sm xl:text-[15px] tracking-[0.26em] uppercase text-[#D6C49A] title-text-shadow">
                  Duelo de Colunas
                </p>
              </div>

              <p className="text-[13px] xl:text-sm text-[#CFC7B7]/95 max-w-[38ch] leading-relaxed title-text-shadow pt-0.5">
                Quatro colunas alinhadas, zero mana, decisões imediatas. Domine posicionamento,
                equipamentos e respostas instantâneas.
              </p>
            </div>

            {/* Subtle engraved bronze divider */}
            <div aria-hidden="true" className="flex items-center gap-2.5 max-w-sm">
              <span className="h-px flex-1 bg-gradient-to-r from-[#C89B54]/55 to-[#5C5244]/25" />
              <span className="w-1.5 h-1.5 rotate-45 border border-[#C89B54]/70 bg-[#1B1712]" />
              <span className="h-px w-14 bg-gradient-to-r from-[#5C5244]/25 to-transparent" />
            </div>

            {/* Refined dark-metal deck & AI opponent selectors */}
            <div className="title-metal-panel relative max-w-md lg:max-w-none rounded-[2px] border border-[#8E7B5B]/32 p-4 space-y-3.5">
              {/* Quiet top metallic accent line */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-[#D6B06A]/45 to-transparent"
              />

              <label className="block space-y-1.5">
                <span className="flex items-center justify-between text-[11px] font-display tracking-[0.14em] uppercase text-[#C7BC9F]">
                  <span>Seu Deck</span>
                  <span className="h-px w-8 bg-[#8E7B5B]/35" aria-hidden="true" />
                </span>
                <div className="relative">
                  <select
                    aria-label="Seu Deck"
                    value={selectedPlayerDeckId}
                    onChange={(e) => onSelectPlayerDeck(e.target.value)}
                    className="title-metal-select appearance-none w-full pl-3 pr-9 py-2.5 rounded-[2px] border border-[#746753]/48 text-xs sm:text-[13px] text-[#F4EFE4] focus:border-[#E5B663] focus:outline-none transition-colors cursor-pointer truncate"
                  >
                    {allDecks.map((d) => (
                      <option key={d.id} value={d.id} className="bg-[#111318] text-[#F4EFE4]">
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#C89B54]/80"
                  />
                </div>
              </label>

              <label className="block space-y-1.5">
                <span className="flex items-center justify-between text-[11px] font-display tracking-[0.14em] uppercase text-[#C7BC9F]">
                  <span>Adversário (IA)</span>
                  <span className="h-px w-8 bg-[#81A7A0]/35" aria-hidden="true" />
                </span>
                <div className="relative">
                  <select
                    aria-label="Adversário (IA)"
                    value={aiSelectValue}
                    onChange={(e) => onSelectAiOpponentOption(e.target.value)}
                    className="title-metal-select appearance-none w-full pl-3 pr-9 py-2.5 rounded-[2px] border border-[#746753]/48 text-xs sm:text-[13px] text-[#F4EFE4] focus:border-[#E5B663] focus:outline-none transition-colors cursor-pointer truncate"
                  >
                    <option value="__random__" className="bg-[#111318] text-[#F4EFE4]">
                      Aleatório · Deck Gerado (30 cartas)
                    </option>
                    <optgroup label="Decks Fixos" className="bg-[#111318] text-[#C7BC9F]">
                      {allDecks.map((d) => (
                        <option key={d.id} value={d.id} className="bg-[#111318] text-[#F4EFE4]">
                          {d.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <ChevronDown
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[#81A7A0]/80"
                  />
                </div>
              </label>
            </div>

            {deckErrorNotice && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[2px] bg-[#281413]/94 border border-[#E06D58]/70 text-xs text-[#F4E6E2] shadow-[0_8px_20px_rgba(0,0,0,0.55)]"
              >
                <span className="leading-snug">{deckErrorNotice}</span>
                {onDismissDeckError && (
                  <button
                    type="button"
                    onClick={onDismissDeckError}
                    className="underline shrink-0 text-[#F2B45B] hover:text-[#FCE0A8] cursor-pointer"
                  >
                    Fechar
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Center / Right Sector (~66–70% desktop width): Gwent-style 4 vertical navigation cards */}
          <nav
            aria-label="Modos e navegação principal"
            className="flex-1 min-w-0 flex items-center justify-center lg:justify-end py-2 lg:py-10 lg:pr-1 xl:pr-2"
          >
            <div className="title-card-fan w-full grid grid-cols-1 min-[440px]:grid-cols-2 gap-4 sm:gap-5 lg:w-auto lg:flex lg:items-center lg:justify-center lg:gap-1.5 xl:gap-2.5">
              {/* CARD 1 — JOGAR DUELO (#1 Colosso da Bigorna) — Primary Highlighted Card */}
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStartDuel();
                }}
                className="title-nav-card title-nav-card--primary title-nav-card--slot-0 group relative w-full lg:w-[clamp(148px,14.6vw,222px)] lg:mr-1 xl:mr-1.5 aspect-[5/7] max-h-[60vh] overflow-hidden border-[2px] bg-[#0B0C10] text-left cursor-pointer shrink-0"
              >
                <div className="absolute inset-0 pointer-events-none">
                  <CardArtwork card={navArtCards.duel} className="w-full h-full" />
                </div>

                {/* Inner metal double-bevel & corner brackets */}
                <div
                  aria-hidden="true"
                  className="title-nav-card-vignette pointer-events-none absolute inset-0 z-10"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[3px] z-10 border border-[#E5BD73]/40 group-hover:border-[#FCE0A8]/70 group-focus-visible:border-[#FCE0A8]/70 transition-colors duration-300"
                />
                <NavCardCornerBrackets strokeClass="text-[#DFB468]/85 group-hover:text-[#FCE0A8] group-focus-visible:text-[#FCE0A8]" />

                {/* Subtle directional bronze-gold sheen */}
                <div
                  aria-hidden="true"
                  className="title-nav-card-sheen pointer-events-none absolute inset-0 z-10"
                />

                {/* Top tiny forged diamond pin */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5"
                >
                  <span className="w-5 h-px bg-gradient-to-r from-transparent to-[#DFB468]/75" />
                  <span className="w-1.5 h-1.5 rotate-45 bg-[#DFB468]/90 shadow-[0_0_6px_rgba(242,180,91,0.55)]" />
                  <span className="w-5 h-px bg-gradient-to-l from-transparent to-[#DFB468]/75" />
                </div>

                {/* Bottom contrast gradient & card title */}
                <div
                  aria-hidden="true"
                  className="title-nav-card-scrim pointer-events-none absolute inset-0 z-10"
                />
                <div className="relative z-20 h-full flex flex-col justify-end px-5 pb-5 lg:px-4 lg:pb-4 xl:px-5 xl:pb-5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-[2px] border border-[#E5BD73]/60 bg-[#1B140E]/90 text-[#F2B45B] shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
                      <Swords size={13} />
                    </span>
                    <span className="h-px flex-1 bg-gradient-to-r from-[#DFB468]/65 to-transparent" />
                  </div>
                  <span className="font-display text-lg lg:text-[15px] xl:text-[18px] 2xl:text-[20px] font-bold tracking-[0.055em] uppercase text-[#FAF5EA] leading-[1.12] title-text-shadow">
                    Jogar Duelo
                  </span>
                  <span className="mt-1.5 text-xs lg:text-[10.5px] xl:text-[11.5px] text-[#D6CCBA]/92 leading-snug line-clamp-2 title-text-shadow">
                    Enfrente a IA com o deck selecionado.
                  </span>
                </div>
              </button>

              {/* CARD 2 — JORNADA (#71 Quimera das Muitas Formas) */}
              <button
                type="button"
                data-testid="open-roguelike-btn"
                onClick={onOpenRoguelike}
                className="title-nav-card title-nav-card--secondary title-nav-card--slot-1 group relative w-full lg:w-[clamp(148px,14.6vw,222px)] aspect-[5/7] max-h-[60vh] overflow-hidden border-[1.5px] bg-[#0B0C10] text-left cursor-pointer shrink-0"
              >
                <div className="absolute inset-0 pointer-events-none">
                  <CardArtwork card={navArtCards.roguelike} className="w-full h-full" />
                </div>

                <div
                  aria-hidden="true"
                  className="title-nav-card-vignette pointer-events-none absolute inset-0 z-10"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[3px] z-10 border border-[#81A7A0]/28 group-hover:border-[#DFB468]/65 group-focus-visible:border-[#DFB468]/65 transition-colors duration-300"
                />
                <NavCardCornerBrackets strokeClass="text-[#9E9585]/60 group-hover:text-[#E8C580] group-focus-visible:text-[#E8C580]" />
                <div
                  aria-hidden="true"
                  className="title-nav-card-sheen pointer-events-none absolute inset-0 z-10"
                />

                <div
                  aria-hidden="true"
                  className="title-nav-card-scrim pointer-events-none absolute inset-0 z-10"
                />
                <div className="relative z-20 h-full flex flex-col justify-end px-5 pb-5 lg:px-4 lg:pb-4 xl:px-5 xl:pb-5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-[2px] border border-[#81A7A0]/50 group-hover:border-[#E5BD73]/65 bg-[#10181B]/90 text-[#81A7A0] group-hover:text-[#F2B45B] transition-colors duration-300 shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
                      <Compass size={13} />
                    </span>
                    <span className="h-px flex-1 bg-gradient-to-r from-[#81A7A0]/50 group-hover:from-[#DFB468]/60 to-transparent transition-colors duration-300" />
                  </div>
                  <span className="font-display text-base lg:text-[13.5px] xl:text-[16.5px] 2xl:text-[18px] font-bold tracking-[0.05em] uppercase text-[#F1ECE2] group-hover:text-[#FAF5EA] leading-[1.15] title-text-shadow">
                    {activeRoguelikeStage
                      ? `Continuar Jornada (${activeRoguelikeStage}/5)`
                      : 'Jornada'}
                  </span>
                  <span className="mt-1.5 text-xs lg:text-[10.5px] xl:text-[11.5px] text-[#C7BFAE]/88 leading-snug line-clamp-2 title-text-shadow">
                    {activeRoguelikeStage
                      ? 'Retome sua expedição roguelike em andamento.'
                      : 'Expedição roguelike de cinco duelos.'}
                  </span>
                </div>
              </button>

              {/* CARD 3 — COLEÇÃO E DECKS (#78 Mestre dos Laços) */}
              <button
                type="button"
                onClick={onOpenCollection}
                className="title-nav-card title-nav-card--secondary title-nav-card--slot-2 group relative w-full lg:w-[clamp(148px,14.6vw,222px)] aspect-[5/7] max-h-[60vh] overflow-hidden border-[1.5px] bg-[#0B0C10] text-left cursor-pointer shrink-0"
              >
                <div className="absolute inset-0 pointer-events-none">
                  <CardArtwork card={navArtCards.collection} className="w-full h-full" />
                </div>

                <div
                  aria-hidden="true"
                  className="title-nav-card-vignette pointer-events-none absolute inset-0 z-10"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[3px] z-10 border border-[#C99B59]/25 group-hover:border-[#DFB468]/65 group-focus-visible:border-[#DFB468]/65 transition-colors duration-300"
                />
                <NavCardCornerBrackets strokeClass="text-[#9E9585]/60 group-hover:text-[#E8C580] group-focus-visible:text-[#E8C580]" />
                <div
                  aria-hidden="true"
                  className="title-nav-card-sheen pointer-events-none absolute inset-0 z-10"
                />

                <div
                  aria-hidden="true"
                  className="title-nav-card-scrim pointer-events-none absolute inset-0 z-10"
                />
                <div className="relative z-20 h-full flex flex-col justify-end px-5 pb-5 lg:px-4 lg:pb-4 xl:px-5 xl:pb-5">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-[2px] border border-[#9E8B6E]/50 group-hover:border-[#E5BD73]/65 bg-[#151412]/90 text-[#D6C49A] group-hover:text-[#F2B45B] transition-colors duration-300 shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
                      <Layers size={13} />
                    </span>
                    <span className="h-px flex-1 bg-gradient-to-r from-[#A8926E]/45 group-hover:from-[#DFB468]/60 to-transparent transition-colors duration-300" />
                  </div>
                  <span className="font-display text-base lg:text-[13.5px] xl:text-[16.5px] 2xl:text-[18px] font-bold tracking-[0.05em] uppercase text-[#F1ECE2] group-hover:text-[#FAF5EA] leading-[1.15] title-text-shadow">
                    Coleção e Decks
                  </span>
                  <span className="mt-1.5 text-xs lg:text-[10.5px] xl:text-[11.5px] text-[#C7BFAE]/88 leading-snug line-clamp-2 title-text-shadow">
                    Consulte suas cartas e forje novos decks.
                  </span>
                </div>
              </button>

              {/* CARD 4 — PACOTES (#100 Coração da Floresta) */}
              <button
                type="button"
                onClick={onOpenPacks}
                data-testid="title-packs-btn"
                className={`title-nav-card title-nav-card--secondary title-nav-card--slot-3 ${
                  availablePacks > 0 ? 'title-nav-card--packs-ready' : ''
                } group relative w-full lg:w-[clamp(148px,14.6vw,222px)] aspect-[5/7] max-h-[60vh] overflow-hidden border-[1.5px] bg-[#0B0C10] text-left cursor-pointer shrink-0`}
              >
                <div className="absolute inset-0 pointer-events-none">
                  <CardArtwork card={navArtCards.packs} className="w-full h-full" />
                </div>

                <div
                  aria-hidden="true"
                  className="title-nav-card-vignette pointer-events-none absolute inset-0 z-10"
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-[3px] z-10 border transition-colors duration-300 ${
                    availablePacks > 0
                      ? 'border-[#DFB468]/38 group-hover:border-[#FCE0A8]/70 group-focus-visible:border-[#FCE0A8]/70'
                      : 'border-[#9E9585]/24 group-hover:border-[#DFB468]/65 group-focus-visible:border-[#DFB468]/65'
                  }`}
                />
                <NavCardCornerBrackets
                  strokeClass={
                    availablePacks > 0
                      ? 'text-[#C89B54]/75 group-hover:text-[#FCE0A8] group-focus-visible:text-[#FCE0A8]'
                      : 'text-[#9E9585]/60 group-hover:text-[#E8C580] group-focus-visible:text-[#E8C580]'
                  }
                />
                <div
                  aria-hidden="true"
                  className="title-nav-card-sheen pointer-events-none absolute inset-0 z-10"
                />

                {/* Engraved brass pack counter seal when points >= 350 */}
                {points >= 350 && (
                  <span
                    data-testid="packs-available-badge"
                    title={`Pontos suficientes para abrir ${availablePacks} Pacote(s) Geral`}
                    className="absolute top-3.5 right-3.5 z-30 inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-[2px] bg-[#1C140C]/94 border border-[#E5B663]/80 text-[11px] font-display font-bold leading-none tabular-nums text-[#FCE0A8] shadow-[0_4px_14px_rgba(0,0,0,0.85)]"
                  >
                    {availablePacks}
                  </span>
                )}

                <div
                  aria-hidden="true"
                  className="title-nav-card-scrim pointer-events-none absolute inset-0 z-10"
                />
                <div className="relative z-20 h-full flex flex-col justify-end px-5 pb-5 lg:px-4 lg:pb-4 xl:px-5 xl:pb-5">
                  <div className="flex items-center gap-2 mb-2">
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-[2px] border bg-[#141712]/90 transition-colors duration-300 shadow-[0_2px_8px_rgba(0,0,0,0.75)] ${
                        points >= 350
                          ? 'border-[#E5B663]/65 text-[#F2B45B]'
                          : 'border-[#9E8B6E]/50 text-[#D6C49A] group-hover:border-[#E5BD73]/65 group-hover:text-[#F2B45B]'
                      }`}
                    >
                      <Package size={13} />
                    </span>
                    <span className="h-px flex-1 bg-gradient-to-r from-[#A8926E]/45 group-hover:from-[#DFB468]/60 to-transparent transition-colors duration-300" />
                  </div>
                  <span className="font-display text-base lg:text-[13.5px] xl:text-[16.5px] 2xl:text-[18px] font-bold tracking-[0.05em] uppercase text-[#F1ECE2] group-hover:text-[#FAF5EA] leading-[1.15] title-text-shadow">
                    Pacotes
                  </span>
                  <span className="mt-1.5 text-xs lg:text-[10.5px] xl:text-[11.5px] text-[#C7BFAE]/88 leading-snug line-clamp-2 title-text-shadow">
                    {availablePacks > 0
                      ? `${availablePacks} ${availablePacks === 1 ? 'pacote disponível' : 'pacotes disponíveis'} para abrir.`
                      : 'Expanda a coleção com seus pontos.'}
                  </span>
                </div>
              </button>
            </div>
          </nav>
        </div>
      </main>

      {/* §6 Compact aged-metal bottom utility bar + single keyboard hint */}
      <footer className="relative z-20 px-6 sm:px-8 lg:px-12 pb-5 pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#8E7B5B]/14">
        <nav aria-label="Utilitários" className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            data-testid="start-guided-tutorial-btn"
            title="Jogar partida guiada passo a passo (sem alterar pontos ou coleção)"
            onClick={onStartTutorial}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[#D49D4A]/65 bg-[#1D1811]/88 hover:bg-[#2B2216] hover:border-[#F2CE90] text-[11px] font-semibold text-[#F6DFB0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Swords size={13} className="text-[#F2B45B]" />
            <span>Aprender a jogar</span>
          </button>
          <button
            type="button"
            title="Manual oficial e glossário de regras"
            onClick={onOpenTutorial}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] border border-[#6E6352]/28 bg-[#0E1015]/75 hover:bg-[#171A21]/92 hover:border-[#C89B54]/50 text-[11px] text-[#C8C0B0] hover:text-[#F5EFE4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen size={13} className="text-[#B8A88A]" />
            <span>Manual e Glossário</span>
          </button>
          <button
            type="button"
            data-testid="open-prologue-btn"
            title="Reassistir ao prólogo narrativo da Queda da Estrela Oca"
            onClick={onOpenPrologue}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] border border-[#6E6352]/28 bg-[#0E1015]/75 hover:bg-[#171A21]/92 hover:border-[#C89B54]/50 text-[11px] text-[#C8C0B0] hover:text-[#F5EFE4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ScrollText size={13} className="text-[#B8A88A]" />
            <span>Rever Prólogo</span>
          </button>
          <button
            type="button"
            title="Crônicas de partidas anteriores"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] border border-[#6E6352]/28 bg-[#0E1015]/75 hover:bg-[#171A21]/92 hover:border-[#C89B54]/50 text-[11px] text-[#C8C0B0] hover:text-[#F5EFE4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <History size={13} className="text-[#B8A88A]" />
            <span>Histórico</span>
          </button>
          <button
            type="button"
            title="Áudio, velocidade, movimento reduzido e salvamento"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[2px] border border-[#6E6352]/28 bg-[#0E1015]/75 hover:bg-[#171A21]/92 hover:border-[#C89B54]/50 text-[11px] text-[#C8C0B0] hover:text-[#F5EFE4] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings size={13} className="text-[#B8A88A]" />
            <span>Configurações</span>
          </button>
          <button
            type="button"
            title="Simulações offline e análise de balanceamento"
            data-testid="open-balance-lab-btn"
            onClick={onOpenBalanceLab}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[#C89B54]/42 bg-[#141311]/82 hover:bg-[#1F1A14]/95 hover:border-[#E5B663]/78 text-[11px] text-[#E6D5B4] hover:text-[#FAF2DF] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FlaskConical size={13} className="text-[#D9A85B]" />
            <span>Laboratório de Balanceamento</span>
          </button>
        </nav>

        <p className="text-[11px] text-[#9A9284] tracking-wide title-text-shadow whitespace-nowrap">
          Enter ou Espaço Iniciar · Esc Pausar
        </p>
      </footer>
    </div>
  );
};
