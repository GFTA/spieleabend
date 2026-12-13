const { chromium } = require("playwright");
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage();
p.on("pageerror", e => console.log("pageerror", e.message));
await p.goto("https://games.cool-kidz.net/"); await p.fill("#myName", "Anna"); await p.click('[data-p="create"]'); await p.waitForTimeout(2500);
console.log((await p.innerText("#party")).slice(0, 300)); console.log(await p.$eval("#myName", e => e.value)); await b.close(); })();
