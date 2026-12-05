import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CARDS, DeckDefinition, STARTER_DECKS } from './data/cards';
import { createMatch } from './engine/engine';
import {
  getMatchReward,
  openPackTransaction,
  PackOpenResult,
  PackType,
  validatePlayableDeck,
} from './engine/economy';
import { GameState } from './engine/types';
import {
  claimInitialStarterDeck,
  createDefaultSave,
  loadSaveData,
  MatchHistoryRecord,
  parseImportedSaveDetailed,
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
import { DuelArena } from './components/DuelArena';
import { CollectionAndDecksView } from './components/CollectionAndDecksView';
import { PacksView } from './components/PacksView';
import { ArtStudioView } from './components/ArtStudioView';
import { HistoryView, SettingsView, TutorialView } from './components/SecondaryViews';
import { VisualFxLab } from './components/VisualFxLab';
import { StarterOnboardingOverlay } from './components/StarterOnboardingOverlay';

type Screen =
  | 'title'
  | 'duel'
  | 'collection'
  | 'packs'
  | 'art_studio'
  | 'tutorial'
  | 'history'
  | 'settings'
  | 'fx_lab';

interface ActiveMatchSession {
  matchId: string;
  initialState: GameState;
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;
  const packLockRef = useRef<boolean>(false);

  const [customArtMap, setCustomArtMap] = useState<Record<number, string>>({});
  const [screen, setScreen] = useState<Screen>('title');
  const [session, setSession] = useState<ActiveMatchSession | null>(null);
  const [deckErrorNotice, setDeckErrorNotice] = useState<string | null>(null);

  const allDecks = useMemo<DeckDefinition[]>(
    () => [...STARTER_DECKS, ...save.customDecks],
    [save.customDecks]
  );

  // Sync audio preferences
  useEffect(() => {
    soundFx.configure(save.settings.audioEnabled, save.settings.audioVolume);
  }, [save.settings.audioEnabled, save.settings.audioVolume]);

  // Persist save changes (also commits lossless v1 -> v2 migration immediately)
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

  // Build and start a fresh deterministic duel with strict pre-match deck validation
  const startNewDuel = useCallback(
    (overridePlayerDeckId?: string, forceFirstPlayer?: 'player' | 'ai') => {
      const current = saveRef.current;
      const decks = [...STARTER_DECKS, ...current.customDecks];
      const pDeck =
        decks.find((d) => d.id === (overridePlayerDeckId ?? current.selectedPlayerDeckId)) ??
        STARTER_DECKS[0];
      const aiDeck =
        decks.find((d) => d.id === current.selectedAiDeckId) ?? STARTER_DECKS[1];

      const pCheck = validatePlayableDeck(pDeck, current.collection);
      if (!pCheck.valid) {
        setDeckErrorNotice(
          `Deck "${pDeck.name}" não está válido para jogar: ${pCheck.errors[0]}`
        );
        return;
      }

      const aiCheck = validatePlayableDeck(aiDeck, current.collection);
      const effectiveAiDeck = aiCheck.valid ? aiDeck : STARTER_DECKS[1];

      setDeckErrorNotice(null);
      const matchId = `match-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const initialState = createMatch({
        playerDeck: pDeck.cards,
        aiDeck: effectiveAiDeck.cards,
        playerDeckName: pDeck.name,
        aiDeckName: effectiveAiDeck.name,
        playerName: 'Você',
        aiName: 'Guardião da Estrela',
        forceFirstPlayer,
      });

      setSession({ matchId, initialState });
      setScreen('duel');
      document.body.dataset.state = 'playing';
    },
    []
  );

  // Internal URL query parameter triggers (?autostart=1, ?lab=1, ?art=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('lab') === '1') {
      setScreen('fx_lab');
      document.body.dataset.state = 'title';
    } else if (params.get('art') === '1') {
      setScreen('art_studio');
      document.body.dataset.state = 'title';
    } else if (params.get('autostart') === '1') {
      startNewDuel(undefined, 'player');
    }
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep body data-state accurate outside DuelArena
  useEffect(() => {
    if (screen !== 'duel') {
      document.body.dataset.state = 'title';
    }
  }, [screen]);

  const handleClaimStarter = useCallback((starterDeckId: string) => {
    setSave((prev) => {
      const next = claimInitialStarterDeck(prev, starterDeckId);
      saveRef.current = next;
      return next;
    });
  }, []);

  // Transactional match reward recorder (prevents duplicate rewards via processedMatchIds)
  const handleMatchFinished = useCallback((matchId: string, finalState: GameState) => {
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

      const record: MatchHistoryRecord = {
        id: matchId,
        playedAt: new Date().toISOString(),
        outcome: resultKind,
        playerDeckName: finalState.players.player.deckName,
        aiDeckName: finalState.players.ai.deckName,
        turns: finalState.turnNumber,
        playerFinalPv: finalState.players.player.pv,
        aiFinalPv: finalState.players.ai.pv,
        pointsAwarded,
        reason: finalState.outcomeReason ?? 'Partida encerrada.',
      };

      const next: SaveData = {
        ...prev,
        points: prev.points + pointsAwarded,
        matchHistory: [record, ...prev.matchHistory].slice(0, 50),
        processedMatchIds: [...prev.processedMatchIds, matchId].slice(-100),
      };
      saveRef.current = next;
      return next;
    });
  }, []);

  // Atomic synchronous pack purchase & opening (guarded by saveRef + mutex against double-clicks)
  const handlePurchasePack = useCallback((packType: PackType): PackOpenResult | null => {
    if (packLockRef.current) return null;
    packLockRef.current = true;
    try {
      const current = saveRef.current;
      const txId = `pack-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const result = openPackTransaction(
        packType,
        current.points,
        current.collection,
        Math.random,
        txId
      );
      const next: SaveData = {
        ...current,
        points: result.nextPoints,
        collection: result.nextCollection,
        packHistory: [
          {
            transactionId: txId,
            packType,
            openedAt: new Date().toISOString(),
            pricePaid: result.pricePaid,
            cardIds: result.cards.map((c) => c.cardId),
            convertedPoints: result.totalConvertedPoints,
          },
          ...current.packHistory,
        ].slice(0, 60),
      };
      saveRef.current = next;
      persistSaveData(next);
      setSave(next);
      return result;
    } catch {
      return null;
    } finally {
      packLockRef.current = false;
    }
  }, []);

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

  if (screen === 'duel' && session) {
    return (
      <DuelArena
        matchId={session.matchId}
        initialState={session.initialState}
        customArtMap={customArtMap}
        audioEnabled={save.settings.audioEnabled}
        animationSpeed={save.settings.animationSpeed}
        reducedMotion={save.settings.reducedMotion}
        onToggleAudio={() =>
          handleUpdateSettings({ audioEnabled: !save.settings.audioEnabled })
        }
        onMatchFinished={handleMatchFinished}
        onRestartMatch={() => startNewDuel()}
        onExitToMenu={() => setScreen('title')}
      />
    );
  }

  if (screen === 'collection') {
    return (
      <CollectionAndDecksView
        collection={save.collection}
        customDecks={save.customDecks}
        selectedPlayerDeckId={save.selectedPlayerDeckId}
        customArtMap={customArtMap}
        reducedMotion={save.settings.reducedMotion}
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
        onBack={() => setScreen('title')}
      />
    );
  }

  if (screen === 'packs') {
    return (
      <PacksView
        points={save.points}
        collection={save.collection}
        packHistory={save.packHistory}
        customArtMap={customArtMap}
        onPurchasePack={handlePurchasePack}
        onBack={() => setScreen('title')}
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
          setScreen('title');
        }}
      />
    );
  }

  if (screen === 'tutorial') {
    return <TutorialView onBack={() => setScreen('title')} />;
  }

  if (screen === 'history') {
    return <HistoryView history={save.matchHistory} onBack={() => setScreen('title')} />;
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
          setSave(fresh);
          setScreen('title');
        }}
        onBack={() => setScreen('title')}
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
          setScreen('title');
        }}
      />
    );
  }

  return (
    <>
      <TitleScreen
        points={save.points}
        ownedUniqueCount={ownedUniqueCount}
        allDecks={allDecks}
        selectedPlayerDeckId={save.selectedPlayerDeckId}
        selectedAiDeckId={save.selectedAiDeckId}
        onSelectPlayerDeck={(id) => {
          setDeckErrorNotice(null);
          setSave((prev) => ({ ...prev, selectedPlayerDeckId: id }));
        }}
        onSelectAiDeck={(id) => setSave((prev) => ({ ...prev, selectedAiDeckId: id }))}
        onStartDuel={() => startNewDuel()}
        onOpenCollection={() => setScreen('collection')}
        onOpenPacks={() => setScreen('packs')}
        onOpenTutorial={() => setScreen('tutorial')}
        onOpenHistory={() => setScreen('history')}
        onOpenSettings={() => setScreen('settings')}
        recoveredNotice={save.recoveredFromCorruption}
        onDismissRecoveredNotice={() =>
          setSave((prev) => ({ ...prev, recoveredFromCorruption: false }))
        }
        deckErrorNotice={deckErrorNotice}
        onDismissDeckError={() => setDeckErrorNotice(null)}
      />
      {!save.onboardingCompleted && (
        <StarterOnboardingOverlay
          customArtMap={customArtMap}
          reducedMotion={save.settings.reducedMotion}
          onSelectStarter={handleClaimStarter}
        />
      )}
    </>
  );
}
