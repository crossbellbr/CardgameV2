import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  FileCode2,
  FlaskConical,
  RefreshCw,
  X,
} from 'lucide-react';
import { Archetype, CardCategory } from '../../data/cards';
import { serializeBalanceReport } from '../../balance/aggregator';
import { ARCHETYPE_DISPLAY_LABELS } from '../../balance/planBuilder';
import { formatDurationMs, formatPct, formatSignedPct } from '../../balance/stats';
import { BalanceLabReport, CardReportRow, DiagnosticKind } from '../../balance/types';

interface ResultsTabProps {
  report: BalanceLabReport | null;
  running: boolean;
  onRepeat: () => void;
  onTestWithoutCard: (cardId: number) => void;
}

type ResultSubTab =
  | 'overview'
  | 'entities'
  | 'matchups'
  | 'cards'
  | 'responses'
  | 'synergies'
  | 'ab'
  | 'scenario'
  | 'samples';

type CardSortKey =
  | 'id'
  | 'decksIncluded'
  | 'generatorInclusionRate'
  | 'deckWinRate'
  | 'played'
  | 'playRateWhenInHand'
  | 'playedWinRate'
  | 'aiSkippedOpportunities';

const DIAG_LABELS: Record<DiagnosticKind, string> = {
  possible_overpowered: 'Possível força excessiva',
  possible_underpowered: 'Possível fraqueza',
  low_utilization: 'Pouco usada na mão',
  low_opportunity: 'Pouca oportunidade',
  synergy_dependent: 'Dependente de sinergia',
  insufficient_sample: 'Amostra baixa',
  possible_ai_bias: 'Possível viés da IA',
  generator_underpicked: 'Sub-escolhida (gerador)',
  generator_overpicked: 'Sobre-escolhida (gerador)',
  high_impact_low_deck_wr: 'Alto impacto / deck fraco',
  unbalanced_matchup: 'Confronto assimétrico',
  first_player_skew: 'Viés de 1º jogador',
  incomplete_or_errors: 'Incompletas/erros',
  strategy_dependency: 'Dependência concentrada',
};

const DIAG_COLORS: Record<DiagnosticKind, string> = {
  possible_overpowered: 'text-[#F2B45B]',
  possible_underpowered: 'text-[#E06D58]',
  low_utilization: 'text-[#C9A875]',
  low_opportunity: 'text-[#B8B0A0]',
  synergy_dependent: 'text-[#81A7A0]',
  insufficient_sample: 'text-[#7F786D]',
  possible_ai_bias: 'text-[#C89AE0]',
  generator_underpicked: 'text-[#9BA8B8]',
  generator_overpicked: 'text-[#9BA8B8]',
  high_impact_low_deck_wr: 'text-[#81A7A0]',
  unbalanced_matchup: 'text-[#E06D58]',
  first_player_skew: 'text-[#F2B45B]',
  incomplete_or_errors: 'text-[#E06D58]',
  strategy_dependency: 'text-[#F2B45B]',
};

