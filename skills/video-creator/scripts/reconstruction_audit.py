"""Read-only reconstruction input audit; does not execute or recover source."""
import argparse
import json
import os
from pathlib import Path
import re
import sys

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import cleanup_plan as planner
from cleanup_plan import inv


def extended_dependencies(root, snapshot, mix_evidence):
    """Verify existing audio pins and ledger-owned source snapshots, never execute assets."""
    from asset_registry import verify_snapshot, AssetError
    from pathlib import PurePosixPath
    files={f["path"]:f for f in snapshot["files"]}
    records=[]
    blockers=[]
    def record(key,path,expected=None,license=None):
        item=files.get(path)
        actual=item["sha256"] if item else None
        status="missing" if item is None else "unpinned" if expected is None else "matched" if expected==actual else "changed"
        records.append(dict(key=key,path=path,expected_sha256=expected,actual_sha256=actual,status=status,license=license))
        if status!="matched":
            blockers.append(dict(reason="dependency "+status,key=key,path=path))
    def owned(path,stage):
        item=files.get(path)
        if not item:
            return None
        pins={r["sha256"] for r in item["references"] if r["stage"]==stage and r["source"] in ("ledger.output","ledger.validation") and r["sha256"] is not None}
        return item["sha256"] if pins=={item["sha256"]} else None
    for path,item in sorted(files.items()):
        if PurePosixPath(path).name!="manifest.json" or not path.startswith("asset-snapshots/"):
            continue
        pin=owned(path,"creative-plan")
        record("source-snapshot",path,pin)
        if pin is None:
            continue
        try:
            result=verify_snapshot((root/path).parent,pin)
            if result["experiment"]:
                blockers.append(dict(reason="experimental source snapshot",path=path))
            doc,_=inv.document(root/path)
            for row in doc["assets"]:
                source=(PurePosixPath(path).parent/inv.portable(row["filename"])).as_posix()
                record("snapshot-source",source,row["source_sha256"])
        except (AssetError,OSError,ValueError,KeyError,TypeError) as exc:
            blockers.append(dict(reason="snapshot verification failed",path=path,detail=str(exc)))
    if mix_evidence is None:
        blockers.append({"reason":"mix evidence not selected"})
        return records,blockers
    path=inv.portable(mix_evidence)
    pin=owned(path,"sound")
    record("mix-evidence",path,pin)
    if pin is None:
        return records,blockers
    doc,actual=inv.document(root/path)
    if actual!=pin or doc.get("passed") is not True:
        raise ValueError("mix evidence changed or did not pass")
    base=PurePosixPath(path).parent
    output=inv.portable(doc["output"]["path"])
    for _ in PurePosixPath(output).parent.parts:
        if base==PurePosixPath("."):
            raise ValueError("mix output escapes project")
        base=base.parent
    def resolve(value):
        return inv.spec_relative(root,base,value)
    def dep(key,value,expected=None,license=None):
        try:
            resolved=resolve(value)
            record(key,resolved,expected,license)
            return resolved
        except (OSError,ValueError) as exc:
            blockers.append(dict(reason="unsafe or unresolved audio reference",key=key,detail=str(exc)))
            return None
    dep("mix-narration",doc["narration"]["path"],doc["narration"]["sha256"])
    provenance=doc.get("provenance")
    if not isinstance(provenance,dict):
        raise ValueError("missing audio provenance")
    for value,row in sorted(provenance.items()):
        dep("audio-asset",value,row["sha256"],row.get("license"))
        if not row.get("license"):
            blockers.append(dict(reason="missing recorded license",path=value))
    spec_path=resolve(inv.portable(doc["spec"]))
    spec_pin=owned(spec_path,"sound")
    record("mix-specification",spec_path,spec_pin)
    if spec_path in files:
        spec,actual=inv.document(root/spec_path)
        if actual!=files[spec_path]["sha256"]:
            raise ValueError("mix specification changed")
        used=[]
        if spec.get("music"):
            used.append(spec["music"]["file"])
        for field in ("sfx","ambience"):
            used.extend(row["file"] for row in spec.get(field,[]))
        used.extend(row["file"] for row in (spec.get("foley") or {}).get("events",[]))
        if set(used)!=set(provenance):
            blockers.append({"reason":"mix specification assets differ from recorded provenance"})
        if spec.get("narration")!=doc["narration"]["path"] or spec.get("output")!=doc["output"]["path"]:
            blockers.append({"reason":"mix specification differs from recorded narration or output"})
        if spec.get("manifest"):
            manifest_path=resolve(spec["manifest"])
            record("audio-manifest",manifest_path,owned(manifest_path,"sound"))
            if manifest_path in files:
                manifest,actual=inv.document(root/manifest_path)
                if actual!=files[manifest_path]["sha256"]:
                    raise ValueError("audio manifest changed")
                known={a["sha256"]:(a.get("license"),a.get("kind")) for a in manifest["assets"].values()}
                if any(known.get(a["sha256"])!=(a.get("license"),a.get("kind")) for a in provenance.values()):
                    blockers.append({"reason":"audio manifest disagrees with recorded provenance"})
        elif provenance:
            blockers.append({"reason":"audio manifest missing from specification"})
        if doc.get("foley"):
            action_pin=doc["foley"]["source_sha256"]
            matches=[p for p,f in files.items() if f["sha256"]==action_pin]
            if not matches or (spec.get("foley") or {}).get("source_sha256")!=action_pin:
                blockers.append({"reason":"foley action source pin unresolved"})
            else:
                record("foley-action-source",matches[0],action_pin)
    return records,blockers


