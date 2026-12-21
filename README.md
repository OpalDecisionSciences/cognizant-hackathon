# The Starred Table

An open agentic website over restaurants from the MICHELIN Guide, built for the
[Open Agentic Web Challenge](https://worldwideagenticweb.org/) by Jeannine Jordan,
[Opal Decision Sciences](https://www.opaldecisionsciences.com/).

Everything runs in the visitor's browser from static files: the search, the agents and
the staff panel. There is no server, no database and no key of ours anywhere. The
visitor brings their own model key, which goes only to the model router they choose.

## What it does

- **306 restaurants with photos**, searched by meaning. The search is a JavaScript port
  of the hybrid retriever from the
  [Michelin RAG project](https://github.com/OpalDecisionSciences/portfolio_app_production)
  (`rag_service/src/retrieval/hybrid_retriever.py`): BM25 (k1 1.2, b 0.75) over the
  restaurant text, dense cosine similarity over sentence embeddings, fused by reciprocal
  rank (alpha 0.7 dense, RRF k 60). The catalogue was embedded offline with
  `Xenova/all-MiniLM-L6-v2`; the visitor's query is embedded in the browser by the same
  model, so search needs no key. Until the model loads, BM25 answers alone and the page
  says so.
- **18,113 restaurants in the name index**, for "is it in the guide" questions.
- **Two agents.** The *concierge* searches, looks up, reads and opens restaurants on
  the page. The *host* records table requests and pickup orders. Both answer only from
  the site's own tools.
- **The staff panel.** A table request or a pickup order, made on the page or by the
  assistant, appears on a fulfilment queue with its deadline: amber at ten minutes,
  red when overdue. This is the notification a small shop needs when an online order
  lands. Here it lives in the browser only; nothing reaches a restaurant and no payment
  is taken, and the page says so wherever it offers either.

## Layout

```
site/
  index.html, styles.css          the page
  app.js                          the page object: state and every operation (App.page)
  ui.js                           rendering and the page's own form handlers
  search.js                       BM25 + dense + RRF, the browser retriever
  site.js                         boots the agent runtime, confirmation dialogs
  site-actions.js                 the eight website_* actions the agents may call
  michelin_guide.hocon            the agent network (source of truth)
  michelin_guide.network.json     built from the .hocon; do not edit
  agent-manifest.json, links.json, agent-mcp.json, .well-known/, bridge/
  runtime/                        the Open Agentic Web browser runtime, unchanged
  data/                           restaurants.json, index.json, embeddings.bin/.json
  img/<id>/NN.jpg                 reduced photos, cover first
  tests/                          Node tests with a scripted model (no provider calls)
tools/
  build_data.py                   compiles data/ and img/ from the Michelin project copy
  embed.mjs                       offline catalogue embeddings
  dense_check.mjs                 opens the site in Chrome and waits for the dense model
```

## Run it

Needs Node.js 22 or newer and the
[agentic-web](https://github.com/cognizant-ai-labs/agentic-web) repository next to this
one (for its skill scripts and conformance checker).

```shell
# serve (sends the CORS headers other agent sites need)
node ../agentic-web/skills/agentify-website/scripts/serve_site.mjs site --port 8090
# rebuild the network after editing michelin_guide.hocon or agent-manifest.json
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs site/michelin_guide.hocon --manifest site/agent-manifest.json
# tests
node --test "site/tests/*.test.mjs"
# the judges' conformance check, against the local server
node ../agentic-web/conformance/check_site.mjs http://127.0.0.1:8090/ --local-site --scripted-only
```

Open the address, expand **AI model settings**, add a key for a provider that allows
browser calls (Otari, OpenRouter, OpenAI, Anthropic), and ask. Your messages and the page
data the agents read go to that provider and nowhere else. Afterwards, delete the saved
setup in the settings panel and close the tab.

Other agent websites can run this network at `<site>/michelin_guide`. They get none of
the page's tools, so their assistant points visitors to this page.

## Hosting

Static. The `_headers` file sets `Access-Control-Allow-Origin: *` on the public agent
files and the sandbox worker's Content-Security-Policy, in the format Cloudflare Pages
and Netlify read. HTTPS is required by the specification.

## Acknowledgements and licences

- Restaurant records: the [Michelin My Maps](https://github.com/ngshiheng/michelin-my-maps)
  dataset by Jerry Ng, MIT License, curated from the public MICHELIN Guide. MICHELIN is
  a trademark of its owner; this site is independent and not affiliated with or endorsed
  by the MICHELIN Guide. No MICHELIN logo or plaque is shown.
- Photos: published by each restaurant on its own website; shown reduced, for
  identification, with a link to the source on each detail panel.
- Agent runtime: the Open Agentic Web reference runtime, Apache License 2.0.
- Embeddings: `Xenova/all-MiniLM-L6-v2` (Apache 2.0) run by `@huggingface/transformers` and ONNX Runtime Web
  (both Apache 2.0 / MIT); the library, its WebAssembly runtime and the model files are served from this
  site under `site/vendor/` and `site/models/`, so search needs no CDN and no model hub.
- This repository: Apache License 2.0. Copyright 2026 Jeannine Jordan.
