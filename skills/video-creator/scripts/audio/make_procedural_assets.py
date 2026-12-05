"""Generate original procedural audio assets with FFmpeg (lavfi) and write a provenance manifest.

No third-party samples are used; every asset is synthesized from the exact command recorded in the manifest.
Packaged from experiments/E10/audio-mix/make_procedural_assets.py (P014.3C); synthesis commands unchanged.
Usage: python make_procedural_assets.py <out_dir> [--music-seconds 70] [--overwrite]   (out_dir must be outside the Skill package)
"""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

LICENSE = "Original procedural audio synthesized in this project with FFmpeg lavfi; no third-party samples or recordings."

# Four-chord pad (Cmaj7, Am7, Fmaj7, G6), 4 s per chord, soft attack/release at each change so frequency switches are silent.
CHORDS = [[130.81, 261.63, 329.63, 493.88], [110.0, 261.63, 220.0, 392.0], [87.31, 174.61, 220.0, 329.63], [98.0, 196.0, 246.94, 329.63]]


# RC.21 environment sets: procedural approximations of real environments (not recordings). Each entry:
# (name, kind, seconds or None for the ambience length, lavfi source, filter, diegetic, note). Prefer rights-cleared
# real recordings when the project has them; these keep every scene from falling back to generic whooshes.
ENVIRONMENTS = {
    "kitchen": [
        ("kitchen-room", "ambience", None, "anoisesrc=color=pink:sample_rate=48000:seed=71:duration={d}", "highpass=f=90,lowpass=f=1800,volume=-21dB", True, "small room tone with faint appliance hum"),
        ("gas-burner", "ambience", None, "anoisesrc=color=brown:sample_rate=48000:seed=73:duration={d}", "highpass=f=60,lowpass=f=520,tremolo=f=11:d=0.25,volume=-16dB", True, "gas flame roar under a pot"),
        ("simmer", "ambience", None, "anoisesrc=color=pink:sample_rate=48000:seed=79:duration={d}", "bandpass=f=900:width_type=h:w=1300,tremolo=f=7:d=0.8,tremolo=f=13:d=0.5,volume=-4dB", True, "water simmering / boiling bubbles"),
        ("steam-hiss", "sfx", 2.6, "anoisesrc=color=white:sample_rate=48000:seed=83:duration={d}", "highpass=f=2600,lowpass=f=9000,afade=t=in:d=0.35,afade=t=out:st=1.7:d=0.9,volume=-10dB", True, "steam escaping a vent"),
        ("cooker-whistle", "sfx", 1.9, "aevalsrc='0.32*sin(2*PI*(2150+60*sin(2*PI*7*t))*t)*min(1,t*8)*min(1,(1.9-t)*3)':s=48000:d={d}", "highpass=f=600,volume=-8dB", True, "pressure-regulator whistle (tonal approximation)"),
        ("lid-clink", "foley", .35, "aevalsrc='(0.25*sin(2*PI*1870*t)+0.15*sin(2*PI*3120*t))*exp(-22*t)':s=48000:d={d}", "volume=-6dB", True, "metal lid contact"),
    ],
    "railway": [
        ("rail-roll", "ambience", None, "anoisesrc=color=brown:sample_rate=48000:seed=91:duration={d}", "lowpass=f=240,highpass=f=30,volume=-8dB", True, "steel wheels rolling on continuously welded rail (no joint clicks)"),
        ("rail-clack", "ambience", None, "aevalsrc='0.6*exp(-60*mod(t,0.86))*sin(2*PI*140*t)+0.45*exp(-60*mod(t-0.11,0.86))*sin(2*PI*120*t)':s=48000:d={d}", "lowpass=f=900,volume=-6dB", True, "wheelsets crossing rail joints (jointed track: the clickety-clack)"),
        ("rail-wind", "ambience", None, "anoisesrc=color=pink:sample_rate=48000:seed=97:duration={d}", "highpass=f=120,lowpass=f=2600,volume='0.6+0.25*sin(2*PI*0.13*t)':eval=frame,volume=-18dB", True, "open-air wind beside the track"),
        ("wheel-squeal", "sfx", 1.4, "aevalsrc='0.2*sin(2*PI*(3400+120*sin(2*PI*5*t))*t)*min(1,t*6)*min(1,(1.4-t)*4)':s=48000:d={d}", "volume=-14dB", True, "flange squeal in a curve"),
    ],
    "airport": [
        ("apron", "ambience", None, "anoisesrc=color=brown:sample_rate=48000:seed=101:duration={d}", "highpass=f=40,lowpass=f=900,volume=-14dB", True, "open apron rumble and distant traffic"),
        ("jet-idle", "ambience", None, "aevalsrc='0.08*sin(2*PI*3150*t)+0.05*sin(2*PI*6300*t)+0.03*sin(2*PI*1575*t)':s=48000:d={d}", "volume=-12dB", True, "turbofan idle whine (tonal component; layer with apron)"),
        ("fuel-pump", "ambience", None, "aevalsrc='0.2*sin(2*PI*95*t)+0.08*sin(2*PI*190*t)':s=48000:d={d}", "tremolo=f=4:d=0.15,volume=-16dB", True, "refuelling truck pump"),
    ],
    "water": [
        ("water-flow", "ambience", None, "anoisesrc=color=pink:sample_rate=48000:seed=111:duration={d}", "bandpass=f=1200:width_type=h:w=2600,tremolo=f=3:d=0.3,volume=-12dB", True, "flowing stream or channel"),
        ("water-wheel", "ambience", None, "aevalsrc='0.4*exp(-30*mod(t,1.6))*sin(2*PI*180*t)':s=48000:d={d}", "lowpass=f=700,volume=-10dB", True, "paddles slapping water once per paddle pass"),
    ],
    "interior": [
        ("ventilation", "ambience", None, "anoisesrc=color=pink:sample_rate=48000:seed=131:duration={d}", "highpass=f=75,lowpass=f=900,volume=-10dB", True, "filtered airflow approximation for an operating ventilation source"),
        ("fan-motor", "ambience", None, "aevalsrc='(0.12*sin(2*PI*50*t)+0.035*sin(2*PI*100*t))*(0.85+0.15*sin(2*PI*4*t))':s=48000:d={d}", "lowpass=f=600,volume=-9dB", True, "rotating fan motor approximation; not a recording or a calibrated speed model"),
        ("distant-activity", "ambience", None, "anoisesrc=color=pink:sample_rate=48000:seed=137:duration={d}", "bandpass=f=460:width_type=h:w=600,tremolo=f=0.7:d=0.5,volume=-16dB", True, "indistinct distant activity texture; not intelligible speech or recorded crowd"),
    ],
    "street": [
        ("distant-road", "ambience", None, "anoisesrc=color=brown:sample_rate=48000:seed=139:duration={d}", "highpass=f=40,lowpass=f=650,volume=-10dB", True, "distant road rumble approximation; not specific vehicle recordings"),
        ("passing-road", "sfx", 3.6, "anoisesrc=color=pink:sample_rate=48000:seed=149:duration={d}", "highpass=f=80,lowpass=f=1400,afade=t=in:d=1.4,afade=t=out:st=1.8:d=1.8,volume=-8dB", True, "passing road-noise envelope; synchronize only with a corresponding passing source"),
    ],
    "space": [
        ("space-drone", "music", None, "aevalsrc='0.12*sin(2*PI*55*t)+0.08*sin(2*PI*82.4*t)+0.06*sin(2*PI*110.3*t)':s=48000:d={d}", "volume='0.75+0.25*sin(2*PI*0.05*t)':eval=frame,lowpass=f=700,volume=-14dB", False,
         "cinematic, non-diegetic bed: sound does not travel through vacuum; never present it as recorded spacecraft sound"),
    ],
}


