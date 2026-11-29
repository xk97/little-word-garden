# Little Word Garden

Little Word Garden is a calm, offline word game for children. It offers
encouraging, untimed practice with four activities:

- **Connect letters** - make words from a shared set of letters.
- **Missing letters** - complete words with hidden letters.
- **Word search** - find words across or down in a letter grid.
- **Word ladder** - change one letter at a time to reach a goal word.

Progress, learned words, correct attempts, and hints are saved in the browser's
local storage. No personal information is collected and progress does not sync
between devices.

## Run the game

No installation or web server is required:

1. Open `index.html` in a modern web browser.
2. Choose an activity.
3. Use the on-screen controls or your keyboard to play.

The included word bank contains more than 1,200 words with 3-7 letters. It is
not a complete dictionary, so some otherwise valid words may not be accepted.

## Run tests

From the project directory, run:

```text
node --test app.test.js
```

## Project files

- `index.html` - game layout and accessible controls
- `styles.css` - visual design and responsive styling
- `app.js` - game state, interaction, progress, and storage logic
- `extra-games.js` - word search and word ladder activities
- `words.js` - word bank
- `app.test.js` - automated game-logic tests

## Copyright

Copyright (c) 2026 xk97. All rights reserved.
