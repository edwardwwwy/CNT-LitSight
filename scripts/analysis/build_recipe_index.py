"""Build the offline public recipe index from the frozen local literature packages.

The JavaScript global CNT_RECIPE_INDEX contains papers keyed by source ID and
recipes grouped within each paper. Each recipe preserves the ordered stages of
one or more runs with identical displayed facts. Temperatures, times, carbon
feeds and evidence locators are attached to their own stage. Categories are
conservative search tags. Null means unavailable or not safely standardized.
If present, stage.catalystIndices identifies the eligible entries in the
recipe's catalyst list. An empty list allows stage-only searches.
No source excerpts, full run labels, raw notes or local paths are published.
"""

import csv
import json
import re
from collections import defaultdict
from html import unescape
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
COVERAGE = (
    ROOT / "runs/extraction/global_audit/GLOBAL_AUDIT_20260730/source_coverage.csv"
)
OUTPUT = ROOT / "showcase/recipes.js"
SUBSCRIPTS = str.maketrans("₀₁₂₃₄₅₆₇₈₉", "0123456789")

# Exact chemical names and formulas are distinct from feed families and origins.
# A mixture can carry several tags. Standardized feed names describe only the
# source's carbon_source field, never a carrier gas or a different process stage.
FEEDS = {
    "CH4": r"(?:12|13|14)?ch4|methane",
    "C2H2": r"c2h2|acetylene|ethyne",
    "C2H4": r"c2h4|ethylene|ethene",
    "CO": r"co|carbon monoxide",
    "CO2": r"co2|carbon dioxide",
    "C2H6": r"c2h6|ethane",
    "C3H8": r"c3h8|propane",
    "C3H6": r"c3h6|propylene",
    "C4H10": r"c4h10|butane",
    "Hexane": r"hexane|c6h14",
    "Ethanol": r"ethanol|ethyl alcohol|c2h5oh",
    "Methanol": r"methanol|ch3oh",
    "Propanol": r"propanol|isopropanol",
    "Butanol": r"butanol",
    "Benzene": r"benzene|c6h6",
    "Toluene": r"toluene|c7h8",
    "Xylene": r"xylene",
    "Ethylbenzene": r"ethylbenzene",
    "Camphor": r"camphor",
    "Acetone": r"acetone",
    "Acetonitrile": r"acetonitrile|ch3cn",
    "Ferrocene": r"ferrocene",
    "Benzylamine": r"benzylamine",
    "Biogas": r"biogas",
    "Natural gas": r"natural gas",
    "LPG": r"lpg|liquefied petroleum gas",
    "PP": r"pp|wpp|polypropylene",
    "PE": r"ldpe|hdpe|pe|polyethylene(?! terephthalate)",
    "PET": r"pet|polyethylene terephthalate",
    "PS": r"ps|polystyrene",
    "Plastic": r"plastics?",
    "Lignin": r"lignin",
}
SUPPORTS = {
    "MgO": r"mgo|magnesium oxide|magnesia",
    "Al2O3": r"al2o3|alumina|sapphire|alumin[ui]+m oxide",
    "SiO2": r"sio2|silica|silicon dioxide|quartz",
    "Si": r"si|silicon(?! dioxide| oxide| carbide| nitride)",
    "CaCO3": r"caco3|calcium carbonate",
    "CaO": r"cao|calcium oxide",
    "TiO2": r"tio2|titania|titanium dioxide",
    "TiN": r"tin|titanium nitride",
    "ZrO2": r"zro2|zirconia",
    "CeO2": r"ceo2|ceria",
    "MgAl2O4": r"mgal2o4|mg-al spinel",
    "Carbon": r"carbon|graphite|graphitic|graphene|biochar",
    "Zeolite": r"zeolite|zeolites|zsm-5",
    "Steel": r"steel|ss316",
    "Diatomite": r"diatomite",
    "Unsupported": r"unsupported|no solid support",
    "Floating": r"floating|aerosol",
    "Self-supported": r"self-supported",
}
ELEMENTS = {
    "Fe": "iron",
    "Co": "cobalt",
    "Ni": "nickel",
    "Mo": "molybdenum",
    "Cu": "copper",
    "Mn": "manganese",
    "Ru": "ruthenium",
    "Cr": "chromium",
    "W": "tungsten",
    "Pt": "platinum",
    "Pd": "palladium",
    "Au": "gold",
    "Os": "osmium",
    "Ce": "cerium",
    "La": "lanthanum",
    "V": "vanadium",
    "Al": "aluminum|aluminium",
    "Ti": "titanium",
    "Zn": "zinc",
    "Rh": "rhodium",
}
METALS = {element: f"{element}|{name}" for element, name in ELEMENTS.items()}
MISSING = {
    "",
    "unknown",
    "unspecified",
    "not_reported",
    "not reported",
    "not specified",
    "not applicable",
    "not_applicable",
    "n/a",
    "nr",
    "none reported",
}
NO_MATERIAL = {
    "none",
    "none added",
    "none used",
    "no catalyst",
    "catalyst-free",
    "no carbon feed",
    "no carbon source",
    "none; nonmetallic nanodiamond seed",
}


