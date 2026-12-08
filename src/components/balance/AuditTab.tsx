import React from 'react';
import { Play, ShieldAlert } from 'lucide-react';
import { OpponentDifficulty } from '../../engine/deckGenerator';
import { AUDIT_PRESET_TABLE, estimateMatchCount } from '../../balance/planBuilder';
import { AuditConfig, AuditPreset, AuditScope } from '../../balance/types';

interface AuditTabProps {
  config: AuditConfig;
  activeOverrideCount: number;
  running: boolean;
  onChange: (next: AuditConfig) => void;
  onStart: () => void;
}

const SCOPE_OPTIONS: Array<{ id: AuditScope; title: string; subtitle: string }> = [
  {
    id: 'archetypes',
    title: '6 Arquétipos Puros',
    subtitle: 'Todos os 15 pares entre as 6 estratégias puras.',
  },
  {
    id: 'strategies',
    title: '18 Estratégias do Gerador',
    subtitle: 'Todos os 153 pares oficiais (puras, duplas, independentes e risco).',
  },
  {
    id: 'full',
    title: 'Auditoria Completa',
    subtitle: 'As 18 estratégias geradas + os 7 decks iniciais oficiais.',
  },
];

const PRESET_OPTIONS: Array<{ id: AuditPreset; label: string; desc: string }> = [
  { id: 'rapido', label: 'Rápido', desc: 'Leitura inicial ágil' },
  { id: 'padrao', label: 'Padrão', desc: 'Equilíbrio velocidade/amostra' },
  { id: 'aprofundado', label: 'Aprofundado', desc: 'Maior precisão estatística' },
  { id: 'manual', label: 'Manual', desc: 'Defina partidas por par' },
];

