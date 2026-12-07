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
  miriades:
    'Miriades faction aesthetic: deep plum twilight #51405F, mother-of-pearl moonlight #D2C4D9, violet-charcoal shadows #292630, biological dark fantasy with natural fur, feathers, scales, horns, and repeating species markings.',
  companhia:
    'Companhia do Elo faction aesthetic: deep petrol-teal #365B59, worn saddle-amber leather #C99B59, dark leather shadows #302B2B, grounded dark-fantasy travel gear, knots, brass rings, straps, trails, and mutual creature companionship.',
  seiva:
    'Circulo da Seiva faction aesthetic: deep primeval forest green #31533D, muted petal-rose blossoms #C78BA7, warm golden pollen light #D9C98F, dark bark shadows #26372D, solemn botanical dark fantasy.',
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
  // Miríades (#64–#77)
  64: 'Small curious mythical quadruped resting in a high rocky cliff nest above drifting clouds, thick stormy fur, large expressive ears, subtle natural blue-violet luminous markings along cheeks and shoulders, charming yet biological dark fantasy (not a cartoon mascot).',
  65: 'Small mythical otter-or-lizard-like creature with rounded silhouette, translucent glass-like dorsal plates catching faint iridescent light, expressive eyes, natural organic facets (not sci-fi crystal).',
  66: 'Small mythical lilac-grey plumed bird with short crest and sturdy talons perched on a leaning mossy branch overlooking a deep mist-filled mountain valley.',
  67: 'Young solitary feline-bodied mythical creature with small folded wings and two subtle natural patterns of scales and feathers; looks like one coherent juvenile species rather than a patchwork collage.',
  68: 'Colossal adult storm-quadruped repeating the exact ear shape and blue-violet luminous markings of the small cub, thick windswept mane laced with drifting storm clouds and subtle natural static arcs.',
  69: 'Muscular elongated adult mythical lizard-otter repeating the exact patterns of its juvenile form, larger segmented translucent glass-like plates glowing dimly from within, calm alert eyes.',
  70: 'Adult broad-winged griffin sweeping low through mountain wind currents, lilac-grey plumage and sharp talons, preserving the short crest and feather pattern of the small cloud-bird.',
  71: 'Majestic single-headed coherent mythical chimera perched on weathered dark basalt crags, muscular feline body with broad wings, natural overlapping scale plates, repeating pearlescent biological markings (explicitly ONE head, not three-headed).',
  72: 'Small intelligent long-plumed creature with slender snout and natural seed adornments perched on a stone outcrop calling across distant misty cliffs and treetops.',
  73: 'Sturdy mythical guardian creature with natural carapace, mossy mane, and short curved horns standing watch before a sheltered cliffside burrow.',
  74: 'Network of natural hidden burrows beneath twisted roots and layered crags, several discreet entrances, varied tracks of many species, soft twilight mist filtering through.',
  75: 'Ribbons of pale pearlescent light-trails weaving through a dark forest connecting tiny crouching silhouettes to vast looming adult shadows among the trees.',
  76: 'Instant reaction scene: two creatures of distinct mythical species gracefully swapping places among rocks and foliage as a predator shadow strikes the empty gap.',
  77: 'Instant reaction scene: a single continuous painterly motion of a small silhouette surging rapidly into an adult beast with bursting fur, feathers, and organic mist (no comic panels).',
  // Companhia do Elo (#78–#91)
  78: 'Weathered calm beast-handler standing on a misty wilderness trail at dusk in worn travel leather and deep petrol-teal cloak, brass rings, straps, bone whistle, rolled maps, subtle calm presence of a pack-beast and owl carving nearby (no kingly pose).',
  79: 'Focused wilderness tracker woman in short hooded cloak with bone whistle and rolled trail maps at her belt walking alongside a laden pack-creature along a curving stone road.',
  80: 'Fantastical dark-coated equine mount stepping silently through low silvery mist on a moonlit stone road, pearlescent sheen in flowing mane, light leather and brass travel harness with tiny bell (no heavy plate armor).',
  81: 'Small grey-plumed courier owl with keen amber eyes perched on a weathered waypost, tiny leather message pouch strapped cleanly across its chest.',
  82: 'Fantastical tracking hound with long alert ears, slender muzzle, and faint luminous trail-dust clinging to its paws sniffing a stony mountain path.',
  83: 'Compact armored wilderness boar with thick natural dorsal plates, curved tusks, and reinforced worn leather harness braced defensively across a narrow path.',
  84: 'Noble utilitarian transport griffin with strong wings, expedition saddle harness, and securely strapped leather cargo pouches gliding low over rugged terrain.',
  85: 'Small reddish-scaled salamander radiating gentle ember warmth curled beside a worn leather saddle and travel repair tools in dim twilight camp light.',
  86: 'Small swift fox with broad plumed tail wearing light decorative leather straps and a tiny pouch darting cleanly between ancient flagstones.',
  87: 'Enormous thick-furred pack bear fitted with balanced wooden cargo frame and worn leather saddlebags, serene calm eyes showing quiet immense strength.',
  88: 'Atmospheric wilderness rest courtyard with empty wooden hitching posts, hanging leather saddles, stone water troughs, warm hearth glow, and varied animal tracks in damp earth.',
  89: 'Carved wooden travel whistle resting atop a weathered trail map on dark timber, faint drifting sound ripples carrying across a shadowy mountain landscape.',
  90: 'Instant reaction scene: a sturdy pack-creature stepping cleanly across a descending blow to shield a startled traveler on a misty road, dynamic and legible with zero gore.',
  91: 'Instant reaction scene: a cloaked traveler gesturing warmly as a loyal mythical companion leaps safely back away from crumbling debris toward the outstretched hand.',
  // Círculo da Seiva (#92–#105)
  92: 'Delicate dark-fantasy fairy partially emerging from a translucent flower bud heavy with dew drops, wings still folded tightly, serene unchildlike botanical beauty.',
  93: 'Small pale blue-lilac fairy sheltered inside a closed nocturnal blossom nestled among ancient roots, subtle silver markings echoing crescent moon phases.',
  94: 'Vigilant winged botanical warden draped in a mantle of dried petals holding a woven vessel of pale golden pollen, translucent veined wings in moody woodland shadows.',
  95: 'Small root-limbed woodland spirit carrying a woven pouch of ancient seeds, kneeling over cracked barren earth where a single vivid green shoot breaks upward.',
  96: 'Low broad living mossy guardian creature draped in damp moss, ferns, and pale bark with a subtle quiet visage nestled between roots and dark forest stones.',
  97: 'Mid-sized young arboreal ent guardian with fresh ridged bark, sturdy anchoring roots, and pale green shoots budding from its shoulders.',
  98: 'Adult bloomed dew-fairy matching the exact markings of its bud form, wide translucent petal wings fully unfurled, luminous dew droplets suspended in soft forest light.',
  99: 'Adult lunar blossom fairy matching its bud form, layered nocturnal petals, moon-leaf wings, cool silvery luminescence drifting through ancient shadowed boughs.',
  100: 'Monumental ancient living tree entity whose gnarled trunk twists into a solemn gigantic wooden heart, sprawling mossy roots, muted petal-rose blossoms and golden pollen drifting in bark fissures (no cartoon face).',
  101: 'Protective pale-wood forest guardian wearing a layered cloak of autumn-green leaves and a heavy satchel overflowing with glowing ancient seeds.',
  102: 'Sturdy young mystical sapling sprouting from a giant cracked ancient seed in dark mossy loam, exposed curling roots and subtle warm golden growth ring at the collar.',
  103: 'Ancient gnarled tree with sprawling exposed roots threading through two weathered stone ruins and bridging across wide dark soil lanes like living veins.',
  104: 'Instant reaction scene: huge resilient veined petals lined with subtle thorns folding swiftly around a sheltered woodland creature to block an incoming impact.',
  105: 'Instant reaction scene: massive gnarled forest root erupting from dark earth to grip and anchor a boulder firm amid howling storm winds, faint green fissure light.',
  // Parcela independente de Miríades (#106–#112)
  106: 'Clever weathered silver-feathered crow with dark beak perched beside a twig nest holding tiny found brass trinkets and dull glass shards in cold mist.',
  107: 'Small fantastical stone-plated armadillo with short snout and alert eyes emerging from a shadowy subterranean stone gallery amid drifting dust.',
  108: 'Slender mythical stag with frosted-glass antlers and pearlescent silver-grey coat reflecting faint misty forest silhouettes along its flanks.',
  109: 'Dark-scaled amphibious marsh wyrm crowned with reed-like dorsal crests and pale eyes slipping silently above still misty swamp water.',
  110: 'Weathered sturdy multi-species nest suspended tightly between high rocky crags and intertwined roots, woven from pale resilient natural fibers.',
  111: 'Smooth circular natural stone well filled with dark still water reflecting both a small crouching silhouette and a vast towering shadow above.',
  112: 'Close-up relic illustration of shed iridescent natural scales and pale organic dust resting on dark wet slate under soft lateral lantern light.',
  // Parcela independente da Companhia do Elo (#113–#119)
  113: 'Elegant wild unharnessed horse with blue-grey coat and misty trailing mane standing silently on a fog-draped dark road, no saddle or rider.',
  114: 'Small stout badger fitted with asymmetric stitched leather saddlebags packed with tiny brass tools, corked vials, and rolled map scraps.',
  115: 'Weathered grey trail wolf with pale paw markings pacing attentively along a narrow mossy footpath between tall ancient pines and boulders.',
  116: 'Long-winged slate-grey messenger falcon banking over misty ruined stone towers, small waterproof leather mail pouch tucked beneath its wing.',
  117: 'Close-up relic illustration of a handcrafted dark leather saddle adorned with tarnished silver buckles and pearlescent stitching resting on weathered timber.',
  118: 'Small antique weathered bronze travel bell hanging from a worn leather strap tied with a faded cloth ribbon against shadowed stone.',
  119: 'Open-arched stone travelers shelter carved smoothly into a mossy hillside, wide doorway showing hoofprints and timber tie-rails, no cages or bars.',
  // Parcela independente do Círculo da Seiva (#120–#126)
  120: 'Small wild woodland fawn whose budding antlers are draped softly with living green moss, tiny leaves, and pale lichens inside a shadowy glade.',
  121: 'Delicate luminous twig-bodied forest firefly with tiny root-like legs hovering closely beside exposed damp tree roots in deep twilight.',
  122: 'Sturdy botanical lily guardian with thick rigid outer petals and discrete dark thorns rising from mossy forest stone, solemn dark fantasy (not cartoonish).',
  123: 'Delicate long-legged fantastical woodland spider perched amidst nearly invisible silk threads strung with glistening pale dew droplets between dark ferns.',
  124: 'Damp shadowy forest clearing ringed with ancient mushrooms and low moss, pale drifting spores suspended cleanly in a thin diagonal shaft of light.',
  125: 'Quiet natural spring welling gently beneath ancient twisted roots, subtle muted golden sheen across dark water surrounded by damp velvet moss.',
  126: 'Small suspended drift of pale golden organic pollen catching soft lateral twilight rays above a broad dark veined woodland leaf.',
  // Expansão Final dos Seis Arquétipos — Arqueiros, Magias e Respostas (#127–#150)
  127: 'Lean Ferruneos foundry scout wearing a riveted copper visor hood, holding a compact heavy steel-limbed crossbow loaded with a glowing bronze bolt amid drifting furnace smoke and iron trusses.',
  128: 'Stoic armored Ferruneos wall-archer braced behind crimson-heated iron battlements, towering reinforced shield-pauldron beside a notched heavy steel bow aimed downward through golden sparks.',
  129: 'Hooded Vigilia archer crouched atop blackened cinders inside a dead ash-ruin, drawing a scarred dark-wood bow strung with a dimly smoldering ember-tipped arrow under grey twilight fog.',
  130: 'Resolute veteran Vigilia sentinel standing firm beside a dying iron watch-fire, releasing a bright amber-feathered arrow straight through billowing soot plumes.',
  131: 'Ancient Orun stone-clad scout kneeling atop a moss-streaked obsidian ridge, holding a carved basalt composite bow inlaid with faint mineral-teal aiming runes while gazing across deep chasm mist.',
  132: 'Still hooded Orun archer wedged inside a narrow volcanic fissure beside a towering rune-pillar, bracing a heavy angular mineral-teal bow ready to defend the pass.',
  133: 'Agile slender Miriades avian-masked archer perched lightly on a wind-swept crag, cloak lined with lilac-grey drifting feathers and a curved bone-and-horn bow, eyes sharp beneath twilight clouds.',
  134: 'Evolved majestic Miriades hunter-archer mid-landing among misty boulders, broad plumed mantle and repeating pearlescent biological markings, drawing a luminous pale-horn bow charged with swirling dusk feathers.',
  135: 'Alert Companhia trail-archer riding low along a misty stone highway, worn petrol-teal cloak, brass belt rings, leather quiver strapped beside a rolled caravan map, curved travel bow held steady.',
  136: 'Weathered veteran Companhia road-warden archer standing before a weathered milestone at dusk, patched saddle-amber leather coat, bow drawn diagonally to shelter a retreating caravan lantern behind.',
  137: 'Quiet young Seiva woodland archer dressed in woven green bark and muted rose-petal hood, drawing a living curved sapling bow crowned with a single tender sprouting bud beside mossy roots.',
  138: 'Tall solemn Seiva canopy-guardian archer stationed high between massive flowering gnarled boughs, ridged dark-wood bow strung with pale golden silk, soft pollen drifting through shadowed foliage.',
  139: 'Close-up forge recovery scene: gloved soot-stained hands lifting a scarred crimson-edged blade and riveted breastplate from an ash-filled slag heap as warm golden sparks rekindle the metal.',
  140: 'Close-up atmospheric scene: cupped scarred hands hovering over the last surviving orange ember nestled in cold grey ashes inside a cracked iron brazier, soft rising warmth illuminating dark cloth.',
  141: 'Two translucent mineral-teal rune shards hovering above a deep obsidian chasm fissure, one rising cleanly toward the pale cave light while the other drifts quietly into dark shadow below.',
  142: 'Swirling stream of translucent dusk feathers, scales, and organic mist curling dynamically around a crouched small mythical beast, sharpening its claws and posture for an imminent leap.',
  143: 'Carved brass-bound caravan horn resting beside a worn trail lantern and feathered arrow on a stone waypost, warm golden sound waves rippling faintly across a foggy forest road.',
  144: 'Bright golden-rose sap pulse traveling swiftly along thick glowing mossy roots from an ancient notched tree trunk into the waiting feet of a woodland guardian nearby.',
  145: 'Instant reaction scene: interlocking forged copper rivet-locks snapping shut over heavy armor seams, shrugging off creeping corrosive dark smoke with crisp golden forge sparks.',
  146: 'Instant reaction scene: sudden swirling column of dense grey ash erupting from an iron funeral pyre to cushion and blunt a descending heavy blade right beside a braced sentinel.',
  147: 'Instant reaction scene: evolved pearlescent mythical creature flaring wide feathered wings in a sharp defensive reflex, turning aside a fierce incoming strike amid bursts of twilight mist.',
  148: 'Instant reaction scene: solitary hooded caravan archer twisting sharply with braced bow and heavy leather cloak between empty fog-draped stone columns to deflect an ambush blow.',
  149: 'Instant reaction scene: thick ancient furrowed bark laced with muted rose blossoms surging rapidly across a woodland creature to shatter a creeping dark-violet curse mist.',
  150: 'Instant reaction scene: sudden angular wedge of interlocking dark basalt plates erupting upward before a smaller Orun guardian, mineral-teal runes flaring softly as it braces an attack.',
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
