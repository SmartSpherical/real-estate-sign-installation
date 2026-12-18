/* Bakes the English structured data from config.js into index.html so search
   engines see it without running JavaScript.
   Run after editing config.js:   node tools/build-seo.js */
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
global.window = {};
eval(fs.readFileSync(path.join(root, "config.js"), "utf8"));
eval(fs.readFileSync(path.join(root, "ld.js"), "utf8"));
const S = window.SITE;
const t = (v) => (v && typeof v === "object" && !Array.isArray(v)) ? (v.en ?? "") : (v ?? "");
const json = JSON.stringify(window.buildLd(S, t, S.seo.url)).replace(/</g, "\\u003c");
const file = path.join(root, "index.html");
const html = fs.readFileSync(file, "utf8").replace(
  /<script type="application\/ld\+json" id="ld">[\s\S]*?<\/script>/,
  () => `<script type="application/ld+json" id="ld">${json}</script>`);
fs.writeFileSync(file, html);
console.log("index.html structured data updated");
