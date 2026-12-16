import type { Theme } from './types';

// The words a blind night draws from. The app never shows this list: each night it draws five, says one
// once sleep has begun, and keeps the other four as the comparison, so a hit cannot come from knowing the
// theme. The words are things you can picture, neutral, and rare enough in a day not to turn up in a dream by
// chance. Each has its own word list, and no word is in two lists, so one report never names two of them.

const WORDS: [cue: string, words: string][] = [
  ['an accordion', 'accordion, accordions'],
  ['an acorn', 'acorn, acorns'],
  ['an anchor', 'anchor, anchors'],
  ['an astronaut', 'astronaut, astronauts, spacesuit, spacesuits'],
  ['an avocado', 'avocado, avocados'],
  ['a backpack', 'backpack, backpacks, rucksack, rucksacks'],
  ['a ballerina', 'ballerina, ballerinas, tutu, tutus'],
  ['a balloon', 'balloon, balloons'],
  ['a banana', 'banana, bananas'],
  ['a barn', 'barn, barns'],
  ['a beehive', 'beehive, beehives, honeycomb, honeycombs'],
  ['a bicycle', 'bicycle, bicycles, bike, bikes'],
  ['a butterfly', 'butterfly, butterflies'],
  ['a cactus', 'cactus, cactuses, cacti'],
  ['a camel', 'camel, camels'],
  ['a candle', 'candle, candles'],
  ['a canoe', 'canoe, canoes, kayak, kayaks'],
  ['a canyon', 'canyon, canyons'],
  ['a carousel', 'carousel, carousels, merry-go-round'],
  ['a carrot', 'carrot, carrots'],
  ['a castle', 'castle, castles'],
  ['a cello', 'cello, cellos'],
  ['a chandelier', 'chandelier, chandeliers'],
  ['a cherry', 'cherry, cherries'],
  ['a coconut', 'coconut, coconuts'],
  ['a comet', 'comet, comets'],
  ['a compass', 'compass, compasses'],
  ['a crown', 'crown, crowns'],
  ['a cupcake', 'cupcake, cupcakes'],
  ['dice', 'dice'],
  ['a dinosaur', 'dinosaur, dinosaurs'],
  ['a dolphin', 'dolphin, dolphins'],
  ['a drum', 'drum, drums'],
  ['a feather', 'feather, feathers'],
  ['a ferris wheel', 'ferris wheel, ferris wheels'],
  ['a flamingo', 'flamingo, flamingos, flamingoes'],
  ['a fountain', 'fountain, fountains'],
  ['a giraffe', 'giraffe, giraffes'],
  ['a glacier', 'glacier, glaciers'],
  ['a globe', 'globe, globes'],
  ['a goldfish', 'goldfish'],
  ['a greenhouse', 'greenhouse, greenhouses'],
  ['a hammock', 'hammock, hammocks'],
  ['a harp', 'harp, harps'],
  ['a hedgehog', 'hedgehog, hedgehogs'],
  ['a helicopter', 'helicopter, helicopters'],
  ['an hourglass', 'hourglass, hourglasses'],
  ['an iceberg', 'iceberg, icebergs'],
  ['an igloo', 'igloo, igloos'],
  ['a jellyfish', 'jellyfish'],
  ['a jigsaw', 'jigsaw, jigsaws'],
  ['a kangaroo', 'kangaroo, kangaroos'],
  ['a kettle', 'kettle, kettles'],
  ['a kite', 'kite, kites'],
  ['a koala', 'koala, koalas'],
  ['a ladder', 'ladder, ladders'],
  ['a lantern', 'lantern, lanterns'],
  ['a lemon', 'lemon, lemons'],
  ['a llama', 'llama, llamas, alpaca, alpacas'],
  ['a lobster', 'lobster, lobsters'],
  ['a lollipop', 'lollipop, lollipops'],
  ['a magnet', 'magnet, magnets'],
  ['a magnifying glass', 'magnifying glass, magnifying glasses'],
  ['a marshmallow', 'marshmallow, marshmallows'],
  ['a mermaid', 'mermaid, mermaids'],
  ['a microscope', 'microscope, microscopes'],
  ['a mushroom', 'mushroom, mushrooms, toadstool, toadstools'],
  ['a necklace', 'necklace, necklaces'],
  ['an octopus', 'octopus, octopuses, octopi, tentacle, tentacles'],
  ['an owl', 'owl, owls'],
  ['a paintbrush', 'paintbrush, paintbrushes'],
  ['a parachute', 'parachute, parachutes'],
  ['a parrot', 'parrot, parrots'],
  ['a peach', 'peach, peaches'],
  ['a peacock', 'peacock, peacocks'],
  ['a penguin', 'penguin, penguins'],
  ['a piano', 'piano, pianos'],
  ['a pineapple', 'pineapple, pineapples'],
  ['a pirate', 'pirate, pirates'],
  ['a polar bear', 'polar bear, polar bears'],
  ['popcorn', 'popcorn'],
  ['a pretzel', 'pretzel, pretzels'],
  ['a pumpkin', 'pumpkin, pumpkins'],
  ['a puppet', 'puppet, puppets, marionette, marionettes'],
  ['a pyramid', 'pyramid, pyramids'],
  ['a raft', 'raft, rafts'],
  ['a rainbow', 'rainbow, rainbows'],
  ['a rhino', 'rhino, rhinos, rhinoceros, rhinoceroses'],
  ['a robot', 'robot, robots'],
  ['a rocket', 'rocket, rockets'],
  ['a sailboat', 'sailboat, sailboats, yacht, yachts'],
  ['a saxophone', 'saxophone, saxophones, sax'],
  ['a scarecrow', 'scarecrow, scarecrows'],
  ['a seahorse', 'seahorse, seahorses'],
  ['a seashell', 'seashell, seashells'],
  ['a skateboard', 'skateboard, skateboards'],
  ['a sled', 'sled, sleds, sledge, sledges, toboggan, toboggans'],
  ['a snail', 'snail, snails'],
  ['a starfish', 'starfish'],
  ['a strawberry', 'strawberry, strawberries'],
  ['a submarine', 'submarine, submarines'],
  ['a sunflower', 'sunflower, sunflowers'],
  ['a surfboard', 'surfboard, surfboards'],
  ['a swan', 'swan, swans'],
  ['a teapot', 'teapot, teapots'],
  ['a telescope', 'telescope, telescopes'],
  ['a tent', 'tent, tents'],
  ['a tiara', 'tiara, tiaras'],
  ['a tortoise', 'tortoise, tortoises, turtle, turtles'],
  ['a tractor', 'tractor, tractors'],
  ['a trampoline', 'trampoline, trampolines'],
  ['a trombone', 'trombone, trombones'],
  ['a trophy', 'trophy, trophies'],
  ['a trumpet', 'trumpet, trumpets'],
  ['a tulip', 'tulip, tulips'],
  ['an umbrella', 'umbrella, umbrellas'],
  ['a unicorn', 'unicorn, unicorns'],
  ['a violin', 'violin, violins'],
  ['a volcano', 'volcano, volcanoes, volcanos, lava'],
  ['a waterfall', 'waterfall, waterfalls'],
  ['a watermelon', 'watermelon, watermelons'],
  ['a whale', 'whale, whales'],
  ['a wheelbarrow', 'wheelbarrow, wheelbarrows'],
  ['a windmill', 'windmill, windmills'],
  ['a wizard', 'wizard, wizards'],
  ['a xylophone', 'xylophone, xylophones'],
  ['a zebra', 'zebra, zebras']
];

