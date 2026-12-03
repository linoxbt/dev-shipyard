# DevStation

**<https://roots.devstation.online/>** is DevStation's Coding Agent. You sign in with an emailed code and describe what you want. The agent then researches, builds, tests, previews and deploys it, narrating each step.

The terminal agent is documented separately: **[docs/CLI.md](docs/CLI.md)** (install, use, debug, uninstall).

## What it does

- **Models.** Qwen 3.8 27B on Fortytwo is the default and is free. Claude, GPT and Gemini models are available to accounts with launch credit or Pro. Model keys stay on DevStation's server: each project's sandbox reaches models through `/api/model` with a pass for each turn, and spend is metered per call.
- **Where the agent works.** Each project gets its own Vercel Sandbox, a Linux VM with internet access. The agent runs commands, installs packages, takes screenshots with Playwright and builds the live preview there. Sandboxes are persistent: an idle one is snapshotted and resumed on the next message.
- **Your accounts.** GitHub, Vercel, Netlify, Railway and Supabase connect over OAuth, so the agent can push, deploy and manage databases as you.
- **Publishing.** A project can be published at `<name>.devstation.online` or on a domain of your own.
- **Credit and Pro.** Paid through Stripe or Paystack. Admins manage limits, access and stats under `/admin`.

## Tech stack

| Layer           | Choice                                                     |
| --------------- | ---------------------------------------------------------- |
| Framework       | TanStack Start + TanStack Router (SSR, file-based routing) |
| UI              | React 19, Tailwind v4, Radix primitives, Monaco            |
| Accounts, data  | Supabase (email codes, Postgres)                           |
| Agent machines  | Vercel Sandbox (one per project), or a separate runner     |
| Build / runtime | Vite 7, Bun, Nitro (host-aware deploy presets)             |

## Quick start

Requires [Bun](https://bun.sh).

```bash
bun install
cp .env.example .env.local   # fill in the "Required" block at the top
bun run dev                  # http://localhost:8080
```

`.env.local` is gitignored; never commit it. The variables the agent needs, required and optional, are at the top of [`.env.example`](./.env.example). How it is hosted (Vercel, Netlify, the sandboxes, payments, published apps and the optional runner) is in **[DEPLOYMENT.md](./DEPLOYMENT.md)**.

## Project structure

```
src/
  routes/               file-based routes (TanStack); __root.tsx is the app shell, index.tsx the agent
  components/
    coding-agent/       the agent's page: chat, steps, preview, files, sheets
    appbuilder/ editor/ split layout and the code view
    docs/ stats/ access/ consent/ shared/ ui/
  lib/
    agent/              the agent loop, tools, providers, policy, CLI
    orchestrator/       Vercel Sandbox lifecycle and the bundled agent server
    billing/ access/ auth/ db/   plans, credit, sign-in, Supabase
    hosting/            published sites and custom domains
services/runner/        the agent server (runs in each sandbox, or as a separate runner)
packages/cli/           the published `devstation` CLI
docker/                 the sandbox image for a self-hosted runner
supabase/               migrations and email templates
bench/                  the agent benchmark
e2e/                    browser smoke tests (Playwright)
```

## Scripts

| Command                           | Description                                                        |
| --------------------------------- | ------------------------------------------------------------------ |
| `bun run dev`                     | Dev server (http://localhost:8080)                                 |
| `bun run build`                   | Agent server bundle, then the production build                     |
| `bun run preview`                 | Preview the production build                                       |
| `bun run lint` / `bun run format` | ESLint / Prettier                                                  |
| `bun run test`                    | Unit tests for the site (`bun test ./src`)                         |
| `bun run test:runner`             | Unit tests for the agent server (`bun test ./services/runner/src`) |
| `bun run test:e2e`                | Browser smoke tests                                                |
| `bun run cli:build`               | Build the `devstation` CLI                                         |
| `bun run bench`                   | Run the agent benchmark                                            |

## License

DevStation is released under the [MIT License](./LICENSE).
