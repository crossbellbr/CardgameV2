import React, { useState } from 'react';
import { ARCHETYPE_META, CardDefinition } from '../data/cards';
import { BUILTIN_CARD_ART, getCardArtCropClass } from '../data/assets';

interface CardArtworkProps {
  card: CardDefinition;
  customArtUrl?: string;
  className?: string;
}

/**
 * Renders the static flat artwork plane for any card (01..126).
 * Priority: user imported image -> built-in painted raster image -> temporary procedural vector fallback.
 * Never animates internal artwork layers; the entire card moves as a single physical unit.
 */
export const CardArtwork: React.FC<CardArtworkProps> = ({
  card,
  customArtUrl,
  className = '',
}) => {
  const src = customArtUrl ?? BUILTIN_CARD_ART[card.id];
  const [imgFailed, setImgFailed] = useState(false);
  const cropClass = getCardArtCropClass(card.id, customArtUrl);

  if (src && !imgFailed) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#0E1014] ${className}`}>
        <img
          src={src}
          alt={`Ilustração da carta ${card.name}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover select-none pointer-events-none ${cropClass}`}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(8,9,12,0.34) 0%, rgba(8,9,12,0) 20%, rgba(8,9,12,0) 70%, rgba(8,9,12,0.68) 100%)',
          }}
        />
      </div>
    );
  }

  return <BespokeCardSvg card={card} className={className} />;
};

/**
 * Individual dark-fantasy vector illustration for every card (01..63) when raster art isn't assigned.
 * Layers: atmospheric sky/chamber gradient -> archetype environmental architecture -> unique subject silhouette ->
 * accent lighting rim -> fine dust/grain motif.
 */
const BespokeCardSvg: React.FC<{ card: CardDefinition; className?: string }> = ({
  card,
  className = '',
}) => {
  const meta = ARCHETYPE_META[card.archetype];
  const uid = `art-${card.id}`;
  const accent = card.accentColor || meta.light;
  const primary = meta.primary;
  const shadow = meta.shadow;

  // Deterministic seed helpers for subtle background variation per card
  const h = (n: number) => ((card.id * 37 + n * 71) % 100) / 100;

  return (
    <svg
      viewBox="0 0 240 300"
      preserveAspectRatio="xMidYMid slice"
      className={`w-full h-full block select-none pointer-events-none ${className}`}
      role="img"
      aria-label={`Arte vetorial de ${card.name}`}
    >
      <defs>
        <radialGradient id={`${uid}-glow`} cx={0.35 + h(1) * 0.3} cy={0.28 + h(2) * 0.22} r="0.72">
          <stop offset="0%" stopColor={accent} stopOpacity="0.42" />
          <stop offset="48%" stopColor={primary} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0C0E12" stopOpacity="1" />
        </radialGradient>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#12141A" />
          <stop offset="52%" stopColor={shadow} stopOpacity="0.88" />
          <stop offset="100%" stopColor="#0A0B0E" />
        </linearGradient>
        <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.95" />
          <stop offset="60%" stopColor={primary} stopOpacity="0.75" />
          <stop offset="100%" stopColor="#14171D" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id={`${uid}-scrim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0B0C0F" stopOpacity="0.22" />
          <stop offset="62%" stopColor="#0B0C0F" stopOpacity="0" />
          <stop offset="100%" stopColor="#0B0C0F" stopOpacity="0.88" />
        </linearGradient>
      </defs>

      {/* Base chamber / horizon */}
      <rect width="240" height="300" fill={`url(#${uid}-sky)`} />
      <rect width="240" height="300" fill={`url(#${uid}-glow)`} />

      {/* Archetype-authentic atmospheric environment */}
      {card.archetype === 'ferruneos' && (
        <g opacity="0.48">
          {/* Vaulted foundry arches & riveted vertical beams */}
          <rect x="14" y="0" width="16" height="300" fill="#181E22" stroke="#3E4950" strokeWidth="1" />
          <rect x="210" y="0" width="16" height="300" fill="#181E22" stroke="#3E4950" strokeWidth="1" />
          <path d="M30 82 Q120 12 210 82" fill="none" stroke="#A85E32" strokeWidth="2" strokeOpacity="0.55" />
          <circle cx="120" cy="112" r="66" fill="none" stroke="#303A40" strokeWidth="10" strokeDasharray="12 8" />
          <circle cx="120" cy="112" r="52" fill="none" stroke="#A85E32" strokeWidth="1.2" strokeOpacity="0.45" />
          {[36, 92, 148, 204, 256].map((y) => (
            <g key={y}>
              <circle cx="22" cy={y} r="1.8" fill="#A85E32" />
              <circle cx="218" cy={y} r="1.8" fill="#A85E32" />
            </g>
          ))}
        </g>
      )}

      {card.archetype === 'vigilia' && (
        <g opacity="0.52">
          {/* Ruined jagged skyline & billowing smoke layers */}
          <path d="M0 210 L26 172 L40 176 L52 138 L66 144 L78 195 L162 195 L178 140 L198 152 L212 122 L240 164 V300 H0 Z" fill="#171316" />
          <path d="M-10 165 Q60 110 125 142 T250 115 V215 H-10 Z" fill="#494047" opacity="0.38" />
          <path d="M-10 112 Q82 68 152 104 T255 78" fill="none" stroke="#E58A43" strokeWidth="1.1" strokeOpacity="0.32" />
          <path d="M-10 140 Q95 95 162 128 T255 102" fill="none" stroke="#9E3D2E" strokeWidth="1.4" strokeOpacity="0.35" />
        </g>
      )}

      {card.archetype === 'orun' && (
        <g opacity="0.55">
          {/* Ancient cavern monoliths & glowing polygonal mineral seams */}
          <polygon points="0,0 56,0 32,120 0,152" fill="#12181C" />
          <polygon points="240,0 184,0 208,118 240,156" fill="#12181C" />
          <polygon points="120,24 192,82 174,198 66,198 48,82" fill="none" stroke="#81A7A0" strokeWidth="1" strokeOpacity="0.32" />
          <path d="M120 20 L114 70 L92 108 M120 20 L132 66 L156 102" stroke="#81A7A0" strokeWidth="1.1" strokeOpacity="0.3" />
          <polygon points="0,230 70,192 170,194 240,226 240,300 0,300" fill="#13191D" />
        </g>
      )}

      {card.archetype === 'miriades' && (
        <g opacity="0.52">
          {/* Drifting twilight mist ribbons & concentric metamorphosis halos */}
          <path d="M-10 154 Q65 98 120 132 T250 108 V300 H-10 Z" fill="#1E1A24" opacity="0.5" />
          <circle cx="120" cy="116" r="74" fill="none" stroke="#D2C4D9" strokeWidth="1" strokeOpacity="0.26" strokeDasharray="10 8" />
          <path d="M18 92 C60 44, 180 44, 222 92" fill="none" stroke="#D2C4D9" strokeWidth="1.2" strokeOpacity="0.32" />
          <path d="M0 218 Q72 178 120 198 T240 184 V300 H0 Z" fill="#141118" />
        </g>
      )}

      {card.archetype === 'companhia' && (
        <g opacity="0.5">
          {/* Caravan timber archways, trail horizon & brass mooring lines */}
          <line x1="28" y1="0" x2="28" y2="300" stroke="#365B59" strokeWidth="6" strokeOpacity="0.35" />
          <line x1="212" y1="0" x2="212" y2="300" stroke="#365B59" strokeWidth="6" strokeOpacity="0.35" />
          <path d="M0 220 Q120 186 240 220 V300 H0 Z" fill="#171515" />
          <path d="M76 300 Q106 232 120 194 Q134 232 164 300" fill="none" stroke="#C99B59" strokeWidth="1.2" strokeOpacity="0.35" />
          <circle cx="120" cy="112" r="58" fill="none" stroke="#C99B59" strokeWidth="0.9" strokeOpacity="0.28" />
        </g>
      )}

      {card.archetype === 'seiva' && (
        <g opacity="0.55">
          {/* Vaulted ancient canopy boughs & sunken moss clearing */}
          <path d="M0 0 Q54 78 24 198 L0 242 Z" fill="#131E17" />
          <path d="M240 0 Q186 78 216 198 L240 242 Z" fill="#131E17" />
          <path d="M0 78 Q120 12 240 78" fill="none" stroke="#C78BA7" strokeWidth="1.2" strokeOpacity="0.3" />
          <path d="M0 224 Q60 194 120 206 T240 194 V300 H0 Z" fill="#111A14" />
          <circle cx="120" cy="108" r="62" fill="none" stroke="#D9C98F" strokeWidth="0.9" strokeOpacity="0.26" strokeDasharray="6 6" />
        </g>
      )}

      {card.archetype === 'independent' && (
        <g opacity="0.45">
          {/* Pale moon halo & wild misted horizon — NO faction crest */}
          <circle cx={90 + h(3) * 60} cy="78" r="34" fill={accent} fillOpacity="0.16" />
          <circle cx={90 + h(3) * 60} cy="78" r="24" fill="none" stroke={accent} strokeWidth="0.9" strokeOpacity="0.38" />
          <path d="M0 218 Q55 186 120 204 T240 192 V300 H0 Z" fill="#121519" />
          <path d="M0 188 Q80 162 160 176 T240 164" fill="none" stroke="#AEB6B7" strokeWidth="0.9" strokeOpacity="0.25" />
        </g>
      )}

      {/* Bespoke subject artwork mapped directly to each card's literal identity */}
      <g>{renderCardSubject(card.id, accent, primary, shadow, `url(#${uid}-rim)`, card)}</g>

      {/* Response cards carry the signature curved return energy ribbon inside art */}
      {card.category === 'response' && (
        <g>
          <path
            d="M198 222 C206 112, 134 56, 62 76"
            fill="none"
            stroke={accent}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeOpacity="0.88"
          />
          <path
            d="M188 228 C194 128, 134 74, 72 89"
            fill="none"
            stroke={accent}
            strokeWidth="1.2"
            strokeDasharray="5 5"
            strokeOpacity="0.55"
          />
          <polygon points="40,84 74,56 69,96" fill={accent} />
        </g>
      )}

      {/* Subtle atmospheric embers / dust motes */}
      <g fill={accent}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <circle
            key={i}
            cx={24 + ((card.id * 29 + i * 47) % 192)}
            cy={28 + ((card.id * 53 + i * 61) % 210)}
            r={1.1 + (i % 3) * 0.7}
            opacity={0.28 + (i % 4) * 0.14}
          />
        ))}
      </g>

      {/* Vignette scrim for crisp bottom typography */}
      <rect width="240" height="300" fill={`url(#${uid}-scrim)`} />
    </svg>
  );
};

