# Sources, credits & licenses

This project (MIT — see [`LICENSE`](../LICENSE)) builds on the work below. Every upstream source,
library and design reference we use is listed here with its license and how it is used.

## Origin & inspiration

| Source | License | What we use |
| --- | --- | --- |
| [ajsahni/agents-office](https://github.com/ajsahni/agents-office) | MIT | Original agents-office concept. This repository is an independent TypeScript rewrite scoped to coding agents. |
| [W17ant/Claude-Office](https://github.com/W17ant/Claude-Office) | MIT | Visual inspiration for the single-room isometric office diorama (warm room, cut-away walls, clustered desks). No code or assets are copied; the room, textures and props are built procedurally in our Three.js code. |

## Vendored reference snapshots (`vendor/`)

These repositories are kept as read-only source snapshots with `.git` and remotes removed. They are
not runtime dependencies; their guidance is applied in our own TypeScript / CSS / Three.js code.

| Path | Upstream | License | Used for |
| --- | --- | --- | --- |
| `vendor/openspec/` | [Fission-AI/OpenSpec](https://github.com/Fission-AI/OpenSpec) | MIT | OpenSpec CLI reference source (the runnable CLI is the pinned devDependency `@fission-ai/openspec`). |
| `vendor/better-ui/` | [jakubkrehel/skills](https://github.com/jakubkrehel/skills) | MIT | `better-ui` design and polish rules (surfaces, icons, layout, typography, motion, accessibility). |
| `vendor/impeccable/` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 | Impeccable craft floor, polish and audit guidance; see its `NOTICE.md` for third-party notices. |
| `vendor/ClaudeAnimationBase/` | [JohnHeibel/ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase) | MIT | Clawd (Claude) character design, palette, expressions and animation principles. Clawd is rebuilt procedurally in Three.js (`src/components/Clawd.ts`), not drawn with the upstream p5.js renderer. |

## Design system & UI components

| Source | License | What we use |
| --- | --- | --- |
| [shadcn/ui](https://ui.shadcn.com/) | MIT | Component generator (`shadcn` CLI) and the base component sources in `src/components/ui/`. |
| [ReUI](https://reui.io/) | MIT | Free components generated into `src/components/reui/` (`Alert`, `Badge`, `Frame`) and the ReUI registry (`@reui` in `components.json`). |
| [Base UI](https://base-ui.com/) (`@base-ui/react`) | MIT | Accessible primitives underneath shadcn components. |
| [Tailwind CSS](https://tailwindcss.com/) (`tailwindcss`, `@tailwindcss/vite`) | MIT | Utility styling and design tokens in `src/styles.css`. |
| [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css) | MIT | Animation utilities used by shadcn components. |
| [class-variance-authority](https://github.com/joe-bell/cva) | Apache-2.0 | Component variant APIs. |
| [cn](https://www.npmjs.com/package/cn) | MIT | Class name merge helper (`src/lib/utils.ts`). |
| [Lucide](https://lucide.dev/) (`lucide-react`) | ISC | Interface icons. |
| [Geist](https://vercel.com/font) (`@fontsource-variable/geist`) | OFL-1.1 | Interface typeface, self-hosted via Fontsource. |

## Runtime & build libraries

| Package | License | Used for |
| --- | --- | --- |
| [React](https://react.dev/) / React DOM | MIT | Frontend UI runtime. |
| [three.js](https://threejs.org/) | MIT | Isometric 3D office scene, Clawd rig, procedural textures. |
| [ws](https://github.com/websockets/ws) | MIT | WebSocket server broadcasting office state. |
| [Vite](https://vite.dev/) + `@vitejs/plugin-react` | MIT | Frontend dev server and production build. |
| [TypeScript](https://www.typescriptlang.org/) | Apache-2.0 | Strict typing for client, server and tests. |
| [tsx](https://github.com/privatenumber/tsx) | MIT | Running the TypeScript server directly. |
| [Vitest](https://vitest.dev/) | MIT | Test runner for server modules and helpers. |
| [OpenSpec CLI](https://github.com/Fission-AI/OpenSpec) (`@fission-ai/openspec`) | MIT | Spec validation and change management. |

## Tools the office drives

| Tool | License | Role |
| --- | --- | --- |
| [Claude Code CLI](https://docs.anthropic.com/en/docs/claude-code) | Anthropic commercial terms | Runs each agent (`claude -p` stream-json) and emits hook events for live sessions. Not bundled with this repository. |
| [git](https://git-scm.com/) | GPL-2.0 | Local commits/branches; push only after owner approval. |
| [GitHub CLI](https://cli.github.com/) (`gh`) | MIT | Opens pull requests after owner approval. |

## Assets

All textures in the office scene (floor tiles, city skyline, code screens, video wall, reception sign) are
drawn at runtime on `<canvas>` in `src/office/textures.ts` — no external image, model, audio or font
files are bundled beyond the Geist Fontsource package listed above.
