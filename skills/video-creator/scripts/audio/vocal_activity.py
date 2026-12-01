"""Bounded utterance RMS envelopes from actual mono PCM, not phoneme alignment."""
import hashlib
import json
import math
import struct
import wave
from pathlib import Path


def extract(wav_path, timeline):
    p = Path(wav_path)
    audio = timeline["audio"]
    if p.stat().st_size > 116_000_000:
        raise ValueError("PCM exceeds diagnostic size bound")
    if hashlib.sha256(p.read_bytes()).hexdigest() != audio["sha256"]:
        raise ValueError("narration hash mismatch")
    with wave.open(str(p), "rb") as w:
        rate, count = w.getframerate(), w.getnframes()
        if (w.getnchannels(), w.getsampwidth(), rate, count) != (1, 2, audio["sample_rate"], audio["sample_count"]):
            raise ValueError("requires matching mono 16-bit PCM narration")
        if not 8000 <= rate <= 192000 or count > rate * 300:
            raise ValueError("invalid or excessive narration clock")
        hop = round(rate * .02)
        tracks = []
        previous = 0
        for row in timeline["records"]:
            if row.get("kind") != "phrase":
                continue
            a, b, speaker = row["start"], row["end"], row["speaker"]
            if not isinstance(speaker, str) or not speaker or type(a) is not int or type(b) is not int or not previous <= a < b <= count:
                raise ValueError("invalid speaker interval")
            previous = b
            w.setpos(a)
            rms = []
            remaining = b-a
            while remaining:
                n = min(hop, remaining)
                data = w.readframes(n)
                if len(data) != n*2:
                    raise ValueError("incomplete PCM")
                v = struct.unpack("<%dh" % n, data)
                rms.append(math.sqrt(sum(x*x for x in v)/n))
                remaining -= n
            peak = sorted(rms)[min(len(rms)-1, int(len(rms)*.95))]
            values = [round(.86*math.sqrt(min(1, max(0, (x/peak-.055)/.945))), 4) if peak > 16 else 0 for x in rms]
            tracks.append(dict(speaker=speaker, sampleRate=rate, hop=hop,
                               startSample=a, endSample=b, values=values))
    if not tracks:
        raise ValueError("no speaker phrases")
    return dict(schema="video-creator.vocal-activity", version=1, method="pcm-rms-20ms",
                audioSha256=audio["sha256"], tracks=tracks, limitation="Amplitude-only jaw motion; not phonemes or lip-sync.")
