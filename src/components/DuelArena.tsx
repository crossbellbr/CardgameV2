import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Flame,
  MoveHorizontal,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ARCHETYPE_META,
  CardDefinition,
  getCard,
  getCardTypeLabel,
  RARITY_META,
} from '../data/cards';
import { GENERATED_ASSETS } from '../data/assets';
import {
  CardInstance,
  ColumnIndex,
  FieldMonster,
  GameAction,
  GameState,
  PlayerId,
  SpellTargetPayload,
  ZoneRef,
} from '../engine/types';
import {
  canControllerMoveAllies,
  canRecycleSpell,
  canSpellBeActivated,
  colLabel,
  columnHasAnyPermanent,
  COLUMNS,
  dispatchAction,
  getAllPermanentTargets,
  getCombatAtk,
  getCurrentAtk,
  getLegalResponses,
  isAdjacent,
  isColumnLockedForSummon,
  isProtectedFromEnemyMove,
  isSpellZoneLocked,
} from '../engine/engine';
import { decideAiAction } from '../engine/ai';
import { getMatchReward } from '../engine/economy';
import { CardBack, GameCard } from './GameCard';
import {
  ArchetypeCrest,
  AtkBladeIcon,
  PointsCoinIcon,
  ResponseReturnArrowIcon,
  VitalityCoreIcon,
} from './GameIcons';
import { Point2D, VfxOverlay, VfxOverlayHandle } from '../vfx/VfxOverlay';
import { CardInspectModal } from './CardInspectModal';
import { soundFx } from '../utils/audio';

interface DuelArenaProps {
  matchId: string;
  initialState: GameState;
  customArtMap: Record<number, string>;
  audioEnabled: boolean;
  animationSpeed: 'normal' | 'fast';
  reducedMotion: boolean;
  onToggleAudio: () => void;
  onMatchFinished: (matchId: string, finalState: GameState) => void;
  onRestartMatch: () => void;
  onExitToMenu: () => void;
}

type InteractionMode =
  | { kind: 'idle' }
  | { kind: 'summon'; handInstanceId: string; cardId: number }
  | { kind: 'spell_target'; handInstanceId: string; cardId: number; step: 1 | 2; firstCol?: ColumnIndex }
  | { kind: 'move_pick_from' }
  | { kind: 'move_pick_to'; fromCol: ColumnIndex }
  | { kind: 'sacrifice_pick' }
  | { kind: 'recycle_pick' }
  | { kind: 'fox_swap_pick'; fromCol: ColumnIndex };

const PHASE_LABELS: Record<GameState['phase'], string> = {
  draw: 'Compra',
  maintenance: 'Manutenção',
  action: 'Fase de Ação',
  combat: 'Fase de Combate',
  end: 'Encerramento',
  finished: 'Duelo Encerrado',
};

const NO_TARGET_SPELLS = new Set([11, 20, 33, 35, 54]);
const PERMANENT_SPELLS = new Set([9, 22, 49, 50]);
const EQUIPMENT_SPELLS = new Set([7, 8, 34]);

