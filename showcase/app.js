"use strict";
const byId = id => document.getElementById(id);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
const num = value => Number.isFinite(value) ? value.toLocaleString("en-US", {maximumFractionDigits: 1}) : "—";
const recipeNumber = value => Number.isFinite(value) ? String(value) : "—";
const counted = (value, singular) => num(value) + " " + singular + (value === 1 ? "" : "s");
const percent = value => (100 * value).toFixed(1) + "%";
const metric = (value, label) => '<div class="metric"><b>' + num(value) + '</b><span>' + esc(label) + '</span></div>';
const pctCell = value => '<td class="score">' + percent(value) + '<span class="spark" aria-hidden="true"><i style="width:' + percent(value) + '"></i></span></td>';
const external = (url, title) => /^https?:\/\//i.test(url ?? "")
  ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(title) + '</a>' : esc(title);
const textList = list => (list ?? []).join(" + ") || "Unspecified";
const stageName = stage => stage.name?.replaceAll("_", " ") || "Unspecified";
const stageNames = {growth: "Growth", preparation: "Preparation or pretreatment", post: "Post-treatment", other: "Other stage"};
const kindNames = {experiment: "Single run or control", campaign: "Series or summary", other: "Other record"};
const doiUrl = paper => /^10\.\d{4,9}\//.test(paper.doi ?? "")
  ? "https://doi.org/" + paper.doi : (/^https:\/\/openalex\.org\/W\d+$/.test(paper.url ?? "") ? paper.url : "");
