import React from 'react';

/**
 * Single shared SVG <defs> instance mounted once at app root for UR cosmetic card finishes.
 * Keeps DOM lightweight and avoids duplicating SVG filters/patterns across cards.
 */
export const CardFinishSvgDefs: React.FC = () => (
  <svg
    width="0"
    height="0"
    aria-hidden="true"
    focusable="false"
    className="fixed pointer-events-none opacity-0"
    style={{ position: 'fixed', width: 0, height: 0, overflow: 'hidden' }}
  >
    <defs>
      {/* Organic astral metallic engraving pattern used by Gravura Astral UR finish (no boxy grid lines) */}
      <pattern
        id="eo-ur-astral-pattern"
        width="74"
        height="74"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(8)"
      >
        {/* Twin flowing celestial ribbon arcs */}
        <path
          d="M-8 22 Q18 6 40 24 T84 20"
          fill="none"
          stroke="rgba(255,236,188,0.78)"
          strokeWidth="1.05"
        />
        <path
          d="M-8 26 Q18 11 40 28 T84 24"
          fill="none"
          stroke="rgba(182,232,242,0.46)"
          strokeWidth="0.65"
        />
        <path
          d="M-6 58 Q22 42 48 60 T82 54"
          fill="none"
          stroke="rgba(214,238,252,0.68)"
          strokeWidth="0.95"
        />
        {/* Partial astrolabe orbital arcs with etched ticks */}
        <path
          d="M12 42 A22 22 0 0 1 54 26"
          fill="none"
          stroke="rgba(252,216,144,0.82)"
          strokeWidth="1.0"
          strokeDasharray="4 3.2"
        />
        <path
          d="M28 66 A18 18 0 0 1 64 46"
          fill="none"
          stroke="rgba(208,186,252,0.58)"
          strokeWidth="0.75"
          strokeDasharray="2.2 3.5"
        />
        {/* Primary 4-point Estrela Oca compass star */}
        <path
          d="M24 12 L27.1 19.9 L35 23 L27.1 26.1 L24 34 L20.9 26.1 L13 23 L20.9 19.9 Z"
          fill="rgba(255,242,208,0.14)"
          stroke="rgba(255,238,194,0.92)"
          strokeWidth="1.0"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="23" r="1.45" fill="rgba(255,246,220,0.92)" />
        {/* Secondary 4-point star */}
        <path
          d="M57 44 L59.2 49.3 L64.5 51.5 L59.2 53.7 L57 59 L54.8 53.7 L49.5 51.5 L54.8 49.3 Z"
          fill="none"
          stroke="rgba(186,238,246,0.88)"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        {/* Fine crescent moon etching */}
        <path
          d="M57 12 A6.2 6.2 0 1 0 64.2 19.6 A4.6 4.6 0 1 1 57 12 Z"
          fill="none"
          stroke="rgba(248,220,162,0.82)"
          strokeWidth="0.85"
        />
        {/* Delicate constellation links & pinpoint starlight nodes */}
        <path
          d="M11 49 L35 44 L43 64"
          fill="none"
          stroke="rgba(232,226,252,0.54)"
          strokeWidth="0.65"
        />
        <circle cx="11" cy="49" r="1.5" fill="rgba(255,222,152,0.9)" />
        <circle cx="35" cy="44" r="1.15" fill="rgba(180,238,236,0.86)" />
        <circle cx="43" cy="64" r="1.35" fill="rgba(226,198,255,0.86)" />
        <circle cx="44" cy="14" r="1.05" fill="rgba(255,244,218,0.82)" />
        <circle cx="67" cy="31" r="1.1" fill="rgba(176,234,244,0.78)" />
      </pattern>

      {/* Flowing pearl-filigree engraving pattern added strictly to Véu Cromático UR finish */}
      <pattern
        id="eo-ur-veu-pattern"
        width="82"
        height="82"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-10)"
      >
        {/* Liquid silk double-contour wave curves */}
        <path
          d="M-8 18 C12 4, 28 32, 48 16 S74 4, 90 18"
          fill="none"
          stroke="rgba(255,232,246,0.72)"
          strokeWidth="0.95"
        />
        <path
          d="M-8 23 C12 9, 28 37, 48 21 S74 9, 90 23"
          fill="none"
          stroke="rgba(166,242,232,0.56)"
          strokeWidth="0.65"
        />
        <path
          d="M-8 56 C14 42, 34 70, 56 54 S76 42, 90 56"
          fill="none"
          stroke="rgba(196,208,255,0.68)"
          strokeWidth="0.9"
        />
        <path
          d="M-8 61 C14 47, 34 75, 56 59 S76 47, 90 61"
          fill="none"
          stroke="rgba(252,220,162,0.52)"
          strokeWidth="0.65"
        />
        {/* Open organic tear/petal filigree scroll */}
        <path
          d="M22 39 Q32 29 42 39 Q32 49 22 39 Z"
          fill="none"
          stroke="rgba(255,236,210,0.74)"
          strokeWidth="0.85"
        />
        <path
          d="M60 36 A8 8 0 0 1 73 43"
          fill="none"
          stroke="rgba(244,196,232,0.68)"
          strokeWidth="0.8"
          strokeDasharray="2.5 2.5"
        />
        {/* Subtle 4-point pearl-sparkle accents */}
        <path
          d="M66 14 L67.6 18 L71.6 19.6 L67.6 21.2 L66 25.2 L64.4 21.2 L60.4 19.6 L64.4 18 Z"
          fill="none"
          stroke="rgba(255,240,224,0.82)"
          strokeWidth="0.8"
        />
        <path
          d="M17 69 L18.3 72.1 L21.4 73.4 L18.3 74.7 L17 77.8 L15.7 74.7 L12.6 73.4 L15.7 72.1 Z"
          fill="none"
          stroke="rgba(176,244,234,0.78)"
          strokeWidth="0.75"
        />
        <circle cx="32" cy="39" r="1.2" fill="rgba(255,236,244,0.84)" />
        <circle cx="52" cy="40" r="0.95" fill="rgba(174,240,232,0.78)" />
        <circle cx="14" cy="38" r="0.95" fill="rgba(248,214,162,0.76)" />
        <circle cx="48" cy="70" r="1.0" fill="rgba(208,214,255,0.78)" />
      </pattern>
    </defs>
  </svg>
);

