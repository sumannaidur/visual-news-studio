"""Acquire a CC0 cabin photograph from its published Commons original URL.
The published SHA-1 is an identity check, not a substitute for SHA-256 evidence.
Local original files are accepted for offline use. Review before integration.
"""
import argparse
import datetime
import hashlib
import json
import urllib.request
from pathlib import Path

SOURCE = "https://commons.wikimedia.org/w/index.php?title=File:Finnair_Airbus_A350_XWB_cabin.jpg&oldid=977881301"
IMAGE = "https://upload.wikimedia.org/wikipedia/commons/3/3b/Finnair_Airbus_A350_XWB_cabin.jpg"
PUBLISHED_SHA1 = "d6963246c1a3939131a678cb0c878df490af05b2"
SIZE = 1745944

def verify(raw):
    if len(raw) != SIZE or raw[:3] != b"\xff\xd8\xff":
        raise ValueError("expected original Commons JPEG, exact published byte count")
    if hashlib.sha1(raw).hexdigest() != PUBLISHED_SHA1:
        raise ValueError("original Commons checksum mismatch")
    return hashlib.sha256(raw).hexdigest()

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("out", type=Path)
    p.add_argument("--original", type=Path, help="offline copy of exact original JPEG")
    a = p.parse_args()
    if a.original:
        if a.original.stat().st_size != SIZE:
            raise ValueError("unexpected original size")
        raw = a.original.read_bytes()
    else:
        req = urllib.request.Request(IMAGE, headers={"User-Agent":"VisualNewsStudio-CC0-cabin-diagnostic/1.0"})
        with urllib.request.urlopen(req, timeout=25) as response:
            if response.geturl() != IMAGE or response.headers.get_content_type() != "image/jpeg":
                raise ValueError("unexpected redirect or content type")
            raw = response.read(SIZE+1)
    digest = verify(raw)
    a.out.mkdir(parents=True,exist_ok=False)
    (a.out/"cabin-original.jpg").write_bytes(raw)
    record = {"status":"acquired-checksum-matched-not-visually-reviewed",
      "sourceUrl":SOURCE,"imageUrl":IMAGE,"sourceDate":"2016-04-23",
      "accessDate":datetime.date.today().isoformat(),"sha1":PUBLISHED_SHA1,"sha256":digest,
      "width":3264,"height":1840,"attribution":"SeppVei","license":"CC0 1.0",
      "rightsBasis":"Commons archived file revision records creator's CC0 1.0 public domain dedication.",
      "claimId":"cabin-context-2016","claim":"The source identifies an economy-class cabin of a Finnair Airbus A350.",
      "limitations":["Historical cabin context only; no proof of fares, capacity totals or occupancy rates.","Independent visual review required before use as authentic documentary material."]}
    (a.out/"acquisition.json").write_text(json.dumps(record,indent=2)+"\n",encoding="utf-8")
    print("Original matched published checksum; SHA256:",digest)

if __name__ == "__main__":
    main()
