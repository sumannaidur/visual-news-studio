# Experimental action verification: Flat Science

The svg.7 audit showed a real gap: a plan could promise traversal or an accurate size comparison while the topic merely scaled a static SVG plate. This development branch adds a bounded, deterministic geometry check to the **existing** preflight, not a new rendering engine, prebuilt subject library or creative score. Scope: packaged Flat Science only. All other styles retain their existing review contracts. No automatic approval or artistic claims.

## Author the contract before the artwork

Use the resolved plan, claim ledger and existing story-role map. Choose measurable claims and actions that are genuinely appropriate for this topic. Use current-project independently authored separate SVG subject and reference objects (native `ctx.P` pieces with tight artwork, no text in the measured symbol, not whole-stage plates). Author the other background or labels separately. Keep the subject/reference IDs stable in each sampled shot. Motion uses the documented native tracks; do not confuse a fade/pulse with travel. Read actual visual reference evidence and author recognizable geometry independently. No canned characters, devices or subject templates.

Write `plan/action-checks.json` with one row for every resolved shot, in order. Each addressable resolved cue must be represented by an executable check or a specific `reviewOnly` reason. A shot with no measurable checks also needs a written reason. At least one executable check per video; never choose a trivial unrelated check or use review-only to excuse a measurable claim. If the intended action is not supported by the available check types, state the limitation and inspect the actual source and frames; this gate does not validate that action.

The following is a schema illustration using abstract IDs, not production artwork or a storyboard. Replace IDs, frame indices, expected points and ratios with justified values from the actual resolved plan and source measurements.

```json
{
  "schema": "video-creator.action-checks",
  "version": 1,
  "shots": [
    {
      "shot": "actual-shot-id",
      "checks": [
        {
          "id": "actual-travel",
          "kind": "travel",
          "cue": "actual-cue-id",
          "subject": "moving-art-id",
          "reference": "reference-art-id",
          "meaning": "source-supported relative translation",
          "frames": [30, 45, 60],
          "points": [[0, 0], [0.3, 0], [0.6, 0]],
          "tolerance": 0.02
        }
      ],
      "reviewOnly": []
    }
  ]
}
```

- Frame numbers are zero-based at delivery FPS. Every sample is inside its resolved shot and at/after its declared cue if present; choose non-transition frames when both subjects are visible. Travel requires 3–12 distinct ascending frame indices, positive tolerance no more than .03 reference widths and intended span at least .12 reference widths. Sample meaningful intermediate and endpoint states; choose sufficient samples to expose the incorrect trajectory. The normalized point is the subject's screen-bounds center minus the reference's screen-bounds center, divided by reference screen width for both axes. Right/down positive. The relative subject width and height must remain within 10% of their first sampled ratios. This prevents scaling-only travel substitutes and cancels shared camera translation/uniform zoom. This is a sampled relative translation test, not a full continuous path or rotation/deformation test.
- For a proportional dimension use `"kind":"ratio"`, `"axis":"width"` or `"height"`, `"expected":<subject/reference dimension>`, and `"tolerance":<relative error in (0,.1]>`. Use 1–12 frame indices. Omit points. Expected dimensions must come from the verified factual relationship or a justified schematic. Use comparable views, shapes and projection; don't derive the expected ratio from arbitrary drawn shapes.
- A check's cue is optional for a non-cue relationship; all shot cues must still be covered. `"reviewOnly":[{"cue":"actual-cue-id","reason":"specific non-measurable action or static information; actual review needed"}]`. A row without checks needs `"reason"` as well. Limit 64 checks and 256 samples total; no trivial global movement threshold. The spec is JSON, not arbitrary executable user expressions.
- The browser measures the actual active rendered SVG use element bounds, with outer visibility/opacity/stage checks. Missing/non-plate-ineligible/clipped/offstage objects and transition frames fail. The bounds are proxies: internal transparent paths, occlusion by other objects, shape identity, biological detail and scientific claims are not proven. Do not insert invisible proxies or label-only geometry; inspect actual pixels separately.

## Run

1. Run existing keyframe inspection and repair original artwork.
2. Pass `--action-checks plan/action-checks.json` alongside the normal `--plan plan/resolved-plan.json`, topic, timeline, caption, style, locale, dimensions and FPS arguments to `scripts/preflight.mjs`. Read `preflight.json` actionGeometry and measured sample records; failures or unsupported measurements block the gate. Keep expected values independent of actual measurements. Fix source, not the expected check merely to pass.
3. Pass the same action spec and matching `--preflight` to both whole preview and scale-1 render, with the existing `--preview-review` on scale-1. The action spec, measurement module and preflight runner participate in the source fingerprint. Any changed input requires regenerated matching evidence. The existing full production Flat Science path refuses omission of action checks. Legacy non-production diagnostics remain available; no workaround by marking a new production as a diagnostic.
4. Keep actual continuous preview review, claim accuracy and uncertainty, native listening, caption review, art and publication gates. Retain source and measurements with the normal stage evidence. The new result is an objective sampled geometry pass, not a semantic or artistic pass.

## Development tests and acceptance

Run `node scripts/tests/test-action-checks.mjs` from the Skill package. The test uses synthetic numeric measurements, not subject assets. It covers correct motion, shared camera movement, static/growing/missing subjects, transitions, unsupported backend, invalid contracts and proportions. Run existing Flat Science and preview-review regression tests before installation. Run `node scripts/tests/test-action-checks-browser.mjs` for the bounded real DOM fixture. The full renderer integration (including failed preflight and stale evidence refusal) and a real new topic production still require local acceptance before declaring this version ready. No claim of all-style coverage, actual contact, orbit physics, biological diffusion, caption/acoustic accuracy or improved artwork from this gate alone.
