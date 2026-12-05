"""Build the offline literature catalogue from the frozen deduplicated metadata.

Each tag means that a title or abstract mentions a material or quantity. The
index preserves that provenance without publishing abstract text. Roles,
co-occurrence in an experiment, and process stages require extraction.
"""

import json
import re
import unicodedata
from html import unescape

if __package__:
    from .build_recipe_index import (
        ELEMENTS,
        FEEDS,
        ROOT,
        SUPPORTS,
        public_paper,
        read_rows,
    )
else:
    from build_recipe_index import (
        ELEMENTS,
        FEEDS,
        ROOT,
        SUPPORTS,
        public_paper,
        read_rows,
    )


VERSION = "screening_rules_v1.2"
SNAPSHOT = ROOT / "data/raw/literature/metadata/snapshots" / VERSION
OUTPUT = ROOT / "showcase/metadata.js"


def bounded(expression):
    return re.compile(rf"(?<!\w)(?:{expression})(?!\w)")


# Descriptive names can be case folded. Short, ambiguous symbols cannot:
# Co is cobalt, CO is carbon monoxide, TiN is titanium nitride, tin is not.
feed_patterns = {name: rf"(?i:{pattern})" for name, pattern in FEEDS.items()}
feed_patterns.update(
    {
        "CO": r"CO|(?i:carbon monoxide)",
        "CO2": r"CO2|(?i:carbon dioxide)",
        "LPG": r"LPG|(?i:liquefied petroleum gas)",
        "PE": r"(?:HDPE|LDPE|PE)(?![- ](?:CVD|ALD))|(?i:polyethylene(?! terephthalate))",
        "PET": r"PET|(?i:polyethylene terephthalate)",
        "PP": r"W?PP|(?i:polypropylene)",
        "PS": r"PS|(?i:polystyrene)",
    }
)

support_patterns = {name: rf"(?i:{pattern})" for name, pattern in SUPPORTS.items()}
support_patterns.update(
    {
        "Si": r"Si|(?i:silicon(?! (?:dioxide|oxide|carbide|nitride)))",
        "TiN": r"TiN|(?i:titanium nitride)",
        # Graphene and CNTs are frequently the product. Only index generic carbon
        # as a support when the phrase itself names a support or supported material.
        "Carbon": r"(?i:(?:carbon|graphite|graphene|biochar)[- ]support(?:s|ed)?|supported on (?:activated )?(?:carbon|graphite|graphene|biochar))",
        "CNT": r"(?i:CNT[- ]supported|carbon nanotube[- ]supported|carbon nanotubes? as (?:a )?support)",
        "Floating": r"(?i:floating[- ]catalyst|aerosol[- ]assisted)",
        "Unsupported": r"(?i:unsupported catalyst|no solid support)",
    }
)
FEED_TERMS = {name: bounded(pattern) for name, pattern in feed_patterns.items()}
SUPPORT_TERMS = {name: bounded(pattern) for name, pattern in support_patterns.items()}
METAL_NAMES = {key: bounded(rf"(?i:{name})") for key, name in ELEMENTS.items()}
METAL_SYMBOL = re.compile("|".join(sorted(ELEMENTS, key=len, reverse=True)))
METAL_FORMULA = bounded(
    rf"(?:{METAL_SYMBOL.pattern})(?:\d*(?:{METAL_SYMBOL.pattern}))*"
)
METAL_OXIDE = bounded(r"(?P<symbol>Fe|Co|Ni|Cu|Mo)\d*O\d*")
CO_PREFIX = re.compile(
    r"[-‐‑–](?:precipitat|deposit|polymeri|pyrolys|process|produc|feed|flow|exist|author|dop)",
    re.I,
)

