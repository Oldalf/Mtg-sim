# The app

A web page for running simulations and watching games, on your own machine only.

```
npm run app        # build everything, start, open http://127.0.0.1:4173
npm run app:dev    # the same, and the page reloads as you edit it
npm run app -- --test                         # the server's tests
npm test --prefix app/web -- --watch=false    # the page's tests
```

| Part | What it is |
|---|---|
| `server/` | Node's own `http` server. `server.ts` picks the route, each `*-routes.ts` handles one topic, `runs.ts` starts and stops simulations |
| `api-types.ts` | Every request and answer. Change a call here first |
| `web/` | The page: an Angular project with its own `package.json`. Read [web/AGENTS.md](web/AGENTS.md) before changing it |

The server calls the same engine functions as the command line and does no simulating of its own. The page talks only to the server. It may import from `shared/`, never from `engine/`.

In `web/src/app/`: `pages/` has one folder per page, `shared/` the components several pages use, `core/` the server calls.