export const DuelArena: React.FC<DuelArenaProps> = ({
  matchId,
  initialState,
  customArtMap,
  audioEnabled,
  animationSpeed,
  reducedMotion,
  onToggleAudio,
  onMatchFinished,
  onRestartMatch,
  onExitToMenu,
}) => {
  const [game, setGame] = useState<GameState>(initialState);
  const gameRef = useRef<GameState>(game);
  gameRef.current = game;
  const [selectedHandId, setSelectedHandId] = useState<string | null>(null);
  const [hoveredHandId, setHoveredHandId] = useState<string | null>(null);
  const [hoveredHandX, setHoveredHandX] = useState<number>(320);
  const [zoneAnimMap, setZoneAnimMap] = useState<Record<string, string>>({});
  const zoneAnimTimersRef = useRef<Record<string, number>>({});
  const [mode, setMode] = useState<InteractionMode>({ kind: 'idle' });
  const [inspected, setInspected] = useState<{
    card: CardDefinition;
    monster?: FieldMonster | null;
    combatAtk?: number | null;
  } | null>(null);
  const [modalInspectCard, setModalInspectCard] = useState<{
    card: CardDefinition;
    monster?: FieldMonster | null;
    combatAtk?: number | null;
  } | null>(null);
  const [discardTab, setDiscardTab] = useState<PlayerId | null>(null);
  const [showPause, setShowPause] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showRail, setShowRail] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [bgFailed, setBgFailed] = useState(false);

  // Response modal column selections for #57 / #60 / #62
  const [respDestCol, setRespDestCol] = useState<ColumnIndex | undefined>(undefined);
  const [respSwapCol, setRespSwapCol] = useState<ColumnIndex | undefined>(undefined);

  const arenaRef = useRef<HTMLDivElement | null>(null);
  const zoneRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const vfxRef = useRef<VfxOverlayHandle | null>(null);
  const processedVfxCountRef = useRef<number>(initialState.visualEvents.length);
  const reportedFinishRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  // Sync reset when matchId changes (Restart)
  useEffect(() => {
    setGame(initialState);
    setSelectedHandId(null);
    setMode({ kind: 'idle' });
    setShowPause(false);
    setDiscardTab(null);
    setToast(null);
    processedVfxCountRef.current = initialState.visualEvents.length;
    reportedFinishRef.current = false;
    vfxRef.current?.clear();
  }, [matchId, initialState]);

  // Mirror game state onto document.body.dataset.state
  useEffect(() => {
    if (game.outcome) {
      document.body.dataset.state = 'gameover';
    } else if (showPause) {
      document.body.dataset.state = 'paused';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [game.outcome, showPause]);

  // Notify parent once on finish (transactional reward guard lives in App too)
  useEffect(() => {
    if (game.outcome && !reportedFinishRef.current) {
      reportedFinishRef.current = true;
      soundFx.play(game.outcome === 'player_win' ? 'victory' : 'defeat');
      onMatchFinished(matchId, game);
    }
  }, [game, matchId, onMatchFinished]);

  const showNotice = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Resolve real DOM zone center relative to arena container
  const resolveZonePoint = useCallback((ref?: ZoneRef): Point2D => {
    const arena = arenaRef.current;
    if (!arena) return { x: 480, y: 320 };
    const ar = arena.getBoundingClientRect();
    const fallback = { x: ar.width * 0.42, y: ar.height * 0.48 };
    if (!ref) return fallback;

    let key = '';
    if ((ref.zone === 'monster' || ref.zone === 'spell') && ref.col !== undefined) {
      key = `${ref.player}-${ref.zone}-${ref.col}`;
    } else if (ref.zone === 'hand' || ref.zone === 'deck' || ref.zone === 'discard') {
      key = `${ref.player}-${ref.zone}`;
    } else {
      key = `${ref.player}-pv`;
    }
    const el = zoneRefs.current[key];
    if (!el) return fallback;
    const er = el.getBoundingClientRect();
    return {
      x: er.left - ar.left + er.width * 0.5,
      y: er.top - ar.top + er.height * 0.5,
    };
  }, []);

  // Fire queued visual events into VfxOverlay
  useEffect(() => {
    const events = game.visualEvents;
    if (events.length <= processedVfxCountRef.current) return;
    const fresh = events.slice(processedVfxCountRef.current);
    processedVfxCountRef.current = events.length;

    for (const ev of fresh) {
      const source = resolveZonePoint(ev.source);
      const target = resolveZonePoint(ev.target);
      const secondary = ev.secondaryTarget ? resolveZonePoint(ev.secondaryTarget) : undefined;
      vfxRef.current?.trigger({
        id: ev.eventId,
        event: ev,
        source,
        target,
        secondary,
      });

      // Trigger physical card lunge / recoil CSS animations on active zones
      if (!reducedMotion) {
        const triggerZoneAnim = (zoneKey: string, cls: string, durationMs: number) => {
          const prevTimer = zoneAnimTimersRef.current[zoneKey];
          if (prevTimer) window.clearTimeout(prevTimer);
          setZoneAnimMap((prev) => ({ ...prev, [zoneKey]: cls }));
          zoneAnimTimersRef.current[zoneKey] = window.setTimeout(() => {
            setZoneAnimMap((prev) => {
              if (!prev[zoneKey]) return prev;
              const next = { ...prev };
              delete next[zoneKey];
              return next;
            });
          }, animationSpeed === 'fast' ? Math.round(durationMs * 0.7) : durationMs);
        };

        if (
          ev.eventType === 'attack-declared' &&
          ev.source?.zone === 'monster' &&
          ev.source.col !== undefined
        ) {
          const key = `${ev.source.player}-monster-${ev.source.col}`;
          triggerZoneAnim(
            key,
            ev.source.player === 'player' ? 'anim-lunge-up' : 'anim-lunge-down',
            400
          );
        } else if (
          ev.eventType === 'impact' &&
          ev.target?.zone === 'monster' &&
          ev.target.col !== undefined
        ) {
          const key = `${ev.target.player}-monster-${ev.target.col}`;
          triggerZoneAnim(key, 'anim-impact', 240);
        }
      }

      // Audio cues
      switch (ev.eventType) {
        case 'hero-summoned':
          soundFx.play('hero');
          break;
        case 'monster-summoned':
          soundFx.play('summon');
          break;
        case 'spell-activated':
          soundFx.play('spell');
          break;
        case 'response-activated':
          soundFx.play('response');
          break;
        case 'attack-declared':
          soundFx.play('attack');
          break;
        case 'impact':
          soundFx.play('impact');
          break;
        case 'monster-destroyed':
        case 'combat-tie':
        case 'permanent-destroyed':
          soundFx.play('destroy');
          break;
        case 'monster-moved':
        case 'monsters-swapped':
          soundFx.play('move');
          break;
        case 'equipment-attached':
          soundFx.play('equip');
          break;
      }
    }
  }, [game.visualEvents, resolveZonePoint, reducedMotion, animationSpeed]);

  // Cleanup any pending zone animation timers on unmount
  useEffect(() => {
    const timers = zoneAnimTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // StrictMode-safe action dispatcher (computes next state outside setGame updater)
  const runAction = useCallback(
    (action: GameAction): boolean => {
      const res = dispatchAction(gameRef.current, action);
      if (res.error) {
        showNotice(res.error);
        return false;
      }
      gameRef.current = res.state;
      setGame(res.state);
      setMode({ kind: 'idle' });
      setSelectedHandId(null);
      setHoveredHandId(null);
      return true;
    },
    [showNotice]
  );

  // Keyboard shortcuts: Esc cancels targeting or toggles pause; P toggles pause; M toggles mute
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'm' || e.key === 'M') {
        onToggleAudio();
        return;
      }
      if (e.key === 'p' || e.key === 'P') {
        if (!game.outcome && !modalInspectCard && !discardTab && !showRules) {
          setShowPause((s) => !s);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (modalInspectCard) {
          setModalInspectCard(null);
        } else if (discardTab) {
          setDiscardTab(null);
        } else if (showRules) {
          setShowRules(false);
        } else if (mode.kind !== 'idle') {
          setMode({ kind: 'idle' });
        } else if (!game.outcome) {
          setShowPause((s) => !s);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game.outcome, mode.kind, modalInspectCard, discardTab, showRules, onToggleAudio]);

  // Automated deterministic AI step loop (paused when pause modal open or match finished)
  const isAiTurnOrPrompt = useMemo(() => {
    if (game.outcome) return false;
    if (game.pending) {
      return game.pending.kind === 'response_window'
        ? game.pending.priorityPlayer === 'ai'
        : game.pending.player === 'ai';
    }
    return game.activePlayer === 'ai';
  }, [game]);

  useEffect(() => {
    if (!isAiTurnOrPrompt || showPause) return;
    const delay = animationSpeed === 'fast' ? 280 : 480;
    const timer = window.setTimeout(() => {
      setGame((prev) => {
        if (prev.outcome) return prev;
        const aiAction = decideAiAction(prev, 'ai');
        if (!aiAction) return prev;
        const res = dispatchAction(prev, aiAction);
        return res.error ? prev : res.state;
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isAiTurnOrPrompt, showPause, animationSpeed, game]);

  const player = game.players.player;
  const ai = game.players.ai;
  const isPlayerActionPhase =
    !game.outcome && !game.pending && game.activePlayer === 'player' && game.phase === 'action';
  const isPlayerCombatDecision =
    !game.outcome &&
    !game.pending &&
    game.activePlayer === 'player' &&
    game.phase === 'combat' &&
    game.combatAwaitingDecision;

  const selectedHandInst = useMemo(
    () => player.hand.find((h) => h.instanceId === selectedHandId) ?? null,
    [player.hand, selectedHandId]
  );
  const selectedHandCard = selectedHandInst ? getCard(selectedHandInst.cardId) : null;

  // Player legal responses when player has priority in Response Window
  const playerResponseWindow =
    game.pending?.kind === 'response_window' && game.pending.priorityPlayer === 'player'
      ? game.pending
      : null;

  const legalResponses = useMemo(() => {
    if (!playerResponseWindow) return [];
    return getLegalResponses(
      game,
      'player',
      playerResponseWindow.event,
      playerResponseWindow.usedCardIds
    );
  }, [game, playerResponseWindow]);

  const playerChoicePrompt =
    game.pending?.kind === 'choice' && game.pending.player === 'player' ? game.pending : null;

  // Begin spell activation flow or execute directly if no target required
  const beginPlayHandCard = (inst: CardInstance) => {
    if (!isPlayerActionPhase) {
      showNotice('Aguarde a sua Fase de Ação para jogar cartas.');
      return;
    }
    const card = getCard(inst.cardId);

    if (card.category === 'monster') {
      if (player.normalSummonsUsed >= player.maxNormalSummons) {
        showNotice(`Limite de Invocação Normal atingido (${player.maxNormalSummons}/turno).`);
        return;
      }
      const hasEmpty = COLUMNS.some(
        (c) => player.monsters[c] === null && !isColumnLockedForSummon(game, 'player', c)
      );
      if (!hasEmpty) {
        showNotice('Não há Zona de Monstro vazia e desbloqueada.');
        return;
      }
      setMode({ kind: 'summon', handInstanceId: inst.instanceId, cardId: card.id });
      return;
    }

    if (card.category === 'response') {
      showNotice('Cartas Resposta só ativam automaticamente quando o gatilho ocorrer.');
      return;
    }

    const check = canSpellBeActivated(game, 'player', card.id);
    if (!check.valid) {
      showNotice(check.reason ?? 'Esta magia não pode ser ativada agora.');
      return;
    }

    if (NO_TARGET_SPELLS.has(card.id)) {
      runAction({ type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: inst.instanceId });
      return;
    }

    if (card.id === 10) {
      const enemyPerms = getAllPermanentTargets(game, 'ai');
      if (enemyPerms.length === 0) {
        runAction({ type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: inst.instanceId });
        return;
      }
    }

    setMode({ kind: 'spell_target', handInstanceId: inst.instanceId, cardId: card.id, step: 1 });
  };

  // Determine whether a specific zone is a highlighted legal target for current mode
  const isZoneLegalTarget = (side: PlayerId, zone: 'monster' | 'spell', col: ColumnIndex): boolean => {
    if (mode.kind === 'summon') {
      return (
        side === 'player' &&
        zone === 'monster' &&
        player.monsters[col] === null &&
        !isColumnLockedForSummon(game, 'player', col)
      );
    }
    if (mode.kind === 'move_pick_from') {
      if (side !== 'player' || zone !== 'monster' || !player.monsters[col]) return false;
      return COLUMNS.some((c) => isAdjacent(col, c) && player.monsters[c] === null);
    }
    if (mode.kind === 'move_pick_to') {
      return (
        side === 'player' &&
        zone === 'monster' &&
        isAdjacent(mode.fromCol, col) &&
        player.monsters[col] === null
      );
    }
    if (mode.kind === 'sacrifice_pick') {
      return side === 'player' && zone === 'monster' && Boolean(player.monsters[col]?.isReady);
    }
    if (mode.kind === 'fox_swap_pick') {
      return (
        side === 'player' &&
        zone === 'monster' &&
        isAdjacent(mode.fromCol, col) &&
        Boolean(player.monsters[col])
      );
    }
    if (mode.kind === 'spell_target') {
      const cid = mode.cardId;
      if (PERMANENT_SPELLS.has(cid)) {
        return (
          side === 'player' &&
          zone === 'spell' &&
          player.spells[col] === null &&
          !isSpellZoneLocked(game, 'player', col)
        );
      }
      if (EQUIPMENT_SPELLS.has(cid)) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = player.monsters[col];
        if (!m) return false;
        return cid === 7 ? m.persistentModifier === null : true;
      }
      if (cid === 10) {
        if (side !== 'ai') return false;
        if (zone === 'spell') return Boolean(ai.spells[col]);
        return Boolean(ai.monsters[col]?.attachedEquipment.length);
      }
      if (cid === 12) return side === 'ai' && zone === 'monster' && Boolean(ai.monsters[col]?.persistentModifier);
      if (cid === 21) return side === 'ai' && zone === 'monster' && Boolean(ai.monsters[col] && ai.monsters[col]!.persistentModifier === null);
      if (cid === 36) {
        if (side !== 'ai' || zone !== 'monster') return false;
        const m = ai.monsters[col];
        return Boolean(m && ((m.persistentModifier && m.persistentModifier.value > 0) || m.combatModifiers.some((cm) => cm.value > 0)));
      }
      if (cid === 63) return side === 'ai' && zone === 'monster' && Boolean(ai.monsters[col] && getCurrentAtk(ai.monsters[col]!) >= 6);
      if (cid === 51) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = player.monsters[col];
        return Boolean(m && getCard(m.cardId).cardClass === 'Monstro' && m.persistentModifier === null);
      }
      if (cid === 53) return zone === 'monster' && Boolean(game.players[side].monsters[col]?.persistentModifier);
      if (cid === 24) return columnHasAnyPermanent(game, col);
      if (cid === 19) {
        if (side !== 'ai' || zone !== 'monster') return false;
        if (mode.step === 1) {
          const m = ai.monsters[col];
          return Boolean(m && !isProtectedFromEnemyMove(game, 'ai', m));
        }
        return ai.monsters[col] === null;
      }
      if (cid === 23) {
        if (side !== 'player' || zone !== 'monster') return false;
        if (mode.step === 1) return Boolean(player.monsters[col]);
        return Boolean(player.monsters[col]) && col !== mode.firstCol;
      }
      if (cid === 52) {
        if (side !== 'player' || zone !== 'monster') return false;
        if (mode.step === 1) return Boolean(player.monsters[col]);
        return player.monsters[col] === null;
      }
    }
    return false;
  };

  // Handle clicking any of the 16 board zones
  const handleZoneClick = (
    side: PlayerId,
    zone: 'monster' | 'spell',
    col: ColumnIndex,
    equipmentInstanceId?: string
  ) => {
    if (mode.kind === 'summon' && isZoneLegalTarget(side, zone, col)) {
      runAction({
        type: 'NORMAL_SUMMON',
        player: 'player',
        handInstanceId: mode.handInstanceId,
        col,
      });
      return;
    }

    if (mode.kind === 'move_pick_from' && isZoneLegalTarget(side, zone, col)) {
      setMode({ kind: 'move_pick_to', fromCol: col });
      return;
    }

    if (mode.kind === 'move_pick_to' && isZoneLegalTarget(side, zone, col)) {
      runAction({
        type: 'VOLUNTARY_MOVE',
        player: 'player',
        fromCol: mode.fromCol,
        toCol: col,
      });
      return;
    }

    if (mode.kind === 'sacrifice_pick' && isZoneLegalTarget(side, zone, col)) {
      runAction({ type: 'VOLUNTARY_SACRIFICE', player: 'player', col });
      return;
    }

    if (mode.kind === 'fox_swap_pick' && isZoneLegalTarget(side, zone, col)) {
      runAction({
        type: 'USE_MONSTER_ABILITY',
        player: 'player',
        col: mode.fromCol,
        targetCol: col,
      });
      return;
    }

    if (mode.kind === 'spell_target' && isZoneLegalTarget(side, zone, col)) {
      const cid = mode.cardId;
      if ((cid === 19 || cid === 23 || cid === 52) && mode.step === 1) {
        setMode({ ...mode, step: 2, firstCol: col });
        return;
      }

      const payload: SpellTargetPayload = { col };
      if (cid === 19 || cid === 52) {
        payload.col = mode.firstCol;
        payload.destCol = col;
      } else if (cid === 23) {
        payload.col = mode.firstCol;
        payload.secondCol = col;
      } else if (cid === 53) {
        payload.targetPlayer = side;
      } else if (cid === 10 && equipmentInstanceId) {
        payload.equipmentInstanceId = equipmentInstanceId;
      } else if (cid === 10 && zone === 'monster' && ai.monsters[col]?.attachedEquipment[0]) {
        payload.equipmentInstanceId = ai.monsters[col]!.attachedEquipment[0].instanceId;
      }

      runAction({
        type: 'ACTIVATE_SPELL',
        player: 'player',
        handInstanceId: mode.handInstanceId,
        target: payload,
      });
      return;
    }

    // Default behavior when idle: inspect occupied zone card without accidentally playing anything
    if (zone === 'monster') {
      const m = game.players[side].monsters[col];
      if (m) {
        setInspected({
          card: getCard(m.cardId),
          monster: m,
          combatAtk: getCombatAtk(game, side, m, { isAttacker: false }),
        });
      }
    } else {
      const sp = game.players[side].spells[col];
      if (sp) {
        setInspected({ card: getCard(sp.cardId) });
      }
    }
  };

  // Contextual instruction prompt for active targeting mode
  const modePromptText = useMemo(() => {
    switch (mode.kind) {
      case 'summon':
        return `Escolha uma Zona de Monstro vazia para invocar ${getCard(mode.cardId).name}.`;
      case 'move_pick_from':
        return 'Mover voluntário: clique no monstro aliado que deseja mover (destrói equipamentos e limpa modificador).';
      case 'move_pick_to':
        return `Escolha a coluna vazia adjacente à ${colLabel(mode.fromCol)}.`;
      case 'sacrifice_pick':
        return 'Sacrifício voluntário: clique em um monstro aliado Apto para enviar ao descarte e comprar 1 carta.';
      case 'recycle_pick':
        return 'Reciclagem: clique na mão em uma Magia Instantânea não ativável para descartar e comprar 1 carta.';
      case 'fox_swap_pick':
        return `Raposa Astuta: escolha um monstro aliado ocupado adjacente à ${colLabel(mode.fromCol)} para Trocar Posição.`;
      case 'spell_target': {
        const name = getCard(mode.cardId).name;
        if (PERMANENT_SPELLS.has(mode.cardId)) return `${name}: escolha uma Zona de Magia vazia.`;
        if (EQUIPMENT_SPELLS.has(mode.cardId)) return `${name}: clique no monstro aliado para equipar.`;
        if (mode.cardId === 10) return `${name}: clique em uma Magia Permanente ou equipamento inimigo.`;
        if (mode.cardId === 24) return `${name}: clique em qualquer coluna com permanente ou equipamento (destrói em ambos os lados).`;
        if (mode.cardId === 19) return mode.step === 1 ? `${name}: escolha o monstro inimigo a mover.` : `${name}: escolha a coluna inimiga vazia de destino.`;
        if (mode.cardId === 23) return mode.step === 1 ? `${name}: escolha o 1.º monstro aliado.` : `${name}: escolha o 2.º monstro aliado para Trocar Posição.`;
        if (mode.cardId === 52) return mode.step === 1 ? `${name}: escolha o monstro aliado a mover.` : `${name}: escolha a coluna aliada vazia de destino.`;
        return `${name}: clique no alvo destacado em campo.`;
      }
      default:
        return null;
    }
  }, [mode]);

  const anyRecyclable = useMemo(
    () => player.hand.some((h) => canRecycleSpell(game, 'player', h.instanceId).valid),
    [game, player.hand]
  );
  const canVoluntaryMove = useMemo(() => {
    if (!isPlayerActionPhase || player.bonusActionUsed || !canControllerMoveAllies(game, 'player')) return false;
    return COLUMNS.some(
      (c) => player.monsters[c] !== null && COLUMNS.some((d) => isAdjacent(c, d) && player.monsters[d] === null)
    );
  }, [game, isPlayerActionPhase, player]);

  const canVoluntarySacrifice = useMemo(() => {
    if (!isPlayerActionPhase || player.bonusActionUsed) return false;
    return player.monsters.some((m) => m?.isReady);
  }, [isPlayerActionPhase, player]);

  const anyReadyAttacker = useMemo(
    () => player.monsters.some((m) => m && m.isReady && !m.hasAttackedThisTurn),
    [player.monsters]
  );

  // Compute awarded points for result modal display
  const finalRewardPoints = useMemo(() => {
    if (!game.outcome) return 0;
    if (game.forfeitedBy === 'player') return getMatchReward('forfeit');
    if (game.outcome === 'player_win') return getMatchReward('win');
    if (game.outcome === 'draw') return getMatchReward('draw');
    return getMatchReward('loss');
  }, [game.outcome, game.forfeitedBy]);

  // Render a single Spell or Monster zone with EQUAL visual prominence
  const renderMonsterZone = (side: PlayerId, col: ColumnIndex) => {
    const monster = game.players[side].monsters[col];
    const locked = isColumnLockedForSummon(game, side, col);
    const legal = isZoneLegalTarget(side, 'monster', col);
    const isActiveCombatCol = game.phase === 'combat' && game.combatColumn === col;
    const isFoxReady =
      side === 'player' &&
      isPlayerActionPhase &&
      monster?.cardId === 46 &&
      !monster.usedOncePerTurn &&
      COLUMNS.some((d) => isAdjacent(col, d) && player.monsters[d] !== null);

    const card = monster ? getCard(monster.cardId) : null;
    const currentAtk = monster ? getCurrentAtk(monster) : null;
    const combatAtk = monster ? getCombatAtk(game, side, monster, { isAttacker: false }) : null;
    const protectedMove = monster ? isProtectedFromEnemyMove(game, side, monster) : false;

    return (
      <div
        key={`${side}-monster-${col}`}
        ref={(el) => {
          zoneRefs.current[`${side}-monster-${col}`] = el;
        }}
        data-zone-key={`${side}-monster-${col}`}
        data-testid={`zone-${side}-monster-${col}`}
        onClick={() => handleZoneClick(side, 'monster', col)}
        onDoubleClick={() => {
          if (card && monster) {
            setModalInspectCard({ card, monster, combatAtk });
          }
        }}
        className={`relative flex items-center justify-center rounded-[5px] border transition-colors min-h-0 h-full overflow-visible ${
          legal
            ? 'border-[#F2B45B] bg-[#2D2316]/85 ring-2 ring-[#F2B45B]/80 cursor-pointer'
            : isActiveCombatCol
            ? 'border-[#E58A43]/65 bg-[#1B1716]/82'
            : locked
            ? 'border-[#81A7A0]/45 bg-[#12191E]/85'
            : 'border-white/14 bg-[#12151B]/72 hover:border-white/28'
        }`}
      >
        {monster && card ? (
          <div className="relative w-full h-full flex items-center justify-center gap-1 p-0.5 min-h-0">
            {/* Canonical 5:7.1 centered card frame decoupled from landscape zone box */}
            <div
              className={`relative h-full aspect-[5/7.1] min-w-0 max-w-full shrink-0 ${
                zoneAnimMap[`${side}-monster-${col}`] ?? 'anim-summon'
              }`}
            >
              <div className="absolute inset-0">
                <GameCard
                  card={card}
                  size="board"
                  customArtUrl={customArtMap[card.id]}
                  currentAtk={currentAtk}
                  combatAtkDelta={
                    currentAtk !== null && combatAtk !== null ? combatAtk - currentAtk : 0
                  }
                  isReady={monster.isReady}
                  isPreparing={!monster.isReady}
                  isProtectedMove={protectedMove}
                  isSuspendedMod={monster.suspendPositiveNextCombat}
                  hasAttacked={monster.hasAttackedThisTurn}
                  reducedMotion={reducedMotion}
                />
              </div>

              {/* Raposa Astuta (#46) inline swap trigger */}
              {isFoxReady && mode.kind === 'idle' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMode({ kind: 'fox_swap_pick', fromCol: col });
                  }}
                  aria-label="Usar habilidade da Raposa Astuta: Trocar Posição"
                  className="absolute top-1 right-1 z-20 p-1 bg-[#1A2429]/95 border border-[#81A7A0] text-[#81A7A0] hover:text-[#F4EFE4] cursor-pointer"
                  title="Usar habilidade: Trocar Posição com aliado adjacente"
                >
                  <ArrowLeftRight size={10} />
                </button>
              )}
            </div>

            {/* Attached equipment tucked alongside the 5:7.1 card without clipping name/ATK or stretching ratio */}
            {monster.attachedEquipment.length > 0 && (
              <div className="flex flex-col gap-0.5 min-w-0 max-w-[44%] self-end pb-0.5">
                {monster.attachedEquipment.map((eq) => {
                  const eqCard = getCard(eq.cardId);
                  return (
                    <button
                      key={eq.instanceId}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (mode.kind === 'spell_target' && mode.cardId === 10 && side === 'ai') {
                          handleZoneClick(side, 'monster', col, eq.instanceId);
                        } else {
                          setInspected({ card: eqCard });
                        }
                      }}
                      className="px-1 py-0.5 bg-[#2A1E14]/95 border border-[#F2B45B]/70 text-[7.5px] leading-tight font-medium text-[#FCE0A8] truncate text-left cursor-pointer hover:bg-[#3A281A]"
                      title={`Equipamento anexado: ${eqCard.name}`}
                    >
                      {eqCard.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="pointer-events-none flex flex-col items-center justify-center text-center px-1 gap-0.5">
            <span className={`text-[9.5px] uppercase tracking-wider font-medium ${legal ? 'text-[#F2B45B]' : 'text-[#969084]'}`}>
              {locked ? 'Bloqueada' : legal ? 'Selecionar' : 'Monstro'}
            </span>
            <span className="text-[8.5px] text-[#6E6960] tabular-nums">Col. {col + 1}</span>
          </div>
        )}
      </div>
    );
  };

  const renderSpellZone = (side: PlayerId, col: ColumnIndex) => {
    const sp = game.players[side].spells[col];
    const locked = isSpellZoneLocked(game, side, col);
    const legal = isZoneLegalTarget(side, 'spell', col);
    const card = sp ? getCard(sp.cardId) : null;

    return (
      <div
        key={`${side}-spell-${col}`}
        ref={(el) => {
          zoneRefs.current[`${side}-spell-${col}`] = el;
        }}
        data-zone-key={`${side}-spell-${col}`}
        data-testid={`zone-${side}-spell-${col}`}
        onClick={() => handleZoneClick(side, 'spell', col)}
        onDoubleClick={() => {
          if (card) setModalInspectCard({ card });
        }}
        className={`relative flex items-center justify-center rounded-[5px] border transition-colors min-h-0 h-full overflow-hidden ${
          legal
            ? 'border-[#81A7A0] bg-[#18292D]/85 ring-2 ring-[#81A7A0]/80 cursor-pointer'
            : locked
            ? 'border-[#81A7A0]/45 bg-[#12191E]/85'
            : 'border-white/14 bg-[#101319]/72 hover:border-white/28'
        }`}
      >
        {sp && card ? (
          <div className="w-full h-full flex items-center justify-center p-0.5 min-h-0">
            {/* Canonical 5:7.1 centered permanent spell card inside equal-height zone */}
            <div className="relative h-full aspect-[5/7.1] min-w-0 max-w-full shrink-0 anim-summon">
              <div className="absolute inset-0">
                <GameCard
                  card={card}
                  size="board"
                  customArtUrl={customArtMap[card.id]}
                  counters={card.id === 22 ? sp.counters : undefined}
                  maxCounters={card.id === 22 ? 3 : undefined}
                  reducedMotion={reducedMotion}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none flex flex-col items-center justify-center text-center px-1 gap-0.5">
            <span className={`text-[9.5px] uppercase tracking-wider font-medium ${legal ? 'text-[#81A7A0]' : 'text-[#8A8E96]'}`}>
              {locked ? 'Selada' : legal ? 'Ativar aqui' : 'Magia'}
            </span>
            <span className="text-[8.5px] text-[#686C74] tabular-nums">Col. {col + 1}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={arenaRef}
      className="relative h-screen w-screen overflow-hidden bg-[#0B0C0F] text-[#ECE6D8] flex flex-col select-none"
    >
      {/* Top-down carved obsidian arena surface (NO backdrop-blur over Canvas2D) */}
      {!bgFailed ? (
        <img
          src={GENERATED_ASSETS.arenaBoard}
          alt="Mesa de pedra esculpida da Estrela Oca"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-62"
        />
      ) : null}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 46% 48%, rgba(16,19,24,0.35) 0%, rgba(10,11,14,0.82) 100%)',
        }}
      />

      {/* TOP OPPONENT HUD STRIP */}
      <header className="relative z-20 h-11 shrink-0 px-4 flex items-center justify-between gap-3 bg-[#0E1015]/92 border-b border-white/12">
        <div className="flex items-center gap-4 min-w-0">
          {/* AI PV */}
          <div
            ref={(el) => {
              zoneRefs.current['ai-pv'] = el;
            }}
            className="flex items-center gap-2"
          >
            <VitalityCoreIcon size={18} color="#C94D3B" />
            <span className="font-display text-lg font-bold tabular-nums text-[#F4EFE4] hud-num-stroke" data-testid="ai-pv">
              {ai.pv}
            </span>
            <div className="w-20 h-2 bg-[#1E191B] border border-white/15 overflow-hidden hidden sm:block">
              <div
                className="h-full bg-[#C94D3B] transition-[width] duration-200"
                style={{ width: `${Math.max(0, Math.min(100, (ai.pv / 20) * 100))}%` }}
              />
            </div>
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F1EBE0] truncate">
              {ai.name} <span className="text-[#8E877A] font-normal">· {ai.deckName}</span>
            </p>
          </div>

          {/* Opponent public counts: Deck, Discard, Hidden Hand */}
          <div className="flex items-center gap-3 text-xs tabular-nums text-[#C8C0B0]">
            <div
              ref={(el) => {
                zoneRefs.current['ai-deck'] = el;
              }}
              className="flex items-center gap-1"
            >
              <span className="text-[#8E877A]">Deck</span>
              <strong className="text-[#F4EFE4]">{ai.deck.length}</strong>
            </div>
            <button
              type="button"
              ref={(el) => {
                zoneRefs.current['ai-discard'] = el as unknown as HTMLDivElement;
              }}
              onClick={() => setDiscardTab('ai')}
              className="px-2 py-0.5 bg-[#191D24] hover:bg-[#232933] border border-white/15 text-[#D8D0C0] cursor-pointer"
            >
              Descarte {ai.discard.length}
            </button>
            <div
              ref={(el) => {
                zoneRefs.current['ai-hand'] = el;
              }}
              className="hidden md:flex items-center gap-1"
            >
              <div className="flex -space-x-2">
                {Array.from({ length: Math.min(7, ai.hand.length) }).map((_, i) => (
                  <CardBack key={i} className="w-4 h-6" />
                ))}
              </div>
              <span className="text-[11px] text-[#BEB6A7] ml-1">Mão {ai.hand.length}</span>
            </div>
          </div>
        </div>

        {/* Turn / Phase / Utility icons */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1 bg-[#161920] border border-white/15 text-xs tabular-nums flex items-center gap-2">
            <span className="text-[#9C9588]">Turno {game.turnNumber}</span>
            <span className="text-[#5E5A54]">·</span>
            <span className={game.activePlayer === 'player' ? 'text-[#F2B45B] font-semibold' : 'text-[#D99B8C] font-semibold'}>
              {game.activePlayer === 'player' ? 'Sua Vez' : 'IA Agindo'}
            </span>
            <span className="text-[#5E5A54]">·</span>
            <span className="text-[#ECE6D8]">{PHASE_LABELS[game.phase]}</span>
          </div>

          <button
            type="button"
            onClick={() => setShowRail((r) => !r)}
            aria-label="Alternar painel lateral"
            title="Inspetor e Registro"
            className="hidden lg:inline-flex p-1.5 bg-[#181C23] hover:bg-[#242A34] border border-white/15 text-[#C8C0B0] cursor-pointer"
          >
            <ScrollText size={15} />
          </button>
          <button
            type="button"
            onClick={() => setShowRules(true)}
            aria-label="Guia rápido de regras"
            title="Regras rápidas"
            className="p-1.5 bg-[#181C23] hover:bg-[#242A34] border border-white/15 text-[#C8C0B0] cursor-pointer"
          >
            <BookOpen size={15} />
          </button>
          <button
            type="button"
            onClick={onToggleAudio}
            aria-label={audioEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
            title="Áudio (M)"
            className="p-1.5 bg-[#181C23] hover:bg-[#242A34] border border-white/15 text-[#C8C0B0] cursor-pointer"
          >
            {audioEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>
          <button
            type="button"
            onClick={() => setShowPause(true)}
            aria-label="Pausar duelo"
            title="Pausar (Esc / P)"
            className="p-1.5 bg-[#181C23] hover:bg-[#242A34] border border-white/15 text-[#C8C0B0] cursor-pointer"
          >
            <Pause size={15} />
          </button>
        </div>
      </header>

      {/* MIDDLE: 4-COLUMN ALIGNED 16-ZONE BOARD + COMPACT RIGHT INSPECTOR/LOG RAIL */}
      <div className="relative z-10 flex-1 min-h-0 flex">
        <main className="flex-1 min-w-0 flex flex-col justify-center px-3 py-1.5 relative">
          {/* Targeting instruction banner or invalid action toast */}
          {(modePromptText || toast) && (
            <div className="absolute top-1 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-1 bg-[#12151C]/96 border border-[#F2B45B]/80 text-xs text-[#F4EFE4] shadow-lg max-w-[96%] whitespace-nowrap">
              <span className="truncate">{toast ?? modePromptText}</span>
              {mode.kind !== 'idle' && (
                <button
                  type="button"
                  onClick={() => setMode({ kind: 'idle' })}
                  className="text-[11px] font-semibold text-[#F2B45B] hover:underline shrink-0 cursor-pointer"
                >
                  Cancelar (Esc)
                </button>
              )}
            </div>
          )}

          {/* 16-zone grid: Opponent Spell -> Opponent Monster -> Seam (Col 1..4) -> Player Monster -> Player Spell */}
          <div className="w-full max-w-[820px] xl:max-w-[980px] h-full mx-auto grid grid-rows-[minmax(0,1fr)_minmax(0,1fr)_26px_minmax(0,1fr)_minmax(0,1fr)] gap-1">
            {/* Row 1: Opponent Spell Zones */}
            <div className="grid grid-cols-4 gap-2 min-h-0">
              {COLUMNS.map((col) => renderSpellZone('ai', col))}
            </div>

            {/* Row 2: Opponent Monster Zones */}
            <div className="grid grid-cols-4 gap-2 min-h-0">
              {COLUMNS.map((col) => renderMonsterZone('ai', col))}
            </div>

            {/* Row 3: Center Tactical Seam */}
            <div className="grid grid-cols-4 gap-2 items-center">
              {COLUMNS.map((col) => {
                const isCombatHere = isPlayerCombatDecision && game.combatColumn === col;
                const attacker = player.monsters[col];
                const defender = ai.monsters[col];
                const atkVal = attacker
                  ? getCombatAtk(game, 'player', attacker, {
                      isAttacker: true,
                      defender,
                      activeCombat: true,
                    })
                  : 0;
                const directDmg = Math.floor(atkVal / 3);
                return (
                  <div
                    key={`seam-${col}`}
                    className={`h-full flex items-center justify-center gap-1.5 border-y text-[10px] tabular-nums ${
                      isCombatHere
                        ? 'border-[#F2B45B] bg-[#2B2014]/92 text-[#F2B45B]'
                        : 'border-white/10 bg-[#0E1116]/75 text-[#8E877A]'
                    }`}
                  >
                    {isCombatHere ? (
                      <>
                        <button
                          type="button"
                          onClick={() => runAction({ type: 'DECLARE_ATTACK', player: 'player', col })}
                          className="px-2 py-0.5 bg-[#B36634] hover:bg-[#C6743E] text-[#0D0E11] font-bold text-[10px] cursor-pointer"
                          title={
                            defender
                              ? `Atacar ${getCard(defender.cardId).name} (ATK ${atkVal})`
                              : `Ataque direto em coluna vazia: ${directDmg} PV`
                          }
                        >
                          Atacar {defender ? '' : `(${directDmg})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => runAction({ type: 'SKIP_ATTACK', player: 'player', col })}
                          className="px-1.5 py-0.5 bg-[#1B2028] hover:bg-[#252C37] text-[#ECE6D8] border border-white/15 text-[10px] cursor-pointer"
                        >
                          Pular
                        </button>
                      </>
                    ) : (
                      <span className="uppercase tracking-[0.16em] font-display">
                        Col. {col + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Row 4: Player Monster Zones */}
            <div className="grid grid-cols-4 gap-2 min-h-0">
              {COLUMNS.map((col) => renderMonsterZone('player', col))}
            </div>

            {/* Row 5: Player Spell Zones */}
            <div className="grid grid-cols-4 gap-2 min-h-0">
              {COLUMNS.map((col) => renderSpellZone('player', col))}
            </div>
          </div>
        </main>

        {/* RIGHT INSPECTOR & DUEL LOG RAIL */}
        {showRail && (
          <aside className="hidden lg:flex w-[248px] xl:w-[280px] shrink-0 flex-col border-l border-white/12 bg-[#0E1015]/92 min-h-0">
            {/* Live Card Inspector */}
            <div className="p-3 border-b border-white/12 space-y-2 shrink-0 max-h-[54%] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-[10px] font-semibold uppercase tracking-wider text-[#9C9588]">
                  Inspetor de Carta
                </h2>
                {inspected && (
                  <button
                    type="button"
                    onClick={() => setModalInspectCard(inspected)}
                    className="text-[10px] text-[#F2B45B] hover:underline cursor-pointer"
                  >
                    Ampliar
                  </button>
                )}
              </div>

              {inspected ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ArchetypeCrest archetype={inspected.card.archetype} size={13} className="shrink-0" />
                      <h3 className="font-display text-xs font-bold text-[#F4EFE4] truncate">
                        {inspected.card.name}
                      </h3>
                    </div>
                    {inspected.card.baseAtk !== null && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold tabular-nums text-[#F2B45B] shrink-0">
                        <AtkBladeIcon size={11} />
                        {inspected.monster ? getCurrentAtk(inspected.monster) : inspected.card.baseAtk}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#9C9588]">
                    {ARCHETYPE_META[inspected.card.archetype].label} · {getCardTypeLabel(inspected.card)} ·{' '}
                    <span style={{ color: RARITY_META[inspected.card.rarity].color }}>
                      {RARITY_META[inspected.card.rarity].label}
                    </span>
                  </p>
                  {inspected.card.triggerText && (
                    <p className="text-[10.5px] text-[#F2B45B] leading-snug">
                      <strong>Gatilho:</strong> {inspected.card.triggerText}
                    </p>
                  )}
                  <p className="text-[10.5px] text-[#D8D0C0] leading-snug">
                    {inspected.card.effectText}
                  </p>
                  {inspected.card.downsideText && (
                    <p className="text-[10px] text-[#D99B8C] leading-snug">
                      {inspected.card.downsideText}
                    </p>
                  )}
                  {inspected.monster?.persistentModifier && (
                    <p className="text-[10px] text-[#F2B45B] pt-1 border-t border-white/8">
                      Mod. único: {inspected.monster.persistentModifier.label}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-[#7D766A]">
                  Clique em qualquer carta da mão ou do tabuleiro para ler seu texto completo.
                </p>
              )}
            </div>

            {/* Chronological Duel Log */}
            <div className="flex-1 min-h-0 flex flex-col p-3">
              <h2 className="text-[10px] font-semibold uppercase tracking-wider text-[#9C9588] mb-2 shrink-0">
                Registro do Duelo
              </h2>
              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[10.5px] leading-snug">
                {[...game.log].reverse().slice(0, 40).map((entry) => {
                  const color =
                    entry.tone === 'damage'
                      ? 'text-[#E06D58]'
                      : entry.tone === 'heal'
                      ? 'text-[#81A7A0]'
                      : entry.tone === 'response'
                      ? 'text-[#F2B45B]'
                      : entry.tone === 'summon'
                      ? 'text-[#ECE6D8]'
                      : entry.tone === 'spell'
                      ? 'text-[#B8DCE6]'
                      : 'text-[#9E978B]';
                  return (
                    <div key={entry.id} className={`${color} border-b border-white/5 pb-1`}>
                      <span className="text-[9px] text-[#6E6960] tabular-nums mr-1">
                        T{entry.turn}
                      </span>
                      {entry.text}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Floating enlarged preview card for hovered hand card (pointer-events-none, stays inside viewport) */}
      {hoveredHandId &&
        !modalInspectCard &&
        !showPause &&
        !showRules &&
        !game.pending &&
        (() => {
          const hInst = player.hand.find((c) => c.instanceId === hoveredHandId);
          if (!hInst) return null;
          const hCard = getCard(hInst.cardId);
          const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const halfW = 112;
          const clampedX = Math.max(halfW + 12, Math.min(vw - halfW - 12, hoveredHandX));
          return (
            <div
              data-testid="hand-hover-preview"
              style={{ left: `${clampedX}px` }}
              className="pointer-events-none fixed bottom-[158px] xl:bottom-[174px] -translate-x-1/2 z-40 w-[212px] aspect-[5/7.1] drop-shadow-[0_18px_36px_rgba(0,0,0,0.88)]"
            >
              <GameCard
                card={hCard}
                size="inspect"
                customArtUrl={customArtMap[hCard.id]}
                reducedMotion={true}
              />
            </div>
          );
        })()}

      {/* BOTTOM PLAYER DOCK: PV / Deck / Discard + Scrollable Hand + Tactical Actions */}
      <footer className="relative z-20 h-[148px] xl:h-[164px] shrink-0 px-3 py-1.5 flex items-center gap-3 bg-[#0E1015]/95 border-t border-white/14">
        {/* Player status stack */}
        <div className="w-[126px] xl:w-[144px] shrink-0 h-full flex flex-col justify-between py-1">
          <div
            ref={(el) => {
              zoneRefs.current['player-pv'] = el;
            }}
            className="space-y-1"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#A8A092]">
                <VitalityCoreIcon size={14} color="#81A7A0" />
                Seus PV
              </span>
              <span className="font-display text-xl font-bold tabular-nums text-[#F4EFE4] hud-num-stroke" data-testid="player-pv">
                {player.pv}
              </span>
            </div>
            <div className="w-full h-2 bg-[#161E21] border border-white/15 overflow-hidden">
              <div
                className="h-full bg-[#81A7A0] transition-[width] duration-200"
                style={{ width: `${Math.max(0, Math.min(100, (player.pv / 20) * 100))}%` }}
              />
            </div>
          </div>

          <div className="flex items-end gap-2">
            <div
              ref={(el) => {
                zoneRefs.current['player-deck'] = el;
              }}
              className="w-11 h-16 shrink-0"
              title={`Deck restante: ${player.deck.length} cartas`}
            >
              <CardBack count={player.deck.length} className="w-full h-full" />
            </div>
            <button
              type="button"
              ref={(el) => {
                zoneRefs.current['player-discard'] = el as unknown as HTMLDivElement;
              }}
              onClick={() => setDiscardTab('player')}
              className="flex-1 h-16 px-2 bg-[#161A21] hover:bg-[#202630] border border-white/15 flex flex-col items-center justify-center text-center cursor-pointer"
            >
              <span className="text-sm font-bold tabular-nums text-[#F1EBE0]">
                {player.discard.length}
              </span>
              <span className="text-[9px] uppercase tracking-wider text-[#9C9588]">
                Descarte
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Player Hand (handles 10+ cards cleanly without overlapping controls) */}
        <div
          ref={(el) => {
            zoneRefs.current['player-hand'] = el;
          }}
          data-testid="player-hand"
          className={`flex-1 min-w-0 h-full flex items-center overflow-x-auto px-2 py-1 border-x border-white/10 ${
            player.hand.length >= 7
              ? '-space-x-2 xl:space-x-0 xl:gap-1.5 2xl:gap-2'
              : 'gap-1.5 xl:gap-2'
          }`}
        >
          {player.hand.length === 0 ? (
            <p className="mx-auto text-xs text-[#7D766A]">Mão vazia</p>
          ) : (
            player.hand.map((inst) => {
              const card = getCard(inst.cardId);
              const isSelected =
                selectedHandId === inst.instanceId ||
                ((mode.kind === 'summon' || mode.kind === 'spell_target') &&
                  mode.handInstanceId === inst.instanceId);
              const isRecyclable =
                mode.kind === 'recycle_pick' &&
                canRecycleSpell(game, 'player', inst.instanceId).valid;
              const isPlayable =
                isPlayerActionPhase &&
                ((card.category === 'monster' &&
                  player.normalSummonsUsed < player.maxNormalSummons &&
                  COLUMNS.some(
                    (c) => player.monsters[c] === null && !isColumnLockedForSummon(game, 'player', c)
                  )) ||
                  (card.category === 'spell' && canSpellBeActivated(game, 'player', card.id).valid));

              return (
                <div
                  key={inst.instanceId}
                  onMouseEnter={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setHoveredHandX(rect.left + rect.width * 0.5);
                    setHoveredHandId(inst.instanceId);
                  }}
                  onMouseLeave={() => {
                    setHoveredHandId((cur) => (cur === inst.instanceId ? null : cur));
                  }}
                  className="relative w-[89px] h-[126px] xl:w-[101px] xl:h-[144px] shrink-0 hover:z-30 focus-within:z-30"
                >
                  <div className="absolute inset-0">
                    <GameCard
                    card={card}
                    size="hand"
                    customArtUrl={customArtMap[card.id]}
                    selected={isSelected || isRecyclable}
                    playable={mode.kind === 'recycle_pick' ? isRecyclable : isPlayable}
                    dimmed={mode.kind === 'recycle_pick' && !isRecyclable}
                    reducedMotion={reducedMotion}
                    onClick={() => {
                      setInspected({ card });
                      if (mode.kind === 'recycle_pick') {
                        if (isRecyclable) {
                          runAction({
                            type: 'RECYCLE_SPELL',
                            player: 'player',
                            handInstanceId: inst.instanceId,
                          });
                        } else {
                          showNotice('Apenas Magias Instantâneas não ativáveis (exceto Respostas) podem ser recicladas.');
                        }
                        return;
                      }
                      // Clicking selects & previews; if already selected, offers immediate play/targeting
                      if (selectedHandId === inst.instanceId && isPlayable) {
                        beginPlayHandCard(inst);
                      } else {
                        setSelectedHandId(inst.instanceId);
                        if (mode.kind !== 'idle') setMode({ kind: 'idle' });
                      }
                    }}
                    onDoubleClick={() => {
                      if (isPlayable) beginPlayHandCard(inst);
                      else setModalInspectCard({ card });
                    }}
                  />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Tactical Action Panel */}
        <div className="w-[224px] xl:w-[252px] shrink-0 h-full flex flex-col justify-between py-0.5 text-[11px]">
          {/* Turn quotas */}
          <div className="flex items-center justify-between text-[10px] text-[#A8A092] tabular-nums px-0.5">
            <span>
              Invoc. <strong className="text-[#F4EFE4]">{player.maxNormalSummons - player.normalSummonsUsed}/{player.maxNormalSummons}</strong>
            </span>
            <span>
              Bônus <strong className="text-[#F4EFE4]">{player.bonusActionUsed ? '0/1' : '1/1'}</strong>
            </span>
            <span>
              Recicl. <strong className="text-[#F4EFE4]">{player.recycledThisTurn ? '0/1' : '1/1'}</strong>
            </span>
          </div>

          {/* Selected card explicit Play + Inspect buttons (prevents accidental clicks on touch/keyboard) */}
          {selectedHandInst && selectedHandCard && isPlayerActionPhase && selectedHandCard.category !== 'response' ? (
            <div className="flex items-stretch gap-1">
              <button
                type="button"
                data-testid="play-selected-card"
                onClick={() => beginPlayHandCard(selectedHandInst)}
                className="flex-1 min-w-0 py-1.5 px-2 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/80 text-[#0D0E11] font-bold text-[11px] truncate cursor-pointer"
              >
                {selectedHandCard.category === 'monster'
                  ? `Invocar ${selectedHandCard.name}`
                  : `Ativar ${selectedHandCard.name}`}
              </button>
              <button
                type="button"
                onClick={() => setModalInspectCard({ card: selectedHandCard })}
                aria-label={`Inspecionar ${selectedHandCard.name}`}
                title="Ampliar carta sem jogar"
                className="px-2 py-1.5 bg-[#171B22] hover:bg-[#242B36] border border-white/20 text-[#ECE6D8] text-[10px] font-medium shrink-0 cursor-pointer"
              >
                Ver
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={!canVoluntaryMove}
                onClick={() =>
                  setMode(mode.kind === 'move_pick_from' ? { kind: 'idle' } : { kind: 'move_pick_from' })
                }
                className={`py-1.5 px-1 border inline-flex items-center justify-center gap-1 text-[10px] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  mode.kind === 'move_pick_from' || mode.kind === 'move_pick_to'
                    ? 'bg-[#2B2216] border-[#F2B45B] text-[#F2B45B]'
                    : 'bg-[#171B22] hover:bg-[#222833] border-white/15 text-[#ECE6D8]'
                }`}
                title="Ação bônus: Mover para coluna adjacente vazia"
              >
                <MoveHorizontal size={11} />
                <span>Mover</span>
              </button>
              <button
                type="button"
                disabled={!canVoluntarySacrifice}
                onClick={() =>
                  setMode(mode.kind === 'sacrifice_pick' ? { kind: 'idle' } : { kind: 'sacrifice_pick' })
                }
                className={`py-1.5 px-1 border inline-flex items-center justify-center gap-1 text-[10px] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  mode.kind === 'sacrifice_pick'
                    ? 'bg-[#2B2216] border-[#F2B45B] text-[#F2B45B]'
                    : 'bg-[#171B22] hover:bg-[#222833] border-white/15 text-[#ECE6D8]'
                }`}
                title="Ação bônus: Sacrificar monstro Apto para comprar 1"
              >
                <Flame size={11} />
                <span>Sacrif.</span>
              </button>
              <button
                type="button"
                disabled={!isPlayerActionPhase || !anyRecyclable}
                onClick={() =>
                  setMode(mode.kind === 'recycle_pick' ? { kind: 'idle' } : { kind: 'recycle_pick' })
                }
                className={`py-1.5 px-1 border inline-flex items-center justify-center gap-1 text-[10px] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  mode.kind === 'recycle_pick'
                    ? 'bg-[#1A282B] border-[#81A7A0] text-[#81A7A0]'
                    : 'bg-[#171B22] hover:bg-[#222833] border-white/15 text-[#ECE6D8]'
                }`}
                title="Descartar 1 Magia Instantânea não ativável (deck > 5) para comprar 1"
              >
                <RefreshCw size={11} />
                <span>Recicl.</span>
              </button>
            </div>
          )}

          {/* Phase progression buttons */}
          <div className="grid grid-cols-2 gap-1.5">
            {game.phase === 'combat' && game.activePlayer === 'player' ? (
              <button
                type="button"
                onClick={() => runAction({ type: 'END_COMBAT', player: 'player' })}
                className="col-span-2 py-2 bg-[#232A33] hover:bg-[#2E3743] border border-white/20 text-xs font-semibold text-[#F4EFE4] cursor-pointer"
              >
                Encerrar Combate
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!isPlayerActionPhase || !anyReadyAttacker}
                  onClick={() => runAction({ type: 'ENTER_COMBAT', player: 'player' })}
                  className="inline-flex items-center justify-center gap-1 py-2 bg-[#2A1D17] hover:bg-[#3A271E] border border-[#E58A43]/65 text-[#F2B45B] font-semibold text-[11px] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Swords size={13} />
                  <span>Combate</span>
                </button>
                <button
                  type="button"
                  data-testid="end-turn-button"
                  disabled={!isPlayerActionPhase}
                  onClick={() => runAction({ type: 'END_TURN', player: 'player' })}
                  className="py-2 bg-[#1D242C] hover:bg-[#27313D] border border-white/25 text-[#F4EFE4] font-semibold text-[11px] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                >
                  Passar Turno
                </button>
              </>
            )}
          </div>

          <p className="text-[9.5px] text-[#827C72] truncate text-center">
            Mão: {player.hand.length} · Clique seleciona · Duplo clique joga
          </p>
        </div>
      </footer>

      {/* PURE 2D VFX OVERLAY */}
      <VfxOverlay
        ref={vfxRef}
        paused={showPause}
        playbackSpeed={animationSpeed === 'fast' ? 1.5 : 1}
        reducedMotion={reducedMotion}
      />

      {/* RESPONSE WINDOW MODAL (LIFO + Mandatory Seta Curva de Retorno) */}
      {playerResponseWindow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/82 p-4">
          <div className="w-full max-w-xl bg-[#13161D] border border-[#F2B45B]/70 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ResponseReturnArrowIcon size={26} color="#F2B45B" />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F2B45B]">
                    Janela de Carta Resposta
                  </h2>
                  <p className="text-xs text-[#C8C0B0]">
                    Pilha LIFO atual: <strong className="tabular-nums text-[#F4EFE4]">{playerResponseWindow.stack.length}</strong> carta(s) · Evento:{' '}
                    {playerResponseWindow.event.type === 'attack_declared'
                      ? `Ataque declarado na ${colLabel(playerResponseWindow.event.attackColumn ?? 0)}`
                      : playerResponseWindow.event.type === 'effect_move'
                      ? `Mover por efeito na ${colLabel(playerResponseWindow.event.moveFromCol ?? 0)}`
                      : playerResponseWindow.event.type === 'hero_summon_initiated'
                      ? 'Invocação de Herói iniciada'
                      : 'Aplicação de modificador negativo de ATK'}
                  </p>
                </div>
              </div>
            </div>

            {legalResponses.length === 0 ? (
              <p className="text-xs text-[#A8A092]">
                Nenhuma Carta Resposta elegível na mão para este evento.
              </p>
            ) : (
              <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                {legalResponses.map((item) => {
                  const chosenDest = respDestCol ?? item.destCols?.[0];
                  const chosenSwap = respSwapCol ?? item.swapCols?.[0];
                  return (
                    <div
                      key={item.instance.instanceId}
                      className="p-3 bg-[#0E1117] border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <h3 className="font-display text-sm font-bold text-[#F4EFE4]">
                          {item.card.name}
                        </h3>
                        <p className="text-xs text-[#D2CABA] leading-snug">{item.card.effectText}</p>
                        {item.destCols && item.destCols.length > 0 && (
                          <div className="flex items-center gap-1.5 pt-1 text-[11px]">
                            <span className="text-[#9C9588]">Destino:</span>
                            {item.destCols.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setRespDestCol(c)}
                                className={`px-2 py-0.5 border cursor-pointer ${
                                  chosenDest === c
                                    ? 'bg-[#2B2216] border-[#F2B45B] text-[#F2B45B]'
                                    : 'bg-[#171B22] border-white/15 text-[#C8C0B0]'
                                }`}
                              >
                                Col. {c + 1}
                              </button>
                            ))}
                          </div>
                        )}
                        {item.swapCols && item.swapCols.length > 0 && (
                          <div className="flex items-center gap-1.5 pt-1 text-[11px]">
                            <span className="text-[#9C9588]">Trocar com:</span>
                            {item.swapCols.map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setRespSwapCol(c)}
                                className={`px-2 py-0.5 border cursor-pointer ${
                                  chosenSwap === c
                                    ? 'bg-[#1A282B] border-[#81A7A0] text-[#81A7A0]'
                                    : 'bg-[#171B22] border-white/15 text-[#C8C0B0]'
                                }`}
                              >
                                Col. {c + 1}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          runAction({
                            type: 'ACTIVATE_RESPONSE',
                            player: 'player',
                            handInstanceId: item.instance.instanceId,
                            chosenDestCol: chosenDest,
                            chosenSwapCol: chosenSwap,
                          });
                          setRespDestCol(undefined);
                          setRespSwapCol(undefined);
                        }}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B] text-xs font-bold text-[#0D0E11] cursor-pointer"
                      >
                        <ResponseReturnArrowIcon size={14} color="#0D0E11" />
                        <span>Ativar Resposta</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => runAction({ type: 'PASS_RESPONSE', player: 'player' })}
                className="px-4 py-2 bg-[#1D222B] hover:bg-[#272E3A] border border-white/20 text-xs font-semibold text-[#F4EFE4] cursor-pointer"
              >
                Passar Prioridade
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHOICE PROMPT MODAL (all engine ChoicePromptState effect keys) */}
      {playerChoicePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/82 p-4">
          <div className="w-full max-w-lg bg-[#13161D] border border-[#81A7A0]/70 p-5 space-y-4 shadow-2xl">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#81A7A0]">
                {getCard(playerChoicePrompt.sourceCardId).name}
              </p>
              <h2 className="font-display text-lg font-bold text-[#F4EFE4] mt-0.5">
                {playerChoicePrompt.title}
              </h2>
              <p className="text-xs text-[#C8C0B0] mt-1">{playerChoicePrompt.subtitle}</p>
            </div>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {playerChoicePrompt.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    runAction({ type: 'RESOLVE_CHOICE', player: 'player', optionId: opt.id })
                  }
                  className="w-full p-3 text-left bg-[#0F1218] hover:bg-[#1B222B] border border-white/15 hover:border-[#F2B45B]/70 transition-colors cursor-pointer"
                >
                  <p className="text-xs font-semibold text-[#F4EFE4]">{opt.label}</p>
                  {opt.description && (
                    <p className="text-[11px] text-[#9C9588] mt-0.5">{opt.description}</p>
                  )}
                </button>
              ))}
            </div>

            {playerChoicePrompt.optional && (
              <div className="flex justify-end pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() =>
                    runAction({ type: 'RESOLVE_CHOICE', player: 'player', optionId: null })
                  }
                  className="px-4 py-1.5 bg-[#1D222B] hover:bg-[#272E3A] border border-white/20 text-xs text-[#D8D0C0] cursor-pointer"
                >
                  Recusar (opcional)
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* PUBLIC DISCARD INSPECTOR MODAL */}
      {discardTab && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/82 p-4"
          onClick={() => setDiscardTab(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[82vh] bg-[#13161C] border border-white/18 flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDiscardTab('player')}
                  className={`px-3 py-1 text-xs font-semibold border cursor-pointer ${
                    discardTab === 'player'
                      ? 'bg-[#B36634] border-[#F2B45B] text-[#0D0E11]'
                      : 'bg-[#191D24] border-white/15 text-[#C8C0B0]'
                  }`}
                >
                  Seu Descarte ({player.discard.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDiscardTab('ai')}
                  className={`px-3 py-1 text-xs font-semibold border cursor-pointer ${
                    discardTab === 'ai'
                      ? 'bg-[#B36634] border-[#F2B45B] text-[#0D0E11]'
                      : 'bg-[#191D24] border-white/15 text-[#C8C0B0]'
                  }`}
                >
                  Descarte Adversário ({ai.discard.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDiscardTab(null)}
                className="p-1 text-[#A8A092] hover:text-[#F4EFE4] cursor-pointer"
                aria-label="Fechar descarte"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {game.players[discardTab].discard.length === 0 ? (
                <p className="text-center text-xs text-[#8E877A] py-8">
                  Nenhuma carta neste descarte.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                  {[...game.players[discardTab].discard].reverse().map((inst) => {
                    const card = getCard(inst.cardId);
                    return (
                      <div key={inst.instanceId} className="aspect-[5/7.1]">
                        <GameCard
                          card={card}
                          size="grid"
                          customArtUrl={customArtMap[card.id]}
                          onClick={() => setModalInspectCard({ card })}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QUICK RULES MODAL */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/82 p-4"
          onClick={() => setShowRules(false)}
        >
          <div
            className="w-full max-w-lg bg-[#13161C] border border-white/18 p-5 space-y-3 text-xs text-[#D2CABA]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#F2B45B]">Referência Rápida</h2>
              <button type="button" onClick={() => setShowRules(false)} className="cursor-pointer text-[#A8A092]">
                <X size={16} />
              </button>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 leading-relaxed">
              <li><strong>Zero Mana:</strong> 1 Invocação Normal por turno (2 no 1.º turno do 2.º jogador).</li>
              <li><strong>Preparação:</strong> Monstros sobrevivem a 1 turno completo do oponente antes de atacar ou ser sacrificados.</li>
              <li><strong>Combate:</strong> Compara ATK na mesma coluna. Empate destrói ambos (0 dano). Coluna vazia causa <code>floor(ATK / 3)</code> direto aos PV.</li>
              <li><strong>Mover vs Trocar:</strong> Mover destrói equipamentos e limpa modificador persistente; Trocar preserva tudo.</li>
              <li><strong>Modificador Único:</strong> Máximo de 1 modificador persistente de ATK por monstro.</li>
              <li><strong>Reciclagem:</strong> 1×/turno, se deck &gt; 5, descarte 1 Magia Instantânea não ativável (exceto Resposta) para comprar 1.</li>
            </ul>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {showPause && !game.outcome && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/84 p-4">
          <div className="w-full max-w-sm bg-[#13161C] border border-white/18 p-6 space-y-4 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#F4EFE4]">Duelo Pausado</h2>
            <p className="text-xs text-[#9C9588]">
              Turno {game.turnNumber} · {player.pv} PV vs {ai.pv} PV
            </p>
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPause(false)}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B] text-[#0D0E11] font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                <Play size={14} />
                <span>Retomar</span>
              </button>
              <button
                type="button"
                onClick={onRestartMatch}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw size={14} />
                <span>Reiniciar Duelo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPause(false);
                  runAction({ type: 'FORFEIT', player: 'player' });
                }}
                className="w-full py-2.5 bg-[#251717] hover:bg-[#321E1E] border border-[#C98A7A]/45 text-xs text-[#E06D58] cursor-pointer"
              >
                Abandonar (0 Pontos)
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-2 text-xs text-[#A8A092] hover:text-[#F4EFE4] cursor-pointer"
              >
                Voltar ao Menu Inicial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT / DRAW RESULT MODAL */}
      {game.outcome && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06070A]/86 p-4">
          <div className="w-full max-w-md bg-[#13161C] border border-[#F2B45B]/55 p-6 space-y-5 text-center shadow-2xl">
            <div className="space-y-1">
              <h2
                className={`font-display text-3xl font-bold tracking-wider uppercase ${
                  game.outcome === 'player_win'
                    ? 'text-[#F2B45B]'
                    : game.outcome === 'draw'
                    ? 'text-[#D6C9A7]'
                    : 'text-[#E06D58]'
                }`}
              >
                {game.outcome === 'player_win'
                  ? 'Vitória'
                  : game.outcome === 'draw'
                  ? 'Empate'
                  : game.forfeitedBy === 'player'
                  ? 'Abandono'
                  : 'Derrota'}
              </h2>
              <p className="text-xs text-[#C8C0B0]">{game.outcomeReason}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
              <div className="p-3 bg-[#0E1116] border border-white/10">
                <p className="text-[#8E877A]">PV Final</p>
                <p className="text-base font-bold text-[#F4EFE4] mt-0.5">
                  {player.pv} – {ai.pv}
                </p>
              </div>
              <div className="p-3 bg-[#0E1116] border border-white/10">
                <p className="text-[#8E877A]">Turnos</p>
                <p className="text-base font-bold text-[#F4EFE4] mt-0.5">{game.turnNumber}</p>
              </div>
              <div className="p-3 bg-[#0E1116] border border-white/10">
                <p className="text-[#8E877A]">Monstros Destruídos</p>
                <p className="text-base font-bold text-[#F4EFE4] mt-0.5">
                  {game.monstersDestroyed.player}
                </p>
              </div>
              <div className="p-3 bg-[#0E1116] border border-white/10">
                <p className="text-[#8E877A]">Dano Causado</p>
                <p className="text-base font-bold text-[#F4EFE4] mt-0.5">
                  {game.damageDealt.player}
                </p>
              </div>
            </div>

            <div className="py-2.5 px-4 bg-[#1A1610] border border-[#F2B45B]/45 inline-flex items-center gap-2 tabular-nums">
              <PointsCoinIcon size={17} />
              <span className="text-sm font-bold text-[#F2B45B]">
                +{finalRewardPoints} Pontos recebidos
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={onRestartMatch}
                className="py-3 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B] text-[#0D0E11] font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
              >
                Jogar Novamente
              </button>
              <button
                type="button"
                onClick={onExitToMenu}
                className="py-3 bg-[#1B2028] hover:bg-[#252C37] border border-white/18 text-xs font-semibold text-[#F4EFE4] cursor-pointer"
              >
                Menu Inicial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL CARD INSPECT MODAL */}
      <CardInspectModal
        card={modalInspectCard?.card ?? null}
        fieldMonster={modalInspectCard?.monster}
        combatAtk={modalInspectCard?.combatAtk}
        customArtUrl={modalInspectCard ? customArtMap[modalInspectCard.card.id] : undefined}
        onClose={() => setModalInspectCard(null)}
      />
    </div>
  );
};