export const AuditTab: React.FC<AuditTabProps> = ({
  config,
  activeOverrideCount,
  running,
  onChange,
  onStart,
}) => {
  const est = estimateMatchCount(config);

  const handleScope = (scope: AuditScope) => {
    const nextMpp =
      config.preset === 'manual'
        ? config.matchesPerPair
        : AUDIT_PRESET_TABLE[config.preset][scope];
    onChange({ ...config, scope, matchesPerPair: nextMpp });
  };

  const handlePreset = (preset: AuditPreset) => {
    const nextMpp =
      preset === 'manual'
        ? config.matchesPerPair
        : AUDIT_PRESET_TABLE[preset][config.scope];
    onChange({ ...config, preset, matchesPerPair: nextMpp });
  };

  const hasOverrides = activeOverrideCount > 0;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="border-b border-white/10 pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#B8B0A0]">
            Modo A · Varredura Sistemática
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#F4EFE4] tracking-wide mt-0.5">
            Auditoria Automática
          </h2>
          <p className="text-xs text-[#B8B0A0] mt-1 max-w-2xl">
            Executa todos os confrontos do escopo escolhido com alternância automática do 1º jogador,
            separando inclusão do gerador de força real em partida e destacando desvios, sinergias e
            vieses conhecidos da IA local.
          </p>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-[11px] uppercase tracking-wider text-[#9E978B]">
            Total estimado
          </div>
          <div
            data-testid="audit-estimated-total"
            className="font-display text-2xl font-bold text-[#F2B45B]"
          >
            {est.totalMatches.toLocaleString('pt-BR')} partidas
          </div>
          <div className="text-[11px] text-[#9E978B]">
            {est.participants} decks · {est.pairings} pares · {config.matchesPerPair}/par
            {est.arms === 2 ? ' · A/B (2×)' : ''}
          </div>
        </div>
      </div>

      {/* Scope */}
      <section className="space-y-2.5">
        <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
          1. Escopo da auditoria
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SCOPE_OPTIONS.map((opt) => {
            const active = config.scope === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`audit-scope-${opt.id}`}
                onClick={() => handleScope(opt.id)}
                className={`text-left p-3.5 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#211B15] border-[#F2B45B]/80 text-[#F4EFE4]'
                    : 'bg-[#15181E] border-white/10 text-[#CFC7B7] hover:border-white/25'
                }`}
              >
                <div className="text-sm font-semibold">{opt.title}</div>
                <div className="text-xs text-[#A59D8F] mt-1 leading-relaxed">{opt.subtitle}</div>
              </button>
            );
          })}
        </div>
        {config.scope === 'full' && (
          <label className="inline-flex items-center gap-2 text-xs text-[#CFC7B7] pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={config.includeStartersInFull}
              onChange={(e) =>
                onChange({ ...config, includeStartersInFull: e.target.checked })
              }
              className="accent-[#F2B45B]"
            />
            <span>Incluir os 7 decks iniciais oficiais na matriz completa</span>
          </label>
        )}
      </section>

      {/* Preset & volume */}
      <section className="space-y-2.5">
        <h3 className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
          2. Volume de amostra
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {PRESET_OPTIONS.map((p) => {
            const active = config.preset === p.id;
            const mppPreview =
              p.id === 'manual' ? config.matchesPerPair : AUDIT_PRESET_TABLE[p.id][config.scope];
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`audit-preset-${p.id}`}
                onClick={() => handlePreset(p.id)}
                className={`text-left px-3.5 py-2.5 border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#211B15] border-[#F2B45B]/80 text-[#F4EFE4]'
                    : 'bg-[#15181E] border-white/10 text-[#CFC7B7] hover:border-white/25'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider">{p.label}</span>
                  <span className="text-[11px] text-[#F2B45B] tabular-nums">{mppPreview}/par</span>
                </div>
                <div className="text-[11px] text-[#9E978B] mt-0.5">{p.desc}</div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">
              Partidas por par
            </span>
            <input
              type="number"
              min={1}
              max={200}
              value={config.matchesPerPair}
              onChange={(e) =>
                onChange({
                  ...config,
                  preset: 'manual',
                  matchesPerPair: Math.max(1, Math.min(200, Number(e.target.value) || 1)),
                })
              }
              className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0]">
              Dificuldade do gerador
            </span>
            <select
              value={config.difficulty}
              onChange={(e) =>
                onChange({ ...config, difficulty: Number(e.target.value) as OpponentDifficulty })
              }
              className="w-full px-3 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none cursor-pointer"
            >
              {[1, 2, 3, 4, 5].map((d) => (
                <option key={d} value={d}>
                  Nível {d} {d === 3 ? '(Padrão)' : d === 5 ? '(Máx. otimizado)' : ''}
                </option>
              ))}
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

          <div className="grid grid-cols-2 gap-2">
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
                className="w-full px-2.5 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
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
                className="w-full px-2.5 py-2 bg-[#121418] border border-white/15 text-xs text-[#F4EFE4] tabular-nums focus:border-[#F2B45B] focus:outline-none"
              />
            </label>
          </div>
        </div>
      </section>

      {/* Overrides / A/B */}
      <section className="p-4 bg-[#15181E] border border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-[0.16em] text-[#D6C9A7] font-semibold">
            3. Modificações experimentais &amp; Comparação A/B
          </span>
          <span className="text-xs text-[#B8B0A0] tabular-nums">
            {hasOverrides
              ? `${activeOverrideCount} alteração(ões) ativa(s) na aba Modificações`
              : 'Nenhuma alteração experimental ativa (somente regras oficiais)'}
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
            <span>Aplicar modificações experimentais</span>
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
              disabled={!hasOverrides || !config.useOverrides}
              checked={hasOverrides && config.useOverrides && config.compareAB}
              onChange={(e) => onChange({ ...config, compareAB: e.target.checked })}
              className="accent-[#F2B45B]"
            />
            <span>
              Executar comparação pareada A/B (Baseline vs Experimental com mesmas seeds — dobra o total)
            </span>
          </label>
        </div>
      </section>

      {est.totalMatches > 1500 && (
        <div className="flex items-start gap-2.5 px-3.5 py-2.5 bg-[#231B12] border border-[#F2B45B]/45 text-xs text-[#E8D7B7]">
          <ShieldAlert size={15} className="text-[#F2B45B] shrink-0 mt-0.5" />
          <span>
            Volume alto ({est.totalMatches.toLocaleString('pt-BR')} partidas). A simulação roda em
            Web Worker local sem travar a interface e pode ser cancelada a qualquer momento mantendo
            o relatório parcial exportável.
          </span>
        </div>
      )}

      <div className="flex items-center gap-4 pt-1">
        <button
          type="button"
          data-testid="audit-start-btn"
          disabled={running}
          onClick={onStart}
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#B36634] hover:bg-[#C6743E] disabled:opacity-50 border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold text-xs uppercase tracking-[0.1em] transition-colors cursor-pointer"
        >
          <Play size={14} />
          <span>Iniciar Auditoria ({est.totalMatches.toLocaleString('pt-BR')})</span>
        </button>
        <span className="text-xs text-[#9E978B]">
          100% offline · Alternância 50/50 do 1º jogador · Partidas travadas não contam como empate.
        </span>
      </div>
    </div>
  );
};
