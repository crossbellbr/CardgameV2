import { Archetype, CardCategory, HeroAnimationId, Rarity, ResponseOutcomeVisual } from '../data/cards';
import type { CardCounterGroup } from './counters';
export type { CardCounterGroup };

export type PlayerId = 'player' | 'ai';
export type ColumnIndex = 0 | 1 | 2 | 3; // Corresponds to Coluna 1..4
export type TurnPhase = 'draw' | 'maintenance' | 'action' | 'combat' | 'end' | 'finished';
export type MatchOutcome = 'player_win' | 'ai_win' | 'draw' | null;
export type ZoneType = 'monster' | 'spell' | 'hand' | 'deck' | 'discard' | 'board';

export interface ZoneRef {
  player: PlayerId;
  zone: ZoneType;
  col?: ColumnIndex;
  instanceId?: string;
}

export interface CardInstance {
  instanceId: string;
  cardId: number;
  ownerId: PlayerId;
  controllerId: PlayerId;
  /** Universal public counters attached to this card instance in play (empty/omitted when 0). */
  counters?: CardCounterGroup[] | any;
}

export type AtkModifierScope = 'normal' | 'combat';

export type AtkModifierDuration =
  | 'permanent'
  | 'end_of_turn'
  | 'next_combat'
  | 'while_source_exists'
  | 'equipment';

export interface AtkModifier {
  id: string;
  sourceInstanceId: string;
  sourceCardId: number;
  sourceOwnerId: PlayerId;
  value: number;
  scope: AtkModifierScope;
  duration: AtkModifierDuration;
  label: string;
  /** Stable identifier used to reconcile continuous/equipment modifiers without duplicating entries. */
  continuousEffectKey?: string;
  /** When true on an end_of_turn combat modifier, it also clears at the end of the active attack resolution. */
  currentCombatOnly?: boolean;
}

export interface AttachedEquipment extends CardInstance {
  attachedToInstanceId: string;
  /** True if permanent seal also occupies the column's Spell Zone */
  occupiesSpellZone: boolean;
}

export interface FieldMonster extends CardInstance {
  summonerId: PlayerId;
  column: ColumnIndex;
  /** True once the monster has been present at the START of an opponent turn (GDD §5.1). */
  sawOpponentTurnStart: boolean;
  /** True once the monster has survived a FULL opponent turn and can attack / be voluntarily sacrificed. */
  isReady: boolean;
  hasAttackedThisTurn: boolean;
  usedOncePerTurn: boolean;
  /** Unified list of active ATK modifiers (normal and combat-only) stacked freely across sources. */
  atkModifiers: AtkModifier[];
  /** Backward-compatible legacy accessor for persistent modifier. */
  persistentModifier?: any;
  /** Backward-compatible legacy accessor for combat modifiers. */
  combatModifiers?: any;
  /** Source instanceIds suspended for this monster until end of turn (Falha de Têmpera #12). */
  suspendedSourceIds: string[];
  /** Source instanceIds temporarily suppressed during current single resolution (Dissipar Encanto #53). */
  suppressedThisResolution: string[];
  /** Fratura Tectônica #36: suspend positive ATK modifiers during next combat this turn. */
  suspendPositiveNextCombat: boolean;
  attachedEquipment: AttachedEquipment[];
  /** True if this monster entered play via the Transformation operation (Expansão 126). */
  enteredByTransform?: boolean;
  /** Original small-form cardId when enteredByTransform is true (e.g. #67 -> #71). */
  transformedFromCardId?: number;
  /** Event-based transformation condition flag (e.g. #65 ally died in combat, #66 voluntary move). */
  transformConditionFulfilled?: boolean;
  /** #70 Grifo das Correntes: prevents voluntary Move until end of turn. */
  cannotVoluntaryMoveThisTurn?: boolean;
  /** #80 Corcel de Luar / #123 Aranha de Orvalho: immune to enemy Move until next Action phase of this player. */
  moveProtectedUntilNextActionOf?: PlayerId | null;
  /** #118 Sino de Retorno: restore 1 PV if this monster leaves play by destruction/sacrifice this turn. */
  healOnLeaveFieldThisTurn?: boolean;
}

