import { ARCHETYPE_META, CardDefinition, CARDS } from './cards';

const STYLE_PREFIX =
  'Dark fantasy collectible card art illustration, painterly oil and ink brushwork inspired by high-craft tactical card games, rich matte ancient material textures, dramatic chiaroscuro lighting, clear strong silhouette, no card border, no frame, no text, no letters, no watermark, no neon.';

const ARCHETYPE_DIRECTIVE: Record<CardDefinition['archetype'], string> = {
  ferruneos:
    'Ferruneos faction aesthetic: darkened forged steel #303A40, oxidized riveted copper #A85E32, warm golden forge glow #F2B45B, angular industrial fantasy metalwork, coal smoke.',
  vigilia:
    'Vigilia de Vespera faction aesthetic: charcoal ash sky #494047, scarred burnt crimson #9E3D2E, warm ember amber #E58A43, drifting soot, weathered survivalist ruins, curled smoke.',
  orun:
    'Despertos de Orun faction aesthetic: fractured volcanic obsidian #202A31, weathered ancient monolith stone #50565A, subtle glowing mineral teal runes #81A7A0, mossy primordial roots.',
  independent:
    'Independent unaligned aesthetic: natural ancient silver #AEB6B7, pale lantern light #D6C9A7, dark slate shadows #3D4148, no faction crest or uniform, raw wild dark fantasy mood.',
};