/**
 * Single shared SVG <defs> instance mounted once inside PacksView for organic laminated
 * booster foil texture. Applied strictly to the specular/wrinkle film layer — NEVER to
 * printed card illustration or typography.
 */
export const BoosterFoilSvgDefs: React.FC = () => (
  <svg
    width="0"
    height="0"
    aria-hidden="true"
    focusable="false"
    className="fixed pointer-events-none opacity-0"
    style={{ position: 'fixed', width: 0, height: 0, overflow: 'hidden' }}
  >
    <defs>
      {/* Soft organic macro-wrinkle lighting texture for laminated flexible foil pouches */}
      <filter id="eo-foil-wrinkle" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.018 0.048"
          numOctaves="3"
          seed="17"
          result="macroNoise"
        />
        <feGaussianBlur in="macroNoise" stdDeviation="1.4" result="smoothCrease" />
        <feSpecularLighting
          in="smoothCrease"
          surfaceScale="4.6"
          specularConstant="0.95"
          specularExponent="18"
          lightingColor="#fff6e6"
          result="specMap"
        >
          <feDistantLight azimuth="225" elevation="52" />
        </feSpecularLighting>
        <feComposite in="specMap" in2="SourceAlpha" operator="in" result="clippedSpec" />
        <feComponentTransfer in="clippedSpec">
          <feFuncA type="linear" slope="0.55" />
        </feComponentTransfer>
      </filter>

      {/* Secondary fine micro-crease & brushed metallic polymer grain */}
      <filter id="eo-foil-micro" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feTurbulence
          type="turbulence"
          baseFrequency="0.08 0.24"
          numOctaves="2"
          seed="43"
          result="fineNoise"
        />
        <feColorMatrix
          in="fineNoise"
          type="matrix"
          values="
            0 0 0 0 0.92
            0 0 0 0 0.88
            0 0 0 0 0.80
            0 0 0 0.16 0"
          result="tinted"
        />
        <feComposite in="tinted" in2="SourceAlpha" operator="in" />
      </filter>

      {/* Subtle irregular fibrous edge displacement for torn foil lips */}
      <filter id="eo-tear-fiber" x="-4%" y="-25%" width="108%" height="150%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.22 0.06"
          numOctaves="2"
          seed="9"
          result="edgeNoise"
        />
        <feDisplacementMap
          in="SourceGraphic"
          in2="edgeNoise"
          scale="1.8"
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </defs>
  </svg>
);
