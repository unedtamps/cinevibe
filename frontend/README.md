# Cinevibe frontend

The React client for Cinevibe: voice rooms for film clubs. Built with React 19, Vite, React Router, TypeScript, and Tailwind CSS 4.

```bash
npm install
npm run dev      # http://localhost:3434
npm run build    # type-check, then bundle into dist/
npm run preview  # serve the production bundle on :3434
```

Environment variables are inlined at build time: `VITE_API_URL` (backend, default `http://localhost:8999`) and `VITE_LIVEKIT_URL` (default `ws://localhost:7880`).

See the [root README](../README.md) for the full stack, configuration, and test instructions.
