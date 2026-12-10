# Client web AREA

React, Vite et TypeScript. Le choix est expliqué dans `docs/benchmark-frontend.md`.

Prérequis : Node.js 22.22 ou plus récent.

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # vérifie les types puis construit dans dist/
npm run lint     # oxlint, comme le serveur
npm run format   # prettier, comme le serveur
```

Les pages sont dans `src/pages/`, les routes dans `src/router.tsx`.