def pick(k):
    a, b, c, d = (ch[k] for ch in CHORDS)
    return f"if(eq(s,0),{a},if(eq(s,1),{b},if(eq(s,2),{c},{d})))"


def pad_expr():
    env = "(1-exp(-mod(t,4)*2.5))*min(1,(4-mod(t,4))/0.6)"
    notes = "+".join(f"{amp}*sin(2*PI*{pick(k)}*t)" for k, amp in enumerate([0.16, 0.10, 0.09, 0.07]))
    # aevalsrc has no variables; substitute the chord index s inline.
    return f"({notes})*{env}*(0.85+0.15*sin(2*PI*0.2*t))".replace("s,", "floor(mod(t,16)/4),")


def assets(music_seconds, ambience_seconds=None, foley=False, environment=None):
    pad = pad_expr()
    result = {
        "music-pad": dict(kind="music", seconds=music_seconds, args=[
            "-f", "lavfi", "-i", f"aevalsrc='{pad}|{pad}':s=48000:d={music_seconds}",
            "-af", "lowpass=f=2200,aecho=0.8:0.6:120|190:0.25|0.18,volume=-6dB"]),
        "whoosh": dict(kind="sfx", seconds=0.7, args=[
            "-f", "lavfi", "-i", "anoisesrc=color=pink:sample_rate=48000:duration=0.7:seed=7",
            "-af", "bandpass=f=1400:width_type=h:w=1800,afade=t=in:d=0.32:curve=exp,afade=t=out:st=0.32:d=0.38:curve=exp,pan=stereo|c0=c0|c1=c0,volume=-4dB"]),
        "pop": dict(kind="sfx", seconds=0.18, args=[
            "-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*660*t)*exp(-t*38)+0.25*sin(2*PI*1320*t)*exp(-t*60)|0.5*sin(2*PI*660*t)*exp(-t*38)+0.25*sin(2*PI*1320*t)*exp(-t*60)':s=48000:d=0.18"]),
        "rumble": dict(kind="sfx", seconds=3.5, args=[
            "-f", "lavfi", "-i", "anoisesrc=color=brown:sample_rate=48000:duration=3.5:seed=11",
            "-af", "lowpass=f=260,afade=t=in:d=1.2,afade=t=out:st=2.0:d=1.5,pan=stereo|c0=c0|c1=c0,volume=-2dB"]),
        "chime": dict(kind="sfx", seconds=1.8, args=[
            "-f", "lavfi", "-i", "aevalsrc='(0.3*sin(2*PI*523.25*t)+0.22*sin(2*PI*659.25*t)+0.18*sin(2*PI*783.99*t))*exp(-t*2.2)|(0.3*sin(2*PI*523.25*t)+0.22*sin(2*PI*659.25*t)+0.18*sin(2*PI*783.99*t))*exp(-t*2.2)':s=48000:d=1.8"]),
    }
    if ambience_seconds is not None:
        d = ambience_seconds
        for name, source, filt in [
            ("room-tone", "anoisesrc=color=pink:sample_rate=48000:seed=31", "highpass=f=65,lowpass=f=550,volume=-22dB"),
            ("wind", "anoisesrc=color=brown:sample_rate=48000:seed=37", "highpass=f=70,lowpass=f=1100,volume='0.55+0.35*sin(2*PI*0.19*t)':eval=frame,volume=-14dB"),
            ("rain", "anoisesrc=color=white:sample_rate=48000:seed=41", "highpass=f=450,lowpass=f=6500,volume=-24dB"),
            ("machine-hum", "aevalsrc='0.22*sin(2*PI*55*t)+0.09*sin(2*PI*110*t)+0.03*sin(2*PI*165*t)':s=48000", "volume='0.8+0.15*sin(2*PI*0.7*t)':eval=frame,volume=-12dB"),
        ]:
            # All sources are mono and converted to stereo by the existing output contract.
            result[name] = dict(kind="ambience", seconds=d, args=[
                "-f", "lavfi", "-i", source + (f":d={d}" if name == "machine-hum" else f":duration={d}"),
                "-af", filt])
    if environment is not None:
        if ambience_seconds is None:
            raise SystemExit("--environment needs --ambience-seconds")
        d = ambience_seconds
        for name, kind, length, source, filt, diegetic, note in ENVIRONMENTS[environment]:
            n = d if length is None else length
            src = source.replace("{d}", str(n))
            result[name] = dict(kind=kind, seconds=n, environment=environment, diegetic=diegetic, note=note, args=["-f", "lavfi", "-i", src, "-af", filt])
    if foley:
        for name, seed, color, band, length, attack, decay in [
            ("step-wood", 51, "pink", "bandpass=f=230:width_type=h:w=350", .22, .008, .16),
            ("step-stone", 53, "white", "bandpass=f=950:width_type=h:w=1500", .16, .003, .12),
            ("cloth-rustle", 59, "pink", "bandpass=f=1700:width_type=h:w=2200", .3, .05, .2),
            ("paper-rustle", 67, "white", "bandpass=f=2400:width_type=h:w=2600", .18, .015, .13),
            ("wood-impact", 61, "brown", "bandpass=f=180:width_type=h:w=280", .24, .004, .2),
            ("step-carpet", 151, "pink", "bandpass=f=170:width_type=h:w=250", .19, .008, .14),
            ("step-gravel", 157, "white", "bandpass=f=1800:width_type=h:w=2200", .24, .006, .18),
            ("page-turn", 163, "white", "bandpass=f=1800:width_type=h:w=2200", .42, .06, .27),
            ("door-close", 167, "brown", "bandpass=f=140:width_type=h:w=220", .32, .006, .26),
        ]:
            result[name] = dict(kind="foley", seconds=length, args=[
                "-f", "lavfi", "-i", f"anoisesrc=color={color}:sample_rate=48000:seed={seed}:duration={length}",
                "-af", f"{band},afade=t=in:d={attack},afade=t=out:st={length-decay}:d={decay}:curve=exp"])
        for name, freqs, length, decay in [
            ("metal-contact", [830, 1370, 2310], .32, 17),
            ("gear-click", [680, 1430, 2620], .08, 65),
            ("key-tap", [620, 1730, 2850], .065, 85),
            ("latch-click", [420, 1090, 2540], .12, 42),
        ]:
            expr = "+".join(f"{.22/(i+1)}*sin(2*PI*{hz}*t)" for i, hz in enumerate(freqs))
            result[name] = dict(kind="foley", seconds=length, args=[
                "-f", "lavfi", "-i", f"aevalsrc='({expr})*exp(-{decay}*t)':s=48000:d={length}"])
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("out_dir", type=Path)
    parser.add_argument("--music-seconds", type=float, default=70.0)
    parser.add_argument("--ambience-seconds", type=float, help="also generate four original ambient beds")
    parser.add_argument("--foley", action="store_true", help="also generate original action sounds")
    parser.add_argument("--environment", choices=sorted(ENVIRONMENTS), help="also generate an environment set (needs --ambience-seconds)")
    parser.add_argument("--only", nargs="+", help="generate only explicitly requested asset names")
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()
    if args.ambience_seconds is not None and not 0.1 <= args.ambience_seconds <= 600:
        parser.error("--ambience-seconds must be 0.1..600")
    selected = assets(args.music_seconds, args.ambience_seconds, args.foley, args.environment)
    if args.only:
        if len(set(args.only)) != len(args.only) or any(n not in selected for n in args.only):
            parser.error('unknown/duplicate asset; enable --foley or --ambience-seconds when needed')
        selected = {n:selected[n] for n in args.only}
    if args.out_dir.resolve().is_relative_to(Path(__file__).resolve().parents[2]):
        raise SystemExit("Generated assets must live outside the Skill package")
    existing = [p for p in [args.out_dir / "assets-manifest.json", *(args.out_dir / f"{n}.wav" for n in selected)] if p.exists()]
    if existing and not args.overwrite:
        raise SystemExit(f"Assets already exist ({existing[0]}); pass --overwrite to regenerate them")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {"license_policy": LICENSE, "generator": "FFmpeg lavfi", "assets": {}}
    for name, spec in selected.items():
        path = args.out_dir / f"{name}.wav"
        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *spec["args"], "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", str(path)]
        subprocess.run(command, check=True)
        manifest["assets"][name] = dict(file=path.name, kind=spec["kind"], seconds=spec["seconds"], license=LICENSE,
                                        sha256=hashlib.sha256(path.read_bytes()).hexdigest(), command=command[:-1] + ["<file>"],
                                        **({k: spec[k] for k in ("environment", "diegetic", "note")} if "environment" in spec else {}))
    (args.out_dir / "assets-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: v["sha256"][:12] for k, v in manifest["assets"].items()}))


if __name__ == "__main__":
    main()