export interface FieldSpell extends CardInstance {
  column: ColumnIndex;
  /** Once-per-turn tracking for permanent spells such as #111 Poço de Ecos. */
  usedOncePerTurn?: boolean;
}

export interface PlayerState {
  id: PlayerId;
  name: string;
  deckName: string;
  pv: number;
  deck: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  monsters: [FieldMonster | null, FieldMonster | null, FieldMonster | null, FieldMonster | null];
  spells: [FieldSpell | null, FieldSpell | null, FieldSpell | null, FieldSpell | null];
  /** Personal turn count (1 on player's first turn, 2 on second, etc.) */
  personalTurns: number;
  normalSummonsUsed: number;
  maxNormalSummons: number;
  bonusActionUsed: boolean;
  movedAnyMonsterThisTurn: boolean;
  /** Oferenda de Rocha #35 active flag for next Titã de Obsidiana summon this turn. */
  rockOfferingCharges: number;
  /** #65 Filhote de Vidrálida transformation limit (once per match). */
  usedVidralidaTransformInMatch?: boolean;
  /** #75 Chamado da Forma limit (once per turn). */
  usedChamadoDaFormaThisTurn?: boolean;
  /** #89 Assobio de Reunião limit (once per turn). */
  usedAssobioReuniaoThisTurn?: boolean;
  /** #114 Texugo de Alforje recovery limit (once per turn). */
  usedTexugoRecoveryThisTurn?: boolean;
  /** #78 Mestre dos Laços entrance trigger limit (once per turn). */
  usedMestreDosLacosThisTurn?: boolean;
  /** #103 Bosque de Raízes Cruzadas stage 3 first Seiva attacker bonus used this turn. */
  seivaFirstAttackBuffUsedThisTurn?: boolean;
  /** #100 Coração da Floresta boosted columns until end of turn. */
  seivaBoostedColumnsThisTurn?: ColumnIndex[];
  /** Columns where an allied Companhia do Elo monster left play by destruction/sacrifice this turn (#89). */
  companhiaLeftColsThisTurn?: ColumnIndex[];
}

export type PendingEventType =
  | 'attack_declared'
  | 'effect_move'
  | 'hero_summon_initiated'
  | 'apply_negative_mod'
  | 'effect_destroy_monster';

export interface ResponseStackEntry {
  instance: CardInstance;
  responderId: PlayerId;
  chosenTargetCol?: ColumnIndex;
  chosenSwapCol?: ColumnIndex;
  chosenDestCol?: ColumnIndex;
}

export interface PendingEvent {
  eventId: string;
  type: PendingEventType;
  initiatorId: PlayerId;
  // Context fields depending on event type
  attackColumn?: ColumnIndex;
  attackerInstanceId?: string;
  defenderInstanceId?: string | null;
  // Move event fields
  moveTargetPlayer?: PlayerId;
  moveTargetInstanceId?: string;
  moveFromCol?: ColumnIndex;
  moveToCol?: ColumnIndex;
  moveCancelled?: boolean;
  moveReplacedBySwap?: boolean;
  // Hero summon event fields
  summonedInstanceId?: string;
  summonedCardId?: number;
  summonedCol?: ColumnIndex;
  summonedPlayer?: PlayerId;
  // Negative mod event fields
  modTargetPlayer?: PlayerId;
  modTargetInstanceId?: string;
  modSourceInstanceId?: string;
  modSourceCardId?: number;
  modValue?: number;
  modDuration?: AtkModifierDuration;
  modScope?: AtkModifierScope;
  modCurrentCombatOnly?: boolean;
  modLabel?: string;
  modCancelled?: boolean;
  /** Extra damage reduction applied during this attack (e.g. Instinto de Sobrevivência #61). */
  emptyColumnDamageReduction?: number;
  /** Continuation payload for multi-target spells like Tremor de Terra #33 */
  remainingModTargets?: Array<{ player: PlayerId; instanceId: string }>;
  /** True if this was a normal summon continuation needing entrance trigger */
  afterSummonContinuation?: boolean;
  // Effect destroy monster event fields (#63 Quebra-Rocha vs #91 Chamado de Volta)
  destroyTargetPlayer?: PlayerId;
  destroyTargetInstanceId?: string;
  destroyTargetCol?: ColumnIndex;
  destroySourceCardId?: number;
  destroyReason?: string;
  destroyReplacedByReturn?: boolean;
}

