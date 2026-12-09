import React from 'react';
import { Archetype, CardSubType, Rarity } from '../data/cards';

interface IconProps {
  className?: string;
  size?: number;
  color?: string;
}

const hollowStarSpriteUrl = '/assets/images/hollow_star_sprite.png';

/** Official game logo sprite for Estrela Oca (Hollow Star celestial emblem with transparent background). */
export const HollowStarEmblem: React.FC<{
  className?: string;
  size?: number;
  alt?: string;
}> = ({
  className = '',
  size = 56,
  alt = 'Símbolo Estrela Oca',
}) => {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={`inline-block shrink-0 select-none ${className}`}
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r="28" stroke="#D6C9A7" strokeOpacity="0.45" strokeWidth="1.2" />
        <circle cx="32" cy="32" r="22" stroke="#A85E32" strokeOpacity="0.65" strokeWidth="1.25" strokeDasharray="4 3" />
        <path
          d="M32 5 L36.5 22.5 L53 16 L41.5 29.5 L59 32 L41.5 34.5 L53 48 L36.5 41.5 L32 59 L27.5 41.5 L11 48 L22.5 34.5 L5 32 L22.5 29.5 L11 16 L27.5 22.5 Z"
          fill="#1A1E24"
          stroke="#D6C9A7"
          strokeWidth="1.4"
          strokeLinejoin="miter"
        />
        <circle cx="32" cy="32" r="9.5" fill="none" stroke="#F2B45B" strokeWidth="1.6" />
        <path d="M27 25 L37 39" stroke="#81A7A0" strokeWidth="1.2" strokeOpacity="0.85" />
        <circle cx="32" cy="6" r="1.5" fill="#F2B45B" />
        <circle cx="32" cy="58" r="1.5" fill="#F2B45B" />
        <circle cx="6" cy="32" r="1.5" fill="#81A7A0" />
        <circle cx="58" cy="32" r="1.5" fill="#81A7A0" />
      </svg>
    );
  }

  return (
    <img
      src={hollowStarSpriteUrl}
      alt={alt}
      width={size}
      height={size}
      loading="eager"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      style={{ width: `${size}px`, height: `${size}px` }}
      className={`inline-block object-contain shrink-0 select-none pointer-events-none drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] ${className}`}
    />
  );
};

/** Bespoke Archetype crest (Independent uses a neutral unaligned diamond mark — NEVER a 4th faction crest). */
export const ArchetypeCrest: React.FC<{ archetype: Archetype; size?: number; className?: string }> = ({
  archetype,
  size = 16,
  className = '',
}) => {
  switch (archetype) {
    case 'ferruneos':
      // Riveted anvil & gear polygon
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="4,6 20,6 18,12 14,12 16,19 8,19 10,12 6,12" fill="#303A40" stroke="#F2B45B" strokeWidth="1.6" />
          <line x1="7" y1="9" x2="17" y2="9" stroke="#A85E32" strokeWidth="1.6" />
          <circle cx="12" cy="15.5" r="1.2" fill="#F2B45B" />
        </svg>
      );
    case 'vigilia':
      // Brazier ash arc & rising ember
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M5 14 C6 19, 18 19, 19 14" stroke="#E58A43" strokeWidth="1.7" fill="#494047" />
          <path d="M12 4 C14.5 8, 16 10, 12 14.5 C8 10, 9.5 8, 12 4 Z" fill="#9E3D2E" stroke="#E58A43" strokeWidth="1.3" />
          <line x1="8" y1="20" x2="16" y2="20" stroke="#9E3D2E" strokeWidth="1.6" />
        </svg>
      );
    case 'orun':
      // Fractured obsidian monolith with mineral rune
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,2.5 18.5,8 16.5,20.5 7.5,20.5 5.5,8" fill="#202A31" stroke="#81A7A0" strokeWidth="1.6" />
          <path d="M12 6.5 L12 16.5 M9.5 10.5 L12 13 L14.5 10.5" stroke="#81A7A0" strokeWidth="1.4" />
        </svg>
      );
    case 'miriades':
      // Converging organic wings / crest arcs (single-core metamorphosis mark)
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M3.5 9.5 C6 5.5, 10 6.5, 12 11 C14 6.5, 18 5.5, 20.5 9.5 C19.5 14.5, 15.5 17.5, 12 20 C8.5 17.5, 4.5 14.5, 3.5 9.5 Z" fill="#292630" stroke="#D2C4D9" strokeWidth="1.5" />
          <path d="M12 4.5 L14 10.5 L12 15.5 L10 10.5 Z" fill="#51405F" stroke="#D2C4D9" strokeWidth="1.2" />
        </svg>
      );
    case 'companhia':
      // Interlocking brass & teal bond rings
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="9.2" cy="12" r="5.5" fill="#302B2B" stroke="#C99B59" strokeWidth="1.6" />
          <circle cx="14.8" cy="12" r="5.5" fill="none" stroke="#5EA19B" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="1.6" fill="#C99B59" />
        </svg>
      );
    case 'seiva':
      // Intertwined root base and opening blossom petals
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M12 4 C14.5 6.8, 15.2 9.5, 12 12 C8.8 9.5, 9.5 6.8, 12 4 Z" fill="#C78BA7" stroke="#ECE6D8" strokeWidth="0.9" />
          <path d="M5.5 10.5 C8.5 9.5, 10.8 10.8, 12 12.5 C13.2 10.8, 15.5 9.5, 18.5 10.5 C17.5 13.8, 15 15, 12 14.5 C9 15, 6.5 13.8, 5.5 10.5 Z" fill="#31533D" stroke="#C78BA7" strokeWidth="1.2" />
          <path d="M12 13.5 L12 20 M12 16.5 L8.5 20 M12 16.5 L15.5 20" stroke="#D9C98F" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'independent':
      // Quiet neutral open ring-diamond (not a faction crest)
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <polygon points="12,5 19,12 12,19 5,12" fill="none" stroke="#AEB6B7" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="2" fill="#D6C9A7" />
        </svg>
      );
  }
};

