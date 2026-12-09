import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Flame,
  Pause,
  Play,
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
  getCardFullTypeLine,
  getMonsterClass,
  RARITY_META,
} from '../data/cards';
import { GENERATED_ASSETS } from '../data/assets';
import {
  extractCardKeywords,
  normalizeLogNomenclature,
  type KeywordId,
} from '../data/glossary';
import { GlossaryDirectory, KeywordCalloutStack, KeywordText } from './KeywordText';
import {
  AnchorRect,
  computeFieldPreviewPlacement,
  computeHandPreviewPlacement,
  computeScrollState,
  normalizeWheelDeltaY,
  PreviewScrollState,
} from '../utils/cardPreviewLayout';
import {
  AttachedEquipment,
  CardCounterGroup,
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
  canSpellBeActivated,
  colLabel,
  columnHasAnyPermanent,
  COLUMNS,
  computeEmptyColumnDamage,
  dispatchAction,
  findTransformCandidates,
  getAllPermanentTargets,
  getAtkBreakdown,
  getCombatAtk,
  getCurrentAtk,
  getLegalResponses,
  hasNegativeAtkModifier,
  hasNormalAtkModifier,
  hasPositiveAtkModifier,
  isAdjacent,
  isColumnLockedForSummon,
  isProtectedFromEnemyMove,
  isSpellZoneLocked,
  isTransformConditionMet,
  isTreeSpell,
  MAX_PV,
} from '../engine/engine';
import { formatCounterGroupLabel, getCounterCount, getCounterGroups } from '../engine/counters';
import { decideAiAction } from '../engine/ai';
import {
  decideTutorialOpponentAction,
  evaluateTutorialPlayerAction,
  resolveNextTutorialStepIndex,
  TUTORIAL_STEPS,
} from '../engine/tutorial';
import { getMatchReward } from '../engine/economy';
import { CardBack, GameCard } from './GameCard';
import {
  ActiveCardFinish,
  CardFinishId,
  resolvePlayerCardFinish,
} from '../data/cardFinishes';
import {
  ArchetypeCrest,
  AtkBladeIcon,
  HollowStarEmblem,
  PointsCoinIcon,
  ResponseReturnArrowIcon,
} from './GameIcons';
import { Point2D, VfxOverlay, VfxOverlayHandle } from '../vfx/VfxOverlay';
import { FEEDBACK_DURATIONS_MS, getAnimationSpeedFactors } from '../vfx/vfxConfig';
import {
  ActivationItem,
  ActivationQueueState,
  advanceActivationQueue,
  classifyActivationEvent,
  computeEquipmentStackLayout,
  computeSummonRipplePlan,
  createActivationQueue,
  enqueueActivations,
  getEffectiveActivationDurationMs,
  getSummonRippleTier,
  ZonePoint,
} from '../vfx/frente2Logic';
import { ActivationPresenter } from './ActivationPresenter';
import { CardInspectModal } from './CardInspectModal';
import { soundFx } from '../utils/audio';
import { AnimationSpeed } from '../utils/storage';
import { buildDialogueFromVisualEvent, DuelistDialogueLine } from '../engine/dialogue';
import {
  createInitialDuelSelection,
  DuelSelectionState,
  reconcileDuelSelection,
  selectAlliedFieldColumn,
  toggleSelectedHandCard,
} from '../engine/duelUiState';
import {
  BattleIntroPhase,
  computeHandArcTransform,
  getBattleIntroTimings,
  getZoneAssemblySlotMeta,
  resolveActiveSide,
} from './duel/arenaMotion';
import { DuelistVersusOverlay } from './duel/DuelistVersusOverlay';
import { DuelistHudBadge, PvFloatingDelta } from './duel/DuelistHudBadge';
import { PhysicalDeckPile, PhysicalDiscardPile } from './duel/PhysicalCardPile';

export interface DuelRoguelikeContext {
  stage: number;
  nodeLabel: string;
  opponentTitle: string;
  strategyLabel: string;
  isBoss: boolean;
  completionBonusAwarded: number;
  onReturnToMap: () => void;
}

interface DuelArenaProps {
  matchId: string;
  initialState: GameState;
  opponentSubtitle?: string;
  roguelikeContext?: DuelRoguelikeContext;
  customArtMap: Record<number, string>;
  /** Player-owned unlocked UR finishes (NEVER applied to AI opponent cards). */
  playerUnlockedFinishes?: Record<number, CardFinishId[]>;
  /** Player-owned active UR finishes (NEVER applied to AI opponent cards). */
  playerSelectedFinishes?: Record<number, CardFinishId>;
  audioEnabled: boolean;
  animationSpeed: AnimationSpeed;
  reducedMotion: boolean;
  globalTransitionActive?: boolean;
  onToggleAudio: () => void;
  onMatchFinished: (matchId: string, finalState: GameState) => void;
  onRestartMatch: () => void;
  onExitToMenu: () => void;
  isTutorial?: boolean;
  isOnboardingTutorial?: boolean;
  onCompleteTutorial?: () => void;
  onSkipTutorial?: () => void;
}

type HoveredCardPreview =
  | {
      source: 'hand';
      instanceId: string;
      anchorRect: AnchorRect;
    }
  | {
      source: 'field-monster';
      side: PlayerId;
      col: ColumnIndex;
      instanceId: string;
      anchorRect: AnchorRect;
    }
  | {
      source: 'field-spell';
      side: PlayerId;
      col: ColumnIndex;
      instanceId: string;
      anchorRect: AnchorRect;
    }
  | {
      source: 'field-equipment';
      side: PlayerId;
      col: ColumnIndex;
      instanceId: string;
      cardId: number;
      hostCardName: string;
      anchorRect: AnchorRect;
    };

interface DragCandidate {
  instanceId: string;
  cardId: number;
  startX: number;
  startY: number;
  pointerId: number;
  isResponse: boolean;
}

interface DragState {
  instanceId: string;
  cardId: number;
  x: number;
  y: number;
  isResponse: boolean;
  overZone: { side: PlayerId; zone: 'monster' | 'spell'; col: ColumnIndex } | null;
  overGlobal: boolean;
}

const DRAG_THRESHOLD_PX = 8;

type InteractionMode =
  | { kind: 'idle' }
  | { kind: 'summon'; handInstanceId: string; cardId: number }
  | { kind: 'spell_target'; handInstanceId: string; cardId: number; step: 1 | 2; firstCol?: ColumnIndex }
  | { kind: 'move_pick_from' }
  | { kind: 'move_pick_to'; fromCol: ColumnIndex }
  | { kind: 'sacrifice_pick' }
  | { kind: 'fox_swap_pick'; fromCol: ColumnIndex };

const PHASE_LABELS: Record<GameState['phase'], string> = {
  draw: 'Compra',
  maintenance: 'Manutenção',
  action: 'Fase de Ação',
  combat: 'Fase de Combate',
  end: 'Encerramento',
  finished: 'Duelo Encerrado',
};

const NO_TARGET_SPELLS = new Set([11, 20, 35, 54, 139, 140, 141, 143]);
const PERMANENT_SPELLS = new Set([9, 22, 49, 50, 74, 88, 102, 103, 110, 111, 119, 124, 125]);
const EQUIPMENT_SPELLS = new Set([7, 8, 34, 117, 118]);

