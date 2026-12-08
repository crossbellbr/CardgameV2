import React, { useMemo, useState } from 'react';
import { FolderOpen, Lock, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Archetype, CardCategory, CARDS } from '../../data/cards';
import {
  BASE_ATK_MAX,
  BASE_ATK_MIN,
  diffOverrides,
  EXPERIMENTAL_PARAM_REGISTRY,
  ExperimentOverrides,
  isCardExperimentallyEditable,
  loadExperimentPresets,
  PARAMS_BY_CARD_ID,
  sanitizeOverrides,
  SavedExperimentPreset,
  saveExperimentPresets,
} from '../../balance/experimentRegistry';
import { ARCHETYPE_DISPLAY_LABELS } from '../../balance/planBuilder';

interface OverridesTabProps {
  overrides: ExperimentOverrides;
  onChange: (next: ExperimentOverrides) => void;
}

export const OverridesTab: React.FC<OverridesTabProps> = ({ overrides, onChange }) => {
  const [search, setSearch] = useState('');
  const [archFilter, setArchFilter] = useState<Archetype | 'all'>('all');
  const [catFilter, setCatFilter] = useState<CardCategory | 'all'>('all');
  const [onlyFilter, setOnlyFilter] = useState<'all' | 'editable' | 'modified' | 'locked'>('all');
  const [presets, setPresets] = useState<SavedExperimentPreset[]>(() => loadExperimentPresets());
  const [presetName, setPresetName] = useState('');

  const diffs = useMemo(() => diffOverrides(overrides), [overrides]);
  const modifiedCardIds = useMemo(() => new Set(diffs.map((d) => d.cardId)), [diffs]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return CARDS.filter((c) => {
      if (archFilter !== 'all' && c.archetype !== archFilter) return false;
      if (catFilter !== 'all' && c.category !== catFilter) return false;
      const editInfo = isCardExperimentallyEditable(c.id);
      const isEditable = editInfo.baseAtkEditable || editInfo.paramCount > 0;
      if (onlyFilter === 'editable' && !isEditable) return false;
      if (onlyFilter === 'locked' && isEditable) return false;
      if (onlyFilter === 'modified' && !modifiedCardIds.has(c.id)) return false;
      if (q) {
        const hitName = c.name.toLowerCase().includes(q);
        const hitId = String(c.id) === q || `#${c.id}` === q;
        const hitParam = (PARAMS_BY_CARD_ID[c.id] ?? []).some((p) =>
          p.label.toLowerCase().includes(q)
        );
        if (!hitName && !hitId && !hitParam) return false;
      }
      return true;
    });
  }, [search, archFilter, catFilter, onlyFilter, modifiedCardIds]);

  const setBaseAtk = (cardId: number, val: number, original: number) => {
    const nextBase = { ...(overrides.baseAtk ?? {}) };
    if (val === original) {
      delete nextBase[cardId];
    } else {
      nextBase[cardId] = Math.max(BASE_ATK_MIN, Math.min(BASE_ATK_MAX, Math.round(val)));
    }
    onChange(sanitizeOverrides({ ...overrides, baseAtk: nextBase }) ?? {});
  };

  const setParam = (key: string, val: number, defaultValue: number) => {
    const nextParams = { ...(overrides.params ?? {}) };
    if (val === defaultValue) {
      delete nextParams[key];
    } else {
      nextParams[key] = val;
    }
    onChange(sanitizeOverrides({ ...overrides, params: nextParams }) ?? {});
  };

  const resetCard = (cardId: number) => {
    const nextBase = { ...(overrides.baseAtk ?? {}) };
    delete nextBase[cardId];
    const nextParams = { ...(overrides.params ?? {}) };
    for (const p of PARAMS_BY_CARD_ID[cardId] ?? []) {
      delete nextParams[p.key];
    }
    onChange(sanitizeOverrides({ baseAtk: nextBase, params: nextParams }) ?? {});
  };

  const handleSavePreset = () => {
    const clean = sanitizeOverrides(overrides);
    if (!clean) return;
    const name = presetName.trim() || `Experimento ${new Date().toLocaleTimeString('pt-BR')}`;
    const next: SavedExperimentPreset = {
      id: `pre_${Date.now().toString(36)}`,
      name,
      createdAt: new Date().toISOString(),
      overrides: clean,
    };
    const updated = [next, ...presets];
    setPresets(updated);
    saveExperimentPresets(updated);
    setPresetName('');
  };

  const handleDeletePreset = (id: string) => {
    const updated = presets.filter((p) => p.id !== id);
    setPresets(updated);
    saveExperimentPresets(updated);
  };

  const editableCount = useMemo(
    () =>
      CARDS.filter((c) => {
        const info = isCardExperimentallyEditable(c.id);
        return info.baseAtkEditable || info.paramCount > 0;
      }).length,
    []
  );

  return (
    <div className="max-w-6xl space-y-5">
      <div className="border-b border-white/10 pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#B8B0A0]">
            Overrides Contextuais · Isolamento Total
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#F4EFE4] tracking-wide mt-0.5">
            Modificações Experimentais de Cartas
          </h2>
          <p className="text-xs text-[#B8B0A0] mt-1 max-w-2xl">
            Altere o ATK base das 86 Invocações e {EXPERIMENTAL_PARAM_REGISTRY.length} parâmetros
            numéricos reais conectados ao motor ({editableCount}/150 cartas editáveis). Efeitos
            puramente estruturais são marcados honestamente como não editáveis. Nenhuma partida
            normal ou dado do catálogo oficial é modificado.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right tabular-nums">
            <div className="text-[11px] uppercase tracking-wider text-[#9E978B]">
              Alterações ativas
            </div>
            <div
              data-testid="overrides-active-count"
              className="font-display text-2xl font-bold text-[#F2B45B]"
            >
              {diffs.length}
            </div>
          </div>
          {diffs.length > 0 && (
            <button
              type="button"
              data-testid="overrides-reset-all-btn"
              onClick={() => onChange({})}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs border border-[#E06D58]/60 text-[#F2CAC2] hover:bg-[#E06D58]/10 cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Restaurar tudo</span>
            </button>
          )}
        </div>
      </div>

      {/* Active diff summary + local presets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-3.5 bg-[#15181E] border border-white/10 space-y-2">
          <div className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
            Resumo das alterações ativas ({diffs.length})
          </div>
          {diffs.length === 0 ? (
            <p className="text-xs text-[#8E877A]">
              Todas as 150 cartas estão com valores oficiais. Ajuste qualquer campo abaixo para
              habilitar simulações experimentais e comparação pareada A/B.
            </p>
          ) : (
            <div className="max-h-32 overflow-y-auto divide-y divide-white/8 text-xs tabular-nums">
              {diffs.map((d) => (
                <div key={d.key} className="py-1 flex items-center justify-between gap-2">
                  <span className="text-[#ECE6D8] truncate">
                    <span className="text-[#9E978B]">#{d.cardId}</span> {d.cardName} ·{' '}
                    <span className="text-[#B8B0A0]">{d.label}</span>
                  </span>
                  <span className="shrink-0">
                    <span className="text-[#8E877A]">{d.original}</span> →{' '}
                    <strong className="text-[#F2B45B]">{d.experimental}</strong>{' '}
                    <span className={d.delta > 0 ? 'text-[#81A7A0]' : 'text-[#E06D58]'}>
                      ({d.delta > 0 ? `+${d.delta}` : d.delta} {d.unit})
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-3.5 bg-[#15181E] border border-white/10 space-y-2.5">
          <div className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
            Presets experimentais locais (isolados do SaveData)
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Nome do preset (ex.: Nerf Orun v2)..."
              className="flex-1 px-2.5 py-1.5 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none"
            />
            <button
              type="button"
              disabled={diffs.length === 0}
              onClick={handleSavePreset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#F2B45B]/70 text-[#F2B45B] disabled:opacity-35 hover:bg-[#F2B45B]/10 cursor-pointer"
            >
              <Save size={12} />
              <span>Salvar</span>
            </button>
          </div>
          {presets.length > 0 ? (
            <div className="max-h-24 overflow-y-auto divide-y divide-white/8 text-xs">
              {presets.map((p) => (
                <div key={p.id} className="py-1 flex items-center justify-between gap-2">
                  <span className="text-[#ECE6D8] truncate">
                    {p.name}{' '}
                    <span className="text-[10px] text-[#8E877A] tabular-nums">
                      ({diffOverrides(p.overrides).length} alt.)
                    </span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onChange(sanitizeOverrides(p.overrides) ?? {})}
                      className="inline-flex items-center gap-1 text-[11px] text-[#81A7A0] hover:underline cursor-pointer"
                    >
                      <FolderOpen size={11} />
                      <span>Carregar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(p.id)}
                      className="text-[#E06D58] hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-[#8E877A]">Nenhum preset salvo neste navegador.</p>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          data-testid="overrides-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, #ID ou parâmetro..."
          className="flex-1 min-w-[220px] px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none"
        />
        <select
          value={archFilter}
          onChange={(e) => setArchFilter(e.target.value as Archetype | 'all')}
          className="px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] cursor-pointer"
        >
          <option value="all">Todos os arquétipos</option>
          {(Object.keys(ARCHETYPE_DISPLAY_LABELS) as Archetype[]).map((a) => (
            <option key={a} value={a}>
              {ARCHETYPE_DISPLAY_LABELS[a]}
            </option>
          ))}
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as CardCategory | 'all')}
          className="px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] cursor-pointer"
        >
          <option value="all">Todas as categorias</option>
          <option value="monster">Invocações</option>
          <option value="spell">Magias</option>
          <option value="response">Respostas</option>
        </select>
        <select
          value={onlyFilter}
          onChange={(e) =>
            setOnlyFilter(e.target.value as 'all' | 'editable' | 'modified' | 'locked')
          }
          className="px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] cursor-pointer"
        >
          <option value="all">Todas (150)</option>
          <option value="editable">Editáveis ({editableCount})</option>
          <option value="modified">Modificadas ({modifiedCardIds.size})</option>
          <option value="locked">Não editáveis ({CARDS.length - editableCount})</option>
        </select>
        <span className="text-xs text-[#9E978B] tabular-nums ml-auto">
          Exibindo {filteredCards.length} carta(s)
        </span>
      </div>

      {/* Card table */}
      <div className="border border-white/10 bg-[#13161C] divide-y divide-white/8">
        {filteredCards.map((card) => {
          const editInfo = isCardExperimentallyEditable(card.id);
          const params = PARAMS_BY_CARD_ID[card.id] ?? [];
          const isMod = modifiedCardIds.has(card.id);
          const curAtk = overrides.baseAtk?.[card.id] ?? card.baseAtk ?? 0;

          return (
            <div
              key={card.id}
              data-testid={`override-card-${card.id}`}
              className={`px-4 py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start ${
                isMod ? 'bg-[#201A12]' : ''
              }`}
            >
              <div className="lg:col-span-5 space-y-0.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#9E978B] tabular-nums font-medium">#{card.id}</span>
                  <span className="font-semibold text-[#F4EFE4]">{card.name}</span>
                  {card.isHero && (
                    <span className="text-[10px] uppercase tracking-wider text-[#F2B45B]">
                      Herói
                    </span>
                  )}
                  {isMod && (
                    <span className="text-[10px] uppercase tracking-wider text-[#F2B45B] ml-auto">
                      Modificada
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#9E978B]">
                  {ARCHETYPE_DISPLAY_LABELS[card.archetype]} ·{' '}
                  {card.category === 'monster'
                    ? `Invocação${card.cardClass ? ` (${card.cardClass})` : ''}`
                    : card.category === 'response'
                      ? 'Resposta'
                      : card.isEquipment
                        ? 'Equipamento'
                        : 'Magia'}
                </div>
                <p className="text-[11px] text-[#ABA394] leading-snug pt-0.5">{card.effectText}</p>
              </div>

              <div className="lg:col-span-6 space-y-2">
                {!editInfo.baseAtkEditable && editInfo.paramCount === 0 ? (
                  <div className="flex items-center gap-2 text-[11px] text-[#8E877A] py-1">
                    <Lock size={12} className="shrink-0" />
                    <span>Não editável com segurança — {editInfo.reasonIfLocked}</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {editInfo.baseAtkEditable && typeof card.baseAtk === 'number' && (
                      <div className="px-2.5 py-2 bg-[#0F1115] border border-white/10 flex items-center justify-between gap-2 text-xs tabular-nums">
                        <div>
                          <div className="text-[11px] text-[#ECE6D8] font-medium">ATK base</div>
                          <div className="text-[10px] text-[#8E877A]">
                            Oficial: {card.baseAtk} ({BASE_ATK_MIN}–{BASE_ATK_MAX})
                          </div>
                        </div>
                        <input
                          type="number"
                          aria-label={`ATK base de ${card.name}`}
                          data-testid={`override-atk-${card.id}`}
                          min={BASE_ATK_MIN}
                          max={BASE_ATK_MAX}
                          value={curAtk}
                          onChange={(e) =>
                            setBaseAtk(card.id, Number(e.target.value), card.baseAtk!)
                          }
                          className={`w-20 pl-2.5 pr-1 py-1 bg-[#161920] border text-left text-xs tabular-nums focus:outline-none ${
                            curAtk !== card.baseAtk
                              ? 'border-[#F2B45B] text-[#F2B45B] font-semibold'
                              : 'border-white/15 text-[#F4EFE4]'
                          }`}
                        />
                      </div>
                    )}

                    {params.map((p) => {
                      const val = overrides.params?.[p.key] ?? p.defaultValue;
                      const changed = val !== p.defaultValue;
                      return (
                        <div
                          key={p.key}
                          className="px-2.5 py-2 bg-[#0F1115] border border-white/10 flex items-center justify-between gap-2 text-xs tabular-nums"
                          title={p.description}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] text-[#ECE6D8] font-medium truncate">
                              {p.label}
                            </div>
                            <div className="text-[10px] text-[#8E877A]">
                              Oficial: {p.defaultValue} {p.unit} ({p.min}–{p.max})
                            </div>
                          </div>
                          <input
                            type="number"
                            aria-label={`${p.label} de ${card.name}`}
                            data-testid={`override-param-${p.key}`}
                            min={p.min}
                            max={p.max}
                            step={p.step}
                            value={val}
                            onChange={(e) => setParam(p.key, Number(e.target.value), p.defaultValue)}
                            className={`w-20 pl-2.5 pr-1 py-1 bg-[#161920] border text-left text-xs tabular-nums focus:outline-none shrink-0 ${
                              changed
                                ? 'border-[#F2B45B] text-[#F2B45B] font-semibold'
                                : 'border-white/15 text-[#F4EFE4]'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-1 flex lg:justify-end">
                {isMod && (
                  <button
                    type="button"
                    onClick={() => resetCard(card.id)}
                    className="text-[11px] text-[#B8B0A0] hover:text-[#F2B45B] cursor-pointer"
                    title="Restaurar carta"
                  >
                    Reverter
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
