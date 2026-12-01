"""Acquire one reviewed government-source graphic; no substitution on failure.

Diagnostic acquisition only. The first fetch needs visual review before it can
become a reusable pinned reference. No automatic production approval.
"""
import argparse
import datetime
import hashlib
import json
import struct
import urllib.request
from pathlib import Path

SOURCE = "https://www.bts.gov/newsroom/2024-annual-average-domestic-air-fare-decreases-2023"
IMAGE = "https://www.bts.gov/sites/bts.dot.gov/files/inline-images/Average_Domestic_Annual_Fares_Infographic_4Q%202024.png"
LIMIT = 8 * 1024 * 1024

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("out", type=Path)
    p.add_argument("--expected-sha256", help="Previously independently reviewed original PNG hash")
    a = p.parse_args()
    a.out.mkdir(parents=True, exist_ok=False)
    with urllib.request.urlopen(urllib.request.Request(IMAGE, headers={"User-Agent":"VisualNewsStudio-evidence-diagnostic/1.0"}), timeout=25) as response:
        if response.geturl() != IMAGE or response.headers.get_content_type() != "image/png":
            raise ValueError("unexpected source redirect or content type")
        raw = response.read(LIMIT + 1)
    if len(raw) > LIMIT or raw[:8] != b"\x89PNG\r\n\x1a\n" or raw[12:16] != b"IHDR":
        raise ValueError("expected bounded original PNG")
    width,height = struct.unpack(">II",raw[16:24])
    if (width,height) != (814,901):
        raise ValueError("source dimensions changed; review source")
    digest = hashlib.sha256(raw).hexdigest()
    if a.expected_sha256 and digest != a.expected_sha256:
        raise ValueError("reviewed image hash mismatch")
    (a.out/"fare-original.png").write_bytes(raw)
    record = {"status":"hash-matched-review-input" if a.expected_sha256 else "acquired-not-independently-reviewed",
      "sourceUrl":SOURCE,"imageUrl":IMAGE,"sourceDate":"2025-04-15",
      "accessDate":datetime.date.today().isoformat(),"sha256":digest,"width":width,"height":height,
      "claim":"The April 15, 2025 BTS release reports a 2024 U.S. average domestic itinerary fare of USD 384.",
      "claimId":"fare-us-2024-release","rightsReview":"BTS-published federal statistical graphic; verify original attribution and rights before manifest approval.",
      "limitations":["Historical US average, not a current price or Friday-specific evidence","Do not render as authentic evidence until the downloaded image and rights have been reviewed."]}
    (a.out/"acquisition.json").write_text(json.dumps(record,indent=2)+"\n",encoding="utf-8")
    print("Original source downloaded; SHA256:",digest)

if __name__ == "__main__":
    main()
