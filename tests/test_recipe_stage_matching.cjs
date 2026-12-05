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
vm.runInContext(readFileSync(path.join(showcase, "metadata.js"), "utf8"), page);
const index = page.window.CNT_RECIPE_INDEX;
const catalogue = page.window.CNT_METADATA_INDEX.papers;

test("the complete catalogue links every publication and includes the extracted subset once", () => {
  assert.equal(Object.keys(catalogue).length, 1487);
  const extracted = new Set(index.recipes.map(row => row.paper));
  assert.deepEqual(extracted, new Set(Object.keys(index.papers)));
  assert.equal(extracted.size, 276);
  assert.equal(index.recipes.reduce((runs, row) => runs + row.count, 0), 1718);
  for (const id of extracted) assert.ok(catalogue[id], id);
  const sourceLink = vm.runInContext("doiUrl", page);
  for (const [id, publication] of Object.entries(catalogue)) {
    assert.ok(publication.title.trim(), id);
    assert.match(sourceLink(publication), /^https:\/\/(doi\.org\/10\.|openalex\.org\/W\d+)/, id);
  }
});

test("a catalogue-only nickel paper retains title evidence without gaining an experimental run", () => {
  const id = "LIT_54F61DEC2F1C7FEB";
  assert.equal(index.papers[id], undefined);
  const paper = catalogue[id];
  assert.equal(paper.doi, "10.1007/s00339-006-3617-x");
  assert.match(paper.title, /nickel\/yttria-stabilized zirconia/i);
  assert.ok(paper.mentions.title.metals.includes("Ni"));
  assert.ok(Object.values(paper.mentions.abstract ?? {}).every(terms => terms.length === 0));
  assert.ok(page.matchesPublication(paper, id, "https://doi.org/10.1007/S00339-006-3617-X"));
  assert.ok(page.matchesPublication(paper, id, "zirconia multi walled nickel"));
  assert.ok(page.matchesPublication(paper, id, id));
  assert.equal(page.matchesPublication(paper, id, "zirconia iridium"), false);
});

test("metadata mentions match materials but cannot establish an unreported process condition", () => {
  const titleOnly = catalogue.LIT_54F61DEC2F1C7FEB;
  const query = {
    metals: new Set(["ni"]), supports: new Set(), feeds: new Set(),
    temp: null, time: null, kind: "", role: "", mode: "exact",
  };
  assert.ok(page.matchesMetadata(titleOnly, query));
  for (const field of [{ temp: 800 }, { time: 30 }, { role: "growth" }, { kind: "experiment" }]) {
    for (const mode of ["exact", "near"]) {
      assert.equal(page.matchesMetadata(titleOnly, { ...query, ...field, mode }), false);
    }
  }
  const cobalt = catalogue.LIT_C796C90CE83D720F;
  assert.ok(cobalt.mentions.title.metals.includes("Co"));
  assert.ok(cobalt.mentions.title.feeds.includes("CH4"));
  assert.ok(!cobalt.mentions.title.feeds.includes("CO"));
});

test("similarity can surface partial metadata support without treating unknown values as confirmed", () => {
  const paper = {
    mentions: { title: { metals: ["Co", "Mo"], supports: ["MgO"] }, abstract: { feeds: ["CH4"] } },
  };
  const query = {
    metals: new Set(["co", "mo"]), supports: new Set(["mgo"]), feeds: new Set(["ch4"]),
    temp: 900, time: 30, kind: "", role: "", mode: "near",
  };
  // Three of the five requested fields are mentioned, possibly in different passages.
  assert.ok(page.matchesMetadata(paper, query));
  assert.equal(page.matchesMetadata(paper, { ...query, mode: "exact" }), false);
  assert.equal(page.matchesMetadata(paper, { ...query, metals: new Set(["co", "fe"]) }), false);
  assert.equal(page.matchesMetadata(paper, { ...query, role: "growth" }), false);
});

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
  dom.initNumericFilter("temp", records);
  assert.equal(menu.any.value, "");
  const [common, more] = menu.groups;
  assert.deepEqual(common.values.map(o => o.value), ["900", "800", "500", "600", "650", "700"]);
  assert.deepEqual(more.values.map(o => o.value), ["750", "1020.5"]);
  assert.ok([...common.values, ...more.values].every(o => !o.defaultSelected));
});
