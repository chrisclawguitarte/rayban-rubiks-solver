# Ray-Ban Cube Solver

A fixed 600x600 static Web App for Meta Ray-Ban Display glasses. The app helps solve a 3x3 Rubik's Cube by letting you enter stickers with D-pad controls, validating the cube state, then showing a step-by-step Kociemba solution.

## Device Controls

- Arrow keys / D-pad move focus.
- Enter cycles a sticker color or activates the focused command.
- Hold the cube with the U face on top and the F face facing out while entering stickers and following moves.
- Move directions are clockwise or counter-clockwise while looking at the named face.

## Local Development

Run:

    npm run favicon
    npm run check
    npm start

Then open http://localhost:8094/.

## Deployment

This repo is intended for GitHub Pages from the main branch root:

https://chrisclawguitarte.github.io/rayban-rubiks-solver/

On the glasses, add it from:

Meta AI app > Display Glasses settings > App connections > Web apps

## Solver

The app vendors cubejs 1.3.2 under vendor/cubejs/ and uses its Kociemba two-phase solver. No API keys, network solver calls, camera access, microphone access, or external navigation are used.
