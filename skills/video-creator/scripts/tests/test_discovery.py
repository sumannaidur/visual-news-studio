import argparse
from datetime import timedelta
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import discovery as d


def candidate():
    ts=d.stamp()
    return dict(schema="video-creator.discovery-candidate",version=1,concept_key="fixture-mechanism",question="Why does this synthetic fixture move?",aliases=["Synthetic fixture motion explained"],angle="Fixture",category="testing",hook="Fixture",payoff="Fixture",visual_plan="Fixture",limitations="Synthetic only",kind="current",event_at=(d.now()-timedelta(minutes=5)).isoformat(),event_status="occurred",event_date_basis="Synthetic time",fresh_development="Synthetic new event",checked_at=ts,
        sources=[dict(url="https://example.org/report",title="Primary fixture",finding="Test",publisher="A",role="primary",accessed_at=ts),dict(url="https://example.com/report",title="Independent fixture",finding="Test",publisher="B",role="independent",accessed_at=ts)],
        coverage_checks=[dict(platform=p,query=f"fixture {n}",language="en",status="checked",checked_at=ts,observation="Synthetic test only",results=[]) for p,n in (("web",1),("web",2),("youtube",1),("youtube",2),("instagram",1))],
        audience=dict(segment="Test viewers",geography="Test",locale="en-IN",need="Test",rationale="Test",distribution_strategy="Test",signals=[dict(url="https://example.org/question",observation="Synthetic only",accessed_at=ts)],platforms={p:dict(format="vertical",positioning="Test",discovery_terms="Test") for p in ("youtube","instagram")}),
        geographic_scope="worldwide",event_location="Synthetic fixture location",geography_basis="Synthetic evidence",
        coverage_status="limited",public_value_reason="Synthetic public-interest fixture",coverage_gap_reason="Synthetic coverage fixture",
        curiosity_plan=dict(contrast="One synthetic route is slightly shorter but much faster",
            opening_shot="Two route traces start side by side with different arrival clocks",
            early_answer="The shorter path alone does not account for the time savings",
            next_question="What lets one vehicle keep moving?",
            final_reveal="A cross-section shows vehicles flowing past a junction without stopping",
            viewer_stakes="Drivers can see why the apparent shortcut matters",
            source_urls=["https://example.org/report"]),
        assessment={k:dict(value=4,reason="Fixture only") for k in d.WEIGHTS})


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name).resolve()
        # Never read the real owner's branding or publish state in a synthetic fixture.
        profile=patch('publish.profile_path',return_value=self.root/'fixture-profile.json')
        profile.start()
        self.addCleanup(profile.stop)
        self.db=d.connect(self.root/"queue.sqlite3")
        self.addCleanup(self.db.close)

    def cmd(self,op,**kw):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            r=d.command(self.db,argparse.Namespace(command=op,**kw))
            self.db.commit()
            return r
        except Exception:
            self.db.rollback()
            raise

    def add(self,c):
        path=self.root/"candidate.json"
        path.write_text(json.dumps(c),encoding="utf-8")
        return self.cmd("add",file=path)

    def test_queue_duplicate_and_reservation(self):
        c=candidate()
        r=self.add(c)
        self.assertTrue(r["accepted"])
        self.assertEqual(r["priority"],80)
        c["concept_key"]="other-key"
        self.assertFalse(self.add(c)["accepted"])
        self.assertEqual(self.cmd("reserve")["topic"]["id"],r["id"])
        self.assertEqual(self.cmd("reserve")["action"],"resume-existing")
        self.cmd("block",id=r["id"],reason="test blocker")
        self.assertEqual(self.cmd("next")["action"],"discover")
        self.cmd("retry",id=r["id"])
        self.assertEqual(self.cmd("next")["topic"]["id"],r["id"])

    def test_independent_reservation_and_project_identity(self):
        first=candidate()
        second=candidate()
        second.update(concept_key="other-fixture",question="Where did the archive disappear?",aliases=[])
        a,b=self.add(first),self.add(second)
        self.assertTrue(a["accepted"] and b["accepted"])
        self.cmd("reserve",independent=True,topic_id=a["id"])
        self.cmd("reserve",independent=True,topic_id=b["id"])
        self.assertEqual(len(self.cmd("list")["active"]),2)
        self.assertEqual(self.cmd("reserve")["action"],"resume-existing")
        for c,r in [(first,a),(second,b)]:
            root=self.root/c["concept_key"];root.mkdir()
            topic=root/"topic.txt";topic.write_text(c["question"],encoding="utf-8")
            ledger=dict(schema="video-creator.project",version=1,id="same-project",scene_contract="subject-neutral-v1",topic=dict(path="topic.txt",sha256=d.digest(topic)),stages={s:dict(state="pending",outputs=[]) for s in d.STAGES})
            (root/"project.json").write_text(json.dumps(ledger),encoding="utf-8")
            if r==a:
                self.cmd("link",id=r["id"],project=root)
            else:
                with self.assertRaisesRegex(ValueError,"already associated"):
                    self.cmd("link",id=r["id"],project=root)
                ledger["id"]="second-project"
                (root/"project.json").write_text(json.dumps(ledger),encoding="utf-8")
                self.cmd("link",id=r["id"],project=root)
        self.assertEqual(len(self.cmd("list")["active"]),2)
        self.cmd("block",id=b["id"],reason="fixture blocker")
        ledger["id"]="changed-project"
        (root/"project.json").write_text(json.dumps(ledger),encoding="utf-8")
        with self.assertRaisesRegex(ValueError,"identity changed"):
            self.cmd("retry",id=b["id"])

    def test_reality_story_priority_and_policy_refresh(self):
        # The numerical ranking is editorial preference, not a quality predictor.
        strong=candidate()
        strong["assessment"]["coverage_gap"]["value"]=3
        strong["assessment"]["curiosity"]["value"]=5
        strong["assessment"]["evidence"]["value"]=5
        strong["assessment"]["timeliness"]["value"]=5
        obscure=candidate()
        obscure.update(concept_key="unrelated-fixture",question="Where did a synthetic archive go?",aliases=[])
        obscure["assessment"]["coverage_gap"]["value"]=5
        obscure["assessment"]["curiosity"]["value"]=4
        obscure["assessment"]["evidence"]["value"]=3
        obscure["assessment"]["timeliness"]["value"]=2
        a=self.add(strong)
        b=self.add(obscure)
        self.assertTrue(a["accepted"] and b["accepted"])
        self.assertGreater(a["priority"],b["priority"])
        self.assertEqual(self.cmd("next")["topic"]["id"],a["id"])
        old=json.loads(d.row(self.db,a["id"])["candidate"])
        old.pop("editorial_policy")
        self.db.execute("UPDATE topics SET candidate=? WHERE id=?",(json.dumps(old),a["id"]))
        listing=self.cmd("list")
        self.assertEqual([x["id"] for x in listing["stale"]],[a["id"]])
        self.assertEqual(self.cmd("next")["topic"]["id"],b["id"])
        path=self.root/"refresh.json"
        path.write_text(json.dumps(strong),encoding="utf-8")
        refreshed=self.cmd("refresh",id=a["id"],file=path)
        self.assertEqual(refreshed["candidate"]["editorial_policy"],d.EDITORIAL_POLICY)
        self.assertEqual(self.cmd("reserve")["topic"]["id"],a["id"])
        # Active work must remain resumable even if the policy has changed.
        old=json.loads(d.row(self.db,a["id"])["candidate"])
        old.pop("editorial_policy")
        self.db.execute("UPDATE topics SET candidate=? WHERE id=?",(json.dumps(old),a["id"]))
        self.assertEqual(self.cmd("next")["action"],"resume-existing")
        self.cmd("block",id=a["id"],reason="fixture only")
        with self.assertRaises(ValueError):
            self.cmd("retry",id=a["id"])

    def test_curiosity_gate_holds_weak_or_unsupported_angles(self):
        weak=candidate()
        weak["assessment"]["curiosity"]["value"]=3
        with self.assertRaisesRegex(ValueError,"strong curiosity"):
            self.add(weak)
        for field, value, error in (
            ("opening_shot", "", "opening_shot"),
            ("early_answer", candidate()["curiosity_plan"]["final_reveal"], "final reveal"),
            ("next_question", candidate()["question"], "next question"),
            ("source_urls", ["https://example.com/report"], "primary evidence"),
            ("source_urls", ["https://example.org/unrecorded"], "checked sources"),
        ):
            with self.subTest(field=field,error=error):
                c=candidate()
                c["curiosity_plan"][field]=value
                with self.assertRaisesRegex(ValueError,error):
                    self.add(c)
        old=candidate()
        old.pop("curiosity_plan")
        with self.assertRaisesRegex(ValueError,"requires a curiosity plan"):
            self.add(old)
        self.assertEqual(self.cmd("next")["action"],"discover")
        self.assertTrue(self.add(candidate())["accepted"])

    def test_timely_priority_and_export(self):
        older=candidate()
        older.update(event_at=(d.now()-timedelta(days=3)).isoformat(),
                     assessment={k:dict(value=5,reason="Fixture") for k in d.WEIGHTS})
        older["assessment"]={k:dict(value=4,reason="Fixture") for k in d.WEIGHTS}
        older["assessment"]["timeliness"]["value"]=5
        self.add(older)
        for kind in ("evergreen", "seasonal"):
            with self.assertRaisesRegex(ValueError, "requires a current development"):
                self.add({**older, "kind": kind})
        upcoming=candidate()
        upcoming.update(concept_key="upcoming-fixture",question="What will the synthetic event reveal?",aliases=[],kind="current",event_at=(d.now()+timedelta(hours=6)).isoformat(),event_status="scheduled",event_date_basis="Synthetic exact time",fresh_development="Synthetic new event")
        upcoming["assessment"]["timeliness"]["value"]=1
        r=self.add(upcoming)
        self.assertEqual(self.cmd("next")["topic"]["id"],r["id"])
        bad=dict(upcoming,concept_key="past-fixture",question="Past fixture event",event_at=(d.now()-timedelta(days=8)).isoformat(),event_status="occurred")
        with self.assertRaises(ValueError): self.add(bad)
        bad=dict(upcoming,event_status="occurred")
        with self.assertRaises(ValueError): self.add(bad)
        result=self.cmd("export",output=self.root/"topics.csv")
        self.assertEqual(result["rows"],2)
        self.assertIn(upcoming["question"],(self.root/"topics.csv").read_text(encoding="utf-8-sig"))

    def test_india_first_current_order_and_rejections(self):
        # Equal geographic rank for Indian regions; quality before freshness.
        # Keep worldwide second, even for a high-quality recent candidate.
        ids={}
        for scope,days,score in (("worldwide",0,5),("bengaluru",2,5),("karnataka",0,4),("india",0,4)):
            c=candidate()
            c.update(concept_key="scope-"+scope,question="Synthetic story at "+scope,aliases=[],kind="current",
                     geographic_scope=scope,event_at=(d.now()-timedelta(days=days,minutes=5)).isoformat(),
                     event_status="occurred",event_date_basis="Synthetic exact time",fresh_development="Synthetic event")
            c["assessment"]={k:dict(value=score,reason="Fixture") for k in d.WEIGHTS}
            ids[scope]=self.add(c)["id"]
        order=[r["id"] for r in d.ranked(self.db)]
        self.assertEqual(order[0],ids["bengaluru"])
        self.assertEqual(set(order[1:3]),{ids["karnataka"],ids["india"]})
        self.assertEqual(order[3],ids["worldwide"])
        # Identical freshness and score must not favor a particular city/state.
        current=json.loads(d.row(self.db,ids["india"])["candidate"])
        self.assertEqual(len({d.editorial_rank({**current,"geographic_scope":s}) for s in ("bengaluru","karnataka","india")}),1)
        current["editorial_policy"]="local-first-public-interest-v3"
        self.db.execute("UPDATE topics SET candidate=? WHERE id=?",(json.dumps(current),ids["india"]))
        self.assertIn(ids["india"],[r["id"] for r in self.cmd("list")["stale"]])
        self.assertEqual(self.cmd("next")["topic"]["id"],ids["bengaluru"])
        for key,value in [("geographic_scope","asia"),("coverage_status","viral"),("public_value_reason","")]:
            c=candidate();c[key]=value
            with self.assertRaises(ValueError): d.validate_candidate(c)
        for criterion in ("public_value","coverage_gap","evidence","visual_feasibility"):
            c=candidate();c["assessment"][criterion]["value"]=2
            with self.assertRaises(ValueError): d.validate_candidate(c)

    def test_discovery_voice_and_language_precedence(self):
        import preferences
        saved={"locale":"hi-IN","narration":{"provider":"mithi","voice":"charvi","accent":"saved","tone":"calm"},"duration_seconds":75}
        effective,source=preferences.resolve(saved,{}, "kn-IN")
        self.assertEqual(effective["locale"],"kn-IN")
        self.assertEqual(effective["narration.voice"],"auto")
        self.assertEqual(effective["narration.provider"],"auto")
        self.assertIsNone(effective["narration.accent"])
        self.assertEqual(effective["duration_seconds"],75)
        self.assertEqual(source["locale"],"editorial-selection")
        explicit={"locale":"en-IN","narration.provider":"mithi","narration.voice":"anirban"}
        effective,source=preferences.resolve(saved,explicit,"kn-IN")
        self.assertEqual(effective["locale"],"en-IN")
        self.assertEqual(effective["narration.voice"],"anirban")
        self.assertEqual(source["narration.voice"],"request")
        self.assertEqual(preferences.resolve(saved,{})[0]["narration.voice"],"charvi")
        self.assertEqual(saved["locale"],"hi-IN")

    def test_reject_unverified_search_and_stale(self):
        for platform in ("youtube", "instagram"):
            c=candidate()
            next(row for row in c["coverage_checks"] if row["platform"]==platform)["status"]="unavailable"
            with self.assertRaisesRegex(ValueError, "hold if access is blocked"):
                self.add(c)
        c=candidate()
        c["checked_at"]=(d.now()-timedelta(days=15)).isoformat()
        with self.assertRaises(ValueError): self.add(c)

    def test_exact_angle_novelty_gate(self):
        for platform, link in (
            ("web", "https://www.youtube.com/watch?v=fixture"),
            ("youtube", "https://youtu.be/fixture"),
            ("instagram", "https://www.instagram.com/reel/fixture/"),
        ):
            c=candidate()
            check=next(row for row in c["coverage_checks"] if row["platform"]==platform)
            result=dict(url=link,title="Fixture video",comparison="Fixture comparison")
            check["results"].append(result)
            for relation, message in (
                (None, "explicit creator-video relation"),
                ("not-video", "cannot be classified as not-video"),
                ("same-angle-video", "covers the same angle"),
                ("unresolved-video", "overlap remains unverified"),
            ):
                with self.subTest(platform=platform, relation=relation):
                    result["relation"]=relation
                    with self.assertRaisesRegex(ValueError, message):
                        self.add(c)
            result["relation"]="different-angle-video"
            self.assertEqual(d.validate_candidate(c)["editorial_policy"], d.EDITORIAL_POLICY)
        self.assertEqual(self.cmd("list")["next"], [])

    def test_owner_history_publication_and_accounts(self):
        c=candidate()
        path=self.root/"old.json"
        path.write_text(json.dumps(c),encoding="utf-8")
        with self.assertRaises(ValueError): self.cmd("import-history",file=path,confirm_owner_report=False)
        r=self.cmd("import-history",file=path,confirm_owner_report=True)
        self.assertEqual(r["status"],"created")
        self.assertFalse(self.add(c)["accepted"])
        self.cmd("configure",youtube="https://www.youtube.com/@fixture",instagram=None)
        with self.assertRaises(ValueError):
            self.cmd("published",id=r["id"],platform="youtube",url="https://www.youtube.com/@fixture",confirm_owner_report=True)
        with self.assertRaises(ValueError):
            self.cmd("published",id=r["id"],platform="youtube",url="https://www.youtube.com/watch?v=test",confirm_owner_report=False)
        self.cmd("published",id=r["id"],platform="youtube",url="https://www.youtube.com/watch?v=test",confirm_owner_report=True)
        result=self.cmd("list")
        self.assertEqual(result["published"][0]["proof"]["origin"],"owner-declared")
        self.assertEqual(len(result["published"][0]["publications"]),1)
        self.assertEqual(result["accounts"]["youtube"],"https://www.youtube.com/@fixture")

    def test_track_explicit_and_check_history(self):
        c=candidate()
        path=self.root/"explicit.json";path.write_text(json.dumps({**c,"kind":"evergreen","coverage_checks":[]}),encoding="utf-8")
        self.assertTrue(self.cmd("check",file=path)["accepted"])
        project=self.root/"manual";project.mkdir()
        topic=project/"topic.txt";topic.write_text(c["question"],encoding="utf-8")
        (project/"project.json").write_text(json.dumps(dict(schema="video-creator.project",version=1,id="explicit",scene_contract="subject-neutral-v1",topic=dict(path="topic.txt",sha256=d.digest(topic)),stages={s:dict(state="pending",outputs=[]) for s in d.STAGES})),encoding="utf-8")
        r=self.cmd("track",file=path,project=project)
        self.assertEqual(r["status"],"in-production")
        self.assertEqual(self.cmd("project-status",project=project)["id"],r["id"])
        other=self.root/"another";other.mkdir()
        (other/"topic.txt").write_bytes(topic.read_bytes())
        ledger=json.loads((project/"project.json").read_text());ledger["id"]="another"
        (other/"project.json").write_text(json.dumps(ledger),encoding="utf-8")
        status=self.cmd("project-status",project=other)
        self.assertFalse(status["linked"]);self.assertEqual(status["same_question"][0]["id"],r["id"])
        self.assertFalse(self.cmd("check",file=path)["accepted"])
        self.assertEqual(self.cmd("next")["action"],"resume-existing")
        self.assertFalse(self.add(c)["accepted"])

    def test_project_proof_refuses_incomplete_then_accepts_pins(self):
        c=candidate()
        id=self.add(c)["id"]
        self.cmd("reserve")
        root=self.root/"project"
        root.mkdir()
        topic=root/"topic.txt";topic.write_text(c["question"],encoding="utf-8")
        ledger=dict(schema="video-creator.project",version=1,id="fixture",scene_contract="subject-neutral-v1",topic=dict(path="topic.txt",sha256=d.digest(topic)),stages={s:dict(state="pending",outputs=[]) for s in d.STAGES})
        pj=root/"project.json"
        pj.write_text(json.dumps(ledger),encoding="utf-8")
        self.cmd("link",id=id,project=root)
        with self.assertRaises(ValueError): self.cmd("created",id=id,publication_manifest=None)
        for s in ledger["stages"].values():s["state"]="completed"
        video=root/"video.mp4";video.write_bytes(b"fixture pin only, not media")
        qa=root/"qa.json";qa.write_text(json.dumps(dict(schema="video-creator.qa-report",passed=True,project="fixture",deliverables=dict(video="video.mp4"))),encoding="utf-8")
        ledger["stages"]["sound"]["outputs"]=[dict(path="video.mp4",sha256=d.digest(video))]
        ledger["stages"]["review-delivery"]["validation"]=dict(evidence="qa.json",evidence_sha256=d.digest(qa))
        ledger["stages"]["review-delivery"]["outputs"]=[dict(path="qa.json",sha256=d.digest(qa))]
        pj.write_text(json.dumps(ledger),encoding="utf-8")
        video.write_bytes(b"changed")
        with self.assertRaises(ValueError): self.cmd("created",id=id,publication_manifest=None)
        video.write_bytes(b"fixture pin only, not media")
        # Exercise the real enabled-branding gate without touching owner configuration.
        profile=self.root/'fixture-profile.json'
        profile.write_text('{}',encoding='utf-8')
        with patch('publish.read_profile',return_value={'enabled':True}):
            with self.assertRaisesRegex(ValueError,'enabled channel requires'):
                self.cmd('created',id=id,publication_manifest=None)
        profile.unlink()
        r=self.cmd("created",id=id,publication_manifest=None)
        self.assertEqual(r["status"],"created")
        self.assertEqual(r["proof"]["origin"],"canonical-qa-pinned")


if __name__=="__main__":
    unittest.main(verbosity=2)
