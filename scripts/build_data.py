#!/usr/bin/env python3
"""Build compact JSON data for the GitHub Pages corpus browser."""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATASET = ROOT / "dataset"
OUT = Path(__file__).resolve().parents[1] / "data"


def main() -> None:
    ents: dict[str, dict] = {}
    for e in json.loads((DATASET / "schema" / "entities.json").read_text(encoding="utf-8")):
        ents.setdefault(
            e["id"],
            {"text": e["text"], "type": e.get("type") or ""},
        )

    rows: list[dict] = []
    for split in ("test", "dev", "train"):
        path = DATASET / "benchmark" / f"{split}.jsonl"
        with path.open(encoding="utf-8") as fh:
            for line in fh:
                o = json.loads(line)
                gold = []
                for g in o.get("gold") or []:
                    gold.append(
                        {
                            "h": g["head_id"],
                            "r": g["relation_id"],
                            "t": g["tail_id"],
                            "e": g.get("evidence") or "",
                            "s": g.get("senses") or [],
                        }
                    )
                inp = o.get("input") or {}
                subset = (
                    o.get("test_subset")
                    or o.get("dev_subset")
                    or o.get("train_subset")
                    or ""
                )
                rows.append(
                    {
                        "pmid": str(o.get("pmid") or ""),
                        "split": o.get("split") or split,
                        "gold_type": o.get("gold_type") or "",
                        "title": inp.get("title") or "",
                        "abstract": inp.get("abstract") or "",
                        "year": str(inp.get("year") or ""),
                        "subset": subset,
                        "gold": gold,
                        "n": len(gold),
                    }
                )

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "entities.json").write_text(
        json.dumps(ents, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # Shard for faster first paint: meta + per-split files
    by_split: dict[str, list] = {"test": [], "dev": [], "train": []}
    for row in rows:
        by_split.setdefault(row["split"], []).append(row)

    meta = {
        "version": "1.0.0",
        "name": "DTx-Sensory-RE",
        "n_articles": len(rows),
        "n_triples": sum(r["n"] for r in rows),
        "n_entities": len(ents),
        "splits": {k: len(v) for k, v in by_split.items()},
        "triples_by_split": {
            k: sum(r["n"] for r in v) for k, v in by_split.items()
        },
        "figshare": "https://doi.org/10.6084/m9.figshare.35037670",
        "software": "https://doi.org/10.6084/m9.figshare.35048686",
        "github": "https://github.com/tyrone1979/dtx-sensory-re",
        "license": "CC0-1.0",
        "files": {
            "entities": "entities.json",
            "test": "split_test.json",
            "dev": "split_dev.json",
            "train": "split_train.json",
        },
    }
    (OUT / "meta.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    for split, items in by_split.items():
        (OUT / f"split_{split}.json").write_text(
            json.dumps(items, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        print(f"{split}: {len(items)} articles, {(OUT / f'split_{split}.json').stat().st_size:,} bytes")

    print(f"entities: {len(ents)} -> {(OUT / 'entities.json').stat().st_size:,} bytes")
    print(f"wrote {OUT}")


if __name__ == "__main__":
    main()