const shown = new Map();
let matches = [], selected = [], limit = 8, queryMode = "exact", evidenceFilter = "all";
const aliases = {
  methane:"ch4","甲烷":"ch4",ethylene:"c2h4","乙烯":"c2h4",acetylene:"c2h2","乙炔":"c2h2",
  "氧化镁":"mgo",magnesia:"mgo","氧化铝":"al2o3",alumina:"al2o3","二氧化硅":"sio2",silica:"sio2",
  iron:"fe",cobalt:"co",nickel:"ni",molybdenum:"mo","铁":"fe","钴":"co","镍":"ni","钼":"mo"
};
function norm(value) {
  const key = String(value).normalize("NFKC").trim().toLowerCase();
  return aliases[key] ?? key;
}
function terms(value) {
  return new Set(value.split(/[+,;/，、；]+/).map(norm).filter(Boolean));
}
function overlap(wanted, actual) {
  const found = new Set((actual ?? []).map(norm));
  const shared = [...wanted].filter(k => found.has(k)).length;
  return shared / new Set([...wanted, ...found]).size;
}
function numericFit(wanted, actual, span) {
  return Number.isFinite(actual) ? Math.max(0, 1 - Math.abs(wanted - actual) / span) : 0;
}
function readQuery() {
  const optionalNumber = id => byId(id).value === "" ? null : Number(byId(id).value);
  return {publication: byId("publication").value.trim(), metals: terms(byId("metals").value.replace(/[-–—\s]+/g, "+")), supports: terms(byId("support").value),
    feeds: terms(byId("feed").value), temp: optionalNumber("temp"), time: optionalNumber("time"),
    kind: byId("kind").value, role: byId("stage").value, mode: byId("mode").value};
}
function bestStageMatch(recipe, query) {
  if (query.kind && query.kind !== recipe.kind) return null;
  let best = null;
  const stages = recipe.stages.length ? recipe.stages : [{}];
  for (const stage of stages) {
    if (query.role && stage.role !== query.role) continue;
    const catalysts = stage.catalystIndices === undefined
      ? recipe.catalysts : stage.catalystIndices.map(index => recipe.catalysts[index]);
    for (const catalyst of catalysts.length ? catalysts : [{}]) {
      const scores = [];
      if (query.metals.size) scores.push(overlap(query.metals, catalyst.metals));
      if (query.supports.size) scores.push(overlap(query.supports, catalyst.supports));
      if (query.feeds.size) {
        const shared = overlap(query.feeds, stage.feeds);
        scores.push(stage.feedMode ? shared * 0.5 : shared);
      }
      if (query.temp !== null) scores.push(numericFit(query.temp, stage.temp, 200));
      if (query.time !== null) scores.push(numericFit(query.time, stage.time, 60));
      const score = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 1;
      if (score < (query.mode === "exact" ? 1 : 0.6)) continue;
      if (best === null || score > best.score) best = {catalyst, stage, score};
    }
  }
  return best;
}
function initMaterialPicker(id, values) {
  const input = byId(id), picker = input.closest(".material-picker");
  const list = byId(input.getAttribute("aria-controls")), button = picker.querySelector("button");
  const choices = ["", ...new Set(values.filter(Boolean).sort())];
  let fullList = false, active = null;

  function setOpen(open) {
    list.hidden = !open;
    input.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-expanded", String(open));
    input.removeAttribute("aria-activedescendant");
    active = null;
  }
  function show(all) {
    fullList = all;
    const query = norm(input.value);
    const visible = all ? choices : choices.filter(value => norm(value || "Any").includes(query));
    list.replaceChildren(...visible.map((value, i) => {
      const option = document.createElement("li");
      option.id = list.id + "-" + i;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.dataset.value = value;
      option.textContent = value || "Any";
      return option;
    }));
    setOpen(visible.length > 0);
    list.scrollTop = 0;
  }
  function choose(option) {
    input.value = option.dataset.value;
    input.focus({preventScroll: true});
    setOpen(false);
  }

  input.addEventListener("input", () => show(false));
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape" && !list.hidden) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Enter" && active) {
      event.preventDefault();
      choose(active);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (event.altKey || list.hidden) show(event.altKey || !input.value);
      if (list.hidden) return;
      const next = event.key === "ArrowDown"
        ? active?.nextElementSibling ?? active ?? list.firstElementChild
        : active?.previousElementSibling ?? active ?? list.lastElementChild;
      active?.setAttribute("aria-selected", "false");
      active = next;
      active.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", active.id);
      active.scrollIntoView({block: "nearest"});
    }
  });
  button.addEventListener("click", () => {
    input.focus({preventScroll: true});
    if (fullList && !list.hidden) setOpen(false);
    else show(true);
  });
  list.addEventListener("mousedown", event => {
    if (event.target.closest('[role="option"]')) event.preventDefault();
  });
  list.addEventListener("click", event => {
    const option = event.target.closest('[role="option"]');
    if (option) choose(option);
  });
  picker.addEventListener("focusout", event => {
    if (!picker.contains(event.relatedTarget)) setOpen(false);
  });
  input.form.addEventListener("reset", () => setOpen(false));
  input.form.addEventListener("submit", () => {
    if (norm(input.value) === "any") input.value = "";
    setOpen(false);
  });
}
function initNumericFilter(id, recipes, mentionedValues = []) {
  const counts = new Map();
  for (const recipe of recipes) {
    const values = new Set(recipe.stages.map(stage => stage[id]).filter(Number.isFinite));
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + recipe.count);
  }
  const ranked = [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || a - b);
  const select = byId(id);
  select.add(new Option("Any", ""));
  for (const [label, values] of [
    ["Most common", ranked.slice(0, 6)],
    ["Other reported values", [...new Set([...ranked.slice(6), ...mentionedValues.filter(v => !counts.has(v))])].sort((a, b) => a - b)]
  ]) {
    if (!values.length) continue;
    const group = document.createElement("optgroup");
    group.label = label;
    for (const value of values) {
      group.append(new Option(String(value), String(value)));
    }
    select.append(group);
  }
}
function matchesPublication(paper, id, text) {
  const needle = text.trim().normalize("NFKC").toLowerCase();
  if (!needle) return true;
  const doi = needle.replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/, "");
  if (doi.startsWith("10.")) return (paper.doi ?? "").toLowerCase().includes(doi);
  if (id.toLowerCase() === needle) return true;
  const words = s => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? [];
  const wanted = words(needle), title = words(paper.title);
  return wanted.length > 0 && wanted.every(word => title.includes(word));
}
function metadataCoverage(paper, query) {
  const mentions = paper.mentions;
  let total = 0;
  const missing = [];
  for (const [field, label] of [["metals","metals"],["supports","support"],["feeds","feed"],["temp","°C"],["time","min"]]) {
    const wanted = query[field];
    if (wanted == null || wanted.size === 0) continue;
    total++;
    const values = [...(mentions?.title?.[field] ?? []), ...(mentions?.abstract?.[field] ?? [])];
    if (typeof wanted === "number") {
      if (!values.includes(wanted)) missing.push(recipeNumber(wanted) + " " + label);
    } else {
      const found = new Set(values.map(norm));
      const absent = [...wanted].filter(value => !found.has(value));
      if (absent.length) missing.push(label + " (" + absent.join(" + ") + ")");
    }
  }
  return {total, confirmed: total - missing.length, missing};
}
function matchesMetadata(paper, query, coverage = metadataCoverage(paper, query)) {
  if (query.role || query.kind) return false;
  if (!coverage.total) return true;
  return coverage.confirmed / coverage.total >= (query.mode === "near" ? 0.6 : 1);
}
function search() {
  const db = window.CNT_RECIPE_INDEX, catalogue = window.CNT_METADATA_INDEX.papers;
  const query = readQuery();
  queryMode = query.mode;
  limit = 8;
  evidenceFilter = "all";
  const papers = new Map();
  shown.clear();
  db.recipes.forEach((recipe, id) => {
    const choice = bestStageMatch(recipe, query);
    if (!choice) return;
    const item = {...choice, id, recipe, paper: catalogue[recipe.paper]};
    if (!papers.has(recipe.paper)) papers.set(recipe.paper, []);
    papers.get(recipe.paper).push(item);
  });
  matches = [];
  for (const [id,paper] of Object.entries(catalogue)) {
    if (!matchesPublication(paper, id, query.publication)) continue;
    const items = papers.get(id) ?? [];
    const coverage = metadataCoverage(paper, query);
    const metadataMatch = matchesMetadata(paper, query, coverage);
    if (!items.length && !metadataMatch) continue;
    items.sort((a,b) => b.score-a.score || Number(!!b.recipe.note)-Number(!!a.recipe.note) || a.id-b.id);
    for (const item of items) shown.set(item.id, item);
    matches.push({id, paper, items, coverage, metadataMatch});
  }
  const hasRecipeFilters = query.metals.size || query.supports.size || query.feeds.size || query.temp !== null || query.time !== null || query.kind || query.role;
  matches.sort((a,b) => {
    if (hasRecipeFilters) {
      if (!!a.items.length !== !!b.items.length) return a.items.length ? -1 : 1;
      const score = a.items.length ? b.items[0].score - a.items[0].score : b.coverage.confirmed - a.coverage.confirmed;
      if (score) return score;
    }
    return (Number(b.paper.year) || 0) - (Number(a.paper.year) || 0) || a.paper.title.localeCompare(b.paper.title);
  });
  const runCount = [...shown.values()].reduce((total, item) => total + item.recipe.count, 0);
  byId("result-count").textContent = counted(matches.length, "publication") + " · " + counted(runCount, "extracted record");
  const chips = ["publication","metals","support","feed"].map(id => byId(id).value.trim()).filter(Boolean);
  if (query.temp !== null) chips.push(recipeNumber(query.temp) + " °C");
  if (query.time !== null) chips.push(recipeNumber(query.time) + " min");
  if (query.kind) chips.push(kindNames[query.kind]);
  if (query.role) chips.push(stageNames[query.role]);
  byId("applied").innerHTML = chips.map(c => '<span class="chip">' + esc(c) + '</span>').join("");
  selected = [];
  if (query.mode === "exact" && matches.length >= 2 && matches.every(result => result.items[0]?.recipe.note)) {
    selected = matches.slice(0,2).map(result => result.items[0]);
  }
  byId("metadata-scope").hidden = !(query.kind || query.role);
  renderPapers();
  renderComparison();
}
function temperatureText(s) {
  if (s.temp != null) return recipeNumber(s.temp);
  if (s.tempRange) return s.tempRange.map(recipeNumber).join("–");
  return "—";
}
function feedText(stage) {
  if (stage.feedMode === "sequence") return textList(stage.feeds) + " (sequential feeds, see paper for order)";
  if (stage.feedMode === "alternatives") return (stage.feeds ?? []).join(" / ") + " (alternative feeds)";
  return textList(stage.feeds);
}
function stageText(s) {
  return [feedText(s), temperatureText(s) === "—" ? "Temperature unspecified" : temperatureText(s) + " °C",
    s.time == null ? "Duration unspecified" : recipeNumber(s.time) + " min"].join(" · ");
}
function itemBlock(item) {
  const r = item.recipe;
  const selectedHere = selected.some(x => x.id === item.id);
  const conditions = [stageNames[item.stage.role] ?? "Stage unclassified", textList(item.catalyst.metals), textList(item.catalyst.supports), stageText(item.stage)].join(" · ");
  const program = r.stages.length > 1 ? '<details><summary class="details-summary">View all ' +
    r.stages.length + ' process stages</summary><ol class="stage-list">' + r.stages.map(stage =>
    '<li>' + esc(stageName(stage)) + ' · ' + esc(stageText(stage)) + '</li>').join("") + '</ol></details>' : "";
  return '<div class="run"><p class="run-line">' + esc(conditions) + '</p><p class="result-note">Reported product: <b>' +
    esc(r.product || "Product unclassified") + '</b>' + (r.note ? ' · ' + esc(r.note) : "") + '</p><div class="actions">' +
    '<button class="small-button" type="button" data-compare="' + item.id + '" aria-pressed="' + selectedHere + '">' +
    (selectedHere ? "Selected for comparison" : "Compare") + '</button><span class="count">' + esc(kindNames[r.kind] ?? r.kind) +
    (r.count > 1 ? ' · ' + num(r.count) + ' records share this summary' : '') + '</span></div>' + program + '</div>';
}
function metadataNotes(result) {
  const {id, paper, coverage} = result;
  const notes = [];
  for (const [field, label] of [["title", "Title"], ["abstract", "Abstract"]]) {
    const mentions = paper.mentions?.[field] ?? {};
    const tags = [...(mentions.metals ?? []), ...(mentions.supports ?? []), ...(mentions.feeds ?? []),
      ...(mentions.temp ?? []).map(value => recipeNumber(value) + " °C"), ...(mentions.time ?? []).map(value => recipeNumber(value) + " min")];
    if (tags.length) notes.push('<p><b>' + label + ' mentions</b> ' + esc([...new Set(tags)].join(" · ")) + '</p>');
  }
  if (coverage.total) {
    notes.push('<p><b>Metadata coverage</b> ' + coverage.confirmed + ' of ' + counted(coverage.total, 'recipe field') + ' confirmed as mentions.</p>');
  }
  if (coverage.missing.length) notes.push('<p><b>Unconfirmed</b> ' + esc(coverage.missing.join(" · ")) + '</p>');
  if (!result.items.length) {
    const status = window.CNT_RECIPE_INDEX.papers[id]
      ? "No extracted record in this publication matches these filters." : "No extracted experiment in this index.";
    notes.push('<p class="metadata-status">' + status + '</p>');
  }
  if (paper.hasAbstract === false) notes.push('<p>No abstract was available in the metadata snapshot.</p>');
  return '<div class="metadata-mentions">' + notes.join("") + '</div>';
}
function renderPapers() {
  const records = matches.filter(result => result.items.length).length;
  const counts = {all: matches.length, records, metadata: matches.length - records};
  byId("evidence-filters").querySelectorAll("button").forEach(button => {
    button.querySelector("span").textContent = num(counts[button.dataset.evidence]);
    button.setAttribute("aria-pressed", String(button.dataset.evidence === evidenceFilter));
  });
  const results = evidenceFilter === "all" ? matches : matches.filter(r => Boolean(r.items.length) === (evidenceFilter === "records"));
  byId("paper-list").innerHTML = results.slice(0,limit).map(result => {
    const {id, paper, items} = result, lead = items[0], link = doiUrl(paper);
    const title = link ? '<a class="paper-title" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' +
      esc(paper.title) + ' ↗</a>' : '<span class="paper-title">' + esc(paper.title) + '</span>';
    const extra = items.length > 1 ? '<details><summary class="details-summary">More conditions from this paper (' +
      (items.length - 1) + ')</summary>' + items.slice(1).map(itemBlock).join("") + '</details>' : "";
    let label = "Publication metadata";
    if (lead) label = queryMode === "near" && result.coverage.total ? "Record similarity " + percent(lead.score) : "Extracted record";
    const evidence = lead ? "records" : "metadata";
    const mentionDetails = lead && result.metadataMatch && result.coverage.total
      ? '<details><summary class="details-summary">Title and abstract evidence</summary>' + metadataNotes(result) + '</details>' : '';
    return '<article class="paper-card" data-source-id="' + esc(id) + '" data-evidence="' + evidence + '"><div class="paper-head"><div><p class="paper-meta">' +
      esc([paper.year,paper.type?.replaceAll("_"," "),paper.doi].filter(Boolean).join("  /  ") || id) +
      '</p>' + title + '</div><span class="match-label">' + label + '</span></div>' +
      (lead ? itemBlock(lead) + extra + mentionDetails : metadataNotes(result)) + '</article>';
  }).join("") || '<p class="empty">No publications match this view. Try All results, a broader title search or fewer recipe filters.</p>';
  byId("more").hidden = results.length <= limit;
}
function toggleComparison(id) {
  const existing = selected.findIndex(item => item.id === id);
  if (existing >= 0) selected.splice(existing,1);
  else {
    if (selected.length === 2) selected.shift();
    selected.push(shown.get(id));
  }
  document.querySelectorAll("[data-compare]").forEach(b => {
    const active = selected.some(x => x.id === Number(b.dataset.compare));
    b.setAttribute("aria-pressed",String(active));
    b.textContent = active ? "Selected for comparison" : "Compare";
  });
  renderComparison();
}
function renderComparison() {
  const area = byId("compare-area");
  area.hidden = !selected.length;
  byId("go-comparison").hidden = !selected.length;
  if (!selected.length) return;
  const lines = [
    ["Active metals", x => textList(x.catalyst.metals)], ["Support", x => textList(x.catalyst.supports)],
    ["Process stage", x => stageName(x.stage)], ["Carbon feed",x => feedText(x.stage)],
    ["Temperature (°C)",x => temperatureText(x.stage)], ["Duration (min)",x => recipeNumber(x.stage.time)],
    ["Product",x => x.recipe.product || "Unclassified"], ["Experimental details",x => x.recipe.note || "See paper"],
    ["Process reference",x => x.stage.locator || "Unspecified"], ["Product reference",x => x.recipe.locator || "Unspecified"]
  ];
  const head = selected.map(x => '<th>' + external(doiUrl(x.paper),x.paper.title) + '</th>').join("");
  const body = lines.map(([label,get]) => {
    const values = selected.map(get), diff = values.length === 2 && values[0] !== values[1];
    return '<tr' + (diff ? ' class="diff"' : '') + '><th scope="row">' + label + '</th>' +
      values.map(v => '<td>' + esc(v) + '</td>').join("") + '</tr>';
  }).join("");
  byId("compare-table").innerHTML = '<p class="note">Shading marks differences between the two records. Selecting a third experiment replaces the first.</p><div class="scroll-table"><table><thead><tr><th>Field</th>' +
    head + '</tr></thead><tbody>' + body + '</tbody></table></div>';
}
function initRecipes(db) {
  const catalogue = Object.values(window.CNT_METADATA_INDEX.papers);
  const mentions = catalogue.flatMap(p => [p.mentions.title, p.mentions.abstract]);
  const indexedValues = field => mentions.flatMap(m => m[field] ?? []);
  byId("recipe-metrics").innerHTML = metric(catalogue.length,"publications") + metric(db.stats.papers,"papers with records") + metric(db.stats.runs,"extracted records");
  initNumericFilter("temp", db.recipes, indexedValues("temp"));
  initNumericFilter("time", db.recipes, indexedValues("time"));
  const cats = db.recipes.flatMap(r => r.catalysts);
  initMaterialPicker("metals",[...cats.map(c => (c.metals ?? []).join(" + ")), ...indexedValues("metals")]);
  initMaterialPicker("support",[...cats.flatMap(c => c.supports ?? []), ...indexedValues("supports")]);
  initMaterialPicker("feed",[...db.recipes.flatMap(r => r.stages.flatMap(s => s.feeds ?? [])), ...indexedValues("feeds")]);
  byId("recipe-form").addEventListener("submit", e => { e.preventDefault(); search(); });
  byId("preset").addEventListener("click", () => {
    byId("recipe-form").reset();
    const example = {metals: "Fe + Mo", support: "MgO", feed: "CH4", temp: "900", time: "30", kind: "experiment", stage: "growth"};
    for (const [id, value] of Object.entries(example)) byId(id).value = value;
    search();
  });
  byId("clear").addEventListener("click", () => {
    byId("recipe-form").reset();
    search();
  });
  byId("more").addEventListener("click", () => {limit += 8; renderPapers();});
  byId("evidence-filters").addEventListener("click", e => {
    const button = e.target.closest("button[data-evidence]");
    if (!button) return;
    evidenceFilter = button.dataset.evidence;
    limit = 8;
    renderPapers();
  });
  byId("paper-list").addEventListener("click", e => {
    const btn = e.target.closest("[data-compare]");
    if (btn) toggleComparison(Number(btn.dataset.compare));
  });
  byId("empty-comparison").addEventListener("click", () => {selected=[]; renderComparison(); renderPapers();});
  byId("go-comparison").addEventListener("click", () => byId("compare-area").scrollIntoView({block:"start"}));
  search();
}


