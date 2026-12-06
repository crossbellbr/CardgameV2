import { findCard } from '../data/cards';
import { PlayerId, VisualEvent } from './types';

export interface DuelistDialogueLine {
  id: string;
  speaker: PlayerId;
  speakerName: string;
  text: string;
  tone: 'action' | 'hero' | 'response' | 'combat' | 'impact' | 'outcome';
  eventType: VisualEvent['eventType'];
  turn: number;
}

function hashPick(seedStr: string, options: string[]): string {
  let h = 0;
  for (let i = 0; i < seedStr.length; i++) {
    h = (Math.imul(31, h) + seedStr.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(h) % options.length;
  return options[idx];
}

function cardName(cardId?: number): string {
  if (!cardId) return 'uma carta';
  return findCard(cardId)?.name ?? 'uma carta';
}

function colLabel(col?: number): string {
  return col !== undefined ? `na Coluna ${col + 1}` : 'em campo';
}

/**
 * Pure deterministic translator from REAL resolved engine VisualEvents into concise,
 * atmospheric Portuguese duelist dialogue lines.
 * Rejected / invalid player actions never emit VisualEvents and thus never generate dialogue.
 */
export function buildDialogueFromVisualEvent(
  event: VisualEvent,
  options: { playerName?: string; opponentName?: string; turn?: number } = {}
): DuelistDialogueLine | null {
  const playerName = options.playerName ?? 'Você';
  const opponentName = options.opponentName ?? 'Adversário';
  const turn = options.turn ?? 1;
  const speakerOf = (p: PlayerId) => (p === 'player' ? playerName : opponentName);
  const srcPlayer = event.source?.player;
  const tgtPlayer = event.target?.player;
  const name = cardName(event.cardId);
  const seed = `${event.eventId}-${turn}-${event.cardId ?? 0}`;

  switch (event.eventType) {
    case 'hero-summoned': {
      const speaker: PlayerId = srcPlayer ?? tgtPlayer ?? 'player';
      const line =
        speaker === 'player'
          ? hashPick(seed, [
              `Eu invoco meu Herói: ${name}!`,
              `Erga-se ${colLabel(event.target?.col)}, ${name}!`,
            ])
          : hashPick(seed, [
              `Contemple a chegada de ${name}!`,
              `Eu chamo ${name} para esta batalha!`,
            ]);
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: line,
        tone: 'hero',
        eventType: event.eventType,
        turn,
      };
    }

    case 'monster-summoned': {
      const speaker: PlayerId = srcPlayer ?? tgtPlayer ?? 'player';
      const line =
        speaker === 'player'
          ? hashPick(seed, [
              `Eu invoco ${name} ${colLabel(event.target?.col)}.`,
              `Avance, ${name}!`,
              `${name} entra em formação ${colLabel(event.target?.col)}.`,
            ])
          : hashPick(seed, [
              `Eu invoco ${name} ${colLabel(event.target?.col)}.`,
              `Entre em campo, ${name}.`,
              `${name} toma a linha ${colLabel(event.target?.col)}.`,
            ]);
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: line,
        tone: 'action',
        eventType: event.eventType,
        turn,
      };
    }

    case 'equipment-attached': {
      const speaker: PlayerId = srcPlayer ?? tgtPlayer ?? 'player';
      const col = event.target?.col;
      const line =
        col !== undefined
          ? `Anexo ${name} ao meu monstro na Coluna ${col + 1}.`
          : `Eu equipo ${name}!`;
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: line,
        tone: 'action',
        eventType: event.eventType,
        turn,
      };
    }

    case 'spell-activated': {
      const speaker: PlayerId = srcPlayer ?? 'player';
      const line = hashPick(seed, [
        `Ativo a magia ${name}!`,
        `Eu conjuro ${name}.`,
      ]);
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: line,
        tone: 'action',
        eventType: event.eventType,
        turn,
      };
    }

    case 'response-activated': {
      const speaker: PlayerId = srcPlayer ?? 'player';
      const line = hashPick(seed, [
        `Resposta! Ativo ${name}!`,
        `Ainda não — ativo a Carta Resposta ${name}!`,
      ]);
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: line,
        tone: 'response',
        eventType: event.eventType,
        turn,
      };
    }

    case 'attack-declared': {
      const speaker: PlayerId = srcPlayer ?? 'player';
      const col = event.source?.col;
      const isDirect = event.result?.toLowerCase().includes('vazia');
      const line = isDirect
        ? `${name} avança sobre a coluna vazia!`
        : col !== undefined
        ? `${name} ataca pela Coluna ${col + 1}!`
        : `${name} declara ataque!`;
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: line,
        tone: 'combat',
        eventType: event.eventType,
        turn,
      };
    }

    case 'monster-sacrificed': {
      const speaker: PlayerId = srcPlayer ?? tgtPlayer ?? 'player';
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: `Sacrifico ${name} para comprar uma nova carta.`,
        tone: 'action',
        eventType: event.eventType,
        turn,
      };
    }

    case 'monster-moved': {
      const speaker: PlayerId = srcPlayer ?? tgtPlayer ?? 'player';
      if (event.target?.player && srcPlayer && event.target.player !== srcPlayer) {
        return {
          id: `dlg-${event.eventId}`,
          speaker,
          speakerName: speakerOf(speaker),
          text: `Desloco ${name} para a Coluna ${(event.target.col ?? 0) + 1}!`,
          tone: 'action',
          eventType: event.eventType,
          turn,
        };
      }
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: `Reposiciono ${name} ${colLabel(event.target?.col)}.`,
        tone: 'action',
        eventType: event.eventType,
        turn,
      };
    }

    case 'monsters-swapped': {
      const speaker: PlayerId = srcPlayer ?? 'player';
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: 'Troco a posição da minha linha!',
        tone: 'action',
        eventType: event.eventType,
        turn,
      };
    }

    case 'combat-tie': {
      const speaker: PlayerId = srcPlayer ?? 'ai';
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: 'Forças iguais — ambos caem no choque!',
        tone: 'impact',
        eventType: event.eventType,
        turn,
      };
    }

    case 'monster-destroyed': {
      const victimSide: PlayerId = tgtPlayer ?? srcPlayer ?? 'ai';
      const victor: PlayerId = victimSide === 'player' ? 'ai' : 'player';
      // Only speak on destruction when driven by an effect or decisive strike
      if (!event.cardId) return null;
      return {
        id: `dlg-${event.eventId}`,
        speaker: victor,
        speakerName: speakerOf(victor),
        text: `${name} foi destruído!`,
        tone: 'impact',
        eventType: event.eventType,
        turn,
      };
    }

    case 'monster-transformed': {
      const speaker: PlayerId = srcPlayer ?? tgtPlayer ?? 'player';
      const line = hashPick(seed, [
        `Transformação! ${name} assume sua nova forma ${colLabel(event.target?.col)}!`,
        `A forma se refaz — ${name} desperta ${colLabel(event.target?.col)}!`,
      ]);
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: line,
        tone: findCard(event.cardId ?? 0)?.isHero ? 'hero' : 'action',
        eventType: event.eventType,
        turn,
      };
    }

    case 'card-returned': {
      const speaker: PlayerId = srcPlayer ?? tgtPlayer ?? 'player';
      return {
        id: `dlg-${event.eventId}`,
        speaker,
        speakerName: speakerOf(speaker),
        text: `Recolho ${name} de volta à mão.`,
        tone: 'action',
        eventType: event.eventType,
        turn,
      };
    }

    default:
      return null;
  }
}

export function buildDialogueBatch(
  events: VisualEvent[],
  options: { playerName?: string; opponentName?: string; turn?: number } = {}
): DuelistDialogueLine[] {
  const out: DuelistDialogueLine[] = [];
  for (const ev of events) {
    const line = buildDialogueFromVisualEvent(ev, options);
    if (line) out.push(line);
  }
  return out;
}
