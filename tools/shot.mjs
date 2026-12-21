import puppeteer from "puppeteer-core";
const out = process.argv[2];
const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, defaultViewport: { width: 1360, height: 900 } });
const page = await browser.newPage();
await page.goto("http://127.0.0.1:8090/", { waitUntil: "networkidle2", timeout: 120000 });
await page.evaluate(async () => {
  const { App } = await import("./app.js");
  const r = await App.page.searchRestaurants("vegetarian tasting menu in Paris", {}, 8);
  App.page.showRestaurant(r.results[0].id);
  App.page.placePickupOrder({ id: r.results[0].id, items: "two tasting boxes, one vegetarian", ready_in_minutes: 45, name: "Sam Lee", phone: "555 010 0100" });
  App.page.requestTable({ id: r.results[0].id, date: App.page.getState().today.date, time: "20:00", party: 2, name: "Sam Lee" });
});
await new Promise((r) => setTimeout(r, 1500));
await page.screenshot({ path: out, fullPage: true });
console.log("mode:", await page.$eval("#mode", (e) => e.textContent), "| results:", await page.$eval("#results-head", (e) => e.textContent), "| staff:", await page.$eval("#staff-count", (e) => e.textContent));
await browser.close();
