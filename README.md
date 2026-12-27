# Gage Smith, mechanical engineering portfolio

**Live site: https://sudo-chmod-rm.github.io/**

![Gage Smith, mechanical engineering portfolio, beside a white 3D model of a gear train](public/share.jpg)

A one-page portfolio with 3D models you can turn and take apart: a four-stage gear train, a rocket fin guillotine, and a machined multitool and plumb bob. An interactive chart shows how fast an engine was turning from a phone recording.

## Run it

You need [Node.js](https://nodejs.org) 24.

```
npm install
npm run dev
```

`npm test` checks the gear ratios, that meshing teeth don't collide, and that no part passes through another as the models come apart. `npm run build` writes the finished site to `dist`.

Every push to `main` runs the tests and publishes the site.

## How it's made

- [Vite](https://vite.dev) and [Three.js](https://threejs.org), with no other framework.
- The 3D models come from the real CAD files, compressed by the files in `scripts`. Only the gears' originals are in this repository.
- The gears in the section headers are the real 45-tooth gear, drawn in text characters by `src/ascii.js`.
