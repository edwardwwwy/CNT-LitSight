# CNT-LitSight

Which papers tested the same carbon nanotube recipe, and did they grow the same kind of tube? CNT-LitSight indexes **1,718 synthesis records from 276 papers**. Enter a recipe to compare what different groups reported, down to the source table or figure where available. Two notebooks use the extracted conditions to estimate growth temperature and classify single- and multi-walled nanotubes in held-out papers.

## Try the offline explorer

1. [Download the repository ZIP](https://github.com/edwardwwwy/CNT-LitSight/archive/refs/heads/main.zip) or choose **Code → Download ZIP** on GitHub.
2. Extract the whole archive, open the extracted folder, and double-click `showcase/index.html`. GitHub displays the HTML source when you click that file online.
3. The three views run locally in your browser. The archive includes the data, so you can use the explorer offline without installing Python or starting a server. Opening a source article requires internet access.

| View | Coverage | What to try |
|---|---:|---|
| Recipe comparison | 1,718 records · 276 papers | Choose a catalyst and feed, then pick a common temperature and duration from the menus. Compare exact matches or rank nearby recipes. |
| Growth temperature | 1,122 experiments · 186 papers | Inspect a held-out paper's reported temperatures, model predictions and baseline errors. |
| Wall type | 397 experiments · 97 papers | Switch between two classifiers and check a correct prediction and an error against the authors' microscopy. |

### One recipe, two products

The explorer opens with **Fe + Mo on MgO, methane, 900 °C, 30 min**. Six records from two papers match. The side-by-side comparison shows why the other experimental details matter.

| Paper and sample | What differed | Reported product |
|---|---|---|
| Dubey et al., SG-2 | Catalyst prepared under argon. Methane flow of 1,000 sccm. | Thin multi-walled tubes, 4–8 nm in outer diameter. [Original paper](https://doi.org/10.5714/CL.2012.13.2.099) |
| El-Hendawy et al., Mo50 | Fe and Mo in a 50:50 molar ratio. Methane flow of 200 cm³/min. | Single-walled tubes, with radial breathing modes in the Raman spectrum. [Original paper](https://doi.org/10.1016/j.apsusc.2009.04.017) |

![The recipe explorer showing the six matching records from two papers and their reported products.](reports/figures/recipe_explorer.png)

## What the models learned

Both notebooks hold out **one whole paper at a time**. This keeps related runs from the same publication together and tests whether the model transfers to an unseen paper. Each paper contributes equal total weight to the reported metrics.

### Recovering a reported growth temperature

For each held-out paper, we hide its reported temperatures and use 25 indicators of carbon feed, active metals, reactor and support to estimate the authors' growth setpoints. Of 1,323 individual experimental runs, 1,234 have one qualifying growth stage. Of those, **1,122 report a single numerical setpoint** and enter the evaluation. [Executed notebook](notebooks/growth_temperature.ipynb) · [Grouped input data](notebooks/data/growth_temperature_features.csv)

| Held-out result | Training papers' weighted median | Ridge regression |
|---|---:|---:|
| Mean absolute error | 121.6 °C | **109.8 °C** |
| Predictions within ±100 °C | **65.8%** | 54.8% |

Ridge regression reduces mean absolute error by about **12 °C**. The median baseline lands within ±100 °C more often. There is also a limit to what these inputs can identify. In 55 groups within individual papers, 569 runs share the same encoded conditions even though the authors used more than one temperature. The explorer shows the observed range for each process profile. These results describe published setpoints and cannot establish an optimal growth temperature.

![Paper-weighted errors and share of held-out temperature predictions within each tolerance.](reports/figures/growth_temperature.png)

### Classifying single-walled and multi-walled tubes

The wall-type task requires an explicit single-walled (SWCNT) or multi-walled (MWCNT) label, one growth-temperature setpoint, a carbon source and an active-metal entry. That leaves **123 SWCNT and 274 MWCNT runs**. Two logistic regressions use the same held-out papers. Adding feedstock and active-metal indicators to temperature raises balanced accuracy (the average of the two class recalls) from **68.7% to 76.0%**. [Executed notebook](notebooks/wall_type_classification.ipynb) · [Grouped input data](notebooks/data/wall_type_features.csv)

![Paper-weighted balanced accuracy and recall for each wall type, comparing temperature alone with temperature, feedstock and active metals.](reports/figures/wall_type_comparison.png)

Cheung, Hafner and Lieber grew nanotubes at **800 °C with ethylene and iron on silicon tips**. The fuller model predicted MWCNT in both cases. Catalyst preparation and gas flow differed between the runs, but both have the same encoded features.

| Held-out run | Prediction | What the microscope showed |
|---|---|---|
| Electrodeposited iron, ethylene at 10 sccm | MWCNT · correct | A multi-walled tube. [Figure 2b](https://pmc.ncbi.nlm.nih.gov/articles/PMC18098/#F2) |
| Colloidal iron oxide, ethylene at 2 sccm | MWCNT · incorrect | A bundle of single-walled tubes. [Figure 2d](https://pmc.ncbi.nlm.nih.gov/articles/PMC18098/#F2) |

The explorer also includes two fibre-spinning runs from Lee et al. Their labels indicate the predominant nanotube wall type in each fibre. [Lee et al., Table 1 and Figure 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC6609687/#Fig2)

## Where the records come from

The explorer uses the 30 July 2026 extraction snapshot. The pipeline screens publication metadata, parses articles, and uses multimodal analysis of text, tables and figures to propose records. Eight linked tables separate sources, runs, catalysts, process stages, products, scale, evidence and review issues. The index keeps feed, temperature and duration attached to the same stage, so searches distinguish catalyst pretreatment from nanotube growth. It includes individual runs, series summaries and other records. The model cohorts overlap and each has its own inclusion rules. [Schema](config/schema.json) · [Field definitions](docs/field_definitions.md) · [Index builder](scripts/analysis/build_recipe_index.py)

The July 2026 metadata screening benchmark covered 1,487 records. A stratified sample of 120 was assessed by an independent LLM, giving 95.74% precision for the highest-priority tier and an estimated 90.56% weighted recall across the two highest tiers. Extraction quality has a separate audit trail. Sample checks have found ambiguous evidence locations and values assigned to the wrong run. The model labels reflect the current extractions, and the linked cases let readers check individual claims. [Screening metrics](data/benchmark/results/screening_benchmark/benchmark_metrics.json) · [Reviewer manifest](data/benchmark/results/screening_benchmark/llm_reviewer_manifest.json) · [Extraction audit](reports/b_class_quality_audit_10_20260720.md) · [Review policy](docs/review_and_formalization.md)

## Reproduce the model results

From the extracted repository root, use Python 3.11+ and run the commands below. The included CSVs group identical observations within a paper and retain their run counts. The notebooks use those counts to regenerate their figures and the model data used by the explorer.

```bash
python -m pip install -r notebooks/requirements.txt
python -m nbconvert --to notebook --execute --inplace notebooks/growth_temperature.ipynb
python -m nbconvert --to notebook --execute --inplace notebooks/wall_type_classification.ipynb
```

The public download contains the recipe index, grouped model inputs, executed notebooks, figures and pipeline code. Rebuilding the index and feature CSVs from scratch requires the local extraction packages. Full-text caches, complete extraction packages and company records stay outside the public download. Source articles remain subject to their publishers' terms. The repository currently lists no project license for the code or structured data. [Release policy](docs/public_repository_policy.md)
