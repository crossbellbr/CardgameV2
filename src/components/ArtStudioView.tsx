import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, RotateCcw, Search, Upload } from 'lucide-react';
import {
  Archetype,
  ARCHETYPE_META,
  CardDefinition,
  CARDS,
  getCardTypeLabel,
  RARITY_META,
} from '../data/cards';
import { BUILTIN_CARD_ART, CARD_ART_MANIFEST, getCardArtStatus } from '../data/assets';
import { CARD_ART_PROMPTS } from '../data/cardArtPrompts';
import { GameCard } from './GameCard';
import { CardInspectModal } from './CardInspectModal';

interface ArtStudioViewProps {
  customArtMap: Record<number, string>;
  onSaveCustomArt: (cardId: number, dataUrl: string) => Promise<void>;
  onDeleteCustomArt: (cardId: number) => Promise<void>;
  onBack: () => void;
}

export const ArtStudioView: React.FC<ArtStudioViewProps> = ({
  customArtMap,
  onSaveCustomArt,
  onDeleteCustomArt,
  onBack,
}) => {
  const [archFilter, setArchFilter] = useState<Archetype | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'painted' | 'vector'>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [inspectCard, setInspectCard] = useState<CardDefinition | null>(null);
  const [uploadCardId, setUploadCardId] = useState<number | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const paintedCount = useMemo(() => {
    return CARDS.filter((c) => Boolean(BUILTIN_CARD_ART[c.id] || customArtMap[c.id])).length;
  }, [customArtMap]);

  const customCount = Object.keys(customArtMap).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CARDS.filter((c) => {
      if (archFilter !== 'all' && c.archetype !== archFilter) return false;
      const hasRaster = Boolean(BUILTIN_CARD_ART[c.id] || customArtMap[c.id]);
      if (statusFilter === 'painted' && !hasRaster) return false;
      if (statusFilter === 'vector' && hasRaster) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.code.includes(q)) return false;
      return true;
    });
  }, [archFilter, statusFilter, query, customArtMap]);

  const handleCopyPrompt = async (cardId: number) => {
    const spec = CARD_ART_PROMPTS[cardId];
    if (!spec) return;
    try {
      await navigator.clipboard.writeText(spec.prompt);
      setCopiedId(cardId);
      window.setTimeout(() => setCopiedId((prev) => (prev === cardId ? null : prev)), 1800);
    } catch {
      setStatusNote('Não foi possível copiar automaticamente; selecione o texto do prompt.');
    }
  };

  const triggerUpload = (cardId: number) => {
    setUploadCardId(cardId);
    fileInputRef.current?.click();
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadCardId === null) return;
    if (!file.type.startsWith('image/')) {
      setStatusNote('Selecione um arquivo de imagem PNG, JPG ou WebP.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await onSaveCustomArt(uploadCardId, reader.result);
        setStatusNote(`Arte personalizada salva localmente para a carta #${String(uploadCardId).padStart(2, '0')}.`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileSelected}
      />

      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-white/10 bg-[#12151A]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Menu</span>
          </button>
          <div>
            <h1 className="font-display text-xl font-bold text-[#F4EFE4]">
              Ateliê de Arte · Manifesto das {CARD_ART_MANIFEST.length} Cartas
            </h1>
            <p className="text-xs text-[#9C9588]">
              Registro oficial de ilustrações pintadas integradas, cartas pendentes (vetorial provisória) e prompts de direção visual
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums text-[#C8C0B0]">
          <span>
            Concluídas (pintadas): <strong className="text-[#F2B45B]">{paintedCount}/{CARD_ART_MANIFEST.length}</strong>
          </span>
          <span>·</span>
          <span>
            Pendentes: <strong className="text-[#D99B8C]">{CARD_ART_MANIFEST.length - paintedCount}</strong>
          </span>
          <span>·</span>
          <span>
            Importadas localmente: <strong className="text-[#81A7A0]">{customCount}</strong>
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="px-6 py-3 border-b border-white/10 bg-[#101318] flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E877A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar carta por nome ou número..."
            className="w-full pl-8 pr-3 py-1.5 bg-[#161A21] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['all', 'ferruneos', 'vigilia', 'orun', 'miriades', 'companhia', 'seiva', 'independent'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setArchFilter(a)}
              className={`px-2.5 py-1.5 border cursor-pointer ${
                archFilter === a
                  ? 'bg-[#26211A] border-[#F2B45B] text-[#F2B45B]'
                  : 'bg-[#161A21] border-white/10 text-[#C8C0B0] hover:border-white/25'
              }`}
            >
              {a === 'all' ? 'Todos' : ARCHETYPE_META[a].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-xs ml-auto">
          {(
            [
              { id: 'all', label: `Todas (${CARD_ART_MANIFEST.length})` },
              { id: 'painted', label: `Pintadas (${paintedCount})` },
              { id: 'vector', label: `Pendentes (${CARD_ART_MANIFEST.length - paintedCount})` },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatusFilter(s.id)}
              className={`px-2.5 py-1.5 border cursor-pointer ${
                statusFilter === s.id
                  ? 'bg-[#1C262B] border-[#81A7A0] text-[#81A7A0]'
                  : 'bg-[#161A21] border-white/10 text-[#A8A092]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {statusNote && (
        <div className="px-6 py-2 bg-[#1A211F] border-b border-[#81A7A0]/35 flex items-center justify-between text-xs text-[#D6EAE5]">
          <span>{statusNote}</span>
          <button type="button" onClick={() => setStatusNote(null)} className="underline cursor-pointer">
            Fechar
          </button>
        </div>
      )}

      {/* Card Prompt & Art Grid */}
      <div className="flex-1 p-6 max-w-[1600px] w-full mx-auto grid grid-cols-1 xl:grid-cols-2 gap-4">
        {filtered.map((card) => {
          const spec = CARD_ART_PROMPTS[card.id];
          const isCustom = Boolean(customArtMap[card.id]);
          const isBuiltin = Boolean(BUILTIN_CARD_ART[card.id]);
          return (
            <article
              key={card.id}
              className="grid grid-cols-[142px_1fr] gap-4 p-4 bg-[#13161C] border border-white/10"
            >
              <div className="w-[142px] aspect-[5/7.1] shrink-0">
                <GameCard
                  card={card}
                  size="grid"
                  customArtUrl={customArtMap[card.id]}
                  onClick={() => setInspectCard(card)}
                />
              </div>

              <div className="flex flex-col justify-between gap-2 min-w-0">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-[#F4EFE4] truncate">
                      #{card.code} · {card.name}
                    </h2>
                    <span
                      className="text-[10px] font-medium shrink-0"
                      style={{ color: RARITY_META[card.rarity].color }}
                    >
                      {RARITY_META[card.rarity].label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9C9588]">
                    {ARCHETYPE_META[card.archetype].label} · {getCardTypeLabel(card)} ·{' '}
                    <span
                      className={
                        getCardArtStatus(card.id, customArtMap) === 'painted'
                          ? 'text-[#F2B45B]'
                          : 'text-[#D99B8C]'
                      }
                    >
                      {isCustom
                        ? 'Arte importada (local)'
                        : isBuiltin
                        ? 'Concluída · Arte pintada'
                        : 'Pendente · Vetorial provisória'}
                    </span>
                  </p>
                  <div className="p-2 bg-[#0D0F14] border border-white/8 text-[11px] text-[#BEB6A7] leading-relaxed max-h-24 overflow-y-auto select-text">
                    {spec?.prompt}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt(card.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 text-[11px] text-[#F1EBE0] cursor-pointer"
                  >
                    {copiedId === card.id ? <Check size={12} className="text-[#81A7A0]" /> : <Copy size={12} />}
                    <span>{copiedId === card.id ? 'Prompt copiado' : 'Copiar prompt'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => triggerUpload(card.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#2A2016] hover:bg-[#38291B] border border-[#F2B45B]/50 text-[11px] text-[#F2B45B] cursor-pointer"
                  >
                    <Upload size={12} />
                    <span>Importar arte</span>
                  </button>

                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => void onDeleteCustomArt(card.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#1F1718] hover:bg-[#2B1D1F] border border-[#C98A7A]/40 text-[11px] text-[#D99B8C] cursor-pointer"
                    >
                      <RotateCcw size={12} />
                      <span>Restaurar</span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <CardInspectModal
        card={inspectCard}
        customArtUrl={inspectCard ? customArtMap[inspectCard.id] : undefined}
        onClose={() => setInspectCard(null)}
      />
    </div>
  );
};
