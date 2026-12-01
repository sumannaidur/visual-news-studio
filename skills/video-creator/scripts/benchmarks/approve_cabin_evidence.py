"""Build a documentary manifest only from independently reviewed original bytes.

The review JSON must be authored after inspecting the exact original JPEG.
This tool verifies the identity and review linkage, not the reviewer's judgment.
"""
import argparse
import json
from pathlib import Path
from prepare_cabin_evidence import verify, SOURCE, IMAGE, SIZE

def build(directory, review_path):
    original = directory / "cabin-original.jpg"
    if original.stat().st_size != SIZE:
        raise ValueError("unexpected original size")
    digest = verify(original.read_bytes())
    record = json.loads((directory/"acquisition.json").read_text(encoding="utf-8"))
    review = json.loads(review_path.read_text(encoding="utf-8"))
    if record.get("sha256") != digest or record.get("sourceUrl") != SOURCE or record.get("imageUrl") != IMAGE:
        raise ValueError("acquisition metadata mismatch")
    if review.get("sha256") != digest or review.get("decision") != "approved-context-only" or review.get("sourceUrl") != SOURCE:
        raise ValueError("independent review must approve this exact original as contextual imagery")
    if any(not isinstance(review.get(k),str) or not review[k].strip() for k in ("reviewer","reviewedDate","visualFinding","rightsFinding")):
        raise ValueError("reviewer, date, visual finding and rights finding required")
    asset = {"id":"cabin-context","kind":"public-domain","authenticity":"authentic","media":"image",
        "file":original.name,"sha256":digest,"width":3264,"height":1840,
        "title":"Finnair Airbus A350 cabin (2016)","license":"CC0 1.0","source":SOURCE,"sourceUrl":SOURCE,
        "attribution":"SeppVei","sourceDate":"2016-04-23","accessDate":record["accessDate"],
        "rightsBasis":"Creator's CC0 dedication recorded on archived Commons file page; "+review["rightsFinding"],
        "evidenceType":"other-record","claimIds":["cabin-context-2016"]}
    return {"schema":"video-creator.assets","version":1,"assets":[asset]}

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("directory",type=Path)
    p.add_argument("review",type=Path)
    a = p.parse_args()
    manifest = build(a.directory,a.review)
    output = a.directory/"assets-manifest.json"
    with output.open("x",encoding="utf-8") as f:
        json.dump(manifest,f,indent=2)
        f.write("\n")
    print("Context-only documentary manifest:",output)

if __name__ == "__main__":
    main()
