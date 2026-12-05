// Run offline with: node --test tests/test_recipe_stage_matching.cjs
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

// Use the production matcher and its three public case records. No raw papers,
// network, browser packages or local extraction directories are required.
const showcase = path.join(__dirname, "../showcase");
const page = vm.createContext({
  location: { hash: "" },
  window: { addEventListener() {}, scrollTo() {} },
  document: {
    getElementById() { return { insertAdjacentHTML() {} }; },
    querySelectorAll() { return []; },
    querySelector() { return { textContent: "" }; },
  },
});
vm.runInContext(readFileSync(path.join(showcase, "app.js"), "utf8"), page);
vm.runInContext(readFileSync(path.join(showcase, "recipes.js"), "utf8"), page);
const index = page.window.CNT_RECIPE_INDEX;

function exact(recipe, { metals = [], supports = [], feeds = [], temp = null, time = null }) {
  return page.bestStageMatch(recipe, {
    metals: new Set(metals.map(s => s.toLowerCase())),
    supports: new Set(supports.map(s => s.toLowerCase())),
    feeds: new Set(feeds.map(s => s.toLowerCase())),
    temp, time, role: "", kind: "", mode: "exact",
  });
}

function example(paper, stageName) {
  const row = index.recipes.find(r =>
    r.paper === paper && r.stages.some(s => s.name === stageName));
  assert.ok(row, `Missing public case ${paper} / ${stageName}`);
  return row;
}

test("Muramatsu: only the Fe/MgO growth bed matches the growth set point", () => {
  const row = example("LIT_A1D4AADE756F5D3C", "CNT_growth");
  const growth = { feeds: ["CH4"], temp: 875, time: 10 };
  assert.ok(exact(row, { ...growth, metals: ["Fe"], supports: ["MgO"] }));
  assert.equal(exact(row, { ...growth, metals: ["Mo"], supports: ["Al2O3"] }), null);
  assert.equal(exact(row, { ...growth, metals: ["Fe", "Mo"] }), null);
});

test("HDPE: upstream pyrolysis is searchable without borrowing the downstream Ni catalyst", () => {
  const row = example("LIT_EC90CFDB47F2377F", "plastic_pyrolysis");
  const downstream = { feeds: ["PE"], metals: ["Ni"], supports: ["Al2O3"] };
  assert.equal(exact(row, { temp: 500, feeds: ["PE"] }).stage.name, "plastic_pyrolysis");
  assert.equal(exact(row, { temp: 500, ...downstream }), null);
  assert.equal(exact(row, { temp: 700, ...downstream }).stage.name, "catalytic_CNT_growth");
});

test("sequential CNT growth: support, gas, temperature and time must come from the same stage", () => {
  const row = example("LIT_E41C8A74DB04211B", "primary_VACNT_PECVD_growth");
  const primary = { metals: ["Ni"], supports: ["SiO2", "TiN"], feeds: ["C2H2"], temp: 750, time: 30 };
  const secondary = { metals: ["Ni"], supports: ["CNT"], feeds: ["Ethanol"], temp: 700, time: 10 };
  assert.ok(exact(row, primary));
  assert.ok(exact(row, secondary));
  assert.equal(exact(row, { ...primary, time: 10 }), null);
  assert.equal(exact(row, { ...primary, feeds: ["Ethanol"] }), null);
  assert.equal(exact(row, { ...secondary, supports: ["SiO2", "TiN"] }), null);
});

test("numeric menus count each record once per value and keep uncommon setpoints", () => {
  const menu = { any: null, groups: [], add(option) { this.any = option; }, append(group) { this.groups.push(group); } };
  const dom = vm.createContext({
    location: { hash: "" },
    window: { addEventListener() {}, scrollTo() {} },
    document: {
      getElementById(id) { return id === "temp" ? menu : { insertAdjacentHTML() {} }; },
      querySelectorAll() { return []; },
      querySelector() { return { textContent: "" }; },
      createElement() { return { values: [], append(option) { this.values.push(option); } }; },
    },
    Option: class {
      constructor(text, value, defaultSelected = false) { Object.assign(this, { text, value, defaultSelected }); }
    },
  });
  // Initialize the production functions before loading any datasets.
  vm.runInContext(readFileSync(path.join(showcase, "app.js"), "utf8"), dom);
  const records = [
    { count: 3, stages: [{ temp: 800 }, { temp: 800 }] },
    { count: 4, stages: [{ temp: 900 }] },
    { count: 1, stages: [500, 600, 650, 700, 750, 1020.5, null].map(temp => ({ temp })) },
  ];
  dom.initNumericFilter("temp", records, 900);
  assert.equal(menu.any.value, "");
  const [common, more] = menu.groups;
  assert.deepEqual(common.values.map(o => o.value), ["900", "800", "500", "600", "650", "700"]);
  assert.deepEqual(more.values.map(o => o.value), ["750", "1020.5"]);
  assert.deepEqual(common.values.filter(o => o.defaultSelected).map(o => o.value), ["900"]);
});
