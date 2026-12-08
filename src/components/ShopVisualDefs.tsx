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
      {/* Organic astral micro-engraving pattern used by Gravura Astral UR finish (no boxy grid lines) */}
      <pattern
        id="eo-ur-astral-pattern"
        width="88"
        height="88"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(11)"
      >
        <path
          d="M-6 26 Q22 10 46 28 T94 24"
          fill="none"
          stroke="rgba(255,244,218,0.34)"
          strokeWidth="0.6"
        />
        <path
          d="M-4 68 Q28 52 58 70 T92 62"
          fill="none"
          stroke="rgba(218,236,248,0.28)"
          strokeWidth="0.5"
        />
        <path
          d="M20 44 A24 24 0 0 1 62 28"
          fill="none"
          stroke="rgba(248,214,148,0.30)"
          strokeWidth="0.55"
          strokeDasharray="3 4"
        />
        <path
          d="M34 14 L36.6 20.4 L43 23 L36.6 25.6 L34 32 L31.4 25.6 L25 23 L31.4 20.4 Z"
          fill="none"
          stroke="rgba(196,236,248,0.52)"
          strokeWidth="0.55"
        />
        <path
          d="M70 52 L71.8 56.2 L76 58 L71.8 59.8 L70 64 L68.2 59.8 L64 58 L68.2 56.2 Z"
          fill="none"
          stroke="rgba(255,232,182,0.48)"
          strokeWidth="0.5"
        />
        <circle cx="14" cy="54" r="1.05" fill="rgba(245,204,132,0.52)" />
        <circle cx="58" cy="18" r="0.8" fill="rgba(220,192,252,0.48)" />
        <circle cx="46" cy="74" r="0.9" fill="rgba(168,228,224,0.46)" />
        <circle cx="80" cy="30" r="0.7" fill="rgba(255,244,216,0.42)" />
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