function initWalls(db) {
  byId("wall-metrics").innerHTML = metric(db.cohort.papers,"held-out papers") + metric(db.cohort.runs,"runs");
  byId("wall-score").innerHTML = '<div class="scroll-table"><table><thead><tr><th>Metric</th><th>Temperature only</th><th>Temperature + feed + metals</th></tr></thead><tbody>' +
    [["Balanced accuracy","balancedAccuracy"],["SWCNT recall","recallSWCNT"],["MWCNT recall","recallMWCNT"]].map(([label,field]) =>
      '<tr><th scope="row">' + label + '</th>' + pctCell(db.models.temperature[field]) + pctCell(db.models.full[field]) + '</tr>').join("") + '</tbody></table></div>';
  byId("funnel").innerHTML = '<table><thead><tr><th>Inclusion criterion</th><th>Records</th><th>Papers</th></tr></thead><tbody>' +
    db.funnel.map(step => '<tr><th scope="row">' + esc(step.label) + '</th><td>' + num(step.runs) + '</td><td>' + num(step.papers) + '</td></tr>').join("") + '</tbody></table>';
  function showCases() {
    const key = byId("wall-model").value;
    byId("case-list").innerHTML = db.cases.map(c => '<div class="case"><h3>' +
      external(c.url,c.paper + ' · ' + c.year) + '</h3><p class="note">' + esc(c.sharedConditions) +
      '</p><div class="scroll-table"><table class="case-table"><thead><tr><th>Conditions and source figure</th><th>Observed</th><th>Predicted</th><th>SWCNT score</th></tr></thead><tbody>' +
      c.experiments.map(e => {
        const prediction = e[key], hit = prediction.prediction === e.actual;
        return '<tr><td>' + esc(e.condition) + '<br>' + external(c.figureUrl,e.locator) +
          '</td><td>' + esc(e.actual) + '</td><td class="' + (hit ? "case-yes" : "case-no") + '">' +
          esc(prediction.prediction) + (hit ? " · correct" : " · incorrect") + '</td><td>' + prediction.score.toFixed(3) + '</td></tr>';
      }).join("") + '</tbody></table></div></div>').join("");
  }
  byId("wall-model").addEventListener("change",showCases);
  showCases();
}
const featureLabels = {
  feed_methane:"Methane",feed_acetylene:"Acetylene",feed_ethylene:"Ethylene",feed_alcohol:"Alcohol",feed_aromatic:"Aromatic feed",
  feed_polymer:"Polymer",feed_ethane:"Ethane",feed_carbon_monoxide:"CO",metal_Fe:"Fe",metal_Co:"Co",metal_Ni:"Ni",
  metal_Mo:"Mo",metal_Cu:"Cu",reactor_floating_or_aerosol:"Floating catalyst / aerosol",reactor_plasma:"Plasma",reactor_filament:"Hot filament",
  reactor_fluidized:"Fluidized bed",reactor_fixed_bed:"Fixed bed",reactor_flame:"Flame",reactor_tubular:"Tube furnace",
  support_silica_or_quartz:"Silica / quartz",support_alumina:"Al₂O₃",support_magnesia:"MgO",support_silicon:"Silicon",support_zeolite:"Zeolite"
};
function initTemperature(db) {
  byId("temp-metrics").innerHTML = metric(db.counts.papers,"held-out papers") + metric(db.counts.runs,"held-out runs");
  const metrics = db.metrics;
  byId("temp-score").innerHTML = '<table><thead><tr><th>Model</th><th>Mean absolute error</th><th>Within ±100 °C</th></tr></thead><tbody>' +
    [["Training median",metrics.median],["Ridge",metrics.ridge]].map(([label,m]) => '<tr><th scope="row">' + label +
      '</th><td class="score">' + m.maeC.toFixed(1) + ' °C</td>' + pctCell(m.within100) + '</tr>').join("") + '</tbody></table>';
  const tolerance = byId("tolerance");
  tolerance.innerHTML = db.errorBands.map(b => '<option value="' + b.upperC + '">±' + b.upperC + ' °C</option>').join("");
  tolerance.value = "100";
  function renderBand() {
    const band = db.errorBands.find(b => b.upperC === Number(tolerance.value));
    byId("band-chart").innerHTML = [["Median",band.median],["Ridge",band.ridge]].map(([label,v]) =>
      '<div class="band"><span>' + label + '</span><div class="track"><i style="width:' + percent(v) +
      '"></i></div><b>' + percent(v) + '</b></div>').join("");
  }
  tolerance.addEventListener("change",renderBand);renderBand();
  const foldSelect = byId("fold");
  foldSelect.innerHTML = db.folds.map((f,i) => '<option value="' + i + '">' + esc(f.paper) + ' · ' + counted(f.runs, 'run') + '</option>').join("");
  function renderFold() {
    const f = db.folds[Number(foldSelect.value)];
    byId("fold-eval").innerHTML = '<div class="fold-table"><table><thead><tr><th>Reported (°C)</th><th>Ridge (°C)</th><th>Baseline (°C)</th><th>Runs</th></tr></thead><tbody>' +
      f.observed.map((obs,i) => '<tr><td>' + num(obs) + '</td><td>' + num(f.ridge[i]) + '</td><td>' + num(f.medianC) + '</td><td>' + num(f.weights[i]) + '</td></tr>').join("") +
      '</tbody></table></div>';
  }
  const firstSeries = db.folds.findIndex(f => new Set(f.observed).size >= 3 && f.observed.length <= 12);
  foldSelect.selectedIndex = Math.max(firstSeries,0);
  foldSelect.addEventListener("change",renderFold);renderFold();
  const profileSelect = byId("profile");
  profileSelect.innerHTML = db.model.profiles.map((p,i) => '<option value="' + i + '">' +
    esc(p.on.length ? p.on.map(k => featureLabels[k] ?? k).join(" · ") : "No listed feature present") + ' (' + counted(p.runs, 'run') + ')</option>').join("");
  function renderProfile() {
    const p = db.model.profiles[Number(profileSelect.value)];
    byId("profile-values").innerHTML = metric(p.estimateC,"Full-data estimate (°C)") + metric(p.medianC,"Reported median (°C)") +
      '<div class="metric"><b>' + num(p.minC) + '–' + num(p.maxC) + '</b><span>Reported range (°C)</span></div>';
    byId("profile-count").textContent = 'This profile occurs in ' + counted(p.runs, 'run') + ' across ' + counted(p.papers, 'paper') + '. The estimate here uses all eligible papers. The scores above use only held-out predictions.';
  }
  profileSelect.addEventListener("change",renderProfile);renderProfile();
}
function changeView() {
  const hash = location.hash.slice(1);
  const key = ["recipes","temperature","walls"].includes(hash) ? hash : "recipes";
  for (const section of document.querySelectorAll(".view")) section.hidden = section.id !== key;
  for (const link of document.querySelectorAll("nav a")) {
    if (link.hash === "#" + key) link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  }
  document.title = document.querySelector("#" + key + " h1").textContent + " · CNT-LitSight";
  window.scrollTo(0, 0);
}
for (const [id,db,init] of [
  ["recipes",window.CNT_METADATA_INDEX && window.CNT_RECIPE_INDEX,initRecipes],["temperature",window.CNT_TEMPERATURE,initTemperature],["walls",window.CNT_WALLS,initWalls]
]) {
  if (db) init(db);
  else byId(id).insertAdjacentHTML("afterbegin",'<p class="empty">A data file is missing. Extract the complete showcase folder and reopen index.html.</p>');
}
window.addEventListener("hashchange",changeView);
changeView();
