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

## Related repos

- [alfred-server](https://github.com/platteXDlol/alfred-server) – backend; project spec in `docs/`
- [alfred-protocol](https://github.com/platteXDlol/alfred-protocol) – the contract this dashboard is built against

## Licence

[MPL-2.0](LICENSE)
