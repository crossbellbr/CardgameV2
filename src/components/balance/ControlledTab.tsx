import React, { useMemo, useState } from 'react';
import { Copy, Play, Plus, Save, Trash2, Wrench, X } from 'lucide-react';
import { CARDS, DeckDefinition, getCard, STARTER_DECKS } from '../../data/cards';
import { OpponentDifficulty } from '../../engine/deckGenerator';
import { validateDeck } from '../../engine/economy';
import {
  ExperimentalDeckRecord,
  loadExperimentalDecks,
  saveExperimentalDecks,
} from '../../balance/experimentRegistry';
import {
  ARCHETYPE_DISPLAY_LABELS,
  estimateMatchCount,
  getStrategyCatalog,
  starterToDeckSource,
  strategyToDeckSource,
} from '../../balance/planBuilder';
import { ControlledConfig, DeckSourceSpec, FirstPlayerPolicy } from '../../balance/types';

interface ControlledTabProps {
  config: ControlledConfig;
  customDecks: DeckDefinition[];
  activeOverrideCount: number;
  running: boolean;
  onChange: (next: ControlledConfig) => void;
  onStart: () => void;
}

function inferPrimaryArchetype(cards: number[]) {
  const counts = new Map<string, number>();
  for (const id of cards) {
    const arch = getCard(id).archetype;
    if (arch === 'independent') continue;
    counts.set(arch, (counts.get(arch) ?? 0) + 1);
  }
  let best = 'independent';
  let bestN = 0;
  for (const [a, n] of counts.entries()) {
    if (n > bestN) {
      bestN = n;
      best = a;
    }
  }
  return best as DeckSourceSpec['primaryArchetype'];
}