/** Mandatory curved return arrow for Cartas Resposta & combat reaction indicators (Doc Complementar §6, Direção Visual §5.3). */
export const ResponseReturnArrowIcon: React.FC<IconProps> = ({
  className = '',
  size = 18,
  color = '#F2B45B',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M19 18 C19 10.5, 13.5 7.5, 7 8.5"
      stroke={color}
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <polygon points="3.5,9.2 9.5,4.8 8.8,12.2" fill={color} />
    <path
      d="M15.5 18.5 C15.5 13.5, 12.2 11.2, 8.2 11.4"
      stroke={color}
      strokeOpacity="0.45"
      strokeWidth="1.1"
      strokeLinecap="round"
    />
  </svg>
);

/** Custom forged blade symbol for ATK (never Unicode sword emoji). */
export const AtkBladeIcon: React.FC<IconProps> = ({
  className = '',
  size = 14,
  color = '#F2B45B',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 2 L15.5 14 L12 16.5 L8.5 14 Z" fill={color} stroke="#0D0E11" strokeWidth="1.2" />
    <rect x="6.5" y="15.5" width="11" height="2.4" fill="#AEB6B7" stroke="#0D0E11" strokeWidth="0.9" />
    <rect x="10.6" y="17.8" width="2.8" height="4.2" fill="#A85E32" />
  </svg>
);

/** Custom vitality core symbol for PV (never heart emoji). */
export const VitalityCoreIcon: React.FC<IconProps> = ({
  className = '',
  size = 16,
  color = '#C94D3B',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon
      points="12,3 20,9 17,19 12,22 7,19 4,9"
      fill="#1A1517"
      stroke={color}
      strokeWidth="1.8"
    />
    <polygon points="12,6.5 16.5,10.5 12,18 7.5,10.5" fill={color} />
    <polygon points="12,6.5 14,10.5 12,13 10,10.5" fill="#F2B45B" fillOpacity="0.55" />
  </svg>
);

/** Points currency medallion icon. */
export const PointsCoinIcon: React.FC<IconProps> = ({
  className = '',
  size = 16,
  color = '#F2B45B',
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <polygon points="12,2 20,7 20,17 12,22 4,17 4,7" fill="#231D15" stroke={color} strokeWidth="1.6" />
    <polygon points="12,6.5 16,12 12,17.5 8,12" fill="none" stroke={color} strokeWidth="1.4" />
    <circle cx="12" cy="12" r="1.8" fill={color} />
  </svg>
);

/** Graphic rarity seal — strictly geometric, NO text, NO emoji (Direção Visual §6). */
export const RaritySealIcon: React.FC<{ rarity: Rarity; size?: number; className?: string }> = ({
  rarity,
  size = 14,
  className = '',
}) => {
  switch (rarity) {
    case 'common':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="6" width="8" height="8" fill="#565C64" stroke="#A2A6AB" strokeWidth="1.4" />
        </svg>
      );
    case 'uncommon':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <polygon points="10,3 17,10 10,17 3,10" fill="#593F27" stroke="#C79B6E" strokeWidth="1.4" />
          <line x1="10" y1="6.5" x2="10" y2="13.5" stroke="#E5C097" strokeWidth="1.2" />
        </svg>
      );
    case 'rare':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <polygon points="10,2 17,6.5 17,13.5 10,18 3,13.5 3,6.5" fill="#243C44" stroke="#7FB2C2" strokeWidth="1.5" />
          <polygon points="10,5.5 13.5,10 10,14.5 6.5,10" fill="#7FB2C2" />
        </svg>
      );
    case 'epic':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <polygon points="10,1.5 14,6.5 19,10 14,13.5 10,18.5 6,13.5 1,10 6,6.5" fill="#4A2721" stroke="#C98A7A" strokeWidth="1.4" />
          <circle cx="10" cy="10" r="3" fill="#E58A43" />
        </svg>
      );
    case 'legendary':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
          <polygon
            points="10,1 12.6,6.4 18.5,5.5 14.5,10 18.5,14.5 12.6,13.6 10,19 7.4,13.6 1.5,14.5 5.5,10 1.5,5.5 7.4,6.4"
            fill="#3B2B14"
            stroke="#F2B45B"
            strokeWidth="1.3"
          />
          <circle cx="10" cy="10" r="2.8" fill="#0D0E11" stroke="#F2B45B" strokeWidth="1.2" />
        </svg>
      );
  }
};

