import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  FlaskConical,
  Radar,
  Sliders,
  Square,
  Swords,
  TestTube2,
} from 'lucide-react';
import { DeckDefinition, STARTER_DECKS } from '../data/cards';
import { HollowStarEmblem } from './GameIcons';
import { diffOverrides, ExperimentOverrides } from '../balance/experimentRegistry';
import { AUDIT_PRESET_TABLE, starterToDeckSource } from '../balance/planBuilder';
import { SimulationHandle, startLocalSimulation } from '../balance/runnerClient';
import { cloneScenario, PRESET_SCENARIOS } from '../balance/scenarioBuilder';
import { formatDurationMs } from '../balance/stats';
import {
  AuditConfig,
  BalanceLabReport,
  ControlledConfig,
  ScenarioRunConfig,
  SimulationConfig,
  SimulationProgress,
} from '../balance/types';
import { AuditTab } from './balance/AuditTab';
import { ControlledTab } from './balance/ControlledTab';
import { OverridesTab } from './balance/OverridesTab';
import { ResultsTab } from './balance/ResultsTab';
import { ScenarioTab } from './balance/ScenarioTab';

interface BalanceLabViewProps {
  /** Read-only player custom decks — Balance Lab NEVER mutates SaveData. */
  customDecks: DeckDefinition[];
  onBack: () => void;
}

type LabTab = 'audit' | 'controlled' | 'scenario' | 'overrides' | 'results';

