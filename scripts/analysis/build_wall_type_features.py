"""Build the grouped wall-type benchmark from the local literature redo packages.

Run from the repository root with python scripts/analysis/build_wall_type_features.py.
Only condition flags, the reported target, a paper identifier and counts are exported.
"""

import csv
import math
import re
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
COVERAGE = ROOT / "runs/extraction/global_audit/GLOBAL_AUDIT_20260730/source_coverage.csv"
OUTPUT = ROOT / "notebooks/data/wall_type_features.csv"

# Match explicitly named feedstocks. Mixtures can activate several flags.
# Aromatic includes the listed non-polymeric ring compounds, including
# benzylamine. A polymer-derived gas retains its explicitly stated feed origin.
# Alkanes other than methane, unspecified biomass and unmatched terms stay zero.
FEED_PATTERNS = {
    "feed_methane": r"\b(?:(?:12|13|14)?ch4|methane)\b",
    "feed_acetylene": r"\b(?:c2h2|acetylene|ethyne)\b",
    "feed_ethylene": r"\b(?:c2h4|ethylene|ethene)\b",
    "feed_alcohol": r"\b(?:methanol|ethanol|propanol|isopropanol|butanol|alcohols?|ch3oh|c2h5oh)\b",
    "feed_aromatic": (
        r"\b(?:(?:(?:di|tri|tetra)?(?:methyl|ethyl|propyl|isopropyl|butyl))?benzene"
        r"|toluene|xylene|benzylamine|styrene|naphthalene|phenanthrene)\b"
    ),
    "feed_polymer": r"\b(?:plastics?|polymers?|polypropylene|polyethylene|polystyrene|pp|pe|ps|pet|ldpe|hdpe)\b",
}
METALS = ("Fe", "Co", "Ni", "Mo", "Cu")
FEATURES = ("temperature_C", *FEED_PATTERNS, *(f"metal_{metal}" for metal in METALS))
GROUP_FIELDS = ("paper_group", *FEATURES, "wall_type")
MISSING = {
    "", "unknown", "unspecified", "not_reported", "not reported", "none reported",
    "na", "n/a", "null", "nr", "not applicable", "not_applicable",
}


def read_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def group_by_run(path):
    groups = defaultdict(list)
    for row in read_rows(path):
        groups[row["run_id"]].append(row)
    return groups


def reported_values(rows, field):
    return {row[field].strip() for row in rows if row[field].strip().lower() not in MISSING}


def temperatures(stages):
    result = set()
    for value in reported_values(stages, "temperature_setpoint_C"):
        try:
            temperature = float(value)
        except ValueError:
            continue
        if math.isfinite(temperature):
            result.add(temperature)
    return result


def paper_group_id(source_id):
    digest = sha256(f"cnt-litsight/wall-type/v1/{source_id}".encode("utf-8")).hexdigest()
    return f"P_{digest[:16]}"


def iter_run_features(coverage=COVERAGE):
    """Yield the source-mapped run ID and the derived features for each eligible run."""
    for source in read_rows(coverage):
        if source["closure_class"] != "extracted":
            continue
        package = ROOT / source["package_path"]
        stages = group_by_run(package / "reactor_process_gas.csv")
        catalysts = group_by_run(package / "catalyst_system.csv")
        products = group_by_run(package / "yield_quality.csv")
        for run in read_rows(package / "source_run.csv"):
            if run["data_type"] != "experimental_run":
                continue
            run_id = run["run_id"]
            labels = reported_values(products[run_id], "CNT_type_confirmed")
            if labels not in ({"SWCNT"}, {"MWCNT"}):
                continue
            growth = [s for s in stages[run_id] if "growth" in s["stage_type"].lower()]
            settings = temperatures(growth)
            feeds = reported_values(growth, "carbon_source")
            metals = reported_values(catalysts[run_id], "active_metals")
            if len(settings) != 1 or not feeds or not metals:
                continue
            feed_text = " ".join(sorted(feeds)).lower()
            metal_text = " ".join(sorted(metals))
            yield run_id, {
                "paper_group": paper_group_id(source["source_id"]),
                "temperature_C": settings.pop(),
                **{name: int(bool(re.search(pattern, feed_text)))
                   for name, pattern in FEED_PATTERNS.items()},
                **{f"metal_{m}": int(bool(re.search(rf"\b{m}\b", metal_text))) for m in METALS},
                "wall_type": labels.pop(),
            }


def main():
    if not COVERAGE.is_file():
        raise SystemExit(
            "Local redo packages are required to rebuild the feature table. "
            "To run the public benchmark, use notebooks/data/wall_type_features.csv."
        )
    counts = Counter(
        tuple(row[key] for key in GROUP_FIELDS) for _, row in iter_run_features()
    )
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\n")
        writer.writerow((*GROUP_FIELDS, "n_runs"))
        for group, count in sorted(counts.items()):
            writer.writerow((*group, count))
    papers = len({key[0] for key in counts})
    print(f"{sum(counts.values())} runs from {papers} papers in {len(counts)} grouped rows")


if __name__ == "__main__":
    main()
