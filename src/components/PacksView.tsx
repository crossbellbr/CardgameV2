import React, { useRef, useState } from 'react';
import { ArrowLeft, PackageOpen } from 'lucide-react';
import { CardDefinition, getCard, RARITY_META } from '../data/cards';
import { PACK_SPECS, PackOpenResult, PackSpec, PackType } from '../engine/economy';
import { PackTransactionLog } from '../utils/storage';
import { GameCard } from './GameCard';
import { ArchetypeCrest, PointsCoinIcon, RaritySealIcon } from './GameIcons';
import { CardInspectModal } from './CardInspectModal';
import { soundFx } from '../utils/audio';

interface PacksViewProps {
  points: number;
  collection: Record<number, number>;
  packHistory: PackTransactionLog[];
  customArtMap: Record<number, string>;
  onPurchasePack: (packType: PackType) => PackOpenResult | null;
  onBack: () => void;
}

const PACK_ACTIVE_TEXT: Record<PackType, string> = {
  general: '#F2D399',
  independent: '#E6DFD1',
  ferruneos: '#F2B45B',
  vigilia: '#F09075',
  orun: '#9AC9C0',
};

export const PacksView: React.FC<PacksViewProps> = ({
  points,
  collection,
  packHistory,
  customArtMap,
  onPurchasePack,
  onBack,
}) => {
  const [selectedPack, setSelectedPack] = useState<PackSpec>(PACK_SPECS[0]);
  const [isOpening, setIsOpening] = useState(false);
  const [lastResult, setLastResult] = useState<PackOpenResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspectCard, setInspectCard] = useState<CardDefinition | null>(null);
  const openingRef = useRef(false);

  const canAfford = points >= selectedPack.price;

  const handleOpenPack = () => {
    if (openingRef.current || isOpening) return;
    if (!canAfford) {
      setErrorMsg(`Pontos insuficientes. Faltam ${selectedPack.price - points} Pontos.`);
      return;
    }
    openingRef.current = true;
    setErrorMsg(null);
    setIsOpening(true);
    const res = onPurchasePack(selectedPack.type);
    if (!res) {
      setErrorMsg('Não foi possível concluir a abertura do pacote.');
      openingRef.current = false;
      setIsOpening(false);
      return;
    }
    soundFx.play('pack');
    setLastResult(res);
    // Brief lock guard against accidental rapid double-click
    window.setTimeout(() => {
      openingRef.current = false;
      setIsOpening(false);
    }, 380);
  };

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-[#12151A]">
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
            <h1 className="font-display text-xl font-bold text-[#F4EFE4]">Pacotes de Cartas</h1>
            <p className="text-xs text-[#9C9588]">
              4 cartas por pacote · Probabilidades exatas exibidas antes da compra · Duplicatas excedentes viram Pontos automaticamente
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-4 py-2 bg-[#1A1610] border border-[#F2B45B]/45 tabular-nums">
          <PointsCoinIcon size={18} />
          <span className="text-lg font-bold text-[#F2B45B]" data-testid="points-balance">
            {points}
          </span>
          <span className="text-xs text-[#C8C0B0]">Pontos</span>
        </div>
      </div>

      <div className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-8">
        {/* Pack Selection Grid */}
        <section className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {PACK_SPECS.map((spec) => {
            const active = selectedPack.type === spec.type;
            const accent = PACK_ACTIVE_TEXT[spec.type];
            const affordable = points >= spec.price;
            return (
              <button
                key={spec.type}
                type="button"
                onClick={() => {
                  setSelectedPack(spec);
                  setErrorMsg(null);
                }}
                className={`p-4 text-left border transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                  active
                    ? 'bg-[#1D2129] border-[#F2B45B]'
                    : 'bg-[#13161C] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <ArchetypeCrest archetype={spec.archetype ?? 'independent'} size={20} />
                    <span className="text-[11px] uppercase tracking-wider text-[#9C9588]">4 cartas</span>
                  </div>
                  <h2
                    className="font-display text-sm font-bold text-[#F4EFE4] leading-snug"
                    style={active ? { color: accent } : undefined}
                  >
                    {spec.name}
                  </h2>
                  <p className="text-[11px] text-[#ABA395] leading-snug">{spec.composition}</p>
                </div>

                <div className="pt-2 border-t border-white/10 flex items-center justify-between tabular-nums">
                  <span className={`inline-flex items-center gap-1 text-sm font-bold ${affordable ? 'text-[#F2B45B]' : 'text-[#8C8578]'}`}>
                    <PointsCoinIcon size={14} color={affordable ? '#F2B45B' : '#8C8578'} />
                    {spec.price}
                  </span>
                  <span className="text-[10px] text-[#9C9588]">
                    {affordable ? 'Disponível' : 'Insuficiente'}
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Active Pack Specification + Mandatory Pre-Purchase Probability Table */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-6 bg-[#13161C] border border-white/12 p-6">
          <div className="space-y-4 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-[#A8A092]">
                <ArchetypeCrest archetype={selectedPack.archetype ?? 'independent'} size={16} />
                <span>{selectedPack.composition}</span>
              </div>
              <h2 className="font-display text-2xl font-bold text-[#F4EFE4]">
                {selectedPack.name}
              </h2>
              <p className="text-sm text-[#CEC6B6] leading-relaxed">{selectedPack.description}</p>
              <p className="text-xs text-[#9C9588]">
                Limites da coleção: até 2 cópias por carta comum/mágica/resposta e até 1 cópia por Herói. Cópias excedentes são convertidas na hora: Comum +15 · Incomum +25 · Rara +50 · Épica +90 · Lendária +150 · Herói +300 Pontos.
              </p>
              {selectedPack.poolNote && (
                <p className="text-xs text-[#81A7A0] leading-relaxed pt-1">
                  {selectedPack.poolNote}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              {errorMsg && <p className="text-xs text-[#E06D58]">{errorMsg}</p>}
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  data-testid="open-pack-button"
                  disabled={!canAfford || isOpening}
                  onClick={handleOpenPack}
                  className={`inline-flex items-center gap-2 px-6 py-3 font-display font-bold text-sm uppercase tracking-wider border transition-colors ${
                    canAfford && !isOpening
                      ? 'bg-[#B36634] hover:bg-[#C6743E] border-[#F2B45B]/80 text-[#0D0E11] cursor-pointer'
                      : 'bg-[#1D2026] border-white/10 text-[#6F6A62] cursor-not-allowed'
                  }`}
                >
                  <PackageOpen size={17} />
                  <span>
                    {isOpening ? 'Abrindo...' : `Abrir ${selectedPack.name} (${selectedPack.price} Pontos)`}
                  </span>
                </button>
                <span className="text-xs text-[#9C9588] tabular-nums">
                  Saldo após compra: {Math.max(0, points - selectedPack.price)} Pontos (+ conversões)
                </span>
              </div>
            </div>
          </div>

          {/* Exact probability table (Doc Complementar §16) */}
          <div className="bg-[#0F1216] border border-white/10 p-4 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D6C9A7]">
              Tabela Oficial de Probabilidades (antes da compra)
            </h3>
            <table className="w-full text-xs tabular-nums border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[#9C9588] text-left">
                  <th className="py-2 font-medium">Raridade</th>
                  <th className="py-2 font-medium text-right">
                    {selectedPack.archetype ? 'Espaços 1–3 (Arquétipo)' : 'Cada Carta (4)'}
                  </th>
                  {selectedPack.archetype && (
                    <th className="py-2 font-medium text-right">4.º Espaço (Indep.)</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {selectedPack.oddsRows.map((row) => (
                  <tr key={row.rarity} className="border-b border-white/5">
                    <td className="py-2">
                      <span className="inline-flex items-center gap-1.5" style={{ color: RARITY_META[row.rarity].color }}>
                        <RaritySealIcon rarity={row.rarity} size={12} />
                        {RARITY_META[row.rarity].label}
                      </span>
                    </td>
                    <td className="py-2 text-right text-[#F1EBE0] font-medium">
                      {row.primaryPercent}
                    </td>
                    {selectedPack.archetype && (
                      <td className="py-2 text-right text-[#C8C0B0]">
                        {row.fourthSlotPercent}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-[#7D766A] pt-1">
              Sem sistema de garantia oculta (pity). Cada carta é sorteada de forma independente e justa dentro da sua raridade.
            </p>
          </div>
        </section>

        {/* Opened Pack Reveal Stage */}
        {lastResult && (
          <section
            data-testid="pack-reveal-stage"
            className="bg-[#12161D] border border-[#F2B45B]/45 p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F2B45B]">
                  Cartas Reveladas
                </h2>
                <p className="text-xs text-[#BEB6A7] tabular-nums">
                  Custo: -{lastResult.pricePaid} Pontos · Retorno por duplicatas: +{lastResult.totalConvertedPoints} Pontos · Saldo atual: {lastResult.nextPoints} Pontos
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLastResult(null)}
                className="px-3 py-1.5 text-xs bg-[#1C212A] hover:bg-[#252B36] border border-white/15 cursor-pointer"
              >
                Fechar revelação
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {lastResult.cards.map((item, idx) => {
                const card = getCard(item.cardId);
                return (
                  <div key={`${lastResult.transactionId}-${idx}`} className="space-y-2 anim-pack-reveal">
                    <div className="aspect-[5/7.1] w-full max-w-[230px] mx-auto">
                      <GameCard
                        card={card}
                        size="grid"
                        customArtUrl={customArtMap[card.id]}
                        onClick={() => setInspectCard(card)}
                      />
                    </div>
                    <div className="text-center text-xs tabular-nums space-y-0.5">
                      <p className="text-[#9C9588] text-[10px]">{item.slotLabel}</p>
                      {item.isDuplicate ? (
                        <p className="font-semibold text-[#F2B45B]">
                          Duplicata · +{item.convertedPoints} Pontos
                        </p>
                      ) : item.isNew ? (
                        <p className="font-semibold text-[#81A7A0]">
                          Nova na coleção ({item.newOwnedCount}/{card.isHero ? 1 : 2})
                        </p>
                      ) : (
                        <p className="text-[#ECE6D8]">
                          Cópia {item.newOwnedCount}/{card.isHero ? 1 : 2}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Recent pack log */}
        {packHistory.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092]">
              Histórico Recente de Aberturas ({packHistory.length})
            </h3>
            <div className="divide-y divide-white/8 border border-white/10 bg-[#12151A]">
              {packHistory.slice(0, 8).map((entry) => (
                <div
                  key={entry.transactionId}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-[#F1EBE0] font-medium">
                      {PACK_SPECS.find((s) => s.type === entry.packType)?.name ?? entry.packType}
                    </span>
                    <span className="text-[#9C9588]">
                      {entry.cardIds.map((id) => getCard(id).name).join(', ')}
                    </span>
                  </div>
                  <div className="tabular-nums text-[#C8C0B0]">
                    -{entry.pricePaid} Pts
                    {entry.convertedPoints > 0 && (
                      <span className="text-[#F2B45B]"> · +{entry.convertedPoints} conv.</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <CardInspectModal
        card={inspectCard}
        customArtUrl={inspectCard ? customArtMap[inspectCard.id] : undefined}
        ownedCount={inspectCard ? collection[inspectCard.id] ?? 0 : undefined}
        onClose={() => setInspectCard(null)}
      />
    </div>
  );
};
