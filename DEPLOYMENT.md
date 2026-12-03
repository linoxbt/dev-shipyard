# Deployment

How DevStation's Coding Agent is hosted and configured: the site on Vercel
(or Netlify), the agent's Vercel Sandboxes, payments, published apps and the
optional separate runner.

---

## Hosting

DevStation is a TanStack Start (Nitro) SSR app. `bun run build` auto-detects
the host from the environment (Vercel, Netlify) and falls back to the Netlify
preset otherwise, since Netlify is the live host.

```bash
bun run build      # production build (host-aware preset)
bun run preview    # preview the production build locally
```

Override the target explicitly with `NITRO_PRESET` (`vercel`, `netlify`,
`node-server`, `cloudflare-module`, `bun`) if a host's build environment
doesn't set the auto-detection variable it needs.

### Readiness check

`GET /api/health` reports whether this deployment has what production needs:
the session secret, a reachable runner with agent isolation, shared rate
limits and the model keys. It never returns a value,
only whether each is in place and what to do if not. It answers 503 when a
required check fails (in production: `SESSION_SECRET`, and the runner whenever
`RUNNER_URL` is set), so point an uptime monitor or a post-deploy gate at it.

The public answer is just `{"ok": true|false}`. Set `HEALTH_TOKEN` (16+
characters) and send `Authorization: Bearer $HEALTH_TOKEN` to see each check
and its fix:

```sh
curl -s -H "Authorization: Bearer $HEALTH_TOKEN" https://your-site/api/health
```

### Settings every host needs to know about

| Variable                                             | What it does                                                                                                                                                                                                                          | Default                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Email sign-in with a one-time code (Supabase, no passwords). Public values; the server also reads them to check each session before issuing its own cookie. Supabase sends the code emails; templates and limits: supabase/README.md. | Unset: sign-in says it is not set up.                                                                                                                                                                                                                                           |
| `TRUSTED_IP_HEADER`                                  | The one header that carries the real client address for per-IP limits. Any other "client IP" header can be written by the client, so only this one is read.                                                                           | `x-vercel-forwarded-for` on Vercel, Netlify's `x-nf-client-connection-ip` on Netlify, otherwise the rightmost `X-Forwarded-For` entry. **Set it on any other host** (`cf-connecting-ip`, or `x-real-ip` behind an nginx that sets it), or all visitors share one per-IP bucket. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared store for rate limits and single-use sign-in nonces across serverless instances.                                                                                                                                               | The runner, when `RUNNER_URL`/`RUNNER_TOKEN` are set; otherwise in memory per instance.                                                                                                                                                                                         |
| `SESSION_SECRET`                                     | Signs the session cookie and nonces, and keys the encrypted GitHub cookie.                                                                                                                                                            | Falls back to `RUNNER_TOKEN`, then a per-process key.                                                                                                                                                                                                                           |
| `GITHUB_SESSION_SECRET`                              | Older name for the GitHub cookie key, still honoured when `SESSION_SECRET` is unset so existing deployments keep their sessions.                                                                                                      | Unused when `SESSION_SECRET` is set.                                                                                                                                                                                                                                            |
| `AI_REASONING`                                       | `on` restores the provider's default reasoning for models that support it (otherwise it is switched off to keep replies fast and cheap).                                                                                              | Off.                                                                                                                                                                                                                                                                            |
| `DEV_ALLOW_ANY_HOST`                                 | `1` lets the **dev server** accept any Host header (for a Cloudflare quick tunnel). It disables Vite's DNS-rebinding guard, so only use it while sharing.                                                                             | Off.                                                                                                                                                                                                                                                                            |

### Vercel

`vercel.json` pins the build/install commands and disables Vercel's framework
auto-detection (it would otherwise misidentify the TanStack/Vite setup):

```json
{
  "buildCommand": "bun run build",
  "installCommand": "bun install --frozen-lockfile",
  "framework": null,
  "regions": ["sin1"]
}
```

