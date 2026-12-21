// Opens the served site in the installed Chrome and waits, in real time, for the dense
// model to load, then runs one search through the page object and prints the mode.
import puppeteer from "puppeteer-core";
const url = process.argv[2] || "http://127.0.0.1:8090/";
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage();
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("console:", m.type(), m.text().slice(0, 300)); });
page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
await page.goto(url, { waitUntil: "networkidle2", timeout: 120000 });
const started = Date.now();
let mode = "";
for (let i = 0; i < 90; i++) {
  mode = await page.$eval("#mode", (el) => el.textContent);
  if (!mode.includes("loading")) break;
  await new Promise((r) => setTimeout(r, 1000));
}
console.log(`mode after ${((Date.now() - started) / 1000).toFixed(0)} s: ${mode}`);
const result = await page.evaluate(async () => {
  const { App } = await import("./app.js");
  const r = await App.page.searchRestaurants("romantic dinner by the sea with wine pairing", {}, 5);
  return { mode: r.mode, names: r.results.map((x) => `${x.name} (${x.location}) [${x.matched_by}]`) };
});
console.log(JSON.stringify(result, null, 1));
await browser.close();