/** Card SubType icon (Monster / Instant Spell / Permanent Spell / Equipment / Response). */
export const CardTypeIcon: React.FC<{ subType: CardSubType; size?: number; color?: string }> = ({
  subType,
  size = 13,
  color = '#D6C9A7',
}) => {
  switch (subType) {
    case 'monster':
      return <AtkBladeIcon size={size} color={color} />;
    case 'instant_spell':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M11 2 L4 11 H10 L9 18 L16 9 H10 Z" fill={color} />
        </svg>
      );
    case 'permanent_spell':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <rect x="4" y="15" width="12" height="2.5" fill={color} />
          <rect x="6" y="5" width="8" height="10" fill="none" stroke={color} strokeWidth="1.6" />
          <polygon points="10,2 15,5 5,5" fill={color} />
        </svg>
      );
    case 'equipment':
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <polygon points="10,2 17,5 15.5,13 10,18 4.5,13 3,5" fill="none" stroke={color} strokeWidth="1.6" />
          <line x1="10" y1="5" x2="10" y2="14" stroke={color} strokeWidth="1.5" />
          <line x1="6.5" y1="9" x2="13.5" y2="9" stroke={color} strokeWidth="1.5" />
        </svg>
      );
    case 'response':
      return <ResponseReturnArrowIcon size={size} color={color} />;
  }
};

/** Status hourglass icon for summoning preparation (not yet ready to attack). */
export const PrepHourglassIcon: React.FC<IconProps> = ({ size = 12, color = '#B8B0A0', className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <path d="M5 3 H15 L10 10 L15 17 H5 L10 10 Z" fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="miter" />
    <line x1="4" y1="3" x2="16" y2="3" stroke={color} strokeWidth="1.8" />
    <line x1="4" y1="17" x2="16" y2="17" stroke={color} strokeWidth="1.8" />
  </svg>
);

/** Anchor shield icon for move-protected monsters. */
export const AnchorShieldIcon: React.FC<IconProps> = ({ size = 12, color = '#81A7A0', className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <polygon points="10,2 16,5 15,12.5 10,18 5,12.5 4,5" fill="#182026" stroke={color} strokeWidth="1.5" />
    <circle cx="10" cy="9.5" r="2.2" fill={color} />
  </svg>
);

/** Hero crown crest icon (geometric, no emoji). */
export const HeroCrownIcon: React.FC<IconProps> = ({ size = 13, color = '#F2B45B', className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
    <polygon points="2,15 4,6 8,10 10,3 12,10 16,6 18,15" fill={color} stroke="#0D0E11" strokeWidth="1" />
    <rect x="2.5" y="15.5" width="15" height="2" fill={color} />
  </svg>
);
