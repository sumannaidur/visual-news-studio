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
- For progressive directional compression, use `"kind":"compression"`, `"axis":"width"` or `"height"`, `"fractions":[1,0.75,0.5]` (example geometry only), `"tolerance":0.02` and `"transverseTolerance":0.05`. Use 3–12 ordered frames, beginning with the uncompressed state, ending with at least 20% expected shortening and sampling a genuinely intermediate state. The expected fractions must be nonincreasing, begin at exactly 1, end between .05 and .8, and include an intermediate value below .95 and more than .05 above the final value. The primary dimension is its subject/reference ratio divided by the first sampled ratio. The other dimension must remain within transverseTolerance (maximum .1) of its first ratio; primary tolerance is absolute (maximum .05). Require axis-aligned positive screen transforms and a stable reference aspect ratio. The actual final fraction must not exceed .85; rebound beyond tolerance fails. Thus a static pre-crushed illustration or uniform scale cannot pass this check. This bounded test is for directional compression with approximately retained transverse size, not general deformation, volume conservation, buckling, stress, contact or force simulation. Select a real rigid visible reference on the same parallax layer, use a fixed projection, verify its invariance separately, and do not derive targets from the measured result.
- For a visible straight-sided support or attachment, use `"kind":"contact"`, `"subjectEdge":"bottom"` (or top/left/right), `"tolerance":0.01`, `"minOverlap":0.8` (illustrative values), and 1–12 actual frame indices. The opposite reference edge is implicit. The signed normal gap is divided by the smaller tangential span of the two visible art bounds; positive means separation and negative penetration. Its absolute value must be within tolerance (maximum .02). The tangential intersection divided by that same span must be at least minOverlap (between .1 and 1). Both positive screen transforms must be axis-aligned. Sample contact onset after any transition and the retained supported state, including a later shot if applicable, not only a convenient endpoint. A static contact can be checked in a hold. Use tight actual independently drawn subject and visible support/component symbols, separate from labels and full-stage plates; if a relevant surface is part of a larger drawing, factor the real visible surface into its own piece, not an invisible measuring rectangle. This checks opposing rendered bounds, not arbitrary curved/sloping contours, friction, occlusion, physical forces or continuous collision. For unsuitable geometry use independent world anchors and direct inspection, honestly report the limitation. Do not add contact checks to scenes without relevant contact.
- A check's cue is optional for a non-cue relationship; all shot cues must still be covered. `"reviewOnly":[{"cue":"actual-cue-id","reason":"specific non-measurable action or static information; actual review needed"}]`. A row without checks needs `"reason"` as well. Limit 64 checks and 256 samples total; no trivial global movement threshold. The spec is JSON, not arbitrary executable user expressions.
- The browser measures the actual active rendered SVG use element bounds, with outer visibility/opacity/stage checks. Missing/non-plate-ineligible/clipped/offstage objects and transition frames fail. The bounds are proxies: internal transparent paths, occlusion by other objects, shape identity, biological detail and scientific claims are not proven. Do not insert invisible proxies or label-only geometry; inspect actual pixels separately.

## Native directional deformation authoring

The shared SVG shot engine now exposes `ctx.motion.deform(id, keys)` (documented here for Flat Science). The target must be a separately authored non-plate art object without a label. Each key is `[seconds,[sx,sy],curve]` (use `ctx.motion.key`); 1–256 strictly increasing times within the actual timeline, positive local scale factors .05–4, and linear/smooth/in/out interpolation. Endpoint states hold outside the track. The anisotropic transform composes after the existing local rotation and uniform scale, around the object's existing transform origin. Legacy objects without deformation tracks retain the exact original transform expression. It does not generate objects or change paths/topology automatically. For compression, keep the checked piece axis-aligned and use separate label/background objects.

Author the before state and a common progress function for the event. Use shared contact/platen position, component lengths and spacing to derive both `motion.track` translation keys and `motion.deform` factors on individual material cells or structural pieces. Keep anchors, outer material boundary, fixed support and neighboring components consistent. Use meaningful intermediate states and a retained final deformation; do not compress the whole scene, animate an invisible measuring proxy or substitute flowing dots. Inspect actual contact and geometry in rendered crops and continuous preview. In scientific/engineering reconstructions, distinguish qualitative illustrative deformation and independently verified numerical simulation results; do not invent measured deformation percentages.

## Run

1. Run existing keyframe inspection and repair original artwork.
2. Pass `--action-checks plan/action-checks.json` alongside the normal `--plan plan/resolved-plan.json`, topic, timeline, caption, style, locale, dimensions and FPS arguments to `scripts/preflight.mjs`. Read `preflight.json` actionGeometry and measured sample records; failures or unsupported measurements block the gate. Keep expected values independent of actual measurements. Fix source, not the expected check merely to pass.
3. Pass the same action spec and matching `--preflight` to both whole preview and scale-1 render, with the project's pinned review flag on scale-1 (`--review-packet` for current independent-v1, `--preview-review` for legacy structured-preview). The action spec, measurement module and preflight runner participate in the source fingerprint. Any changed input requires regenerated matching evidence. The existing full production Flat Science path refuses omission of action checks. Legacy non-production diagnostics remain available; no workaround by marking a new production as a diagnostic.
4. Keep actual continuous preview review, claim accuracy and uncertainty, native listening, caption review, art and publication gates. Retain source and measurements with the normal stage evidence. The new result is an objective sampled geometry pass, not a semantic or artistic pass.

## Development tests and acceptance

Run `node scripts/tests/test-action-checks.mjs` from the Skill package. The test uses synthetic numeric measurements, not subject assets. It covers correct motion, shared camera movement, static/growing/missing subjects, transitions, unsupported backend, invalid contracts and proportions. Run existing Flat Science and preview-review regression tests before installation. Run `node scripts/tests/test-action-checks-browser.mjs` for the bounded real DOM fixture. Run `node scripts/tests/test-directional-deformation-browser.mjs` to exercise the actual packaged Flat Science backend, deterministic seek and the compression verifier. The full renderer integration (including failed preflight and stale evidence refusal) and a controlled real-project revision still require local acceptance before declaring this version ready. No claim of all-style coverage, actual contact, orbit physics, biological diffusion, caption/acoustic accuracy or improved artwork from this gate alone.
