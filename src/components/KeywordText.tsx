import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  COMPLEMENTARY_CONCEPTS,
  GLOSSARY_KEYWORDS,
  GlossaryEntry,
  KeywordClassification,
  tokenizeKeywordText,
} from '../data/glossary';

const CLASS_BADGE_STYLE: Record<KeywordClassification, string> = {
  universal: 'border-[#C5A46D]/45 bg-[#2A2218] text-[#F2D399]',
  compartilhada: 'border-[#7FB2C2]/45 bg-[#172329] text-[#A9D5E2]',
  arquetipo: 'border-[#C78BA7]/45 bg-[#271B24] text-[#E6B8CE]',
};

interface PopoverCoords {
  top: number;
  left: number;
  placement: 'above' | 'below';
}

function computePopoverCoords(rect: DOMRect, width: number, estimatedHeight: number): PopoverCoords {
  const pad = 12;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let left = rect.left + rect.width / 2 - width / 2;
  left = Math.max(pad, Math.min(vw - width - pad, left));

  const spaceAbove = rect.top - pad;
  const spaceBelow = vh - rect.bottom - pad;
  const placeAbove = spaceAbove >= estimatedHeight || spaceAbove > spaceBelow;

  const top = placeAbove
    ? Math.max(pad, rect.top - estimatedHeight - 8)
    : Math.min(vh - estimatedHeight - pad, rect.bottom + 8);

  return { top, left, placement: placeAbove ? 'above' : 'below' };
}

interface InlineKeywordChipProps {
  label: string;
  entry: GlossaryEntry;
  onOpenGlossary?: (keywordId: GlossaryEntry['id']) => void;
}

/**
 * Interactive Hearthstone-style inline keyword trigger.
 * Supports mouse hover, keyboard focus (Tab), click/tap (pinned), Escape & outside-click dismiss.
 * MUST NOT be rendered inside an ancestor <button> (pass interactive={false} inside button GameCards).
 */
