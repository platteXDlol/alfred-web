# alfred-web

The dashboard of **Alfred** – a local-first home assistant for anyone. Set up Alfred,
connect model providers, Home Assistant and web search, pair devices, see what he remembers,
and talk to him with push-to-talk right in the browser.

Status: **M1a in progress** – skeleton (W1) done, API client and mocks (W2). See [docs/TICKETS.md](docs/TICKETS.md).

## Development

Needs Node 24 and pnpm (`corepack enable` picks the pinned version).

```sh
pnpm install
pnpm dev     # http://localhost:5173, API answered by mocks (no server needed)
pnpm check   # typecheck, lint, test, build
```

## Docker image

`Dockerfile` builds the dashboard and serves it with nginx (non-root, port 8080). nginx forwards
`/api` – including the voice WebSocket – to alfred-server, so dashboard and API share one origin
(needed for the session cookie and the voice socket's `Origin` check).

| Variable            | Default                     | Meaning                   |
| ------------------- | --------------------------- | ------------------------- |
| `ALFRED_SERVER_URL` | `http://alfred-server:8080` | where nginx finds the API |

Behind an HTTPS reverse proxy: pass the original `Host` and `X-Forwarded-Proto`, and allow WebSocket upgrades.

```sh
docker build --build-arg VERSION=$(git rev-parse --short HEAD) -t zot.lab.homelab/alfred/alfred-web:test .
docker push zot.lab.homelab/alfred/alfred-web:test
```

## Related repos

- [alfred-server](https://github.com/platteXDlol/alfred-server) – backend; project spec in `docs/`
- [alfred-protocol](https://github.com/platteXDlol/alfred-protocol) – the contract this dashboard is built against

## Licence

[MPL-2.0](LICENSE)