export const ControlledTab: React.FC<ControlledTabProps> = ({
  config,
  customDecks,
  activeOverrideCount,
  running,
  onChange,
  onStart,
}) => {
  const strategies = useMemo(() => getStrategyCatalog(), []);
  const [expDecks, setExpDecks] = useState<ExperimentalDeckRecord[]>(() =>
    loadExperimentalDecks()
  );
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderTarget, setBuilderTarget] = useState<'p1' | 'p2'>('p1');
  const [builderName, setBuilderName] = useState('Deck Experimental');
  const [builderCards, setBuilderCards] = useState<number[]>(() => STARTER_DECKS[0].cards.slice());
  const [builderSearch, setBuilderSearch] = useState('');
  const [ablationAddP1, setAblationAddP1] = useState('');
  const [ablationAddP2, setAblationAddP2] = useState('');

  const est = estimateMatchCount(config);
  const hasOverrides = activeOverrideCount > 0;

  const builderValidation = useMemo(() => validateDeck(builderCards), [builderCards]);
  const builderCounts = useMemo(() => {
    const m = new Map<number, number>();
    for (const id of builderCards) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [builderCards]);
  const builderHasHero = useMemo(
    () => builderCards.some((id) => getCard(id).isHero),
    [builderCards]
  );

  const filteredCatalog = useMemo(() => {
    const q = builderSearch.trim().toLowerCase();
    if (!q) return CARDS;
    return CARDS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        String(c.id) === q ||
        ARCHETYPE_DISPLAY_LABELS[c.archetype].toLowerCase().includes(q)
    );
  }, [builderSearch]);

  const handleSelectDeckValue = (side: 'p1' | 'p2', val: string) => {
    const current = side === 'p1' ? config.p1 : config.p2;
    let nextSpec: DeckSourceSpec;
    if (val.startsWith('starter:')) {
      nextSpec = starterToDeckSource(val.slice('starter:'.length));
    } else if (val.startsWith('strat:')) {
      nextSpec = strategyToDeckSource(
        val.slice('strat:'.length) as NonNullable<DeckSourceSpec['strategy']>,
        current.difficulty ?? 3
      );
    } else if (val.startsWith('custom:')) {
      const id = val.slice('custom:'.length);
      const found = customDecks.find((d) => d.id === id);
      if (!found) return;
      nextSpec = {
        kind: 'custom',
        id: `custom:${found.id}`,
        label: found.name,
        cards: found.cards.slice(),
        primaryArchetype: found.archetypeFocus,
      };
    } else if (val.startsWith('exp:')) {
      const id = val.slice('exp:'.length);
      const found = expDecks.find((d) => d.id === id);
      if (!found) return;
      nextSpec = {
        kind: 'experimental',
        id: `exp:${found.id}`,
        label: found.name,
        cards: found.cards.slice(),
        primaryArchetype: inferPrimaryArchetype(found.cards),
      };
    } else {
      return;
    }

    // Preserve active ablation filters only when staying same side if desired — reset cleanly on source switch
    if (side === 'p1') {
      onChange({ ...config, p1: nextSpec });
    } else {
      onChange({ ...config, p2: nextSpec });
    }
  };

  const toggleAblation = (side: 'p1' | 'p2', kind: 'include' | 'exclude', cardId: number) => {
    const src = side === 'p1' ? config.p1 : config.p2;
    const inc = new Set(src.includeCardIds ?? []);
    const exc = new Set(src.excludeCardIds ?? []);
    if (kind === 'include') {
      if (inc.has(cardId)) inc.delete(cardId);
      else {
        inc.add(cardId);
        exc.delete(cardId);
      }
    } else {
      if (exc.has(cardId)) exc.delete(cardId);
      else {
        exc.add(cardId);
        inc.delete(cardId);
      }
    }
    const updated: DeckSourceSpec = {
      ...src,
      includeCardIds: Array.from(inc),
      excludeCardIds: Array.from(exc),
    };
    onChange(side === 'p1' ? { ...config, p1: updated } : { ...config, p2: updated });
  };

  const openBuilderFor = (side: 'p1' | 'p2') => {
    const src = side === 'p1' ? config.p1 : config.p2;
    setBuilderTarget(side);
    setBuilderName(src.kind === 'experimental' ? src.label : `${src.label} (Exp.)`);
    setBuilderCards(src.cards?.length === 30 ? src.cards.slice() : STARTER_DECKS[0].cards.slice());
    setBuilderOpen(true);
  };

  const saveAndApplyExperimentalDeck = () => {
    if (!builderValidation.valid) return;
    const id = `lab_${Date.now().toString(36)}`;
    const record: ExperimentalDeckRecord = {
      id,
      name: builderName.trim() || 'Deck Experimental',
      cards: builderCards.slice(),
      updatedAt: new Date().toISOString(),
    };
    const nextList = [record, ...expDecks];
    setExpDecks(nextList);
    saveExperimentalDecks(nextList);

    const spec: DeckSourceSpec = {
      kind: 'experimental',
      id: `exp:${record.id}`,
      label: record.name,
      cards: record.cards.slice(),
      primaryArchetype: inferPrimaryArchetype(record.cards),
    };
    onChange(builderTarget === 'p1' ? { ...config, p1: spec } : { ...config, p2: spec });
    setBuilderOpen(false);
  };

  const deleteExpDeck = (id: string) => {
    const nextList = expDecks.filter((d) => d.id !== id);
    setExpDecks(nextList);
    saveExperimentalDecks(nextList);
  };

  const renderDeckSelector = (side: 'p1' | 'p2', disabled = false) => {
    const spec = side === 'p1' ? config.p1 : config.p2;
    const searchVal = side === 'p1' ? ablationAddP1 : ablationAddP2;
    const setSearchVal = side === 'p1' ? setAblationAddP1 : setAblationAddP2;
    const quickMatches =
      searchVal.trim().length > 0
        ? CARDS.filter(
            (c) =>
              c.name.toLowerCase().includes(searchVal.trim().toLowerCase()) ||
              String(c.id) === searchVal.trim()
          ).slice(0, 6)
        : [];

    return (
      <div
        className={`p-4 bg-[#15181E] border border-white/10 space-y-3 ${
          disabled ? 'opacity-50 pointer-events-none' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
            {side === 'p1' ? 'Lado P1 (IA 1)' : 'Lado P2 (IA 2)'}
          </span>
          <button
            type="button"
            onClick={() => openBuilderFor(side)}
            className="inline-flex items-center gap-1.5 text-[11px] text-[#F2B45B] hover:underline cursor-pointer"
          >
            <Wrench size={12} />
            <span>Montar deck experimental</span>
          </button>
        </div>

        <select
          aria-label={side === 'p1' ? 'Deck P1' : 'Deck P2'}
          data-testid={`controlled-${side}-select`}
          value={spec.id}
          onChange={(e) => handleSelectDeckValue(side, e.target.value)}
          className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none cursor-pointer"
        >
          <optgroup label="Decks Iniciais Oficiais (7)">
            {STARTER_DECKS.map((d) => (
              <option key={d.id} value={`starter:${d.id}`}>
                {d.name} ({ARCHETYPE_DISPLAY_LABELS[d.archetypeFocus]})
              </option>
            ))}
          </optgroup>
          <optgroup label="Estratégias do Gerador (18)">
            {strategies.map((s) => (
              <option key={s.strategy} value={`strat:${s.strategy}`}>
                {s.label}
              </option>
            ))}
          </optgroup>
          {customDecks.length > 0 && (
            <optgroup label="Decks Personalizados (somente leitura)">
              {customDecks.map((d) => (
                <option key={d.id} value={`custom:${d.id}`}>
                  {d.name}
                </option>
              ))}
            </optgroup>
          )}
          {expDecks.length > 0 && (
            <optgroup label="Decks Experimentais do Lab (isolados)">
              {expDecks.map((d) => (
                <option key={d.id} value={`exp:${d.id}`}>
                  {d.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        {spec.kind === 'strategy' && (
          <label className="flex items-center justify-between gap-2 text-xs text-[#B8B0A0]">
            <span>Dificuldade do gerador</span>
            <select
              value={spec.difficulty ?? 3}
              onChange={(e) => {
                const updated: DeckSourceSpec = {
                  ...spec,
                  difficulty: Number(e.target.value) as OpponentDifficulty,
                };
                onChange(side === 'p1' ? { ...config, p1: updated } : { ...config, p2: updated });
              }}
              className="px-2.5 py-1 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums cursor-pointer"
            >
              {[1, 2, 3, 4, 5].map((d) => (
                <option key={d} value={d}>
                  Nível {d}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Card Ablation (include/exclude) */}
        <div className="pt-2 border-t border-white/10 space-y-2">
          <div className="text-[11px] text-[#9E978B]">
            Ablação rápida (incluir ou excluir carta mantendo 30 cartas válidas):
          </div>
          <input
            type="text"
            placeholder="Buscar carta por #ID ou nome..."
            value={searchVal}
            onChange={(e) => setSearchVal(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none"
          />
          {quickMatches.length > 0 && (
            <div className="bg-[#121418] border border-white/15 divide-y divide-white/8">
              {quickMatches.map((c) => (
                <div
                  key={c.id}
                  className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate text-[#ECE6D8]">
                    <span className="text-[#9E978B] tabular-nums">#{c.id}</span> {c.name}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        toggleAblation(side, 'include', c.id);
                        setSearchVal('');
                      }}
                      className="px-2 py-0.5 text-[10px] uppercase border border-[#81A7A0]/60 text-[#81A7A0] hover:bg-[#81A7A0]/15 cursor-pointer"
                    >
                      + Incluir
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleAblation(side, 'exclude', c.id);
                        setSearchVal('');
                      }}
                      className="px-2 py-0.5 text-[10px] uppercase border border-[#E06D58]/60 text-[#E06D58] hover:bg-[#E06D58]/15 cursor-pointer"
                    >
                      − Excluir
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {((spec.includeCardIds?.length ?? 0) > 0 || (spec.excludeCardIds?.length ?? 0) > 0) && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {(spec.includeCardIds ?? []).map((id) => (
                <button
                  key={`inc-${id}`}
                  type="button"
                  onClick={() => toggleAblation(side, 'include', id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#162320] border border-[#81A7A0]/60 text-[#CBE3DD] cursor-pointer"
                >
                  <span>
                    + #{id} {getCard(id).name}
                  </span>
                  <X size={10} />
                </button>
              ))}
              {(spec.excludeCardIds ?? []).map((id) => (
                <button
                  key={`exc-${id}`}
                  type="button"
                  onClick={() => toggleAblation(side, 'exclude', id)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] bg-[#281816] border border-[#E06D58]/60 text-[#F2CAC2] cursor-pointer"
                >
                  <span>
                    − #{id} {getCard(id).name}
                  </span>
                  <X size={10} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl space-y-6">
      <div className="border-b border-white/10 pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#B8B0A0]">
            Modo B · Experimento Direcionado
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#F4EFE4] tracking-wide mt-0.5">
            Laboratório Controlado
          </h2>
          <p className="text-xs text-[#B8B0A0] mt-1 max-w-2xl">
            Compare dois decks específicos, execute mirror matches, teste inclusão/exclusão de uma
            carta (ablação) ou rode um experimento pareado A/B com seeds idênticas.
          </p>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-[11px] uppercase tracking-wider text-[#9E978B]">Total a executar</div>
          <div className="font-display text-2xl font-bold text-[#F2B45B]">
            {est.totalMatches.toLocaleString('pt-BR')} partidas
          </div>
          <div className="text-[11px] text-[#9E978B]">
            {est.arms === 2 ? `${config.matchCount} pares (A/B)` : `${config.matchCount} simples`}
          </div>
        </div>
      </div>

      {/* P1 vs P2 */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
            1. Seleção de decks
          </h3>
          <label className="inline-flex items-center gap-2 text-xs text-[#ECE6D8] cursor-pointer">
            <input
              type="checkbox"
              checked={config.mirror}
              onChange={(e) => onChange({ ...config, mirror: e.target.checked })}
              className="accent-[#F2B45B]"
            />
            <Copy size={12} className="text-[#B8B0A0]" />
            <span>Mirror match (espelhar P1 em P2)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderDeckSelector('p1', false)}
          {renderDeckSelector('p2', config.mirror)}
        </div>
      </div>

      {/* Parameters */}
      <section className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Partidas (N)</span>
          <input
            type="number"
            data-testid="controlled-match-count"
            min={1}
            max={2000}
            value={config.matchCount}
            onChange={(e) =>
              onChange({
                ...config,
                matchCount: Math.max(1, Math.min(2000, Number(e.target.value) || 1)),
              })
            }
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">1º jogador</span>
          <select
            value={config.firstPlayerPolicy}
            onChange={(e) =>
              onChange({ ...config, firstPlayerPolicy: e.target.value as FirstPlayerPolicy })
            }
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none cursor-pointer"
          >
            <option value="alternate">Alternado (50/50)</option>
            <option value="player">Sempre P1</option>
            <option value="ai">Sempre P2</option>
            <option value="random">Aleatório (por seed)</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Seed base</span>
          <input
            type="number"
            min={1}
            max={2147483646}
            value={config.baseSeed}
            onChange={(e) =>
              onChange({
                ...config,
                baseSeed: Math.max(1, Math.floor(Number(e.target.value) || 1)),
              })
            }
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Máx. turnos</span>
          <input
            type="number"
            min={10}
            max={300}
            value={config.limits.maxTurns}
            onChange={(e) =>
              onChange({
                ...config,
                limits: {
                  ...config.limits,
                  maxTurns: Math.max(10, Math.min(300, Number(e.target.value) || 80)),
                },
              })
            }
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Máx. ações</span>
          <input
            type="number"
            min={100}
            max={10000}
            step={100}
            value={config.limits.maxActions}
            onChange={(e) =>
              onChange({
                ...config,
                limits: {
                  ...config.limits,
                  maxActions: Math.max(100, Math.min(10000, Number(e.target.value) || 2000)),
                },
              })
            }
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
          />
        </label>
      </section>

      {/* Overrides / A/B */}
      <section className="p-4 bg-[#15181E] border border-white/10 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
            2. Regras &amp; Comparação A/B
          </span>
          <span className="text-xs text-[#B8B0A0] tabular-nums">
            {hasOverrides
              ? `${activeOverrideCount} alteração(ões) experimental(is) configurada(s)`
              : 'Configure alterações na aba Modificações para habilitar A/B'}
          </span>
        </div>
        <div className="flex flex-wrap gap-6 pt-1">
          <label
            className={`inline-flex items-center gap-2 text-xs ${
              hasOverrides ? 'text-[#ECE6D8] cursor-pointer' : 'text-[#6E685F] cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              data-testid="controlled-use-overrides"
              disabled={!hasOverrides}
              checked={hasOverrides && config.useOverrides}
              onChange={(e) =>
                onChange({
                  ...config,
                  useOverrides: e.target.checked,
                  compareAB: e.target.checked ? config.compareAB : false,
                })
              }
              className="accent-[#F2B45B]"
            />
            <span>Usar cartas modificadas</span>
          </label>
          <label
            className={`inline-flex items-center gap-2 text-xs ${
              hasOverrides && config.useOverrides
                ? 'text-[#ECE6D8] cursor-pointer'
                : 'text-[#6E685F] cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              data-testid="controlled-compare-ab"
              disabled={!hasOverrides || !config.useOverrides}
              checked={hasOverrides && config.useOverrides && config.compareAB}
              onChange={(e) => onChange({ ...config, compareAB: e.target.checked })}
              className="accent-[#F2B45B]"
            />
            <span>Comparar pareado A/B (Original vs Modificado)</span>
          </label>
        </div>
      </section>

      {/* Saved experimental decks list */}
      {expDecks.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#9E978B]">
            Decks experimentais salvos localmente (isolados do SaveData)
          </h3>
          <div className="divide-y divide-white/8 border border-white/10 bg-[#14171D]">
            {expDecks.map((d) => (
              <div key={d.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                <span className="text-[#ECE6D8]">
                  {d.name}{' '}
                  <span className="text-[#9E978B] tabular-nums">({d.cards.length} cartas)</span>
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectDeckValue('p1', `exp:${d.id}`)}
                    className="text-[11px] text-[#F2B45B] hover:underline cursor-pointer"
                  >
                    Usar em P1
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectDeckValue('p2', `exp:${d.id}`)}
                    className="text-[11px] text-[#81A7A0] hover:underline cursor-pointer"
                  >
                    Usar em P2
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteExpDeck(d.id)}
                    className="text-[#E06D58] hover:opacity-80 cursor-pointer"
                    title="Remover deck experimental"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="flex items-center gap-4 pt-1">
        <button
          type="button"
          data-testid="controlled-start-btn"
          disabled={running}
          onClick={onStart}
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#B36634] hover:bg-[#C6743E] disabled:opacity-50 border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold text-xs uppercase tracking-[0.1em] transition-colors cursor-pointer"
        >
          <Play size={14} />
          <span>Executar Confronto ({est.totalMatches.toLocaleString('pt-BR')})</span>
        </button>
      </div>

      {/* Inline experimental 30-card deck builder drawer/modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-[#121418] border border-white/20 w-full max-w-5xl h-[82vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F4EFE4]">
                  Construtor de Deck Experimental (aplica em {builderTarget.toUpperCase()})
                </h3>
                <p className="text-[11px] text-[#9E978B]">
                  Regras oficiais: 30 cartas · máx. 2 cópias · máx. 1 Herói · sem limite de coleção · nunca altera seu save.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="p-1.5 text-[#B8B0A0] hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-2.5 border-b border-white/10 flex flex-wrap items-center gap-3 bg-[#161920]">
              <input
                type="text"
                value={builderName}
                onChange={(e) => setBuilderName(e.target.value)}
                placeholder="Nome do deck experimental"
                className="px-3 py-1.5 bg-[#0F1115] border border-white/15 text-xs text-[#F4EFE4] w-60 focus:border-[#F2B45B] focus:outline-none"
              />
              <input
                type="text"
                value={builderSearch}
                onChange={(e) => setBuilderSearch(e.target.value)}
                placeholder="Filtrar 150 cartas por nome, #ID ou arquétipo..."
                className="px-3 py-1.5 bg-[#0F1115] border border-white/15 text-xs text-[#F4EFE4] flex-1 min-w-[200px] focus:border-[#F2B45B] focus:outline-none"
              />
              <span
                className={`text-xs font-semibold tabular-nums ${
                  builderValidation.valid ? 'text-[#81A7A0]' : 'text-[#E06D58]'
                }`}
              >
                {builderCards.length}/30 cartas · {builderHasHero ? '1/1 Herói' : '0/1 Herói'}
              </span>
              <button
                type="button"
                onClick={() => setBuilderCards([])}
                className="px-2.5 py-1.5 text-[11px] border border-white/15 text-[#B8B0A0] hover:text-white cursor-pointer"
              >
                Limpar
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 divide-x divide-white/10">
              <div className="overflow-y-auto divide-y divide-white/6">
                {filteredCatalog.map((c) => {
                  const qty = builderCounts.get(c.id) ?? 0;
                  const max = c.isHero ? 1 : 2;
                  const canAdd =
                    builderCards.length < 30 && qty < max && (!c.isHero || !builderHasHero);
                  return (
                    <div
                      key={c.id}
                      className="px-4 py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-white/[0.03]"
                    >
                      <div className="min-w-0">
                        <span className="text-[#9E978B] tabular-nums mr-1.5">#{c.id}</span>
                        <span className="text-[#ECE6D8]">{c.name}</span>
                        <span className="text-[10px] text-[#8E877A] ml-2">
                          {c.category === 'monster'
                            ? `ATK ${c.baseAtk}`
                            : c.category === 'response'
                              ? 'Resp.'
                              : c.isEquipment
                                ? 'Equip.'
                                : 'Magia'}
                          {c.isHero ? ' · Herói' : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                        <span className="text-[11px] text-[#B8B0A0] w-6 text-right">
                          {qty}/{max}
                        </span>
                        <button
                          type="button"
                          disabled={!canAdd}
                          onClick={() => setBuilderCards((prev) => [...prev, c.id])}
                          className="p-1 border border-white/15 text-[#81A7A0] disabled:opacity-30 hover:bg-white/5 cursor-pointer"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="overflow-y-auto p-4 space-y-1">
                {!builderValidation.valid && (
                  <div className="mb-3 px-3 py-2 bg-[#2B1615] border border-[#E06D58]/50 text-[11px] text-[#F4D6D0]">
                    {builderValidation.errors.join(' ')}
                  </div>
                )}
                {Array.from(builderCounts.entries())
                  .sort((a, b) => a[0] - b[0])
                  .map(([id, qty]) => {
                    const c = getCard(id);
                    return (
                      <div
                        key={id}
                        className="px-2.5 py-1 flex items-center justify-between text-xs border-b border-white/6"
                      >
                        <span className="text-[#ECE6D8] truncate">
                          <span className="text-[#F2B45B] tabular-nums mr-1.5">{qty}×</span>
                          <span className="text-[#9E978B] tabular-nums mr-1">#{c.id}</span>
                          {c.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const idx = builderCards.indexOf(id);
                            if (idx >= 0) {
                              setBuilderCards((prev) => [
                                ...prev.slice(0, idx),
                                ...prev.slice(idx + 1),
                              ]);
                            }
                          }}
                          className="text-[11px] text-[#E06D58] hover:underline cursor-pointer shrink-0 ml-2"
                        >
                          Remover
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-white/10 flex items-center justify-end gap-3 bg-[#15181E]">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="px-4 py-2 text-xs border border-white/15 text-[#CFC7B7] hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!builderValidation.valid}
                onClick={saveAndApplyExperimentalDeck}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold uppercase tracking-wider bg-[#B36634] hover:bg-[#C6743E] disabled:opacity-40 text-[#0D0E11] border border-[#F2B45B]/80 cursor-pointer"
              >
                <Save size={13} />
                <span>Salvar e aplicar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