export const DuelArena: React.FC<DuelArenaProps> = ({
  matchId,
  initialState,
  opponentSubtitle,
  roguelikeContext,
  customArtMap,
  playerUnlockedFinishes,
  playerSelectedFinishes,
  audioEnabled,
  animationSpeed,
  reducedMotion,
  globalTransitionActive = false,
  onToggleAudio,
  onMatchFinished,
  onRestartMatch,
  onExitToMenu,
  isTutorial = false,
  isOnboardingTutorial = false,
  onCompleteTutorial,
  onSkipTutorial,
}) => {
  const getFinishForOwner = useCallback(
    (owner: PlayerId | null | undefined, cardId: number): ActiveCardFinish => {
      if (owner !== 'player') return 'normal';
      return resolvePlayerCardFinish(cardId, playerSelectedFinishes, playerUnlockedFinishes);
    },
    [playerSelectedFinishes, playerUnlockedFinishes]
  );
  const [game, setGame] = useState<GameState>(initialState);
  const gameRef = useRef<GameState>(game);
  gameRef.current = game;
  // Decoupled UI selection state (§9): inspecting or selecting hand cards NEVER clears selectedFieldCol
  const [selection, setSelection] = useState<DuelSelectionState>(createInitialDuelSelection);
  const selectedHandId = selection.selectedHandId;
  const selectedFieldCol = selection.selectedFieldCol;
  const [hoveredPreview, setHoveredPreview] = useState<HoveredCardPreview | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const [previewScrollState, setPreviewScrollState] = useState<PreviewScrollState>({
    canScroll: false,
    atTop: true,
    atBottom: true,
  });
  const speedFactors = useMemo(() => getAnimationSpeedFactors(animationSpeed), [animationSpeed]);
  const [zoneAnimMap, setZoneAnimMap] = useState<
    Record<string, { cls: string; durationMs: number }>
  >({});
  const zoneAnimTimersRef = useRef<Record<string, number>>({});
  const [exitingCards, setExitingCards] = useState<
    Record<
      string,
      {
        cardId: number;
        key: string;
        mode: 'destroy' | 'sacrifice';
        durationMs: number;
        direction: 'up' | 'down';
      }
    >
  >({});
  const exitTimersRef = useRef<Record<string, number>>({});
  const [rippleAnimMap, setRippleAnimMap] = useState<
    Record<
      string,
      {
        seq: number;
        delayMs: number;
        durationMs: number;
        liftPx: number;
        pushX: number;
        pushY: number;
        tiltDeg: number;
        scale: number;
      }
    >
  >({});
  const rippleTimersRef = useRef<Record<string, number>>({});
  const rippleSeqRef = useRef<number>(0);
  const [flyingCards, setFlyingCards] = useState<
    Array<{
      id: string;
      cardId: number;
      left: number;
      top: number;
      width: number;
      height: number;
      dx: number;
      dy: number;
      arcY: number;
      durationMs: number;
      destZoneKey: string;
      faceDown?: boolean;
      isReady?: boolean;
      currentAtk?: number | null;
      combatAtkDelta?: number;
      attachedEquipment?: AttachedEquipment[];
    }>
  >([]);
  const flyTimersRef = useRef<Record<string, number>>({});
  const aiHandCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastAiHandRectRef = useRef<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [flyingEquips, setFlyingEquips] = useState<
    Array<{
      id: string;
      instanceId?: string;
      cardId: number;
      left: number;
      top: number;
      width: number;
      height: number;
      dx: number;
      dy: number;
      arcY: number;
      scaleStart: number;
      scaleEnd: number;
      durationMs: number;
      destZoneKey: string;
    }>
  >([]);
  const equipFlyTimersRef = useRef<Record<string, number>>({});
  const [equipReceivingMap, setEquipReceivingMap] = useState<Record<string, number>>({});
  const equipReceiveTimersRef = useRef<Record<string, number>>({});
  const handCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastHandRectRef = useRef<{
    cardId: number;
    instanceId: string;
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string | null>(null);
  const [activationQueue, setActivationQueue] = useState<ActivationQueueState>(
    createActivationQueue
  );
  const [boardShake, setBoardShake] = useState<{
    kind: 'hit' | 'hero';
    seq: number;
    durationMs: number;
  } | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const shakeSeqRef = useRef<number>(0);
  const [phaseBanner, setPhaseBanner] = useState<{
    key: string;
    title: string;
    subtitle: string;
    tone: 'player' | 'combat' | 'ai';
    durationMs: number;
  } | null>(null);
  const phaseBannerTimerRef = useRef<number | null>(null);
  const prevPhaseKeyRef = useRef<string>(
    `${initialState.turnNumber}-${initialState.activePlayer}-${initialState.phase}`
  );
  const [mode, setMode] = useState<InteractionMode>({ kind: 'idle' });
  const [tutorialStepIndex, setTutorialStepIndex] = useState<number>(0);
  const [tutorialHint, setTutorialHint] = useState<string | null>(null);
  const [inspected, setInspected] = useState<{
    card: CardDefinition;
    side?: PlayerId;
    monster?: FieldMonster | null;
    combatAtk?: number | null;
    fieldCounters?: readonly CardCounterGroup[] | null;
  } | null>(null);
  const [modalInspectCard, setModalInspectCard] = useState<{
    card: CardDefinition;
    owner?: PlayerId;
    monster?: FieldMonster | null;
    combatAtk?: number | null;
    fieldCounters?: readonly CardCounterGroup[] | null;
    equipmentContext?: {
      hostCardName: string;
      hostCol: number;
      side: PlayerId;
    } | null;
  } | null>(null);
  const [discardTab, setDiscardTab] = useState<PlayerId | null>(null);
  const [showPause, setShowPause] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [rulesTab, setRulesTab] = useState<'rules' | 'glossary'>('rules');
  const [glossaryHighlightId, setGlossaryHighlightId] = useState<KeywordId | null>(null);
  const openGlossary = useCallback((keywordId?: KeywordId) => {
    setGlossaryHighlightId(keywordId ?? null);
    setRulesTab('glossary');
    setShowRules(true);
  }, []);
  // §14 Inspector & History drawer starts CLOSED and opens as an overlay without shifting the board
  const [showRail, setShowRail] = useState(false);
  const [railLogTab, setRailLogTab] = useState<'log' | 'dialogue'>('log');
  const [dialogueHistory, setDialogueHistory] = useState<DuelistDialogueLine[]>([]);
  const [activeBubbles, setActiveBubbles] = useState<{
    player: DuelistDialogueLine | null;
    ai: DuelistDialogueLine | null;
  }>({ player: null, ai: null });
  const bubbleTimersRef = useRef<{ player: number | null; ai: number | null }>({
    player: null,
    ai: null,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [bgFailed, setBgFailed] = useState(false);

  // §5 Cinematic battle intro state machine (waits for global screen transition to finish)
  const [introPhase, setIntroPhase] = useState<BattleIntroPhase>(() =>
    globalTransitionActive ? 'waiting_transition' : 'assembling_board'
  );
  const introPhaseRef = useRef<BattleIntroPhase>(introPhase);
  introPhaseRef.current = introPhase;
  const globalTransitionActiveRef = useRef<boolean>(globalTransitionActive);
  globalTransitionActiveRef.current = globalTransitionActive;
  const [zonesEntered, setZonesEntered] = useState(false);
  const [versusFadingOut, setVersusFadingOut] = useState(false);
  const introTimersRef = useRef<number[]>([]);
  const introRafsRef = useRef<number[]>([]);

  // §8 Player curved-hand hovered card + AI face-down card anticipation telegraph
  const [hoveredHandId, setHoveredHandId] = useState<string | null>(null);
  const [aiTelegraph, setAiTelegraph] = useState<{
    handInstanceId?: string;
    col?: ColumnIndex;
    kind: 'hand' | 'board';
  } | null>(null);

  // §9 Real deck-shuffle animation state
  const [deckShuffling, setDeckShuffling] = useState<{ player: boolean; ai: boolean }>({
    player: false,
    ai: false,
  });
  const deckShuffleTimersRef = useRef<{ player: number | null; ai: number | null }>({
    player: null,
    ai: null,
  });

  // §10 Prominent PV delta floaters & subtle portrait damage/heal reactions (ZERO bar shake, ZERO white flash)
  const [pvDeltas, setPvDeltas] = useState<{
    player: PvFloatingDelta[];
    ai: PvFloatingDelta[];
  }>({ player: [], ai: [] });
  const [portraitReaction, setPortraitReaction] = useState<{
    player: 'damage' | 'heal' | null;
    ai: 'damage' | 'heal' | null;
  }>({ player: null, ai: null });
  const prevPvRef = useRef<{ player: number; ai: number }>({
    player: initialState.players.player.pv,
    ai: initialState.players.ai.pv,
  });
  const pvDeltaSeqRef = useRef<number>(0);
  const pvReactionTimersRef = useRef<{ player: number | null; ai: number | null }>({
    player: null,
    ai: null,
  });
  const pvDeltaTimersRef = useRef<number[]>([]);

  // Pointer Events drag-and-drop state (§8)
  const dragCandidateRef = useRef<DragCandidate | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragStateRef = useRef<DragState | null>(null);
  dragStateRef.current = dragState;
  const suppressClickRef = useRef<boolean>(false);
  const suppressClickTimerRef = useRef<number | null>(null);

  // Response modal column selections for #57 / #60 / #62
  const [respDestCol, setRespDestCol] = useState<ColumnIndex | undefined>(undefined);
  const [respSwapCol, setRespSwapCol] = useState<ColumnIndex | undefined>(undefined);

  const arenaRef = useRef<HTMLDivElement | null>(null);

  // Resolve live card data for the currently hovered hand, allied, or enemy board card
  const resolvedHoverPreview = useMemo(() => {
    if (!hoveredPreview) return null;
    if (hoveredPreview.source === 'hand') {
      const inst = game.players.player.hand.find((c) => c.instanceId === hoveredPreview.instanceId);
      if (!inst) return null;
      return {
        key: `hand:${inst.instanceId}`,
        source: 'hand' as const,
        side: 'player' as PlayerId,
        col: null as ColumnIndex | null,
        card: getCard(inst.cardId),
        anchorRect: hoveredPreview.anchorRect,
        monster: null as FieldMonster | null,
        currentAtk: null as number | null,
        combatAtk: null as number | null,
        protectedMove: false,
        counterGroups: null as readonly CardCounterGroup[] | null,
        hostCardName: null as string | null,
      };
    }
    if (hoveredPreview.source === 'field-monster') {
      const m = game.players[hoveredPreview.side].monsters[hoveredPreview.col];
      if (!m || m.instanceId !== hoveredPreview.instanceId) return null;
      const c = getCard(m.cardId);
      const curAtk = getCurrentAtk(m, game);
      const cbtAtk = getCombatAtk(game, hoveredPreview.side, m, {
        isAttacker: game.activePlayer === hoveredPreview.side,
      });
      return {
        key: `fm:${hoveredPreview.side}:${hoveredPreview.col}:${m.instanceId}`,
        source: 'field-monster' as const,
        side: hoveredPreview.side,
        col: hoveredPreview.col,
        card: c,
        anchorRect: hoveredPreview.anchorRect,
        monster: m,
        currentAtk: curAtk,
        combatAtk: cbtAtk,
        protectedMove: isProtectedFromEnemyMove(game, hoveredPreview.side, m),
        counterGroups: getCounterGroups(m),
        hostCardName: null as string | null,
      };
    }
    if (hoveredPreview.source === 'field-spell') {
      const sp = game.players[hoveredPreview.side].spells[hoveredPreview.col];
      if (!sp || sp.instanceId !== hoveredPreview.instanceId) return null;
      const c = getCard(sp.cardId);
      return {
        key: `fs:${hoveredPreview.side}:${hoveredPreview.col}:${sp.instanceId}`,
        source: 'field-spell' as const,
        side: hoveredPreview.side,
        col: hoveredPreview.col,
        card: c,
        anchorRect: hoveredPreview.anchorRect,
        monster: null as FieldMonster | null,
        currentAtk: null as number | null,
        combatAtk: null as number | null,
        protectedMove: false,
        counterGroups: getCounterGroups(sp),
        hostCardName: null as string | null,
      };
    }
    const host = game.players[hoveredPreview.side].monsters[hoveredPreview.col];
    const eq = host?.attachedEquipment.find((e) => e.instanceId === hoveredPreview.instanceId);
    if (!host || !eq) return null;
    return {
      key: `fe:${hoveredPreview.side}:${hoveredPreview.col}:${eq.instanceId}`,
      source: 'field-equipment' as const,
      side: hoveredPreview.side,
      col: hoveredPreview.col,
      card: getCard(eq.cardId),
      anchorRect: hoveredPreview.anchorRect,
      monster: null as FieldMonster | null,
      currentAtk: null as number | null,
      combatAtk: null as number | null,
      protectedMove: false,
      counterGroups: getCounterGroups(eq),
      hostCardName: getCard(host.cardId).name,
    };
  }, [game, hoveredPreview]);

  const isIntroReady = introPhase === 'ready' && !globalTransitionActive;

  const showFloatingPreview = Boolean(
    isIntroReady &&
      resolvedHoverPreview &&
      !dragState &&
      !modalInspectCard &&
      !showPause &&
      !showRules &&
      !discardTab &&
      game.pending?.kind !== 'choice'
  );

  const hoverPreviewKey = resolvedHoverPreview?.key ?? null;

  useLayoutEffect(() => {
    const el = previewScrollRef.current;
    if (!showFloatingPreview || !el) {
      setPreviewScrollState({ canScroll: false, atTop: true, atBottom: true });
      return;
    }
    el.scrollTop = 0;
    setPreviewScrollState(computeScrollState(0, el.scrollHeight, el.clientHeight));
  }, [showFloatingPreview, hoverPreviewKey]);

  // Allow mouse-wheel scrolling the hovered card's rule text without moving the cursor off the card
  useEffect(() => {
    if (!showFloatingPreview) return;
    const onWheel = (e: WheelEvent) => {
      const el = previewScrollRef.current;
      if (!el) return;
      if (el.scrollHeight <= el.clientHeight + 2) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="inspector-rail"]')) return;
      const dy = normalizeWheelDeltaY(e.deltaY, e.deltaMode, el.clientHeight);
      if (dy === 0) return;
      e.preventDefault();
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const nextTop = Math.max(0, Math.min(maxScroll, el.scrollTop + dy));
      el.scrollTop = nextTop;
      setPreviewScrollState(computeScrollState(nextTop, el.scrollHeight, el.clientHeight));
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('wheel', onWheel);
    };
  }, [showFloatingPreview, hoverPreviewKey]);

  const displayedInspected = resolvedHoverPreview
    ? {
        card: resolvedHoverPreview.card,
        monster: resolvedHoverPreview.monster,
        combatAtk: resolvedHoverPreview.combatAtk,
        fieldCounters: resolvedHoverPreview.counterGroups,
        isHoverPreview: true as const,
        side: resolvedHoverPreview.source === 'hand' ? null : resolvedHoverPreview.side,
        hostCardName: resolvedHoverPreview.hostCardName,
      }
    : inspected
    ? {
        ...inspected,
        isHoverPreview: false as const,
        side: inspected.side ?? null,
        hostCardName: null as string | null,
      }
    : null;
  const zoneRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const vfxRef = useRef<VfxOverlayHandle | null>(null);
  const processedVfxCountRef = useRef<number>(initialState.visualEvents.length);
  const reportedFinishRef = useRef<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  // Sync reset when matchId changes (Restart)
  useEffect(() => {
    setGame(initialState);
    setSelection(createInitialDuelSelection());
    setMode({ kind: 'idle' });
    setDragState(null);
    dragCandidateRef.current = null;
    Object.values(zoneAnimTimersRef.current).forEach((t) => window.clearTimeout(t));
    zoneAnimTimersRef.current = {};
    Object.values(exitTimersRef.current).forEach((t) => window.clearTimeout(t));
    exitTimersRef.current = {};
    Object.values(flyTimersRef.current).forEach((t) => window.clearTimeout(t));
    flyTimersRef.current = {};
    Object.values(rippleTimersRef.current).forEach((t) => window.clearTimeout(t));
    rippleTimersRef.current = {};
    Object.values(equipFlyTimersRef.current).forEach((t) => window.clearTimeout(t));
    equipFlyTimersRef.current = {};
    Object.values(equipReceiveTimersRef.current).forEach((t) => window.clearTimeout(t));
    equipReceiveTimersRef.current = {};
    if (shakeTimerRef.current !== null) {
      window.clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    setZoneAnimMap({});
    setExitingCards({});
    setRippleAnimMap({});
    setFlyingCards([]);
    setFlyingEquips([]);
    setEquipReceivingMap({});
    setSelectedEquipmentId(null);
    setModalInspectCard(null);
    setActivationQueue(createActivationQueue());
    lastHandRectRef.current = null;
    setBoardShake(null);
    setPhaseBanner(null);
    prevPhaseKeyRef.current = `${initialState.turnNumber}-${initialState.activePlayer}-${initialState.phase}`;
    setDialogueHistory([]);
    setActiveBubbles({ player: null, ai: null });
    setShowPause(false);
    setDiscardTab(null);
    setToast(null);
    setTutorialStepIndex(0);
    setTutorialHint(null);
    setHoveredHandId(null);
    setHoveredPreview(null);
    setAiTelegraph(null);
    lastAiHandRectRef.current = null;
    setDeckShuffling({ player: false, ai: false });
    prevPvRef.current = {
      player: initialState.players.player.pv,
      ai: initialState.players.ai.pv,
    };
    setPvDeltas({ player: [], ai: [] });
    setPortraitReaction({ player: null, ai: null });
    pvDeltaTimersRef.current.forEach((t) => window.clearTimeout(t));
    pvDeltaTimersRef.current = [];
    introTimersRef.current.forEach((t) => window.clearTimeout(t));
    introTimersRef.current = [];
    introRafsRef.current.forEach((r) => window.cancelAnimationFrame(r));
    introRafsRef.current = [];
    setZonesEntered(false);
    setVersusFadingOut(false);
    setIntroPhase(globalTransitionActiveRef.current ? 'waiting_transition' : 'assembling_board');
    processedVfxCountRef.current = initialState.visualEvents.length;
    reportedFinishRef.current = false;
    vfxRef.current?.clear();
  }, [matchId, initialState]);

  // §5 Release battle intro ONLY AFTER the global screen transition overlay finishes completely
  useEffect(() => {
    if (!globalTransitionActive && introPhase === 'waiting_transition') {
      setIntroPhase('assembling_board');
    }
  }, [globalTransitionActive, introPhase]);

  // §5 Execute deterministic cinematic battle intro sequence once released from global transition.
  // Keyed on `introReleased` (false only in 'waiting_transition') + `matchId` so advancing
  // assembling_board -> revealing_zone_labels -> duelist_versus -> ready NEVER cancels active timers.
  const introReleased = introPhase !== 'waiting_transition';
  useEffect(() => {
    if (!introReleased || introPhaseRef.current === 'ready') return;
    introTimersRef.current.forEach((t) => window.clearTimeout(t));
    introTimersRef.current = [];
    introRafsRef.current.forEach((r) => window.cancelAnimationFrame(r));
    introRafsRef.current = [];

    const timings = getBattleIntroTimings(reducedMotion);
    setZonesEntered(false);
    setVersusFadingOut(false);

    // Double rAF guarantees initial hidden transform paints before staggered CSS entry begins
    const raf1 = window.requestAnimationFrame(() => {
      const raf2 = window.requestAnimationFrame(() => {
        setZonesEntered(true);
      });
      introRafsRef.current.push(raf2);
    });
    introRafsRef.current.push(raf1);

    const tLabels = window.setTimeout(() => {
      setIntroPhase('revealing_zone_labels');
    }, timings.assemblingMs + timings.labelDelayMs);

    const tVersus = window.setTimeout(() => {
      setIntroPhase('duelist_versus');
    }, timings.assemblingMs + timings.labelDelayMs + timings.labelsRevealMs);

    const tFade = window.setTimeout(() => {
      setVersusFadingOut(true);
    }, timings.assemblingMs + timings.labelDelayMs + timings.labelsRevealMs + timings.versusHoldMs);

    const tReady = window.setTimeout(() => {
      setVersusFadingOut(false);
      setIntroPhase('ready');
    }, timings.assemblingMs + timings.labelDelayMs + timings.labelsRevealMs + timings.versusHoldMs + timings.versusFadeMs);

    introTimersRef.current.push(tLabels, tVersus, tFade, tReady);

    return () => {
      introTimersRef.current.forEach((t) => window.clearTimeout(t));
      introTimersRef.current = [];
      introRafsRef.current.forEach((r) => window.cancelAnimationFrame(r));
      introRafsRef.current = [];
    };
  }, [matchId, introReleased, reducedMotion]);

  // §5 Capture-phase keyboard & drag blocker during battle intro (absolute lock)
  useEffect(() => {
    if (introPhase === 'ready') return;
    const activeEl = document.activeElement;
    if (activeEl instanceof HTMLElement && typeof activeEl.blur === 'function') {
      activeEl.blur();
    }
    const blockEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', blockEvent, { capture: true });
    window.addEventListener('keyup', blockEvent, { capture: true });
    window.addEventListener('keypress', blockEvent, { capture: true });
    window.addEventListener('dragstart', blockEvent, { capture: true });
    return () => {
      window.removeEventListener('keydown', blockEvent, { capture: true });
      window.removeEventListener('keyup', blockEvent, { capture: true });
      window.removeEventListener('keypress', blockEvent, { capture: true });
      window.removeEventListener('dragstart', blockEvent, { capture: true });
    };
  }, [introPhase]);

  // §10 Track real PV deltas for smooth floating numbers & subtle portrait reaction (NO shake)
  useEffect(() => {
    (['player', 'ai'] as const).forEach((side) => {
      const curPv = game.players[side].pv;
      const prevPv = prevPvRef.current[side];
      if (curPv === prevPv) return;
      const delta = curPv - prevPv;
      prevPvRef.current[side] = curPv;

      pvDeltaSeqRef.current += 1;
      const id = `pv-${side}-${pvDeltaSeqRef.current}`;
      setPvDeltas((prev) => ({
        ...prev,
        [side]: [...prev[side].slice(-3), { id, delta }],
      }));
      const ttl = Math.abs(delta) >= 6 ? 1520 : Math.abs(delta) >= 3 ? 1320 : 1140;
      const tDelta = window.setTimeout(() => {
        setPvDeltas((prev) => ({
          ...prev,
          [side]: prev[side].filter((item) => item.id !== id),
        }));
      }, ttl);
      pvDeltaTimersRef.current.push(tDelta);

      const reactKind: 'damage' | 'heal' = delta < 0 ? 'damage' : 'heal';
      setPortraitReaction((prev) => ({ ...prev, [side]: reactKind }));
      const prevRt = pvReactionTimersRef.current[side];
      if (prevRt !== null) window.clearTimeout(prevRt);
      pvReactionTimersRef.current[side] = window.setTimeout(() => {
        setPortraitReaction((prev) => ({ ...prev, [side]: null }));
      }, 700);
    });
  }, [game.players.player.pv, game.players.ai.pv]);

  // Clear any in-flight cards/ripples immediately if reducedMotion is enabled mid-flight (never leave opacity-0)
  useEffect(() => {
    if (!reducedMotion) return;
    Object.values(flyTimersRef.current).forEach((t) => window.clearTimeout(t));
    flyTimersRef.current = {};
    Object.values(equipFlyTimersRef.current).forEach((t) => window.clearTimeout(t));
    equipFlyTimersRef.current = {};
    Object.values(rippleTimersRef.current).forEach((t) => window.clearTimeout(t));
    rippleTimersRef.current = {};
    Object.values(equipReceiveTimersRef.current).forEach((t) => window.clearTimeout(t));
    equipReceiveTimersRef.current = {};
    setFlyingCards([]);
    setFlyingEquips([]);
    setRippleAnimMap({});
    setEquipReceivingMap({});
    setBoardShake(null);
  }, [reducedMotion]);

  // Auto-advance FIFO activation presentation queue (pauses when pause menu is open)
  const activeActivationDurationMs = useMemo(() => {
    if (!activationQueue.active) return 0;
    return getEffectiveActivationDurationMs(
      activationQueue.active,
      activationQueue.pending.length,
      speedFactors.durationMult,
      reducedMotion
    );
  }, [
    activationQueue.active,
    activationQueue.pending.length,
    speedFactors.durationMult,
    reducedMotion,
  ]);

  useEffect(() => {
    if (!activationQueue.active || showPause) return;
    const activeId = activationQueue.active.id;
    const timer = window.setTimeout(() => {
      setActivationQueue((q) => (q.active?.id === activeId ? advanceActivationQueue(q) : q));
    }, activeActivationDurationMs);
    return () => window.clearTimeout(timer);
  }, [activationQueue.active, activeActivationDurationMs, showPause]);

  // Brief non-blocking turn/phase transition banner (~650 ms, no backdrop-blur)
  useEffect(() => {
    if (game.outcome || !isIntroReady) return;
    const key = `${game.turnNumber}-${game.activePlayer}-${game.phase}`;
    if (key === prevPhaseKeyRef.current) return;
    prevPhaseKeyRef.current = key;

    let title = '';
    let tone: 'player' | 'combat' | 'ai' = 'player';
    if (game.phase === 'combat') {
      title = 'Fase de Combate';
      tone = 'combat';
    } else if (game.phase === 'action' && game.activePlayer === 'player') {
      title = 'Seu Turno';
      tone = 'player';
    } else if (game.phase === 'action' && game.activePlayer === 'ai') {
      title = 'Turno do Adversário';
      tone = 'ai';
    } else {
      return;
    }

    const durationMs = Math.round(650 * speedFactors.durationMult);
    if (phaseBannerTimerRef.current !== null) window.clearTimeout(phaseBannerTimerRef.current);
    setPhaseBanner({
      key: `${key}-${Date.now()}`,
      title,
      subtitle: `Turno ${game.turnNumber}`,
      tone,
      durationMs,
    });
    phaseBannerTimerRef.current = window.setTimeout(() => {
      setPhaseBanner(null);
    }, durationMs + 40);
  }, [game.turnNumber, game.activePlayer, game.phase, game.outcome, isIntroReady, speedFactors.durationMult]);

  // Reconcile stale field/hand selections only when those units/cards actually leave the game state
  useEffect(() => {
    setSelection((prev) =>
      reconcileDuelSelection(
        prev,
        (col) => Boolean(game.players.player.monsters[col]),
        (id) => game.players.player.hand.some((h) => h.instanceId === id)
      )
    );
  }, [game]);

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

  // Auto-advance guided tutorial steps when real engine state completes the objective
  useEffect(() => {
    if (!isTutorial) return;
    setTutorialStepIndex((cur) => {
      const next = resolveNextTutorialStepIndex(game, cur);
      if (next !== cur) setTutorialHint(null);
      return next;
    });
  }, [isTutorial, game]);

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

    const triggeredFatalZones = new Set<string>();
    const incomingActivations: ActivationItem[] = [];

    for (const ev of fresh) {
      const source = resolveZonePoint(ev.source);
      const target = resolveZonePoint(ev.target);
      const secondary = ev.secondaryTarget ? resolveZonePoint(ev.secondaryTarget) : undefined;

      // Exact contact point on combat impact so the refraction wave blooms where the cards collide (Frente 2 §A1)
      let vfxTarget = target;
      if (
        ev.eventType === 'impact' &&
        ev.source?.zone === 'monster' &&
        ev.target?.zone === 'monster' &&
        ev.source.player !== ev.target.player
      ) {
        vfxTarget = {
          x: target.x,
          y: source.y + (target.y - source.y) * 0.72,
        };
      }

      // Engine combat-tie events omit ev.source (only ev.target is populated) — pass target as source for clean single-zone VFX
      const vfxSource = ev.eventType === 'combat-tie' && !ev.source ? target : source;

      vfxRef.current?.trigger({
        id: ev.eventId,
        event: ev,
        source: vfxSource,
        target: vfxTarget,
        secondary,
      });

      // Classify real engine events into the non-blocking hybrid FIFO activation presenter (Frente 2 §E)
      if (ev.cardId) {
        const evCard = getCard(ev.cardId);
        const item = classifyActivationEvent(
          ev,
          evCard,
          game.players.player.name,
          game.players.ai.name
        );
        if (item) incomingActivations.push(item);
      }

      // Trigger physical whole-card lunge / recoil / victory / FLIP flight / ripples / equipment arc / screen shake (§4)
      const scaleMs = (baseMs: number) => Math.max(40, Math.round(baseMs * speedFactors.durationMult));

      if (!reducedMotion) {
        const triggerBoardShake = (kind: 'hit' | 'hero') => {
          const baseMs = kind === 'hero' ? 270 : 200;
          const dur = scaleMs(baseMs);
          if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
          shakeSeqRef.current += 1;
          setBoardShake({ kind, seq: shakeSeqRef.current, durationMs: dur });
          shakeTimerRef.current = window.setTimeout(() => setBoardShake(null), dur + 16);
        };

        const measureZoneCardBox = (zoneKey: string) => {
          const arena = arenaRef.current;
          const el = zoneRefs.current[zoneKey];
          if (!arena || !el) return null;
          const ar = arena.getBoundingClientRect();
          const er = el.getBoundingClientRect();
          const availH = Math.max(20, er.height - 4);
          const availW = Math.max(14, er.width - 4);
          const cardW = Math.min(availW, availH * (5 / 7.1));
          const cardH = cardW * (7.1 / 5);
          const cx = er.left - ar.left + er.width * 0.5;
          const cy = er.top - ar.top + er.height * 0.5;
          return {
            left: cx - cardW * 0.5,
            top: cy - cardH * 0.5,
            width: cardW,
            height: cardH,
          };
        };

        const launchFlight = (
          flightId: string,
          cardId: number,
          fromKey: string,
          toKey: string,
          arcY: number,
          baseDurationMs: number,
          monsterState?: FieldMonster | null,
          side?: PlayerId,
          opts?: { faceDown?: boolean; fromBoxOverride?: { left: number; top: number; width: number; height: number } | null }
        ) => {
          const fromBox = opts?.fromBoxOverride ?? measureZoneCardBox(fromKey);
          const toBox = measureZoneCardBox(toKey);
          if (!fromBox || !toBox) return;
          const durationMs = scaleMs(baseDurationMs);
          const curAtk = monsterState ? getCurrentAtk(monsterState) : null;
          const cmbAtk =
            monsterState && side
              ? getCombatAtk(game, side, monsterState, { isAttacker: false })
              : null;
          setFlyingCards((prev) => [
            ...prev.filter((f) => f.destZoneKey !== toKey),
            {
              id: flightId,
              cardId,
              left: fromBox.left,
              top: fromBox.top,
              width: fromBox.width,
              height: fromBox.height,
              dx: toBox.left - fromBox.left,
              dy: toBox.top - fromBox.top,
              arcY,
              durationMs,
              destZoneKey: toKey,
              faceDown: opts?.faceDown,
              isReady: monsterState?.isReady,
              currentAtk: curAtk,
              combatAtkDelta: curAtk !== null && cmbAtk !== null ? cmbAtk - curAtk : 0,
              attachedEquipment:
                monsterState && monsterState.attachedEquipment.length > 0
                  ? monsterState.attachedEquipment
                  : undefined,
            },
          ]);
          const prevT = flyTimersRef.current[flightId];
          if (prevT) window.clearTimeout(prevT);
          flyTimersRef.current[flightId] = window.setTimeout(() => {
            setFlyingCards((prev) => prev.filter((f) => f.id !== flightId));
            delete flyTimersRef.current[flightId];
          }, durationMs + 20);
        };

        const launchEquipmentFlight = (
          flightId: string,
          cardId: number,
          instanceId: string | undefined,
          sourceRef: ZoneRef | undefined,
          destSide: PlayerId,
          destCol: ColumnIndex
        ) => {
          const arena = arenaRef.current;
          const destZoneKey = `${destSide}-monster-${destCol}`;
          const destEl = zoneRefs.current[destZoneKey];
          if (!arena || !destEl) return;
          const ar = arena.getBoundingClientRect();
          const er = destEl.getBoundingClientRect();
          const host = game.players[destSide].monsters[destCol];
          const totalCount = Math.max(1, host?.attachedEquipment.length ?? 1);
          const slotIdx =
            host && instanceId
              ? Math.max(
                  0,
                  host.attachedEquipment.findIndex((e) => e.instanceId === instanceId)
                )
              : totalCount - 1;
          const eqLayout = computeEquipmentStackLayout(totalCount);
          const slot = eqLayout.slots[slotIdx] ?? eqLayout.slots[eqLayout.slots.length - 1];
          if (!slot) return;

          const destH = Math.max(24, (er.height - 4) * (slot.heightPct / 100));
          const destW = destH * (5 / 7.1);
          const destCx = er.left - ar.left + er.width * 0.5 + slot.offsetX;
          const destCy = er.top - ar.top + er.height * 0.5 + slot.offsetY;

          // Use exact hand card box when player just played this equipment from hand; else fallback to hand/deck zone center
          let fromBox: { left: number; top: number; width: number; height: number } | null = null;
          if (
            sourceRef?.zone === 'hand' &&
            sourceRef.player === 'player' &&
            lastHandRectRef.current &&
            (lastHandRectRef.current.cardId === cardId ||
              (instanceId && lastHandRectRef.current.instanceId === instanceId))
          ) {
            fromBox = {
              left: lastHandRectRef.current.left,
              top: lastHandRectRef.current.top,
              width: lastHandRectRef.current.width,
              height: lastHandRectRef.current.height,
            };
            lastHandRectRef.current = null;
          } else {
            const originPt = resolveZonePoint(
              sourceRef ?? { player: destSide, zone: 'hand' }
            );
            const startW = Math.max(58, destW * 1.15);
            const startH = startW * (7.1 / 5);
            fromBox = {
              left: originPt.x - startW * 0.5,
              top: originPt.y - startH * 0.5,
              width: startW,
              height: startH,
            };
          }

          const fromCx = fromBox.left + fromBox.width * 0.5;
          const fromCy = fromBox.top + fromBox.height * 0.5;
          const durationMs = scaleMs(FEEDBACK_DURATIONS_MS.equip);
          const scaleEnd = Number((destH / Math.max(16, fromBox.height)).toFixed(3));
          const arcY = destCy < fromCy ? -28 : 22;

          setFlyingEquips((prev) => [
            ...prev.filter((fe) => (instanceId ? fe.instanceId !== instanceId : fe.id !== flightId)),
            {
              id: flightId,
              instanceId,
              cardId,
              left: fromBox.left,
              top: fromBox.top,
              width: fromBox.width,
              height: fromBox.height,
              dx: destCx - fromCx,
              dy: destCy - fromCy,
              arcY,
              scaleStart: 1,
              scaleEnd,
              durationMs,
              destZoneKey,
            },
          ]);

          const prevEqT = equipFlyTimersRef.current[flightId];
          if (prevEqT) window.clearTimeout(prevEqT);
          equipFlyTimersRef.current[flightId] = window.setTimeout(() => {
            setFlyingEquips((prev) => prev.filter((fe) => fe.id !== flightId));
            delete equipFlyTimersRef.current[flightId];
          }, durationMs + 22);

          // Subtle docking pulse on host zone right as the equipment arrives
          const prevRecT = equipReceiveTimersRef.current[destZoneKey];
          if (prevRecT) window.clearTimeout(prevRecT);
          equipReceiveTimersRef.current[destZoneKey] = window.setTimeout(() => {
            setEquipReceivingMap((prev) => ({
              ...prev,
              [destZoneKey]: (prev[destZoneKey] ?? 0) + 1,
            }));
            equipReceiveTimersRef.current[destZoneKey] = window.setTimeout(() => {
              setEquipReceivingMap((prev) => {
                if (!(destZoneKey in prev)) return prev;
                const next = { ...prev };
                delete next[destZoneKey];
                return next;
              });
              delete equipReceiveTimersRef.current[destZoneKey];
            }, scaleMs(280) + 16);
          }, Math.max(60, Math.round(durationMs * 0.72)));
        };

        const triggerSummonBoardRipple = (
          originZoneKey: string,
          originPt: Point2D,
          rarity: typeof ev.rarity,
          isHero: boolean
        ) => {
          const tier = getSummonRippleTier(rarity, isHero);
          if (tier === 'none') return;
          if (tier === 'strong' || tier === 'hero') {
            triggerZoneAnim(originZoneKey, 'anim-summon-heavy', 350);
          }

          const occupied: ZonePoint[] = [];
          (['player', 'ai'] as const).forEach((s) => {
            COLUMNS.forEach((c) => {
              if (game.players[s].monsters[c]) {
                const zk = `${s}-monster-${c}`;
                if (zk !== originZoneKey) {
                  const pt = resolveZonePoint({ player: s, zone: 'monster', col: c });
                  occupied.push({ zoneKey: zk, x: pt.x, y: pt.y });
                }
              }
              if (game.players[s].spells[c]) {
                const zk = `${s}-spell-${c}`;
                if (zk !== originZoneKey) {
                  const pt = resolveZonePoint({ player: s, zone: 'spell', col: c });
                  occupied.push({ zoneKey: zk, x: pt.x, y: pt.y });
                }
              }
            });
          });

          const plan = computeSummonRipplePlan(
            originZoneKey,
            originPt,
            occupied,
            rarity,
            isHero,
            speedFactors.durationMult
          );
          if (plan.entries.length === 0) return;

          rippleSeqRef.current += 1;
          const seq = rippleSeqRef.current;
          setRippleAnimMap((prev) => {
            const next = { ...prev };
            for (const entry of plan.entries) {
              next[entry.zoneKey] = {
                seq,
                delayMs: entry.delayMs,
                durationMs: entry.durationMs,
                liftPx: entry.liftPx,
                pushX: entry.pushX,
                pushY: entry.pushY,
                tiltDeg: entry.tiltDeg,
                scale: entry.scale,
              };
            }
            return next;
          });

          for (const entry of plan.entries) {
            const prevT = rippleTimersRef.current[entry.zoneKey];
            if (prevT) window.clearTimeout(prevT);
            rippleTimersRef.current[entry.zoneKey] = window.setTimeout(() => {
              setRippleAnimMap((prev) => {
                if (prev[entry.zoneKey]?.seq !== seq) return prev;
                const next = { ...prev };
                delete next[entry.zoneKey];
                return next;
              });
              delete rippleTimersRef.current[entry.zoneKey];
            }, entry.delayMs + entry.durationMs + 32);
          }
        };

        const triggerZoneAnim = (zoneKey: string, cls: string, baseDurationMs: number) => {
          const prevTimer = zoneAnimTimersRef.current[zoneKey];
          if (prevTimer) window.clearTimeout(prevTimer);
          const durationMs = scaleMs(baseDurationMs);
          setZoneAnimMap((prev) => ({ ...prev, [zoneKey]: { cls, durationMs } }));
          zoneAnimTimersRef.current[zoneKey] = window.setTimeout(() => {
            setZoneAnimMap((prev) => {
              if (!prev[zoneKey]) return prev;
              const next = { ...prev };
              delete next[zoneKey];
              return next;
            });
            delete zoneAnimTimersRef.current[zoneKey];
          }, durationMs + 16);
        };

        const triggerExitGhost = (
          zoneKey: string,
          cardId: number,
          eventId: string,
          exitMode: 'destroy' | 'sacrifice' = 'destroy',
          direction: 'up' | 'down' = 'down'
        ) => {
          const prevTimer = exitTimersRef.current[zoneKey];
          if (prevTimer) window.clearTimeout(prevTimer);
          const baseDur =
            exitMode === 'sacrifice'
              ? FEEDBACK_DURATIONS_MS.sacrifice
              : FEEDBACK_DURATIONS_MS.destroy;
          const durationMs = scaleMs(baseDur);
          setExitingCards((prev) => ({
            ...prev,
            [zoneKey]: { cardId, key: eventId, mode: exitMode, durationMs, direction },
          }));
          exitTimersRef.current[zoneKey] = window.setTimeout(() => {
            setExitingCards((prev) => {
              if (prev[zoneKey]?.key !== eventId) return prev;
              const next = { ...prev };
              delete next[zoneKey];
              return next;
            });
            delete exitTimersRef.current[zoneKey];
          }, durationMs + 20);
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
            FEEDBACK_DURATIONS_MS.attack
          );
        } else if (ev.eventType === 'impact') {
          triggerBoardShake('hit');
          if (ev.target?.zone === 'monster' && ev.target.col !== undefined) {
            const key = `${ev.target.player}-monster-${ev.target.col}`;
            // Surviving hit card directional recoil (distinct from fatal B&W exit)
            triggerZoneAnim(
              key,
              ev.target.player === 'ai' ? 'anim-impact-up' : 'anim-impact-down',
              FEEDBACK_DURATIONS_MS.impact
            );
          }
        } else if (ev.eventType === 'deck-shuffled') {
          const shufSide: PlayerId = ev.target?.player ?? ev.source?.player ?? 'player';
          setDeckShuffling((prev) => ({ ...prev, [shufSide]: true }));
          const prevSt = deckShuffleTimersRef.current[shufSide];
          if (prevSt !== null) window.clearTimeout(prevSt);
          deckShuffleTimersRef.current[shufSide] = window.setTimeout(() => {
            setDeckShuffling((prev) => ({ ...prev, [shufSide]: false }));
            deckShuffleTimersRef.current[shufSide] = null;
          }, scaleMs(580));
        } else if (ev.eventType === 'card-drawn' && ev.cardId) {
          const drawSide: PlayerId = ev.target?.player ?? ev.source?.player ?? 'player';
          launchFlight(
            `${ev.eventId}-draw`,
            ev.cardId,
            `${drawSide}-deck`,
            `${drawSide}-hand`,
            drawSide === 'player' ? -24 : 24,
            340,
            null,
            drawSide,
            { faceDown: drawSide === 'ai' }
          );
        } else if (ev.eventType === 'card-returned' && ev.cardId && ev.target?.zone === 'deck') {
          const retSide = ev.target.player;
          const srcKey =
            ev.source && (ev.source.zone === 'monster' || ev.source.zone === 'spell') && ev.source.col !== undefined
              ? `${ev.source.player}-${ev.source.zone}-${ev.source.col}`
              : `${ev.source?.player ?? retSide}-${ev.source?.zone ?? 'hand'}`;
          launchFlight(
            `${ev.eventId}-ret-deck`,
            ev.cardId,
            srcKey,
            `${retSide}-deck`,
            retSide === 'player' ? -18 : 18,
            340,
            null,
            retSide,
            { faceDown: retSide === 'ai' && ev.source?.zone === 'hand' }
          );
        } else if (ev.eventType === 'hero-summoned') {
          triggerBoardShake('hero');
          if (ev.target?.zone === 'monster' && ev.target.col !== undefined) {
            const originKey = `${ev.target.player}-monster-${ev.target.col}`;
            if (ev.cardId && ev.source?.zone === 'deck') {
              const m = game.players[ev.target.player].monsters[ev.target.col];
              launchFlight(`${ev.eventId}-hsum`, ev.cardId, `${ev.source.player}-deck`, originKey, -22, 340, m, ev.target.player);
            } else if (ev.cardId && ev.target.player === 'ai' && ev.source?.zone === 'hand' && lastAiHandRectRef.current) {
              const m = game.players.ai.monsters[ev.target.col];
              const rect = lastAiHandRectRef.current;
              lastAiHandRectRef.current = null;
              launchFlight(`${ev.eventId}-aisum`, ev.cardId, 'ai-hand', originKey, 16, 300, m, 'ai', { fromBoxOverride: rect });
            }
            triggerSummonBoardRipple(originKey, target, 'legendary', true);
          }
        } else if (
          ev.eventType === 'monster-summoned' &&
          ev.target?.zone === 'monster' &&
          ev.target.col !== undefined
        ) {
          const originKey = `${ev.target.player}-monster-${ev.target.col}`;
          if (ev.cardId && ev.source?.zone === 'deck') {
            const m = game.players[ev.target.player].monsters[ev.target.col];
            launchFlight(`${ev.eventId}-dsum`, ev.cardId, `${ev.source.player}-deck`, originKey, -18, 320, m, ev.target.player);
          } else if (ev.cardId && ev.target.player === 'ai' && ev.source?.zone === 'hand' && lastAiHandRectRef.current) {
            const m = game.players.ai.monsters[ev.target.col];
            const rect = lastAiHandRectRef.current;
            lastAiHandRectRef.current = null;
            launchFlight(`${ev.eventId}-aisum`, ev.cardId, 'ai-hand', originKey, 14, 280, m, 'ai', { fromBoxOverride: rect });
          }
          triggerSummonBoardRipple(originKey, target, ev.rarity, false);
        } else if (
          ev.eventType === 'monster-destroyed' &&
          ev.target?.zone === 'monster' &&
          ev.target.col !== undefined
        ) {
          triggerBoardShake('hit');
          const deadSide = ev.target.player;
          const deadCol = ev.target.col;
          const deadKey = `${deadSide}-monster-${deadCol}`;
          if (ev.cardId && !triggeredFatalZones.has(deadKey)) {
            triggeredFatalZones.add(deadKey);
            triggerExitGhost(
              deadKey,
              ev.cardId,
              ev.eventId,
              'destroy',
              deadSide === 'ai' ? 'up' : 'down'
            );
          }
          const oppSide: PlayerId = deadSide === 'player' ? 'ai' : 'player';
          if (game.players[oppSide].monsters[deadCol]) {
            triggerZoneAnim(
              `${oppSide}-monster-${deadCol}`,
              oppSide === 'player' ? 'anim-victory-up' : 'anim-victory-down',
              400
            );
          }
        } else if (
          ev.eventType === 'monster-sacrificed' &&
          ev.target?.zone === 'monster' &&
          ev.target.col !== undefined &&
          ev.cardId
        ) {
          triggerExitGhost(
            `${ev.target.player}-monster-${ev.target.col}`,
            ev.cardId,
            ev.eventId,
            'sacrifice',
            'up'
          );
        } else if (ev.eventType === 'combat-tie') {
          triggerBoardShake('hit');
          // B1 fix: engine emits one combat-tie per destroyed combatant with ev.target (ev.source is undefined)
          const tieRef = ev.target ?? ev.source;
          if (tieRef?.zone === 'monster' && tieRef.col !== undefined && ev.cardId) {
            const deadKey = `${tieRef.player}-monster-${tieRef.col}`;
            if (!triggeredFatalZones.has(deadKey)) {
              triggeredFatalZones.add(deadKey);
              triggerExitGhost(
                deadKey,
                ev.cardId,
                ev.eventId,
                'destroy',
                tieRef.player === 'ai' ? 'up' : 'down'
              );
            }
          }
        } else if (
          ev.eventType === 'equipment-attached' &&
          ev.target?.zone === 'monster' &&
          ev.target.col !== undefined &&
          ev.cardId
        ) {
          const destSide = ev.target.player;
          const destCol = ev.target.col;
          const host = game.players[destSide].monsters[destCol];
          const matchedEq =
            (ev.source?.instanceId
              ? host?.attachedEquipment.find((e) => e.instanceId === ev.source?.instanceId)
              : undefined) ??
            host?.attachedEquipment
              .slice()
              .reverse()
              .find((e) => e.cardId === ev.cardId);
          launchEquipmentFlight(
            `${ev.eventId}-eq`,
            ev.cardId,
            matchedEq?.instanceId ?? ev.source?.instanceId,
            ev.source,
            destSide,
            destCol
          );
        } else if (
          ev.eventType === 'monster-moved' &&
          ev.source?.zone === 'monster' &&
          ev.target?.zone === 'monster' &&
          ev.source.col !== undefined &&
          ev.target.col !== undefined &&
          ev.cardId
        ) {
          const fromKey = `${ev.source.player}-monster-${ev.source.col}`;
          const toKey = `${ev.target.player}-monster-${ev.target.col}`;
          const destMonster = game.players[ev.target.player].monsters[ev.target.col];
          launchFlight(
            `${ev.eventId}-move`,
            ev.cardId,
            fromKey,
            toKey,
            ev.target.player === 'player' ? -10 : 10,
            FEEDBACK_DURATIONS_MS.move,
            destMonster,
            ev.target.player
          );
        } else if (
          ev.eventType === 'monsters-swapped' &&
          ev.source?.zone === 'monster' &&
          ev.target?.zone === 'monster' &&
          ev.source.col !== undefined &&
          ev.target.col !== undefined
        ) {
          const side = ev.source.player;
          const colA = ev.source.col;
          const colB = ev.target.col;
          const keyA = `${side}-monster-${colA}`;
          const keyB = `${side}-monster-${colB}`;
          const nowAtB = game.players[side].monsters[colB];
          const nowAtA = game.players[side].monsters[colA];
          if (nowAtB) {
            launchFlight(
              `${ev.eventId}-sw-a`,
              nowAtB.cardId,
              keyA,
              keyB,
              -24,
              FEEDBACK_DURATIONS_MS.swap,
              nowAtB,
              side
            );
          }
          if (nowAtA) {
            launchFlight(
              `${ev.eventId}-sw-b`,
              nowAtA.cardId,
              keyB,
              keyA,
              24,
              FEEDBACK_DURATIONS_MS.swap,
              nowAtA,
              side
            );
          }
        }
      }

      // Event-driven duelist dialogue line (§13 — strictly from resolved engine VisualEvents)
      const dlg = buildDialogueFromVisualEvent(ev, {
        turn: game.turnNumber,
        playerName: game.players.player.name,
        opponentName: game.players.ai.name,
      });
      if (dlg) {
        setDialogueHistory((prev) => [dlg, ...prev].slice(0, 60));
        const sp = dlg.speaker;
        const prevTimer = bubbleTimersRef.current[sp];
        if (prevTimer !== null) window.clearTimeout(prevTimer);
        setActiveBubbles((prev) => ({ ...prev, [sp]: dlg }));
        bubbleTimersRef.current[sp] = window.setTimeout(() => {
          setActiveBubbles((prev) => (prev[sp]?.id === dlg.id ? { ...prev, [sp]: null } : prev));
        }, scaleMs(3200));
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

    if (incomingActivations.length > 0) {
      setActivationQueue((q) => enqueueActivations(q, incomingActivations));
    }
  }, [game.visualEvents, game.turnNumber, game.players, resolveZonePoint, reducedMotion, speedFactors.durationMult]);

  // Cleanup any pending animation / exit / flight / ripple / equip / shake / banner / dialogue / click timers on unmount
  useEffect(() => {
    const timers = zoneAnimTimersRef.current;
    const exits = exitTimersRef.current;
    const flights = flyTimersRef.current;
    const ripples = rippleTimersRef.current;
    const eqFlights = equipFlyTimersRef.current;
    const eqReceives = equipReceiveTimersRef.current;
    const bubbles = bubbleTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => window.clearTimeout(t));
      Object.values(exits).forEach((t) => window.clearTimeout(t));
      Object.values(flights).forEach((t) => window.clearTimeout(t));
      Object.values(ripples).forEach((t) => window.clearTimeout(t));
      Object.values(eqFlights).forEach((t) => window.clearTimeout(t));
      Object.values(eqReceives).forEach((t) => window.clearTimeout(t));
      if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
      if (phaseBannerTimerRef.current !== null) window.clearTimeout(phaseBannerTimerRef.current);
      if (bubbles.player !== null) window.clearTimeout(bubbles.player);
      if (bubbles.ai !== null) window.clearTimeout(bubbles.ai);
      if (deckShuffleTimersRef.current.player !== null) window.clearTimeout(deckShuffleTimersRef.current.player);
      if (deckShuffleTimersRef.current.ai !== null) window.clearTimeout(deckShuffleTimersRef.current.ai);
      if (pvReactionTimersRef.current.player !== null) window.clearTimeout(pvReactionTimersRef.current.player);
      if (pvReactionTimersRef.current.ai !== null) window.clearTimeout(pvReactionTimersRef.current.ai);
      pvDeltaTimersRef.current.forEach((t) => window.clearTimeout(t));
      introTimersRef.current.forEach((t) => window.clearTimeout(t));
      introRafsRef.current.forEach((r) => window.cancelAnimationFrame(r));
      if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current);
    };
  }, []);

  // StrictMode-safe action dispatcher (blocked unconditionally while transition or battle intro is active)
  const runAction = useCallback(
    (action: GameAction): boolean => {
      if (globalTransitionActiveRef.current || introPhaseRef.current !== 'ready') {
        return false;
      }
      if (isTutorial) {
        const tutCheck = evaluateTutorialPlayerAction(gameRef.current, action, tutorialStepIndex);
        if (!tutCheck.allowed) {
          const hintMsg = tutCheck.hint ?? 'Siga o passo atual do tutorial.';
          setTutorialHint(hintMsg);
          showNotice(hintMsg);
          return false;
        }
      }
      const res = dispatchAction(gameRef.current, action);
      if (res.error) {
        showNotice(res.error);
        return false;
      }
      setTutorialHint(null);
      gameRef.current = res.state;
      setGame(res.state);
      setMode({ kind: 'idle' });
      // Clear selectedHandId after executing an action, while keeping valid selectedFieldCol reconciled
      setSelection((prev) =>
        reconcileDuelSelection(
          { ...prev, selectedHandId: null },
          (col) => Boolean(res.state.players.player.monsters[col]),
          (id) => res.state.players.player.hand.some((h) => h.instanceId === id)
        )
      );
      setHoveredPreview(null);
      return true;
    },
    [showNotice, isTutorial, tutorialStepIndex]
  );

  // Keyboard shortcuts: Esc cancels targeting/selection or toggles pause; P toggles pause; M toggles mute
  useEffect(() => {
    if (!isIntroReady) return;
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
        if (dragStateRef.current || dragCandidateRef.current) {
          dragCandidateRef.current = null;
          setDragState(null);
        } else if (modalInspectCard) {
          setModalInspectCard(null);
        } else if (discardTab) {
          setDiscardTab(null);
        } else if (showRules) {
          setShowRules(false);
        } else if (showRail) {
          setShowRail(false);
        } else if (mode.kind !== 'idle') {
          setMode({ kind: 'idle' });
        } else if (selectedFieldCol !== null || selectedHandId !== null) {
          setSelection(createInitialDuelSelection());
        } else if (!game.outcome) {
          setShowPause((s) => !s);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isIntroReady, game.outcome, mode.kind, selectedFieldCol, selectedHandId, modalInspectCard, discardTab, showRules, showRail, onToggleAudio]);

  // Automated deterministic AI step loop (STRICTLY blocked during transition & intro; includes §8.2 face-down card telegraph)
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
    if (!isAiTurnOrPrompt || showPause || globalTransitionActive || introPhase !== 'ready') {
      setAiTelegraph(null);
      return;
    }
    let commitTimer: number | null = null;
    const thinkDelay = Math.max(150, Math.round(340 * speedFactors.durationMult));
    const thinkTimer = window.setTimeout(() => {
      if (globalTransitionActiveRef.current || introPhaseRef.current !== 'ready') return;
      const current = gameRef.current;
      if (current.outcome) return;
      const aiAction = isTutorial
        ? decideTutorialOpponentAction(current)
        : decideAiAction(current, 'ai');
      if (!aiAction) return;

      const commit = () => {
        setAiTelegraph(null);
        if (globalTransitionActiveRef.current || introPhaseRef.current !== 'ready') return;
        const latest = gameRef.current;
        if (latest.outcome) return;
        const res = dispatchAction(latest, aiAction);
        if (!res.error) {
          gameRef.current = res.state;
          setGame(res.state);
        }
      };

      if (
        (aiAction.type === 'NORMAL_SUMMON' ||
          aiAction.type === 'ACTIVATE_SPELL' ||
          aiAction.type === 'ACTIVATE_RESPONSE') &&
        aiAction.handInstanceId
      ) {
        // Highlight & elevate chosen FACE-DOWN CardBack before dispatch (NEVER leaks hidden card info)
        setAiTelegraph({ handInstanceId: aiAction.handInstanceId, kind: 'hand' });
        const telegraphMs = reducedMotion
          ? 110
          : Math.max(220, Math.round(420 * speedFactors.durationMult));
        commitTimer = window.setTimeout(() => {
          const arenaEl = arenaRef.current;
          const cardEl = aiHandCardRefs.current[aiAction.handInstanceId];
          if (arenaEl && cardEl) {
            const ar = arenaEl.getBoundingClientRect();
            const cr = cardEl.getBoundingClientRect();
            lastAiHandRectRef.current = {
              left: cr.left - ar.left,
              top: cr.top - ar.top,
              width: cr.width,
              height: cr.height,
            };
          }
          commit();
        }, telegraphMs);
      } else if (
        aiAction.type === 'DECLARE_ATTACK' ||
        aiAction.type === 'VOLUNTARY_MOVE' ||
        aiAction.type === 'VOLUNTARY_SACRIFICE' ||
        aiAction.type === 'USE_MONSTER_ABILITY'
      ) {
        const col = aiAction.type === 'VOLUNTARY_MOVE' ? aiAction.fromCol : aiAction.col;
        setAiTelegraph({ col, kind: 'board' });
        const beatMs = reducedMotion ? 80 : Math.max(140, Math.round(240 * speedFactors.durationMult));
        commitTimer = window.setTimeout(commit, beatMs);
      } else {
        commit();
      }
    }, thinkDelay);

    return () => {
      window.clearTimeout(thinkTimer);
      if (commitTimer !== null) window.clearTimeout(commitTimer);
      setAiTelegraph(null);
    };
  }, [isAiTurnOrPrompt, showPause, globalTransitionActive, introPhase, reducedMotion, speedFactors.durationMult, game, isTutorial]);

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
        showNotice('Não há Zona de Invocação vazia e desbloqueada.');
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

  // Single shared legal-zone evaluator used by BOTH click targeting AND drag-and-drop (§8)
  const isZoneLegalForCard = useCallback(
    (
      state: GameState,
      cardId: number,
      side: PlayerId,
      zone: 'monster' | 'spell',
      col: ColumnIndex,
      step: 1 | 2 = 1,
      firstCol?: ColumnIndex
    ): boolean => {
      const p = state.players.player;
      const o = state.players.ai;
      const card = getCard(cardId);
      if (card.category === 'monster') {
        return (
          side === 'player' &&
          zone === 'monster' &&
          p.monsters[col] === null &&
          !isColumnLockedForSummon(state, 'player', col)
        );
      }
      if (PERMANENT_SPELLS.has(cardId)) {
        return (
          side === 'player' &&
          zone === 'spell' &&
          p.spells[col] === null &&
          !isSpellZoneLocked(state, 'player', col)
        );
      }
      if (EQUIPMENT_SPELLS.has(cardId)) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = p.monsters[col];
        if (!m) return false;
        return cardId === 7 || cardId === 117 ? !hasNormalAtkModifier(m) : true;
      }
      if (cardId === 126) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = p.monsters[col];
        return Boolean(m && !hasNormalAtkModifier(m));
      }
      if (cardId === 75) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = p.monsters[col];
        const d = m ? getCard(m.cardId) : null;
        return Boolean(
          m &&
            d &&
            d.archetype === 'miriades' &&
            d.transformTargetCardId !== undefined &&
            isTransformConditionMet(state, 'player', m) &&
            findTransformCandidates(state, 'player', d.transformTargetCardId).length > 0
        );
      }
      if (cardId === 89) {
        return (
          side === 'player' &&
          zone === 'monster' &&
          (p.companhiaLeftColsThisTurn ?? []).includes(col) &&
          p.monsters[col] === null &&
          !isColumnLockedForSummon(state, 'player', col)
        );
      }
      if (cardId === 112) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = p.monsters[col];
        return Boolean(m && hasNegativeAtkModifier(m));
      }
      if (cardId === 10) {
        if (side !== 'ai') return false;
        if (zone === 'spell') return Boolean(o.spells[col]);
        return Boolean(o.monsters[col]?.attachedEquipment.length);
      }
      if (cardId === 12) return side === 'ai' && zone === 'monster' && Boolean(o.monsters[col] && hasNormalAtkModifier(o.monsters[col]!));
      if (cardId === 21) return side === 'ai' && zone === 'monster' && Boolean(o.monsters[col] && !hasNormalAtkModifier(o.monsters[col]!));
      if (cardId === 33) {
        return (['player', 'ai'] as PlayerId[]).some((s) => {
          const m = state.players[s].monsters[col];
          return Boolean(m && getCurrentAtk(m) <= 3 && !hasNormalAtkModifier(m));
        });
      }
      if (cardId === 36) {
        if (side !== 'ai' || zone !== 'monster') return false;
        const m = o.monsters[col];
        return Boolean(
          m &&
            (getCard(m.cardId).baseAtk ?? 99) <= 4 &&
            (hasPositiveAtkModifier(m) || m.atkModifiers.some((cm) => cm.scope === 'combat' && cm.value > 0))
        );
      }
      if (cardId === 142) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = p.monsters[col];
        if (!m) return false;
        const d = getCard(m.cardId);
        return d.archetype === 'miriades' && (d.baseAtk ?? 99) <= 3;
      }
      if (cardId === 144) {
        if (side !== 'player') return false;
        if (step === 1) {
          if (zone !== 'spell') return false;
          const sp = p.spells[col];
          if (!sp || !isTreeSpell(sp.cardId) || getCounterCount(sp, 'growth') < 2) return false;
          return COLUMNS.some(
            (ac) =>
              (ac === col || isAdjacent(col, ac)) &&
              p.monsters[ac] !== null &&
              getCard(p.monsters[ac]!.cardId).archetype === 'seiva'
          );
        }
        if (zone !== 'monster' || firstCol === undefined) return false;
        const m = p.monsters[col];
        return Boolean(m && getCard(m.cardId).archetype === 'seiva' && (col === firstCol || isAdjacent(col, firstCol)));
      }
      if (cardId === 63) return side === 'ai' && zone === 'monster' && Boolean(o.monsters[col] && getCurrentAtk(o.monsters[col]!) >= 6);
      if (cardId === 51) {
        if (side !== 'player' || zone !== 'monster') return false;
        const m = p.monsters[col];
        return Boolean(m && getMonsterClass(getCard(m.cardId)) === 'Monstro' && !hasNormalAtkModifier(m));
      }
      if (cardId === 53) return zone === 'monster' && Boolean(state.players[side].monsters[col] && hasNormalAtkModifier(state.players[side].monsters[col]!));
      if (cardId === 24) return columnHasAnyPermanent(state, col);
      if (cardId === 19) {
        if (side !== 'ai' || zone !== 'monster') return false;
        if (step === 1) {
          const m = o.monsters[col];
          return Boolean(m && !isProtectedFromEnemyMove(state, 'ai', m));
        }
        return o.monsters[col] === null;
      }
      if (cardId === 23) {
        if (side !== 'player' || zone !== 'monster') return false;
        if (step === 1) return Boolean(p.monsters[col]);
        return Boolean(p.monsters[col]) && col !== firstCol;
      }
      if (cardId === 52) {
        if (side !== 'player' || zone !== 'monster') return false;
        if (step === 1) return Boolean(p.monsters[col]);
        return p.monsters[col] === null;
      }
      return false;
    },
    []
  );

  const isZoneLegalForDraggedResponse = useCallback(
    (instanceId: string, side: PlayerId, zone: 'monster' | 'spell', col: ColumnIndex): boolean => {
      if (zone !== 'monster') return false;
      const item = legalResponses.find((r) => r.instance.instanceId === instanceId);
      if (!item) return false;
      if (item.destCols && item.destCols.length > 0) {
        return side === 'ai' && item.destCols.includes(col);
      }
      if (item.swapCols && item.swapCols.length > 0) {
        return side === 'player' && item.swapCols.includes(col);
      }
      return false;
    },
    [legalResponses]
  );

  const dragRequiresGlobalDrop = useCallback((state: GameState, cardId: number, isResponse: boolean): boolean => {
    if (isResponse) return true;
    if (NO_TARGET_SPELLS.has(cardId)) return true;
    if (cardId === 10 && getAllPermanentTargets(state, 'ai').length === 0) return true;
    return false;
  }, []);

  // Global Pointer Events handlers for hand card drag-and-drop (§8 — all playable cards + responses)
  useEffect(() => {
    const parseZoneFromPoint = (
      x: number,
      y: number
    ): {
      zone: { side: PlayerId; zone: 'monster' | 'spell'; col: ColumnIndex } | null;
      inGlobal: boolean;
    } => {
      const els = document.elementsFromPoint(x, y);
      let foundZone: { side: PlayerId; zone: 'monster' | 'spell'; col: ColumnIndex } | null = null;
      let inGlobal = false;
      for (const el of els) {
        if (!foundZone) {
          const zk = el.getAttribute('data-zone-key');
          if (zk) {
            const parts = zk.split('-');
            if (parts.length === 3) {
              const side = parts[0] as PlayerId;
              const zone = parts[1] as 'monster' | 'spell';
              const col = Number(parts[2]) as ColumnIndex;
              if ((side === 'player' || side === 'ai') && (zone === 'monster' || zone === 'spell') && col >= 0 && col <= 3) {
                foundZone = { side, zone, col };
              }
            }
          }
        }
        if (el.getAttribute('data-global-drop') === 'true') {
          inGlobal = true;
        }
      }
      return { zone: foundZone, inGlobal };
    };

    const armSuppressClick = () => {
      suppressClickRef.current = true;
      if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current);
      suppressClickTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 140);
    };

    const onPointerMove = (e: PointerEvent) => {
      const cand = dragCandidateRef.current;
      if (!cand) return;
      if (e.pointerId !== cand.pointerId) return;

      const active = dragStateRef.current;
      if (!active) {
        const dist = Math.hypot(e.clientX - cand.startX, e.clientY - cand.startY);
        if (dist < DRAG_THRESHOLD_PX) return;
        setHoveredPreview(null);
        setMode({ kind: 'idle' });
      }

      const hit = parseZoneFromPoint(e.clientX, e.clientY);
      const curGame = gameRef.current;
      const legalOverZone =
        hit.zone &&
        (cand.isResponse
          ? isZoneLegalForDraggedResponse(cand.instanceId, hit.zone.side, hit.zone.zone, hit.zone.col)
          : isZoneLegalForCard(curGame, cand.cardId, hit.zone.side, hit.zone.zone, hit.zone.col))
          ? hit.zone
          : null;
      const legalOverGlobal =
        hit.inGlobal && dragRequiresGlobalDrop(curGame, cand.cardId, cand.isResponse);

      setDragState({
        instanceId: cand.instanceId,
        cardId: cand.cardId,
        x: e.clientX,
        y: e.clientY,
        isResponse: cand.isResponse,
        overZone: legalOverZone,
        overGlobal: legalOverGlobal,
      });
    };

    const finishDrag = (e: PointerEvent, cancelled: boolean) => {
      const cand = dragCandidateRef.current;
      if (!cand || e.pointerId !== cand.pointerId) return;
      dragCandidateRef.current = null;
      const active = dragStateRef.current;
      if (!active) return;

      setDragState(null);
      armSuppressClick();
      if (cancelled) return;

      const curGame = gameRef.current;
      const hit = parseZoneFromPoint(e.clientX, e.clientY);

      if (cand.isResponse) {
        const respItem = legalResponses.find((r) => r.instance.instanceId === cand.instanceId);
        if (!respItem) return;
        const zoneHit =
          hit.zone && isZoneLegalForDraggedResponse(cand.instanceId, hit.zone.side, hit.zone.zone, hit.zone.col)
            ? hit.zone
            : null;
        if (zoneHit || hit.inGlobal) {
          const chosenDest =
            zoneHit && respItem.destCols?.includes(zoneHit.col)
              ? zoneHit.col
              : respDestCol ?? respItem.destCols?.[0];
          const chosenSwap =
            zoneHit && respItem.swapCols?.includes(zoneHit.col)
              ? zoneHit.col
              : respSwapCol ?? respItem.swapCols?.[0];
          runAction({
            type: 'ACTIVATE_RESPONSE',
            player: 'player',
            handInstanceId: cand.instanceId,
            chosenDestCol: chosenDest,
            chosenSwapCol: chosenSwap,
          });
          setRespDestCol(undefined);
          setRespSwapCol(undefined);
        }
        return;
      }

      const card = getCard(cand.cardId);
      if (card.category === 'monster') {
        if (
          hit.zone &&
          isZoneLegalForCard(curGame, cand.cardId, hit.zone.side, hit.zone.zone, hit.zone.col)
        ) {
          runAction({
            type: 'NORMAL_SUMMON',
            player: 'player',
            handInstanceId: cand.instanceId,
            col: hit.zone.col,
          });
        }
        return;
      }

      if (card.category === 'spell') {
        if (dragRequiresGlobalDrop(curGame, cand.cardId, false) && hit.inGlobal) {
          runAction({
            type: 'ACTIVATE_SPELL',
            player: 'player',
            handInstanceId: cand.instanceId,
          });
          return;
        }
        if (
          hit.zone &&
          isZoneLegalForCard(curGame, cand.cardId, hit.zone.side, hit.zone.zone, hit.zone.col)
        ) {
          const cid = cand.cardId;
          // 2-step spells seamlessly transition to step 2 after dragging onto the 1st valid target
          if (cid === 19 || cid === 23 || cid === 52 || cid === 144) {
            setMode({
              kind: 'spell_target',
              handInstanceId: cand.instanceId,
              cardId: cid,
              step: 2,
              firstCol: hit.zone.col,
            });
            return;
          }
          const payload: SpellTargetPayload = { col: hit.zone.col };
          if (cid === 53) {
            payload.targetPlayer = hit.zone.side;
          } else if (
            cid === 10 &&
            hit.zone.zone === 'monster' &&
            curGame.players.ai.monsters[hit.zone.col]?.attachedEquipment[0]
          ) {
            payload.equipmentInstanceId =
              curGame.players.ai.monsters[hit.zone.col]!.attachedEquipment[0].instanceId;
          }
          runAction({
            type: 'ACTIVATE_SPELL',
            player: 'player',
            handInstanceId: cand.instanceId,
            target: payload,
          });
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => finishDrag(e, false);
    const onPointerCancel = (e: PointerEvent) => finishDrag(e, true);

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, [
    isZoneLegalForCard,
    isZoneLegalForDraggedResponse,
    dragRequiresGlobalDrop,
    legalResponses,
    respDestCol,
    respSwapCol,
    runAction,
  ]);

  // Determine whether a specific zone is a highlighted legal target for current mode OR active drag
  const isZoneLegalTarget = (side: PlayerId, zone: 'monster' | 'spell', col: ColumnIndex): boolean => {
    if (dragState) {
      if (dragState.isResponse) {
        return isZoneLegalForDraggedResponse(dragState.instanceId, side, zone, col);
      }
      return isZoneLegalForCard(game, dragState.cardId, side, zone, col, 1);
    }
    if (mode.kind === 'summon') {
      return isZoneLegalForCard(game, mode.cardId, side, zone, col, 1);
    }
    if (mode.kind === 'move_pick_from') {
      const m = player.monsters[col];
      if (side !== 'player' || zone !== 'monster' || !m || m.cannotVoluntaryMoveThisTurn) return false;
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
      return isZoneLegalForCard(game, mode.cardId, side, zone, col, mode.step, mode.firstCol);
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
      if ((cid === 19 || cid === 23 || cid === 52 || cid === 144) && mode.step === 1) {
        setMode({ ...mode, step: 2, firstCol: col });
        return;
      }

      const payload: SpellTargetPayload = { col };
      if (cid === 19 || cid === 52) {
        payload.col = mode.firstCol;
        payload.destCol = col;
      } else if (cid === 23 || cid === 144) {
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

    // Default behavior when idle: inspect occupied zone card AND bind allied monster column (§9)
    if (zone === 'monster') {
      const m = game.players[side].monsters[col];
      if (m) {
        const atk = getCurrentAtk(m, game);
        setInspected({
          card: getCard(m.cardId),
          side,
          monster: m,
          combatAtk: getCombatAtk(game, side, m, { isAttacker: false }),
          fieldCounters: getCounterGroups(m),
        });
        if (side === 'player') {
          setSelection((prev) => selectAlliedFieldColumn(prev, col, { cardId: m.cardId, atk }));
        }
      }
    } else {
      const sp = game.players[side].spells[col];
      if (sp) {
        setInspected({ card: getCard(sp.cardId), side, fieldCounters: getCounterGroups(sp) });
      }
    }
  };

  // Contextual instruction prompt for active targeting mode
  const modePromptText = useMemo(() => {
    switch (mode.kind) {
      case 'summon':
        return `Escolha uma Zona de Invocação vazia para invocar ${getCard(mode.cardId).name}.`;
      case 'move_pick_from':
        return 'Mover voluntário: clique na Invocação aliada que deseja Mover (destrói Equipamentos e limpa modificadores).';
      case 'move_pick_to':
        return `Escolha a coluna vazia adjacente à ${colLabel(mode.fromCol)}.`;
      case 'sacrifice_pick':
        return 'Sacrifício voluntário: clique em uma Invocação aliada Apta para enviar ao descarte e comprar 1 carta.';
      case 'fox_swap_pick': {
        const srcMonster = player.monsters[mode.fromCol];
        const srcName = srcMonster ? getCard(srcMonster.cardId).name : 'Habilidade';
        return `${srcName}: escolha uma Invocação aliada adjacente à ${colLabel(mode.fromCol)} para Reposicionar.`;
      }
      case 'spell_target': {
        const name = getCard(mode.cardId).name;
        if (PERMANENT_SPELLS.has(mode.cardId)) return `${name}: escolha uma Zona de Magia vazia.`;
        if (EQUIPMENT_SPELLS.has(mode.cardId)) return `${name}: clique na Invocação aliada para Equipar.`;
        if (mode.cardId === 126) return `${name}: clique na Invocação aliada para conceder +2 ATK até o fim do turno.`;
        if (mode.cardId === 75) return `${name}: clique na Invocação Miríades pronta para Transformar.`;
        if (mode.cardId === 89) return `${name}: escolha a coluna vazia onde uma aliada saiu neste turno.`;
        if (mode.cardId === 112) return `${name}: clique na Invocação aliada com penalidade de ATK.`;
        if (mode.cardId === 10) return `${name}: clique em uma Magia Permanente ou Equipamento inimigo.`;
        if (mode.cardId === 24) return `${name}: clique em qualquer coluna com permanente ou Equipamento (destrói em ambos os lados).`;
        if (mode.cardId === 19) return mode.step === 1 ? `${name}: escolha a Invocação inimiga para Mover.` : `${name}: escolha a coluna inimiga vazia de destino.`;
        if (mode.cardId === 23) return mode.step === 1 ? `${name}: escolha a 1.ª Invocação aliada.` : `${name}: escolha a 2.ª Invocação aliada para Reposicionar.`;
        if (mode.cardId === 52) return mode.step === 1 ? `${name}: escolha a Invocação aliada para Mover.` : `${name}: escolha a coluna aliada vazia de destino.`;
        if (mode.cardId === 33) return `${name}: escolha 1 coluna com Invocação de ATK atual ≤ 3 (-1 ATK até o fim do turno).`;
        if (mode.cardId === 142) return `${name}: clique em uma Invocação Miríades aliada com ATK base ≤ 3 (+2 ATK no próximo combate).`;
        if (mode.cardId === 144) return mode.step === 1 ? `${name}: escolha uma Árvore Permanente aliada com 2+ marcadores de Crescimento.` : `${name}: escolha a Invocação da Seiva na mesma coluna ou adjacente (+2 ATK no próximo combate).`;
        return `${name}: clique no alvo destacado em campo.`;
      }
      default:
        return null;
    }
  }, [mode, player.monsters]);

  const activeSide = resolveActiveSide(game);
  const labelsVisible =
    introPhase === 'revealing_zone_labels' ||
    introPhase === 'duelist_versus' ||
    introPhase === 'ready';

  const selectedFieldMonster =
    selectedFieldCol !== null ? player.monsters[selectedFieldCol] : null;
  const selectedFieldCard = selectedFieldMonster ? getCard(selectedFieldMonster.cardId) : null;
  const selectedFieldCanMove =
    selectedFieldCol !== null &&
    Boolean(selectedFieldMonster) &&
    !selectedFieldMonster?.cannotVoluntaryMoveThisTurn &&
    isPlayerActionPhase &&
    !player.bonusActionUsed &&
    canControllerMoveAllies(game, 'player') &&
    COLUMNS.some((d) => isAdjacent(selectedFieldCol, d) && player.monsters[d] === null);
  const selectedFieldCanSacrifice =
    selectedFieldCol !== null &&
    Boolean(selectedFieldMonster?.isReady) &&
    isPlayerActionPhase &&
    !player.bonusActionUsed;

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
      (monster?.cardId === 46 || monster?.cardId === 108) &&
      !monster.usedOncePerTurn &&
      COLUMNS.some((d) => isAdjacent(col, d) && player.monsters[d] !== null);

    const card = monster ? getCard(monster.cardId) : null;
    const currentAtk = monster ? getCurrentAtk(monster) : null;
    const combatAtk = monster ? getCombatAtk(game, side, monster, { isAttacker: false }) : null;
    const protectedMove = monster ? isProtectedFromEnemyMove(game, side, monster) : false;

    const zoneKey = `${side}-monster-${col}`;
    const isSelectedField = side === 'player' && selectedFieldCol === col && Boolean(monster);
    const isDragHover =
      dragState?.overZone?.side === side &&
      dragState?.overZone?.zone === 'monster' &&
      dragState?.overZone?.col === col;
    const activeAnim = zoneAnimMap[zoneKey];
    const activeRipple = rippleAnimMap[zoneKey];
    const isEquipReceiving = Boolean(equipReceivingMap[zoneKey]);
    const exitGhost = !monster ? exitingCards[zoneKey] : undefined;
    const isHiddenByFlight = flyingCards.some((f) => f.destZoneKey === zoneKey);
    const eqLayout = monster ? computeEquipmentStackLayout(monster.attachedEquipment.length) : null;
    const isReadyAllyTurn =
      side === 'player' &&
      !game.outcome &&
      game.activePlayer === 'player' &&
      Boolean(monster?.isReady && !monster.hasAttackedThisTurn);
    const isReadyFloat = isReadyAllyTurn && !activeAnim && !isHiddenByFlight && !reducedMotion;
    const isCombatReadyHighlight = isReadyAllyTurn && game.phase === 'combat' && !activeAnim;
    const isDismantleTarget = mode.kind === 'spell_target' && mode.cardId === 10 && side === 'ai';

    // Discreet tactical hint on adjacent columns eligible for Mover or Trocar Posição when an allied monster is selected
    const isAdjacentToSelected =
      side === 'player' &&
      selectedFieldCol !== null &&
      isPlayerActionPhase &&
      mode.kind === 'idle' &&
      !legal &&
      !isDragHover &&
      isAdjacent(selectedFieldCol, col);
    const adjacentHint: 'move' | 'swap' | null = isAdjacentToSelected
      ? !monster && selectedFieldCanMove
        ? 'move'
        : monster &&
          selectedFieldMonster &&
          (selectedFieldMonster.cardId === 46 || selectedFieldMonster.cardId === 108) &&
          !selectedFieldMonster.usedOncePerTurn
        ? 'swap'
        : null
      : null;

    const rowKey = side === 'ai' ? 'ai_monster' : 'player_monster';
    const assemblyMeta = getZoneAssemblySlotMeta(rowKey, col);
    const zoneSeated = introPhase === 'ready' || introPhase === 'revealing_zone_labels' || introPhase === 'duelist_versus' || zonesEntered;
    const isAiTelegraphedZone = side === 'ai' && aiTelegraph?.kind === 'board' && aiTelegraph.col === col;

    const selectedZoneAccent =
      isSelectedField && card ? ARCHETYPE_META[card.archetype].light : undefined;

    return (
      <div
        key={zoneKey}
        ref={(el) => {
          zoneRefs.current[zoneKey] = el;
        }}
        data-zone-key={zoneKey}
        data-testid={`zone-${zoneKey}`}
        data-assembly-step={assemblyMeta.stepIndex}
        data-selected-field={isSelectedField ? 'true' : undefined}
        data-adjacent-hint={adjacentHint ?? undefined}
        data-equip-receiving={isEquipReceiving ? 'true' : undefined}
        style={
          {
            '--zone-enter-x': `${assemblyMeta.offsetX}px`,
            transitionDelay:
              introPhase === 'assembling_board' && zonesEntered && !reducedMotion
                ? `${assemblyMeta.delayMs}ms`
                : '0ms',
            ...(selectedZoneAccent && !isDragHover && !legal
              ? { borderColor: `${selectedZoneAccent}99` }
              : {}),
          } as React.CSSProperties
        }
        onMouseEnter={(e) => {
          if (!isIntroReady || dragStateRef.current || !monster || !card) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHoveredPreview({
            source: 'field-monster',
            side,
            col,
            instanceId: monster.instanceId,
            anchorRect: {
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            },
          });
        }}
        onMouseLeave={() => {
          setHoveredPreview((cur) =>
            cur &&
            (cur.source === 'field-monster' || cur.source === 'field-equipment') &&
            cur.side === side &&
            cur.col === col
              ? null
              : cur
          );
        }}
        onClick={() => {
          if (adjacentHint === 'move' && selectedFieldCol !== null) {
            runAction({
              type: 'VOLUNTARY_MOVE',
              player: 'player',
              fromCol: selectedFieldCol,
              toCol: col,
            });
            return;
          }
          handleZoneClick(side, 'monster', col);
        }}
        onDoubleClick={() => {
          if (card && monster) {
            setSelectedEquipmentId(null);
            setModalInspectCard({
              card,
              owner: side,
              monster,
              combatAtk,
              fieldCounters: getCounterGroups(monster),
            });
          }
        }}
        className={`arena-zone-slot ${
          zoneSeated ? 'is-zone-seated' : 'is-zone-hidden'
        } relative flex items-center justify-center rounded-[5px] border transition-colors min-h-0 h-full overflow-visible ${
          isDragHover
            ? 'border-[#FCE0A8] bg-[#3B2B17]/88 ring-2 ring-[#FCE0A8] scale-[1.015] cursor-pointer'
            : legal
            ? 'border-[#F2B45B] bg-[#2D2316]/82 ring-2 ring-[#F2B45B]/80 cursor-pointer'
            : isAiTelegraphedZone
            ? 'border-[#D68A66]/85 bg-[#2A1814]/82 ring-1 ring-[#D68A66]/70'
            : isSelectedField
            ? 'border-[#D6C9A7]/65 bg-[#171C23]/84 cursor-pointer shadow-[0_0_16px_rgba(214,201,167,0.14)]'
            : adjacentHint === 'move'
            ? 'border-[#81A7A0]/70 bg-[#121F23]/76 hover:border-[#A9CDC6] cursor-pointer'
            : adjacentHint === 'swap'
            ? 'border-[#81A7A0]/70 bg-[#132227]/78 hover:border-[#A9CDC6] cursor-pointer'
            : isActiveCombatCol
            ? 'border-[#E58A43]/60 bg-[#1B1716]/76'
            : locked
            ? 'border-[#81A7A0]/45 bg-[#12191E]/78'
            : 'border-[#5A5043]/34 bg-[#0D0F14]/56 hover:border-[#9E8B70]/50'
        }`}
      >
        {monster && card ? (
          <div
            key={activeRipple ? `rip-${activeRipple.seq}` : 'rip-idle'}
            data-ripple-delay={activeRipple ? activeRipple.delayMs : undefined}
            style={
              activeRipple && !reducedMotion
                ? ({
                    animationDelay: `${activeRipple.delayMs}ms`,
                    animationDuration: `${activeRipple.durationMs}ms`,
                    '--rip-lift': `${activeRipple.liftPx}px`,
                    '--rip-px': `${activeRipple.pushX}px`,
                    '--rip-py': `${activeRipple.pushY}px`,
                    '--rip-tilt': `${activeRipple.tiltDeg}deg`,
                    '--rip-scale': activeRipple.scale,
                  } as React.CSSProperties)
                : undefined
            }
            className={`relative w-full h-full flex items-center justify-center p-0.5 min-h-0 ${
              isHiddenByFlight ? 'opacity-0' : ''
            } ${activeRipple && !reducedMotion ? 'anim-board-ripple' : ''}`}
          >
            {/* Real attached equipment cards arranged as progressive staircase ("escadinha", Frente 2 §D1/D2) */}
            {eqLayout && monster.attachedEquipment.length > 0 && (
              <div
                data-testid={`equip-stack-${zoneKey}`}
                data-equip-count={monster.attachedEquipment.length}
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
              >
                {monster.attachedEquipment.map((eq, idx) => {
                  const eqCard = getCard(eq.cardId);
                  const slot = eqLayout.slots[idx];
                  if (!slot) return null;
                  const eqArch = ARCHETYPE_META[eqCard.archetype];
                  const isSelectedEq = selectedEquipmentId === eq.instanceId;
                  const isEqFlying = flyingEquips.some((fe) =>
                    fe.instanceId
                      ? fe.instanceId === eq.instanceId
                      : fe.destZoneKey === zoneKey && fe.cardId === eq.cardId
                  );
                  return (
                    <button
                      key={eq.instanceId}
                      type="button"
                      data-testid={`equip-card-${eq.instanceId}`}
                      data-equip-card-id={eq.cardId}
                      data-equip-index={idx}
                      aria-label={`Equipamento anexado: ${eqCard.name}${
                        isDismantleTarget ? ' (clique para desmontar)' : ' (clique para inspecionar)'
                      }`}
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onDoubleClick={(e) => e.stopPropagation()}
                      onMouseEnter={(e) => {
                        e.stopPropagation();
                        if (dragStateRef.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        setHoveredPreview({
                          source: 'field-equipment',
                          side,
                          col,
                          instanceId: eq.instanceId,
                          cardId: eq.cardId,
                          hostCardName: card.name,
                          anchorRect: {
                            left: rect.left,
                            top: rect.top,
                            width: rect.width,
                            height: rect.height,
                          },
                        });
                      }}
                      onMouseLeave={(e) => {
                        const zoneEl = zoneRefs.current[zoneKey];
                        const related = e.relatedTarget as Node | null;
                        if (zoneEl && related && zoneEl.contains(related) && monster && card) {
                          const rect = zoneEl.getBoundingClientRect();
                          setHoveredPreview({
                            source: 'field-monster',
                            side,
                            col,
                            instanceId: monster.instanceId,
                            anchorRect: {
                              left: rect.left,
                              top: rect.top,
                              width: rect.width,
                              height: rect.height,
                            },
                          });
                        } else {
                          setHoveredPreview((cur) =>
                            cur && cur.source === 'field-equipment' && cur.instanceId === eq.instanceId
                              ? null
                              : cur
                          );
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isDismantleTarget) {
                          handleZoneClick(side, 'monster', col, eq.instanceId);
                        } else {
                          setSelectedEquipmentId(eq.instanceId);
                          setInspected({
                            card: eqCard,
                            side,
                            fieldCounters: getCounterGroups(eq),
                          });
                          setModalInspectCard({
                            card: eqCard,
                            owner: side,
                            fieldCounters: getCounterGroups(eq),
                            equipmentContext: {
                              hostCardName: card.name,
                              hostCol: col,
                              side,
                            },
                          });
                        }
                      }}
                      style={{
                        height: `${slot.heightPct}%`,
                        transform: `translate3d(${slot.offsetX}px, ${slot.offsetY}px, 0)`,
                        zIndex: isSelectedEq ? 32 : slot.zIndex,
                        boxShadow: isSelectedEq
                          ? `0 0 0 2px ${eqArch.light}, 0 8px 20px rgba(0,0,0,0.88)`
                          : isDismantleTarget
                          ? '0 0 0 2px #FCE0A8, 0 6px 16px rgba(0,0,0,0.85)'
                          : '0 4px 12px rgba(0,0,0,0.78)',
                      }}
                      className={`pointer-events-auto absolute aspect-[5/7.1] rounded-[3px] p-0 border-0 bg-transparent cursor-pointer transition-[transform,scale,translate,opacity,box-shadow] duration-200 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2B45B] ${
                        isEqFlying ? 'opacity-0' : 'opacity-100'
                      } ${
                        isSelectedEq
                          ? 'scale-[1.08] -translate-y-1'
                          : 'hover:!z-30 hover:scale-[1.06] hover:-translate-y-0.5'
                      }`}
                      title={`Equipamento: ${eqCard.name}${
                        isDismantleTarget ? ' — clique para desmontar' : ' — clique para inspecionar'
                      }`}
                    >
                      <div className="w-full h-full pointer-events-none">
                        <GameCard
                          card={eqCard}
                          size="board"
                          customArtUrl={customArtMap[eqCard.id]}
                          finishId={getFinishForOwner(side, eqCard.id)}
                          counterGroups={getCounterGroups(eq)}
                          reducedMotion={true}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Subtle horizontal nudge left when equipment staircase is present (keeps host 5:7.1 fully readable) */}
            <div
              style={
                eqLayout && eqLayout.hostShiftX !== 0
                  ? { transform: `translate3d(${eqLayout.hostShiftX}px, 0, 0)` }
                  : undefined
              }
              className={`relative z-20 h-full aspect-[5/7.1] min-w-0 max-w-full shrink-0 transition-transform duration-200 ease-out ${
                isEquipReceiving && !reducedMotion ? 'anim-equip-receive' : ''
              }`}
            >
              {/* Dedicated float wrapper exclusively for allied ready creatures that haven't attacked */}
              <div
                data-ready-float={isReadyFloat ? 'true' : undefined}
                className={`relative w-full h-full ${isReadyFloat ? 'anim-ready-float' : ''}`}
              >
                {/* Canonical 5:7.1 centered whole-card frame — NEVER squeezed by attached equipment */}
                <div
                  style={activeAnim ? { animationDuration: `${activeAnim.durationMs}ms` } : undefined}
                  className={`relative w-full h-full ${
                    activeAnim ? activeAnim.cls : 'anim-summon'
                  } ${isCombatReadyHighlight && !reducedMotion ? 'anim-ready-combat' : ''}`}
                >
                  <div className="absolute inset-0">
                    <GameCard
                      card={card}
                      size="board"
                      customArtUrl={customArtMap[card.id]}
                      finishId={getFinishForOwner(side, card.id)}
                      currentAtk={currentAtk}
                      combatAtkDelta={
                        currentAtk !== null && combatAtk !== null ? combatAtk - currentAtk : 0
                      }
                      counterGroups={getCounterGroups(monster)}
                      selected={isSelectedField}
                      isReady={monster.isReady}
                      isPreparing={!monster.isReady}
                      isProtectedMove={protectedMove}
                      isSuspendedMod={monster.suspendPositiveNextCombat}
                      hasAttacked={monster.hasAttackedThisTurn}
                      reducedMotion={reducedMotion}
                    />
                  </div>

                  {/* Raposa Astuta (#46) & Cervo de Espelho (#108) inline swap trigger */}
                  {isFoxReady && mode.kind === 'idle' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMode({ kind: 'fox_swap_pick', fromCol: col });
                      }}
                      aria-label={`Usar habilidade de ${card?.name ?? 'Invocação'}: Reposicionar`}
                      className="absolute top-1 right-1 z-25 p-1 rounded-[3px] bg-[#142024]/95 border border-[#81A7A0]/80 text-[#A9CDC6] hover:text-[#F4EFE4] hover:border-[#C6E4DE] cursor-pointer shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
                      title={`Usar habilidade (${card?.name ?? 'Reposicionar'}): Reposicionar com aliada adjacente`}
                    >
                      <ArrowLeftRight size={10} />
                    </button>
                  )}

                  {/* §12.3 Contextual Sacrifice icon integrated directly on the selected ready allied monster */}
                  {isSelectedField && selectedFieldCanSacrifice && mode.kind === 'idle' && (
                    <button
                      type="button"
                      data-testid="field-sacrifice-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        runAction({ type: 'VOLUNTARY_SACRIFICE', player: 'player', col });
                      }}
                      aria-label={`Sacrificar ${card.name} para comprar 1 carta`}
                      title={`Sacrifício voluntário (Ação Bônus): enviar ${card.name} ao descarte e comprar 1 carta`}
                      className="absolute top-1 left-1 z-30 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] bg-[#221411]/95 hover:bg-[#361D17] border border-[#C97856]/85 text-[#F4D0B8] text-[8.5px] font-semibold uppercase tracking-wider cursor-pointer shadow-[0_3px_10px_rgba(0,0,0,0.88)]"
                    >
                      <Flame size={10} className="text-[#E58A43]" />
                      <span className="hidden xl:inline">Sacrif.</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* §12.6 Inline swap execution button on adjacent ally when #46/#108 is selected */}
            {adjacentHint === 'swap' && selectedFieldCol !== null && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  runAction({
                    type: 'USE_MONSTER_ABILITY',
                    player: 'player',
                    col: selectedFieldCol,
                    targetCol: col,
                  });
                }}
                aria-label={`Reposicionar com ${card.name} na Coluna ${col + 1}`}
                title={`Reposicionar com ${card.name} (preserva Equipamentos e modificadores)`}
                className="absolute top-1 right-1 z-30 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] bg-[#101E22]/95 hover:bg-[#193138] border border-[#81A7A0]/85 text-[8px] font-semibold uppercase tracking-wider text-[#C6E4DE] cursor-pointer shadow-[0_3px_10px_rgba(0,0,0,0.85)]"
              >
                <ArrowLeftRight size={9} />
                <span>Trocar</span>
              </button>
            )}
          </div>
        ) : exitGhost ? (
          <div className="pointer-events-none relative w-full h-full flex items-center justify-center p-0.5 min-h-0">
            <div
              key={exitGhost.key}
              data-testid={`exit-ghost-${zoneKey}`}
              data-exit-mode={exitGhost.mode}
              data-exit-direction={exitGhost.direction}
              style={{ animationDuration: `${exitGhost.durationMs}ms` }}
              className={`relative h-full aspect-[5/7.1] min-w-0 max-w-full shrink-0 ${
                exitGhost.mode === 'sacrifice'
                  ? 'anim-sacrifice-exit'
                  : exitGhost.direction === 'up'
                  ? 'anim-destroy-exit-up'
                  : 'anim-destroy-exit-down'
              }`}
            >
              <div className="absolute inset-0">
                <GameCard
                  card={getCard(exitGhost.cardId)}
                  size="board"
                  customArtUrl={customArtMap[exitGhost.cardId]}
                  finishId={getFinishForOwner(side, exitGhost.cardId)}
                  reducedMotion={true}
                />
              </div>
            </div>
          </div>
        ) : adjacentHint === 'move' && selectedFieldCol !== null ? (
          /* §12.2 Directional contextual Mover arrow directly inside valid empty adjacent column */
          <button
            type="button"
            data-testid={`zone-move-arrow-${col}`}
            onClick={(e) => {
              e.stopPropagation();
              runAction({
                type: 'VOLUNTARY_MOVE',
                player: 'player',
                fromCol: selectedFieldCol,
                toCol: col,
              });
            }}
            aria-label={`Mover invocação da Coluna ${selectedFieldCol + 1} para Coluna ${col + 1}`}
            title={`Mover (Ação Bônus) para Coluna ${col + 1} — destrói Equipamentos e limpa modificadores`}
            className="flex flex-col items-center justify-center gap-1 px-2.5 py-1.5 rounded-[4px] border border-[#81A7A0]/75 bg-[#102024]/88 hover:bg-[#193238] text-[#CFE6E1] cursor-pointer shadow-[0_4px_14px_rgba(0,0,0,0.65)] transition-transform duration-150 hover:scale-105"
          >
            {col < selectedFieldCol ? (
              <ArrowLeft size={16} className="text-[#81A7A0]" />
            ) : (
              <ArrowRight size={16} className="text-[#81A7A0]" />
            )}
            <span className="text-[8.5px] font-semibold uppercase tracking-[0.14em]">
              Mover
            </span>
          </button>
        ) : (
          <div
            className={`arena-zone-label-layer ${
              labelsVisible ? 'is-label-visible' : 'is-label-hidden'
            } pointer-events-none flex flex-col items-center justify-center text-center px-1 gap-0.5`}
          >
            <span
              className={`text-[9px] uppercase tracking-[0.16em] font-medium ${
                isDragHover
                  ? 'text-[#FCE0A8]'
                  : legal
                  ? 'text-[#F2B45B]'
                  : 'text-[#8C8375]/80'
              }`}
            >
              {locked
                ? 'Bloqueada'
                : isDragHover
                ? 'Soltar aqui'
                : legal
                ? 'Invocar'
                : 'Invocação'}
            </span>
            <span className="text-[8px] text-[#665F54]/80 tabular-nums tracking-wider">
              C{col + 1}
            </span>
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
    const isDragHover =
      dragState?.overZone?.side === side &&
      dragState?.overZone?.zone === 'spell' &&
      dragState?.overZone?.col === col;
    const spellZoneKey = `${side}-spell-${col}`;
    const spellRipple = rippleAnimMap[spellZoneKey];
    const idleDelay = `${((col * 0.9 + (side === 'ai' ? 2.1 : 0.4)) % 5).toFixed(2)}s`;

    const spellRowKey = side === 'ai' ? 'ai_spell' : 'player_spell';
    const spellAssemblyMeta = getZoneAssemblySlotMeta(spellRowKey, col);
    const spellZoneSeated =
      introPhase === 'ready' ||
      introPhase === 'revealing_zone_labels' ||
      introPhase === 'duelist_versus' ||
      zonesEntered;

    return (
      <div
        key={spellZoneKey}
        ref={(el) => {
          zoneRefs.current[spellZoneKey] = el;
        }}
        data-zone-key={spellZoneKey}
        data-testid={`zone-${spellZoneKey}`}
        data-assembly-step={spellAssemblyMeta.stepIndex}
        style={
          {
            '--zone-enter-x': `${spellAssemblyMeta.offsetX}px`,
            transitionDelay:
              introPhase === 'assembling_board' && zonesEntered && !reducedMotion
                ? `${spellAssemblyMeta.delayMs}ms`
                : '0ms',
          } as React.CSSProperties
        }
        onMouseEnter={(e) => {
          if (!isIntroReady || dragStateRef.current || !sp || !card) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHoveredPreview({
            source: 'field-spell',
            side,
            col,
            instanceId: sp.instanceId,
            anchorRect: {
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            },
          });
        }}
        onMouseLeave={() => {
          setHoveredPreview((cur) =>
            cur && cur.source === 'field-spell' && cur.side === side && cur.col === col ? null : cur
          );
        }}
        onClick={() => handleZoneClick(side, 'spell', col)}
        onDoubleClick={() => {
          if (card && sp) {
            setSelectedEquipmentId(null);
            setModalInspectCard({
              card,
              owner: side,
              fieldCounters: getCounterGroups(sp),
            });
          }
        }}
        className={`arena-zone-slot ${
          spellZoneSeated ? 'is-zone-seated' : 'is-zone-hidden'
        } relative flex items-center justify-center rounded-[5px] border transition-colors min-h-0 h-full overflow-visible ${
          isDragHover
            ? 'border-[#C8ECE5] bg-[#1E383D]/88 ring-2 ring-[#C8ECE5] cursor-pointer'
            : legal
            ? 'border-[#81A7A0] bg-[#18292D]/82 ring-2 ring-[#81A7A0]/80 cursor-pointer'
            : locked
            ? 'border-[#81A7A0]/45 bg-[#12191E]/78'
            : 'border-[#4D473F]/32 bg-[#0B0D12]/54 hover:border-[#8D7F6A]/48'
        }`}
      >
        {sp && card ? (
          <div
            key={spellRipple ? `srip-${spellRipple.seq}` : 'srip-idle'}
            data-ripple-delay={spellRipple ? spellRipple.delayMs : undefined}
            style={
              spellRipple && !reducedMotion
                ? ({
                    animationDelay: `${spellRipple.delayMs}ms`,
                    animationDuration: `${spellRipple.durationMs}ms`,
                    '--rip-lift': `${spellRipple.liftPx}px`,
                    '--rip-px': `${spellRipple.pushX}px`,
                    '--rip-py': `${spellRipple.pushY}px`,
                    '--rip-tilt': `${spellRipple.tiltDeg}deg`,
                    '--rip-scale': spellRipple.scale,
                  } as React.CSSProperties)
                : !reducedMotion
                ? { animationDelay: idleDelay }
                : undefined
            }
            className={`w-full h-full flex items-center justify-center p-0.5 min-h-0 ${
              spellRipple && !reducedMotion
                ? 'anim-board-ripple'
                : !reducedMotion
                ? 'anim-idle-spell'
                : ''
            }`}
          >
            {/* Canonical 5:7.1 centered permanent spell card inside equal-height zone */}
            <div className="relative h-full aspect-[5/7.1] min-w-0 max-w-full shrink-0 anim-summon">
              <div className="absolute inset-0">
                <GameCard
                  card={card}
                  size="board"
                  customArtUrl={customArtMap[card.id]}
                  finishId={getFinishForOwner(side, card.id)}
                  counterGroups={getCounterGroups(sp)}
                  reducedMotion={reducedMotion}
                />
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`arena-zone-label-layer ${
              labelsVisible ? 'is-label-visible' : 'is-label-hidden'
            } pointer-events-none flex flex-col items-center justify-center text-center px-1 gap-0.5`}
          >
            <span
              className={`text-[9px] uppercase tracking-[0.16em] font-medium ${
                isDragHover
                  ? 'text-[#C8ECE5]'
                  : legal
                  ? 'text-[#81A7A0]'
                  : 'text-[#7F838A]/78'
              }`}
            >
              {locked ? 'Selada' : isDragHover ? 'Soltar aqui' : legal ? 'Ativar' : 'Magia'}
            </span>
            <span className="text-[8px] text-[#60636B]/78 tabular-nums tracking-wider">
              C{col + 1}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      ref={arenaRef}
      data-testid="duel-arena"
      data-intro-phase={introPhase}
      data-active-side={activeSide}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#090A0D] text-[#ECE6D8] flex flex-col select-none"
    >
      {/* Top-down carved obsidian arena surface (full viewport physical table, NO backdrop-blur over Canvas2D) */}
      {!bgFailed ? (
        <img
          src={GENERATED_ASSETS.arenaBoard}
          alt="Mesa de pedra esculpida da Estrela Oca"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-70"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(14,16,20,0.22)_0%,rgba(9,10,13,0.68)_72%,rgba(6,7,9,0.92)_100%)]"
      />

      {/* §7 Ambient active-side lighting (4-8% desaturated tint BEHIND cards & zones, hidden until introPhase === 'ready') */}
      <div
        aria-hidden="true"
        data-testid="ambient-light-ai"
        className={`arena-ambient-half absolute inset-x-0 top-0 bottom-1/2 z-[1] ${
          isIntroReady && activeSide === 'ai' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 76% 88% at 50% 24%, rgba(176, 88, 66, 0.082) 0%, rgba(154, 76, 58, 0.032) 52%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        data-testid="ambient-light-player"
        className={`arena-ambient-half absolute inset-x-0 top-1/2 bottom-0 z-[1] ${
          isIntroReady && activeSide === 'player' ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 76% 88% at 50% 76%, rgba(214, 174, 108, 0.078) 0%, rgba(188, 148, 88, 0.03) 52%, transparent 100%)',
        }}
      />

      {/* Discreet floating top-right utility seal cluster (NO admin app header bar; hidden during intro) */}
      <div
        className={`fixed top-2 right-2.5 z-[42] flex items-center gap-1 transition-opacity duration-300 ${
          isIntroReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          data-testid="toggle-rail-btn"
          onClick={() => setShowRail((r) => !r)}
          aria-label="Alternar inspetor e histórico"
          aria-expanded={showRail}
          title="Inspetor e Histórico"
          className={`p-1.5 rounded-[4px] border cursor-pointer transition-colors ${
            showRail
              ? 'bg-[#251E15]/95 border-[#C5A46D]/75 text-[#F2D59B]'
              : 'bg-[#0E1015]/82 hover:bg-[#1B1E26]/95 border-[#5A5043]/45 text-[#C8C0B0]'
          }`}
        >
          <ScrollText size={14} />
        </button>
        <button
          type="button"
          data-testid="open-glossary-btn"
          onClick={() => openGlossary()}
          aria-label="Abrir glossário e regras rápidas"
          title="Glossário e Regras"
          className="p-1.5 rounded-[4px] bg-[#0E1015]/82 hover:bg-[#1B1E26]/95 border border-[#C5A46D]/40 text-[#E4CFA3] cursor-pointer transition-colors"
        >
          <BookOpen size={14} />
        </button>
        <button
          type="button"
          onClick={onToggleAudio}
          aria-label={audioEnabled ? 'Silenciar áudio' : 'Ativar áudio'}
          title="Áudio (M)"
          className="p-1.5 rounded-[4px] bg-[#0E1015]/82 hover:bg-[#1B1E26]/95 border border-[#5A5043]/45 text-[#C8C0B0] cursor-pointer transition-colors"
        >
          {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        </button>
        <button
          type="button"
          data-testid="pause-duel-btn"
          onClick={() => setShowPause(true)}
          aria-label="Pausar duelo"
          title="Pausar (Esc / P)"
          className="p-1.5 rounded-[4px] bg-[#0E1015]/82 hover:bg-[#1B1E26]/95 border border-[#5A5043]/45 text-[#C8C0B0] cursor-pointer transition-colors"
        >
          <Pause size={14} />
        </button>
      </div>

      {/* Main interactive arena wrapper (inert while introPhase !== 'ready') */}
      <div
        inert={!isIntroReady ? true : undefined}
        className="relative z-10 flex-1 min-h-0 flex flex-col justify-between px-3 lg:px-5 pt-2 pb-2"
      >
        {/* §6.1 TOP OPPONENT AREA: Portrait+PV+Resources | Full Curved Face-Down Hand | Physical Deck+Discard */}
        <section
          aria-label="Área do adversário"
          className={`relative z-20 h-[102px] lg:h-[112px] xl:h-[120px] shrink-0 flex items-start justify-between gap-2 lg:gap-4 pr-[132px] transition-opacity duration-500 ${
            labelsVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="flex flex-col items-start gap-1 shrink-0">
            <DuelistHudBadge
              side="ai"
              name={ai.name}
              deckName={ai.deckName}
              subtitle={opponentSubtitle}
              pv={ai.pv}
              maxPv={MAX_PV}
              normalSummonsUsed={ai.normalSummonsUsed}
              maxNormalSummons={ai.maxNormalSummons}
              bonusActionUsed={ai.bonusActionUsed}
              isActiveSide={activeSide === 'ai'}
              introReady={isIntroReady}
              pvDeltas={pvDeltas.ai}
              portraitReaction={portraitReaction.ai}
              dialogueLine={activeBubbles.ai}
              reducedMotion={reducedMotion}
              pvAnchorRef={(el) => {
                zoneRefs.current['ai-pv'] = el as HTMLDivElement | null;
              }}
            />
            {roguelikeContext && (
              <span
                data-testid="roguelike-stage-badge"
                className={`ml-[60px] lg:ml-[70px] px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-[0.14em] border rounded-[2px] whitespace-nowrap ${
                  roguelikeContext.isBoss
                    ? 'bg-[#261411]/90 border-[#C97856]/60 text-[#EBC295]'
                    : 'bg-[#12191D]/90 border-[#81A7A0]/50 text-[#9EC4BC]'
                }`}
              >
                Jornada {roguelikeContext.stage}/5{roguelikeContext.isBoss ? ' · Chefe' : ''}
              </span>
            )}
          </div>

          {/* §8.2 Full Curved Opponent Hand — renders EVERY hidden card as CardBack individually */}
          <div
            ref={(el) => {
              zoneRefs.current['ai-hand'] = el;
            }}
            data-testid="ai-hand"
            aria-label={`Mão do adversário: ${ai.hand.length} ${ai.hand.length === 1 ? 'carta' : 'cartas'}`}
            className="relative flex-1 min-w-0 h-full flex items-start justify-center overflow-x-auto overflow-y-visible pt-0.5 px-4 scrollbar-none"
          >
            {ai.hand.length === 0 ? (
              <span className="mt-5 text-[10px] uppercase tracking-[0.18em] text-[#665F54]">
                Mão vazia
              </span>
            ) : (
              <div className="inline-flex items-start justify-center pt-1 pb-5">
                {ai.hand.map((inst, idx) => {
                  const isTelegraphed =
                    aiTelegraph?.kind === 'hand' &&
                    aiTelegraph.handInstanceId === inst.instanceId;
                  const arc = computeHandArcTransform(idx, ai.hand.length, 'ai', {
                    isAiTelegraphed: isTelegraphed,
                  });
                  return (
                    <div
                      key={inst.instanceId}
                      ref={(el) => {
                        if (el) aiHandCardRefs.current[inst.instanceId] = el;
                        else delete aiHandCardRefs.current[inst.instanceId];
                      }}
                      data-testid="ai-hand-card"
                      data-ai-telegraphed={isTelegraphed ? 'true' : undefined}
                      style={{
                        marginLeft: `${arc.marginLeftPx}px`,
                        transform: `translate3d(0, ${arc.offsetY}px, 0) rotate(${arc.rotateDeg}deg) scale(${arc.scale})`,
                        zIndex: arc.zIndex,
                      }}
                      className={`relative w-[50px] h-[71px] lg:w-[56px] lg:h-[79px] xl:w-[60px] xl:h-[85px] shrink-0 rounded-[4px] overflow-hidden border transition-transform duration-300 ease-out ${
                        isTelegraphed
                          ? 'ai-card-telegraph border-[#E59E7B]'
                          : 'border-[#6D5B46]/60 shadow-[0_6px_14px_rgba(0,0,0,0.75)]'
                      }`}
                    >
                      <CardBack className="w-full h-full" />
                    </div>
                  );
                })}
              </div>
            )}
            <span
              data-testid="ai-hand-count"
              className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 text-[9px] uppercase tracking-[0.16em] text-[#9A9081]/85 tabular-nums whitespace-nowrap"
            >
              Mão · {ai.hand.length}
            </span>
          </div>

          {/* §9 Opponent Physical Deck & Discard Stacks */}
          <div className="flex items-start gap-2.5 lg:gap-3 shrink-0 pt-0.5 pb-4">
            <PhysicalDiscardPile
              side="ai"
              cards={ai.discard}
              customArtMap={customArtMap}
              disabled={!isIntroReady}
              onOpen={() => setDiscardTab('ai')}
              pileRef={(el) => {
                zoneRefs.current['ai-discard'] = el as HTMLDivElement | null;
              }}
            />
            <PhysicalDeckPile
              side="ai"
              count={ai.deck.length}
              shuffling={deckShuffling.ai}
              reducedMotion={reducedMotion}
              pileRef={(el) => {
                zoneRefs.current['ai-deck'] = el as HTMLDivElement | null;
              }}
            />
          </div>
        </section>

        {/* §6.2 CENTER BATTLEFIELD: 4x4 16-Zone Physical Board + Integrated Central Arena Seal */}
        <main
          data-global-drop="true"
          data-testid="global-drop-zone"
          className="relative flex-1 min-h-0 flex items-center justify-center py-1"
        >
          {/* Global drop highlight for no-target spells and dragged Response cards (§8) */}
          {dragState && dragRequiresGlobalDrop(game, dragState.cardId, dragState.isResponse) && (
            <div
              className={`pointer-events-none absolute inset-1 z-30 border-2 border-dashed rounded-[6px] flex items-start justify-center pt-5 transition-colors ${
                dragState.overGlobal
                  ? 'border-[#FCE0A8] bg-[#2D2114]/28'
                  : 'border-[#F2B45B]/65 bg-[#1B1610]/18'
              }`}
            >
              <span className="px-3 py-1 bg-[#111319]/92 border border-[#F2B45B]/75 text-[11px] font-semibold text-[#F2B45B] tracking-wide">
                {dragState.isResponse
                  ? `Solte no tabuleiro para ativar Resposta: ${getCard(dragState.cardId).name}`
                  : `Solte no tabuleiro para ativar ${getCard(dragState.cardId).name}`}
              </span>
            </div>
          )}

          {/* Guided Interactive Tutorial Coach Strip (12 steps covering all 11 mandatory topics) */}
          {isIntroReady && isTutorial && !game.outcome && TUTORIAL_STEPS[tutorialStepIndex] && (
            <div
              data-testid="tutorial-coach-banner"
              className="absolute top-0.5 left-1/2 -translate-x-1/2 z-[35] w-[min(640px,92%)] rounded-[5px] bg-[#101319]/96 border border-[#D49D4A]/80 px-3.5 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.88)] text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#E8C587] font-display font-bold">
                    <span>
                      {isOnboardingTutorial ? 'Primeiro Acesso · ' : ''}Tutorial {TUTORIAL_STEPS[tutorialStepIndex].stepNumber}/{TUTORIAL_STEPS.length}
                    </span>
                    <span className="text-[#8E877A]">·</span>
                    <span className="text-[#A9CDC6]">
                      {TUTORIAL_STEPS[tutorialStepIndex].topicTag}
                    </span>
                  </div>
                  <p className="font-display font-bold text-[#F6EFE2] text-[13px] leading-snug">
                    {TUTORIAL_STEPS[tutorialStepIndex].title}
                  </p>
                  <p className="text-[#D8CFC0] text-[11.5px] leading-snug">
                    {TUTORIAL_STEPS[tutorialStepIndex].instruction}
                  </p>
                  <p className="text-[#9E9688] text-[10.5px] leading-snug">
                    {TUTORIAL_STEPS[tutorialStepIndex].detail}
                  </p>
                  {isOnboardingTutorial && (
                    <p className="text-[#A9CDC6] text-[10px] leading-snug pt-0.5">
                      Após concluir o tutorial, você escolherá seu Deck Inicial. Já conhece o jogo? Clique em &ldquo;Ignorar Tutorial&rdquo;.
                    </p>
                  )}
                  {tutorialHint && (
                    <p
                      data-testid="tutorial-hint-text"
                      className="text-[#F2B45B] text-[11px] font-medium pt-0.5"
                    >
                      Dica: {tutorialHint}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {TUTORIAL_STEPS[tutorialStepIndex].kind === 'checkpoint' && (
                    <button
                      type="button"
                      data-testid="tutorial-continue-btn"
                      onClick={() => {
                        setTutorialHint(null);
                        if (tutorialStepIndex >= TUTORIAL_STEPS.length - 1) {
                          if (onCompleteTutorial) onCompleteTutorial();
                          else onExitToMenu();
                        } else {
                          setTutorialStepIndex((idx) => Math.min(TUTORIAL_STEPS.length - 1, idx + 1));
                        }
                      }}
                      className="px-3 py-1 rounded-[3px] bg-[#C58732] hover:bg-[#D99B42] border border-[#F6DFB0]/70 text-[#0D0E11] font-display font-bold text-[10.5px] uppercase tracking-wider cursor-pointer"
                    >
                      {tutorialStepIndex >= TUTORIAL_STEPS.length - 1 ? 'Concluir Tutorial' : 'Continuar'}
                    </button>
                  )}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="tutorial-restart-btn"
                      onClick={onRestartMatch}
                      className="px-2 py-0.5 rounded-[3px] bg-[#181C24] hover:bg-[#232935] border border-white/15 text-[10px] text-[#CFC7B7] cursor-pointer"
                    >
                      Reiniciar
                    </button>
                    {isOnboardingTutorial ? (
                      <button
                        type="button"
                        data-testid="tutorial-skip-btn"
                        onClick={onSkipTutorial ?? onCompleteTutorial ?? onExitToMenu}
                        className="px-2.5 py-0.5 rounded-[3px] bg-[#221A12] hover:bg-[#312519] border border-[#C8A46B]/65 text-[10px] font-semibold text-[#F2D59B] cursor-pointer"
                      >
                        Ignorar Tutorial
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="tutorial-exit-btn"
                        onClick={onExitToMenu}
                        className="px-2 py-0.5 rounded-[3px] bg-[#181C24] hover:bg-[#232935] border border-white/15 text-[10px] text-[#CFC7B7] cursor-pointer"
                      >
                        Sair
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Targeting instruction banner or invalid action toast */}
          {isIntroReady && (modePromptText || toast) && !isTutorial && (
            <div className="absolute top-0.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-1 rounded-[4px] bg-[#101218]/96 border border-[#C5A46D]/75 text-xs text-[#F4EFE4] shadow-[0_8px_24px_rgba(0,0,0,0.8)] max-w-[92%] whitespace-nowrap">
              <span className="truncate">{toast ?? modePromptText}</span>
              {mode.kind !== 'idle' && (
                <button
                  type="button"
                  onClick={() => setMode({ kind: 'idle' })}
                  className="text-[11px] font-semibold text-[#E8C587] hover:underline shrink-0 cursor-pointer"
                >
                  Cancelar (Esc)
                </button>
              )}
            </div>
          )}

          {/* Fast translucent turn/phase transition banner (pointer-events-none, no backdrop-blur) */}
          {isIntroReady && phaseBanner && (
            <div
              key={phaseBanner.key}
              data-testid="phase-transition-banner"
              style={{ '--banner-dur': `${phaseBanner.durationMs}ms` } as React.CSSProperties}
              className={`pointer-events-none absolute left-1/2 top-1/2 z-30 px-7 py-2 border-y text-center shadow-[0_12px_36px_rgba(0,0,0,0.75)] ${
                !reducedMotion ? 'anim-phase-banner' : '-translate-x-1/2 -translate-y-1/2'
              } ${
                phaseBanner.tone === 'combat'
                  ? 'bg-[#1D1310]/88 border-[#E58A43]/80 text-[#FCE0A8]'
                  : phaseBanner.tone === 'ai'
                  ? 'bg-[#171216]/88 border-[#C98A7A]/70 text-[#F1DDD6]'
                  : 'bg-[#10151C]/88 border-[#F2B45B]/75 text-[#F6EFE2]'
              }`}
            >
              <p className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.18em]">
                {phaseBanner.title}
              </p>
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#B9B0A0] tabular-nums">
                {phaseBanner.subtitle}
              </p>
            </div>
          )}

          {/* Board + Integrated Left Turn Crest & Right Arena Phase Seal (§12.4 / §12.5) */}
          <div className="w-full h-full max-w-[1160px] mx-auto flex items-center justify-center gap-2 lg:gap-4 min-h-0">
            {/* Left central ornament: single authoritative Turn & Phase crest */}
            <div
              data-testid="turn-phase-crest"
              className={`hidden md:flex w-[112px] lg:w-[126px] shrink-0 flex-col items-center justify-center text-center gap-1 px-2 py-2.5 rounded-[6px] border border-[#5C4E3C]/50 bg-[#0D0F14]/82 shadow-[0_8px_22px_rgba(0,0,0,0.6)] transition-opacity duration-400 ${
                labelsVisible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <span className="text-[9px] uppercase tracking-[0.2em] text-[#9A9081] tabular-nums">
                Turno {game.turnNumber}
              </span>
              <div className="h-px w-10 bg-gradient-to-r from-transparent via-[#A88856]/55 to-transparent" />
              <span
                className={`font-display text-[11px] font-bold tracking-wide leading-tight ${
                  activeSide === 'player' ? 'text-[#E8CFA1]' : 'text-[#D69685]'
                }`}
              >
                {game.pending?.kind === 'response_window'
                  ? game.pending.priorityPlayer === 'player'
                    ? 'Sua Resposta'
                    : 'Resp. Rival'
                  : game.activePlayer === 'player'
                  ? 'Seu Turno'
                  : 'Turno Rival'}
              </span>
              <span className="text-[9.5px] text-[#BFB6A6] leading-tight">
                {PHASE_LABELS[game.phase]}
              </span>
            </div>

            {/* 16-zone grid: calibrated board-only shake wrapper (combat collisions only, NEVER PV loss!) */}
            <div
              data-shake={boardShake ? `${boardShake.kind}-${boardShake.seq}` : undefined}
              style={
                boardShake && !reducedMotion
                  ? { animationDuration: `${boardShake.durationMs}ms` }
                  : undefined
              }
              className={`flex-1 min-w-0 max-w-[780px] xl:max-w-[880px] h-full grid grid-rows-[minmax(0,1fr)_minmax(0,1fr)_32px_minmax(0,1fr)_minmax(0,1fr)] gap-1.5 ${
                boardShake && !reducedMotion
                  ? boardShake.kind === 'hero'
                    ? 'anim-arena-shake-hero'
                    : 'anim-arena-shake-hit'
                  : ''
              }`}
            >
              {/* Row 1: Opponent Spell Zones */}
              <div className="grid grid-cols-4 gap-2 lg:gap-2.5 min-h-0">
                {COLUMNS.map((col) => renderSpellZone('ai', col))}
              </div>

              {/* Row 2: Opponent Monster Zones */}
              <div className="grid grid-cols-4 gap-2 lg:gap-2.5 min-h-0">
                {COLUMNS.map((col) => renderMonsterZone('ai', col))}
              </div>

              {/* Row 3: Carved Center Tactical Seam + inline Combat Controls & ATK × ATK Preview */}
              <div
                className={`grid grid-cols-4 gap-2 lg:gap-2.5 items-center transition-opacity duration-400 ${
                  labelsVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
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
                  const defVal = defender
                    ? getCombatAtk(game, 'ai', defender, {
                        isAttacker: false,
                        activeCombat: true,
                      })
                    : 0;
                  const directDmg = computeEmptyColumnDamage(atkVal);
                  const diff = atkVal - defVal;

                  const showPlayerPreview =
                    !isCombatHere &&
                    Boolean(attacker?.isReady && !attacker.hasAttackedThisTurn) &&
                    (isPlayerActionPhase || (game.phase === 'combat' && game.activePlayer === 'player'));

                  const showAiPreview =
                    !isCombatHere &&
                    game.phase === 'combat' &&
                    game.activePlayer === 'ai' &&
                    Boolean(defender?.isReady && !defender.hasAttackedThisTurn);

                  let previewEl: React.ReactNode = null;
                  if (showPlayerPreview) {
                    if (!defender) {
                      previewEl = (
                        <span
                          data-testid={`seam-preview-${col}`}
                          className="text-[9.5px] font-semibold text-[#E8C587] truncate px-1"
                          title={`Previsão bruta (sem Respostas): ataque direto de ${directDmg} PV`}
                        >
                          Direto +{directDmg} PV
                        </span>
                      );
                    } else if (diff > 0) {
                      previewEl = (
                        <span
                          data-testid={`seam-preview-${col}`}
                          className="text-[9.5px] font-semibold text-[#E8C587] truncate px-1"
                          title={`Previsão bruta: ${atkVal} ATK vs ${defVal} ATK (+${diff} PV de dano)`}
                        >
                          {atkVal} × {defVal} (+{diff})
                        </span>
                      );
                    } else if (diff === 0) {
                      previewEl = (
                        <span
                          data-testid={`seam-preview-${col}`}
                          className="text-[9.5px] font-medium text-[#D8CFC0] truncate px-1"
                          title={`Previsão bruta: ${atkVal} ATK vs ${defVal} ATK (Empate — ambos destruídos)`}
                        >
                          {atkVal} × {defVal} (Emp.)
                        </span>
                      );
                    } else {
                      previewEl = (
                        <span
                          data-testid={`seam-preview-${col}`}
                          className="text-[9.5px] font-medium text-[#DF7F6E] truncate px-1"
                          title={`Previsão bruta: ${atkVal} ATK vs ${defVal} ATK (${diff} PV)`}
                        >
                          {atkVal} × {defVal} ({diff})
                        </span>
                      );
                    }
                  } else if (showAiPreview && defender) {
                    const aiAtkVal = getCombatAtk(game, 'ai', defender, {
                      isAttacker: true,
                      defender: attacker,
                      activeCombat: true,
                    });
                    if (!attacker) {
                      const aiDir = computeEmptyColumnDamage(aiAtkVal);
                      previewEl = (
                        <span className="text-[9.5px] font-medium text-[#DF7F6E] truncate px-1">
                          Ameaça -{aiDir} PV
                        </span>
                      );
                    } else {
                      const plDefVal = getCombatAtk(game, 'player', attacker, {
                        isAttacker: false,
                        activeCombat: true,
                      });
                      const aiDiff = aiAtkVal - plDefVal;
                      previewEl = (
                        <span
                          className={`text-[9.5px] font-medium truncate px-1 ${
                            aiDiff > 0 ? 'text-[#DF7F6E]' : aiDiff === 0 ? 'text-[#D8CFC0]' : 'text-[#81A7A0]'
                          }`}
                        >
                          {aiAtkVal} × {plDefVal}
                          {aiDiff > 0 ? ` (-${aiDiff})` : aiDiff === 0 ? ' (Emp.)' : ` (+${-aiDiff})`}
                        </span>
                      );
                    }
                  }

                  return (
                    <div
                      key={`seam-${col}`}
                      className={`h-full flex items-center justify-center gap-1 rounded-[3px] border-y text-[10px] tabular-nums px-1 ${
                        isCombatHere
                          ? 'border-[#D6A662] bg-[#251B11]/94 text-[#F2D59B] shadow-[0_0_14px_rgba(214,166,98,0.22)]'
                          : showPlayerPreview
                          ? 'border-[#A88856]/38 bg-[#131210]/74 text-[#D6C9A7]'
                          : 'border-[#544A3D]/28 bg-[#0B0D11]/55 text-[#7F776A]'
                      }`}
                    >
                      {isCombatHere ? (
                        <>
                          <button
                            type="button"
                            onClick={() => runAction({ type: 'DECLARE_ATTACK', player: 'player', col })}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] bg-[#A85E32] hover:bg-[#BF6C3B] text-[#0D0E11] font-bold text-[10px] cursor-pointer shrink-0"
                            title={
                              defender
                                ? `Atacar ${getCard(defender.cardId).name} (${atkVal} × ${defVal})`
                                : `Ataque direto em coluna vazia: ${atkVal} ATK total → ${directDmg} PV de dano`
                            }
                          >
                            <Swords size={10} />
                            <span>Atacar{defender ? '' : ` +${directDmg}`}</span>
                          </button>
                          {defender && (
                            <span
                              data-testid={`seam-preview-${col}`}
                              className={`text-[9px] font-semibold truncate hidden sm:inline ${
                                diff > 0
                                  ? 'text-[#FCE0A8]'
                                  : diff === 0
                                  ? 'text-[#D8CFC0]'
                                  : 'text-[#DF7F6E]'
                              }`}
                            >
                              {atkVal}×{defVal}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => runAction({ type: 'SKIP_ATTACK', player: 'player', col })}
                            className="px-1.5 py-0.5 rounded-[2px] bg-[#181C22] hover:bg-[#232933] text-[#DED7C8] border border-[#6E6354]/45 text-[10px] cursor-pointer shrink-0"
                          >
                            Pular
                          </button>
                        </>
                      ) : previewEl ? (
                        previewEl
                      ) : (
                        <span className="text-[8.5px] uppercase tracking-[0.22em] font-display text-[#726A5E]">
                          Col. {col + 1}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Row 4: Player Monster Zones */}
              <div className="grid grid-cols-4 gap-2 lg:gap-2.5 min-h-0">
                {COLUMNS.map((col) => renderMonsterZone('player', col))}
              </div>

              {/* Row 5: Player Spell Zones */}
              <div className="grid grid-cols-4 gap-2 lg:gap-2.5 min-h-0">
                {COLUMNS.map((col) => renderSpellZone('player', col))}
              </div>
            </div>

            {/* §12.4 / §12.5 Right Central Arena Seal Ornament — Combate / Encerrar Combate / Encerrar Turno */}
            <div
              data-testid="arena-phase-seal"
              className={`w-[98px] lg:w-[126px] shrink-0 flex flex-col items-center justify-center gap-2 transition-opacity duration-400 ${
                isIntroReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              {game.phase === 'combat' && game.activePlayer === 'player' ? (
                <button
                  type="button"
                  data-testid="end-combat-button"
                  onClick={() => runAction({ type: 'END_COMBAT', player: 'player' })}
                  className="group relative w-full py-2.5 px-2 rounded-[6px] border border-[#C98A7A]/65 bg-[linear-gradient(180deg,rgba(44,24,20,0.92)_0%,rgba(22,13,12,0.96)_100%)] hover:border-[#E8B1A1] text-[#F2E5DC] font-display text-[10.5px] font-bold uppercase tracking-[0.12em] cursor-pointer shadow-[0_8px_22px_rgba(0,0,0,0.72)] transition-all"
                >
                  Encerrar Combate
                </button>
              ) : (
                <>
                  {/* Contextual Combate crossed-swords emblem: visible ONLY when >=1 allied monster is ready to attack */}
                  {isPlayerActionPhase && anyReadyAttacker && (
                    <button
                      type="button"
                      data-testid="enter-combat-button"
                      onClick={() => runAction({ type: 'ENTER_COMBAT', player: 'player' })}
                      title="Entrar na Fase de Combate"
                      className="group w-full py-2 px-2 rounded-[6px] border border-[#D69254]/80 bg-[linear-gradient(180deg,rgba(56,31,18,0.94)_0%,rgba(28,16,11,0.97)_100%)] hover:border-[#F5C686] hover:bg-[linear-gradient(180deg,rgba(74,40,22,0.95)_0%,rgba(36,20,13,0.98)_100%)] text-[#F4D09B] font-display text-[10.5px] font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_8px_22px_rgba(0,0,0,0.75)] transition-all"
                    >
                      <Swords size={14} className="text-[#E59A54]" />
                      <span>Combate</span>
                    </button>
                  )}

                  {/* Carved metallic End Turn seal (always hosts data-testid="end-turn-button") */}
                  <button
                    type="button"
                    data-testid="end-turn-button"
                    disabled={!isPlayerActionPhase}
                    onClick={() => runAction({ type: 'END_TURN', player: 'player' })}
                    title={
                      isPlayerActionPhase
                        ? 'Encerrar seu turno'
                        : 'Aguardando resolução do turno'
                    }
                    className={`relative w-full py-2.5 px-2 rounded-[6px] border font-display text-[10.5px] font-bold uppercase tracking-[0.13em] flex flex-col items-center justify-center gap-1 shadow-[0_8px_22px_rgba(0,0,0,0.72)] transition-all ${
                      isPlayerActionPhase
                        ? 'border-[#C8A772]/80 bg-[linear-gradient(180deg,rgba(36,30,22,0.95)_0%,rgba(17,15,12,0.98)_100%)] hover:border-[#ECD3A4] text-[#F2E6CE] cursor-pointer'
                        : 'border-[#403A33]/50 bg-[#0D0F13]/72 text-[#6B655B] cursor-not-allowed'
                    }`}
                  >
                    <HollowStarEmblem size={18} />
                    <span>{isPlayerActionPhase ? 'Passar Turno' : 'Rival'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </main>

        {/* §6.3 BOTTOM PLAYER AREA: Portrait+PV+Resources | Full Curved Playable Hand | Physical Deck+Discard (NO footer bar!) */}
        <section
          aria-label="Área do jogador"
          className={`relative z-20 h-[132px] lg:h-[144px] xl:h-[156px] shrink-0 flex items-end justify-between gap-2 lg:gap-4 transition-opacity duration-500 ${
            labelsVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <DuelistHudBadge
            side="player"
            name={player.name}
            deckName={player.deckName}
            pv={player.pv}
            maxPv={MAX_PV}
            normalSummonsUsed={player.normalSummonsUsed}
            maxNormalSummons={player.maxNormalSummons}
            bonusActionUsed={player.bonusActionUsed}
            isActiveSide={activeSide === 'player'}
            introReady={isIntroReady}
            pvDeltas={pvDeltas.player}
            portraitReaction={portraitReaction.player}
            dialogueLine={activeBubbles.player}
            reducedMotion={reducedMotion}
            pvAnchorRef={(el) => {
              zoneRefs.current['player-pv'] = el as HTMLDivElement | null;
            }}
          />

          {/* §8.1 Curved Player Hand (arc clamped <=20px, lifts selected -22px / hover -13px, horizontal scroll escape) */}
          <div
            ref={(el) => {
              zoneRefs.current['player-hand'] = el;
            }}
            data-testid="player-hand"
            aria-label={`Sua mão: ${player.hand.length} ${player.hand.length === 1 ? 'carta' : 'cartas'}`}
            className="relative flex-1 min-w-0 h-full flex items-end justify-center overflow-x-auto overflow-y-visible px-4 pt-2 pb-1 scrollbar-none"
          >
            {player.hand.length === 0 ? (
              <p className="mb-8 text-[11px] uppercase tracking-[0.18em] text-[#6B6459]">
                Mão vazia
              </p>
            ) : (
              <div className="inline-flex items-end justify-center pb-6">
                {player.hand.map((inst, idx) => {
                  const card = getCard(inst.cardId);
                  const isSelected =
                    selectedHandId === inst.instanceId ||
                    ((mode.kind === 'summon' || mode.kind === 'spell_target') &&
                      mode.handInstanceId === inst.instanceId);
                  const isHovered = hoveredHandId === inst.instanceId;
                  const isPlayable =
                    isPlayerActionPhase &&
                    ((card.category === 'monster' &&
                      player.normalSummonsUsed < player.maxNormalSummons &&
                      COLUMNS.some(
                        (c) => player.monsters[c] === null && !isColumnLockedForSummon(game, 'player', c)
                      )) ||
                      (card.category === 'spell' && canSpellBeActivated(game, 'player', card.id).valid));

                  const isLegalResponseCard =
                    Boolean(playerResponseWindow) &&
                    legalResponses.some((r) => r.instance.instanceId === inst.instanceId);
                  const isDraggable =
                    isIntroReady &&
                    !showPause &&
                    !showRules &&
                    !modalInspectCard &&
                    (isPlayable || isLegalResponseCard);
                  const isBeingDragged = dragState?.instanceId === inst.instanceId;
                  const isDimmedVisual =
                    (isPlayerActionPhase && !isPlayable) ||
                    (Boolean(playerResponseWindow) && !isLegalResponseCard);

                  const arc = computeHandArcTransform(idx, player.hand.length, 'player', {
                    isSelected,
                    isHovered,
                  });

                  return (
                    <div
                      key={inst.instanceId}
                      data-testid={`hand-card-${inst.cardId}`}
                      data-hand-playable={isPlayable || isLegalResponseCard ? 'true' : 'false'}
                      data-hand-selected={isSelected ? 'true' : undefined}
                      onDragStart={(e) => e.preventDefault()}
                      onMouseEnter={(e) => {
                        if (!isIntroReady || dragStateRef.current) return;
                        setHoveredHandId(inst.instanceId);
                        const rect = e.currentTarget.getBoundingClientRect();
                        setHoveredPreview({
                          source: 'hand',
                          instanceId: inst.instanceId,
                          anchorRect: {
                            left: rect.left,
                            top: rect.top,
                            width: rect.width,
                            height: rect.height,
                          },
                        });
                      }}
                      onMouseLeave={() => {
                        setHoveredHandId((cur) => (cur === inst.instanceId ? null : cur));
                        setHoveredPreview((cur) =>
                          cur && cur.source === 'hand' && cur.instanceId === inst.instanceId
                            ? null
                            : cur
                        );
                      }}
                      style={{
                        marginLeft: `${arc.marginLeftPx}px`,
                        transform: `translate3d(0, ${arc.offsetY}px, 0) rotate(${arc.rotateDeg}deg) scale(${arc.scale})`,
                        zIndex: arc.zIndex,
                      }}
                      className={`relative w-[80px] h-[113px] lg:w-[86px] lg:h-[122px] xl:w-[94px] xl:h-[133px] shrink-0 transition-[transform,opacity,filter] duration-200 ease-out origin-bottom ${
                        isBeingDragged
                          ? 'opacity-25'
                          : isDimmedVisual && !isHovered && !isSelected
                          ? 'opacity-100 brightness-[0.84] saturate-[0.76]'
                          : 'opacity-100 brightness-100 saturate-100'
                      }`}
                    >
                      {/* Inline contextual quick-play chip directly above selected playable hand card */}
                      {isSelected && isPlayable && mode.kind === 'idle' && (
                        <button
                          type="button"
                          data-testid="play-selected-card"
                          onClick={(e) => {
                            e.stopPropagation();
                            beginPlayHandCard(inst);
                          }}
                          className="absolute -top-6 left-1/2 -translate-x-1/2 z-[70] px-2 py-0.5 rounded-[3px] bg-[#A85E32] hover:bg-[#C26E3C] border border-[#F2CE90]/85 text-[#0D0E11] font-display text-[9px] font-bold uppercase tracking-[0.1em] whitespace-nowrap cursor-pointer shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
                        >
                          {card.category === 'monster' ? 'Invocar' : 'Ativar'}
                        </button>
                      )}

                      <div
                        ref={(el) => {
                          if (el) {
                            handCardRefs.current[inst.instanceId] = el;
                          } else {
                            delete handCardRefs.current[inst.instanceId];
                          }
                        }}
                        className="absolute inset-0"
                      >
                        <GameCard
                          card={card}
                          size="hand"
                          customArtUrl={customArtMap[card.id]}
                          finishId={getFinishForOwner('player', card.id)}
                          selected={isSelected || isLegalResponseCard}
                          playable={isPlayable || isLegalResponseCard}
                          dimmed={false}
                          reducedMotion={reducedMotion}
                          onPointerDown={(e) => {
                            if (card.isEquipment || card.subType === 'equipment') {
                              const arena = arenaRef.current;
                              const el = handCardRefs.current[inst.instanceId];
                              if (arena && el) {
                                const ar = arena.getBoundingClientRect();
                                const er = el.getBoundingClientRect();
                                lastHandRectRef.current = {
                                  cardId: card.id,
                                  instanceId: inst.instanceId,
                                  left: er.left - ar.left,
                                  top: er.top - ar.top,
                                  width: er.width,
                                  height: er.height,
                                };
                              }
                            }
                            if (!isDraggable || e.button !== 0) return;
                            dragCandidateRef.current = {
                              instanceId: inst.instanceId,
                              cardId: card.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              pointerId: e.pointerId,
                              isResponse: isLegalResponseCard,
                            };
                          }}
                          onClick={() => {
                            if (suppressClickRef.current) return;
                            if (card.isEquipment || card.subType === 'equipment') {
                              const arena = arenaRef.current;
                              const el = handCardRefs.current[inst.instanceId];
                              if (arena && el) {
                                const ar = arena.getBoundingClientRect();
                                const er = el.getBoundingClientRect();
                                lastHandRectRef.current = {
                                  cardId: card.id,
                                  instanceId: inst.instanceId,
                                  left: er.left - ar.left,
                                  top: er.top - ar.top,
                                  width: er.width,
                                  height: er.height,
                                };
                              }
                            }
                            setInspected({ card });
                            if (isLegalResponseCard) {
                              return;
                            }
                            if (selectedHandId === inst.instanceId && isPlayable) {
                              beginPlayHandCard(inst);
                            } else {
                              setSelection((prev) =>
                                toggleSelectedHandCard(prev, inst.instanceId, card.id)
                              );
                              if (mode.kind !== 'idle') setMode({ kind: 'idle' });
                            }
                          }}
                          onDoubleClick={() => {
                            if (isPlayable) beginPlayHandCard(inst);
                            else setModalInspectCard({ card, owner: 'player' });
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* §9 Player Physical Deck & Discard Stacks */}
          <div className="flex items-end gap-2.5 lg:gap-3 shrink-0 pb-5">
            <PhysicalDiscardPile
              side="player"
              cards={player.discard}
              customArtMap={customArtMap}
              disabled={!isIntroReady}
              onOpen={() => setDiscardTab('player')}
              pileRef={(el) => {
                zoneRefs.current['player-discard'] = el as HTMLDivElement | null;
              }}
            />
            <PhysicalDeckPile
              side="player"
              count={player.deck.length}
              shuffling={deckShuffling.player}
              reducedMotion={reducedMotion}
              pileRef={(el) => {
                zoneRefs.current['player-deck'] = el as HTMLDivElement | null;
              }}
            />
          </div>
        </section>
      </div>

      {/* §14 RIGHT INSPECTOR & HISTORY OVERLAY DRAWER (starts CLOSED; NEVER shifts or compresses board!) */}
      {showRail && isIntroReady && (
        <aside
          data-testid="inspector-rail"
          className="fixed top-0 right-0 bottom-0 z-[46] w-[276px] xl:w-[304px] flex flex-col border-l border-[#A88856]/35 bg-[#0C0E13]/96 shadow-[-16px_0_42px_rgba(0,0,0,0.82)] min-h-0"
        >
          <div className="px-3 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <span className="font-display text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7]">
              Crônica & Inspetor
            </span>
            <button
              type="button"
              onClick={() => setShowRail(false)}
              aria-label="Fechar painel lateral"
              className="p-1 rounded-[3px] text-[#9E9585] hover:text-[#F4EFE4] hover:bg-white/6 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
            {/* Live Card Inspector (updates immediately on hover for allied & enemy cards; click pins) */}
            <div className="p-3 border-b border-white/12 space-y-2 shrink-0 max-h-[54%] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-[10px] font-semibold uppercase tracking-wider text-[#9C9588] truncate">
                    Inspetor de Carta
                  </h2>
                  {displayedInspected?.isHoverPreview && (
                    <span
                      className={`text-[9px] uppercase tracking-wider font-medium shrink-0 ${
                        displayedInspected.side === 'ai'
                          ? 'text-[#D99B8C]'
                          : 'text-[#81A7A0]'
                      }`}
                    >
                      {displayedInspected.side === 'ai' ? '· Inimiga' : '· Prévia'}
                    </span>
                  )}
                </div>
                {displayedInspected && (
                  <button
                    type="button"
                    onClick={() =>
                      setModalInspectCard({
                        card: displayedInspected.card,
                        owner: displayedInspected.side ?? 'player',
                        monster: displayedInspected.monster,
                        combatAtk: displayedInspected.combatAtk,
                        fieldCounters: displayedInspected.fieldCounters ?? null,
                      })
                    }
                    className="text-[10px] text-[#F2B45B] hover:underline cursor-pointer shrink-0"
                  >
                    Ampliar
                  </button>
                )}
              </div>

              {displayedInspected ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ArchetypeCrest
                        archetype={displayedInspected.card.archetype}
                        size={13}
                        className="shrink-0"
                      />
                      <h3 className="font-display text-xs font-bold text-[#F4EFE4] truncate">
                        {displayedInspected.card.name}
                      </h3>
                    </div>
                    {displayedInspected.card.baseAtk !== null && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-bold tabular-nums text-[#F2B45B] shrink-0">
                        <AtkBladeIcon size={11} />
                        {displayedInspected.monster
                          ? getCurrentAtk(displayedInspected.monster)
                          : displayedInspected.card.baseAtk}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-[#9C9588]">
                    {ARCHETYPE_META[displayedInspected.card.archetype].label} ·{' '}
                    {getCardFullTypeLine(displayedInspected.card, true)} ·{' '}
                    <span style={{ color: RARITY_META[displayedInspected.card.rarity].color }}>
                      {RARITY_META[displayedInspected.card.rarity].label}
                    </span>
                  </p>
                  {displayedInspected.hostCardName && (
                    <p className="text-[10px] text-[#A9CDC6]">
                      Anexado a: <strong className="font-semibold">{displayedInspected.hostCardName}</strong>
                    </p>
                  )}
                  {displayedInspected.card.triggerText && (
                    <p className="text-[10.5px] text-[#F2B45B] leading-snug">
                      <strong>Gatilho:</strong>{' '}
                      <KeywordText
                        text={displayedInspected.card.triggerText}
                        interactive={true}
                        onOpenGlossary={openGlossary}
                      />
                    </p>
                  )}
                  <p className="text-[10.5px] text-[#D8D0C0] leading-snug">
                    <KeywordText
                      text={displayedInspected.card.effectText}
                      interactive={true}
                      onOpenGlossary={openGlossary}
                    />
                  </p>
                  {displayedInspected.card.downsideText && (
                    <p className="text-[10px] text-[#D99B8C] leading-snug">
                      <KeywordText
                        text={displayedInspected.card.downsideText}
                        interactive={true}
                        onOpenGlossary={openGlossary}
                      />
                    </p>
                  )}
                  <KeywordCalloutStack
                    keywords={extractCardKeywords(displayedInspected.card)}
                    compact={true}
                    maxVisible={3}
                    className="pt-1"
                  />
                  {displayedInspected.card.flavorText && (
                    <p className="text-[9.5px] italic text-[#8F887A] leading-snug pt-1 border-t border-white/6">
                      “{displayedInspected.card.flavorText}”
                    </p>
                  )}
                  {displayedInspected.fieldCounters && displayedInspected.fieldCounters.some((g) => g.count > 0) && (
                    <div className="pt-1 border-t border-white/8 text-[10px] text-[#D8CFC0] space-y-0.5">
                      {displayedInspected.fieldCounters
                        .filter((g) => g.count > 0)
                        .map((g) => (
                          <p key={g.typeId}>
                            Marcadores: <strong className="text-[#F4EFE4]">{formatCounterGroupLabel(g, displayedInspected.card)}</strong>
                          </p>
                        ))}
                    </div>
                  )}
                  {displayedInspected.monster && (() => {
                    const ownerSide = displayedInspected.side ?? 'player';
                    const bd = getAtkBreakdown(displayedInspected.monster, game, ownerSide, {
                      isAttacker: game.activePlayer === ownerSide,
                      activeCombat: game.phase === 'combat',
                    });
                    if (
                      bd.normalModifiers.length === 0 &&
                      bd.combatModifiers.length === 0 &&
                      bd.situationalCombatBonus === 0 &&
                      !bd.currentClampedMax &&
                      !bd.combatClampedMax
                    ) {
                      return null;
                    }
                    return (
                      <div className="pt-1 border-t border-white/8 space-y-0.5 text-[10px] tabular-nums">
                        <p className="text-[#A8A092]">
                          ATK Base {bd.baseAtk} → Atual {bd.finalCurrentAtk}
                          {bd.finalCombatAtk !== bd.finalCurrentAtk ? ` · Combate ${bd.finalCombatAtk}` : ''}
                          {bd.currentClampedMax || bd.combatClampedMax ? ' (máx. 10)' : ''}
                        </p>
                        {bd.normalModifiers.map((m) => (
                          <p key={m.id} className={m.value >= 0 ? 'text-[#F2B45B]' : 'text-[#E06D58]'}>
                            {m.sourceName}: {m.value >= 0 ? `+${m.value}` : m.value} ({m.durationLabel})
                          </p>
                        ))}
                        {bd.combatModifiers.map((m) => (
                          <p key={m.id} className={m.value >= 0 ? 'text-[#81A7A0]' : 'text-[#E06D58]'}>
                            {m.sourceName}: {m.value >= 0 ? `+${m.value}` : m.value} ({m.durationLabel})
                          </p>
                        ))}
                      </div>
                    );
                  })()}
                  {displayedInspected.monster &&
                    displayedInspected.monster.attachedEquipment.length > 0 && (
                      <p className="text-[10px] text-[#C8C0B0] pt-0.5">
                        Equipamentos:{' '}
                        <span className="text-[#F1EBE0]">
                          {displayedInspected.monster.attachedEquipment
                            .map((eq) => getCard(eq.cardId).name)
                            .join(', ')}
                        </span>
                      </p>
                    )}
                </div>
              ) : (
                <p className="text-[11px] text-[#7D766A]">
                  Passe o mouse ou clique em qualquer carta da mão ou do tabuleiro para ler seu texto completo.
                </p>
              )}
            </div>

            {/* Dual-Tab Duel Log: Histórico Completo (100% preserved) & Diálogo */}
            <div className="flex-1 min-h-0 flex flex-col p-3">
              <div className="flex items-center justify-between gap-1 mb-2 shrink-0 border-b border-white/10 pb-1.5">
                <button
                  type="button"
                  data-testid="toggle-full-log-btn"
                  onClick={() => setRailLogTab('log')}
                  className={`flex-1 py-1 text-[10px] font-semibold uppercase tracking-wider border cursor-pointer transition-colors ${
                    railLogTab === 'log'
                      ? 'bg-[#221D16] border-[#F2B45B]/65 text-[#F2B45B]'
                      : 'bg-transparent border-transparent text-[#8E877A] hover:text-[#ECE6D8]'
                  }`}
                >
                  Histórico ({game.log.length})
                </button>
                <button
                  type="button"
                  data-testid="toggle-dialogue-log-btn"
                  onClick={() => setRailLogTab('dialogue')}
                  className={`flex-1 py-1 text-[10px] font-semibold uppercase tracking-wider border cursor-pointer transition-colors ${
                    railLogTab === 'dialogue'
                      ? 'bg-[#172124] border-[#81A7A0]/65 text-[#81A7A0]'
                      : 'bg-transparent border-transparent text-[#8E877A] hover:text-[#ECE6D8]'
                  }`}
                >
                  Diálogo ({dialogueHistory.length})
                </button>
              </div>

              {railLogTab === 'log' ? (
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 text-[10.5px] leading-snug">
                  {[...game.log].reverse().slice(0, 60).map((entry) => {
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
                        {normalizeLogNomenclature(entry.text)}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-[10.5px] leading-snug">
                  {dialogueHistory.length === 0 ? (
                    <p className="text-[11px] text-[#7D766A] py-2">
                      As falas dos duelistas surgem conforme invocações, magias, respostas e combates se resolvem.
                    </p>
                  ) : (
                    dialogueHistory.map((line) => (
                      <div
                        key={line.id}
                        className={`p-2 bg-[#12151B] border-l-2 ${
                          line.speaker === 'player'
                            ? 'border-l-[#81A7A0] border border-white/8'
                            : 'border-l-[#E58A43] border border-white/8'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[9px] mb-0.5">
                          <span
                            className={`font-semibold uppercase tracking-wider ${
                              line.speaker === 'player' ? 'text-[#81A7A0]' : 'text-[#D99B8C]'
                            }`}
                          >
                            {line.speakerName}
                          </span>
                          <span className="text-[#6E6960] tabular-nums">T{line.turn}</span>
                        </div>
                        <p className="text-[#ECE6D8]">{line.text}</p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </aside>
      )}

      {/* Floating enlarged preview card for hovered hand, allied, or enemy board card (wheel-scrollable!) */}
      {showFloatingPreview &&
        resolvedHoverPreview &&
        (() => {
          const hCard = resolvedHoverPreview.card;
          const hKeywords = extractCardKeywords(hCard);
          const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
          const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
          const railW = showRail ? (vw >= 1280 ? 304 : 276) : 0;
          const cardW = 244;
          const cardH = Math.round((cardW * 7.1) / 5);
          const calloutW = 196;
          const isHand = resolvedHoverPreview.source === 'hand';
          const hasCallouts = hKeywords.length > 0 && vw >= 768;

          const handPos = isHand
            ? computeHandPreviewPlacement({
                anchorCenterX:
                  resolvedHoverPreview.anchorRect.left +
                  resolvedHoverPreview.anchorRect.width * 0.5,
                viewportWidth: vw,
                rightRailWidth: railW,
                cardWidth: cardW,
                calloutWidth: calloutW,
                hasCallouts,
              })
            : null;

          const fieldPos = !isHand
            ? computeFieldPreviewPlacement({
                anchorRect: resolvedHoverPreview.anchorRect,
                col: resolvedHoverPreview.col ?? 0,
                viewportWidth: vw,
                viewportHeight: vh,
                rightRailWidth: railW,
                cardWidth: cardW,
                cardHeight: cardH + 28,
                calloutWidth: calloutW,
                hasCallouts,
                topInset: 52,
                bottomInset: vw >= 1280 ? 172 : 156,
              })
            : null;

          const calloutsSide = handPos ? handPos.calloutsSide : fieldPos!.calloutsSide;
          const containerStyle: React.CSSProperties = handPos
            ? { left: `${handPos.cardLeft}px` }
            : { left: `${fieldPos!.cardLeft}px`, top: `${fieldPos!.cardTop}px` };

          const isEnemyField = !isHand && resolvedHoverPreview.side === 'ai';
          const fieldMetaParts: string[] = [];
          if (!isHand && resolvedHoverPreview.col !== null) {
            fieldMetaParts.push(
              `${isEnemyField ? 'Inimiga' : 'Aliada'} · Col. ${resolvedHoverPreview.col + 1}`
            );
          }
          if (resolvedHoverPreview.hostCardName) {
            fieldMetaParts.push(`Em ${resolvedHoverPreview.hostCardName}`);
          } else if (resolvedHoverPreview.monster) {
            const bd = getAtkBreakdown(resolvedHoverPreview.monster, game, resolvedHoverPreview.side, {
              isAttacker: game.activePlayer === resolvedHoverPreview.side,
              activeCombat: game.phase === 'combat',
            });
            const allMods = [...bd.normalModifiers, ...bd.combatModifiers];
            if (allMods.length > 0) {
              fieldMetaParts.push(
                allMods
                  .slice(0, 2)
                  .map((m) => `${m.sourceName} (${m.value >= 0 ? `+${m.value}` : m.value})`)
                  .join(' · ')
              );
            } else if (resolvedHoverPreview.monster.attachedEquipment.length > 0) {
              fieldMetaParts.push(
                `${resolvedHoverPreview.monster.attachedEquipment.length} equip.`
              );
            }
          }
          if (resolvedHoverPreview.counterGroups && resolvedHoverPreview.counterGroups.some((g) => g.count > 0)) {
            fieldMetaParts.push(
              resolvedHoverPreview.counterGroups
                .filter((g) => g.count > 0)
                .map((g) => formatCounterGroupLabel(g, hCard))
                .join(' · ')
            );
          }

          return (
            <div
              data-testid={isHand ? 'hand-hover-preview' : 'field-hover-preview'}
              data-preview-source={resolvedHoverPreview.source}
              data-preview-side={resolvedHoverPreview.side}
              data-preview-card-id={hCard.id}
              style={containerStyle}
              className={`pointer-events-none fixed z-40 ${
                isHand ? 'bottom-[156px] xl:bottom-[172px]' : ''
              }`}
            >
              <div
                style={{ width: `${cardW}px` }}
                className="relative flex flex-col gap-1 drop-shadow-[0_18px_36px_rgba(0,0,0,0.9)]"
              >
                <div className="relative w-full aspect-[5/7.1]">
                  <GameCard
                    card={hCard}
                    size="inspect"
                    textScrollRef={previewScrollRef}
                    customArtUrl={customArtMap[hCard.id]}
                    finishId={getFinishForOwner(resolvedHoverPreview.side, hCard.id)}
                    currentAtk={resolvedHoverPreview.currentAtk ?? undefined}
                    combatAtkDelta={
                      resolvedHoverPreview.currentAtk !== null &&
                      resolvedHoverPreview.combatAtk !== null
                        ? resolvedHoverPreview.combatAtk - resolvedHoverPreview.currentAtk
                        : 0
                    }
                    isReady={resolvedHoverPreview.monster?.isReady}
                    isPreparing={
                      resolvedHoverPreview.monster ? !resolvedHoverPreview.monster.isReady : undefined
                    }
                    isProtectedMove={resolvedHoverPreview.protectedMove}
                    isSuspendedMod={resolvedHoverPreview.monster?.suspendPositiveNextCombat}
                    hasAttacked={resolvedHoverPreview.monster?.hasAttackedThisTurn}
                    counterGroups={resolvedHoverPreview.counterGroups}
                    reducedMotion={true}
                  />
                  {hKeywords.length > 0 && (
                    <div
                      className={`hidden md:block absolute top-1 w-[196px] ${
                        calloutsSide === 'left'
                          ? 'right-[calc(100%+10px)]'
                          : 'left-[calc(100%+10px)]'
                      }`}
                    >
                      <KeywordCalloutStack keywords={hKeywords} compact={true} maxVisible={3} />
                    </div>
                  )}
                </div>

                {(fieldMetaParts.length > 0 || previewScrollState.canScroll) && (
                  <div
                    data-testid="hover-preview-caption"
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-[4px] border text-[9.5px] leading-none bg-[#0D1016]/95 ${
                      isEnemyField
                        ? 'border-[#C98A7A]/55 text-[#E5B8AC]'
                        : 'border-[#C5A46D]/40 text-[#D4CBB8]'
                    }`}
                  >
                    <span className="truncate font-medium">
                      {fieldMetaParts.join(' · ') || 'Texto estendido'}
                    </span>
                    {previewScrollState.canScroll && (
                      <span
                        data-testid="hover-preview-scroll-hint"
                        className="shrink-0 text-[#F2B45B] font-semibold tracking-wide"
                      >
                        {previewScrollState.atTop
                          ? '↓ Scroll p/ ler'
                          : previewScrollState.atBottom
                          ? '↑ Scroll p/ topo'
                          : '⇅ Scroll'}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      {/* §12 Bottom tactical footer bar intentionally removed — hand, PV, piles & contextual actions live directly on the arena table */}

      {/* Floating whole-card drag ghost in canonical 5:7.1 aspect ratio (§8) */}
      {dragState && (
        <div
          data-testid="drag-floating-card"
          style={{
            left: `${dragState.x}px`,
            top: `${dragState.y}px`,
            transform: 'translate(-50%, -56%) rotate(2deg) scale(1.06)',
          }}
          className="pointer-events-none fixed z-[70] w-[96px] xl:w-[108px] aspect-[5/7.1] drop-shadow-[0_22px_34px_rgba(0,0,0,0.9)]"
        >
          <GameCard
            card={getCard(dragState.cardId)}
            size="hand"
            customArtUrl={customArtMap[dragState.cardId]}
            finishId={getFinishForOwner('player', dragState.cardId)}
            playable={Boolean(dragState.overZone || dragState.overGlobal)}
            selected={true}
            reducedMotion={true}
          />
        </div>
      )}

      {/* TRANSIENT FLIP FLYING CARDS LAYER (whole-card 5:7.1 glides & swap arcs, carrying attached equipment) */}
      {flyingCards.length > 0 && (
        <div
          aria-hidden="true"
          data-testid="flying-cards-layer"
          className="pointer-events-none absolute inset-0 z-[35] overflow-hidden"
        >
          {flyingCards.map((fc) => {
            const fcEqs = fc.attachedEquipment ?? [];
            const fcLayout = fcEqs.length > 0 ? computeEquipmentStackLayout(fcEqs.length) : null;
            return (
              <div
                key={fc.id}
                className="absolute anim-fly-card flex items-center justify-center"
                style={
                  {
                    left: `${fc.left}px`,
                    top: `${fc.top}px`,
                    width: `${fc.width}px`,
                    height: `${fc.height}px`,
                    '--fly-dx': `${fc.dx}px`,
                    '--fly-dy': `${fc.dy}px`,
                    '--fly-arc-y': `${fc.arcY}px`,
                    '--fly-dur': `${fc.durationMs}ms`,
                  } as React.CSSProperties
                }
              >
                {fcLayout &&
                  fcEqs.map((eq, idx) => {
                    const slot = fcLayout.slots[idx];
                    if (!slot) return null;
                    return (
                      <div
                        key={eq.instanceId}
                        style={{
                          height: `${slot.heightPct}%`,
                          transform: `translate3d(${slot.offsetX}px, ${slot.offsetY}px, 0)`,
                          zIndex: slot.zIndex,
                        }}
                        className="absolute aspect-[5/7.1] drop-shadow-[0_6px_14px_rgba(0,0,0,0.75)]"
                      >
                        <GameCard
                          card={getCard(eq.cardId)}
                          size="board"
                          customArtUrl={customArtMap[eq.cardId]}
                          finishId={getFinishForOwner(
                            fc.destZoneKey.startsWith('player-') ? 'player' : 'ai',
                            eq.cardId
                          )}
                          reducedMotion={true}
                        />
                      </div>
                    );
                  })}
                <div
                  style={
                    fcLayout && fcLayout.hostShiftX !== 0
                      ? { transform: `translate3d(${fcLayout.hostShiftX}px, 0, 0)` }
                      : undefined
                  }
                  className="relative z-20 w-full h-full"
                >
                  {fc.faceDown ? (
                    <div className="w-full h-full rounded-[4px] overflow-hidden border border-[#8E7454]/70 shadow-[0_10px_20px_rgba(0,0,0,0.8)]">
                      <CardBack className="w-full h-full" />
                    </div>
                  ) : (
                    <GameCard
                      card={getCard(fc.cardId)}
                      size="board"
                      customArtUrl={customArtMap[fc.cardId]}
                      finishId={getFinishForOwner(
                        fc.destZoneKey.startsWith('player-') ? 'player' : 'ai',
                        fc.cardId
                      )}
                      currentAtk={fc.currentAtk}
                      combatAtkDelta={fc.combatAtkDelta}
                      isReady={fc.isReady}
                      reducedMotion={true}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TRANSIENT REAL EQUIPMENT FLIGHT LAYER (Frente 2 §D4: hand/deck -> host staircase slot) */}
      {flyingEquips.length > 0 && (
        <div
          aria-hidden="true"
          data-testid="flying-equips-layer"
          className="pointer-events-none absolute inset-0 z-[36] overflow-hidden"
        >
          {flyingEquips.map((fe) => (
            <div
              key={fe.id}
              data-testid={`flying-equip-${fe.cardId}`}
              className="absolute anim-equip-fly drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]"
              style={
                {
                  left: `${fe.left}px`,
                  top: `${fe.top}px`,
                  width: `${fe.width}px`,
                  height: `${fe.height}px`,
                  '--eq-dx': `${fe.dx}px`,
                  '--eq-dy': `${fe.dy}px`,
                  '--eq-arc-y': `${fe.arcY}px`,
                  '--eq-scale-start': fe.scaleStart,
                  '--eq-scale-end': fe.scaleEnd,
                  '--eq-dur': `${fe.durationMs}ms`,
                } as React.CSSProperties
              }
            >
              <GameCard
                card={getCard(fe.cardId)}
                size="board"
                customArtUrl={customArtMap[fe.cardId]}
                finishId={getFinishForOwner(
                  fe.destZoneKey.startsWith('player-') ? 'player' : 'ai',
                  fe.cardId
                )}
                reducedMotion={true}
              />
            </div>
          ))}
        </div>
      )}

      {/* HYBRID NON-BLOCKING ACTIVATION PRESENTER & FIFO CHAIN QUEUE (Frente 2 §E) */}
      <ActivationPresenter
        active={activationQueue.active}
        pending={activationQueue.pending}
        customArtMap={customArtMap}
        finishId={
          activationQueue.active && activationQueue.active.actorLabel === player.name
            ? getFinishForOwner('player', activationQueue.active.cardId)
            : 'normal'
        }
        durationMs={activeActivationDurationMs}
        reducedMotion={reducedMotion}
      />

      {/* PURE 2D VFX OVERLAY */}
      <VfxOverlay
        ref={vfxRef}
        paused={showPause}
        playbackSpeed={speedFactors.playbackSpeed}
        reducedMotion={reducedMotion}
      />

      {/* RESPONSE WINDOW OVERLAY — sits above hand dock so player can EITHER click OR drag response card (§8) */}
      {playerResponseWindow && (
        <div
          className={`pointer-events-none fixed inset-x-0 top-11 bottom-[152px] xl:bottom-[168px] z-50 flex items-center justify-center p-4 transition-opacity ${
            dragState?.isResponse ? 'opacity-20' : 'opacity-100'
          }`}
        >
          <div
            className={`${
              dragState?.isResponse ? 'pointer-events-none' : 'pointer-events-auto'
            } w-full max-w-xl bg-[#13161D]/96 border border-[#F2B45B]/75 p-4 sm:p-5 space-y-3 shadow-[0_24px_64px_rgba(0,0,0,0.88)]`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ResponseReturnArrowIcon size={26} color="#F2B45B" />
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F2B45B]">
                    Janela de Carta Resposta
                  </h2>
                  <p className="text-[11px] text-[#A8A092]">
                    Clique em Ativar abaixo ou arraste a Carta Resposta destacada da mão até o tabuleiro.
                  </p>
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
                          finishId={getFinishForOwner(discardTab, card.id)}
                          onClick={() => setModalInspectCard({ card, owner: discardTab })}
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

      {/* IN-MATCH GLOSSARY & QUICK RULES MODAL */}
      {showRules && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Glossário e Referência Rápida"
          data-testid="duel-glossary-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/84 p-4"
          onClick={() => setShowRules(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[84vh] flex flex-col bg-[#13161C] border border-[#C5A46D]/40 text-xs text-[#D2CABA] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/12 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="tab-duel-glossary"
                  onClick={() => setRulesTab('glossary')}
                  className={`px-3 py-1 text-xs font-display font-bold border cursor-pointer transition-colors ${
                    rulesTab === 'glossary'
                      ? 'bg-[#282016] border-[#C5A46D] text-[#F6DFB0]'
                      : 'bg-[#181C23] border-white/12 text-[#A8A092] hover:text-[#F4EFE4]'
                  }`}
                >
                  Glossário (10)
                </button>
                <button
                  type="button"
                  data-testid="tab-duel-rules"
                  onClick={() => setRulesTab('rules')}
                  className={`px-3 py-1 text-xs font-display font-bold border cursor-pointer transition-colors ${
                    rulesTab === 'rules'
                      ? 'bg-[#282016] border-[#C5A46D] text-[#F6DFB0]'
                      : 'bg-[#181C23] border-white/12 text-[#A8A092] hover:text-[#F4EFE4]'
                  }`}
                >
                  Regras Rápidas
                </button>
              </div>
              <button
                type="button"
                aria-label="Fechar glossário e regras"
                onClick={() => setShowRules(false)}
                className="p-1 cursor-pointer text-[#A8A092] hover:text-[#F4EFE4]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto">
              {rulesTab === 'glossary' ? (
                <GlossaryDirectory initialHighlightId={glossaryHighlightId} />
              ) : (
                <ul className="space-y-2 list-disc pl-4 leading-relaxed text-[12.5px]">
                  <li>
                    <strong>Zero Mana:</strong> 1 Invocação Normal por turno em uma Zona de Invocação vazia (2 no 1.º turno do 2.º jogador). <strong>Convocar</strong> entra por efeito sem gastar a Invocação Normal.
                  </li>
                  <li>
                    <strong>Invocação vs. Classe:</strong> Invocação é a categoria da unidade; <em>Monstro, Guerreiro, Guardião, Mago, Ladino</em> e <em>Arqueiro</em> são classes.
                  </li>
                  <li>
                    <strong>Preparação:</strong> Invocações sobrevivem a 1 turno completo do oponente antes de atacar ou sofrer <strong>Sacrifício</strong> voluntário.
                  </li>
                  <li>
                    <strong>Combate:</strong> Compara ATK na mesma coluna. Empate destrói ambos (0 dano). Coluna vazia causa dano direto igual ao <strong>ATK total de combate</strong> aos PV.
                  </li>
                  <li>
                    <strong>Mover vs. Reposicionar:</strong> <strong>Mover</strong> vai para coluna vazia (destrói Equipamentos e limpa bônus/penalidades); <strong>Reposicionar</strong> troca duas aliadas ocupadas preservando tudo. Colunas 1 e 4 nunca são adjacentes.
                  </li>
                  <li>
                    <strong>Acúmulo de ATK (0 a 10):</strong> Bônus e penalidades de fontes diferentes se acumulam livremente (máx. 10). Bônus "no próximo combate" só são consumidos em combate real.
                  </li>
                  <li>
                    <strong>Ação Bônus (1×/turno):</strong> Selecione uma Invocação aliada em campo para <strong>Mover</strong> (setas nas colunas adjacentes vazias) ou <strong>Sacrificar</strong> (ícone de chama na própria carta, se Apta, comprando 1 carta).
                  </li>
                </ul>
              )}
            </div>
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
              {roguelikeContext ? (
                <button
                  type="button"
                  onClick={roguelikeContext.onReturnToMap}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-[#1B2028] hover:bg-[#252C37] border border-[#81A7A0]/45 text-xs font-semibold text-[#DCECE8] cursor-pointer"
                >
                  <span>Voltar ao Mapa da Jornada</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowPause(false);
                    onRestartMatch();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>{isTutorial ? 'Reiniciar Tutorial' : 'Reiniciar Duelo'}</span>
                </button>
              )}
              {!isTutorial && (
                <button
                  type="button"
                  onClick={() => {
                    setShowPause(false);
                    runAction({ type: 'FORFEIT', player: 'player' });
                  }}
                  className="w-full py-2.5 bg-[#251717] hover:bg-[#321E1E] border border-[#C98A7A]/45 text-xs text-[#E06D58] cursor-pointer"
                >
                  {roguelikeContext ? 'Desistir (encerra a Jornada · 0 bônus)' : 'Abandonar (0 Pontos)'}
                </button>
              )}
              <button
                type="button"
                onClick={
                  isOnboardingTutorial
                    ? (onSkipTutorial ?? onCompleteTutorial ?? onExitToMenu)
                    : onExitToMenu
                }
                className="w-full py-2 text-xs text-[#A8A092] hover:text-[#F4EFE4] cursor-pointer"
              >
                {isOnboardingTutorial
                  ? 'Ignorar Tutorial e Escolher Deck'
                  : 'Voltar ao Menu Inicial'}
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
                <p className="text-[#8E877A]">Invocações Destruídas</p>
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

            <div className="flex flex-col items-center gap-2">
                {isTutorial ? (
                  <div className="py-2 px-4 bg-[#181B22] border border-[#81A7A0]/45 inline-flex items-center gap-2 text-xs font-semibold text-[#C8DCD7]">
                    <span>0 Pontos · Modo Tutorial (sem alteração na coleção ou histórico)</span>
                  </div>
                ) : (
                  <div className="py-2.5 px-4 bg-[#1A1610] border border-[#F2B45B]/45 inline-flex items-center gap-2 tabular-nums">
                    <PointsCoinIcon size={17} />
                    <span className="text-sm font-bold text-[#F2B45B]">
                      +{finalRewardPoints} Pontos recebidos
                    </span>
                  </div>
                )}
              {roguelikeContext && roguelikeContext.completionBonusAwarded > 0 && (
                <div
                  data-testid="roguelike-bonus-banner"
                  className="py-1.5 px-3.5 bg-[#162421] border border-[#81A7A0]/70 inline-flex items-center gap-1.5 text-xs font-bold text-[#AEE0D6] tabular-nums"
                >
                  <PointsCoinIcon size={14} />
                  <span>+{roguelikeContext.completionBonusAwarded} Pontos · Bônus Jornada Completa!</span>
                </div>
              )}
              {roguelikeContext && game.outcome !== 'player_win' && (
                <p className="text-[11px] text-[#D99B8C]">
                  A Jornada da Estrela Oca foi encerrada sem bônus de conclusão.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              {roguelikeContext ? (
                <button
                  type="button"
                  data-start="true"
                  data-testid="roguelike-return-map-btn"
                  onClick={roguelikeContext.onReturnToMap}
                  className="py-3 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B] text-[#0D0E11] font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  Mapa da Jornada
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestartMatch}
                  className="py-3 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B] text-[#0D0E11] font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  {isTutorial ? 'Reiniciar Tutorial' : 'Jogar Novamente'}
                </button>
              )}
              <button
                type="button"
                onClick={
                  isOnboardingTutorial
                    ? (onCompleteTutorial ?? onExitToMenu)
                    : onExitToMenu
                }
                className="py-3 bg-[#1B2028] hover:bg-[#252C37] border border-white/18 text-xs font-semibold text-[#F4EFE4] cursor-pointer"
              >
                {isOnboardingTutorial ? 'Escolher Deck Inicial' : 'Menu Inicial'}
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
        atkBreakdown={
          modalInspectCard?.monster
            ? getAtkBreakdown(modalInspectCard.monster, game, modalInspectCard.owner ?? 'player', {
                isAttacker: game.activePlayer === (modalInspectCard.owner ?? 'player'),
                activeCombat: game.phase === 'combat',
              })
            : null
        }
        fieldCounters={modalInspectCard?.fieldCounters ?? null}
        equipmentContext={modalInspectCard?.equipmentContext}
        customArtUrl={modalInspectCard ? customArtMap[modalInspectCard.card.id] : undefined}
        finishId={
          modalInspectCard
            ? getFinishForOwner(modalInspectCard.owner, modalInspectCard.card.id)
            : 'normal'
        }
        reducedMotion={reducedMotion}
        onClose={() => {
          setModalInspectCard(null);
          setSelectedEquipmentId(null);
        }}
      />

      {/* §5.2 RPG Duelist Versus presentation (between label reveal and ready) */}
      <DuelistVersusOverlay
        visible={introPhase === 'duelist_versus'}
        fadingOut={versusFadingOut}
        reducedMotion={reducedMotion}
        playerName={player.name}
        playerDeckName={player.deckName}
        opponentName={ai.name}
        opponentDeckName={ai.deckName}
        opponentSubtitle={opponentSubtitle}
      />

      {/* §5.3 Absolute pointer/drag/touch blocker while cinematic battle intro is active */}
      {introPhase !== 'ready' && (
        <div
          data-testid="battle-intro-blocker"
          aria-hidden="true"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDragStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          className="fixed inset-0 z-[115] pointer-events-auto cursor-default bg-transparent"
        />
      )}
    </div>
  );
};