def read_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def categories(value, patterns):
    text = value.strip().lower().translate(SUBSCRIPTS)
    if text in MISSING:
        return None
    if text in NO_MATERIAL:
        return []
    found = []
    for key, pattern in patterns.items():
        for match in re.finditer(rf"\b(?:{pattern})\b", text, flags=re.I):
            if re.search(
                r"(?:\bno|\bwithout|\bzero|\b0(?:\.0+)?\s*%)\s+$", text[: match.start()]
            ):
                continue
            if re.match(r"[- ]free\b", text[match.end() :]):
                continue
            found.append(key)
            break
    return found or None


def number(text):
    if re.fullmatch(r"[-+]?\d+(?:\.\d+)?", text.strip()):
        number_value = float(text)
        return int(number_value) if number_value.is_integer() else number_value
    return None


def range_pair(text):
    match = re.fullmatch(
        r"\s*(\d+(?:\.\d+)?)\s*(?:[-–—]|to)\s*(\d+(?:\.\d+)?)\s*", text
    )
    if match and float(match[1]) <= float(match[2]):
        return [number(match[1]), number(match[2])]
    return None


def stage_role(name):
    name = name.lower()
    if re.search(
        r"post_growth|purif|functionalization|cooling|thermophoretic_collection|pressing|compounding|filtration",
        name,
    ):
        return "post"
    if re.search(
        r"cvd|cnt_(?:growth|nucleation)|vacnt_growth|tube_growth|chemical_vapou?r_deposition|methane_decomposition|methane_microwave_plasma_decomposition|methane_diffusion_flame_exposure|catalytic_(?:carbon_)?deposition",
        name,
    ):
        return "growth"
    if re.search(
        r"pretreat|prepar|activat|seed_deposition|calcination|reduction|catalyst_heating|anneal|catalyst_oxidation|preprocessing|catalyst_generation|nanoparticle_formation",
        name,
    ):
        return "preparation"
    # Unqualified pyrolysis may generate gas for a later growth zone.
    return "other"


def run_kind(data_type):
    if data_type == "experimental_time_series_run":
        return "experiment"
    if re.search(r"campaign|series|summary|gradient_map", data_type):
        return "campaign"
    if data_type in {
        "experimental_application_run",
        "derived_cost_scenario",
        "catalyst_characterization_condition",
        "pretreatment_comparison_run",
    }:
        return "other"
    return (
        "experiment"
        if re.search(r"run|condition|replicate|control", data_type)
        else "other"
    )


PRODUCT_NAMES = {
    "SWCNT": {"swcnt", "swnt", "single-walled carbon nanotubes"},
    "DWCNT": {"dwcnt", "dwnt", "double-walled carbon nanotubes"},
    "FWCNT": {"fwcnt", "few-walled cnt"},
    "MWCNT": {
        "mwcnt",
        "mwnt",
        "multi-walled carbon nanotubes",
        "mwcnt confirmed by tem",
        "multi-walled vacnt",
        "vacnt; mwcnt",
    },
    "Mixed-wall CNT": {"mixed-wall cnt", "mixed swcnt/mwcnt"},
    "CNT": {
        "cnt",
        "vacnt",
        "n-cnt",
        "cnt observed by fesem",
        "carbon nanotubes by tem",
    },
    "CNF": {"cnf"},
    "CNT/CNF": {"cnt/cnf", "cnt/cnf mixture"},
    "No CNT observed": {
        "no cnt",
        "no cnt observed by fesem",
        "no nanotube growth observed",
    },
}


def product_label(rows):
    terms = {r["CNT_type_confirmed"].strip().lower() for r in rows}
    normalized = {label for label, names in PRODUCT_NAMES.items() if terms & names}
    if len(normalized) == 1:
        return normalized.pop()
    return None