function renderCardSubject(
  id: number,
  accent: string,
  primary: string,
  shadow: string,
  rim: string,
  card: CardDefinition
): React.ReactNode {
  switch (id) {
    // 01 Colosso da Bigorna (fallback if image fails)
    case 1:
      return (
        <g>
          <polygon points="72,265 82,140 50,118 68,78 102,68 104,44 136,44 138,68 172,78 190,118 158,140 168,265" fill="#1B2126" stroke={rim} strokeWidth="2.5" />
          <polygon points="104,116 136,116 126,158 114,158" fill={accent} />
          <rect x="110" y="58" width="7" height="4" fill={accent} />
          <rect x="123" y="58" width="7" height="4" fill={accent} />
          <polygon points="48,220 96,220 88,242 56,242" fill={primary} stroke={accent} strokeWidth="1.5" />
        </g>
      );
    // 02 Mestre da Forja — blacksmith silhouette raising glowing hammer over anvil
    case 2:
      return (
        <g>
          <polygon points="62,248 178,248 164,218 194,200 50,200 76,218" fill="#1F252A" stroke={rim} strokeWidth="2" />
          <path d="M84 200 L92 128 L120 112 L148 128 L156 200 Z" fill="#191D21" stroke={primary} strokeWidth="2" />
          <circle cx="120" cy="92" r="20" fill="#1C2126" stroke={rim} strokeWidth="1.8" />
          <path d="M108 90 H132" stroke={accent} strokeWidth="2.2" />
          <line x1="146" y1="138" x2="188" y2="54" stroke="#7A5236" strokeWidth="6" strokeLinecap="round" />
          <polygon points="154,34 210,60 198,86 142,60" fill="#2A3238" stroke={accent} strokeWidth="2" />
          <ellipse cx="120" cy="196" rx="22" ry="6" fill={accent} opacity="0.85" />
        </g>
      );
    // 03 Martelo de Escória — massive jagged molten maul
    case 3:
      return (
        <g>
          <line x1="66" y1="264" x2="162" y2="66" stroke="#2D3338" strokeWidth="11" strokeLinecap="round" />
          <line x1="66" y1="264" x2="162" y2="66" stroke={primary} strokeWidth="3" strokeDasharray="10 8" />
          <polygon points="74,48 196,96 178,150 56,102" fill="#1A2024" stroke={rim} strokeWidth="2.5" />
          <path d="M82 78 L112 92 L126 116 L158 106 L176 126" stroke={accent} strokeWidth="4" fill="none" />
          <polygon points="116,134 124,174 134,138" fill={accent} opacity="0.9" />
          <polygon points="148,144 152,188 160,148" fill={accent} opacity="0.7" />
        </g>
      );
    // 04 Sentinela de Aço — towering interlocked shield guardian
    case 4:
      return (
        <g>
          <polygon points="120,42 184,72 174,228 120,264 66,228 56,72" fill="#1C2328" stroke={rim} strokeWidth="2.8" />
          <polygon points="120,62 164,84 156,214 120,242 84,214 76,84" fill="#273036" stroke={primary} strokeWidth="1.6" />
          <line x1="120" y1="62" x2="120" y2="242" stroke={accent} strokeWidth="2" />
          <rect x="92" y="108" width="56" height="10" fill="#0E1114" stroke={accent} strokeWidth="1.2" />
          <rect x="104" y="111" width="32" height="4" fill={accent} />
          {[76, 138, 198].map((y) => (
            <g key={y}>
              <circle cx="72" cy={y} r="3" fill={primary} />
              <circle cx="168" cy={y} r="3" fill={primary} />
            </g>
          ))}
        </g>
      );
    // 05 Aprendiz da Bigorna — tongs gripping glowing bronze ingot
    case 5:
      return (
        <g>
          <path d="M68 258 L98 164 L120 154 L142 164 L172 258 Z" fill="#1E1C1D" stroke={primary} strokeWidth="1.8" />
          <path d="M92 108 Q120 62 148 108 L140 144 H100 Z" fill="#242224" stroke={rim} strokeWidth="1.6" />
          <line x1="56" y1="210" x2="112" y2="152" stroke="#5A636A" strokeWidth="5" />
          <line x1="184" y1="210" x2="128" y2="152" stroke="#5A636A" strokeWidth="5" />
          <polygon points="94,136 146,136 154,162 86,162" fill={accent} stroke="#FFF0C8" strokeWidth="1.2" />
          <circle cx="120" cy="148" r="38" fill={accent} opacity="0.2" />
        </g>
      );
    // 06 Operário Fundidor — pressurized crucible pouring molten gold
    case 6:
      return (
        <g>
          <path d="M70 86 H170 L156 178 Q120 198 84 178 Z" fill="#232B30" stroke={rim} strokeWidth="2.4" />
          <ellipse cx="120" cy="86" rx="50" ry="12" fill={accent} stroke={primary} strokeWidth="2.5" />
          <path d="M52 120 H74 M166 120 H188" stroke={primary} strokeWidth="8" strokeLinecap="round" />
          <path d="M112 188 L106 270 H134 L128 188 Z" fill={accent} opacity="0.88" />
          <ellipse cx="120" cy="264" rx="48" ry="12" fill={accent} opacity="0.55" />
          <line x1="78" y1="132" x2="162" y2="132" stroke={primary} strokeWidth="3" />
        </g>
      );
    // 07 Lâmina Rubra — heated crimson-copper runed sword
    case 7:
      return (
        <g>
          <polygon points="120,26 138,192 120,208 102,192" fill="#252C31" stroke="#F28A5B" strokeWidth="2.2" />
          <polygon points="120,34 128,186 120,196 112,186" fill="#C9482F" />
          <line x1="120" y1="42" x2="120" y2="188" stroke="#FFD18A" strokeWidth="2" />
          <polygon points="68,188 172,188 158,206 82,206" fill="#303A40" stroke={accent} strokeWidth="1.8" />
          <rect x="112" y="206" width="16" height="44" fill="#4E2A1E" stroke={primary} strokeWidth="1.5" />
          <polygon points="120,268 134,252 120,244 106,252" fill={accent} />
        </g>
      );
    // 08 Placa de Têmpera — tempered steel breastplate with brass rivets
    case 8:
      return (
        <g>
          <path d="M62 72 L96 56 L120 74 L144 56 L178 72 L192 124 L166 226 L120 248 L74 226 L48 124 Z" fill="#232B31" stroke={rim} strokeWidth="2.6" />
          <path d="M74 114 L120 132 L166 114" fill="none" stroke={accent} strokeWidth="2.2" />
          <path d="M80 156 L120 172 L160 156" fill="none" stroke={primary} strokeWidth="2" />
          <path d="M86 196 L120 210 L154 196" fill="none" stroke={primary} strokeWidth="2" />
          <line x1="120" y1="74" x2="120" y2="246" stroke={accent} strokeWidth="1.6" />
          <circle cx="120" cy="104" r="9" fill="#0F1316" stroke={accent} strokeWidth="2" />
          <circle cx="120" cy="104" r="3.5" fill={accent} />
        </g>
      );
    // 09 Fornalha da Linha — trio of blast furnaces venting gold heat
    case 9:
      return (
        <g>
          {[56, 120, 184].map((x, i) => (
            <g key={x}>
              <rect x={x - 24} y={84 - i * 12} width="48" height={176 + i * 12} fill="#1C2227" stroke={rim} strokeWidth="2" />
              <path d={`M${x - 14} 230 V168 Q${x} 148 ${x + 14} 168 V230 Z`} fill={accent} />
              <line x1={x - 14} y1="186" x2={x + 14} y2="186" stroke="#1C2227" strokeWidth="3" />
              <line x1={x - 14} y1="204" x2={x + 14} y2="204" stroke="#1C2227" strokeWidth="3" />
              <rect x={x - 10} y={40 - i * 8} width="20" height="44" fill="#262E34" stroke={primary} strokeWidth="1.4" />
            </g>
          ))}
        </g>
      );
    // 10 Desmontar Peça — shattered gear wheel torn by calipers
    case 10:
      return (
        <g>
          <path d="M116 96 A54 54 0 1 0 116 204 L106 176 A26 26 0 1 1 106 124 Z" fill="#242C32" stroke={rim} strokeWidth="2.2" />
          <path d="M132 88 A54 54 0 0 1 132 196 L142 168 A26 26 0 0 0 142 116 Z" fill="#242C32" stroke={accent} strokeWidth="2.2" />
          <path d="M114 70 L132 140 L110 162 L138 232" stroke={accent} strokeWidth="2.8" fill="none" />
          <polygon points="154,66 174,54 166,76" fill={accent} />
          <polygon points="72,216 90,206 82,226" fill={primary} />
        </g>
      );
    // 11 Reparo de Campo — glowing welded seam on cracked armor
    case 11:
      return (
        <g>
          <polygon points="48,68 192,68 180,236 60,236" fill="#21282D" stroke="#4D575E" strokeWidth="2" />
          <path d="M132 76 L104 128 L138 168 L108 228" stroke="#0C0E11" strokeWidth="8" fill="none" />
          <path d="M132 76 L104 128 L138 168 L108 228" stroke={accent} strokeWidth="3.5" fill="none" />
          <circle cx="122" cy="148" r="24" fill={accent} opacity="0.35" />
          <circle cx="122" cy="148" r="7" fill="#FFF2CE" />
          <line x1="122" y1="148" x2="188" y2="122" stroke={accent} strokeWidth="1.6" />
          <line x1="122" y1="148" x2="178" y2="176" stroke={accent} strokeWidth="1.4" />
          <line x1="122" y1="148" x2="64" y2="132" stroke={accent} strokeWidth="1.4" />
        </g>
      );
    // 12 Falha de Têmpera — snapping enchanted blade draining sparks
    case 12:
      return (
        <g>
          <polygon points="146,34 168,128 134,136 122,42" fill="#2A3238" stroke={rim} strokeWidth="2" />
          <polygon points="116,154 146,162 126,252 94,244" fill="#1B2126" stroke={primary} strokeWidth="2" />
          <path d="M96 140 L176 146" stroke={accent} strokeWidth="3" strokeDasharray="6 4" />
          <polygon points="88,124 102,114 98,130" fill={accent} />
          <polygon points="168,162 184,158 174,174" fill={accent} />
        </g>
      );
    // 13 Espectro da Brasa — swirling ghostly hooded ember figure
    case 13:
      return (
        <g>
          <path d="M120 42 C156 58, 174 118, 152 184 C138 222, 168 242, 146 270 C118 244, 102 258, 86 270 C74 236, 98 214, 86 178 C66 116, 84 58, 120 42 Z" fill="#261F23" stroke={rim} strokeWidth="2" opacity="0.92" />
          <ellipse cx="120" cy="96" rx="22" ry="28" fill="#0F0B0D" />
          <circle cx="111" cy="94" r="3.5" fill={accent} />
          <circle cx="129" cy="94" r="3.5" fill={accent} />
          <path d="M120 134 C136 154, 134 180, 120 202 C106 180, 104 154, 120 134 Z" fill={accent} opacity="0.6" />
        </g>
      );
    // 14 Arauto da Cinza (fallback if image fails)
    case 14:
      return (
        <g>
          <path d="M62 272 L86 130 L120 96 L154 130 L178 272 Z" fill="#1D1719" stroke={rim} strokeWidth="2.2" />
          <path d="M92 98 Q120 48 148 98 L138 128 H102 Z" fill="#261E21" stroke={accent} strokeWidth="2" />
          <line x1="168" y1="268" x2="168" y2="66" stroke="#5A4E52" strokeWidth="5" />
          <polygon points="148,50 188,50 180,82 156,82" fill="#241B1D" stroke={accent} strokeWidth="2" />
          <path d="M168 24 C178 40, 180 48, 168 62 C156 48, 158 40, 168 24 Z" fill={accent} />
        </g>
      );
    // 15 Cão de Fuligem — leaping ash-wreathed hound silhouette
    case 15:
      return (
        <g>
          <path d="M40 204 L76 164 L118 148 L156 106 L166 78 L178 100 L198 112 L182 132 L162 136 L156 176 L190 228 L168 232 L138 192 L92 198 L68 242 L48 236 Z" fill="#1B1618" stroke={rim} strokeWidth="2.2" />
          <circle cx="170" cy="112" r="3.5" fill={accent} />
          <path d="M24 196 Q58 176 92 156" stroke={accent} strokeWidth="2" strokeDasharray="6 5" fill="none" />
          <path d="M32 220 Q68 202 104 182" stroke={primary} strokeWidth="1.8" fill="none" />
        </g>
      );
    // 16 Piromante da Fenda — hooded mage channeling flame ribbon over rift
    case 16:
      return (
        <g>
          <path d="M68 264 L96 142 L120 118 L144 142 L172 264 Z" fill="#1D1619" stroke={primary} strokeWidth="2" />
          <polygon points="120,62 146,112 94,112" fill="#251C20" stroke={rim} strokeWidth="1.8" />
          <path d="M74 166 C94 128, 146 128, 166 166" fill="none" stroke={accent} strokeWidth="4" />
          <path d="M120 92 C142 124, 140 148, 120 176 C100 148, 98 124, 120 92 Z" fill={accent} opacity="0.82" />
          <path d="M36 254 L112 246 L128 268 L208 250" stroke={accent} strokeWidth="2.5" fill="none" />
        </g>
      );
    // 17 Rastreador de Brasas — agile scout twin curved blades
    case 17:
      return (
        <g>
          <path d="M120 74 C138 74, 148 92, 140 112 L156 176 L132 248 L112 204 L92 252 L82 178 L98 112 C92 92, 102 74, 120 74 Z" fill="#1C1719" stroke={rim} strokeWidth="2" />
          <path d="M84 156 Q34 134 38 90 Q58 122 92 142 Z" fill={accent} />
          <path d="M156 156 Q206 134 202 90 Q182 122 148 142 Z" fill={accent} />
          <path d="M104 100 H136" stroke={primary} strokeWidth="3.5" />
          <circle cx="113" cy="94" r="2.2" fill={accent} />
          <circle cx="127" cy="94" r="2.2" fill={accent} />
        </g>
      );
    // 18 Vigia das Cinzas — lone watchtower lookout with upright spear
    case 18:
      return (
        <g>
          <polygon points="74,274 86,204 154,204 166,274" fill="#1A1719" stroke="#5A5056" strokeWidth="1.8" />
          <rect x="78" y="192" width="16" height="14" fill="#221D20" />
          <rect x="112" y="192" width="16" height="14" fill="#221D20" />
          <rect x="146" y="192" width="16" height="14" fill="#221D20" />
          <path d="M98 196 L108 118 L120 106 L132 118 L142 196 Z" fill="#161214" stroke={rim} strokeWidth="2" />
          <circle cx="120" cy="94" r="13" fill="#1D171A" stroke={accent} strokeWidth="1.6" />
          <line x1="146" y1="202" x2="146" y2="42" stroke="#8C7F82" strokeWidth="3" />
          <polygon points="146,24 154,48 138,48" fill={accent} />
        </g>
      );
    // 19 Rajada Repulsora — sweeping horizontal blast of ash & cinders
    case 19:
      return (
        <g>
          <path d="M22 148 Q112 88 212 114" fill="none" stroke={accent} strokeWidth="6" strokeLinecap="round" />
          <path d="M18 172 Q122 128 220 156" fill="none" stroke={primary} strokeWidth="8" strokeLinecap="round" opacity="0.85" />
          <path d="M30 198 Q118 174 206 196" fill="none" stroke={accent} strokeWidth="3.5" strokeLinecap="round" opacity="0.7" />
          <polygon points="224,118 192,98 198,132" fill={accent} />
          <polygon points="164,86 180,76 176,94" fill="#494047" stroke={accent} />
          <polygon points="172,218 192,212 182,228" fill="#494047" stroke={primary} />
        </g>
      );
    // 20 Fagulha de Ruptura — piercing ember lance
    case 20:
      return (
        <g>
          <circle cx="62" cy="212" r="28" fill="none" stroke={primary} strokeWidth="2.5" />
          <circle cx="62" cy="212" r="14" fill={accent} opacity="0.8" />
          <polygon points="64,210 206,52 170,130 132,124" fill={accent} />
          <line x1="62" y1="212" x2="208" y2="50" stroke="#FFF1CE" strokeWidth="2.4" />
        </g>
      );
    // 21 Fumaça Cegante — billowing volcanic smoke veil
    case 21:
      return (
        <g>
          {[
            [72, 168, 52],
            [122, 134, 60],
            [168, 174, 48],
            [98, 206, 46],
            [148, 198, 44],
          ].map(([cx, cy, r], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill={i % 2 === 0 ? '#241E22' : '#352B31'}
              stroke={i === 1 ? primary : '#494047'}
              strokeWidth="2"
              opacity="0.9"
            />
          ))}
          <path d="M90 128 Q120 112 150 128" stroke={accent} strokeWidth="2" fill="none" opacity="0.65" />
          <line x1="88" y1="146" x2="152" y2="112" stroke={primary} strokeWidth="2.5" />
        </g>
      );
    // 22 Pira de Cinzas — wrought-iron funeral pyre with 3 ember sigils
    case 22:
      return (
        <g>
          <polygon points="48,248 192,248 172,208 68,208" fill="#1E181A" stroke={rim} strokeWidth="2" />
          <path d="M74 208 L120 144 L166 208 Z" fill="#2A1C1C" stroke={primary} strokeWidth="2" />
          <path d="M120 68 C148 106, 150 148, 120 184 C90 148, 92 106, 120 68 Z" fill={primary} opacity="0.88" />
          <path d="M120 98 C134 124, 134 148, 120 170 C106 148, 106 124, 120 98 Z" fill={accent} />
          {[88, 120, 152].map((x) => (
            <polygon key={x} points={`${x},222 ${x + 7},229 ${x},236 ${x - 7},229`} fill={accent} />
          ))}
        </g>
      );
    // 23 Vento de Brasa — twin crossing spiral ember ribbons
    case 23:
      return (
        <g>
          <path d="M44 218 C44 122, 196 178, 196 82" fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M196 218 C196 122, 44 178, 44 82" fill="none" stroke={primary} strokeWidth="5" strokeLinecap="round" />
          <polygon points="196,64 182,92 210,92" fill={accent} />
          <polygon points="44,64 30,92 58,92" fill={primary} />
          <circle cx="120" cy="150" r="14" fill="#191416" stroke={accent} strokeWidth="2" />
        </g>
      );
    // 24 Extinção de Chamas — vertical snuffing wave over extinguished braziers
    case 24:
      return (
        <g>
          {[68, 120, 172].map((x) => (
            <g key={x}>
              <polygon points={`${x - 16},212 ${x + 16},212 ${x + 10},248 ${x - 10},248`} fill="#201A1D" stroke="#5A4F55" strokeWidth="1.6" />
              <path d={`M${x} 206 Q${x - 10} 166 ${x + 6} 122`} stroke="#6B6268" strokeWidth="3" fill="none" strokeLinecap="round" />
            </g>
          ))}
          <path d="M24 128 Q120 184 216 128" fill="none" stroke={primary} strokeWidth="5" />
          <path d="M40 108 Q120 156 200 108" fill="none" stroke={accent} strokeWidth="2" opacity="0.65" />
        </g>
      );
    // 25 Titã de Obsidiana (fallback)
    case 25:
      return (
        <g>
          <polygon points="62,272 78,128 120,42 162,128 178,272" fill="#172026" stroke={accent} strokeWidth="2.4" />
          <path d="M120 68 V220 M92 128 L120 156 L148 128" stroke={accent} strokeWidth="3" fill="none" />
        </g>
      );
    // 26 Golias Rúnico — hunched basalt giant bearing massive rune pillar
    case 26:
      return (
        <g>
          <polygon points="42,92 198,64 206,108 50,136" fill="#2A343A" stroke={accent} strokeWidth="2" />
          <path d="M74 106 L88 104 M114 98 L128 96 M154 90 L168 88" stroke={accent} strokeWidth="2.6" />
          <polygon points="68,268 84,142 120,118 156,142 172,268" fill="#192127" stroke={rim} strokeWidth="2.4" />
          <polygon points="104,132 136,132 120,164" fill="#0F1519" stroke={accent} strokeWidth="1.6" />
          <circle cx="114" cy="144" r="2.5" fill={accent} />
          <circle cx="126" cy="144" r="2.5" fill={accent} />
        </g>
      );
    // 27 Devorador de Pedra — jagged obsidian jaws crushing an obelisk
    case 27:
      return (
        <g>
          <polygon points="106,52 134,52 140,248 100,248" fill="#323A3E" stroke="#50565A" strokeWidth="1.8" />
          {/* Upper jaw */}
          <polygon points="34,74 120,118 206,74 184,126 154,104 120,144 86,104 56,126" fill="#151D22" stroke={accent} strokeWidth="2.4" />
          {/* Lower jaw */}
          <polygon points="40,224 120,178 200,224 176,174 148,196 120,158 92,196 64,174" fill="#151D22" stroke={accent} strokeWidth="2.4" />
          <circle cx="120" cy="150" r="10" fill={accent} opacity="0.5" />
        </g>
      );
    // 28 Guardião do Monólito — twin slab shields flanking glowing central rune
    case 28:
      return (
        <g>
          <polygon points="120,38 148,74 142,248 98,248 92,74" fill="#1A242B" stroke={accent} strokeWidth="2.2" />
          <polygon points="36,96 86,84 82,238 44,226" fill="#232D33" stroke="#81A7A0" strokeWidth="1.8" />
          <polygon points="204,96 154,84 158,238 196,226" fill="#232D33" stroke="#81A7A0" strokeWidth="1.8" />
          <path d="M120 82 V206 M106 116 L120 132 L134 116 M106 164 L120 148 L134 164" stroke={accent} strokeWidth="2.4" fill="none" />
        </g>
      );
    // 29 Escavador de Rocha — heavy basalt mattock splitting glowing vein
    case 29:
      return (
        <g>
          <line x1="120" y1="258" x2="120" y2="76" stroke="#3D464C" strokeWidth="9" />
          <polygon points="44,92 120,62 196,92 178,118 120,96 62,118" fill="#1E282F" stroke={accent} strokeWidth="2.4" />
          <path d="M36 244 L94 218 L120 232 L152 206 L204 238" stroke={accent} strokeWidth="2.8" fill="none" />
          <polygon points="120,164 134,192 120,214 106,192" fill={accent} opacity="0.65" />
        </g>
      );
    // 30 Baluarte de Basalto — interlocked hexagonal columns fortress
    case 30:
      return (
        <g>
          {[
            [64, 128, 36, 132],
            [102, 86, 36, 174],
            [140, 108, 36, 152],
            [176, 142, 32, 118],
          ].map(([x, y, w, ht], i) => (
            <g key={i}>
              <polygon
                points={`${x},${y} ${x + w / 2},${y - 14} ${x + w},${y} ${x + w},${y + ht} ${x},${y + ht}`}
                fill={i === 1 ? '#26333B' : '#1B242A'}
                stroke={accent}
                strokeWidth="1.9"
              />
              <line x1={x + w / 2} y1={y - 14} x2={x + w / 2} y2={y + ht} stroke={accent} strokeOpacity="0.35" strokeWidth="1.2" />
            </g>
          ))}
        </g>
      );
    // 31 Demolidor de Colunas — obsidian battering maul shattering a stone column
    case 31:
      return (
        <g>
          <rect x="148" y="42" width="44" height="78" fill="#2F373C" stroke="#69757A" strokeWidth="1.6" />
          <rect x="148" y="168" width="44" height="92" fill="#242C30" stroke="#69757A" strokeWidth="1.6" />
          <polygon points="44,126 146,102 158,162 56,184" fill="#182127" stroke={accent} strokeWidth="2.5" />
          <polygon points="164,126 196,118 184,144" fill={accent} />
          <polygon points="154,152 212,148 188,168" fill="#4E5B61" stroke={accent} />
        </g>
      );
    // 32 Arauto Sísmico — hollow obsidian staff pulsing concentric fault rings
    case 32:
      return (
        <g>
          <ellipse cx="120" cy="214" rx="84" ry="24" fill="none" stroke={accent} strokeWidth="2" strokeOpacity="0.7" />
          <ellipse cx="120" cy="214" rx="54" ry="15" fill="none" stroke={accent} strokeWidth="1.8" />
          <line x1="120" y1="214" x2="120" y2="54" stroke="#2D3940" strokeWidth="8" />
          <polygon points="120,28 148,66 120,104 92,66" fill="#172026" stroke={accent} strokeWidth="2.4" />
          <circle cx="120" cy="66" r="10" fill={accent} />
        </g>
      );
    // 33 Tremor de Terra — branching jagged floor fissures
    case 33:
      return (
        <g>
          <path d="M120 44 L104 108 L138 148 L96 208 L124 268" stroke="#0B0F12" strokeWidth="12" fill="none" />
          <path d="M120 44 L104 108 L138 148 L96 208 L124 268" stroke={accent} strokeWidth="3.5" fill="none" />
          <path d="M104 108 L44 134 M138 148 L202 128 M96 208 L46 226 M112 184 L194 218" stroke={accent} strokeWidth="2.2" fill="none" />
          <polygon points="72,88 86,80 82,98" fill="#465056" />
          <polygon points="168,176 184,168 178,186" fill="#465056" />
        </g>
      );
    // 34 Muralha de Pedra — interlocking protective hexagonal barrier
    case 34:
      return (
        <g>
          <path d="M36 92 Q120 62 204 92 L192 246 Q120 226 48 246 Z" fill="#1C262D" stroke={accent} strokeWidth="2.8" />
          <path d="M44 142 Q120 116 196 142 M46 192 Q120 168 194 192" stroke={accent} strokeWidth="1.6" strokeOpacity="0.65" fill="none" />
          <line x1="90" y1="78" x2="86" y2="238" stroke="#4D5A61" strokeWidth="2" />
          <line x1="150" y1="78" x2="154" y2="238" stroke="#4D5A61" strokeWidth="2" />
          <polygon points="120,108 140,144 120,180 100,144" fill={accent} fillOpacity="0.35" stroke={accent} strokeWidth="2" />
        </g>
      );
    // 35 Oferenda de Rocha — obsidian heart-stone resting on ancient altar
    case 35:
      return (
        <g>
          <polygon points="48,258 72,196 168,196 192,258" fill="#1E272D" stroke="#5E6E72" strokeWidth="2" />
          <polygon points="120,64 160,118 120,178 80,118" fill="#121A1F" stroke={accent} strokeWidth="2.6" />
          <polygon points="120,88 140,118 120,152 100,118" fill={accent} opacity="0.78" />
          <circle cx="120" cy="120" r="56" fill="none" stroke={accent} strokeWidth="1" strokeDasharray="4 4" strokeOpacity="0.55" />
        </g>
      );
    // 36 Fratura Tectônica — vertical fault splitting a bright aura
    case 36:
      return (
        <g>
          <path d="M110 80 A58 58 0 0 0 110 204 Z" fill={accent} opacity="0.28" stroke={accent} strokeWidth="2" />
          <path d="M132 96 A58 58 0 0 1 132 220 Z" fill={accent} opacity="0.22" stroke={accent} strokeWidth="2" />
          <polygon points="116,32 132,32 118,268 102,268" fill="#0B0F12" stroke={accent} strokeWidth="1.8" />
        </g>
      );
    // 37 Corvo Carniceiro — perched black raven silhouette
    case 37:
      return (
        <g>
          <path d="M52 246 L188 228" stroke="#6E6B64" strokeWidth="7" strokeLinecap="round" />
          <path d="M72 224 C78 164, 108 118, 128 96 C140 84, 158 88, 166 98 L192 106 L166 114 C162 136, 154 176, 134 218 L112 242 L94 240 L108 214 L64 236 Z" fill="#121318" stroke={accent} strokeWidth="2" />
          <circle cx="152" cy="100" r="3" fill="#ECE6D8" />
          <circle cx="118" cy="236" r="10" fill="#CFC6B2" opacity="0.35" />
        </g>
      );
    // 38 Lobo das Colunas — wolf head flanked by twin stone pillars
    case 38:
      return (
        <g>
          <rect x="26" y="42" width="32" height="226" fill="#23272D" stroke="#6E747A" strokeWidth="1.6" />
          <rect x="182" y="42" width="32" height="226" fill="#23272D" stroke="#6E747A" strokeWidth="1.6" />
          <polygon points="120,214 78,154 74,88 102,118 120,108 138,118 166,88 162,154" fill="#1E2126" stroke={accent} strokeWidth="2.2" />
          <polygon points="98,144 110,148 102,154" fill={accent} />
          <polygon points="142,144 130,148 138,154" fill={accent} />
          <polygon points="114,188 126,188 120,198" fill="#0B0C0E" />
        </g>
      );
    // 39 Urso de Pedra — massive craggy stone bear silhouette
    case 39:
      return (
        <g>
          <polygon points="34,252 48,146 84,96 120,82 154,92 184,126 206,178 192,252" fill="#25282C" stroke={accent} strokeWidth="2.2" />
          <polygon points="84,96 118,128 154,92 120,68" fill="#3C4045" stroke="#8C8980" strokeWidth="1.5" />
          <polygon points="150,118 182,126 176,156 146,150" fill="#181A1D" stroke={accent} strokeWidth="1.5" />
          <circle cx="164" cy="132" r="2.8" fill={accent} />
          <path d="M74 156 L112 186 L142 162" stroke="#6F736E" strokeWidth="2.2" fill="none" />
        </g>
      );
    // 40 Víbora da Fenda — coiled fanged serpent with olive venom glow
    case 40:
      return (
        <g>
          <path d="M58 232 C38 196, 186 202, 182 164 C178 130, 74 148, 82 108 C88 82, 118 72, 134 86" fill="none" stroke="#243020" strokeWidth="24" strokeLinecap="round" />
          <path d="M58 232 C38 196, 186 202, 182 164 C178 130, 74 148, 82 108 C88 82, 118 72, 134 86" fill="none" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="118,62 172,88 136,118 112,92" fill="#1C2618" stroke={accent} strokeWidth="2.2" />
          <circle cx="144" cy="84" r="3" fill={accent} />
          <line x1="162" y1="100" x2="158" y2="122" stroke="#DCE8C8" strokeWidth="2.4" />
          <line x1="150" y1="106" x2="146" y2="126" stroke="#DCE8C8" strokeWidth="2.4" />
        </g>
      );
    // 41 Coruja Vigia — wide-eyed luminous owl
    case 41:
      return (
        <g>
          <path d="M72 246 C62 182, 74 114, 92 80 L78 58 L108 74 H132 L162 58 L148 80 C166 114, 178 182, 168 246 Z" fill="#23252A" stroke={accent} strokeWidth="2" />
          <circle cx="102" cy="108" r="16" fill="#121418" stroke={accent} strokeWidth="2" />
          <circle cx="138" cy="108" r="16" fill="#121418" stroke={accent} strokeWidth="2" />
          <circle cx="102" cy="108" r="6" fill={accent} />
          <circle cx="138" cy="108" r="6" fill={accent} />
          <polygon points="120,116 128,132 120,140 112,132" fill="#D6C9A7" />
        </g>
      );
    // 42 Javali de Carga — horned charging boar head
    case 42:
      return (
        <g>
          <polygon points="56,220 48,132 96,86 144,86 192,132 184,220 120,248" fill="#24201E" stroke={accent} strokeWidth="2.2" />
          <path d="M68 188 Q28 156 44 102 Q56 142 84 166 Z" fill="#EAE0C8" />
          <path d="M172 188 Q212 156 196 102 Q184 142 156 166 Z" fill="#EAE0C8" />
          <ellipse cx="120" cy="196" rx="28" ry="18" fill="#171413" stroke={accent} strokeWidth="1.6" />
          <circle cx="96" cy="140" r="3.5" fill={accent} />
          <circle cx="144" cy="140" r="3.5" fill={accent} />
        </g>
      );
    // 43 Falcão Batedor — banking falcon wingspan
    case 43:
      return (
        <g>
          <path d="M120 132 L20 66 L54 134 L18 148 L96 170 L120 236 L144 170 L222 148 L186 134 L220 66 Z" fill="#1E2228" stroke={accent} strokeWidth="2" />
          <polygon points="120,94 132,124 120,138 108,124" fill="#2F353D" stroke={accent} strokeWidth="1.6" />
          <circle cx="120" cy="112" r="3" fill={accent} />
        </g>
      );
    // 44 Javali Escavador — stout boar snout unearthing silver chest
    case 44:
      return (
        <g>
          <rect x="74" y="186" width="92" height="58" fill="#2A2622" stroke={accent} strokeWidth="2" />
          <line x1="74" y1="208" x2="166" y2="208" stroke={accent} strokeWidth="2" />
          <polygon points="48,148 92,92 152,96 194,152 156,176 86,176" fill="#221E1B" stroke="#8F8272" strokeWidth="2" />
          <path d="M88 164 Q62 142 74 114" stroke="#E8DEC8" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M152 164 Q178 142 166 114" stroke="#E8DEC8" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
      );
    // 45 Tartaruga Couraçada — layered hexagonal stone dome shell
    case 45:
      return (
        <g>
          <path d="M32 214 C36 108, 204 108, 208 214 Z" fill="#232A26" stroke={accent} strokeWidth="2.8" />
          <polygon points="120,126 154,156 142,202 98,202 86,156" fill="#2F3933" stroke={accent} strokeWidth="1.8" />
          <line x1="86" y1="156" x2="46" y2="176" stroke={accent} strokeWidth="1.6" />
          <line x1="154" y1="156" x2="194" y2="176" stroke={accent} strokeWidth="1.6" />
          <rect x="44" y="214" width="32" height="26" fill="#1A201D" stroke="#6B786F" />
          <rect x="164" y="214" width="32" height="26" fill="#1A201D" stroke="#6B786F" />
          <circle cx="204" cy="204" r="14" fill="#1E2622" stroke={accent} strokeWidth="1.6" />
        </g>
      );
    // 46 Raposa Astuta — sleek fox mask & sweeping tail arc
    case 46:
      return (
        <g>
          <path d="M40 230 C32 168, 128 158, 184 202 C142 252, 74 258, 40 230 Z" fill="#2A211C" stroke={accent} strokeWidth="1.8" />
          <polygon points="120,186 72,118 82,58 112,96 128,96 158,58 168,118" fill="#2E221A" stroke={accent} strokeWidth="2.2" />
          <polygon points="104,138 120,186 136,138" fill="#D6C9A7" opacity="0.24" />
          <line x1="94" y1="122" x2="108" y2="128" stroke={accent} strokeWidth="2.8" />
          <line x1="146" y1="122" x2="132" y2="128" stroke={accent} strokeWidth="2.8" />
        </g>
      );
    // 47 Touro de Campo — wide sweeping iron-ivory horns
    case 47:
      return (
        <g>
          <path d="M84 114 C26 112, 16 62, 42 40 C38 72, 58 88, 94 94 Z" fill="#E6DAC2" />
          <path d="M156 114 C214 112, 224 62, 198 40 C202 72, 182 88, 146 94 Z" fill="#E6DAC2" />
          <polygon points="82,92 158,92 174,158 144,234 96,234 66,158" fill="#1F1B1A" stroke={accent} strokeWidth="2.2" />
          <circle cx="96" cy="144" r="3.5" fill={accent} />
          <circle cx="144" cy="144" r="3.5" fill={accent} />
          <circle cx="120" cy="222" r="14" fill="none" stroke="#AEB6B7" strokeWidth="3.2" />
        </g>
      );
    // 48 Serpente da Cinza — undulating pale ash serpent
    case 48:
      return (
        <g>
          <path d="M28 242 Q88 186 120 198 T212 134 Q182 96 124 88" fill="none" stroke="#2D2827" strokeWidth="18" strokeLinecap="round" />
          <path d="M28 242 Q88 186 120 198 T212 134 Q182 96 124 88" fill="none" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="86,84 134,68 128,108" fill="#231E1D" stroke={accent} strokeWidth="2" />
          <circle cx="114" cy="84" r="2.8" fill={accent} />
        </g>
      );
    // 49 Terreno Instável — tilting fractured slate slabs over abyss
    case 49:
      return (
        <g>
          <polygon points="24,158 112,130 124,162 36,190" fill="#2A2B2E" stroke={accent} strokeWidth="2" />
          <polygon points="122,172 214,148 204,182 114,206" fill="#222326" stroke={accent} strokeWidth="2" />
          <polygon points="62,220 166,204 176,234 72,250" fill="#1B1C1F" stroke="#6E6B64" strokeWidth="1.8" />
          <path d="M118 168 V264" stroke="#08090B" strokeWidth="10" />
        </g>
      );
    // 50 Fosso de Espinhos — jagged upward spikes in recessed pit
    case 50:
      return (
        <g>
          <rect x="26" y="218" width="188" height="44" fill="#100E10" stroke="#5A4B4B" strokeWidth="2" />
          {[52, 86, 120, 154, 188].map((x, i) => (
            <polygon
              key={x}
              points={`${x - 16},248 ${x},${96 + (i % 2) * 38} ${x + 16},248`}
              fill="#262022"
              stroke={accent}
              strokeWidth="2"
            />
          ))}
        </g>
      );
    // 51 Instinto de Matilha — trio of glowing pale eyes in mist
    case 51:
      return (
        <g>
          {[
            [120, 122, 1],
            [68, 174, 0.78],
            [172, 174, 0.78],
          ].map(([cx, cy, s], i) => (
            <g key={i} transform={`translate(${cx},${cy}) scale(${s})`}>
              <polygon points="-28,-8 -8,0 -24,6" fill={accent} />
              <polygon points="28,-8 8,0 24,6" fill={accent} />
            </g>
          ))}
          <circle cx="120" cy="148" r="76" fill="none" stroke={accent} strokeWidth="1.2" strokeOpacity="0.35" strokeDasharray="8 6" />
        </g>
      );
    // 52 Troca de Trilha — forked moonlit path between waystones
    case 52:
      return (
        <g>
          <path d="M120 272 L120 176 L56 78 M120 176 L184 78" fill="none" stroke={accent} strokeWidth="8" strokeOpacity="0.45" strokeLinecap="round" />
          <polygon points="120,118 136,162 104,162" fill="#23272D" stroke={accent} strokeWidth="2" />
          <circle cx="120" cy="142" r="4" fill={accent} />
        </g>
      );
    // 53 Dissipar Encanto — unraveling geometric threads
    case 53:
      return (
        <g>
          <circle cx="120" cy="140" r="54" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="14 10" />
          <polygon points="120,84 168,168 72,168" fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="6 6" />
          <path d="M74 96 L166 184 M166 96 L74 184" stroke="#DCE4EA" strokeWidth="2.4" strokeOpacity="0.65" />
          <circle cx="120" cy="140" r="10" fill="#12161B" stroke={accent} strokeWidth="2" />
        </g>
      );
    // 54 Fôlego do Caçador — pale glowing mossy spring chalice
    case 54:
      return (
        <g>
          <ellipse cx="120" cy="196" rx="76" ry="26" fill="#1C271F" stroke={accent} strokeWidth="2.2" />
          <ellipse cx="120" cy="196" rx="46" ry="14" fill={accent} opacity="0.4" />
          <path d="M120 74 C144 114, 144 148, 120 176 C96 148, 96 114, 120 74 Z" fill={accent} opacity="0.72" />
          <path d="M96 118 C108 134, 108 152, 96 168" stroke={accent} strokeWidth="2" fill="none" />
          <path d="M144 118 C132 134, 132 152, 144 168" stroke={accent} strokeWidth="2" fill="none" />
        </g>
      );
    // 55–62 Cartas Resposta — distinct tactical motifs paired with the curved return arrow overlay
    case 55:
      return (
        <g>
          <rect x="64" y="168" width="112" height="58" fill="#21282D" stroke={accent} strokeWidth="2.4" />
          <circle cx="88" cy="197" r="10" fill={primary} stroke={accent} strokeWidth="2" />
          <circle cx="152" cy="197" r="10" fill={primary} stroke={accent} strokeWidth="2" />
        </g>
      );
    case 56:
      return (
        <g>
          <line x1="120" y1="48" x2="120" y2="178" stroke="#6E7880" strokeWidth="5" strokeDasharray="8 5" />
          <polygon points="82,174 158,174 144,238 96,238" fill="#242C32" stroke={accent} strokeWidth="2.4" />
        </g>
      );
    case 57:
      return (
        <g>
          <polygon points="86,108 154,108 164,242 76,242" fill="#171416" stroke="#5A4E54" strokeWidth="2" strokeDasharray="6 4" />
          <path d="M44 224 Q120 186 196 224" stroke={accent} strokeWidth="4" fill="none" />
        </g>
      );
    case 58:
      return (
        <g>
          <path d="M56 88 Q120 120 184 88 L172 246 Q120 220 68 246 Z" fill="#2A2226" stroke={accent} strokeWidth="2.2" opacity="0.9" />
          <line x1="120" y1="98" x2="120" y2="236" stroke={primary} strokeWidth="3" />
        </g>
      );
    case 59:
      return (
        <g>
          <polygon points="120,104 176,136 176,204 120,236 64,204 64,136" fill="#182228" stroke={accent} strokeWidth="2.6" />
          <line x1="88" y1="138" x2="152" y2="202" stroke={accent} strokeWidth="3" />
          <line x1="152" y1="138" x2="88" y2="202" stroke={accent} strokeWidth="3" />
        </g>
      );
    case 60:
      return (
        <g>
          <polygon points="56,126 98,126 98,228 56,228" fill="#1B252C" stroke={accent} strokeWidth="2" />
          <polygon points="142,126 184,126 184,228 142,228" fill="#1B252C" stroke={accent} strokeWidth="2" />
          <path d="M98 162 H142 M98 194 H142" stroke={accent} strokeWidth="2.4" />
        </g>
      );
    case 61:
      return (
        <g>
          <polygon points="120,108 176,142 158,228 120,252 82,228 64,142" fill="#202328" stroke={accent} strokeWidth="2.4" />
          <circle cx="120" cy="176" r="22" fill="none" stroke={accent} strokeWidth="2" />
        </g>
      );
    case 62:
      return (
        <g>
          <polygon points="78,122 108,168 78,226 48,168" fill="#20242A" stroke={accent} strokeWidth="1.8" opacity="0.55" />
          <polygon points="162,122 192,168 162,226 132,168" fill="#272C33" stroke={accent} strokeWidth="2.4" />
        </g>
      );
    // 63 Quebra-Rocha — colossal iron wedge splitting an obsidian monolith
    case 63:
      return (
        <g>
          <polygon points="36,112 106,120 96,258 26,258" fill="#23272D" stroke="#6B7278" strokeWidth="2" />
          <polygon points="204,112 134,120 144,258 214,258" fill="#23272D" stroke="#6B7278" strokeWidth="2" />
          <polygon points="94,32 146,32 120,224" fill="#30353C" stroke={accent} strokeWidth="2.8" />
          <line x1="120" y1="36" x2="120" y2="210" stroke={accent} strokeWidth="2.2" />
          <polygon points="74,104 90,94 86,112" fill={accent} />
          <polygon points="154,96 172,102 158,114" fill={accent} />
        </g>
      );
    default: {
      // Distinct provisional dark-fantasy geometric emblem for pending expansion cards (#64–#126)
      if (card.counterRules?.some((r) => r.typeId === 'growth')) {
        return (
          <g>
            <path d="M120 250 V128 M120 206 L78 248 M120 206 L162 248 M120 164 L82 126 M120 164 L158 126" stroke={accent} strokeWidth="4" strokeLinecap="round" fill="none" />
            <circle cx="120" cy="108" r="48" fill={shadow} stroke={accent} strokeWidth="2.2" />
            {[0, 72, 144, 216, 288].map((deg) => (
              <path key={deg} d="M120 76 C132 88, 132 104, 120 112 C108 104, 108 88, 120 76 Z" transform={`rotate(${deg} 120 108)`} fill="#C78BA7" opacity="0.72" />
            ))}
            {[90, 120, 150].map((x) => (
              <circle key={x} cx={x} cy="256" r="5" fill="#D9C98F" stroke={primary} strokeWidth="1.5" />
            ))}
          </g>
        );
      }
      if (card.archetype === 'miriades') {
        const tilt = ((id % 5) - 2) * 8;
        return (
          <g transform={`rotate(${tilt} 120 144)`}>
            <path d="M36 128 C64 68, 104 82, 120 132 C136 82, 176 68, 204 128 C188 184, 154 214, 120 236 C86 214, 52 184, 36 128 Z" fill={shadow} stroke={rim} strokeWidth="2.4" />
            <polygon points="120,76 146,138 120,196 94,138" fill={primary} stroke={accent} strokeWidth="1.8" />
            {card.transformTargetCardId !== undefined && (
              <circle cx="120" cy="138" r="14" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="5 3" />
            )}
          </g>
        );
      }
      if (card.archetype === 'companhia') {
        return (
          <g>
            <circle cx="96" cy="144" r="46" fill={shadow} stroke={accent} strokeWidth="2.8" />
            <circle cx="144" cy="144" r="46" fill="none" stroke="#5EA19B" strokeWidth="2.8" />
            <polygon points="120,92 148,144 120,196 92,144" fill={primary} fillOpacity="0.45" stroke={accent} strokeWidth="1.6" />
            <circle cx="120" cy="144" r="7" fill={accent} />
          </g>
        );
      }
      if (card.archetype === 'seiva') {
        return (
          <g>
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <path key={deg} d="M120 136 C140 108, 140 80, 120 66 C100 80, 100 108, 120 136 Z" transform={`rotate(${deg} 120 136)`} fill={shadow} stroke={deg % 120 === 0 ? accent : '#D9C98F'} strokeWidth="1.8" />
            ))}
            <circle cx="120" cy="136" r="16" fill={primary} stroke="#D9C98F" strokeWidth="2" />
            <path d="M120 152 V246 M120 202 L86 242 M120 202 L154 242" stroke="#D9C98F" strokeWidth="2.5" strokeLinecap="round" fill="none" />
          </g>
        );
      }
      return (
        <g>
          <polygon points="120,66 180,144 120,224 60,144" fill={shadow} stroke={rim} strokeWidth="2.2" />
          <circle cx="120" cy="144" r={28 + (id % 3) * 8} fill="none" stroke={accent} strokeWidth="1.6" strokeDasharray="10 6" />
          <polygon points="120,114 142,144 120,174 98,144" fill={primary} fillOpacity="0.55" stroke={accent} strokeWidth="1.5" />
        </g>
      );
    }
  }
}