const InlineKeywordChip: React.FC<InlineKeywordChipProps> = ({
  label,
  entry,
  onOpenGlossary,
}) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const suppressHoverRef = useRef(false);
  const tooltipId = useId();

  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const isOpen = hovered || focused || pinned;

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHovered(false);
    }, 110);
  };

  useEffect(() => () => clearCloseTimer(), []);

  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;
    const width = expanded ? 304 : 264;
    const estH = popoverRef.current?.offsetHeight || (expanded ? 220 : 124);
    const update = () => {
      if (!triggerRef.current) return;
      setCoords(computePopoverCoords(triggerRef.current.getBoundingClientRect(), width, estH));
    };
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [isOpen, expanded]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation();
        suppressHoverRef.current = true;
        clearCloseTimer();
        setPinned(false);
        setHovered(false);
        setFocused(false);
        setExpanded(false);
        if (document.activeElement === triggerRef.current) {
          triggerRef.current?.blur();
        }
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setPinned(false);
        setHovered(false);
        setFocused(false);
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [isOpen]);

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-keyword-id={entry.id}
        aria-describedby={isOpen ? tooltipId : undefined}
        aria-expanded={pinned}
        onMouseEnter={() => {
          if (suppressHoverRef.current) return;
          clearCloseTimer();
          setHovered(true);
        }}
        onMouseLeave={() => {
          suppressHoverRef.current = false;
          scheduleHoverClose();
        }}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (next && popoverRef.current?.contains(next)) return;
          setFocused(false);
          if (!pinned) setExpanded(false);
        }}
        onClick={(e) => {
          e.stopPropagation();
          setPinned((prev) => {
            if (prev) setExpanded(false);
            return !prev;
          });
        }}
        className={`inline p-0 m-0 border-0 bg-transparent font-semibold text-[#F6DFB0] underline decoration-[#C5A46D]/75 decoration-dotted underline-offset-[2px] cursor-help transition-colors hover:text-[#FFEBC2] hover:decoration-[#F2B45B] hover:decoration-solid focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#F2B45B] rounded-[2px] ${
          pinned ? 'text-[#FFEBC2] decoration-solid decoration-[#F2B45B] bg-[#C5A46D]/15 px-0.5' : ''
        }`}
      >
        {label}
      </button>

      {isOpen &&
        coords &&
        portalTarget &&
        createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            data-testid={`keyword-tooltip-${entry.id}`}
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleHoverClose}
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${expanded ? 304 : 264}px`,
            }}
            className="fixed z-[999] rounded-[6px] border border-[#C5A46D]/65 bg-[#12141B]/98 shadow-[0_14px_38px_rgba(0,0,0,0.86),0_0_0_1px_rgba(197,164,109,0.18)_inset] text-left p-2.5 text-[#E5DEC9] backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#C5A46D]/25">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-serif text-[13px] font-bold tracking-wide text-[#F6DFB0] truncate">
                  {entry.displayLabel}
                </span>
                <span
                  className={`text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-[3px] border shrink-0 ${
                    CLASS_BADGE_STYLE[entry.classification]
                  }`}
                >
                  {entry.classificationLabel}
                </span>
              </div>
              {pinned && (
                <button
                  type="button"
                  aria-label="Fechar explicação da palavra-chave"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinned(false);
                    setHovered(false);
                    setFocused(false);
                    setExpanded(false);
                  }}
                  className="text-[#9E9687] hover:text-[#F4EFE4] p-0.5 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <p className="text-[11.5px] leading-[1.38] text-[#EDE6D6]">{entry.shortDef}</p>

            {entry.replacedTerm && (
              <p className="mt-1 text-[10px] text-[#9E9687]">
                Substitui: <span className="italic">{entry.replacedTerm}</span>
              </p>
            )}

            {expanded && (
              <div className="mt-2 pt-2 border-t border-white/10 space-y-1.5 text-[10.5px] leading-[1.36] text-[#CFC7B7]">
                <p>{entry.fullDef}</p>
                {entry.exceptions.length > 0 && (
                  <div>
                    <span className="font-semibold text-[#E5A798]">Exceções: </span>
                    <span>{entry.exceptions[0]}</span>
                  </div>
                )}
              </div>
            )}

            <div className="mt-2 pt-1.5 border-t border-white/8 flex items-center justify-between gap-2 text-[10px]">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPinned(true);
                  setExpanded((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-[#C5A46D] hover:text-[#F2D399] font-medium cursor-pointer"
              >
                {expanded ? (
                  <>
                    <ChevronUp size={11} /> Menos detalhes
                  </>
                ) : (
                  <>
                    <ChevronDown size={11} /> Definição completa
                  </>
                )}
              </button>
              {onOpenGlossary && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPinned(false);
                    setHovered(false);
                    setFocused(false);
                    onOpenGlossary(entry.id);
                  }}
                  className="inline-flex items-center gap-1 text-[#A9D5E2] hover:text-[#D1EDF5] cursor-pointer"
                >
                  <BookOpen size={10} /> Glossário
                </button>
              )}
            </div>
          </div>,
          portalTarget
        )}
    </>
  );
};

interface KeywordTextProps {
  text: string;
  /** Set false inside <button>-wrapped GameCards to avoid invalid nested interactive HTML. */
  interactive?: boolean;
  onOpenGlossary?: (keywordId: GlossaryEntry['id']) => void;
  className?: string;
}

/**
 * Renders card rules text with official Frente 3 keywords visually highlighted (bold + dotted underline,
 * never color-only). When `interactive` is true, each keyword opens a Hearthstone-style tooltip on
 * hover, keyboard focus, or click/tap. Supports `\n` line breaks for multi-effect visual hierarchy.
 */
export const KeywordText: React.FC<KeywordTextProps> = ({
  text,
  interactive = false,
  onOpenGlossary,
  className = '',
}) => {
  const lines = useMemo(() => text.split('\n'), [text]);

  return (
    <span className={className}>
      {lines.map((line, lineIdx) => {
        const tokens = tokenizeKeywordText(line);
        return (
          <React.Fragment key={lineIdx}>
            {lineIdx > 0 && <br />}
            {tokens.map((tok, idx) => {
              if (tok.type === 'text') {
                return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
              }
              if (!interactive) {
                return (
                  <strong
                    key={idx}
                    className="font-bold text-[#F6DFB0] underline decoration-[#C5A46D]/55 decoration-dotted underline-offset-[1.5px]"
                  >
                    {tok.value}
                  </strong>
                );
              }
              return (
                <InlineKeywordChip
                  key={idx}
                  label={tok.value}
                  entry={tok.entry}
                  onOpenGlossary={onOpenGlossary}
                />
              );
            })}
          </React.Fragment>
        );
      })}
    </span>
  );
};

interface KeywordCalloutStackProps {
  keywords: GlossaryEntry[];
  compact?: boolean;
  maxVisible?: number;
  onOpenGlossary?: (keywordId: GlossaryEntry['id']) => void;
  className?: string;
}

/**
 * Hearthstone-style adjacent keyword explainer boxes shown alongside inspected or hovered cards.
 * Gives instant zero-click understanding of every keyword present on the card, with expandable full rules.
 */
export const KeywordCalloutStack: React.FC<KeywordCalloutStackProps> = ({
  keywords,
  compact = false,
  maxVisible,
  onOpenGlossary,
  className = '',
}) => {
  const [expandedId, setExpandedId] = useState<GlossaryEntry['id'] | null>(null);
  if (keywords.length === 0) return null;

  const shown = maxVisible ? keywords.slice(0, maxVisible) : keywords;
  const hiddenCount = keywords.length - shown.length;

  return (
    <div
      data-testid="keyword-callout-stack"
      className={`space-y-1.5 ${className}`}
      aria-label="Explicação das palavras-chave da carta"
    >
      {shown.map((entry) => {
        const isExpanded = !compact && expandedId === entry.id;
        return (
          <div
            key={entry.id}
            data-testid={`keyword-callout-${entry.id}`}
            className={`rounded-[5px] border border-[#C5A46D]/45 bg-[#12151C]/95 shadow-[0_6px_18px_rgba(0,0,0,0.55)] ${
              compact ? 'px-2 py-1.5' : 'px-2.5 py-2'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span
                className={`font-serif font-bold text-[#F6DFB0] tracking-wide ${
                  compact ? 'text-[10.5px]' : 'text-[12px]'
                }`}
              >
                {entry.displayLabel}
              </span>
              <span
                className={`uppercase tracking-wider rounded-[2px] border shrink-0 ${
                  compact ? 'text-[8px] px-1 py-[1px]' : 'text-[9px] px-1.5 py-0.5'
                } ${CLASS_BADGE_STYLE[entry.classification]}`}
              >
                {entry.classificationLabel}
              </span>
            </div>
            <p
              className={`text-[#DED6C6] mt-0.5 ${
                compact ? 'text-[9.5px] leading-[1.28]' : 'text-[11px] leading-[1.36]'
              }`}
            >
              {entry.shortDef}
            </p>
            {!compact && (
              <>
                {isExpanded && (
                  <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-1 text-[10.5px] leading-[1.35] text-[#C8C0B0]">
                    <p>{entry.fullDef}</p>
                    {entry.interactions.length > 0 && (
                      <p>
                        <span className="font-semibold text-[#D6C9A7]">Interações: </span>
                        {entry.interactions.join(' ')}
                      </p>
                    )}
                    {entry.exceptions.length > 0 && (
                      <p>
                        <span className="font-semibold text-[#E5A798]">Exceções: </span>
                        {entry.exceptions.join(' ')}
                      </p>
                    )}
                  </div>
                )}
                <div className="mt-1 flex items-center justify-between gap-2 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                    className="text-[#C5A46D] hover:text-[#F2D399] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp size={11} /> Recolher
                      </>
                    ) : (
                      <>
                        <ChevronDown size={11} /> Ver detalhes
                      </>
                    )}
                  </button>
                  {onOpenGlossary && (
                    <button
                      type="button"
                      onClick={() => onOpenGlossary(entry.id)}
                      className="text-[#A9D5E2] hover:text-[#D1EDF5] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <BookOpen size={10} /> Glossário
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        );
      })}
      {hiddenCount > 0 && (
        <div className="text-[9.5px] text-[#B8AF9E] px-1">
          +{hiddenCount} palavra{hiddenCount > 1 ? 's' : ''}-chave (inspecione para ver todas)
        </div>
      )}
    </div>
  );
};

