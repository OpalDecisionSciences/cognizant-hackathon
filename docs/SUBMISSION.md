# Devpost submission — The Starred Table (Open Agentic Web Challenge)

Fields for the "Enter a Submission" form. Deadline: Monday 2027-01-11, 8:00 AM Pacific
(11:00 AM Eastern). Entrant: Jeannine Jordan (individual) or Opal Decision Sciences
(organization; prize then payable to the entity) — her choice on the form.

## Project name
The Starred Table

## Tagline (one line)
Guide-starred restaurants searched by meaning in your browser, with an assistant that
hands your table request or pickup order to a staff queue that counts down.

## Site URL
https://<cloudflare-pages-address>/   (HTTPS; the conformance check needs it)

## Repository
https://github.com/OpalDecisionSciences/cognizant-hackathon   (Apache 2.0)

## Video
YouTube link, under two minutes, Jeannine on camera explaining it, the site running in a
browser. No third-party trademarks in the video: say "a public guide dataset", not the
guide's name; keep the footer off screen.

## Text description

**The problem.** Restaurant discovery on the web is a list of names and a search box
that matches words. A visitor wants "a quiet omakase counter" or "a vegetarian tasting
menu in Paris", and when they find it, the next step, a table or a pickup order, happens
somewhere else, on a phone call the kitchen may miss. Small restaurants and shops have
the same gap at the counter: an online order lands and nobody is told until a customer
is standing there.

**What it is.** The Starred Table is an open agentic website over 306 starred
restaurants with the photos they publish, plus a name index of 18,113. Everything runs
in the visitor's browser from static files. There is no server and no key of ours.

- **Search by meaning, with no key.** A JavaScript port of the hybrid retriever from my
  Michelin RAG project: BM25 over the restaurant text, dense cosine similarity over
  sentence embeddings, fused by reciprocal rank (alpha 0.7). The catalogue was embedded
  offline with all-MiniLM-L6-v2; the visitor's query is embedded in their own browser by
  the same model, so search costs nothing and sends nothing.
- **Two agents, grounded in the site's own tools.** The concierge searches, looks up,
  reads details and opens a restaurant on the page. The host records table requests and
  pickup orders. Both answer only from eight `website_*` actions; the agent network and
  manifest are published for other agent websites to run.
- **The staff side of the counter.** A table request or pickup order, from the page or
  from the assistant, appears on a fulfilment queue with its deadline: amber at ten
  minutes, red when overdue, one button to mark it done. This is the notification a
  small shop needs when an online order lands. On this site it lives in the browser as a
  demonstration and reaches no restaurant; the page says so wherever it offers either.
- **Honest by construction.** Irreversible actions open a confirmation dialog with the
  details the site itself checked. The site states what it cannot do (confirm a real
  reservation, take payment, show prices) and the agents repeat it instead of guessing.

**How it uses the specification.** `agent-manifest.json`, a resolved network file,
`links.json`, the discovery files and the action bridge are published with CORS. The
reference browser runtime is unchanged. Bring-your-own-key: the visitor's key goes only
to the router they choose. The judges' conformance script passes all 24 Stage 1 checks;
18 Node tests drive the real runtime with a scripted model.

**Built during the submission period.** New project, started 21 December 2026. The
Python retriever it ports is from a 2025 project; every line here is new, in JavaScript.

**Shared with the community.** `site/search.js` is a dependency-free browser hybrid
retriever (BM25 + dense + RRF) any agentic site can drop in with its own embeddings.
`tools/build_data.py` shows the image-entropy filter that keeps logos, award plaques and
placeholders off a photo catalogue. `tools/dense_check.mjs` waits in a real Chrome for an
in-browser model and runs a search through the page object, useful for any site that
loads a model lazily.

**Who it is for, and what comes next.** Independent restaurants and small retail shops
that take orders online and need the kitchen or the counter told, with a deadline, the
moment one lands. The next version connects the staff queue to a real notification
(text, call or a counter alarm) and lets a shop's own site publish the same agent
network.

## Screenshots
docs/screenshots/starred_top.png, starred_mid.png, starred_bottom.png (full page: starred_full.png)

## Built with
JavaScript, HTML, CSS, Node.js, Open Agentic Web runtime (nsdeploy), @huggingface/transformers, all-MiniLM-L6-v2, Python (data build), Cloudflare Pages

## Otari
If an Otari account is used for the real-model check, the form asks for the account
e-mail and one sentence of feedback on Otari.
