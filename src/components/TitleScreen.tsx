import React, { useEffect, useState } from 'react';
import { BookOpen, Compass, FlaskConical, History, Layers, Package, Settings, Swords } from 'lucide-react';
import { CARDS, DeckDefinition } from '../data/cards';
import { GENERATED_ASSETS } from '../data/assets';
import { AiOpponentMode } from '../utils/storage';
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
  onOpenTutorial: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenBalanceLab: () => void;
  recoveredNotice?: boolean;
  onDismissRecoveredNotice?: () => void;
  deckErrorNotice?: string | null;
  onDismissDeckError?: () => void;
}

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
  onOpenTutorial,
  onOpenHistory,
  onOpenSettings,
  onOpenBalanceLab,
  recoveredNotice,
  onDismissRecoveredNotice,
  deckErrorNotice,
  onDismissDeckError,
}) => {
  const [bgFailed, setBgFailed] = useState(false);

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

  const aiSelectValue = aiOpponentMode === 'random' ? '__random__' : selectedAiDeckId;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0D0E11] text-[#F1EBE0] flex flex-col justify-between select-none">
      {/* Full-viewport painted dark-fantasy backdrop */}
      {!bgFailed ? (
        <img
          src={GENERATED_ASSETS.titleBackdrop}
          alt="Monólito fraturado da Estrela Oca"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_46%,#2C221A_0%,#14171D_48%,#0B0C0F_100%)]" />
      )}

      {/* Subtle directional readability scrim on left negative space */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(10,11,14,0.93) 0%, rgba(10,11,14,0.74) 42%, rgba(10,11,14,0.18) 74%, rgba(10,11,14,0.35) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
        style={{
          background: 'linear-gradient(to top, rgba(10,11,14,0.92) 0%, rgba(10,11,14,0) 100%)',
        }}
      />

      {/* Quiet top-right balance strip */}
      <div className="relative z-10 flex items-center justify-end px-8 pt-6 gap-6 text-xs text-[#D6C9A7] tabular-nums">
        {recoveredNotice && (
          <div className="mr-auto flex items-center gap-3 px-3 py-1.5 bg-[#2A1D18]/90 border border-[#E58A43]/60 text-[#F1EBE0]">
            <span>Progresso local restaurado com segurança após leitura inválida.</span>
            {onDismissRecoveredNotice && (
              <button
                type="button"
                onClick={onDismissRecoveredNotice}
                className="underline text-[#F2B45B] cursor-pointer"
              >
                Dispensar
              </button>
            )}
          </div>
        )}
        <span className="inline-flex items-center gap-1.5 title-text-shadow">
          <PointsCoinIcon size={15} />
          <strong className="text-[#F4EFE4] font-semibold">{points}</strong> Pontos
        </span>
        <span className="text-[#8E877A]">·</span>
        <span className="title-text-shadow">
          Coleção <strong className="text-[#F4EFE4] font-semibold">{ownedUniqueCount}/{CARDS.length}</strong>
        </span>
      </div>

      {/* Left-aligned main title lockup & primary actions */}
      <main className="relative z-10 px-10 md:px-16 max-w-2xl my-auto space-y-6">
        <div className="space-y-3">
          <HollowStarEmblem size={56} className="drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]" />
          <h1 className="font-display text-5xl md:text-6xl font-bold tracking-[0.06em] text-[#F6F1E7] leading-[1.02] title-text-shadow">
            ESTRELA OCA
          </h1>
          <p className="font-display text-sm md:text-base tracking-[0.26em] uppercase text-[#D6C9A7] title-text-shadow">
            Duelo de Colunas
          </p>
          <p className="text-sm text-[#CFC7B7] max-w-md leading-relaxed title-text-shadow">
            Quatro colunas alinhadas, zero mana, decisões imediatas. Domine posicionamento, equipamentos e respostas instantâneas.
          </p>
        </div>

        {/* Compact duel deck selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg pt-1">
          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0] title-text-shadow">
              Seu Deck
            </span>
            <select
              aria-label="Seu Deck"
              value={selectedPlayerDeckId}
              onChange={(e) => onSelectPlayerDeck(e.target.value)}
              className="w-full px-3 py-2 bg-[#14171D]/92 border border-white/18 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none cursor-pointer"
            >
              {allDecks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0] title-text-shadow">
              Adversário (IA)
            </span>
            <select
              aria-label="Adversário (IA)"
              value={aiSelectValue}
              onChange={(e) => onSelectAiOpponentOption(e.target.value)}
              className="w-full px-3 py-2 bg-[#14171D]/92 border border-white/18 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none cursor-pointer"
            >
              <option value="__random__">Aleatório · Deck Gerado (30 cartas)</option>
              <optgroup label="Decks Fixos">
                {allDecks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        </div>

        {deckErrorNotice && (
          <div
            role="alert"
            className="max-w-xl flex items-center justify-between gap-3 px-3.5 py-2 bg-[#2B1615]/92 border border-[#E06D58]/70 text-xs text-[#F4E6E2]"
          >
            <span>{deckErrorNotice}</span>
            {onDismissDeckError && (
              <button
                type="button"
                onClick={onDismissDeckError}
                className="underline shrink-0 text-[#F2B45B] cursor-pointer"
              >
                Fechar
              </button>
            )}
          </div>
        )}

        {/* Primary duel & mode actions */}
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartDuel();
            }}
            className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold text-sm tracking-[0.08em] uppercase shadow-[0_10px_28px_rgba(0,0,0,0.65)] transition-colors cursor-pointer"
          >
            <Swords size={16} />
            <span>Jogar Duelo</span>
          </button>

          <button
            type="button"
            data-testid="open-roguelike-btn"
            onClick={onOpenRoguelike}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#162024]/92 hover:bg-[#1E2C31] border border-[#81A7A0]/70 text-[#E4F0ED] font-display font-semibold text-xs tracking-[0.06em] uppercase transition-colors cursor-pointer"
          >
            <Compass size={15} className="text-[#81A7A0]" />
            <span>
              {activeRoguelikeStage
                ? `Continuar Jornada (${activeRoguelikeStage}/5)`
                : 'Jornada Roguelike'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCollection}
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#15181F]/90 hover:bg-[#1E232D] border border-white/20 text-[#F1EBE0] font-medium text-sm transition-colors cursor-pointer"
          >
            <Layers size={15} />
            <span>Coleção e Decks</span>
          </button>

          <button
            type="button"
            onClick={onOpenPacks}
            data-testid="title-packs-btn"
            className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-[#15181F]/90 hover:bg-[#1E232D] border border-white/20 text-[#F1EBE0] font-medium text-sm transition-colors cursor-pointer"
          >
            <Package size={15} className={points >= 350 ? 'text-[#F2B45B]' : undefined} />
            <span>Pacotes</span>
            {points >= 350 && (
              <span
                data-testid="packs-available-badge"
                title={`Pontos suficientes para abrir ${Math.floor(points / 350)} Pacote(s) Geral`}
                className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums bg-[#2C2012] border border-[#F2B45B]/75 text-[#FCE0A8]"
              >
                {Math.floor(points / 350)}
              </span>
            )}
          </button>
        </div>
      </main>

      {/* Bottom subtle utility row + single flat control hint */}
      <footer className="relative z-10 px-10 md:px-16 pb-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#BEB6A7]">
        <nav aria-label="Utilitários" className="flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={onOpenTutorial}
            className="inline-flex items-center gap-1.5 hover:text-[#F4EFE4] transition-colors cursor-pointer"
          >
            <BookOpen size={14} />
            <span>Tutorial</span>
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 hover:text-[#F4EFE4] transition-colors cursor-pointer"
          >
            <History size={14} />
            <span>Histórico</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 hover:text-[#F4EFE4] transition-colors cursor-pointer"
          >
            <Settings size={14} />
            <span>Configurações</span>
          </button>
          <button
            type="button"
            data-testid="open-balance-lab-btn"
            onClick={onOpenBalanceLab}
            className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#161920]/90 hover:bg-[#211B15] border border-[#F2B45B]/45 hover:border-[#F2B45B]/85 text-[#F1DFC0] transition-colors cursor-pointer"
          >
            <FlaskConical size={13} className="text-[#F2B45B]" />
            <span>Laboratório de Balanceamento</span>
          </button>
        </nav>

        <p className="text-[11px] text-[#9E978B] title-text-shadow">
          Enter ou Espaço Iniciar · Esc Pausar
        </p>
      </footer>
    </div>
  );
};