export const BalanceLabView: React.FC<BalanceLabViewProps> = ({ customDecks, onBack }) => {
  const [activeTab, setActiveTab] = useState<LabTab>('audit');
  const [overrides, setOverrides] = useState<ExperimentOverrides>({});

  const [auditConfig, setAuditConfig] = useState<AuditConfig>({
    mode: 'audit',
    scope: 'archetypes',
    preset: 'rapido',
    matchesPerPair: AUDIT_PRESET_TABLE.rapido.archetypes,
    includeStartersInFull: true,
    difficulty: 3,
    baseSeed: 2026,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  });

  const [controlledConfig, setControlledConfig] = useState<ControlledConfig>({
    mode: 'controlled',
    p1: starterToDeckSource(STARTER_DECKS[0].id),
    p2: starterToDeckSource(STARTER_DECKS[2]?.id ?? STARTER_DECKS[1].id),
    mirror: false,
    matchCount: 40,
    firstPlayerPolicy: 'alternate',
    baseSeed: 2026,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  });

  const [scenarioConfig, setScenarioConfig] = useState<ScenarioRunConfig>({
    mode: 'scenario',
    scenario: cloneScenario(PRESET_SCENARIOS[0]),
    matchCount: 10,
    baseSeed: 2026,
    limits: { maxTurns: 60, maxActions: 1500 },
    useOverrides: false,
    compareAB: false,
  });

  const [progress, setProgress] = useState<SimulationProgress | null>(null);
  const [report, setReport] = useState<BalanceLabReport | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const lastRunConfigRef = useRef<SimulationConfig | null>(null);
  const handleRef = useRef<SimulationHandle | null>(null);

  const activeOverrideCount = useMemo(() => diffOverrides(overrides).length, [overrides]);

  // Dispose active Worker cleanly on unmount
  useEffect(() => {
    return () => {
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, []);

  // Automatically enable useOverrides when user adds their first override? Keep explicit toggle,
  // but auto-clear flags if user resets all overrides to 0.
  useEffect(() => {
    if (activeOverrideCount === 0) {
      setAuditConfig((c) => (c.useOverrides || c.compareAB ? { ...c, useOverrides: false, compareAB: false } : c));
      setControlledConfig((c) => (c.useOverrides || c.compareAB ? { ...c, useOverrides: false, compareAB: false } : c));
      setScenarioConfig((c) => (c.useOverrides || c.compareAB ? { ...c, useOverrides: false, compareAB: false } : c));
    }
  }, [activeOverrideCount]);

  const launchSimulation = useCallback(
    (rawConfig: SimulationConfig) => {
      handleRef.current?.dispose();
      setFatalError(null);
      const effectiveConfig: SimulationConfig = {
        ...rawConfig,
        overrides: rawConfig.useOverrides && activeOverrideCount > 0 ? overrides : undefined,
      };
      lastRunConfigRef.current = effectiveConfig;
      setActiveTab('results');

      handleRef.current = startLocalSimulation(effectiveConfig, {
        onProgress: (p) => setProgress(p),
        onComplete: (rep) => {
          setReport(rep);
          handleRef.current = null;
        },
        onError: (msg, partial) => {
          setFatalError(msg);
          if (partial) setReport(partial);
          handleRef.current = null;
        },
      });
    },
    [activeOverrideCount, overrides]
  );

  const handleCancel = () => {
    handleRef.current?.cancel();
  };

  const handleRepeat = () => {
    if (lastRunConfigRef.current) {
      launchSimulation(lastRunConfigRef.current);
    }
  };

  const handleTestWithoutCard = useCallback((cardId: number) => {
    setControlledConfig((prev) => {
      const p1Exc = Array.from(new Set([...(prev.p1.excludeCardIds ?? []), cardId]));
      const p1Inc = (prev.p1.includeCardIds ?? []).filter((id) => id !== cardId);
      return {
        ...prev,
        p1: { ...prev.p1, includeCardIds: p1Inc, excludeCardIds: p1Exc },
      };
    });
    setActiveTab('controlled');
  }, []);

  const isRunning = Boolean(progress?.running);

  const navItems: Array<{
    id: LabTab;
    label: string;
    icon: React.ReactNode;
    badge?: string;
  }> = [
    { id: 'audit', label: 'Auditoria Automática', icon: <Radar size={14} /> },
    { id: 'controlled', label: 'Laboratório Controlado', icon: <Swords size={14} /> },
    { id: 'scenario', label: 'Teste de Cenários', icon: <TestTube2 size={14} /> },
    {
      id: 'overrides',
      label: 'Modificações',
      icon: <Sliders size={14} />,
      badge: activeOverrideCount > 0 ? String(activeOverrideCount) : undefined,
    },
    {
      id: 'results',
      label: 'Resultados & JSON',
      icon: <BarChart3 size={14} />,
      badge: report ? String(report.execution.completedMatches) : undefined,
    },
  ];

  return (
    <div
      data-testid="balance-lab-view"
      className="min-h-[100dvh] w-full overflow-x-hidden bg-[#0D0E11] text-[#ECE6D8] flex flex-col"
    >
      {/* Top header */}
      <header className="shrink-0 px-6 py-3.5 bg-[#121418] border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            data-testid="balance-lab-back-btn"
            onClick={() => {
              handleRef.current?.dispose();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-white/15 text-[#CFC7B7] hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Menu Principal</span>
          </button>
          <div className="flex items-center gap-2.5">
            <HollowStarEmblem size={24} className="shrink-0" />
            <div>
              <h1 className="font-display text-sm sm:text-base font-bold tracking-[0.08em] uppercase text-[#F4EFE4] leading-tight">
                Laboratório de Balanceamento
              </h1>
              <p className="text-[11px] text-[#8E877A]">
                Estrela Oca · 150 cartas / 6 arquétipos · Execução 100% offline (Web Worker local) ·
                Isolado do jogo oficial
              </p>
            </div>
          </div>
        </div>

        {/* Navigation tabs */}
        <nav aria-label="Modos do Laboratório" className="flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`balance-tab-${item.id}`}
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#211B15] border-[#F2B45B]/80 text-[#F4EFE4] font-semibold'
                    : 'bg-transparent border-transparent text-[#ABA394] hover:text-[#F4EFE4] hover:bg-white/[0.04]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge && (
                  <span className="ml-0.5 text-[10px] font-bold tabular-nums text-[#F2B45B]">
                    ({item.badge})
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Live progress strip when running or cancelled */}
      {progress && (progress.running || fatalError) && (
        <div
          data-testid="balance-progress-bar"
          className="shrink-0 px-6 py-2.5 bg-[#171A21] border-b border-white/10 space-y-1.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-4 text-[#ECE6D8]">
              <span className="font-semibold text-[#F2B45B]">
                {progress.cancelled
                  ? 'Cancelando simulação...'
                  : `Simulando em segundo plano: ${progress.processed}/${progress.planned} (${progress.percent.toFixed(0)}%)`}
              </span>
              <span className="text-[#81A7A0]">Concluídas: {progress.completed}</span>
              <span className="text-[#B8B0A0]">Incompletas: {progress.incomplete}</span>
              <span className={progress.errors > 0 ? 'text-[#E06D58]' : 'text-[#B8B0A0]'}>
                Erros: {progress.errors}
              </span>
              <span className="text-[#9E978B]">
                Decorrido: {formatDurationMs(progress.elapsedMs)}
              </span>
              {progress.etaMs !== null && (
                <span className="text-[#9E978B]">
                  ETA: ~{formatDurationMs(progress.etaMs)}
                </span>
              )}
            </div>
            {progress.running && (
              <button
                type="button"
                data-testid="balance-cancel-btn"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] bg-[#2B1615] hover:bg-[#3A1E1C] border border-[#E06D58]/75 text-[#F6CEC6] uppercase tracking-wider font-semibold cursor-pointer"
              >
                <Square size={10} />
                <span>Cancelar (manter parcial)</span>
              </button>
            )}
          </div>
          <div className="h-1.5 w-full bg-[#0D0E11] overflow-hidden">
            <div
              className="h-full bg-[#F2B45B] transition-all duration-150"
              style={{ width: `${Math.max(2, progress.percent)}%` }}
            />
          </div>
          {fatalError && (
            <div className="text-[11px] text-[#E06D58]">Erro fatal do executor: {fatalError}</div>
          )}
        </div>
      )}

      {/* Main scrollable content */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 md:px-10 py-6">
        {activeTab === 'audit' && (
          <AuditTab
            config={auditConfig}
            activeOverrideCount={activeOverrideCount}
            running={isRunning}
            onChange={setAuditConfig}
            onStart={() => launchSimulation(auditConfig)}
          />
        )}
        {activeTab === 'controlled' && (
          <ControlledTab
            config={controlledConfig}
            customDecks={customDecks}
            activeOverrideCount={activeOverrideCount}
            running={isRunning}
            onChange={setControlledConfig}
            onStart={() => launchSimulation(controlledConfig)}
          />
        )}
        {activeTab === 'scenario' && (
          <ScenarioTab
            config={scenarioConfig}
            activeOverrideCount={activeOverrideCount}
            running={isRunning}
            onChange={setScenarioConfig}
            onStart={() => launchSimulation(scenarioConfig)}
          />
        )}
        {activeTab === 'overrides' && (
          <OverridesTab overrides={overrides} onChange={setOverrides} />
        )}
        {activeTab === 'results' && (
          <ResultsTab
            report={report}
            running={isRunning}
            onRepeat={handleRepeat}
            onTestWithoutCard={handleTestWithoutCard}
          />
        )}
      </main>
    </div>
  );
};