def locator(row):
    value = row["source_locator"].strip()
    if re.fullmatch(r"p\d+(?:\s*[-–]\s*p?\d+)?", value, flags=re.I):
        return value
    section = row["source_section"].strip()
    object_ref = re.match(r"(figure|fig\.?|table)\s+(S?\d+[a-z]?)\b", section, re.I)
    if object_ref:
        prefix = "Table" if object_ref[1].lower() == "table" else "Fig."
        return f"{prefix} {object_ref[2]}"
    numbered = re.match(r"^(\d+(?:\.\d+)*)(?:\.\s+|\s+)[A-Za-z]", section)
    if numbered:
        return f"§{numbered[1]}"
    if section.lower().startswith("abstract (metadata"):
        return "Abstract (metadata)"
    match = re.match(
        r"(experimental(?: methods)?|materials and methods|methods|results and discussion|results|discussion|conclusions?|abstract)\b",
        section,
        flags=re.I,
    )
    return match[0].strip() if match else None


# Independently checked short annotations for two matched growth conditions.
# Dubey: doi:10.5714/CL.2012.13.2.099, §2.2, Table 1 & Fig. 7.
# El-Hendawy: doi:10.1016/j.apsusc.2009.04.017, §2.1, Tables 1–2.
CASES = {
    "P001_Dubey_2012_FeMo_MgO_tMWCNT_SG2_AR": (
        "The authors prepared SG-2 under argon and supplied methane at 1,000 sccm with argon and hydrogen "
        "during growth. The thin multi-walled tubes had outer diameters of 4–8 nm. "
        "Carbon mass gain exceeded 450% of the initial catalyst mass.",
        "§2.2 · Table 1 · Fig. 7",
    ),
    "LIT_9D1D16C5D2C154FD_MO50": (
        "Mo50 had a 50:50 Fe-to-Mo molar ratio. Methane flowed at 200 cm³/min. "
        "Raman spectra showed radial breathing modes and a D/G peak area ratio of 0.17. "
        "Thermogravimetric analysis gave 30.3 mg of graphitic carbon.",
        "§2.1 · Tables 1–2",
    ),
}


def public_paper(row):
    doi = row["doi_or_patent_no"].strip()
    title = re.sub(
        r"</?[a-zA-Z][\w:-]*(?:\s[^<>]*?)?/?>", "", unescape(row["source_title"])
    )
    paper = {
        "title": " ".join(title.split()),
        "year": number(row["publication_year"]),
        "doi": doi if re.fullmatch(r"10\.\d{4,9}/\S+", doi, re.I) else None,
    }
    if paper["doi"] is None and re.fullmatch(
        r"https://openalex\.org/W\d+", row["source_link"]
    ):
        paper["url"] = row["source_link"]
    return paper


def stage_row(row, evidence):
    name = row["stage_type"].strip()
    if not re.fullmatch(r"[A-Za-z0-9_ -]{1,90}", name):
        name = "unspecified"
    stage = {
        "role": stage_role(name),
        "name": name,
        "feeds": categories(row["carbon_source"], FEEDS),
        "temp": number(row["temperature_setpoint_C"]),
        "time": number(row["holding_time_min"]),
        "locator": evidence.get(("reactor_process_gas", row["process_stage_id"])),
    }
    bounds = range_pair(row["temperature_range_reported_C"])
    if bounds:
        stage["tempRange"] = bounds
    if re.search(r"followed by|then", row["carbon_source"], re.I):
        stage["feedMode"] = "sequence"
    elif re.search(r"\bor\b", row["carbon_source"], re.I):
        stage["feedMode"] = "alternatives"
    return stage


def resolve_catalysts(source_id, rows, stages):
    catalysts = [
        {
            "metals": categories(row["active_metals"], METALS),
            "supports": categories(row["support_material"], SUPPORTS),
        }
        for row in rows
    ]
    labels = " ".join(row["catalyst_label"] for row in rows).lower()
    assignments = {}
    if source_id == "LIT_A1D4AADE756F5D3C" and "conditioner plus" in labels:
        # Muramatsu et al., 10.1016/j.cplett.2005.08.110, §2. The Mo bed
        # conditions the gas; Fe/MgO is the nanotube catalyst in the furnace centre.
        catalysts = [
            {"metals": ["Mo"], "supports": ["Al2O3"]},
            {"metals": ["Fe"], "supports": ["MgO"]},
        ]
        assignments = {"CNT_growth": [1]}
    elif source_id == "LIT_E41C8A74DB04211B" and "secondary catalyst" in labels:
        # 10.1016/j.carbon.2018.02.052, §2.1 and Fig. 2: the first Ni film
        # is on the heater/substrate; secondary Ni is introduced onto VACNTs.
        catalysts = [
            {"metals": ["Ni"], "supports": ["SiO2", "TiN"]},
            {"metals": ["Ni"], "supports": ["CNT"]},
        ]
        assignments = {
            "primary_VACNT_PECVD_growth": [0],
            "secondary_CNT_thermal_CVD_growth": [1],
        }
    elif source_id == "LIT_EC90CFDB47F2377F" and "conditioning layer" in labels:
        # 10.1016/j.egypro.2017.12.082, §2: HDPE is pyrolysed upstream.
        # The Ni/AAO growth template and optional cracking layer are distinct.
        catalysts = [{"metals": ["Ni"], "supports": ["Al2O3"]}]
        assignments = {"catalytic_CNT_growth": [0]}

    multi_bed = len(rows) > 1 or re.search(
        r"conditioner|conditioning (?:catalyst|layer)|(?:upstream|downstream|primary|secondary) catalyst|dual[- ]catalyst",
        labels,
    )
    growth_stages = sum(stage["role"] == "growth" for stage in stages)
    for stage in stages:
        if assignments:
            stage["catalystIndices"] = assignments.get(stage["name"], [])
        elif multi_bed or growth_stages > 1:
            # Without a documented bed assignment, metals and support cannot
            # be paired with this stage's operating conditions.
            stage["catalystIndices"] = []
        elif len(stages) > 1 and stage["role"] != "growth":
            # A run-level catalyst does not establish its presence in an
            # upstream cracker, precursor heater or downstream treatment.
            stage["catalystIndices"] = []
    return catalysts