`sin1` (Singapore) sits next to the runner. Raise the function time limit in
the Vercel project settings (Functions > Max Duration): the agent's routes stream
long replies. Security headers come from `src/server.ts`, so they apply on Vercel
even though `vercel.json` sets none.

### Netlify

`netlify.toml` points Netlify at the Nitro SSR function output and static
client, since the default `dist/`-only assumption 404s every route on this
setup:

- `[build]`: `command = "bun install --frozen-lockfile && bun run build"`
  (production installs exactly what CI tested), `publish = "dist"`.
- `[build.environment]`: `NODE_OPTIONS=--max-old-space-size=8192` (headroom
  over Node's default ~2 GB old-space heap for Nitro's final bundling step) and `NITRO_PRESET=netlify` (pinned so a stray
  build command can't fall back to the wrong preset).
- `[functions]`: `directory = ".netlify/functions-internal"`,
  `node_bundler = "none"` (the Nitro bundle ships its own deps; don't let
  Netlify re-bundle them).
- A long-cache header for hashed `/assets/*` files, and the security headers
  (`frame-ancestors 'none'`, `X-Frame-Options`, HSTS with `includeSubDomains`,
  `Referrer-Policy`, `Permissions-Policy`, `nosniff`).

**Function timeout.** Netlify's function timeout is a site setting (Site
configuration > Functions), not a `netlify.toml` key. Raise it to your plan's
maximum: the agent's routes stream long replies.

### The agent: Vercel Sandbox (default)

The Coding Agent runs in a Vercel Sandbox per project, in this Vercel
project's own account (src/lib/orchestrator/sandbox.server.ts). Each sandbox
is an Ubuntu VM with the internet where the agent runs commands, installs
packages and builds; it runs the same agent server as services/runner,
bundled by `bun scripts/build-agent-server.ts` (part of `bun run build`).
Sandboxes are persistent: when one times out it is snapshotted, and the next
message resumes it. Each sandbox's server answers only a random token kept
inside that sandbox, so no secret needs configuring here.

| Variable                  | Notes                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `FORTYTWO_API_KEY`        | The model (Qwen 3.8 27B on Fortytwo). Set on this Vercel project; it never enters a sandbox: model calls go through `/api/model`. |
| `SANDBOX_TIMEOUT_MINUTES` | Optional, default 45 (the Hobby limit; up to 300 on Pro).                                                                         |
| `AGENT_HOST=runner`       | Optional: use a separate runner (`RUNNER_URL`, `RUNNER_TOKEN`) instead.                                                           |

Vercel Sandbox needs the project's OIDC token, which new projects have; usage
is billed by Vercel to the account.

How a turn reaches a model: no model key is ever passed into a sandbox. Each
message carries a sealed pass (sender, workspace, model, 40-minute expiry);
the sandbox sends each model call to this site's `/api/model` with it, and the
site checks the sender's plan and credit on every call, makes the call with
its own key and records the cost in `model_usage`. Finished turns are reported
to `/api/model/turn` for the stats.

Lifecycle: a status poll never wakes a sleeping sandbox; only a message, the
files or a screenshot does. Only the latest snapshot of each is kept, for 60
days, and `/api/cron/sandboxes` (daily, `vercel.json` `crons`, needs
`CRON_SECRET`) deletes sandboxes idle for 60 days. A sandbox running an older
agent server is restarted on the current one when new work arrives and
nothing is running on it.

The full list of variables the Coding Agent needs, required and optional, is
at the top of `.env.example`.

### Payments and pricing

DevStation earns from credit and Pro (see `src/lib/billing/config.server.ts`):

| Plan          | What it is                                                                                                                                          |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free          | Qwen 3.8 27B up to `FREE_DAILY_USD` of model cost a day (default $0.50), then from credit                                                           |
| Pay as you go | Credit bought from $5; every charged call costs the model's price × `BILLING_MARKUP` (default 1.25)                                                 |
| Pro           | `PRO_PRICE_USD` a month (default $20) with `PRO_INCLUDED_CREDIT_USD` of credit included each month and `PRO_FREE_DAILY_USD` of free-model use a day |

