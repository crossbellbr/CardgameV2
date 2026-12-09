import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARDS, DeckDefinition, STARTER_DECKS } from './data/cards';
import { createMatch } from './engine/engine';
import { createTutorialMatch } from './engine/tutorial';
import {
  getMatchReward,
  openPackTransaction,
  PackType,
  unlockCardFinishTransaction,
  validatePlayableDeck,
} from './engine/economy';
import {
  CardFinishId,
  getCollectorProgress,
  getUnlockedFinishesForCard,
  isValidCardFinishForCard,
} from './data/cardFinishes';
import { generateOpponentDeck } from './engine/deckGenerator';
import {
  canStartRoguelikeNode,
  createRoguelikeRun,
  markRoguelikeNodeActive,
  resolveRoguelikeBattle,
  RoguelikeRunSummary,
} from './engine/roguelike';
import { GameState } from './engine/types';
import {
  claimInitialStarterDeck,
  createDefaultSave,
  loadSaveData,
  markPrologueSeen,
  markTutorialCompleted,
  MatchHistoryRecord,
  parseImportedSaveDetailed,
  PendingPackReveal,
  persistSaveData,
  SaveData,
  UserSettings,
} from './utils/storage';
import {
  clearAllCustomCardArt,
  deleteCustomCardArt,
  loadAllCustomCardArt,
  saveCustomCardArt,
} from './utils/artStorage';
import { soundFx } from './utils/audio';
import { TitleScreen } from './components/TitleScreen';
import { DuelArena, DuelRoguelikeContext } from './components/DuelArena';
import { CollectionAndDecksView } from './components/CollectionAndDecksView';
import { PacksView } from './components/PacksView';
import { ArtStudioView } from './components/ArtStudioView';
import { RoguelikeView } from './components/RoguelikeView';
import { HistoryView, SettingsView, TutorialView } from './components/SecondaryViews';
import { VisualFxLab } from './components/VisualFxLab';
import { BalanceLabView } from './components/BalanceLabView';
import { StarterOnboardingOverlay } from './components/StarterOnboardingOverlay';
import { PrologueIntro } from './components/PrologueIntro';
import { CardFinishSvgDefs } from './components/ShopVisualDefs';
import {
  AppScreen,
  getScreenTransitionDurations,
  SCREEN_TRANSITION_LABELS,
  ScreenTransitionOverlay,
  ScreenTransitionState,
} from './components/ScreenTransitionOverlay';

type Screen = AppScreen;

interface ActiveMatchSession {
  matchId: string;
  initialState: GameState;
  opponentSubtitle?: string;
  isTutorial?: boolean;
  roguelike?: {
    runId: string;
    nodeId: string;
    stage: number;
    nodeLabel: string;
    opponentTitle: string;
    strategyLabel: string;
    isBoss: boolean;
  };
  roguelikeBonusAwarded?: number;
}

