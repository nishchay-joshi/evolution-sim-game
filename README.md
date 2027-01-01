# Evolution sim

Five species compete for food, evolve, learn and go to war. Plain JavaScript, nothing to install.

**Run it:** open `index.html` in a browser.

## The species

Each starts with one strong stat (9) and four average ones (4). All of them are adjustable.

| Species | Strong at | What the stat does |
| --- | --- | --- |
| Seekers | Food finding | Sees food and enemies from further away |
| Boulders | Health | Takes more hits |
| Elders | Lifespan | Lives longer |
| Darters | Speed | Moves faster, burns more energy |
| Fangs | Attack | Bites harder |

Every point in every stat costs energy, so maxing everything out is not free.

## Power rating

    rating = 10 x (w1 x food finding + w2 x health + w3 x lifespan + w4 x speed + w5 x attack) / (w1 + w2 + w3 + w4 + w5)

You set the weights. A higher rating gives a stronger bite (up to 1.5x), and creatures can sense whether an enemy outranks them.

## How they think

Each creature has a small neural network: 10 inputs, 8 hidden neurons, 2 outputs (turn and speed).

- **Evolution:** kids get a slightly mutated copy of their parent's stats and brain.
- **RL:** during its life a creature also learns with an online actor-critic. Reward is energy gained, minus energy burned, minus damage taken. The learning rate evolves too.
- **Kids inherit what parents learned:** off passes on the brain the parent was born with (Darwin), on passes on the trained one (Lamarck).

## Wars

Species that keep feeding in the same spot build up tension until war breaks out. You can also start one or make peace yourself. Creatures only bite during a war. Whether to chase or run is up to their brains.

## Does RL help?

`npm run compare` measures it (needs Node, takes a few minutes):

- In one lifetime with random brains, food eaten per 1,000 ticks goes from 768 to 1,322 with RL, and from 673 to 602 without (8 worlds).
- With full evolution running, the average population is 128 with or without RL, and 136 when kids inherit the learning (5 worlds). That gap is small enough to be luck.

## Code

- `js/config.js`: species, stats, the rating formula, default settings
- `js/brain.js`: neural network and learning
- `js/world.js`: food, breeding, wars, disasters
- `js/render.js`: drawing
- `js/main.js`: controls and game loop
- `tests/`: run with `npm test`
