import React, { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Info, Play, Plus, X } from 'lucide-react';
import { CARDS, getCard } from '../../data/cards';
import { getCounterLimit, isTreeSpell } from '../../engine/engine';
import {
  cloneScenario,
  PRESET_SCENARIOS,
  validateScenario,
} from '../../balance/scenarioBuilder';
import {
  ScenarioMonsterSlot,
  ScenarioPlayerSpec,
  ScenarioRunConfig,
  ScenarioSpellSlot,
} from '../../balance/types';

interface ScenarioTabProps {
  config: ScenarioRunConfig;
  activeOverrideCount: number;
  running: boolean;
  onChange: (next: ScenarioRunConfig) => void;
  onStart: () => void;
}

const MONSTER_CARDS = CARDS.filter((c) => c.category === 'monster');
const EQUIP_CARDS = CARDS.filter((c) => c.isEquipment);
const PERM_SPELL_CARDS = CARDS.filter(
  (c) => c.category === 'spell' && !c.isEquipment && c.countsAsPermanent
);

export const ScenarioTab: React.FC<ScenarioTabProps> = ({
  config,
  activeOverrideCount,
  running,
  onChange,
  onStart,
}) => {
  const sc = config.scenario;
  const validation = useMemo(() => validateScenario(sc), [sc]);
  const hasOverrides = activeOverrideCount > 0;
  const totalRuns = config.matchCount * (config.useOverrides && config.compareAB && hasOverrides ? 2 : 1);

  const updateScenario = (patch: Partial<typeof sc>) => {
    onChange({ ...config, scenario: { ...sc, ...patch } });
  };

  const updatePlayer = (side: 'player' | 'ai', patch: Partial<ScenarioPlayerSpec>) => {
    updateScenario({
      [side]: { ...sc[side], ...patch },
    });
  };

  const updateMonster = (
    side: 'player' | 'ai',
    col: 0 | 1 | 2 | 3,
    next: ScenarioMonsterSlot | null
  ) => {
    const arr = [...sc[side].monsters] as ScenarioPlayerSpec['monsters'];
    arr[col] = next;
    updatePlayer(side, { monsters: arr });
  };

  const updateSpell = (
    side: 'player' | 'ai',
    col: 0 | 1 | 2 | 3,
    next: ScenarioSpellSlot | null
  ) => {
    const arr = [...sc[side].spells] as ScenarioPlayerSpec['spells'];
    arr[col] = next;
    updatePlayer(side, { spells: arr });
  };

  const parseIdList = (text: string): number[] =>
    text
      .split(/[\s,;]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);

  const renderSideEditor = (side: 'player' | 'ai') => {
    const ps = sc[side];
    return (
      <div className="p-4 bg-[#15181E] border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
              {side === 'player' ? 'Lado P1' : 'Lado P2'}
            </span>
            <input
              type="text"
              value={ps.name}
              onChange={(e) => updatePlayer(side, { name: e.target.value })}
              className="px-2 py-1 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] w-44 focus:border-[#F2B45B] focus:outline-none"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs text-[#B8B0A0]">
            <span>PV</span>
            <input
              type="number"
              min={1}
              max={30}
              value={ps.pv}
              onChange={(e) =>
                updatePlayer(side, { pv: Math.max(0, Math.min(30, Number(e.target.value) || 0)) })
              }
              className="w-16 px-2 py-1 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
            />
          </label>
        </div>

        {/* 4 Monster columns */}
        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
            Colunas de Invocação (1–4)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {([0, 1, 2, 3] as const).map((col) => {
              const m = ps.monsters[col];
              return (
                <div
                  key={col}
                  className="p-2.5 bg-[#121418] border border-white/10 space-y-2 text-[11px]"
                >
                  <div className="flex items-center justify-between text-[#9E978B]">
                    <span className="uppercase tracking-wider">Col {col + 1}</span>
                    {m && (
                      <button
                        type="button"
                        onClick={() => updateMonster(side, col, null)}
                        className="text-[#E06D58] hover:opacity-80 cursor-pointer"
                        title="Esvaziar coluna"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>
                  <select
                    value={m?.cardId ?? ''}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!val) updateMonster(side, col, null);
                      else
                        updateMonster(side, col, {
                          cardId: val,
                          isReady: true,
                          attachedEquipmentCardIds: [],
                        });
                    }}
                    className="w-full px-1.5 py-1 bg-[#0D0E11] border border-white/15 text-[11px] text-[#ECE6D8] focus:border-[#F2B45B] focus:outline-none"
                  >
                    <option value="">— Vazia —</option>
                    {MONSTER_CARDS.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.id} {c.name} ({c.baseAtk})
                      </option>
                    ))}
                  </select>
                  {m && (
                    <>
                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <label className="inline-flex items-center gap-1 text-[#CFC7B7] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.isReady}
                            onChange={(e) =>
                              updateMonster(side, col, { ...m, isReady: e.target.checked })
                            }
                            className="accent-[#F2B45B]"
                          />
                          <span>Pronta</span>
                        </label>
                        <label className="inline-flex items-center gap-1 text-[#CFC7B7] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(m.enteredByTransform)}
                            onChange={(e) =>
                              updateMonster(side, col, {
                                ...m,
                                enteredByTransform: e.target.checked,
                              })
                            }
                            className="accent-[#F2B45B]"
                          />
                          <span>Transf.</span>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-[10px]">
                        <label className="block">
                          <span className="text-[#8E877A]">Mod pers.</span>
                          <input
                            type="number"
                            min={-8}
                            max={8}
                            value={m.persistentModValue ?? 0}
                            onChange={(e) =>
                              updateMonster(side, col, {
                                ...m,
                                persistentModValue: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-1 py-0.5 bg-[#0D0E11] border border-white/12 text-[#ECE6D8] tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[#8E877A]">Mod comb.</span>
                          <input
                            type="number"
                            min={-8}
                            max={8}
                            value={m.combatModValue ?? 0}
                            onChange={(e) =>
                              updateMonster(side, col, {
                                ...m,
                                combatModValue: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full px-1 py-0.5 bg-[#0D0E11] border border-white/12 text-[#ECE6D8] tabular-nums"
                          />
                        </label>
                      </div>
                      <select
                        value=""
                        onChange={(e) => {
                          const eqId = Number(e.target.value);
                          if (!eqId) return;
                          updateMonster(side, col, {
                            ...m,
                            attachedEquipmentCardIds: [
                              ...(m.attachedEquipmentCardIds ?? []),
                              eqId,
                            ],
                          });
                        }}
                        className="w-full px-1 py-0.5 bg-[#0D0E11] border border-white/12 text-[10px] text-[#B8B0A0]"
                      >
                        <option value="">+ Anexar equipamento...</option>
                        {EQUIP_CARDS.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            #{eq.id} {eq.name}
                          </option>
                        ))}
                      </select>
                      {(m.attachedEquipmentCardIds?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {m.attachedEquipmentCardIds!.map((eqId, i) => (
                            <button
                              key={`${eqId}-${i}`}
                              type="button"
                              onClick={() =>
                                updateMonster(side, col, {
                                  ...m,
                                  attachedEquipmentCardIds: m.attachedEquipmentCardIds!.filter(
                                    (_, idx) => idx !== i
                                  ),
                                })
                              }
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] bg-[#1E232B] border border-[#F2B45B]/40 text-[#F4E6CE] cursor-pointer"
                            >
                              <span>#{eqId}</span>
                              <X size={9} />
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 4 Permanent Spell columns */}
        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-[#9E978B]">
            Zonas de Magia Permanente (1–4)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {([0, 1, 2, 3] as const).map((col) => {
              const sp = ps.spells[col];
              const counterType = sp?.cardId === 22 ? 'ash' : 'growth';
              const maxCounters = sp ? (getCounterLimit(sp.cardId, counterType) ?? 0) : 0;
              const usesCounters = Boolean(sp && maxCounters > 0 && (sp.cardId === 22 || isTreeSpell(sp.cardId)));
              return (
                <div
                  key={col}
                  className="p-2 bg-[#121418] border border-white/10 space-y-1.5 text-[11px]"
                >
                  <select
                    value={sp?.cardId ?? ''}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      updateSpell(side, col, id ? { cardId: id, counters: 0 } : null);
                    }}
                    className="w-full px-1.5 py-1 bg-[#0D0E11] border border-white/15 text-[11px] text-[#ECE6D8]"
                  >
                    <option value="">Magia {col + 1}: vazia</option>
                    {PERM_SPELL_CARDS.map((c) => (
                      <option key={c.id} value={c.id}>
                        #{c.id} {c.name}
                      </option>
                    ))}
                  </select>
                  {usesCounters && sp && (
                    <label className="flex items-center justify-between text-[10px] text-[#B8B0A0]">
                      <span>{sp.cardId === 22 ? `Cinzas (0–${maxCounters})` : `Cresc. (0–${maxCounters})`}</span>
                      <input
                        type="number"
                        min={0}
                        max={maxCounters}
                        value={sp.counters ?? 0}
                        onChange={(e) =>
                          updateSpell(side, col, {
                            ...sp,
                            counters: Math.max(0, Math.min(maxCounters, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-12 px-1 py-0.5 bg-[#0D0E11] border border-white/12 text-[#F2B45B] tabular-nums"
                      />
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Hand / Deck / Discard IDs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#9E978B]">
              <span>Mão ({ps.hand.length})</span>
              <select
                value=""
                onChange={(e) => {
                  const id = Number(e.target.value);
                  if (id) updatePlayer(side, { hand: [...ps.hand, id] });
                }}
                className="bg-[#0D0E11] border border-white/15 text-[10px] text-[#F2B45B] px-1 py-0.5"
              >
                <option value="">+ Carta</option>
                {CARDS.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap gap-1 min-h-[30px] p-1.5 bg-[#121418] border border-white/12">
              {ps.hand.map((id, i) => (
                <button
                  key={`${id}-${i}`}
                  type="button"
                  onClick={() =>
                    updatePlayer(side, { hand: ps.hand.filter((_, idx) => idx !== i) })
                  }
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] bg-[#1C2028] border border-white/12 text-[#ECE6D8] cursor-pointer"
                  title="Remover da mão"
                >
                  <span>
                    #{id} {id >= 1 && id <= CARDS.length ? getCard(id).name.split(' ')[0] : '?'}
                  </span>
                  <X size={9} />
                </button>
              ))}
              {ps.hand.length === 0 && (
                <span className="text-[10px] text-[#6E685F] px-1">Mão vazia</span>
              )}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-[#9E978B]">
              IDs do Deck ({ps.deck.length})
            </span>
            <input
              type="text"
              value={ps.deck.join(', ')}
              onChange={(e) => updatePlayer(side, { deck: parseIdList(e.target.value) })}
              className="w-full px-2 py-1.5 bg-[#121418] border border-white/12 text-[11px] text-[#ECE6D8] tabular-nums focus:border-[#F2B45B] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-[#9E978B]">
              IDs do Descarte ({ps.discard.length})
            </span>
            <input
              type="text"
              value={ps.discard.join(', ')}
              onChange={(e) => updatePlayer(side, { discard: parseIdList(e.target.value) })}
              className="w-full px-2 py-1.5 bg-[#121418] border border-white/12 text-[11px] text-[#ECE6D8] tabular-nums focus:border-[#F2B45B] focus:outline-none"
            />
          </label>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl space-y-6">
      <div className="border-b border-white/10 pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#B8B0A0]">
            Modo C · Bancada de Situações Legais
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#F4EFE4] tracking-wide mt-0.5">
            Teste de Cenários
          </h2>
          <p className="text-xs text-[#B8B0A0] mt-1 max-w-2xl">
            Monte ou carregue um estado de jogo válido (PV, turno, fase, colunas, equipamentos,
            modificadores, marcadores e mãos) para testar interações de Resposta, transformações e
            alterações experimentais em 1 execução ou série de N seeds.
          </p>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-[11px] uppercase tracking-wider text-[#9E978B]">Execuções</div>
          <div className="font-display text-2xl font-bold text-[#F2B45B]">{totalRuns}</div>
        </div>
      </div>

      {/* Curated Presets */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
            Cenários prontos (6)
          </h3>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...config,
                scenario: {
                  id: `custom_${Date.now().toString(36)}`,
                  name: 'Cenário em Branco',
                  description: 'Estado inicial personalizado.',
                  turnNumber: 4,
                  activePlayer: 'player',
                  firstPlayer: 'player',
                  phase: 'action',
                  player: {
                    name: 'Lado P1',
                    pv: 20,
                    hand: [2, 7],
                    deck: [3, 4, 5, 6, 8, 9, 10, 11, 38, 40, 42, 43],
                    discard: [],
                    monsters: [null, null, null, null],
                    spells: [null, null, null, null],
                  },
                  ai: {
                    name: 'Lado P2',
                    pv: 20,
                    hand: [15, 20],
                    deck: [16, 17, 18, 19, 21, 22, 23, 24, 38, 41, 44, 46],
                    discard: [],
                    monsters: [null, null, null, null],
                    spells: [null, null, null, null],
                  },
                },
              })
            }
            className="inline-flex items-center gap-1 text-[11px] text-[#B8B0A0] hover:text-[#F4EFE4] cursor-pointer"
          >
            <Plus size={12} />
            <span>Novo em branco</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {PRESET_SCENARIOS.map((preset) => {
            const active = sc.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`scenario-preset-${preset.id}`}
                onClick={() => onChange({ ...config, scenario: cloneScenario(preset) })}
                className={`text-left p-3 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#211B15] border-[#F2B45B]/80 text-[#F4EFE4]'
                    : 'bg-[#15181E] border-white/10 text-[#CFC7B7] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-semibold">{preset.name}</div>
                <div className="text-[11px] text-[#9E978B] mt-1 line-clamp-2">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Live validation banner */}
      <div
        data-testid="scenario-validation-box"
        className={`p-3.5 border text-xs space-y-1.5 ${
          validation.valid
            ? 'bg-[#131E1B] border-[#81A7A0]/50 text-[#D4EAE4]'
            : 'bg-[#291514] border-[#E06D58]/70 text-[#F5CFC7]'
        }`}
      >
        <div className="flex items-center gap-2 font-semibold">
          {validation.valid ? (
            <>
              <CheckCircle2 size={14} className="text-[#81A7A0]" />
              <span>Cenário válido pelas regras oficiais — pronto para simular.</span>
            </>
          ) : (
            <>
              <AlertTriangle size={14} className="text-[#E06D58]" />
              <span>{validation.errors.length} inconsistência(s) bloqueando a execução:</span>
            </>
          )}
        </div>
        {validation.errors.map((err, i) => (
          <div key={i} className="text-[11px] pl-5 text-[#F6C4BB]">
            • {err}
          </div>
        ))}
        {validation.warnings.map((w, i) => (
          <div key={i} className="text-[11px] pl-5 text-[#F2D196]">
            Aviso: {w}
          </div>
        ))}
        {validation.notes.map((n, i) => (
          <div key={i} className="text-[11px] pl-5 text-[#B5CDC7] flex items-center gap-1.5">
            <Info size={11} />
            <span>{n}</span>
          </div>
        ))}
      </div>

      {/* Global scenario metadata */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        <label className="col-span-2 block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Nome do cenário</span>
          <input
            type="text"
            value={sc.name}
            onChange={(e) => updateScenario({ name: e.target.value })}
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Turno</span>
          <input
            type="number"
            min={1}
            max={60}
            value={sc.turnNumber}
            onChange={(e) =>
              updateScenario({ turnNumber: Math.max(1, Math.floor(Number(e.target.value) || 1)) })
            }
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Fase inicial</span>
          <select
            value={sc.phase}
            onChange={(e) => updateScenario({ phase: e.target.value as 'action' | 'combat' })}
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] cursor-pointer"
          >
            <option value="action">Ação</option>
            <option value="combat">Combate</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Jogador ativo</span>
          <select
            value={sc.activePlayer}
            onChange={(e) => updateScenario({ activePlayer: e.target.value as 'player' | 'ai' })}
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] cursor-pointer"
          >
            <option value="player">P1</option>
            <option value="ai">P2</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">Série (seeds)</span>
          <input
            type="number"
            min={1}
            max={500}
            value={config.matchCount}
            onChange={(e) =>
              onChange({
                ...config,
                matchCount: Math.max(1, Math.min(500, Number(e.target.value) || 1)),
              })
            }
            className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
          />
        </label>
      </div>

      {/* Player & AI board editors */}
      <div className="space-y-4">
        {renderSideEditor('player')}
        {renderSideEditor('ai')}
      </div>

      {/* Run bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
        <div className="flex flex-wrap items-center gap-5 text-xs">
          <label className="inline-flex items-center gap-1.5 text-[#B8B0A0]">
            <span>Seed base</span>
            <input
              type="number"
              min={1}
              value={config.baseSeed}
              onChange={(e) =>
                onChange({ ...config, baseSeed: Math.max(1, Number(e.target.value) || 1) })
              }
              className="w-24 px-2 py-1 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums"
            />
          </label>
          <label
            className={`inline-flex items-center gap-2 ${
              hasOverrides ? 'text-[#ECE6D8] cursor-pointer' : 'text-[#6E685F] cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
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
            <span>Usar modificações</span>
          </label>
          <label
            className={`inline-flex items-center gap-2 ${
              hasOverrides && config.useOverrides
                ? 'text-[#ECE6D8] cursor-pointer'
                : 'text-[#6E685F] cursor-not-allowed'
            }`}
          >
            <input
              type="checkbox"
              disabled={!hasOverrides || !config.useOverrides}
              checked={hasOverrides && config.useOverrides && config.compareAB}
              onChange={(e) => onChange({ ...config, compareAB: e.target.checked })}
              className="accent-[#F2B45B]"
            />
            <span>Comparar A/B</span>
          </label>
        </div>

        <button
          type="button"
          data-testid="scenario-start-btn"
          disabled={running || !validation.valid}
          onClick={onStart}
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#B36634] hover:bg-[#C6743E] disabled:opacity-45 border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold text-xs uppercase tracking-[0.1em] transition-colors cursor-pointer"
        >
          <Play size={14} />
          <span>Executar Cenário ({totalRuns})</span>
        </button>
      </div>
    </div>
  );
};