def recipe_row(source_id, run, tables, evidence):
    run_id = run["run_id"]
    ordered = sorted(
        tables["reactor_process_gas"][run_id],
        key=lambda row: int(row["stage_order"])
        if row["stage_order"].isdigit()
        else 9999,
    )
    stages = [stage_row(s, evidence) for s in ordered]
    catalysts = resolve_catalysts(source_id, tables["catalyst_system"][run_id], stages)
    products = tables["yield_quality"][run_id]
    source_location = next(
        (
            loc
            for row in products
            if (loc := evidence.get(("yield_quality", row["product_id"])))
        ),
        None,
    )
    note, source_location = CASES.get(run_id, (None, source_location))
    return {
        "paper": source_id,
        "kind": run_kind(run["data_type"]),
        "catalysts": catalysts,
        "stages": stages,
        "product": product_label(products),
        "note": note,
        "locator": source_location,
    }


def build():
    papers, recipes = {}, []
    n_runs = n_stages = 0
    for source in read_rows(COVERAGE):
        if source["closure_class"] != "extracted":
            continue
        source_id = source["source_id"]
        package = ROOT / source["package_path"]
        papers[source_id] = public_paper(read_rows(package / "source_master.csv")[0])
        tables = {}
        for name in ("reactor_process_gas", "catalyst_system", "yield_quality"):
            grouped = defaultdict(list)
            for row in read_rows(package / f"{name}.csv"):
                grouped[row["run_id"]].append(row)
            tables[name] = grouped
        evidence = {}
        for row in read_rows(package / "evidence_index.csv"):
            if loc := locator(row):
                evidence.setdefault((row["target_table"], row["target_record_id"]), loc)
        distinct = {}
        for run in read_rows(package / "source_run.csv"):
            recipe = recipe_row(source_id, run, tables, evidence)
            n_runs += 1
            n_stages += len(recipe["stages"])
            key = json.dumps(recipe, sort_keys=True, ensure_ascii=False)
            if key not in distinct:
                distinct[key] = {**recipe, "count": 0}
            distinct[key]["count"] += 1
        recipes.extend(distinct.values())
    return {
        "version": "GLOBAL_AUDIT_20260730",
        "stats": {
            "papers": len(papers),
            "runs": n_runs,
            "recipes": len(recipes),
            "stages": n_stages,
        },
        "papers": papers,
        "recipes": recipes,
    }


def main():
    if not COVERAGE.exists():
        raise SystemExit(
            "Rebuilding needs the local literature packages. The showcase uses the shipped recipes.js offline."
        )
    index = build()
    with COVERAGE.with_name("audit_summary.json").open(encoding="utf-8-sig") as source:
        audit = json.load(source)
    if (index["stats"]["papers"], index["stats"]["runs"]) != (
        audit["extracted_package_count"],
        audit["run_count"],
    ):
        raise ValueError("Source and run totals differ from the frozen audit.")
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    payload = json.dumps(
        index, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    )
    with TemporaryDirectory(dir=OUTPUT.parent) as scratch:
        staged = Path(scratch) / OUTPUT.name
        staged.write_text(
            "window.CNT_RECIPE_INDEX=" + payload + ";\n", encoding="utf-8", newline="\n"
        )
        staged.replace(OUTPUT)
    print(index["stats"])


if __name__ == "__main__":
    main()