const slug = (cue: string) => cue.replace(/^(a|an)\s+/i, '').replace(/\W+/g, '-');

/** The hidden words, as themes. Their ids start with "w-", so they never collide with the plan's own. */
export const POOL: Theme[] = WORDS.map(([cue, words]) => ({ id: `w-${slug(cue)}`, cue, words }));

/** How many words a blind night draws: one to say, four to compare it with. */
export const DRAWN = 5;

/**
 * Draws a blind night's words: `DRAWN` of them, none drawn on an earlier night and none sharing a word with
 * the plan's own themes. Returns the one the voice will say, and all of them in alphabetical order, so where
 * it sits in the list says nothing. `random` returns a number in [0, 1).
 */
export function drawBlind(used: ReadonlySet<string>, ownWords: readonly string[], random: () => number): { target: Theme; draw: Theme[] } {
  const own = new Set(ownWords.map((word) => word.trim().toLowerCase()).filter(Boolean));
  const fresh = POOL.filter((theme) => !used.has(theme.id) && !theme.words.split(',').some((word) => own.has(word.trim().toLowerCase())));
  // After many nights the fresh words run short; then any word may come back, rather than none.
  const candidates = fresh.length >= DRAWN ? fresh.slice() : POOL.slice();
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  const draw = candidates.slice(0, DRAWN);
  return { target: draw[0], draw: [...draw].sort((a, b) => a.id.localeCompare(b.id)) };
}
