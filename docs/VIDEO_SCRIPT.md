# Video script — The Starred Table (under two minutes, voice-over, site on screen)

Rules it obeys: under 2:00; the site running in a browser on screen; the entrant explaining
in her own voice; no third-party trademark shown or said (keep the footer off screen; say
"a public guide dataset", never the guide's name); no music unless she owns it.

Timing is a target. Read at a calm pace; 300 words is about 1:50.

---

**0:00–0:12 · Screen: the hero, cursor resting in the search box.**

Every website has a search box that matches words. Visitors do not think in words. They
think in wishes. "A quiet omakase counter." "A vegetarian tasting menu in Paris." This is
The Starred Table, an open agentic website, and I built it to show what happens when the
site itself can understand the wish and act on it.

**0:12–0:35 · Screen: type "vegetarian tasting menu in Paris", press Search, results appear; click the first card.**

Search here runs by meaning, inside your own browser. No server, no key, nothing sent
anywhere. It is a port of the hybrid retriever from my restaurant research project:
keyword scoring and sentence embeddings, fused by rank. Three hundred and six restaurants
with the photos they publish, eighteen thousand in the name index. The first result is
the restaurant that invented the all-vegetable tasting menu.

**0:35–1:05 · Screen: scroll to the assistant; type "Request a table for two here next Saturday at eight under the name Sam Lee"; the confirmation dialog opens; press Send the request.**

The assistant is two agents, published in the open agentic web format so other agent
websites can call them. The concierge searches, looks up and opens restaurants. The host
records table requests and pickup orders. Every fact they state comes from the site's own
tools, and anything that cannot be undone opens a dialog with the details the site
checked, before it happens. Here it asks me. I confirm.

**1:05–1:35 · Screen: scroll to the staff panel; the ticket appears; type a pickup order in the assistant; the order ticket appears with "45 min left".**

Now the other side of the counter. The request is on the staff panel with its deadline.
A pickup order lands with a countdown: amber at ten minutes, red when it is late. I saw
this alarm go off at a shop's checkout when an online order came in, and the clerk told
me that is how she knows to start packing. Most small businesses have nothing like it.
This page does, and it costs them nothing to run.

**1:35–1:55 · Screen: back to the top; the search mode line reads "hybrid".**

The pattern is not about restaurants. A dentist, a florist, a hardware store: a site that
understands the wish, acts through its own functions, asks before anything irreversible,
and tells the people who have to do the work. That is what an open agentic website is
for. The code is open, Apache licensed, and the browser search works on any catalogue.
Thank you.

---

## Shot list, in order
1. Hero and search box (keep the window below 1,400 px wide so the staff panel and footer stay off screen until needed).
2. Search results for the Paris query; click Arpège.
3. Assistant: the table request, the dialog, Send the request.
4. Staff panel with the T-ticket; then the pickup order and the P-ticket countdown.
5. Hero again, mode line showing "hybrid (dense + BM25)".

## Before recording
- Use the live address, not localhost; set the assistant key once in AI model settings; make one dry run so the dense model is cached.
- Browser zoom 110 percent so text is legible at 1080p.
- Clear the staff queue first: Mark handled / Mark fulfilled on every ticket, or open a private window.