Pro granted by hand on `/admin/stats` stays unlimited. Launch credit ($5 for
the first 20 accounts) is unchanged.

Gateways (either or both; each appears on `/credits` once its keys are set):

- **Stripe** (cards, Apple Pay, Google Pay; Pro as a monthly subscription with
  the customer portal): set `STRIPE_SECRET_KEY`, then add a webhook endpoint at
  `https://<site>/api/payments/stripe` for `checkout.session.completed`,
  `checkout.session.async_payment_succeeded`, `invoice.paid` and
  `customer.subscription.deleted`, and put its signing secret in
  `STRIPE_WEBHOOK_SECRET`. Turn on the customer portal in Stripe's settings.
- **Paystack** (cards, bank transfer and USSD; Pro as a 30-day pass): set
  `PAYSTACK_SECRET_KEY` and the Webhook URL `https://<site>/api/payments/paystack`
  in the Paystack dashboard. Paystack charges in USD by default; for a local
  currency set `PAYSTACK_CURRENCY` (e.g. `NGN`) and `PAYSTACK_USD_RATE`.

Every payment is applied once (`apply_payment` in the database), whether the
webhook or the customer's return to `/credits` confirms it first. Revenue,
recurring revenue and the margin on usage are on `/admin/stats`.

### Hosting: apps at `<name>.devstation.online`

Publishing (the Publish button, then `/publish`) uploads a project's build to
the public `sites` storage bucket and serves it at `<name>.devstation.online`;
a person can add a domain of their own. The server answers for a site before
anything else (`src/lib/hosting`), and a post-build step
(`scripts/vercel-site-routes.ts`) sends `*.devstation.online` to the server
ahead of this app's static files.

Set up once:

1. **DNS** at the host of `devstation.online` (today NS1 / Netlify DNS): add a
   wildcard record `*` of type `CNAME` with the value `cname.vercel-dns.com`.
   `roots` and the apex keep their own records.
2. **Vercel**: `VERCEL_API_TOKEN` (a token from Account Settings, Tokens) on
   this project. `VERCEL_PROJECT_ID` and `VERCEL_TEAM_ID` are already set. Each
   site's subdomain is then added to the project on its first publish and gets
   its own certificate; people's own domains are added the same way, with the
   records to create shown to them on `/publish`.

Without the token, sites still publish, but a subdomain is reachable only
once it is added to the project by hand.

### Runner (services/runner)

The runner is a separate long-running service on its own host. Its required
environment:

| Variable                                  | Notes                                                                                                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RUNNER_TOKEN`                            | Bearer token the app uses to reach the runner. **At least 32 characters** (`openssl rand -hex 32`); a shorter one is refused.                                   |
| `SESSION_SECRET`                          | **Required** (or `RUNNER_TOKEN` as the fallback). Signs email verification codes; the runner refuses to start without one.                                      |
| `RUNNER_STATE_DIR`                        | Where all runner state lives (the accounts store). `STATE_DIRECTORY` is read as an alias. Default `/var/lib/devstation-runner`.                                 |
| `PORT`                                    | Default `8792`.                                                                                                                                                 |
| `RESEND_API_KEY`, `MAIL_FROM`             | Optional. Email verification is off without them.                                                                                                               |
| `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | The models in the Coding Agent's picker: Claude models on the Anthropic key, the rest on OpenRouter.                                                            |
| `FORTYTWO_API_KEY`                        | Required. Qwen 3.8 27B, the default model, served by Fortytwo (keys at platform.fortytwo.network, paid by prepaid credits). Without it the agent cannot answer. |

**Netlify publishing token.** `NETLIFY_AUTH_TOKEN` (on the app, not the
runner) lets users publish to Netlify under the operator's account. It can act
on every site its account reaches, so issue it from a dedicated Netlify team
that holds only user apps, and set `NETLIFY_ACCOUNT_SLUG` to that team.

All client-readable env vars use the **`VITE_`** prefix: Vite inlines them
into the browser bundle at **build time**, so set them in the host dashboard
and **rebuild** (changing them at runtime has no effect).