def audit(project, render_evidence, mappings=None, *, mix_evidence=None, extended=False):
    snapshot=inv.inventory(project)
    root=Path(os.path.abspath(project))
    files={f["path"]:f for f in snapshot["files"]}
    blockers=list(snapshot["issues"])+list(snapshot["excluded"])
    if any(Path(p).name.endswith(".lock") for p in files):
        blockers.append({"reason":"writer lock present"})
    rel=inv.portable(render_evidence)
    item=files.get(rel)
    if not item or not any(r["stage"]=="visual-production" and r["source"] in ("ledger.output","ledger.validation") for r in item["references"]):
        raise ValueError("render evidence is not ledger-owned")
    evidence,sha=inv.document(root/rel)
    if sha!=item["sha256"] or evidence.get("failures")!=[] or evidence.get("window"):
        raise ValueError("render evidence changed or is not a successful full render")
    inputs=evidence.get("inputs")
    if not isinstance(inputs,dict) or not inputs or len(inputs)>1000:
        raise ValueError("missing or unsupported renderer input pins")
    mappings={} if mappings is None else mappings
    if not isinstance(mappings,dict) or set(mappings)-set(inputs):
        raise ValueError("unknown input mapping")
    records=[]
    for key,record in sorted(inputs.items()):
        source=record["path"]
        expected=record["sha256"]
        if not isinstance(source,str) or not source or not isinstance(expected,str) or not re.fullmatch("[0-9a-f]{64}",expected):
            raise ValueError("invalid renderer input pin")
        # Never read an arbitrary absolute path from historical evidence.
        # Explicit mappings locate moved source inside this project or installed package.
        target=mappings.get(key)
        scope=None
        relative=None
        if target is not None:
            if not isinstance(target,dict) or target.get("scope") not in ("project","package"):
                raise ValueError("invalid input mapping")
            scope=target["scope"]
            relative=inv.portable(target["path"])
        else:
            p=Path(source)
            for name,base in (("project",root),("package",inv.PACKAGE)):
                if p.is_absolute() and p.is_relative_to(base):
                    scope=name
                    relative=inv.portable(p.relative_to(base).as_posix())
                    break
        status="unresolved"
        actual=None
        try:
            if scope=="project":
                if relative in files:
                    actual=files[relative]["sha256"]
            elif scope=="package":
                p=inv.PACKAGE
                for part in relative.split("/"):
                    p=p/part
                    if inv.linked(p.lstat()):
                        raise ValueError("linked package input")
                actual,_=inv.digest(p)
            if actual is not None:
                status="matched" if actual==expected else "changed"
            elif scope is not None:
                status="missing"
        except (OSError,ValueError):
            status="unsafe-or-missing"
        records.append(dict(key=key,recorded_path=source,scope=scope,path=relative,
                            expected_sha256=expected,actual_sha256=actual,status=status))
        if status!="matched":
            blockers.append(dict(reason="renderer input "+status,key=key))
    for key in ("renderer","topic","timeline","audio"):
        if key not in inputs:
            blockers.append(dict(reason="required renderer input absent",key=key))
    if not isinstance(evidence.get("settings"),dict) or not evidence.get("browser"):
        blockers.append({"reason":"render settings or backend runtime identity missing"})
    dependency_records,dependency_blockers=extended_dependencies(root,snapshot,mix_evidence) if extended or mix_evidence is not None else ([],[])
    ledger,ledger_sha=inv.document(root/"project.json")
    if ledger_sha!=snapshot["ledger_sha256"] or inv.inventory(root)!=snapshot:
        raise ValueError("project changed during source audit")
    return dict(schema="video-creator.reconstruction-audit",version=1,project_id=snapshot["project_id"],
        ledger_sha256=ledger_sha,inventory_sha256=planner.pin(snapshot),render_evidence=dict(path=rel,sha256=sha),
        renderer_inputs=records,settings=evidence.get("settings"),browser=evidence.get("browser"),
        config=ledger.get("config"),recorded_inputs_match=not blockers,blockers=blockers,
        extended_dependencies=dependency_records,extended_blockers=dependency_blockers,
        extended_inputs_match=(not blockers and not dependency_blockers) if extended or mix_evidence is not None else None,
        reconstruction_verified=False,cleanup_authorized=False,
        limitations=["Recorded renderer pins and optional audio/source snapshot pins are checked; transitive imports, unregistered visual assets, fonts, model and runtime availability require separate review.",
                     "Historical absolute paths are not accessed outside the selected project or installed package.",
                     "No source is copied, executed, restored or regenerated. Matching hashes do not establish reconstruction readiness."])


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("project")
    p.add_argument("--render-evidence",required=True)
    p.add_argument("--mappings",type=Path)
    p.add_argument("--mix-evidence")
    p.add_argument("--extended",action="store_true")
    a=p.parse_args()
    try:
        mappings=inv.document(a.mappings)[0] if a.mappings else None
        result=audit(a.project,a.render_evidence,mappings,mix_evidence=a.mix_evidence,extended=a.extended)
        print(json.dumps(result,ensure_ascii=True,indent=2))
        return 0 if result["recorded_inputs_match"] and result["extended_inputs_match"] is not False else 1
    except (OSError,ValueError,KeyError,TypeError,AttributeError) as exc:
        print("source audit refused: "+str(exc),file=sys.stderr)
        return 1

if __name__=="__main__":
    raise SystemExit(main())
