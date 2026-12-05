# CNT-litSight

> **From carbon nanotube papers to evidence-grounded, ML-ready experimental data.**  
> Literature-first today, patent-ready by design.

The project collected **3,360 metadata records** across sources, including updates to existing records. Deduplication linked them to **1,487 distinct publications**. As of the 30 July 2026 audit, **276 papers** had completed structured extraction, yielding **1,718 records** covering individual experiments and experimental series.

The two examples below illustrate how the extracted experimental data can support machine learning predictions.

**[Open the recipe explorer in your browser](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html)** · [Growth temperature demo](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html#temperature) · [Wall-type demo](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html#walls)

![Python](https://img.shields.io/badge/Python-3.11%2B-blue)
![Status](https://img.shields.io/badge/status-v0.1%20research%20preview-orange)
![Data model](https://img.shields.io/badge/data-run--level%208--table%20schema-brightgreen)
![Review](https://img.shields.io/badge/review-evidence--grounded-purple)

CNT synthesis papers contain valuable catalyst, reactor, gas-program, yield, and product-quality data—but those facts are scattered across prose, tables, figures, and supplementary files, and their definitions are often inconsistent.

**CNT-PatSight turns that literature into structured experimental records without breaking the link to the original evidence.**

[Quick Start](#quick-start) · [Benchmark](#benchmark-snapshot) · [Eight-Table Schema](#eight-table-data-model) · [Project Scope](docs/project_scope.md) · [Field Definitions](docs/field_definitions.md)

---

## Why this project exists

A normal literature search can tell you **which papers mention CNT synthesis**. It usually cannot reliably answer questions such as:

- Which Fe–Mo/MgO formulations were actually tested?
- What temperature, holding time, gas composition, and reactor stage produced each result?
- Does a reported “yield” mean mass gain, carbon yield, productivity, or conversion?
- Was the product SWCNT, DWCNT, or MWCNT, and how was that conclusion supported?
- Which values were explicitly reported, normalized, inferred, missing, or disputed?
- Can every database value be traced back to a page, section, table, figure, or quotation?

CNT-PatSight is designed around those questions.

### What makes it different

- **Run-level extraction** — one paper can contain many independent experimental runs.
- **Evidence-grounded records** — extracted facts remain linked to source evidence.
- **Explicit uncertainty** — missing, conflicting, approximate, and normalized values are not silently flattened.
- **Conservative screening** — relevance and extractability are evaluated separately.
- **Human-reviewable outputs** — the formal dataset is not a black-box LLM summary.
- **ML-ready architecture** — the reviewed eight-table database can be cleaned and exported to CSV or Parquet for modeling.

---

## Quick Start

Open the [recipe explorer](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html) to search **all 1,487 publications**. Start with a title, DOI or material. For a worked comparison, select **Load example**. The Fe + Mo on MgO, methane, 900 °C, 30 min recipe matches six extracted records from two papers. Select **View comparison** to inspect their experimental differences.

Dubey et al. report thin multi-walled tubes with outer diameters of 4–8 nm. El-Hendawy et al. report single-walled tubes for their Mo50 catalyst. The papers also report different methane flow rates of 1,000 sccm and 200 cm³/min, respectively. [Dubey et al.](https://doi.org/10.5714/CL.2012.13.2.099) · [El-Hendawy et al.](https://doi.org/10.1016/j.apsusc.2009.04.017)

To use the explorer offline, [download the repository ZIP](https://github.com/edwardwwwy/CNT-LitSight/archive/refs/heads/main.zip), extract it, and open `showcase/index.html` in your browser. The three views work without installing Python or running a server.

---

## Recipe explorer

*Which papers mention my recipe, and which ones report a matching experiment?* The [recipe explorer](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html) searches the full metadata collection of **1,487 publications**. All titles are indexed, and **1,198 publications** also have abstracts from which the index draws recipe clues. For **276 papers**, you can inspect **1,718 structured experimental and series records** alongside the paper citation.

For metals, support and carbon feed, type to narrow the suggestions or click the arrow to browse every option. Choose **Any** to clear that field.

| In the explorer | What to look for |
|---|---|
| Find a paper from its metadata | Search by title or DOI, or use recipe filters to find mentions in a title or abstract. Exact matching requires all the selected recipe terms. In similarity mode, a paper can appear with partial evidence, so you can see which conditions still need checking. Terms can appear in different experiments or in a discussion of earlier work. |
| Find a matching experiment | Extracted records link metals and support to the same catalyst and carbon feed, temperature and duration to the same process stage. Use **Exact match** to require the selected conditions or **Rank by similarity** to inspect nearby recipes and their reported values. |
| **View comparison** | Select two extracted records to compare catalyst, process conditions and reported product. Differences are highlighted. The process and product references give a section, page, table or figure when available. |

The metadata index identifies at least one material, temperature or duration in **839 publications**, including **630 without extracted runs**. For example, searching for methane and MgO finds Yang et al.’s paper on copper-promoted Ni/MgO from its title alone. Papers with no indexed recipe terms can still be found by title or by their recorded DOI. [Yang et al. (2014)](https://doi.org/10.1155/2014/547030)

[![The recipe explorer searches 1,487 publications and identifies which results have structured experimental records.](reports/figures/recipe_explorer.png)](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html)

<details>
<summary>Why are there experimental records for only 276 papers?</summary>

The other **1,211 publications** are searchable through their metadata. The source reviews and full-text registry explain their extraction status.

| Review outcome or next step | Publications |
|---|---:|
| Excluded during metadata screening | 423 |
| Reviewed for content and found to lack a qualifying original CNT growth run | 227 |
| Obtain the full text for records with no local article | 535 |
| Replace an abstract, preview or supplement with the complete article | 19 |
| Resolve a mismatch between the citation and the local document | 7 |

The 30 July audit recorded 231 papers as non-extractable. The individual reviews say that four of those decisions relied on abstracts or previews. The table counts those four among the 19 incomplete sources. This leaves **561 publications** to revisit if a complete, correctly identified article becomes available. How many will yield a recipe is still unknown.

</details>

## Machine learning with the extracted data

Each demo compares model predictions with what the authors actually reported. All scores come from papers held out of training, with each paper carrying equal weight. The model comparisons and individual predictions are available in your browser.

### 1. What growth temperature did the authors use?

Across **1,122 experiments from 186 papers**, a ridge regression model estimated the reported furnace temperature from the carbon feed, active metals, catalyst support and reactor. Its predictions were off by **109.8 °C** on average. Using the training papers’ weighted median temperature as a baseline gave a larger average error of **121.6 °C**.

The baseline came within **100 °C** of the reported value more often, though. It did so **65.8%** of the time, compared with **54.8%** for the recipe model. The demo shows both estimates alongside the temperature each paper reported.

**[Growth temperature predictions](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html#temperature)** · [Executed notebook](notebooks/growth_temperature.ipynb) · [Input data](notebooks/data/growth_temperature_features.csv)

![Held-out temperature predictions. The regression has lower mean absolute error, while the median baseline places more predictions within 100 °C.](reports/figures/growth_temperature.png)

### 2. Did the nanotubes grow with one wall or many?

In **397 experiments from 97 papers**, the authors reported single-walled nanotubes in 123 runs and multi-walled nanotubes in 274. A logistic regression classifier predicted the reported wall type from the growth temperature alone. Including the carbon feed and active metals raised **balanced accuracy from 68.7% to 76.0%**. That score gives equal weight to the two wall types.

![Temperature alone versus temperature, feed and metals. The chart shows balanced accuracy and recall for each wall type.](reports/figures/wall_type_comparison.png)

One paper shows both a correct prediction and a mistake. Cheung, Hafner and Lieber used iron and ethylene at **800 °C** in two experiments. The model predicted multi-walled tubes for both. Microscopy confirmed that prediction for electrodeposited iron at an ethylene flow of 10 sccm. With colloidal iron oxide at 2 sccm, the authors found single-walled tubes. The two runs looked identical to the model because its inputs omitted catalyst preparation and gas flow rate. [Original microscope images, Figures 2b and 2d](https://pmc.ncbi.nlm.nih.gov/articles/PMC18098/#F2)

**[Single- vs. multi-walled predictions](https://htmlpreview.github.io/?https://github.com/edwardwwwy/CNT-LitSight/blob/main/showcase/index.html#walls)** · [Executed notebook](notebooks/wall_type_classification.ipynb) · [Input data](notebooks/data/wall_type_features.csv)

---

## Pipeline overview

```mermaid
flowchart LR
    A[Metadata APIs] --> B[Normalize & deduplicate]
    B --> C[A/B/C/M/R screening]
    C --> D[Acquire legal full text]
    D --> E[Parse text, tables, captions & figures]
    E --> F[GPT-5.6 Sol multimodal extraction]
    F --> G[Eight-table validation]
    G --> H[Evidence review]
    H --> I[Formal research dataset]
    I --> J[CSV / Parquet for ML]
    I --> K[Optional nanopublication export]
```

The project separates three concerns that are often mixed together:

1. **Discovery:** find and prioritize relevant literature.
2. **Extraction:** convert experimental content into a stable schema.
3. **Formalization:** verify evidence, units, run boundaries, and unresolved issues before data becomes formal.


### Multimodal AI-assisted extraction

The current workflow uses **GPT-5.6 Sol** as the primary multimodal model for interpreting scientific text, tables, figures, captions, and experimental context.

The model proposes structured records and evidence links, but its output is not accepted automatically. Each package remains subject to schema validation, unit checks, run-boundary checks, evidence coverage checks, issue logging, and independent review.

This design treats the model as an extraction and reasoning component—not as the final authority.

---

## Benchmark snapshot

The frozen public screening benchmark is dated **2026-07-16**.

| Metric | Result |
|---|---:|
| Normalized metadata corpus | **1,487 records** |
| Stratified manual review | **120 / 120** |
| Tier-A precision | **95.74%** |
| Weighted Tier-A+B target recall estimate | **90.56%** |
| Tier-R false exclusions in reviewed sample | **0 / 25** |
| Deduplication audit | **23 decisions; no sampled errors found** |

Full machine-readable results: [`data/review/screening_benchmark/benchmark_metrics.json`](data/review/screening_benchmark/benchmark_metrics.json)

> **Important:** these numbers evaluate metadata screening and deduplication. They are not claims about end-to-end PDF parsing or experimental fact-extraction accuracy.

---

## Eight-table data model

The central design principle is simple:

> **A paper is a source; an experiment is a run; every important value should remain traceable.**

| Table | What it stores |
|---|---|
| `source_master` | Paper or patent identity, DOI, publication metadata, file state, and review state |
| `source_run` | Individual experimental runs and their extraction status |
| `catalyst_system` | Active metals, support, precursor, preparation, thermal treatment, composition, and structural properties |
| `reactor_process_gas` | Reactor type, stage sequence, temperature, pressure, time, and gas program |
| `yield_quality` | Original yield definition, normalized values, CNT type, morphology, Raman, TGA, diameter, and post-treatment |
| `cost_scale_review` | Demonstrated scale, continuous operation, catalyst lifetime, cost facts, and industrial-review fields |
| `evidence_index` | Source locator, quotation or evidence summary, confidence, target record, and value status |
| `review_issue_log` | Conflicts, missing critical facts, extraction warnings, and review decisions |

Authoritative schema:

- [`config/schema.json`](config/schema.json)
- [`config/field_dictionary.csv`](config/field_dictionary.csv)
- [`docs/field_definitions.md`](docs/field_definitions.md)

### Why not train directly from RDF or nanopublications?

The eight tables are the authoritative research database because they are easier to inspect, clean, join, and export.

Typical ML preparation:

```text
eight tables
→ join by run_id
→ normalize units
→ split mixed fields
→ encode categories
→ represent missingness
→ build X / y
→ export CSV or Parquet
```

Nanopublications are kept as an **optional provenance and publishing layer**, not as a replacement for the main database.

---

## Example research questions

Once enough reviewed runs are available, the dataset can support questions such as:

- How does Mo incorporation change CNT yield and diameter in Fe/MgO systems?
- Which catalyst-support combinations remain active at high methane-CVD temperatures?
- How do heating, growth, and cooling gas stages affect reproducibility?
- Which reported yield metrics are actually comparable?
- Which experimental conditions favor SWCNT, DWCNT, or MWCNT products?
- Which literature records contain enough quantitative data for regression, Bayesian optimization, or active learning?
- How do company experiments compare with process windows reported in the literature?

The project does **not** assume that literature values are automatically comparable. Yield definitions, reactor scales, sampling methods, and characterization standards remain explicit.