export interface ResponseWindowState {
  kind: 'response_window';
  event: PendingEvent;
  /** Who currently has priority to activate a Response or Pass */
  priorityPlayer: PlayerId;
  consecutivePasses: number;
  stack: ResponseStackEntry[];
  /** Card IDs already activated in response to this specific event (max 1 per name per event, GDD §8.2) */
  usedCardIds: number[];
}

export interface ChoiceOption {
  id: string;
  label: string;
  description?: string;
  cardId?: number;
  instanceId?: string;
  player?: PlayerId;
  col?: ColumnIndex;
  secondaryCol?: ColumnIndex;
  zone?: 'monster' | 'spell' | 'equipment' | 'deck' | 'hand';
  /** For Coruja Vigia ordering */
  order?: string[];
}

export interface ChoicePromptState {
  kind: 'choice';
  promptId: string;
  player: PlayerId;
  sourceCardId: number;
  title: string;
  subtitle: string;
  optional: boolean;
  options: ChoiceOption[];
  /** Internal tag telling the engine how to resolve the selected option */
  effectKey:
    | 'colosso_equip'
    | 'mestre_search'
    | 'aprendiz_damage'
    | 'cao_move_target'
    | 'cao_move_dest'
    | 'rastreador_move_dest'
    | 'arauto_destroy_perm'
    | 'tita_opponent_summon_card'
    | 'tita_opponent_summon_col'
    | 'devorador_destroy_perm'
    | 'arauto_sismico_swap'
    | 'vibora_debuff'
    | 'coruja_order'
    | 'falcao_column'
    | 'passo_fuligem_dest'
    | 'juramento_swap'
    | 'esquiva_swap'
    // Expansão 126 choice keys
    | 'transform_choice'
    | 'remove_neg_mod'
    | 'grifo_correntes_lock'
    | 'quimera_debuff_1'
    | 'quimera_debuff_2'
    | 'quimera_swap'
    | 'deck_peek_pick'
    | 'scry_top_one'
    | 'gralha_order'
    | 'mestre_lacos_choice'
    | 'domadora_buff'
    | 'move_protect_ally'
    | 'cao_rastro_take'
    | 'grifo_carga_swap'
    | 'salamandra_return_eq'
    | 'raposa_sela_move'
    | 'patio_buff'
    | 'asobio_summon_card'
    | 'estabulo_summon'
    | 'texugo_recover'
    | 'cavalo_bruma_swap'
    | 'combat_death_buff'
    | 'tree_growth_pick'
    | 'dama_lua_debuff'
    | 'coracao_column'
    // Expansão Final 150 choice keys
    | 'arqueiro_desperta_debuff'
    | 'batedor_caravana_swap'
    | 'recover_ferruneos_equip';
  context?: Record<string, unknown>;
}

export type PendingPrompt = ResponseWindowState | ChoicePromptState | null;

export type VisualEventType =
  | 'monster-summoned'
  | 'hero-summoned'
  | 'spell-activated'
  | 'response-activated'
  | 'attack-declared'
  | 'impact'
  | 'monster-destroyed'
  | 'combat-tie'
  | 'monster-sacrificed'
  | 'monster-moved'
  | 'monsters-swapped'
  | 'equipment-attached'
  | 'permanent-destroyed'
  | 'atk-changed'
  | 'pv-changed'
  | 'card-drawn'
  | 'card-discarded'
  | 'counter-added'
  | 'monster-transformed'
  | 'card-returned'
  | 'deck-shuffled';

