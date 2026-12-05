"""Export anonymous, grouped process features for the temperature reconstruction task.

Run from the repository root with python scripts/analysis/build_growth_temperature_features.py.
The notebook can run from the published grouped CSV without the local extraction packages.
"""

import csv
import math
import re
import unicodedata
from collections import Counter
from hashlib import sha256

if __package__:
    from .build_wall_type_features import COVERAGE, FEED_PATTERNS, MISSING, ROOT, group_by_run, read_rows
else:
    from build_wall_type_features import COVERAGE, FEED_PATTERNS, MISSING, ROOT, group_by_run, read_rows


OUTPUT = ROOT / "notebooks/data/growth_temperature_features.csv"
FEED = {
    **FEED_PATTERNS,
    "feed_ethane": r"\b(?:ethane|c2h6)\b",
    "feed_carbon_monoxide": r"\b(?:carbon monoxide|co)\b",
}
METAL = {
    f"metal_{symbol}": rf"\b(?:{symbol.lower()}|{name})\b"
    for symbol, name in (("Fe", "iron"), ("Co", "cobalt"), ("Ni", "nickel"),
                         ("Mo", "molybdenum"), ("Cu", "copper"))
}
REACTOR = {
    "reactor_floating_or_aerosol": r"floating|aerosol",
    "reactor_plasma": r"plasma",
    "reactor_filament": r"filament",
    "reactor_fluidized": r"fluidi[sz]ed",
    "reactor_fixed_bed": r"fixed[ -]bed",
    "reactor_flame": r"flame",
    "reactor_tubular": r"tube|tubular",
}
SUPPORT = {
    "support_silica_or_quartz": r"silica|sio2|quartz",
    "support_alumina": r"alumina|al2o3",
    "support_magnesia": r"\bmgo\b|magnesia|magnesium oxide",
    "support_silicon": r"\bsilicon\b|\bsi\b",
    "support_zeolite": r"zeolite",
}
FEATURES = (*FEED, *METAL, *REACTOR, *SUPPORT)
NON_GROWTH = ("pretreat", "pre_treat", "anneal", "reduction", "activation", "heating",
              "cooling", "purif", "ex_situ", "post_treatment")
GROWTH = re.compile(r"(?:cnt|swnt|mwnt).*growth|growth.*(?:cnt|swnt|mwnt)|cvd|^isothermal_methane_decomposition$")
# These structured stage names were checked against the papers' methods.
# Catalytic deposition is the third furnace zone in DOI 10.11159/icnfa19.154.
# DOI 10.1016/j.carbon.2012.02.034 performs reduction and CNT growth in one cycle.
REPORTED_GROWTH = {
    "catalytic_deposition", "selective_reduction_and_ccvd_growth",
    "thermal_chemical_vapor_deposition", "thermal_chemical_vapour_deposition",
}
NEGATED_BEFORE = re.compile(r"(?:\b(?:no|without|zero|absence of|free of)|(?<![\d.])0(?:\.0+)?\s*%)\s*$")
NEGATED_AFTER = re.compile(r"[- ]free\b")


def norm(text):
    return unicodedata.normalize("NFKC", text).strip().lower()


def is_growth(stage):
    name = norm(stage["stage_type"]).replace(" ", "_").replace("-", "_")
    if name in REPORTED_GROWTH:
        return True
    return not any(term in name for term in NON_GROWTH) and bool(GROWTH.search(name))


def flags(text, patterns):
    value = norm(text)
    def positive_match(pattern):
        for match in re.finditer(pattern, value):
            if not NEGATED_BEFORE.search(value[:match.start()]) and not NEGATED_AFTER.match(value[match.end():]):
                return True
        return False
    return tuple(int(positive_match(pattern)) for pattern in patterns.values())


def temperature(stage):
    text = stage["temperature_setpoint_C"].strip()
    try:
        value = float(text)
    except ValueError:
        value = float("nan")
    if math.isfinite(value):
        return "reported_single", f"{value:g}"
    if norm(stage["temperature_range_reported_C"]) not in MISSING:
        return "reported_range_only", ""
    return "no_numeric_temperature", ""


def paper_id(master):
    doi = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", norm(master["doi_or_patent_no"])).rstrip(".")
    identity = doi if doi.startswith("10.") else master["source_id"]
    key = f"cnt-litsight/growth-temperature/v1/{identity}"
    return "P_" + sha256(key.encode()).hexdigest()[:16]


def main():
    if not COVERAGE.exists():
        raise SystemExit("Rebuilding requires local redo packages. The public notebook reads the grouped CSV.")
    grouped = Counter()
    audit = Counter()
    for source in read_rows(COVERAGE):
        if source["closure_class"] != "extracted":
            continue
        package = ROOT / source["package_path"]
        paper = paper_id(read_rows(package / "source_master.csv")[0])
        stages = group_by_run(package / "reactor_process_gas.csv")
        catalysts = group_by_run(package / "catalyst_system.csv")
        for run in read_rows(package / "source_run.csv"):
            if run["data_type"] != "experimental_run":
                continue
            audit["experimental_run"] += 1
            key = run["run_id"]
            eligible = [s for s in stages[key] if is_growth(s)]
            if len(eligible) != 1:
                audit["no_stage" if not eligible else "multiple_stages"] += 1
                continue
            stage = eligible[0]
            metals = " ".join(c["active_metals"] for c in catalysts[key])
            support = " ".join(c["support_material"] for c in catalysts[key])
            features = (flags(stage["carbon_source"], FEED) + flags(metals, METAL)
                        + flags(stage["reactor_type"], REACTOR) + flags(support, SUPPORT))
            status, value = temperature(stage)
            grouped[(paper, *features, status, value)] += 1
            audit[status] += 1
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    with OUTPUT.open("w", newline="", encoding="utf-8") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(("paper_group", *FEATURES, "temperature_status", "temperature_C", "n_runs"))
        for row, count in sorted(grouped.items()):
            writer.writerow((*row, count))
    print(dict(sorted(audit.items())))
    print(f"Exported {len(grouped)} grouped rows to {OUTPUT.name}")


if __name__ == "__main__":
    main()