interface GlossaryDirectoryProps {
  initialHighlightId?: GlossaryEntry['id'] | null;
  compact?: boolean;
}

/**
 * Full searchable & filterable official Glossary panel rendered from the single source of truth.
 * Used both inside the in-match DuelArena modal (never leaves the duel) and in SecondaryViews Manual.
 */
export const GlossaryDirectory: React.FC<GlossaryDirectoryProps> = ({
  initialHighlightId = null,
  compact = false,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | KeywordClassification>('all');
  const [expandedId, setExpandedId] = useState<GlossaryEntry['id'] | null>(initialHighlightId);

  useEffect(() => {
    if (initialHighlightId) {
      setExpandedId(initialHighlightId);
      setFilter('all');
      setQuery('');
    }
  }, [initialHighlightId]);

  const q = query.trim().toLowerCase();

  const filteredKeywords = useMemo(() => {
    return GLOSSARY_KEYWORDS.filter((entry) => {
      if (filter !== 'all' && entry.classification !== filter) return false;
      if (!q) return true;
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.shortDef.toLowerCase().includes(q) ||
        entry.fullDef.toLowerCase().includes(q) ||
        (entry.replacedTerm?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [filter, q]);

  const filteredConcepts = useMemo(() => {
    if (filter !== 'all') return [];
    if (!q) return COMPLEMENTARY_CONCEPTS;
    return COMPLEMENTARY_CONCEPTS.filter(
      (c) =>
        c.term.toLowerCase().includes(q) ||
        c.shortDef.toLowerCase().includes(q) ||
        c.fullDef.toLowerCase().includes(q)
    );
  }, [filter, q]);

  return (
    <div data-testid="glossary-directory" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="glossary-search-input">
          Buscar termo no glossário
        </label>
        <input
          id="glossary-search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar palavra-chave ou conceito..."
          className="flex-1 min-w-[180px] rounded-[4px] border border-white/15 bg-[#0D0F14] px-2.5 py-1.5 text-xs text-[#F4EFE4] placeholder:text-[#7E776B] focus:outline-none focus:border-[#C5A46D]"
        />
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'Todas (10)'],
              ['universal', 'Universais'],
              ['compartilhada', 'Compartilhadas'],
              ['arquetipo', 'Arquétipo'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-2 py-1 text-[10.5px] rounded-[4px] border cursor-pointer transition-colors ${
                filter === id
                  ? 'border-[#C5A46D] bg-[#2D2418] text-[#F6DFB0] font-semibold'
                  : 'border-white/12 bg-[#14171F] text-[#B8B0A0] hover:border-white/25'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
        {filteredKeywords.map((entry) => {
          const isOpen = expandedId === entry.id;
          return (
            <div
              key={entry.id}
              data-testid={`glossary-entry-${entry.id}`}
              className={`rounded-[5px] border p-2.5 transition-colors ${
                initialHighlightId === entry.id
                  ? 'border-[#F2B45B]/75 bg-[#1B1813]'
                  : 'border-white/12 bg-[#14171F]/90'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="font-serif text-[13.5px] font-bold text-[#F6DFB0] leading-tight">
                    {entry.displayLabel}
                  </h4>
                  {entry.replacedTerm && (
                    <span className="text-[10px] text-[#9A9182]">
                      Antes: {entry.replacedTerm}
                    </span>
                  )}
                </div>
                <span
                  className={`text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded-[3px] border shrink-0 ${
                    CLASS_BADGE_STYLE[entry.classification]
                  }`}
                >
                  {entry.classificationLabel}
                </span>
              </div>

              <p className="mt-1.5 text-[11.5px] leading-[1.4] text-[#E6DFD0]">{entry.shortDef}</p>

              {isOpen && (
                <div className="mt-2 pt-2 border-t border-white/10 space-y-1.5 text-[11px] leading-[1.38] text-[#CFC7B7]">
                  <p>{entry.fullDef}</p>
                  {entry.examples.length > 0 && (
                    <div>
                      <div className="font-semibold text-[#D6C9A7]">Exemplos:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {entry.examples.map((ex, i) => (
                          <li key={i}>{ex}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {entry.interactions.length > 0 && (
                    <div>
                      <div className="font-semibold text-[#A9D5E2]">Interações:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {entry.interactions.map((it, i) => (
                          <li key={i}>{it}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {entry.exceptions.length > 0 && (
                    <div>
                      <div className="font-semibold text-[#E5A798]">Exceções:</div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {entry.exceptions.map((exc, i) => (
                          <li key={i}>{exc}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="text-[10px] text-[#9A9182]">
                    Presença: {entry.archetypesUsed}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : entry.id)}
                className="mt-1.5 text-[10.5px] text-[#C5A46D] hover:text-[#F2D399] inline-flex items-center gap-1 cursor-pointer"
              >
                {isOpen ? (
                  <>
                    <ChevronUp size={12} /> Ocultar explicação completa
                  </>
                ) : (
                  <>
                    <ChevronDown size={12} /> Ver explicação completa, exemplos e exceções
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {filteredKeywords.length === 0 && filteredConcepts.length === 0 && (
        <p className="text-xs text-[#9A9182] italic py-4 text-center">
          Nenhum termo encontrado para “{query}”.
        </p>
      )}

      {filteredConcepts.length > 0 && (
        <div className="pt-2 border-t border-white/10 space-y-2">
          <h4 className="text-[11px] uppercase tracking-[0.16em] text-[#C5A46D] font-semibold">
            Conceitos Complementares (linguagem padronizada)
          </h4>
          <div className={`grid gap-2 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
            {filteredConcepts.map((c) => (
              <div
                key={c.id}
                className="rounded-[5px] border border-white/10 bg-[#11141B] p-2.5 text-[11px]"
              >
                <div className="font-semibold text-[#EFE8D8]">{c.term}</div>
                <p className="mt-0.5 text-[#CFC7B7] leading-[1.38]">{c.fullDef}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
