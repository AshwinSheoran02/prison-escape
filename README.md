# Prison escape

A browser game made with Three.js, TypeScript and Vite. Break out of a giant futuristic prison in the shortest time you can. One level, 100 cells, seven sectors and four ways out, each with a time to beat. Press V to switch between cartoon 3D and flat 2D.

## Play

```sh
npm install
npm run dev
```

- **WASD / arrows:** walk. Hold **Shift** to run (loud) or **C** to sneak (silent)
- **Space / click:** throw a can. Robot guards go and look
- **Hold E:** use a console, call the cargo drone, ask the donkey
- **M:** whole map. **V:** 3D or 2D. **R:** restart. **Escape:** menu

Blue doors open for robots only, so follow one through. Orange floors feel body heat, so sneak across them.

## How it is built

- `src/map.ts`: the whole prison as numbers: rooms, doors, cameras, patrols, exits
- `src/sim.ts`: the rules. No drawing and no randomness, so the same inputs always give the same escape
- `src/view3d.ts`, `src/view2d.ts`: the two views of the same rules. All shapes are made in code
- `src/rivals.json`: the times to beat, with the path of each run (the blue ghost)
- `tools/solve.ts`: finds a fast unseen route through each exit and plays it back through the real rules

The times to beat come from that route finder, which knows every patrol in advance. They are placeholders until trained prisoners set their own.

## Build

`npm run solve` recomputes the times after a change to the map or rules. `npm run build` checks the code and writes `dist/`, which works in a subfolder such as ashwin.top/prison-escape.
