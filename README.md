# Prison escape

A browser game made with Three.js, TypeScript and Vite. Break out of a giant futuristic prison in the shortest time you can. One level, twelve cells, eight rooms and four ways out, each with a time to beat. The cell block is safe to explore and security rises with every room.

## Play

```sh
npm install
npm run dev
```

- **WASD / arrows:** walk. Hold **Shift** to run (loud) or press **C** to crouch and again to stand (silent)
- **Space / click:** throw a can. Robot guards go and look
- **Hold E:** use a console, call the cargo drone, ask the donkey
- **M:** whole map. **R:** restart. **Escape:** menu

Blue doors open for robots only, so follow one through. Orange floors feel body heat, so sneak across them. Spare cans lie about the prison; walk over one to pick it up (five at most).

## How it is built

- `src/map.ts`: the whole prison as numbers: rooms, doors, cameras, patrols, exits
- `src/sim.ts`: the rules. No drawing and no randomness, so the same inputs always give the same escape
- `src/view3d.ts`: draws each frame: camera, beams of light, footstep rings, moving machines
- `src/scenery.ts`, `src/floor.ts`, `src/actors.ts`, `src/kit.ts`: buildings, painted ground, people and robots. All shapes are made in code
- `src/effects.ts`: procedural noise, normal and roughness maps, soft shadows, ambient occlusion, subsurface scattering, planar reflection, caustics, rim light, bloom and ACES tone mapping
- `src/view2d.ts`: a flat view for filming training runs. Add `?view=2d` to the address
- `src/rivals.json`: the times to beat, with the path of each run (the blue ghost)
- `tools/solve.ts`: finds a fast unseen route through each exit and plays it back through the real rules

The times to beat come from that route finder, which knows every patrol in advance. They are placeholders until trained prisoners set their own.

## Build

`node --experimental-strip-types tools/check.ts` checks the map, `tools/flow.mjs` plays the game with real key presses, and `tools/shots.mjs` photographs every area. `npm run solve` recomputes the times after a change to the map or rules. `npm run build` checks the code and writes `dist/`, which works in a subfolder such as ashwin.top/prison-escape.