NUMBER = r"(?<![\w.,])(?P<value>\d+(?:\.\d+)?)\s*"
TEMPERATURE = re.compile(NUMBER + r"(?:°\s*C|deg(?:ree)?s?\.?\s*(?:Celsius|C))\b", re.I)
TIME = re.compile(NUMBER + r"(?P<unit>min(?:ute)?s?|h(?:ours?|rs?)?)\b", re.I)
RANGE_PREFIX = re.compile(
    r"(?:[<>≤≥±~≈−–—-]|\b(?:to|between|about|approximately|above|below|over|under|than|up to))\s*$",
    re.I,
)
RANGE_SUFFIX = re.compile(r"^\s*(?:[±–—-]\s*\d|to\s+\d)", re.I)
BETWEEN_PREFIX = re.compile(
    r"\bbetween\s+\d+(?:\.\d+)?\s*(?:°?\s*C|hours?|hrs?|h|minutes?|mins?)?\s+and\s*$",
    re.I,
)
RATE_SUFFIX = re.compile(
    r"^\s*(?:[/⁄]|per\s+|(?:[°℃]?\s*(?:min|h|s))?\s*\^?\s*[−-]\s*1\b)", re.I
)


def normalize_text(text):
    text = re.sub(r"</?[a-zA-Z][\w:-]*(?:\s[^<>]*?)?/?>", "", unescape(text))
    return " ".join(unicodedata.normalize("NFKC", text).split())


def metal_mentions(text):
    found = {symbol for symbol, pattern in METAL_NAMES.items() if pattern.search(text)}
    found.update(match["symbol"] for match in METAL_OXIDE.finditer(text))
    for match in METAL_FORMULA.finditer(text):
        token = match[0]
        # A lone W or V is also a unit, e.g. "50 W" or "1.2 V". Their full
        # names and explicit multi-metal formulae remain searchable.
        if token in {"V", "W"} or (
            token == "Co" and CO_PREFIX.match(text[match.end() :])
        ):
            continue
        found.update(METAL_SYMBOL.findall(token))
    return sorted(found)


def quantities(text, pattern):
    """Index explicitly unit-labelled scalars, omitting obvious ranges and rates."""
    found = set()
    for match in pattern.finditer(text):
        before, after = text[: match.start()], text[match.end() :]
        if (
            RANGE_PREFIX.search(before)
            or BETWEEN_PREFIX.search(before)
            or RANGE_SUFFIX.search(after)
            or RATE_SUFFIX.search(after)
        ):
            continue
        value = float(match["value"])
        if pattern is TIME and match["unit"].lower().startswith("h"):
            value = round(value * 60, 8)
        found.add(int(value) if value.is_integer() else value)
    return sorted(found)


def mentions(text):
    text = normalize_text(text)
    tags = {
        "metals": metal_mentions(text),
        "supports": [
            name for name, pattern in SUPPORT_TERMS.items() if pattern.search(text)
        ],
        "feeds": [name for name, pattern in FEED_TERMS.items() if pattern.search(text)],
        "temp": quantities(text, TEMPERATURE),
        "time": quantities(text, TIME),
    }
    return {key: values for key, values in tags.items() if values}


def build():
    papers = {}
    for row in read_rows(SNAPSHOT / "literature_master.csv"):
        source_id = row["source_id"]
        if not source_id or source_id in papers:
            raise ValueError(f"Missing or duplicate canonical ID: {source_id!r}")
        paper = public_paper(
            {
                "doi_or_patent_no": row["doi_or_patent_no"],
                "source_title": row["title"],
                "publication_year": row["year"],
                "source_link": row["source_link"],
            }
        )
        paper["type"] = row["document_type"]
        paper["hasAbstract"] = bool(row["abstract"].strip())
        paper["mentions"] = {
            "title": mentions(row["title"]),
            "abstract": mentions(row["abstract"]),
        }
        papers[source_id] = paper
    expected = json.loads(
        (SNAPSHOT / "snapshot_manifest.json").read_text(encoding="utf-8-sig")
    )
    if len(papers) != expected["canonical_work_count"]:
        raise ValueError("Publication count differs from the frozen metadata manifest")
    return {"version": VERSION, "papers": papers}


def main():
    if not (SNAPSHOT / "literature_master.csv").is_file():
        raise SystemExit(
            "Rebuilding requires the local metadata snapshot. The public explorer uses showcase/metadata.js."
        )
    data = build()
    payload = json.dumps(
        data, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    )
    OUTPUT.write_text(
        f"window.CNT_METADATA_INDEX = {payload};\n", encoding="utf-8", newline="\n"
    )
    print(f"Indexed {len(data['papers']):,} publications in {OUTPUT.name}.")


if __name__ == "__main__":
    main()