function createTutorialSession(): ActiveMatchSession {
  return {
    matchId: `tutorial-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
    initialState: createTutorialMatch(),
    opponentSubtitle: 'Partida Guiada · 11 Fundamentos',
    isTutorial: true,
  };
}

function hasSpecialStartupRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('lab') === '1' ||
    params.get('balance') === '1' ||
    params.get('art') === '1' ||
    params.get('roguelike') === '1' ||
    params.get('autostart') === '1'
  );
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;
  const packLockRef = useRef<boolean>(false);
  const finishLockRef = useRef<boolean>(false);

  const [customArtMap, setCustomArtMap] = useState<Record<number, string>>({});
  const specialStartup = hasSpecialStartupRoute();
  const shouldAutoBootPrologue =
    !save.prologueSeen && !save.onboardingCompleted && !specialStartup;
  const shouldAutoBootTutorial =
    save.prologueSeen && !save.tutorialCompleted && !save.onboardingCompleted && !specialStartup;
  const [screen, setScreen] = useState<Screen>(() =>
    shouldAutoBootPrologue ? 'prologue' : shouldAutoBootTutorial ? 'duel' : 'title'
  );
  const [prologueReplayOnly, setPrologueReplayOnly] = useState<boolean>(false);
  const [transition, setTransition] = useState<ScreenTransitionState>({
    phase: 'idle',
    targetScreen: null,
    label: '',
  });
  const transitionActiveRef = useRef(false);
  const transitionTimersRef = useRef<number[]>([]);
  const [session, setSession] = useState<ActiveMatchSession | null>(() =>
    shouldAutoBootTutorial ? createTutorialSession() : null
  );
  const sessionRef = useRef<ActiveMatchSession | null>(session);
  sessionRef.current = session;
  const [deckErrorNotice, setDeckErrorNotice] = useState<string | null>(null);

  const clearTransitionTimers = useCallback(() => {
    for (const id of transitionTimersRef.current) {
      window.clearTimeout(id);
    }
    transitionTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTransitionTimers();
      transitionActiveRef.current = false;
    };
  }, [clearTransitionTimers]);

  /**
   * Centralized screen transition coordinator (§3).
   * Prevents overlapping/duplicate transitions, swaps destination only while veil is opaque,
   * and clears all timers cleanly. Never used for initial mount boot.
   */
  const navigateToScreen = useCallback(
    (
      target: Screen,
      options?: {
        onCommit?: () => void;
        label?: string;
        allowSameScreen?: boolean;
      }
    ) => {
      if (transitionActiveRef.current) return;
      if (target === screen && !options?.allowSameScreen && !options?.onCommit) return;

      const prefersReduced =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const reduced = Boolean(saveRef.current.settings.reducedMotion || prefersReduced);
      const dur = getScreenTransitionDurations(reduced);
      const label = options?.label ?? SCREEN_TRANSITION_LABELS[target];

      clearTransitionTimers();
      transitionActiveRef.current = true;
      setTransition({ phase: 'exiting', targetScreen: target, label });

      const tHold = window.setTimeout(() => {
        options?.onCommit?.();
        setScreen(target);
        document.body.dataset.state = target === 'duel' ? 'playing' : 'title';
        setTransition({ phase: 'holding', targetScreen: target, label });

        const tEnter = window.setTimeout(() => {
          setTransition({ phase: 'entering', targetScreen: target, label });

          const tDone = window.setTimeout(() => {
            transitionActiveRef.current = false;
            transitionTimersRef.current = [];
            setTransition({ phase: 'idle', targetScreen: null, label: '' });
          }, dur.enterMs);
          transitionTimersRef.current.push(tDone);
        }, dur.holdMs);
        transitionTimersRef.current.push(tEnter);
      }, dur.exitMs);
      transitionTimersRef.current.push(tHold);
    },
    [clearTransitionTimers, screen]
  );

  const allDecks = useMemo<DeckDefinition[]>(
    () => [...STARTER_DECKS, ...save.customDecks],
    [save.customDecks]
  );

  // Sync audio preferences
  useEffect(() => {
    soundFx.configure(save.settings.audioEnabled, save.settings.audioVolume);
  }, [save.settings.audioEnabled, save.settings.audioVolume]);

  // Apply root .reduced-motion helper class when setting is toggled
  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', save.settings.reducedMotion);
  }, [save.settings.reducedMotion]);

  // Persist save changes (also commits lossless v1/v2 -> v3 migration immediately)
  useEffect(() => {
    persistSaveData(save);
  }, [save]);

  // Load IndexedDB custom card art cache on boot
  useEffect(() => {
    let active = true;
    void loadAllCustomCardArt().then((loaded) => {
      if (active) setCustomArtMap(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  // Build and start a fresh quick duel (uses random generated valid 30-card AI deck by default!)
  const startNewDuel = useCallback(
    (
      overridePlayerDeckId?: string,
      forceFirstPlayer?: 'player' | 'ai',
      opts?: { immediate?: boolean }
    ) => {
      if (!opts?.immediate && transitionActiveRef.current) return;
      const current = saveRef.current;
      const decks = [...STARTER_DECKS, ...current.customDecks];
      const pDeck =
        decks.find((d) => d.id === (overridePlayerDeckId ?? current.selectedPlayerDeckId)) ??
        STARTER_DECKS[0];

      const pCheck = validatePlayableDeck(pDeck, current.collection);
      if (!pCheck.valid) {
        setDeckErrorNotice(
          `Deck "${pDeck.name}" não está válido para jogar: ${pCheck.errors[0]}`
        );
        return;
      }

      let aiCards: number[];
      let aiDeckName: string;
      let aiName: string;
      let opponentSubtitle: string | undefined;

      if (current.aiOpponentMode === 'fixed') {
        const aiDeck =
          decks.find((d) => d.id === current.selectedAiDeckId) ?? STARTER_DECKS[1];
        const aiCheck = validatePlayableDeck(aiDeck, current.collection);
        const effectiveAiDeck = aiCheck.valid ? aiDeck : STARTER_DECKS[1];
        aiCards = effectiveAiDeck.cards;
        aiDeckName = effectiveAiDeck.name;
        aiName = 'Guardião da Estrela';
      } else {
        const generated = generateOpponentDeck();
        aiCards = generated.deck.cards;
        aiDeckName = generated.deck.name;
        aiName = generated.name;
        opponentSubtitle = generated.strategyLabel;
      }

      setDeckErrorNotice(null);
      const matchId = `match-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const initialState = createMatch({
        playerDeck: pDeck.cards,
        aiDeck: aiCards,
        playerDeckName: pDeck.name,
        aiDeckName,
        playerName: 'Você',
        aiName,
        forceFirstPlayer,
      });

      const nextSession: ActiveMatchSession = {
        matchId,
        initialState,
        opponentSubtitle,
      };
      if (opts?.immediate) {
        sessionRef.current = nextSession;
        setSession(nextSession);
        setScreen('duel');
        document.body.dataset.state = 'playing';
        return;
      }
      navigateToScreen('duel', {
        allowSameScreen: true,
        onCommit: () => {
          sessionRef.current = nextSession;
          setSession(nextSession);
        },
      });
    },
    [navigateToScreen]
  );

  // Start replayable guided tutorial match (strictly 0 points, 0 cards, 0 save/history mutation)
  const startTutorialMatch = useCallback(() => {
    if (transitionActiveRef.current) return;
    setDeckErrorNotice(null);
    const nextSession = createTutorialSession();
    navigateToScreen('duel', {
      allowSameScreen: true,
      onCommit: () => {
        sessionRef.current = nextSession;
        setSession(nextSession);
      },
    });
  }, [navigateToScreen]);

  // Complete or skip initial guided tutorial -> marks tutorialCompleted and leads into starter deck selection (if not yet claimed)
  const handleCompleteOrSkipTutorial = useCallback(() => {
    setSave((prev) => {
      const next = markTutorialCompleted(prev);
      saveRef.current = next;
      return next;
    });
    navigateToScreen('title', {
      onCommit: () => {
        sessionRef.current = null;
        setSession(null);
      },
    });
  }, [navigateToScreen]);

  // Complete or skip narrative prologue -> in replay returns cleanly to TitleScreen; on first access marks prologueSeen and advances into Tutorial (or Title/Deck selection)
  const handleCompleteOrSkipPrologue = useCallback(() => {
    if (prologueReplayOnly) {
      navigateToScreen('title', {
        onCommit: () => {
          setPrologueReplayOnly(false);
        },
      });
      return;
    }

    const nextSave = markPrologueSeen(saveRef.current);
    saveRef.current = nextSave;
    persistSaveData(nextSave);
    setSave(nextSave);

    if (!nextSave.tutorialCompleted && !nextSave.onboardingCompleted) {
      const tutSession = createTutorialSession();
      navigateToScreen('duel', {
        allowSameScreen: true,
        onCommit: () => {
          sessionRef.current = tutSession;
          setSession(tutSession);
        },
      });
      return;
    }

    navigateToScreen('title', {
      onCommit: () => {
        sessionRef.current = null;
        setSession(null);
      },
    });
  }, [navigateToScreen, prologueReplayOnly]);

  const openPrologueReplay = useCallback(() => {
    navigateToScreen('prologue', {
      onCommit: () => {
        setPrologueReplayOnly(true);
      },
    });
  }, [navigateToScreen]);

  // Roguelike handlers (§11)
  const handleStartNewRoguelikeRun = useCallback((deckId: string) => {
    const current = saveRef.current;
    const decks = [...STARTER_DECKS, ...current.customDecks];
    const pDeck = decks.find((d) => d.id === deckId) ?? STARTER_DECKS[0];
    const check = validatePlayableDeck(pDeck, current.collection);
    if (!check.valid) {
      setDeckErrorNotice(`Deck "${pDeck.name}" não está válido para iniciar jornada: ${check.errors[0]}`);
      return;
    }
    const run = createRoguelikeRun(pDeck.id, pDeck.name);
    setSave((prev) => {
      const next: SaveData = {
        ...prev,
        selectedPlayerDeckId: pDeck.id,
        activeRoguelikeRun: run,
      };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  const handleAbandonRoguelikeRun = useCallback(() => {
    setSave((prev) => {
      if (!prev.activeRoguelikeRun) return prev;
      const run = prev.activeRoguelikeRun;
      const summary: RoguelikeRunSummary = {
        runId: run.runId,
        finishedAt: new Date().toISOString(),
        status: 'failed',
        stagesCleared: run.completedNodeIds.length,
        playerDeckName: run.playerDeckName,
        bonusPointsAwarded: 0,
      };
      const alreadyLogged = prev.roguelikeHistory.some((h) => h.runId === run.runId);
      const next: SaveData = {
        ...prev,
        activeRoguelikeRun: null,
        roguelikeHistory: alreadyLogged
          ? prev.roguelikeHistory
          : [summary, ...prev.roguelikeHistory].slice(0, 40),
      };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  const handleStartRoguelikeBattle = useCallback((nodeId: string) => {
    const current = saveRef.current;
    const run = current.activeRoguelikeRun;
    if (!run || !canStartRoguelikeNode(run, nodeId)) return;
    const node = run.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const decks = [...STARTER_DECKS, ...current.customDecks];
    const pDeck =
      decks.find((d) => d.id === run.playerDeckId) ??
      decks.find((d) => d.id === current.selectedPlayerDeckId) ??
      STARTER_DECKS[0];
    const pCheck = validatePlayableDeck(pDeck, current.collection);
    if (!pCheck.valid) {
      setDeckErrorNotice(`Deck "${pDeck.name}" inválido: ${pCheck.errors[0]}`);
      return;
    }

    const updatedRun = markRoguelikeNodeActive(run, nodeId);
    setSave((prev) => {
      const next: SaveData = { ...prev, activeRoguelikeRun: updatedRun };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });

    const matchId = `rl-${run.runId}-${nodeId}-${Date.now()}`;
    const initialState = createMatch({
      playerDeck: pDeck.cards,
      aiDeck: node.opponent.deck.cards,
      playerDeckName: pDeck.name,
      aiDeckName: node.opponent.deck.name,
      playerName: 'Você',
      aiName: node.opponent.name,
    });

    const nextSession: ActiveMatchSession = {
      matchId,
      initialState,
      opponentSubtitle: node.opponent.strategyLabel,
      roguelike: {
        runId: run.runId,
        nodeId: node.id,
        stage: node.stage,
        nodeLabel: node.label,
        opponentTitle: node.opponent.title,
        strategyLabel: node.opponent.strategyLabel,
        isBoss: node.isBoss,
      },
      roguelikeBonusAwarded: 0,
    };
    navigateToScreen('duel', {
      allowSameScreen: true,
      onCommit: () => {
        sessionRef.current = nextSession;
        setSession(nextSession);
      },
    });
  }, [navigateToScreen]);

  // Internal URL query parameter triggers (?autostart=1, ?lab=1, ?art=1, ?roguelike=1) — initial mount skips artificial transition
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('lab') === '1') {
      setScreen('fx_lab');
      document.body.dataset.state = 'title';
    } else if (params.get('balance') === '1') {
      setScreen('balance_lab');
      document.body.dataset.state = 'title';
    } else if (params.get('art') === '1') {
      setScreen('art_studio');
      document.body.dataset.state = 'title';
    } else if (params.get('roguelike') === '1') {
      setScreen('roguelike');
      document.body.dataset.state = 'title';
    } else if (params.get('autostart') === '1') {
      startNewDuel(undefined, 'player', { immediate: true });
    }
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep body data-state accurate and reset document scroll on screen change
  useEffect(() => {
    document.body.dataset.state = screen === 'duel' ? 'playing' : 'title';
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [screen]);

  const handleClaimStarter = useCallback((starterDeckId: string) => {
    setSave((prev) => {
      const next = claimInitialStarterDeck(prev, starterDeckId);
      saveRef.current = next;
      return next;
    });
  }, []);

  // Transactional match reward + idempotent Roguelike resolution in a single SaveData commit
  const handleMatchFinished = useCallback((matchId: string, finalState: GameState) => {
    const activeSess = sessionRef.current;
    if (activeSess?.isTutorial && activeSess.matchId === matchId) {
      // Guided tutorial never awards points, cards, or writes history/collection/roguelike
      return;
    }
    const rlMeta = activeSess?.matchId === matchId ? activeSess.roguelike : undefined;
    let grantedBonus = 0;

    setSave((prev) => {
      if (prev.processedMatchIds.includes(matchId)) return prev;
      const resultKind: 'win' | 'loss' | 'draw' | 'forfeit' =
        finalState.forfeitedBy === 'player'
          ? 'forfeit'
          : finalState.outcome === 'player_win'
          ? 'win'
          : finalState.outcome === 'draw'
          ? 'draw'
          : 'loss';
      const pointsAwarded = getMatchReward(resultKind);

      let nextRun = prev.activeRoguelikeRun;
      let nextClaimedIds = prev.claimedRoguelikeRunIds;
      let nextRlHistory = prev.roguelikeHistory;

      if (rlMeta && nextRun && nextRun.runId === rlMeta.runId) {
        const res = resolveRoguelikeBattle(
          nextRun,
          rlMeta.nodeId,
          resultKind,
          matchId,
          prev.claimedRoguelikeRunIds
        );
        nextRun = res.nextRun;
        grantedBonus = res.bonusAwarded;
        if (res.newlyClaimedRunId && !nextClaimedIds.includes(res.newlyClaimedRunId)) {
          nextClaimedIds = [...nextClaimedIds, res.newlyClaimedRunId].slice(-200);
        }
        if (
          (nextRun.status === 'completed' || nextRun.status === 'failed') &&
          !nextRlHistory.some((h) => h.runId === nextRun!.runId)
        ) {
          const summary: RoguelikeRunSummary = {
            runId: nextRun.runId,
            finishedAt: nextRun.finishedAt ?? new Date().toISOString(),
            status: nextRun.status,
            stagesCleared: nextRun.completedNodeIds.length,
            playerDeckName: nextRun.playerDeckName,
            bonusPointsAwarded: nextRun.bonusPointsAwarded,
            lastOpponentName: finalState.players.ai.name,
          };
          nextRlHistory = [summary, ...nextRlHistory].slice(0, 40);
        }
      }

      const record: MatchHistoryRecord = {
        id: matchId,
        playedAt: new Date().toISOString(),
        outcome: resultKind,
        playerDeckName: finalState.players.player.deckName,
        aiDeckName: finalState.players.ai.deckName,
        turns: finalState.turnNumber,
        playerFinalPv: finalState.players.player.pv,
        aiFinalPv: finalState.players.ai.pv,
        pointsAwarded: pointsAwarded + grantedBonus,
        reason: finalState.outcomeReason ?? 'Partida encerrada.',
        mode: rlMeta ? 'roguelike' : 'quick',
        roguelikeStage: rlMeta?.stage,
      };

      const next: SaveData = {
        ...prev,
        points: prev.points + pointsAwarded + grantedBonus,
        matchHistory: [record, ...prev.matchHistory].slice(0, 50),
        processedMatchIds: [...prev.processedMatchIds, matchId].slice(-150),
        activeRoguelikeRun: nextRun,
        claimedRoguelikeRunIds: nextClaimedIds,
        roguelikeHistory: nextRlHistory,
      };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });

    if (grantedBonus > 0) {
      setSession((prev) =>
        prev && prev.matchId === matchId
          ? { ...prev, roguelikeBonusAwarded: grantedBonus }
          : prev
      );
    }
  }, []);

  // Atomic synchronous pack purchase & opening (persists points, collection, UR unlocks & pendingPackReveal together)
  const handlePurchasePack = useCallback(
    (packType: PackType, selectedBoosterSlot?: number): PendingPackReveal | null => {
      if (packLockRef.current) return null;
      packLockRef.current = true;
      try {
        const current = saveRef.current;
        if (current.pendingPackReveal) return null;

        const beforeCompleted = new Set(
          getCollectorProgress(current.collection, current.unlockedCardFinishes).completedArchetypes
        );
        const txId = `pack-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
        const openedAt = new Date().toISOString();
        const result = openPackTransaction(
          packType,
          current.points,
          current.collection,
          Math.random,
          txId,
          current.unlockedCardFinishes
        );
        const afterCompleted = getCollectorProgress(
          result.nextCollection,
          result.nextUnlockedCardFinishes
        ).completedArchetypes;
        const newlyCompleted = afterCompleted.filter((a) => !beforeCompleted.has(a));

        const pendingReveal: PendingPackReveal = {
          transactionId: txId,
          packType,
          openedAt,
          pricePaid: result.pricePaid,
          cards: result.cards,
          totalConvertedPoints: result.totalConvertedPoints,
          nextPoints: result.nextPoints,
          unlockedFinishes: result.unlockedFinishes,
          revealedIndices: [],
          torn: false,
          selectedBoosterSlot,
          ...(newlyCompleted.length > 0 ? { completedArchetypes: newlyCompleted } : {}),
        };

        const next: SaveData = {
          ...current,
          points: result.nextPoints,
          collection: result.nextCollection,
          unlockedCardFinishes: result.nextUnlockedCardFinishes,
          pendingPackReveal: pendingReveal,
          packHistory: [
            {
              transactionId: txId,
              packType,
              openedAt,
              pricePaid: result.pricePaid,
              cardIds: result.cards.map((c) => c.cardId),
              convertedPoints: result.totalConvertedPoints,
              ...(result.unlockedFinishes.length > 0
                ? {
                    unlockedFinishes: result.unlockedFinishes.map((u) => ({
                      cardId: u.cardId,
                      finishId: u.finishId,
                    })),
                  }
                : {}),
            },
            ...current.packHistory,
          ].slice(0, 60),
        };
        saveRef.current = next;
        persistSaveData(next);
        setSave(next);
        return pendingReveal;
      } catch {
        return null;
      } finally {
        packLockRef.current = false;
      }
    },
    []
  );

  const handleUpdatePendingReveal = useCallback((nextReveal: PendingPackReveal) => {
    setSave((prev) => {
      if (!prev.pendingPackReveal || prev.pendingPackReveal.transactionId !== nextReveal.transactionId) {
        return prev;
      }
      const next: SaveData = { ...prev, pendingPackReveal: nextReveal };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  const handleClearPendingReveal = useCallback(() => {
    setSave((prev) => {
      if (!prev.pendingPackReveal) return prev;
      const next: SaveData = { ...prev, pendingPackReveal: null };
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  // Select active cosmetic UR finish for a PLAYER card (never affects AI cards)
  const handleSelectCardFinish = useCallback(
    (cardId: number, finishId: CardFinishId | 'normal') => {
      setSave((prev) => {
        const nextSelected = { ...prev.selectedCardFinishes };
        if (finishId === 'normal') {
          delete nextSelected[cardId];
        } else {
          if (!isValidCardFinishForCard(cardId, finishId)) return prev;
          const unlocked = getUnlockedFinishesForCard(cardId, prev.unlockedCardFinishes);
          if (!unlocked.includes(finishId)) return prev;
          nextSelected[cardId] = finishId;
        }
        const next: SaveData = { ...prev, selectedCardFinishes: nextSelected };
        saveRef.current = next;
        persistSaveData(next);
        return next;
      });
    },
    []
  );

  // Atomic 20.000-point cosmetic UR finish unlock (guarded by ref mutex)
  const handleUnlockCardFinish = useCallback(
    (cardId: number, finishId: CardFinishId): { ok: boolean; error?: string } => {
      if (finishLockRef.current) return { ok: false, error: 'Operação em andamento.' };
      finishLockRef.current = true;
      try {
        const current = saveRef.current;
        const result = unlockCardFinishTransaction(
          cardId,
          finishId,
          current.points,
          current.collection,
          current.unlockedCardFinishes
        );
        const next: SaveData = {
          ...current,
          points: result.nextPoints,
          unlockedCardFinishes: result.nextUnlockedCardFinishes,
        };
        saveRef.current = next;
        persistSaveData(next);
        setSave(next);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Falha ao desbloquear variante UR.',
        };
      } finally {
        finishLockRef.current = false;
      }
    },
    []
  );

  // Strictly DEV-only points helper — never writes packHistory, matchHistory, or collection
  const addDevPoints = (amount: number) => {
    if (!import.meta.env.DEV) return;
    if (!Number.isFinite(amount) || amount <= 0) return;
    const current = saveRef.current;
    const next: SaveData = {
      ...current,
      points: Math.min(99_999_999, Math.floor(current.points + amount)),
    };
    saveRef.current = next;
    persistSaveData(next);
    setSave(next);
  };

  const handleUpdateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSave((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const handleSaveCustomDeck = useCallback((deck: DeckDefinition) => {
    setSave((prev) => {
      const check = validatePlayableDeck({ ...deck, isStarter: false }, prev.collection);
      if (!check.valid) return prev;
      const cleanDeck: DeckDefinition = { ...deck, isStarter: false };
      const exists = prev.customDecks.some((d) => d.id === cleanDeck.id);
      const nextCustom = exists
        ? prev.customDecks.map((d) => (d.id === cleanDeck.id ? cleanDeck : d))
        : [...prev.customDecks, cleanDeck];
      const next = { ...prev, customDecks: nextCustom, selectedPlayerDeckId: cleanDeck.id };
      saveRef.current = next;
      return next;
    });
  }, []);

  const handleDeleteCustomDeck = useCallback((deckId: string) => {
    setSave((prev) => {
      const next = {
        ...prev,
        customDecks: prev.customDecks.filter((d) => d.id !== deckId),
        selectedPlayerDeckId:
          prev.selectedPlayerDeckId === deckId ? STARTER_DECKS[0].id : prev.selectedPlayerDeckId,
        selectedAiDeckId:
          prev.selectedAiDeckId === deckId ? STARTER_DECKS[1].id : prev.selectedAiDeckId,
      };
      saveRef.current = next;
      return next;
    });
  }, []);

  const handleSaveCustomArt = useCallback(async (cardId: number, dataUrl: string) => {
    await saveCustomCardArt(cardId, dataUrl);
    setCustomArtMap((prev) => ({ ...prev, [cardId]: dataUrl }));
  }, []);

  const handleDeleteCustomArt = useCallback(async (cardId: number) => {
    await deleteCustomCardArt(cardId);
    setCustomArtMap((prev) => {
      const next = { ...prev };
      delete next[cardId];
      return next;
    });
  }, []);

  const handleClearCustomArt = useCallback(async () => {
    await clearAllCustomCardArt();
    setCustomArtMap({});
  }, []);

  const ownedUniqueCount = useMemo(
    () => CARDS.filter((c) => (save.collection[c.id] ?? 0) > 0).length,
    [save.collection]
  );

  const isTransitioning = transition.phase !== 'idle';

  const renderActiveScreen = () => {
    if (screen === 'prologue') {
      return (
        <PrologueIntro
          isReplayMode={prologueReplayOnly}
          reducedMotion={save.settings.reducedMotion}
          globalTransitionActive={isTransitioning}
          onComplete={handleCompleteOrSkipPrologue}
          onSkip={handleCompleteOrSkipPrologue}
        />
      );
    }

    if (screen === 'duel' && session) {
      const rlContext: DuelRoguelikeContext | undefined = session.roguelike
        ? {
            stage: session.roguelike.stage,
            nodeLabel: session.roguelike.nodeLabel,
            opponentTitle: session.roguelike.opponentTitle,
            strategyLabel: session.roguelike.strategyLabel,
            isBoss: session.roguelike.isBoss,
            completionBonusAwarded: session.roguelikeBonusAwarded ?? 0,
            onReturnToMap: () => navigateToScreen('roguelike'),
          }
        : undefined;

      const isOnboardingTut = Boolean(
        session.isTutorial && !save.tutorialCompleted && !save.onboardingCompleted
      );

      return (
        <DuelArena
          matchId={session.matchId}
          initialState={session.initialState}
          opponentSubtitle={session.opponentSubtitle}
          roguelikeContext={rlContext}
          isTutorial={Boolean(session.isTutorial)}
          isOnboardingTutorial={isOnboardingTut}
          onCompleteTutorial={handleCompleteOrSkipTutorial}
          onSkipTutorial={handleCompleteOrSkipTutorial}
          customArtMap={customArtMap}
          playerUnlockedFinishes={save.unlockedCardFinishes}
          playerSelectedFinishes={save.selectedCardFinishes}
          audioEnabled={save.settings.audioEnabled}
          animationSpeed={save.settings.animationSpeed}
          reducedMotion={save.settings.reducedMotion}
          globalTransitionActive={isTransitioning}
          onToggleAudio={() =>
            handleUpdateSettings({ audioEnabled: !save.settings.audioEnabled })
          }
          onMatchFinished={handleMatchFinished}
          onRestartMatch={() => (session.isTutorial ? startTutorialMatch() : startNewDuel())}
          onExitToMenu={() =>
            isOnboardingTut ? handleCompleteOrSkipTutorial() : navigateToScreen('title')
          }
        />
      );
    }

    if (screen === 'roguelike') {
      return (
        <RoguelikeView
          points={save.points}
          activeRun={save.activeRoguelikeRun}
          history={save.roguelikeHistory}
          availableDecks={allDecks}
          selectedPlayerDeckId={save.selectedPlayerDeckId}
          onSelectPlayerDeck={(id) =>
            setSave((prev) => ({ ...prev, selectedPlayerDeckId: id }))
          }
          onStartNewRun={handleStartNewRoguelikeRun}
          onAbandonRun={handleAbandonRoguelikeRun}
          onStartBattle={handleStartRoguelikeBattle}
          onBack={() => navigateToScreen('title')}
        />
      );
    }

    if (screen === 'collection') {
      return (
        <CollectionAndDecksView
          points={save.points}
          collection={save.collection}
          unlockedCardFinishes={save.unlockedCardFinishes}
          selectedCardFinishes={save.selectedCardFinishes}
          customDecks={save.customDecks}
          selectedPlayerDeckId={save.selectedPlayerDeckId}
          customArtMap={customArtMap}
          reducedMotion={save.settings.reducedMotion}
          onSelectCardFinish={handleSelectCardFinish}
          onUnlockCardFinish={handleUnlockCardFinish}
          onSelectActiveDeck={(id) =>
            setSave((prev) => ({ ...prev, selectedPlayerDeckId: id }))
          }
          onSaveCustomDeck={handleSaveCustomDeck}
          onDeleteCustomDeck={handleDeleteCustomDeck}
          onPlayWithDeck={(id) => {
            setSave((prev) => {
              const next = { ...prev, selectedPlayerDeckId: id };
              saveRef.current = next;
              return next;
            });
            startNewDuel(id);
          }}
          onBack={() => navigateToScreen('title')}
        />
      );
    }

    if (screen === 'packs') {
      return (
        <PacksView
          points={save.points}
          collection={save.collection}
          unlockedCardFinishes={save.unlockedCardFinishes}
          selectedCardFinishes={save.selectedCardFinishes}
          pendingPackReveal={save.pendingPackReveal}
          packHistory={save.packHistory}
          customArtMap={customArtMap}
          reducedMotion={save.settings.reducedMotion}
          onPurchasePack={handlePurchasePack}
          onUpdatePendingReveal={handleUpdatePendingReveal}
          onClearPendingReveal={handleClearPendingReveal}
          onSelectCardFinish={handleSelectCardFinish}
          onUnlockCardFinish={handleUnlockCardFinish}
          onOpenCollection={() => navigateToScreen('collection')}
          onBack={() => navigateToScreen('title')}
          {...(import.meta.env.DEV ? { onDevAddPoints: addDevPoints } : {})}
        />
      );
    }

    if (screen === 'art_studio') {
      return (
        <ArtStudioView
          customArtMap={customArtMap}
          onSaveCustomArt={handleSaveCustomArt}
          onDeleteCustomArt={handleDeleteCustomArt}
          onBack={() => {
            if (window.location.search.includes('art=1')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            navigateToScreen('title');
          }}
        />
      );
    }

    if (screen === 'tutorial') {
      return (
        <TutorialView
          onBack={() => navigateToScreen('title')}
          onStartGuidedTutorial={startTutorialMatch}
        />
      );
    }

    if (screen === 'history') {
      return <HistoryView history={save.matchHistory} onBack={() => navigateToScreen('title')} />;
    }

    if (screen === 'settings') {
      return (
        <SettingsView
          save={save}
          customArtCount={Object.keys(customArtMap).length}
          onUpdateSettings={handleUpdateSettings}
          onImportSave={(json) => {
            const parsed = parseImportedSaveDetailed(json);
            if (!parsed) return { ok: false, warnings: [] };
            saveRef.current = parsed.save;
            setSave(parsed.save);
            return { ok: true, warnings: parsed.warnings };
          }}
          onClearCustomArt={handleClearCustomArt}
          onResetProgress={() => {
            const fresh = createDefaultSave();
            saveRef.current = fresh;
            persistSaveData(fresh);
            setSave(fresh);
            navigateToScreen('prologue', {
              allowSameScreen: true,
              onCommit: () => {
                sessionRef.current = null;
                setSession(null);
                setPrologueReplayOnly(false);
              },
            });
          }}
          onBack={() => navigateToScreen('title')}
        />
      );
    }

    if (screen === 'fx_lab') {
      return (
        <VisualFxLab
          customArtMap={customArtMap}
          reducedMotion={save.settings.reducedMotion}
          onBack={() => {
            if (window.location.search.includes('lab=1')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            navigateToScreen('title');
          }}
        />
      );
    }

    if (screen === 'balance_lab') {
      return (
        <BalanceLabView
          customDecks={save.customDecks}
          onBack={() => {
            if (window.location.search.includes('balance=1')) {
              window.history.replaceState({}, '', window.location.pathname);
            }
            navigateToScreen('title');
          }}
        />
      );
    }

    const activeRoguelikeStage =
      save.activeRoguelikeRun?.status === 'in_progress'
        ? save.activeRoguelikeRun.currentStage
        : null;

    return (
      <>
        <TitleScreen
          points={save.points}
          ownedUniqueCount={ownedUniqueCount}
          allDecks={allDecks}
          selectedPlayerDeckId={save.selectedPlayerDeckId}
          selectedAiDeckId={save.selectedAiDeckId}
          aiOpponentMode={save.aiOpponentMode}
          activeRoguelikeStage={activeRoguelikeStage}
          onSelectPlayerDeck={(id) => {
            setDeckErrorNotice(null);
            setSave((prev) => ({ ...prev, selectedPlayerDeckId: id }));
          }}
          onSelectAiOpponentOption={(val) => {
            if (val === '__random__') {
              setSave((prev) => ({ ...prev, aiOpponentMode: 'random' }));
            } else {
              setSave((prev) => ({
                ...prev,
                aiOpponentMode: 'fixed',
                selectedAiDeckId: val,
              }));
            }
          }}
          onStartDuel={() => startNewDuel()}
          onOpenRoguelike={() => navigateToScreen('roguelike')}
          onOpenCollection={() => navigateToScreen('collection')}
          onOpenPacks={() => navigateToScreen('packs')}
          onOpenPrologue={openPrologueReplay}
          onOpenTutorial={() => navigateToScreen('tutorial')}
          onStartTutorial={startTutorialMatch}
          onOpenHistory={() => navigateToScreen('history')}
          onOpenSettings={() => navigateToScreen('settings')}
          onOpenBalanceLab={() => navigateToScreen('balance_lab')}
          recoveredNotice={save.recoveredFromCorruption}
          onDismissRecoveredNotice={() =>
            setSave((prev) => ({ ...prev, recoveredFromCorruption: false }))
          }
          deckErrorNotice={deckErrorNotice}
          onDismissDeckError={() => setDeckErrorNotice(null)}
        />
        {save.tutorialCompleted && !save.onboardingCompleted && (
          <StarterOnboardingOverlay
            customArtMap={customArtMap}
            reducedMotion={save.settings.reducedMotion}
            onSelectStarter={handleClaimStarter}
          />
        )}
      </>
    );
  };

  const isViewportLocked =
    (screen === 'duel' && Boolean(session)) || screen === 'prologue';

  return (
    <div
      className={
        isViewportLocked
          ? 'relative h-[100dvh] w-full overflow-hidden bg-[#0D0E11]'
          : 'relative min-h-[100dvh] w-full overflow-x-hidden bg-[#0D0E11]'
      }
    >
      <CardFinishSvgDefs />
      <div
        className={isViewportLocked ? 'h-full w-full' : 'min-h-[100dvh] w-full'}
        aria-hidden={isTransitioning ? true : undefined}
        inert={isTransitioning ? true : undefined}
      >
        {renderActiveScreen()}
      </div>
      <ScreenTransitionOverlay
        state={transition}
        reducedMotion={save.settings.reducedMotion}
      />
    </div>
  );
}