export const ResultsTab: React.FC<ResultsTabProps> = ({
  report,
  running,
  onRepeat,
  onTestWithoutCard,
}) => {
  const [subTab, setSubTab] = useState<ResultSubTab>('overview');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const [showJsonModal, setShowJsonModal] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Card table state
  const [cardSearch, setCardSearch] = useState('');
  const [cardArch, setCardArch] = useState<Archetype | 'all'>('all');
  const [cardCat, setCardCat] = useState<CardCategory | 'all'>('all');
  const [cardDiag, setCardDiag] = useState<DiagnosticKind | 'all'>('all');
  const [cardSort, setCardSort] = useState<CardSortKey>('deckWinRate');
  const [cardSortDir, setCardSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedCard, setSelectedCard] = useState<CardReportRow | null>(null);

  // Single authoritative UTF-8 JSON string shared by Download & Copy!
  const serializedJson = useMemo(() => (report ? serializeBalanceReport(report) : ''), [report]);
  const jsonSizeKb = useMemo(
    () => (serializedJson ? (new TextEncoder().encode(serializedJson).length / 1024).toFixed(1) : '0'),
    [serializedJson]
  );

  const handleDownloadJson = () => {
    if (!report || !serializedJson) return;
    const blob = new Blob([serializedJson], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.meta.reportId}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyJson = async () => {
    if (!serializedJson) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(serializedJson);
        setCopyState('copied');
        setTimeout(() => setCopyState('idle'), 2600);
        return;
      }
    } catch {
      // Fall through to execCommand / selectable textarea fallback
    }
    try {
      const tmp = document.createElement('textarea');
      tmp.value = serializedJson;
      tmp.style.position = 'fixed';
      tmp.style.opacity = '0';
      document.body.appendChild(tmp);
      tmp.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(tmp);
      if (ok) {
        setCopyState('copied');
        setTimeout(() => setCopyState('idle'), 2600);
        return;
      }
    } catch {
      // Open fallback modal
    }
    setCopyState('fallback');
    setShowJsonModal(true);
  };

  const toggleSort = (key: CardSortKey) => {
    if (cardSort === key) {
      setCardSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setCardSort(key);
      setCardSortDir(key === 'id' ? 'asc' : 'desc');
    }
  };

  const filteredCards = useMemo(() => {
    if (!report) return [];
    const q = cardSearch.trim().toLowerCase();
    const list = report.cards.filter((r) => {
      if (cardArch !== 'all' && r.archetype !== cardArch) return false;
      if (cardCat !== 'all' && r.category !== cardCat) return false;
      if (cardDiag !== 'all' && !r.diagnostics.includes(cardDiag)) return false;
      if (q && !r.name.toLowerCase().includes(q) && String(r.id) !== q && `#${r.id}` !== q) {
        return false;
      }
      return true;
    });
    const getVal = (r: CardReportRow): number => {
      switch (cardSort) {
        case 'id':
          return r.id;
        case 'decksIncluded':
          return r.decksIncluded;
        case 'generatorInclusionRate':
          return r.generatorInclusionRate;
        case 'deckWinRate':
          return r.deckWinRate ?? -1;
        case 'played':
          return r.played;
        case 'playRateWhenInHand':
          return r.playRateWhenInHand ?? -1;
        case 'playedWinRate':
          return r.playedWinRate ?? -1;
        case 'aiSkippedOpportunities':
          return r.aiSkippedOpportunities !== null && r.legalOpportunities > 0
            ? r.aiSkippedOpportunities / r.legalOpportunities
            : -1;
      }
    };
    return list.sort((a, b) => {
      const diff = getVal(a) - getVal(b);
      return cardSortDir === 'asc' ? diff : -diff;
    });
  }, [report, cardSearch, cardArch, cardCat, cardDiag, cardSort, cardSortDir]);

  const responseCards = useMemo(
    () => (report ? report.cards.filter((c) => c.category === 'response') : []),
    [report]
  );

  if (!report) {
    return (
      <div className="max-w-3xl py-16 text-center mx-auto space-y-3">
        <FlaskConical size={28} className="mx-auto text-[#8E877A]" />
        <h2 className="font-display text-xl text-[#ECE6D8]">Nenhum relatório gerado ainda</h2>
        <p className="text-xs text-[#9E978B]">
          Execute uma simulação em <strong>Auditoria Automática</strong>,{' '}
          <strong>Laboratório Controlado</strong> ou <strong>Teste de Cenários</strong> para
          visualizar métricas agregadas e exportar o relatório JSON único.
        </p>
      </div>
    );
  }

  const subTabs: Array<{ id: ResultSubTab; label: string; show: boolean }> = [
    { id: 'overview', label: 'Resumo & Alertas', show: true },
    { id: 'entities', label: 'Arquétipos & Estratégias', show: true },
    { id: 'matchups', label: `Confrontos (${report.matchupMatrix.length})`, show: true },
    { id: 'cards', label: `Cartas (${report.cards.length})`, show: true },
    { id: 'responses', label: `Respostas (${responseCards.length})`, show: true },
    { id: 'synergies', label: 'Sinergias', show: true },
    { id: 'ab', label: 'Comparação A/B', show: Boolean(report.abComparison) },
    { id: 'scenario', label: 'Cenário', show: Boolean(report.scenarioSummary) },
    { id: 'samples', label: 'Amostras & IA', show: true },
  ];

  const activeSubTab = subTabs.some((t) => t.id === subTab && t.show) ? subTab : 'overview';
  const wrColor = (wr: number | null) => {
    if (wr === null) return 'text-[#8E877A]';
    if (wr >= 0.56) return 'text-[#81A7A0]';
    if (wr <= 0.44) return 'text-[#E06D58]';
    return 'text-[#ECE6D8]';
  };

  return (
    <div className="space-y-5">
      {/* Top export & repeat bar */}
      <div className="border-b border-white/10 pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 text-[11px] uppercase tracking-[0.16em] text-[#B8B0A0] tabular-nums">
            <span>Modo: {report.config.mode}</span>
            <span>·</span>
            <span>Seed base: {report.seeds.baseSeed}</span>
            <span>·</span>
            <span>{formatDurationMs(report.meta.durationMs)}</span>
            {report.execution.isPartial && (
              <>
                <span>·</span>
                <span className="text-[#F2B45B] font-semibold">RELATÓRIO PARCIAL (CANCELADO)</span>
              </>
            )}
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#F4EFE4] tracking-wide mt-0.5">
            Resultados &amp; Relatório Único
          </h2>
          <p className="text-[11px] text-[#9E978B] tabular-nums mt-0.5">
            ID: {report.meta.reportId} · Catálogo: {report.meta.catalogCount} cartas (
            {report.meta.catalogFingerprint}) · JSON UTF-8: {jsonSizeKb} KB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={running}
            onClick={onRepeat}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-white/18 text-[#ECE6D8] hover:border-white/35 disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw size={13} />
            <span>Repetir</span>
          </button>
          <button
            type="button"
            data-testid="preview-json-btn"
            onClick={() => setShowJsonModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-white/18 text-[#CFC7B7] hover:text-white cursor-pointer"
          >
            <FileCode2 size={13} />
            <span>Ver JSON</span>
          </button>
          <button
            type="button"
            data-testid="copy-report-btn"
            onClick={() => void handleCopyJson()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs bg-[#1A2422] hover:bg-[#22302D] border border-[#81A7A0]/70 text-[#E0F0EC] font-medium cursor-pointer"
          >
            {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
            <span>
              {copyState === 'copied' ? 'Relatório copiado!' : 'Copiar relatório completo'}
            </span>
          </button>
          <button
            type="button"
            data-testid="download-report-btn"
            onClick={handleDownloadJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold uppercase tracking-wider cursor-pointer"
          >
            <Download size={13} />
            <span>Baixar relatório JSON</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1 border-b border-white/10">
        {subTabs
          .filter((t) => t.show)
          .map((t) => {
            const active = activeSubTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`results-subtab-${t.id}`}
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 text-xs border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#F2B45B] text-[#F4EFE4] font-semibold'
                    : 'border-transparent text-[#9E978B] hover:text-[#ECE6D8]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
      </div>

      {/* OVERVIEW */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 tabular-nums">
            <div className="p-3.5 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">Concluídas</div>
              <div className="font-display text-2xl font-bold text-[#F4EFE4] mt-1">
                {report.execution.completedMatches}
              </div>
              <div className="text-[11px] text-[#8E877A]">
                de {report.execution.plannedMatches} planejadas
                {report.abComparison ? ` (${report.abComparison.pairedMatchesCompleted} pares A/B)` : ''}
              </div>
            </div>
            <div className="p-3.5 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                Incompletas / Erros
              </div>
              <div
                className={`font-display text-2xl font-bold mt-1 ${
                  report.execution.errorMatches > 0
                    ? 'text-[#E06D58]'
                    : report.execution.incompleteMatches > 0
                      ? 'text-[#F2B45B]'
                      : 'text-[#81A7A0]'
                }`}
              >
                {report.execution.incompleteMatches} / {report.execution.errorMatches}
              </div>
              <div className="text-[11px] text-[#8E877A]">Separadas dos empates</div>
            </div>
            <div className="p-3.5 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                1º Jogador WR
              </div>
              <div className="font-display text-2xl font-bold text-[#F2B45B] mt-1">
                {formatPct(report.firstPlayerAdvantage.firstPlayerWinRate)}
              </div>
              <div className="text-[11px] text-[#8E877A]">
                IC95% {formatPct(report.firstPlayerAdvantage.firstPlayerWinRateCI95[0], 0)}–
                {formatPct(report.firstPlayerAdvantage.firstPlayerWinRateCI95[1], 0)}
              </div>
            </div>
            <div className="p-3.5 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                Turnos médios
              </div>
              <div className="font-display text-2xl font-bold text-[#F4EFE4] mt-1">
                {report.overall.avgTurns.toFixed(1)}
              </div>
              <div className="text-[11px] text-[#8E877A]">
                {report.overall.avgActions.toFixed(0)} ações/partida
              </div>
            </div>
            <div className="p-3.5 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                Magias / Resp.
              </div>
              <div className="font-display text-2xl font-bold text-[#F4EFE4] mt-1">
                {report.overall.avgSpellsPerMatch.toFixed(1)} /{' '}
                {report.overall.avgResponsesPerMatch.toFixed(1)}
              </div>
              <div className="text-[11px] text-[#8E877A]">média por partida</div>
            </div>
            <div className="p-3.5 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                P1 / P2 / Emp.{report.abComparison ? ' (Base)' : ''}
              </div>
              <div className="text-base font-bold text-[#F4EFE4] mt-2">
                {report.overall.p1Wins} / {report.overall.p2Wins} / {report.overall.draws}
              </div>
              <div className="text-[11px] text-[#8E877A]">
                PV final {report.overall.avgP1RemainingPv.toFixed(1)} ×{' '}
                {report.overall.avgP2RemainingPv.toFixed(1)}
              </div>
            </div>
          </div>

          {/* Alerts */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              Alertas e diagnósticos ({report.warningsAndDiagnostics.alerts.length})
            </h3>
            {report.warningsAndDiagnostics.alerts.length === 0 ? (
              <p className="text-xs text-[#81A7A0] px-4 py-3 bg-[#131E1B] border border-[#81A7A0]/40">
                Nenhum desvio crítico acima dos limiares estatísticos foi disparado nesta amostra.
              </p>
            ) : (
              <div className="border border-white/10 bg-[#13161C] divide-y divide-white/8 text-xs">
                {report.warningsAndDiagnostics.alerts.map((al, i) => (
                  <div key={i} className="px-4 py-2.5 flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span
                        className={`text-[10px] uppercase tracking-wider font-semibold shrink-0 ${
                          al.severity === 'high'
                            ? 'text-[#E06D58]'
                            : al.severity === 'medium'
                              ? 'text-[#F2B45B]'
                              : 'text-[#81A7A0]'
                        }`}
                      >
                        [{al.severity}]
                      </span>
                      <span className="font-semibold text-[#F4EFE4] shrink-0">
                        {al.targetLabel}
                      </span>
                      <span className="text-[#CFC7B7]">{al.message}</span>
                    </div>
                    <span className="text-[11px] text-[#8E877A] tabular-nums">{al.evidence}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Limitations */}
          <section className="p-4 bg-[#14171D] border border-white/10 space-y-1.5">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#9E978B] font-semibold">
              Limitações e ressalvas metodológicas
            </h3>
            <ul className="space-y-1 text-xs text-[#ABA394]">
              {report.warningsAndDiagnostics.limitations.map((lim, i) => (
                <li key={i}>• {lim}</li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* ARCHETYPES & STRATEGIES */}
      {activeSubTab === 'entities' && (
        <div className="space-y-6">
          <section className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              Desempenho por Arquétipo Principal
            </h3>
            <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                  <tr>
                    <th className="px-3.5 py-2.5">Arquétipo</th>
                    <th className="px-3 py-2.5 text-right">Jogos</th>
                    <th className="px-3 py-2.5 text-right">V / D / E</th>
                    <th className="px-3 py-2.5 text-right">Win Rate</th>
                    <th className="px-3 py-2.5 text-right">IC 95%</th>
                    <th className="px-3 py-2.5 text-right">1º Jog.</th>
                    <th className="px-3 py-2.5 text-right">2º Jog.</th>
                    <th className="px-3 py-2.5 text-right">Turnos</th>
                    <th className="px-3 py-2.5 text-right">PV Médio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {report.archetypes.map((a) => (
                    <tr key={a.key} className="hover:bg-white/[0.02]">
                      <td className="px-3.5 py-2 font-medium text-[#F4EFE4]">{a.label}</td>
                      <td className="px-3 py-2 text-right text-[#CFC7B7]">{a.matchesCompleted}</td>
                      <td className="px-3 py-2 text-right text-[#B8B0A0]">
                        {a.wins} / {a.losses} / {a.draws}
                      </td>
                      <td className={`px-3 py-2 text-right font-semibold ${wrColor(a.winRate)}`}>
                        {formatPct(a.winRate)}
                      </td>
                      <td className="px-3 py-2 text-right text-[#8E877A]">
                        {formatPct(a.winRateCI95[0], 0)}–{formatPct(a.winRateCI95[1], 0)}
                      </td>
                      <td className="px-3 py-2 text-right text-[#B8B0A0]">
                        {a.firstPlayerMatches > 0
                          ? formatPct(a.firstPlayerWins / a.firstPlayerMatches, 0)
                          : '—'}
                      </td>
                      <td className="px-3 py-2 text-right text-[#B8B0A0]">
                        {a.secondPlayerMatches > 0
                          ? formatPct(a.secondPlayerWins / a.secondPlayerMatches, 0)
                          : '—'}
                      </td>
                      <td className="px-3 py-2 text-right text-[#B8B0A0]">
                        {a.avgTurns.toFixed(1)}
                      </td>
                      <td className="px-3 py-2 text-right text-[#B8B0A0]">
                        {a.avgRemainingPv.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              Desempenho por Estratégia / Deck (com concentração de dependência)
            </h3>
            <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                  <tr>
                    <th className="px-3.5 py-2.5">Deck / Estratégia</th>
                    <th className="px-3 py-2.5">Tipo</th>
                    <th className="px-3 py-2.5 text-right">Jogos</th>
                    <th className="px-3 py-2.5 text-right">WR</th>
                    <th className="px-3 py-2.5 text-right">IC 95%</th>
                    <th className="px-3 py-2.5 text-right">Turnos</th>
                    <th className="px-3 py-2.5">Maior delta quando jogada</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {report.strategies.map((s) => {
                    const top = s.topDependencyCards?.[0];
                    return (
                      <tr key={s.key} className="hover:bg-white/[0.02]">
                        <td className="px-3.5 py-2 font-medium text-[#F4EFE4]">{s.label}</td>
                        <td className="px-3 py-2 text-[#9E978B] uppercase text-[10px]">{s.kind}</td>
                        <td className="px-3 py-2 text-right text-[#CFC7B7]">
                          {s.matchesCompleted}
                        </td>
                        <td className={`px-3 py-2 text-right font-semibold ${wrColor(s.winRate)}`}>
                          {formatPct(s.winRate)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#8E877A]">
                          {formatPct(s.winRateCI95[0], 0)}–{formatPct(s.winRateCI95[1], 0)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#B8B0A0]">
                          {s.avgTurns.toFixed(1)}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[#B8B0A0]">
                          {top ? (
                            <span className={s.concentrationAlert ? 'text-[#F2B45B]' : ''}>
                              #{top.cardId} {top.name} ({formatSignedPct(top.playWinRateDelta)}, n=
                              {top.playedCount})
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* MATCHUP MATRIX */}
      {activeSubTab === 'matchups' && (
        <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
              <tr>
                <th className="px-3.5 py-2.5">P1</th>
                <th className="px-3 py-2.5">P2</th>
                <th className="px-3 py-2.5 text-right">Concl.</th>
                <th className="px-3 py-2.5 text-right">P1 / P2 / Emp.</th>
                <th className="px-3 py-2.5 text-right">P1 WR</th>
                <th className="px-3 py-2.5 text-right">IC 95%</th>
                <th className="px-3 py-2.5 text-right">Turnos</th>
                <th className="px-3 py-2.5">Sinalização</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {report.matchupMatrix.map((mu) => (
                <tr key={mu.matchupKey} className="hover:bg-white/[0.02]">
                  <td className="px-3.5 py-2 text-[#F4EFE4]">{mu.p1Label}</td>
                  <td className="px-3 py-2 text-[#CFC7B7]">{mu.p2Label}</td>
                  <td className="px-3 py-2 text-right text-[#B8B0A0]">{mu.completed}</td>
                  <td className="px-3 py-2 text-right text-[#B8B0A0]">
                    {mu.p1Wins} / {mu.p2Wins} / {mu.draws}
                  </td>
                  <td className={`px-3 py-2 text-right font-semibold ${wrColor(mu.p1WinRate)}`}>
                    {formatPct(mu.p1WinRate)}
                  </td>
                  <td className="px-3 py-2 text-right text-[#8E877A]">
                    {formatPct(mu.p1WinRateCI95[0], 0)}–{formatPct(mu.p1WinRateCI95[1], 0)}
                  </td>
                  <td className="px-3 py-2 text-right text-[#B8B0A0]">{mu.avgTurns.toFixed(1)}</td>
                  <td className="px-3 py-2 text-[11px]">
                    {mu.unbalancedFlag ? (
                      <span className="text-[#E06D58] font-medium">Assimétrico (≥20 pp)</span>
                    ) : mu.isMirror ? (
                      <span className="text-[#8E877A]">Mirror</span>
                    ) : (
                      <span className="text-[#7F786D]">Normal</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ALL 150 CARDS */}
      {activeSubTab === 'cards' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              data-testid="results-card-search"
              value={cardSearch}
              onChange={(e) => setCardSearch(e.target.value)}
              placeholder="Buscar entre as 150 cartas..."
              className="flex-1 min-w-[200px] px-3 py-1.5 bg-[#121418] border border-white/15 text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none"
            />
            <select
              value={cardArch}
              onChange={(e) => setCardArch(e.target.value as Archetype | 'all')}
              className="px-2.5 py-1.5 bg-[#121418] border border-white/15 text-[#F4EFE4]"
            >
              <option value="all">Arquétipo: Todos</option>
              {(Object.keys(ARCHETYPE_DISPLAY_LABELS) as Archetype[]).map((a) => (
                <option key={a} value={a}>
                  {ARCHETYPE_DISPLAY_LABELS[a]}
                </option>
              ))}
            </select>
            <select
              value={cardCat}
              onChange={(e) => setCardCat(e.target.value as CardCategory | 'all')}
              className="px-2.5 py-1.5 bg-[#121418] border border-white/15 text-[#F4EFE4]"
            >
              <option value="all">Categoria: Todas</option>
              <option value="monster">Invocações</option>
              <option value="spell">Magias</option>
              <option value="response">Respostas</option>
            </select>
            <select
              value={cardDiag}
              onChange={(e) => setCardDiag(e.target.value as DiagnosticKind | 'all')}
              className="px-2.5 py-1.5 bg-[#121418] border border-white/15 text-[#F4EFE4]"
            >
              <option value="all">Diagnóstico: Todos</option>
              {(
                [
                  'possible_overpowered',
                  'possible_underpowered',
                  'high_impact_low_deck_wr',
                  'low_utilization',
                  'low_opportunity',
                  'synergy_dependent',
                  'possible_ai_bias',
                  'generator_underpicked',
                  'generator_overpicked',
                  'insufficient_sample',
                ] as DiagnosticKind[]
              ).map((k) => (
                <option key={k} value={k}>
                  {DIAG_LABELS[k]}
                </option>
              ))}
            </select>
            <span className="text-[#9E978B] tabular-nums ml-auto">
              {filteredCards.length} / {report.cards.length}
            </span>
          </div>

          <p className="text-[11px] text-[#8E877A]">
            Nota: <strong>Incl. Gerador</strong> mede apenas frequência de escolha por{' '}
            <code>deckGenerator.ts</code> (separada de força em jogo). Clique em qualquer linha para
            abrir os detalhes completos da carta.
          </p>

          <div className="overflow-x-auto border border-white/10 bg-[#13161C] max-h-[56vh] overflow-y-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="sticky top-0 bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                <tr>
                  <th className="px-3 py-2 cursor-pointer" onClick={() => toggleSort('id')}>
                    <span className="inline-flex items-center gap-1">
                      Carta <ArrowUpDown size={10} />
                    </span>
                  </th>
                  <th
                    className="px-2.5 py-2 text-right cursor-pointer"
                    onClick={() => toggleSort('generatorInclusionRate')}
                    title="Frequência apenas em decks gerados automaticamente"
                  >
                    Incl. Ger.
                  </th>
                  <th
                    className="px-2.5 py-2 text-right cursor-pointer"
                    onClick={() => toggleSort('decksIncluded')}
                  >
                    Decks (n)
                  </th>
                  <th
                    className="px-2.5 py-2 text-right cursor-pointer"
                    onClick={() => toggleSort('deckWinRate')}
                  >
                    Deck WR
                  </th>
                  <th
                    className="px-2.5 py-2 text-right cursor-pointer"
                    onClick={() => toggleSort('played')}
                  >
                    Jogada
                  </th>
                  <th
                    className="px-2.5 py-2 text-right cursor-pointer"
                    onClick={() => toggleSort('playRateWhenInHand')}
                  >
                    Uso/Mão
                  </th>
                  <th
                    className="px-2.5 py-2 text-right cursor-pointer"
                    onClick={() => toggleSort('playedWinRate')}
                  >
                    WR Jog.
                  </th>
                  <th
                    className="px-2.5 py-2 text-right text-[#7E786E]"
                    title={report.aiBiasSummary.skipMetricNote}
                  >
                    Skip IA
                  </th>
                  <th className="px-2.5 py-2">IA</th>
                  <th className="px-3 py-2">Diagnósticos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8">
                {filteredCards.map((c) => {
                  const skipRate =
                    c.aiSkippedOpportunities !== null && c.legalOpportunities > 0
                      ? c.aiSkippedOpportunities / c.legalOpportunities
                      : null;
                  return (
                    <tr
                      key={c.id}
                      onClick={() => setSelectedCard(c)}
                      className="hover:bg-white/[0.04] cursor-pointer"
                    >
                      <td className="px-3 py-1.5 text-[#F4EFE4] whitespace-nowrap">
                        <span className="text-[#8E877A] mr-1.5">#{c.id}</span>
                        <span>{c.name}</span>
                        {c.experimentalBaseAtk !== null && (
                          <span className="ml-1.5 text-[10px] text-[#F2B45B]">
                            ({c.baseAtk}→{c.experimentalBaseAtk})
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-[#9BA8B8]">
                        {c.generatorDecksObserved > 0
                          ? formatPct(c.generatorInclusionRate, 0)
                          : '—'}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-[#CFC7B7]">{c.decksIncluded}</td>
                      <td
                        className={`px-2.5 py-1.5 text-right font-semibold ${wrColor(c.deckWinRate)}`}
                      >
                        {formatPct(c.deckWinRate)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-[#CFC7B7]">{c.played}</td>
                      <td className="px-2.5 py-1.5 text-right text-[#B8B0A0]">
                        {formatPct(c.playRateWhenInHand, 0)}
                      </td>
                      <td className={`px-2.5 py-1.5 text-right ${wrColor(c.playedWinRate)}`}>
                        {formatPct(c.playedWinRate)}
                      </td>
                      <td
                        className="px-2.5 py-1.5 text-right text-[#7E786E] text-[10px]"
                        title={
                          c.aiSkippedOpportunities === null
                            ? 'Indisponível (clique na carta para ver alternativas não escolhidas e passadas legais)'
                            : undefined
                        }
                      >
                        {c.aiSkippedOpportunities === null ? 'Indisp.' : formatPct(skipRate, 0)}
                      </td>
                      <td className="px-2.5 py-1.5 text-[10px] uppercase text-[#9E978B]">
                        {c.aiCoverage === 'specific'
                          ? 'Espec.'
                          : c.aiCoverage === 'partial'
                            ? 'Parc.'
                            : 'Gen.'}
                      </td>
                      <td className="px-3 py-1.5 text-[11px] max-w-[260px] truncate">
                        {c.diagnostics.length === 0 ? (
                          <span className="text-[#6E685F]">—</span>
                        ) : (
                          c.diagnostics.map((d, i) => (
                            <span key={d} className={DIAG_COLORS[d]}>
                              {i > 0 ? ' · ' : ''}
                              {DIAG_LABELS[d]}
                            </span>
                          ))
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selectedCard && (
            <div className="p-4 bg-[#171B22] border border-[#F2B45B]/50 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-2.5">
                <div>
                  <h4 className="font-display text-base font-semibold text-[#F4EFE4]">
                    #{selectedCard.id} {selectedCard.name}
                  </h4>
                  <p className="text-[11px] text-[#9E978B]">
                    {ARCHETYPE_DISPLAY_LABELS[selectedCard.archetype]} · {selectedCard.category} ·{' '}
                    {selectedCard.rarity}
                    {selectedCard.baseAtk !== null ? ` · ATK base ${selectedCard.baseAtk}` : ''}
                    {selectedCard.experimentalBaseAtk !== null
                      ? ` (Exp.: ${selectedCard.experimentalBaseAtk})`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onTestWithoutCard(selectedCard.id)}
                    className="px-2.5 py-1 text-[11px] border border-[#F2B45B]/60 text-[#F2B45B] hover:bg-[#F2B45B]/10 cursor-pointer"
                  >
                    Testar sem #{selectedCard.id} no Modo B
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCard(null)}
                    className="text-[#B8B0A0] hover:text-white cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums text-[11px]">
                <div>
                  <div className="text-[#8E877A]">Aquisição</div>
                  <div>Mão inicial: {selectedCard.initialHand}</div>
                  <div>Comprada: {selectedCard.drawn}</div>
                  <div>Chegou à mão: {selectedCard.reachedHand}</div>
                  <div>Turnos na mão (méd.): {selectedCard.avgTurnsInHand}</div>
                </div>
                <div>
                  <div className="text-[#8E877A]">Utilização</div>
                  <div>Oportunidades legais: {selectedCard.legalOpportunities}</div>
                  <div>Jogada: {selectedCard.played}</div>
                  <div>Reciclada: {selectedCard.recycled}</div>
                  <div>Alternativa não escolhida: {selectedCard.alternativeNotChosen}</div>
                  <div>Passada ainda legal: {selectedCard.passedWhileLegal}</div>
                  <div className="text-[#8E877A]">
                    Ignorada pela IA:{' '}
                    {selectedCard.aiSkippedOpportunities === null
                      ? 'Indisponível'
                      : selectedCard.aiSkippedOpportunities}
                  </div>
                  <div>Parada no fim: {selectedCard.unusedAtEnd}</div>
                </div>
                <div>
                  <div className="text-[#8E877A]">Efetividade</div>
                  <div>
                    PV dano / cura: {selectedCard.pvDamageDealt} / {selectedCard.pvHealed}
                  </div>
                  <div>
                    Mods apl. / rem.: {selectedCard.modsApplied} / {selectedCard.modsRemoved}
                  </div>
                  <div>
                    Destruídas / Pres.: {selectedCard.monstersDestroyed} /{' '}
                    {selectedCard.monstersPreserved}
                  </div>
                  <div>Cartas compr./busc.: {selectedCard.cardsDrawnOrFetched}</div>
                </div>
                <div>
                  <div className="text-[#8E877A]">Cobertura IA ({selectedCard.aiCoverage})</div>
                  <p className="text-[#CFC7B7] leading-snug">{selectedCard.aiCoverageNote}</p>
                </div>
              </div>
              {selectedCard.diagnosticSummary.length > 0 && (
                <div className="pt-2 border-t border-white/10 text-[11px] text-[#E6D7B8] space-y-0.5">
                  {selectedCard.diagnosticSummary.map((line, i) => (
                    <div key={i}>• {line}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* DEDICATED RESPONSES */}
      {activeSubTab === 'responses' && (
        <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
              <tr>
                <th className="px-3.5 py-2.5">Resposta</th>
                <th className="px-3 py-2.5 text-right">Na mão</th>
                <th className="px-3 py-2.5 text-right">Ev. compat.</th>
                <th className="px-3 py-2.5 text-right">Oport. legais</th>
                <th className="px-3 py-2.5 text-right">Ativadas</th>
                <th className="px-3 py-2.5 text-right">Passadas (IA)</th>
                <th className="px-3 py-2.5 text-right">Taxa ativ.</th>
                <th className="px-3 py-2.5 text-right">Alterou resultado</th>
                <th className="px-3 py-2.5 text-right">Efetividade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {responseCards.map((r) => {
                const m = r.responseMetrics!;
                return (
                  <tr key={r.id} className="hover:bg-white/[0.02]">
                    <td className="px-3.5 py-2 text-[#F4EFE4]">
                      <span className="text-[#8E877A] mr-1.5">#{r.id}</span>
                      {r.name}
                    </td>
                    <td className="px-3 py-2 text-right text-[#CFC7B7]">{m.inHand}</td>
                    <td className="px-3 py-2 text-right text-[#B8B0A0]">{m.compatibleEvents}</td>
                    <td className="px-3 py-2 text-right text-[#CFC7B7]">{m.legalOpportunities}</td>
                    <td className="px-3 py-2 text-right text-[#F2B45B] font-semibold">
                      {m.activated}
                    </td>
                    <td className="px-3 py-2 text-right text-[#9E978B]">{m.passed}</td>
                    <td className="px-3 py-2 text-right text-[#CFC7B7]">
                      {formatPct(m.activationRateWhenLegal, 0)}
                    </td>
                    <td className="px-3 py-2 text-right text-[#81A7A0] font-semibold">
                      {m.changedOutcome}
                    </td>
                    <td className="px-3 py-2 text-right text-[#81A7A0]">
                      {formatPct(m.outcomeChangeRate, 0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* SYNERGIES */}
      {activeSubTab === 'synergies' && (
        <div className="space-y-6">
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 bg-[#191D24] border border-white/12 text-xs text-[#CFC7B7]">
            <AlertTriangle size={14} className="text-[#F2B45B] shrink-0 mt-0.5" />
            <span>{report.synergies.correlationDisclaimer}</span>
          </div>

          <section className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              Melhores pares observados (n mín. = {report.synergies.minPairSample})
            </h3>
            {report.synergies.topPairs.length === 0 ? (
              <p className="text-xs text-[#8E877A]">
                Amostra insuficiente para listar pares acima do mínimo ({report.synergies.minPairSample}{' '}
                co-aparições).
              </p>
            ) : (
              <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                    <tr>
                      <th className="px-3.5 py-2">Par de cartas</th>
                      <th className="px-3 py-2 text-right">Co-deck (n)</th>
                      <th className="px-3 py-2 text-right">WR par</th>
                      <th className="px-3 py-2 text-right">Lift</th>
                      <th className="px-3 py-2 text-right">Em campo</th>
                      <th className="px-3 py-2 text-right">Validar no Modo B</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {report.synergies.topPairs.map((p) => (
                      <tr key={`${p.cardA}-${p.cardB}`}>
                        <td className="px-3.5 py-2 text-[#F4EFE4]">
                          #{p.cardA} {p.cardAName}{' '}
                          <span className="text-[#8E877A]">+</span> #{p.cardB} {p.cardBName}
                          {p.involvesHero && (
                            <span className="ml-1.5 text-[10px] text-[#F2B45B] uppercase">
                              Herói
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right text-[#B8B0A0]">{p.coDeckMatches}</td>
                        <td className={`px-3 py-2 text-right font-semibold ${wrColor(p.coDeckWinRate)}`}>
                          {formatPct(p.coDeckWinRate)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right ${
                            p.liftVsExpected >= 0 ? 'text-[#81A7A0]' : 'text-[#E06D58]'
                          }`}
                        >
                          {formatSignedPct(p.liftVsExpected)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#B8B0A0]">
                          {p.coFieldMatches} ({formatPct(p.coFieldWinRate, 0)})
                        </td>
                        <td className="px-3 py-2 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => onTestWithoutCard(p.cardA)}
                            className="text-[11px] text-[#F2B45B] hover:underline cursor-pointer"
                          >
                            Sem #{p.cardA}
                          </button>
                          <button
                            type="button"
                            onClick={() => onTestWithoutCard(p.cardB)}
                            className="text-[11px] text-[#81A7A0] hover:underline cursor-pointer"
                          >
                            Sem #{p.cardB}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {report.synergies.archetypeCombos.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
                Combinações de Arquétipos
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs tabular-nums">
                {report.synergies.archetypeCombos.map((cb) => (
                  <div
                    key={cb.comboKey}
                    className="px-3.5 py-2.5 bg-[#15181E] border border-white/10 flex items-center justify-between gap-2"
                  >
                    <span className="text-[#ECE6D8] truncate">{cb.label}</span>
                    <span className={`font-semibold shrink-0 ${wrColor(cb.winRate)}`}>
                      {formatPct(cb.winRate)}{' '}
                      <span className="text-[10px] text-[#8E877A]">(n={cb.matches})</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* A/B COMPARISON */}
      {activeSubTab === 'ab' && report.abComparison && (
        <div className="space-y-6">
          <div className="p-3.5 bg-[#201A12] border border-[#F2B45B]/50 text-xs text-[#F2DFBE]">
            {report.abComparison.causalityWarning}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="p-3 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                Pares concluídos
              </div>
              <div className="font-display text-2xl font-bold text-[#F4EFE4] mt-0.5">
                {report.abComparison.pairedMatchesCompleted}
              </div>
            </div>
            <div className="p-3 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                Mesmo desfecho
              </div>
              <div className="font-display text-2xl font-bold text-[#B8B0A0] mt-0.5">
                {report.abComparison.identicalOutcomePairs}
              </div>
            </div>
            <div className="p-3 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                Virou p/ P1
              </div>
              <div className="font-display text-2xl font-bold text-[#81A7A0] mt-0.5">
                {report.abComparison.flippedToP1Win}
              </div>
            </div>
            <div className="p-3 bg-[#15181E] border border-white/10">
              <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
                Virou p/ P2 / Emp.
              </div>
              <div className="font-display text-2xl font-bold text-[#E06D58] mt-0.5">
                {report.abComparison.flippedToP2Win} / {report.abComparison.flippedToDraw}
              </div>
            </div>
          </div>

          <section className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              Deltas Globais (Baseline vs Experimental)
            </h3>
            <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                  <tr>
                    <th className="px-3.5 py-2">Métrica</th>
                    <th className="px-3 py-2 text-right">Baseline</th>
                    <th className="px-3 py-2 text-right">Experimental</th>
                    <th className="px-3 py-2 text-right">Diff abs.</th>
                    <th className="px-3 py-2 text-right">Diff %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {Object.values(report.abComparison.overall).map((row) => {
                    const isRate = row.key.includes('Rate');
                    return (
                      <tr key={row.key}>
                        <td className="px-3.5 py-2 text-[#F4EFE4]">{row.label}</td>
                        <td className="px-3 py-2 text-right text-[#B8B0A0]">
                          {isRate ? formatPct(row.baselineValue) : row.baselineValue.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#F4EFE4]">
                          {isRate
                            ? formatPct(row.experimentalValue)
                            : row.experimentalValue.toFixed(2)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            row.absDiff > 0
                              ? 'text-[#81A7A0]'
                              : row.absDiff < 0
                                ? 'text-[#E06D58]'
                                : 'text-[#8E877A]'
                          }`}
                        >
                          {isRate
                            ? formatSignedPct(row.absDiff)
                            : `${row.absDiff > 0 ? '+' : ''}${row.absDiff.toFixed(2)}`}
                        </td>
                        <td className="px-3 py-2 text-right text-[#9E978B]">
                          {row.pctDiff !== null
                            ? `${row.pctDiff > 0 ? '+' : ''}${(row.pctDiff * 100).toFixed(1)}%`
                            : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {report.abComparison.modifiedCardsDeltas.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
                Impacto nas Cartas Modificadas
              </h3>
              <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                    <tr>
                      <th className="px-3.5 py-2">Carta</th>
                      <th className="px-3 py-2 text-right">Jogada (Base → Exp)</th>
                      <th className="px-3 py-2 text-right">Deck WR (Base → Exp)</th>
                      <th className="px-3 py-2 text-right">Delta WR</th>
                      <th className="px-3 py-2 text-right">WR Jogada (Delta)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {report.abComparison.modifiedCardsDeltas.map((d) => (
                      <tr key={d.cardId}>
                        <td className="px-3.5 py-2 text-[#F4EFE4]">
                          #{d.cardId} {d.name}
                        </td>
                        <td className="px-3 py-2 text-right text-[#CFC7B7]">
                          {d.baselinePlayed} → {d.experimentalPlayed} (
                          {d.playedDiff >= 0 ? `+${d.playedDiff}` : d.playedDiff})
                        </td>
                        <td className="px-3 py-2 text-right text-[#CFC7B7]">
                          {formatPct(d.baselineDeckWR)} → {formatPct(d.experimentalDeckWR)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            (d.deckWRDiff ?? 0) > 0
                              ? 'text-[#81A7A0]'
                              : (d.deckWRDiff ?? 0) < 0
                                ? 'text-[#E06D58]'
                                : 'text-[#8E877A]'
                          }`}
                        >
                          {formatSignedPct(d.deckWRDiff)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#B8B0A0]">
                          {formatSignedPct(d.playedWRDiff)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* SCENARIO SUMMARY */}
      {activeSubTab === 'scenario' && report.scenarioSummary && (
        <div className="space-y-5">
          <div className="p-4 bg-[#15181E] border border-white/10 space-y-1">
            <h3 className="font-display text-lg text-[#F4EFE4]">
              {report.scenarioSummary.scenarioName}
            </h3>
            <p className="text-xs text-[#ABA394]">{report.scenarioSummary.description}</p>
            <div className="flex flex-wrap gap-6 pt-2 text-xs tabular-nums text-[#ECE6D8]">
              <span>Execuções: {report.scenarioSummary.runsCompleted}</span>
              <span className="text-[#81A7A0]">P1: {report.scenarioSummary.p1Wins}</span>
              <span className="text-[#E06D58]">P2: {report.scenarioSummary.p2Wins}</span>
              <span className="text-[#B8B0A0]">Empates: {report.scenarioSummary.draws}</span>
              <span>Turnos decorridos (méd.): {report.scenarioSummary.avgTurnsElapsed}</span>
              <span>
                PV final (méd.): {report.scenarioSummary.avgP1FinalPv} ×{' '}
                {report.scenarioSummary.avgP2FinalPv}
              </span>
            </div>
          </div>

          {report.scenarioSummary.focusCards.length > 0 && (
            <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                  <tr>
                    <th className="px-3.5 py-2">Carta em foco</th>
                    <th className="px-3 py-2 text-right">Jogada</th>
                    <th className="px-3 py-2 text-right">Efeitos res.</th>
                    <th className="px-3 py-2 text-right">Oport. Resp.</th>
                    <th className="px-3 py-2 text-right">Resp. ativada</th>
                    <th className="px-3 py-2 text-right">Alterou resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {report.scenarioSummary.focusCards.map((fc) => (
                    <tr key={fc.cardId}>
                      <td className="px-3.5 py-2 text-[#F4EFE4]">
                        #{fc.cardId} {fc.name}
                      </td>
                      <td className="px-3 py-2 text-right text-[#CFC7B7]">{fc.played}</td>
                      <td className="px-3 py-2 text-right text-[#B8B0A0]">{fc.resolved}</td>
                      <td className="px-3 py-2 text-right text-[#B8B0A0]">
                        {fc.respOpportunities}
                      </td>
                      <td className="px-3 py-2 text-right text-[#F2B45B]">{fc.respActivated}</td>
                      <td className="px-3 py-2 text-right text-[#81A7A0]">
                        {fc.respChangedOutcome + fc.combatOutcomeChanged}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SAMPLES & AI BIAS */}
      {activeSubTab === 'samples' && (
        <div className="space-y-6">
          <section className="p-4 bg-[#15181E] border border-white/10 space-y-2 text-xs">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              Cobertura da IA Local Oficial (150 cartas)
            </h3>
            <div className="flex flex-wrap gap-6 tabular-nums text-[#ECE6D8]">
              <span>
                Específica: <strong className="text-[#81A7A0]">{report.aiBiasSummary.specificCount}</strong>
              </span>
              <span>
                Parcial: <strong className="text-[#F2B45B]">{report.aiBiasSummary.partialCount}</strong>
              </span>
              <span>
                Genérica: <strong className="text-[#E06D58]">{report.aiBiasSummary.genericCount}</strong>
              </span>
            </div>
            <ul className="space-y-1 text-[#ABA394] pt-1">
              <li className="text-[#D6C9A7]">
                • Oportunidades ignoradas: <strong>Indisponível</strong> — {report.aiBiasSummary.skipMetricNote}
              </li>
              {report.aiBiasSummary.knownHeuristicsNotes.map((n, i) => (
                <li key={i}>• {n}</li>
              ))}
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              Amostras representativas ({report.representativeSamples.length})
            </h3>
            <div className="overflow-x-auto border border-white/10 bg-[#13161C]">
              <table className="w-full text-xs text-left tabular-nums">
                <thead className="bg-[#181B21] text-[10px] uppercase tracking-wider text-[#9E978B] border-b border-white/10">
                  <tr>
                    <th className="px-3 py-2">Tag</th>
                    <th className="px-3 py-2">Arm</th>
                    <th className="px-3 py-2">Seed</th>
                    <th className="px-3 py-2">Confronto</th>
                    <th className="px-3 py-2">Status / Desfecho</th>
                    <th className="px-3 py-2 text-right">Turnos</th>
                    <th className="px-3 py-2 text-right">PV</th>
                    <th className="px-3 py-2">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {report.representativeSamples.map((s, i) => (
                    <tr key={`${s.tag}-${s.seed}-${i}`}>
                      <td className="px-3 py-1.5 uppercase text-[10px] text-[#F2B45B]">{s.tag}</td>
                      <td className="px-3 py-1.5 text-[10px] text-[#9E978B]">{s.arm}</td>
                      <td className="px-3 py-1.5 text-[#CFC7B7]">{s.seed}</td>
                      <td className="px-3 py-1.5 text-[#ECE6D8]">{s.matchup}</td>
                      <td className="px-3 py-1.5 text-[#CFC7B7]">
                        {s.status === 'completed' ? s.outcome : s.status}
                      </td>
                      <td className="px-3 py-1.5 text-right text-[#B8B0A0]">{s.turns}</td>
                      <td className="px-3 py-1.5 text-right text-[#B8B0A0]">
                        {s.p1Pv}×{s.p2Pv}
                      </td>
                      <td className="px-3 py-1.5 text-[#9E978B] max-w-[260px] truncate">
                        {s.errorMessage ?? s.reason ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Selectable JSON preview / clipboard fallback modal */}
      {showJsonModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#121418] border border-white/20 w-full max-w-4xl h-[80vh] flex flex-col">
            <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base text-[#F4EFE4]">
                  Relatório JSON Completo ({jsonSizeKb} KB)
                </h3>
                <p className="text-[11px] text-[#9E978B]">
                  {copyState === 'fallback'
                    ? 'Permissão de área de transferência bloqueada — selecione tudo (Ctrl+A) e copie (Ctrl+C) abaixo.'
                    : 'Conteúdo UTF-8 idêntico ao arquivo baixado e ao botão de cópia.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    textareaRef.current?.focus();
                    textareaRef.current?.select();
                  }}
                  className="px-3 py-1.5 text-xs border border-[#F2B45B]/60 text-[#F2B45B] cursor-pointer"
                >
                  Selecionar tudo
                </button>
                <button
                  type="button"
                  aria-label="Fechar modal JSON"
                  title="Fechar (Esc)"
                  data-testid="close-json-modal-btn"
                  onClick={() => setShowJsonModal(false)}
                  className="p-1 text-[#B8B0A0] hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <textarea
              ref={textareaRef}
              readOnly
              autoFocus
              data-testid="report-json-textarea"
              value={serializedJson}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setShowJsonModal(false);
              }}
              className="flex-1 w-full p-4 bg-[#0B0C0F] text-[#DCE2EA] font-mono text-[11px] leading-relaxed resize-none focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
};
