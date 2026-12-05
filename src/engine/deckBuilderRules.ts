import { CardDefinition, findCard } from '../data/cards';

export type DeckAddBlockReason =
  | 'starter_readonly'
  | 'unowned'
  | 'max_owned'
  | 'max_copies'
  | 'hero_limit'
  | 'deck_full'
  | null;

export interface DeckAddEligibility {
  allowed: boolean;
  reason: DeckAddBlockReason;
  badgeLabel: string | null;
  tooltip: string;
  owned: number;
  inDeck: number;
  maxAllowed: number;
}

/**
 * Single shared source of truth for whether a card can be added to the active deck draft.
 * Used identically by visual disabled states AND add-card click/drag handlers so blocked
 * cards are genuinely disabled rather than clickable-then-erroring.
 */
export function canAddCardToDraft(
  card: CardDefinition,
  draftCards: ReadonlyArray<number>,
  collection: Readonly<Record<number, number>>,
  isStarterSelected: boolean
): DeckAddEligibility {
  const owned = Math.max(0, Math.floor(collection[card.id] ?? 0));
  const copyCap = card.isHero ? 1 : 2;
  const maxAllowed = Math.min(owned, copyCap);
  const inDeck = draftCards.reduce((acc, id) => (id === card.id ? acc + 1 : acc), 0);

  if (isStarterSelected) {
    return {
      allowed: false,
      reason: 'starter_readonly',
      badgeLabel: owned === 0 ? 'Não possuída' : 'Deck inicial',
      tooltip:
        owned === 0
          ? 'Carta ainda não possuída. Abra pacotes para obtê-la.'
          : 'Decks iniciais são somente leitura. Duplique ou crie um deck personalizado.',
      owned,
      inDeck,
      maxAllowed,
    };
  }

  if (owned === 0) {
    return {
      allowed: false,
      reason: 'unowned',
      badgeLabel: 'Bloqueada',
      tooltip: 'Você ainda não possui cópias desta carta na coleção.',
      owned,
      inDeck,
      maxAllowed,
    };
  }

  if (inDeck >= copyCap) {
    return {
      allowed: false,
      reason: 'max_copies',
      badgeLabel: card.isHero ? '1/1 Herói' : 'Máx. 2/2',
      tooltip: card.isHero
        ? 'Limite de 1 cópia de Herói por deck atingido.'
        : 'Limite de 2 cópias desta carta por deck atingido.',
      owned,
      inDeck,
      maxAllowed,
    };
  }

  if (inDeck >= owned) {
    return {
      allowed: false,
      reason: 'max_owned',
      badgeLabel: 'Esgotada',
      tooltip: `Todas as suas ${owned} cópia${owned > 1 ? 's' : ''} já estão neste deck.`,
      owned,
      inDeck,
      maxAllowed,
    };
  }

  if (card.isHero) {
    const existingHeroId = draftCards.find((id) => findCard(id)?.isHero);
    if (existingHeroId !== undefined) {
      const heroName = findCard(existingHeroId)?.name ?? 'outro Herói';
      return {
        allowed: false,
        reason: 'hero_limit',
        badgeLabel: 'Limite Herói',
        tooltip: `Cada deck pode conter no máximo 1 Herói (atual: ${heroName}).`,
        owned,
        inDeck,
        maxAllowed,
      };
    }
  }

  if (draftCards.length >= 30) {
    return {
      allowed: false,
      reason: 'deck_full',
      badgeLabel: 'Deck cheio',
      tooltip: 'O deck já possui 30 cartas. Remova uma carta antes de adicionar outra.',
      owned,
      inDeck,
      maxAllowed,
    };
  }

  return {
    allowed: true,
    reason: null,
    badgeLabel: null,
    tooltip: `Adicionar ${card.name} (${inDeck}/${maxAllowed} no deck).`,
    owned,
    inDeck,
    maxAllowed,
  };
}
