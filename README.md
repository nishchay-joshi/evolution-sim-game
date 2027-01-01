# Evolution sim

Five species fight for food, evolve, learn and go to war. Lead one of them to victory, or watch the world in the sandbox. Plain JavaScript, nothing to install.

**Play:** https://nishchay-joshi.github.io/evolution-sim-game/

New here? Press **Tutorial** in the menu. It takes a couple of minutes, and you can replay it whenever you like.

## The game

Pick a species and a difficulty. You win if it is the last one standing and lose if it dies out. Food starts running out at tick 9,000, and at 13,000 the final war begins.

- **Points** come from births (1), kills (3), killing a champion (10), capturing a nest (15) and bringing down the Leviathan (60). Holding nests pays a little over time. Spend points on mutations or stronger stats. Rivals do the same.
- **God powers** run on energy that refills: rally, food, grab and throw, rock, lightning, plague. Keys 1 to 7 pick one, space pauses.
- **Nests** heal their owner and hatch young. Capture one during a war by outnumbering its defenders.
- **Zones:** jungles are full of food but slow, deserts are quick but empty, toxic water hurts but its food is worth double.
- **Diplomacy** has five states: war, ceasefire, neutral, peace and allies. Rivals have an opinion of you that gifts improve, and that killing, threats and broken promises ruin. They also send you offers and demands.
- **Allies** join wars, heal at each other's nests and earn points from trade. They can betray you, and you can betray them.
- **Stats** ranks every creature by kills, kids or age, with who killed it. Each species has a kill/death ratio.
- **Champions:** five kills earns a crown, more health and a harder bite.

## The species

Each starts with one strong stat (9) and four average ones (4).

| Species | Strong at | What the stat does |
| --- | --- | --- |
| Seekers | Food finding | Sees further and gets more out of each meal |
| Boulders | Health | Takes more hits |
| Elders | Lifespan | Lives longer, burns energy slower, bites harder with age |
| Darters | Speed | Moves faster, burns more energy |
| Fangs | Attack | Bites harder |

    rating = 10 x (w1 x food finding + w2 x health + w3 x lifespan + w4 x speed + w5 x attack) / (w1 + w2 + w3 + w4 + w5)

You can change the weights in the sandbox. A higher rating gives a stronger bite (up to 1.5x), and creatures can sense whether an enemy outranks them.

## How they think

Each creature has a small neural network: 11 inputs, 8 hidden neurons, 2 outputs (turn and speed).

- **Evolution:** kids get a slightly mutated copy of their parent's stats and brain.
- **RL:** during its life a creature also learns with an online actor-critic. Reward is energy gained, minus energy burned, minus damage taken. The learning rate evolves too.
- **Inherited learning:** off passes on the brain the parent was born with (Darwin), on passes on the trained one (Lamarck). Game mode has it on.

Sandbox worlds start with random brains. Game mode starts from trained ones in `js/starters.js`, made by `npm run train`.

## Does RL help?

`npm run compare` measures it (needs Node, takes a few minutes):

- In one lifetime with random brains, food eaten per 1,000 ticks goes from 876 to 1,338 with RL, and from 720 to 663 without (8 worlds).
- With full evolution running, the average population is 147 without RL, 158 with it, and 160 when kids inherit the learning (5 worlds). That gap is small enough that luck could explain it.

## Code

- `js/config.js`: species, stats, mutations, powers, default settings
- `js/brain.js`: neural network and learning
- `js/world.js`: the simulation: food, breeding, wars, nests, the Leviathan
- `js/game.js`: game mode: points, rivals, winning and losing
- `js/tutorial.js`: the steps of the tutorial
- `js/render.js`, `js/sound.js`, `js/main.js`: drawing, sound, controls
- `tests/`: run with `npm test`
