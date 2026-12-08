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
      {/* Irregular astral micro-engraving pattern used by Gravura Astral UR finish */}
      <pattern
        id="eo-ur-astral-pattern"
        width="56"
        height="56"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(14)"
      >
        <path
          d="M0 14 L18 7 L34 19 L56 11 M0 41 L21 31 L39 46 L56 36 M11 0 L24 22 L14 44 L22 56 M40 0 L31 25 L45 48 L39 56"
          fill="none"
          stroke="rgba(255,244,218,0.55)"
          strokeWidth="0.65"
        />
        <path
          d="M28 8 L31 15 L38 18 L31 21 L28 28 L25 21 L18 18 L25 15 Z"
          fill="none"
          stroke="rgba(182,232,255,0.52)"
          strokeWidth="0.55"
        />
        <circle cx="10" cy="30" r="1.1" fill="rgba(245,198,122,0.55)" />
        <circle cx="46" cy="24" r="0.9" fill="rgba(220,185,255,0.55)" />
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