export interface VisualEvent {
  eventId: string;
  eventType: VisualEventType;
  cardId: number;
  cardCategory: CardCategory;
  rarity: Rarity;
  archetype: Archetype;
  source?: ZoneRef;
  target?: ZoneRef;
  secondaryTarget?: ZoneRef;
  value?: number;
  result: string;
  responseVisual?: ResponseOutcomeVisual;
  heroAnimation?: HeroAnimationId;
  simultaneousGroup?: string;
  timestamp: number;
}

export interface LogEntry {
  id: string;
  turn: number;
  phase: TurnPhase;
  text: string;
  tone: 'neutral' | 'summon' | 'spell' | 'response' | 'combat' | 'damage' | 'heal' | 'system';
  cardId?: number;
}

export interface GameState {
  seed: number;
  rngState: number;
  nextId: number;
  turnNumber: number;
  firstPlayer: PlayerId;
  activePlayer: PlayerId;
  phase: TurnPhase;
  /** Current column window index (0..3) during Combat phase */
  combatColumn: ColumnIndex;
  /** Whether the active column combat window is awaiting decision */
  combatAwaitingDecision: boolean;
  players: Record<PlayerId, PlayerState>;
  pending: PendingPrompt;
  /** Deferred prompts queued to fire in order once current prompt completes */
  promptQueue: ChoicePromptState[];
  /** Deferred continuation after response window finishes */
  combatResumeAfterPending: boolean;
  endPhaseAfterPending: boolean;
  outcome: MatchOutcome;
  outcomeReason: string | null;
  /** Match end stats snapshot */
  forfeitedBy: PlayerId | null;
  monstersDestroyed: Record<PlayerId, number>;
  damageDealt: Record<PlayerId, number>;
  spellsPlayed: Record<PlayerId, number>;
  responsesPlayed: Record<PlayerId, number>;
  log: LogEntry[];
  /** Emitted visual events since start of match (UI tracks last processed index) */
  visualEvents: VisualEvent[];
  /** Cycle guard counter reset per top-level player action */
  eventBudget: number;
  /** Optional state-scoped experimental overrides used strictly by the Balance Lab (undefined in normal matches). */
  experimentOverrides?: import('../balance/experimentRegistry').ExperimentOverrides;
}

export interface SpellTargetPayload {
  col?: ColumnIndex;
  targetPlayer?: PlayerId;
  targetInstanceId?: string;
  destCol?: ColumnIndex;
  secondCol?: ColumnIndex;
  equipmentInstanceId?: string;
  targetZone?: 'spell' | 'equipment';
}

export type GameAction =
  | { type: 'NORMAL_SUMMON'; player: PlayerId; handInstanceId: string; col: ColumnIndex }
  | { type: 'VOLUNTARY_MOVE'; player: PlayerId; fromCol: ColumnIndex; toCol: ColumnIndex }
  | { type: 'VOLUNTARY_SACRIFICE'; player: PlayerId; col: ColumnIndex }
  | { type: 'ACTIVATE_SPELL'; player: PlayerId; handInstanceId: string; target?: SpellTargetPayload }
  | { type: 'USE_MONSTER_ABILITY'; player: PlayerId; col: ColumnIndex; targetCol: ColumnIndex }
  | { type: 'ENTER_COMBAT'; player: PlayerId }
  | { type: 'DECLARE_ATTACK'; player: PlayerId; col: ColumnIndex }
  | { type: 'SKIP_ATTACK'; player: PlayerId; col: ColumnIndex }
  | { type: 'END_COMBAT'; player: PlayerId }
  | { type: 'END_TURN'; player: PlayerId }
  | {
      type: 'ACTIVATE_RESPONSE';
      player: PlayerId;
      handInstanceId: string;
      chosenDestCol?: ColumnIndex;
      chosenSwapCol?: ColumnIndex;
    }
  | { type: 'PASS_RESPONSE'; player: PlayerId }
  | { type: 'RESOLVE_CHOICE'; player: PlayerId; optionId: string | null }
  | { type: 'FORFEIT'; player: PlayerId };

export interface ActionValidation {
  valid: boolean;
  reason?: string;
}
