# NIDS Dashboard (React frontend)

React + TypeScript dashboard for the NIDS backend: live monitoring, PCAP analysis, defense controls, reports and settings.

## Tech stack

React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Recharts.

## Getting started

Requires Node.js 18+.

```bash
npm install
cp .env.example .env     # optional: change the backend URL
npm run dev
```

The app runs at `http://localhost:8080` and talks to the backend at `VITE_API_URL` (default `http://127.0.0.1:8000`). Start the backend first; see the [main README](../README.md).

## Scripts

| Command           | Description                    |
| ----------------- | ------------------------------ |
| `npm run dev`     | Start the dev server           |
| `npm run build`   | Production build into `dist/`  |
| `npm run preview` | Preview the production build   |
| `npm run lint`    | Run ESLint                     |

## Structure

```
src/
├── components/
│   ├── dashboard/   # charts, stat cards, alerts table
│   ├── layout/      # app layout and sidebar
│   └── ui/          # shadcn/ui primitives
├── hooks/           # custom hooks
├── lib/api.ts       # backend API client
├── pages/           # Dashboard, Live Capture, PCAP Analyzer, Defense, Reports, Settings, Login
├── App.tsx
└── main.tsx
```