const INDIVIDUAL_SUBJECTS: Record<number, string> = {
  1: 'Monumental ancient forged-steel and riveted copper sentinel automaton towering inside a subterranean foundry, anvil pauldrons, glowing golden core pulsing through chest seams, warhammer resting beside a massive anvil.',
  2: 'Broad-shouldered master blacksmith engineer in heavy oxidized-copper apron hammering a white-hot celestial shard over a runed forge anvil, glowing embers rising into vaulted iron arches.',
  3: 'Armored foundry warrior swinging an oversized jagged hammer still dripping molten slag and golden sparks inside a dark smelting pit.',
  4: 'Immovable tower-shield iron guardian standing planted before a bolted vault door, heavy geometric copper plates locked into stone floor grooves, calm amber slit visor.',
  5: 'Determined young dark-fantasy forge apprentice holding heavy tongs with a glowing bronze ingot, soot-smudged leather hood, reflected warm firelight on face.',
  6: 'Stocky masked foundry worker carrying a pressurized copper crucible overflowing with liquid gold metal across iron catwalks.',
  7: 'Close-up relic illustration of a forged steel broadsword with a glowing crimson-copper heated edge resting on dark anvil stone, tiny sparks curling upward.',
  8: 'Heavy laminated dark steel breastplate newly tempered with golden brass rivets and subtle heat-blued sheen, displayed over glowing charcoal coals.',
  9: 'Tall row of ancient subterranean blast furnaces linked by riveted copper conduits venting controlled beams of golden forge heat along a battle trench.',
  10: 'Shadowy mechanical saboteur using precision iron calipers and pry-bars to dismantle a glowing enemy bronze gear-mechanism, metal shards snapping apart.',
  11: 'Artisan kneeling beside cracked steel armor on a battlefield, welding a glowing golden seam with a compact copper bellows torch amid soft sparks.',
  12: 'Close-up of a once-mighty enchanted blade suddenly fracturing along dark brittle heat-stress lines, golden spark energy draining out like smoke.',
  13: 'Translucent ghostly hooded figure woven from swirling grey ash and rising amber embers hovering above an empty burned wasteland.',
  14: 'Solemn resolute veteran survivor leader standing amid charred ruins, tattered charcoal hooded mantle over scarred burnt-red lamellar armor, gripping a tall wrought-iron brazier standard leaking amber embers.',
  15: 'Lean feral ash-grey hound emerging from thick soot fog, glowing amber eyes and singed ribs trailing hot cinders across scorched flagstones.',
  16: 'Hooded ash-mage crouching near a smoking ground fissure, channeling controlled ribbons of amber flame between scarred wrapped hands.',
  17: 'Agile dark-fantasy scout masked with cinder-cloth leaping silently across blackened roof beams, short curved blades catching dim firelight.',
  18: 'Stoic cloaked lookout standing alone atop a crumbling ash-covered watchtower, iron spear planted upright against stormy crimson-grey clouds.',
  19: 'Violent sweeping arc of hot grey ash and glowing cinders blasting across a ruined stone corridor, pushing debris sideways.',
  20: 'Sharp concentrated lance of amber-red spark energy erupting from a clenched sigil ring and piercing darkness with curved ember trails.',
  21: 'Dense billowing veil of dark volcanic smoke with subtle choking crimson undertones rolling low across a shadowy battle lane.',
  22: 'Ancient wrought-iron ritual funeral pyre built of blackened timber and stone, three dim ember sigils smoldering slowly beneath rising grey ash plumes.',
  23: 'Two crossing spiral ribbons of wind and glowing golden-red embers weaving cleanly through broken pillars without burning the stone.',
  24: 'Dramatic dark gust snuffing out a towering row of burning braziers and enchanted relics along a stone corridor, leaving silent grey smoke.',
  25: 'Colossal primordial ancient guardian awakening from fractured black volcanic obsidian and moss-draped monolith stone in deep cavern ruins, geometric mineral-teal runes pulsing along chest fissures, ancient roots on shoulders.',
  26: 'Massive hunched carved-basalt giant bearing a colossal weathered rune-pillar across its back, pale teal glyphs etched into mossy shoulders.',
  27: 'Bestial subterranean stone-carapace predator with gaping jagged obsidian jaws crushing a glowing ruined obelisk amid falling rock dust.',
  28: 'Tall angular monolith sentinel half-rooted into an ancient stone altar, holding twin slab shields while faint mineral-teal barrier seams spread outward.',
  29: 'Armored stone-delver warrior driving a chisel-headed basalt mattock into glowing mineral veins beneath a colossal cavern arch.',
  30: 'Wide tiered fortress-golem shaped from hexagonal dark basalt columns interlocked tightly, radiating steady muted mineral-teal aura against wind.',
  31: 'Charging heavy Orun warrior wielding a twin-headed obsidian battering maul shattering a tall ancient stone column on impact.',
  32: 'Roled ancient geomancer striking a hollow obsidian staff onto cracked paving stones, concentric mineral-teal fault rings shifting flagstones smoothly.',
  33: 'Deep jagged polygonal fissures splitting across a dark stone floor, pebbles levitating slightly above muted teal dust mist.',
  34: 'Curved towering wall of interlocking hexagonal basalt slabs inlaid with protective mineral-teal runes bracing against an unseen heavy blow.',
  35: 'Solemn dark ritual altar bearing a carved obsidian heart-stone resting among moss and glowing mineral offerings inside a silent cave.',
  36: 'Sudden angular crack splitting vertically through a glowing enchanted aura, isolating its bright shards in jagged dark obsidian shadows.',
  37: 'Large weathered black carrion raven perched atop bleached ancient bone fragments and rusted iron links beneath pale fog.',
  38: 'Muscular silver-furred wild wolf prowling tightly beside two towering weathered stone boundary pillars under cold pale moonlight.',
  39: 'Towering primordial bear with mossy grey crag-like stone plates fused across its back and shoulders, roaring faintly in dark mountain mist.',
  40: 'Coiled angular dark-scale viper emerging from a narrow rock crevice, faint olive-moss venom glistening along narrow curved fangs.',
  41: 'Silent wide-eyed pale-plumed owl perched on an ancient stone lantern above scrolling star-etched mist, luminous ivory eyes piercing darkness.',
  42: 'Heavy tusked iron-bristled wild boar lowering its scarred head mid-charge across cracked dry dirt, pale dust kicking behind hooves.',
  43: 'Sharp-winged dark slate falcon banking swiftly high above fog-shrouded column ruins, golden-grey gaze scanning the field below.',
  44: 'Stout scarred burrowing boar unearthing an ancient silver-bound relic box from dark tangled forest roots and loam.',
  45: 'Ancient domed giant tortoise clad in thick layered grey-green stone-plated shell scarred by old blades, hunkered low on wet rock.',
  46: 'Sleek silver-and-russet fox darting swiftly sideways between twin mossy monoliths, leaving a delicate curving trail of autumn mist.',
  47: 'Massive scarred dark bull with sweeping ivory-iron horns trampling low thorn-scrub on an overcast highland ridge.',
  48: 'Long undulating soot-scaled serpent gliding smoothly over an empty desolate ash plain, pale lantern moon reflecting off dorsal scales.',
  49: 'Precarious stretch of fractured tilting slate slabs hanging over a misty abyss, loose gravel trickling downward.',
  50: 'Concealed sunken trench bristling with blackened sharpened bone and iron-shod wooden stakes veiled by low grey ground fog.',
  51: 'Tight circle of gleaming pale predator eyes and shadowy wolf silhouettes emerging together from deep silver-lit pine mist.',
  52: 'Forked weathered stone footpath curving sharply through dark fog between ancient carved waystones lit by a pale lantern.',
  53: 'Pale silver geometric threads of a spell gently unraveling into quiet floating dust motes above an open empty gauntlet.',
  54: 'Weary unaligned dark-fantasy hunter resting briefly beside a pale mossy spring under mist-veiled pines, warm breath visible in cool air.',
  55: 'Instant reaction scene: heavy iron anchor clamps snapping shut around a steel boot, golden forge sparks curving backward to deflect an unseen shove.',
  56: 'Instant reaction scene: massive bronze pendulum counterweight swinging down on chains to brace a parrying sword, bright golden impact sparks rebounding.',
  57: 'Instant reaction scene: looming colossal shadow startled as a sudden swirling ribbon of black soot curves around its ankles, forcing a heavy sidestep.',
  58: 'Instant reaction scene: sudden billowing curtain of glowing grey ash intercepting a descending giant blade mid-swing, dulling its heat into embers.',
  59: 'Instant reaction scene: deep dark hexagonal basalt anchor-glyph slamming downward to shatter creeping cursed smoke into harmless mineral dust.',
  60: 'Instant reaction scene: twin mineral-teal rune rings curving around two ancient stone guardians as they swap places in synchronized flashes.',
  61: 'Instant reaction scene: wild instinctive silver-bone ward curving sharply across an empty mist-filled lane to blunt an incoming strike.',
  62: 'Instant reaction scene: graceful curving silver-grey afterimage showing two silhouettes swapping lanes effortlessly right before an axe lands.',
  63: 'Cataclysmic vertical impact of a heavy weathered iron wedge splitting an enormous dark monolith cleanly in two, polygonal rock shards exploding outward.',
};

export interface CardArtPromptSpec {
  cardId: number;
  cardName: string;
  archetype: CardDefinition['archetype'];
  prompt: string;
  aspectRatio: '3:4';
  recommendedModel: 'gemini-3.1-flash-lite-image';
}

export const CARD_ART_PROMPTS: Record<number, CardArtPromptSpec> = Object.fromEntries(
  CARDS.map((card) => {
    const subject =
      INDIVIDUAL_SUBJECTS[card.id] ??
      `Dark fantasy illustration representing ${card.name} (${ARCHETYPE_META[card.archetype].label}).`;
    const prompt = `${subject} ${ARCHETYPE_DIRECTIVE[card.archetype]} ${STYLE_PREFIX}`;
    return [
      card.id,
      {
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        prompt,
        aspectRatio: '3:4',
        recommendedModel: 'gemini-3.1-flash-lite-image',
      },
    ];
  })
);
