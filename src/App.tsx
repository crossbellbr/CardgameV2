import { useCallback, useEffect, useMemo, useState } from 'react';
import { CARDS, DeckDefinition, STARTER_DECKS } from './data/cards';
import { createMatch } from './engine/engine';
import { getMatchReward, openPackTransaction, PackOpenResult, PackType } from './engine/economy';
import { GameState } from './engine/types';
import {
  createDefaultSave,
  loadSaveData,
  MatchHistoryRecord,
  parseImportedSave,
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
  const [customArtMap, setCustomArtMap] = useState<Record<number, string>>({});
  const [screen, setScreen] = useState<Screen>('title');
  const [session, setSession] = useState<ActiveMatchSession | null>(null);

  const allDecks = useMemo<DeckDefinition[]>(
    () => [...STARTER_DECKS, ...save.customDecks],
    [save.customDecks]
  );

  // Sync audio preferences
  useEffect(() => {
    soundFx.configure(save.settings.audioEnabled, save.settings.audioVolume);
  }, [save.settings.audioEnabled, save.settings.audioVolume]);

  // Persist save changes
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

  // Build and start a fresh deterministic duel
  const startNewDuel = useCallback(
    (overridePlayerDeckId?: string, forceFirstPlayer?: 'player' | 'ai') => {
      const pDeck =
        allDecks.find((d) => d.id === (overridePlayerDeckId ?? save.selectedPlayerDeckId)) ??
        STARTER_DECKS[0];
      const aiDeck =
        allDecks.find((d) => d.id === save.selectedAiDeckId) ?? STARTER_DECKS[1];

      const matchId = `match-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
      const initialState = createMatch({
        playerDeck: pDeck.cards,
        aiDeck: aiDeck.cards,
        playerDeckName: pDeck.name,
        aiDeckName: aiDeck.name,
        playerName: 'Você',
        aiName: 'Guardião da Estrela',
        forceFirstPlayer,
      });

      setSession({ matchId, initialState });
      setScreen('duel');
      document.body.dataset.state = 'playing';
    },
    [allDecks, save.selectedPlayerDeckId, save.selectedAiDeckId]
  );

  // URL query parameter triggers (?autostart=1 and ?lab=1)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('lab') === '1') {
      setScreen('fx_lab');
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

      return {
        ...prev,
        points: prev.points + pointsAwarded,
        matchHistory: [record, ...prev.matchHistory].slice(0, 50),
        processedMatchIds: [...prev.processedMatchIds, matchId].slice(-100),
      };
    });
  }, []);

  // Transactional pack purchase & opening
  const handlePurchasePack = useCallback(
    (packType: PackType): PackOpenResult | null => {
      try {
        const txId = `pack-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
        const result = openPackTransaction(
          packType,
          save.points,
          save.collection,
          Math.random,
          txId
        );
        setSave((prev) => {
          if (prev.packHistory.some((h) => h.transactionId === txId)) return prev;
          return {
            ...prev,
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
              ...prev.packHistory,
            ].slice(0, 60),
          };
        });
        return result;
      } catch {
        return null;
      }
    },
    [save.points, save.collection]
  );

  const handleUpdateSettings = useCallback((patch: Partial<UserSettings>) => {
    setSave((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }, []);

  const handleSaveCustomDeck = useCallback((deck: DeckDefinition) => {
    setSave((prev) => {
      const exists = prev.customDecks.some((d) => d.id === deck.id);
      const nextCustom = exists
        ? prev.customDecks.map((d) => (d.id === deck.id ? deck : d))
        : [...prev.customDecks, deck];
      return { ...prev, customDecks: nextCustom, selectedPlayerDeckId: deck.id };
    });
  }, []);

  const handleDeleteCustomDeck = useCallback((deckId: string) => {
    setSave((prev) => ({
      ...prev,
      customDecks: prev.customDecks.filter((d) => d.id !== deckId),
      selectedPlayerDeckId:
        prev.selectedPlayerDeckId === deckId ? STARTER_DECKS[0].id : prev.selectedPlayerDeckId,
    }));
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
        onSelectActiveDeck={(id) =>
          setSave((prev) => ({ ...prev, selectedPlayerDeckId: id }))
        }
        onSaveCustomDeck={handleSaveCustomDeck}
        onDeleteCustomDeck={handleDeleteCustomDeck}
        onPlayWithDeck={(id) => {
          setSave((prev) => ({ ...prev, selectedPlayerDeckId: id }));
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
        onBack={() => setScreen('title')}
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
          const parsed = parseImportedSave(json);
          if (!parsed) return false;
          setSave(parsed);
          return true;
        }}
        onClearCustomArt={handleClearCustomArt}
        onResetProgress={() => setSave(createDefaultSave())}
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
    <TitleScreen
      points={save.points}
      ownedUniqueCount={ownedUniqueCount}
      allDecks={allDecks}
      selectedPlayerDeckId={save.selectedPlayerDeckId}
      selectedAiDeckId={save.selectedAiDeckId}
      onSelectPlayerDeck={(id) =>
        setSave((prev) => ({ ...prev, selectedPlayerDeckId: id }))
      }
      onSelectAiDeck={(id) => setSave((prev) => ({ ...prev, selectedAiDeckId: id }))}
      onStartDuel={() => startNewDuel()}
      onOpenCollection={() => setScreen('collection')}
      onOpenPacks={() => setScreen('packs')}
      onOpenArtStudio={() => setScreen('art_studio')}
      onOpenTutorial={() => setScreen('tutorial')}
      onOpenHistory={() => setScreen('history')}
      onOpenSettings={() => setScreen('settings')}
      onOpenFxLab={() => setScreen('fx_lab')}
      recoveredNotice={save.recoveredFromCorruption}
      onDismissRecoveredNotice={() =>
        setSave((prev) => ({ ...prev, recoveredFromCorruption: false }))
      }
    />
  );
}
