# 3D Pokédex

A React + TypeScript application that lets you browse the first generation of Pokémon in an interactive 3D Pokédex.

The app includes a searchable Pokémon list, type-based filtering, animated 3D models, sound playback, and a card-based browsing experience inspired by classic Pokédex interfaces.

## Features

- 3D Pokémon viewer using React Three Fiber and Three.js
- Search by Pokémon name (the start of the English name)
- Filter by Pokémon type
- Horizontal carousel browsing for the Pokédex entries
- Pokémon detail page with description, types, and model rendering
- A guide on the first visit: the page darkens around the centred card, then around the model on the first character page, and a dialogue box says to click the card, then to drag and zoom (remembered by the browser, once per dex)
- Audio playback for each Pokémon
- GitHub Pages deployment setup
- Responsive UI with React Router navigation

## Tech Stack

- React 18
- TypeScript 5.6
- Vite 6
- Three.js 0.171
- React Three Fiber 8 and Drei 9
- Swiper 11
- React Router 7 (`BrowserRouter`)
- react-parallax-tilt
- ESLint 9
- gh-pages

## Getting Started

Requires Node.js and npm. The models ship with the repository (about 175 MB) and its history keeps their older, heavier versions, so the first clone takes a while. `git clone --depth 1` skips the history.

### Install dependencies

```bash
npm install
```

### Run locally

```bash
npm run dev
```

Vite prints the local URL. The app is served under the `/3dpokedex/` base path, set in `vite.config.ts`.

### Production build

```bash
npm run build
```

### Preview production build

```bash
npm run preview
```

### Lint

```bash
npm run lint
```

### Deploy to GitHub Pages

```bash
npm run build
npm run deploy
```

`deploy` publishes the existing `dist/` folder to the `gh-pages` branch. It does not build first, so run `build` before it.

## Live Demo

The project is configured for GitHub Pages deployment:

https://fchapoulliep.github.io/3dpokedex/

## Notes

- The Pokémon data is stored in `src/data/pokemons.json`.
- Each Pokémon has a folder in `public/models`, named after its English name in lower case without spaces, dots, commas or apostrophes (`mrmime`, `farfetchd`), with its model (`.glb`) and its cry (`.mp3`). The two Nidoran are the exception: `nidoranF` and `nidoranM` for the folder and the model, lower case for the cry (`nidoranf.mp3`). GitHub Pages tells upper and lower case apart.
- The textures inside the models are WebP (the `EXT_texture_webp` glTF extension). three.js reads them without setup, and Blender imports and exports them.
- Card images are `public/sprites/<id>.png`, and page backgrounds `public/backgrounds/<Type>.webp`.
- three.js is most of the code, so it comes in a file of its own that the home page fetches once it is on screen (`lazy` in `src/App.tsx`). The viewer keeps the last five models in memory (`src/lib/modelCache.ts`): an older one loads again.
- A model that cannot load leaves a message on its page (`src/components/ModelErrorBoundary.tsx`), and the rest of the site keeps working.
- Pokémon live at real paths (`/3dpokedex/25`). GitHub Pages has no fallback for a single-page app, so the build (a small plugin in `vite.config.ts`) writes one HTML file per Pokémon, with its own title, description, share image and canonical URL, plus a `404.html` that loads the app on any other path and a `sitemap.xml` generated from the data. Old `#/25` links are redirected.

## License

This project is for educational and personal use. Fan project, not affiliated with or endorsed by the owners of Pokémon. Characters and related assets belong to their respective owners.
