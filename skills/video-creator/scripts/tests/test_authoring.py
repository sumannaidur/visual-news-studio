"""Regression checks for deterministic authoring; fixtures are synthetic and never production art."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from authoring import pin, shape_errors, prepare_document
from operation_log import operation, collect_operations
from project import LedgerError


class FirstPass(unittest.TestCase):
    def test_aggregate(self):
        findings = shape_errors("creative-plan", {"schema": "video-creator.creative-plan", "version": 1,
                                "shots": [{"id": "one"}, {"id": "two"}]})
        paths = {x["path"] for x in findings}
        self.assertIn("$.style_reason", paths)
        self.assertIn("$.shots[0].direction", paths)
        self.assertIn("$.shots[1].start", paths)

    def test_hold_errors(self):
        findings = shape_errors("visual-production", {"schema": "video-creator.beats", "version": 1,
                               "cast": {}, "beats": [{"id": "a", "shot": "one", "span": {"start_sample": 0, "end_sample": 12},
                                                      "kind": "hold", "claims": [], "hold": {"subjects": ["thing"]}}]})
        self.assertIn("$.beats[0].hold.type", {x["path"] for x in findings})

    def test_executable_handoff(self):
        from production import executable_stage_routes
        root = Path("/project")
        rows = executable_stage_routes(root, "narration")["ordered_argv"]
        self.assertTrue(rows[0][2].endswith("narration/stage.py") or rows[0][2].endswith("narration\\stage.py"))
        self.assertEqual(rows[0][3], "validate")
        self.assertEqual(rows[1][3], "run")
        research = executable_stage_routes(root, "research")["ordered_argv"]
        self.assertEqual(len(research), 1)
        self.assertEqual(research[0][3], "complete-research")

    def test_failed_state_descriptor(self):
        from authoring import extra_findings
        d = {"cast": {}, "beats": [{"actions": [{"verb": "state", "effects": [{"entity": "x", "property": "visibility", "from": "initial", "to": "active"}]}]}]}
        self.assertIn("target pose", extra_findings(Path("."), {}, "visual-production", d)[0]["message"])

    def test_project_cost_scope_regression(self):
        from authoring import scope_findings
        claims={"claims":[{"id":"c1","sources":[{"excerpt":"Approved a railway expansion including a new bridge, with total project cost."}],"context":{"quantities":[{"metric":"approved project cost","denominator":"project","population":"railway expansion","value":"5,451","unit":"Rs. crore"}]}}]}
        bad={"locale":"en-IN","segments":[{"id":"s1","claims":["c1"],"text":"India approved a five thousand four hundred fifty one crore rupee railway bridge across the river."}]}
        self.assertEqual(len(scope_findings(bad,claims)),1)
        bad["segments"][0]["text"]="India approved a five thousand four hundred fifty one crore rupee railway expansion including a new bridge."
        self.assertEqual(scope_findings(bad,claims),[])
        bad["segments"][0]["text"]="The bridge is four tracks wide."
        self.assertEqual(scope_findings(bad,claims),[])
        bad["segments"][0]["text"]="Forty million tonnes of cargo reach the station."
        self.assertEqual(scope_findings(bad,claims),[])

    def test_area_not_population(self):
        from authoring import scope_findings
        claims={"claims":[{"id":"c1","context":{"quantities":[{"unit":"%","denominator":"India land area","value":"70"}]}}]}
        script={"locale":"en-IN","segments":[{"text":"Seventy percent of India is breathing toxic gas.","claims":["c1"]}]}
        self.assertTrue(scope_findings(script,claims))
        script["segments"][0]["text"]="Seventy percent of India's land area experienced elevated ozone."
        self.assertEqual(scope_findings(script,claims),[])

    def test_aligned_window(self):
        from authoring import aligned_window
        a, b = map(float, aligned_window({"start":{"sample":1001},"end":{"sample":360001}},30,24000).split(":"))
        self.assertGreaterEqual(a,1001/24000)
        self.assertLessEqual(b-a,12.000000001)
        self.assertLessEqual(b,360001/24000)

    def test_pin_no_silent_repin(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d).resolve()
            p = root / "research/snapshots/source.txt"
            p.parent.mkdir(parents=True)
            p.write_text("original source", encoding="utf-8")
            row = {"path": "research/snapshots/source.txt"}
            pin(root, row, "path", "research/snapshots/")
            self.assertEqual(len(row["sha256"]), 64)
            p.write_text("changed", encoding="utf-8")
            with self.assertRaises(LedgerError):
                pin(root, row, "path", "research/snapshots/")
            with self.assertRaises(LedgerError):
                pin(root, {"path": "research/snapshots/../../outside"}, "path", "research/snapshots/")

    def test_failed_operations_count(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d).resolve()
            (root / "project.json").write_text("{}", encoding="utf-8")
            for _ in range(2):
                with self.assertRaises(ValueError):
                    with operation(root, "check", ["same"]):
                        raise ValueError("failure")
            with operation(root, "check", ["new"]):
                pass
            result = collect_operations(root)
            self.assertEqual((result["attempts"], result["failures"], result["repeated"]), (3, 2, 1))
            self.assertNotIn("same", (root / "telemetry/operations.jsonl").read_text())


if __name__ == "__main__":
    unittest.main()
