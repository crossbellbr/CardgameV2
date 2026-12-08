import React, { useState } from 'react';
import {
  getPackagingArtUrl,
  getPackagingCardTitle,
  PACK_PACKAGING_CONFIG,
  PackPackagingConfig,
} from '../data/cardFinishes';
import { PackType } from '../engine/economy';
import { ArchetypeCrest, HollowStarEmblem } from './GameIcons';

interface ArtSliceProps {
  cardId: number;
  objectPosition?: string;
  className?: string;
  clipPath?: string;
  opacity?: number;
  config: PackPackagingConfig;
}

const ArtSlice: React.FC<ArtSliceProps> = ({
  cardId,
  objectPosition = '50% 30%',
  className = '',
  clipPath,
  opacity = 1,
  config,
}) => {
  const [failed, setFailed] = useState(false);
  const url = getPackagingArtUrl(cardId);
  const title = getPackagingCardTitle(cardId);

  if (!url || failed) {
    return (
      <div
        className={`relative w-full h-full flex items-center justify-center ${className}`}
        style={{
          clipPath,
          opacity,
          background: `radial-gradient(circle at 50% 35%, ${config.foilRim}44 0%, ${config.foilPrimary} 55%, ${config.foilDark} 100%)`,
        }}
        aria-hidden="true"
      >
        {config.archetype ? (
          <ArchetypeCrest archetype={config.archetype} size={28} />
        ) : (
          <HollowStarEmblem size={28} />
        )}
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={title}
      data-pack-art-card={cardId}
      draggable={false}
      loading="eager"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover select-none pointer-events-none ${className}`}
      style={{ objectPosition, clipPath, opacity }}
    />
  );
};

interface PackArtCollageProps {
  packType: PackType;
  /** 'box' = wider display box front, 'booster' = tall flexible pouch front, 'side' = tall side/back panel, 'lid' = horizontal lid band */
  surface?: 'box' | 'booster' | 'side' | 'lid' | 'back';
  /** Optional cardId override for side/lid/back panels */
  singleCardId?: number;
  /** Optional subtle crop focal override for the 5 distinct booster pouches in an open box */
  focalPosition?: string;
  className?: string;
}

/**
 * Reusable local-art composition engine for all 8 display boxes & booster pouches.
 * Strictly reuses verified BUILTIN_CARD_ART via PACK_PACKAGING_CONFIG and NEVER references
 * the 4 main-menu reserved card illustrations (#1, #71, #78, #100).
 * Never distorts aspect ratio (always object-cover inside sculpted frames).
 */
export const PackArtCollage: React.FC<PackArtCollageProps> = ({
  packType,
  surface = 'box',
  singleCardId,
  focalPosition,
  className = '',
}) => {
  const cfg = PACK_PACKAGING_CONFIG[packType];
  const primaryPos = focalPosition ?? cfg.boosterCrops[0] ?? '50% 28%';

  if (surface === 'side' || surface === 'lid' || surface === 'back') {
    const id =
      singleCardId ??
      (surface === 'lid'
        ? cfg.lidCardId
        : surface === 'back'
        ? cfg.backCardId
        : cfg.leftSideCardId);
    return (
      <div
        className={`relative w-full h-full overflow-hidden ${className}`}
        style={{ backgroundColor: cfg.foilDark }}
      >
        <ArtSlice
          cardId={id}
          config={cfg}
          objectPosition={surface === 'lid' ? '50% 34%' : '50% 28%'}
          opacity={surface === 'back' ? 0.42 : 0.72}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              surface === 'back'
                ? `linear-gradient(180deg, ${cfg.foilDark}EE 0%, ${cfg.foilPrimary}99 48%, ${cfg.foilDark}F2 100%)`
                : `linear-gradient(180deg, ${cfg.foilDark}C8 0%, transparent 32%, transparent 68%, ${cfg.foilDark}E6 100%)`,
          }}
        />
      </div>
    );
  }

  // Distinct layout compositions per PackType (§2.2 — each box/booster has its own silhouette & cut)
  const renderComposition = () => {
    const sec = cfg.secondaryCardIds;
    switch (cfg.layout) {
      case 'hex_mosaic': {
        // Pacote Geral: 6-card relic mosaic framing central #25 Titã de Obsidiana
        return (
          <>
            <div className="absolute inset-0 grid grid-cols-2 grid-rows-3 gap-[1.5px] opacity-60">
              <ArtSlice cardId={sec[0]} config={cfg} objectPosition="50% 25%" />
              <ArtSlice cardId={sec[1]} config={cfg} objectPosition="50% 22%" />
              <ArtSlice cardId={sec[2]} config={cfg} objectPosition="50% 28%" />
              <ArtSlice cardId={sec[3]} config={cfg} objectPosition="50% 24%" />
              <ArtSlice cardId={sec[4]} config={cfg} objectPosition="50% 38%" />
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition="50% 24%" />
            </div>
            <div
              className="absolute inset-[10%] overflow-hidden shadow-2xl"
              style={{
                clipPath: 'polygon(50% 0%, 100% 18%, 100% 82%, 50% 100%, 0% 82%, 0% 18%)',
                boxShadow: `0 0 0 1px ${cfg.trimGold}88`,
              }}
            >
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-[9.5%] w-[81%] h-[81%] pointer-events-none"
              aria-hidden="true"
            >
              <polygon
                points="50,0.8 99.2,18.2 99.2,81.8 50,99.2 0.8,81.8 0.8,18.2"
                fill="none"
                stroke={cfg.trimGold}
                strokeOpacity="0.72"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
      case 'frontier_split': {
        // Pacote Independente: angled brushed-steel split with central #63 + 3 flank shards
        return (
          <>
            <div className="absolute inset-0">
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
            </div>
            <div
              className="absolute inset-y-0 left-0 w-[34%] overflow-hidden opacity-72"
              style={{ clipPath: 'polygon(0 0, 100% 0, 72% 100%, 0 100%)' }}
            >
              <ArtSlice cardId={sec[0]} config={cfg} objectPosition="50% 32%" />
            </div>
            <div
              className="absolute inset-y-0 right-0 w-[34%] overflow-hidden opacity-72"
              style={{ clipPath: 'polygon(28% 0, 100% 0, 100% 100%, 0 100%)' }}
            >
              <ArtSlice cardId={sec[1]} config={cfg} objectPosition="50% 30%" />
            </div>
            <div
              className="absolute inset-x-0 bottom-0 h-[28%] overflow-hidden opacity-55"
              style={{ clipPath: 'polygon(0 38%, 50% 0, 100% 38%, 100% 100%, 0 100%)' }}
            >
              <ArtSlice cardId={sec[2]} config={cfg} objectPosition="50% 50%" />
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M34 0 L24.5 100 M66 0 L75.5 100"
                stroke={cfg.trimGold}
                strokeOpacity="0.58"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
      case 'forge_diagonal': {
        // Ferrúneos: forged diagonal anvil blades framing #2 Mestre da Forja
        return (
          <>
            <div className="absolute inset-0">
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
            </div>
            <div
              className="absolute inset-0 opacity-75"
              style={{ clipPath: 'polygon(0 0, 48% 0, 16% 52%, 0 58%)' }}
            >
              <ArtSlice cardId={sec[0]} config={cfg} objectPosition="50% 28%" />
            </div>
            <div
              className="absolute inset-0 opacity-75"
              style={{ clipPath: 'polygon(84% 40%, 100% 34%, 100% 100%, 52% 100%)' }}
            >
              <ArtSlice cardId={sec[1]} config={cfg} objectPosition="50% 34%" />
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M48 0 L16 52 L0 58 M100 34 L84 40 L52 100"
                fill="none"
                stroke={cfg.trimGold}
                strokeOpacity="0.78"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
      case 'cinder_triptych': {
        // Vigília de Véspera: dark cathedral triptych highlighting Hero #14 Arauto da Cinza
        return (
          <>
            <div className="absolute inset-0 grid grid-cols-[24%_52%_24%] gap-[2px]">
              <div className="relative overflow-hidden opacity-72">
                <ArtSlice cardId={sec[0]} config={cfg} objectPosition="45% 32%" />
              </div>
              <div className="relative overflow-hidden">
                <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
              </div>
              <div className="relative overflow-hidden opacity-72">
                <ArtSlice cardId={sec[1]} config={cfg} objectPosition="55% 38%" />
              </div>
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M24 0 V100 M76 0 V100"
                stroke={cfg.trimGold}
                strokeOpacity="0.65"
                strokeWidth="1.1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
      case 'monolith_pillars': {
        // Despertos de Orun: stepped obsidian monolith framing Hero #25 Titã de Obsidiana
        return (
          <>
            <div className="absolute inset-0 grid grid-cols-2 gap-[2px] opacity-62">
              <ArtSlice cardId={sec[0]} config={cfg} objectPosition="40% 34%" />
              <ArtSlice cardId={sec[1]} config={cfg} objectPosition="60% 30%" />
            </div>
            <div
              className="absolute inset-x-[13%] inset-y-[4%] overflow-hidden"
              style={{
                clipPath: 'polygon(12% 0, 88% 0, 100% 10%, 100% 90%, 88% 100%, 12% 100%, 0 90%, 0 10%)',
              }}
            >
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-x-[13%] inset-y-[4%] w-[74%] h-[92%] pointer-events-none"
              aria-hidden="true"
            >
              <polygon
                points="12,0.8 88,0.8 99.2,10 99.2,90 88,99.2 12,99.2 0.8,90 0.8,10"
                fill="none"
                stroke={cfg.trimGold}
                strokeOpacity="0.72"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
      case 'prism_shards': {
        // Miríades: faceted shifting prism bands around #68 Brumálio Tempestuoso
        return (
          <>
            <div className="absolute inset-0">
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
            </div>
            <div
              className="absolute inset-0 opacity-72"
              style={{ clipPath: 'polygon(0 0, 38% 0, 22% 46%, 0 34%)' }}
            >
              <ArtSlice cardId={sec[0]} config={cfg} objectPosition="50% 25%" />
            </div>
            <div
              className="absolute inset-0 opacity-72"
              style={{ clipPath: 'polygon(78% 14%, 100% 0, 100% 56%, 72% 42%)' }}
            >
              <ArtSlice cardId={sec[1]} config={cfg} objectPosition="50% 30%" />
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M38 0 L22 46 L0 34 M100 0 L78 14 L72 42 L100 56"
                fill="none"
                stroke={cfg.trimGold}
                strokeOpacity="0.68"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
      case 'crest_banner': {
        // Companhia do Elo: heraldic shield frame spotlighting #79 Domadora das Trilhas
        return (
          <>
            <div className="absolute inset-0 grid grid-rows-2 gap-[2px] opacity-60">
              <ArtSlice cardId={sec[0]} config={cfg} objectPosition="50% 30%" />
              <ArtSlice cardId={sec[1]} config={cfg} objectPosition="50% 35%" />
            </div>
            <div
              className="absolute inset-x-[9%] top-[6%] bottom-[8%] overflow-hidden"
              style={{
                clipPath: 'polygon(0 0, 100% 0, 100% 72%, 50% 100%, 0 72%)',
              }}
            >
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-x-[9%] top-[6%] bottom-[8%] w-[82%] h-[86%] pointer-events-none"
              aria-hidden="true"
            >
              <polygon
                points="0.8,0.8 99.2,0.8 99.2,72 50,99 0.8,72"
                fill="none"
                stroke={cfg.trimGold}
                strokeOpacity="0.74"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
      case 'canopy_arch': {
        // Círculo da Seiva: botanical pointed arch framing #103 Bosque de Raízes Cruzadas
        return (
          <>
            <div className="absolute inset-0 grid grid-cols-2 gap-[2px] opacity-65">
              <ArtSlice cardId={sec[0]} config={cfg} objectPosition="38% 36%" />
              <ArtSlice cardId={sec[1]} config={cfg} objectPosition="62% 36%" />
            </div>
            <div
              className="absolute inset-x-[8%] top-[5%] bottom-[6%] overflow-hidden"
              style={{
                clipPath: 'polygon(50% 0%, 88% 12%, 100% 32%, 100% 100%, 0% 100%, 0% 32%, 12% 12%)',
              }}
            >
              <ArtSlice cardId={cfg.primaryCardId} config={cfg} objectPosition={primaryPos} />
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-x-[8%] top-[5%] bottom-[6%] w-[84%] h-[89%] pointer-events-none"
              aria-hidden="true"
            >
              <polygon
                points="50,0.8 88,12.2 99.2,32 99.2,99.2 0.8,99.2 0.8,32 12,12.2"
                fill="none"
                stroke={cfg.trimGold}
                strokeOpacity="0.72"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </>
        );
      }
    }
  };

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{ backgroundColor: cfg.foilDark }}
      data-pack-layout={cfg.layout}
    >
      {renderComposition()}
      {/* Atmospheric editorial vignette framing top & bottom printed plates */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            surface === 'booster'
              ? `linear-gradient(180deg, ${cfg.foilDark}EE 0%, ${cfg.foilDark}66 20%, transparent 40%, transparent 62%, ${cfg.foilDark}BA 80%, ${cfg.foilDark}F5 100%)`
              : `linear-gradient(180deg, ${cfg.foilDark}DC 0%, ${cfg.foilDark}48 22%, transparent 44%, transparent 62%, ${cfg.foilDark}C4 80%, ${cfg.foilDark}F4 100%)`,
        }}
      />
      {/* Subtle colored metallic rim tint */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          boxShadow: `inset 0 0 28px ${cfg.foilDark}D8, inset 0 0 0 1px ${cfg.trimGold}44`,
        }}
      />
    </div>
  );
};
