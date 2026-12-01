# Parameterized Paper construction — P0 experimental benchmark

The approved construction distinction: reusable geometry-generation code is allowed; copying finished illustrations, fixed stock figures and benchmark artwork into new productions is not. This prototype supplements, not replaces, the existing V5 pipeline and review gates.

## Implemented

The Paper backend loads and hashes `construction.js` after the existing kit and shared motion code. `globalThis.paperConstruction` exposes:

- `person({height,build,face,skin,hair,shirt,trousers,shoes,hairstyle,proportions})`: illustrative near-front adult generated from existing fixed-length characterRig and parameterized contours. Six-digit hex colors; hair short/swept/cropped. Returns rig, body(pose,expression), hands(pose,expression), draw(pose,expression). Expression channels: gaze (-1..1), effort, blink, grip, mouthOpen, mouthRound and mouthWide (0..1). Continuous limb contours reject extreme folds; choose a supported pose. Not a generalized human renderer or photorealistic anatomy.
- `interior({width,height,floorY,vanishing,wall,floor,trim,window,lightingId})`: configurable wall/floor shell, perspective floor lines and optional window and opt-in scoped lighting gradients. Author the actual setting, furniture, equipment and lighting for the topic.
- `workSurface({x,y,width,depth,ground,wood,frame})`: projected furniture geometry with actual supportY and span. Supply independent topic-specific furniture where needed.
- `boxProp({width,height,wood,edge})`: illustrative rigid rectangular container with two local grip anchors and draw(position).
- `transfer({actor,prop,root,ground,from,to,clearance,times,supports})`: deterministic two-hand transfer with fixed foot supports, lateral weight shift and shared prop state; `times` contains strictly increasing absolute seconds reach, grasp, lift, travel, place, release, resolved from actual narration cues. From/to are prop-center coordinates; supply `supports:{from,to}` from workSurface for endpoint and projected penetration checks; still inspect real occlusion and depth. Returns at(t), draw(t), and grasp/set-down event times. Reject unreachable grips or feet; do not stretch limbs. This is authored choreography, not a physical load simulation or full verb compiler. Generated events can be compiled into the existing mixer with an explicit sound-material policy (see [sound design](sound-design.md#generated-action-contact-compiler-experimental)).

- `walk({actor,origin,distance,start,end,steps})`: finite near-front lateral gait using the existing walkCycle, foot support and double-support braking. Distance is signed, origin is [x,groundY], steps is an even integer 2..24. Returns at(t), draw(t), and footstep contact events. This is not a profile or 3D walking rig and does not yet provide walk-to-sit transitions.
- `chair({x,seatY,ground,width,backHeight,wood,frame})`: generated chair support with back/front SVG layers and seat geometry. Draw the back, the seated actors, then the front legs. `seated({actor,x,seatY,ground,seatWidth})` provides a limited front-view supported pose, not a full sitting animation.
- `conversation({people,turns,start,end})`: two identities with persistent seats; people entries contain id, actor, seat and optionally a real `paperKit.art.speechPerformance` instance. Turns are sorted non-overlapping absolute {speaker,start,end} intervals. Speaker gesture and listener gaze are generated; mouth stays closed without real timed phoneme input. Approximate model/source-timed visemes are not verified lip-sync.
- `compileAction(ctx,{verb,shot,anchors,params})`: dispatches transfer, walk or conversation using named resolved cue IDs. Transfer anchors are reach/grasp/lift/travel/place/release; the other two use start/end. Reject unknown verbs, incorrect cue ownership and non-increasing times. Each compiled action samples its generated state at 12 Hz and exact anchor boundaries (300-second maximum), rejects failed built-in geometry checks, and returns `measurement`. Native Paper render evidence retains `constructionActions` including cue IDs and metrics. Transfer measures displacement, lift, attached samples and grip error; walk measures travel, planted foot drift, ground error and stopping; conversation checks speaker isolation, per-turn gestures and foot support. These are generated-state checks, not rendered-pixel, physical, or artistic verification. Direct helper use without the dispatcher is not covered. This is a small dispatcher, not a generalized declarative scene graph or multi-action compiler.

Example, inside build(ctx) using actual authored cue IDs:

```js
const P = globalThis.paperConstruction;
const action = P.compileAction(ctx, {
  verb: 'walk', shot: 'arrival',
  anchors: {start:'departure-cue', end:'arrival-cue'},
  params:{actor, origin:[260,522],distance:150,steps:4}
});
```

Illustrative dimensions only. Resolve actual project cues and shot bounds; omit explicit topic shot start/phrases when supplying a resolved plan. Use `ctx.dynamic` to render action.draw(t) in the actual scene. Paper and hybrid render evidence retains the contact events. The optional sound compiler converts those events to the existing Foley contract; no sounds are inferred for unsupported actions or materials.

Use the supported Paper dynamic SVG object for the drawn state. Use `ctx.cue(id)` to obtain time without forcing appearance; no new cue schema is introduced. For a task outside the supported rig/view, retain existing custom construction. Do not use this benchmark fixture as production artwork.

## Test and acceptance

`node scripts/tests/test-parametric-construction.mjs` runs the numeric fixture. Add `--browser` to exercise native Paper capture where Chromium is available. The synthetic six-second fixture exercises reach, lift, traverse, set-down and release without changing visibility. A second fixture uses separate walk and seated conversation shots. Run `node scripts/tests/test-parametric-construction.mjs --browser --out <directory>` to save actual native sample PNGs from both fixtures; this browser path has not yet been executed in development. The focused source checks passed 3,897 assertions and the second fixture generated 401 sampled SVG states. It uses synthetic cue times, not actual speech or narration. Compare rendered poses before expanding the library. Numerical contact accuracy does not establish anatomy, weight, occlusion, attractive artwork, native narration sync or artistic improvement.

Use the [preview storyboard tool](rendering.md#rendered-preview-storyboards-experimental) to inspect actual rendered frames. Next: inspect native frames, improve view-dependent anatomy and material treatment, support action-to-action transitions and run a real narrated benchmark. Do not migrate the other renderers until this slice demonstrates visible benefit. Existing production gate and V5 version remain unchanged.

## Native narrated diagnostic

Run the bounded transfer benchmark with installed Node 22+, Chromium, FFmpeg/FFprobe, Python and eSpeak or eSpeak NG (optional diagnostic tool, not a production dependency):

```powershell
python scripts/benchmarks/run_transfer.py <new-directory-outside-skill>
```

This generates six English utterances locally, measures their PCM sample lengths, builds a diagnostic render plan from utterance boundaries, captures the existing parameterized transfer fixture at 720x480 and 12 fps through the actual Paper backend, validates decoding and seek repeatability, produces preview storyboards, compiles the wooden set-down contact and runs the existing mixer. It does not infer word or phoneme alignment. The fixture is not production artwork. Use actual production narration providers and the full ledger/gates for normal video requests.

The command retains the preview MP4, mixed benchmark MP4 if mixing succeeds, storyboard, timeline, plan, source hashes, generated action evidence and mix evidence. It never labels technical success as artistic acceptance. The public repository's Native transfer diagnostic workflow provides the same bounded test with a standard GitHub runner and seven-day diagnostic artifact retention. Local execution does not install tools or download models. The full native diagnostic was submitted to run 46704050874; consult its actual result before claiming success.

## P0.9 observed native result — 2026-12-01

[Run 46704304010](https://github.com/sumannaidur/visual-news-studio/actions/runs/46704304010), commit `70001138b7e65ccdf9c2d62f32ee1b895315ca40`, succeeded after the earlier runner startup failure. Artifact 15518785203 contained the original and mixed MP4s, measured timeline, plan, native render evidence, sound compiler report, mix evidence and two storyboard sheets. Retrieval verified both video hashes and page hashes; the mixed MP4 was independently decoded. The actual clock is 12.119208 seconds of narration, 146 frames at 12 fps, 720x480. The wooden set-down event occurs at 8.643125 s (sample 207435 at 24 kHz, output sample 414870 at 48 kHz); silent grasp omitted. All seven mixer checks passed: -16.0 LUFS, -1.5 dBTP, speech over bed 36.7 LU, zero measured narration-envelope lag and correlation .99762. These do not prove semantic synchronization or sound realism.

Actual storyboard inspection: the crate is present initially, hands approach and the crate rises, traverses, descends, then stays on the destination support. No reveal-only substitute. The character's near-front pose is stiff, elbows lift outward awkwardly, grip shape overlaps the crate during approach/release, and the room/fixed wide shot lack cinematic depth. The final hold is meaningful but static. The sheet's black letterbox bands are contact-sheet padding, not evidence of blank video frames. No continuous playback or listening judgment was made. **Technical native diagnostic passed; artistic acceptance remains open.** The next iteration must target grip/arm silhouettes, viewpoint, weight transfer and framing with actual rendered comparison, not a new review gate or wholesale renderer migration.

## P0.10 comparison candidate — waist-level transfer

The original fixture and diagnostic invocation remain available. Run `python scripts/benchmarks/run_transfer.py <new-directory> --refined` for the revised 1080x720, 30 fps scene. It uses the same six utterances and existing transfer compiler, with a lower lift height (28 versus 60 scene units), angled side grips, updated support heights, additional workshop details and authored smooth camera keys. The new `boxProp` option `gripAngle` is a signed angle in degrees (-90..90), mirrored for each side; default zero preserves existing artwork/pose behavior. The transfer measurement includes `minElbowDropRatio` (minimum screen-space elbow drop from shoulder divided by upper-arm length while attached; positive means the elbow is below its shoulder). This is descriptive projected geometry, not a general artistic gate. The baseline measured -0.263 and revised +0.368 for the same sample clock. Focused source regression passed 4,290 assertions; both scenes generated 364 SVG states each at 30 fps. The full native refined benchmark was submitted in [run 46707941492](https://github.com/sumannaidur/visual-news-studio/actions/runs/46707941492). Inspect actual frames before acceptance. No genuine three-quarter rig, physically simulated weight, or professional visual quality is claimed.

### Native P0.10 result and targeted depth correction

[Run 46707941492](https://github.com/sumannaidur/visual-news-studio/actions/runs/46707941492) succeeded at commit `e3940c110ddf10a81b95568dd03bcd392692cfae`. Artifact 15518582635 contained a 364-frame 1080x720 preview and mixed MP4, 12.119208 seconds of narration, two rendered storyboard pages and evidence. Retrieved preview/mixed MP4 and page hashes matched; the mixed video decoded successfully. The narration audio hash matched the baseline. All seven mixer checks passed (0 ms measured source-to-mix lag, correlation .99762). Actual frames show lower elbows, closer framing and added workshop detail, but also stiff near-front anatomy, unnatural forearm/hand occlusion during approach and release, and limited perceived weight. No continuous playback or listening acceptance was performed.

The follow-up `transfer({...,occludeHands:true})` option draws both free hands behind the prop with the arm layer, then clips a localized grip overlay to the contact rim using nested SVG viewports. The default remains false for compatibility. This is a limited projected depth treatment, not a collision or articulated finger solver. The refined fixture enables it. The focused 4,290 assertions and 364 generated SVG states passed after the change; native visual verification is still pending. Do not attribute this follow-up correction to artifact 15518582635. Professional visual quality and general-purpose three-quarter characters remain unqualified.

## P0.11 — fixed oblique view

The optional `person({...,yaw:25})` (or negative yaw) generates a view-specific face with unequal eye widths, cheek/ear/nose/jaw contours, asymmetric clothing panels and view-dependent near/far limb layering. Shoulder and hip breadth are projected using cos(yaw); the existing rig still solves limbs in the image plane. This is a fixed oblique illustration, not a full three-dimensional skeleton, turn animation, or independently validated three-quarter character. Values are bounded to -45..45 degrees, but individual actions have smaller reachable ranges. The existing front view is default. The transfer fixture passed at -25, 0 and +25 degrees; trials at 35 and 45 degrees failed grip reach and were not used. Do not stretch bones to force unsupported staging.

Run `python scripts/benchmarks/run_transfer.py <new-directory> --angled` for the +25-degree variant (1080x720, 30fps), with the previously implemented localized hand-rim clipping. The baseline and refined commands remain available. Diagnostic evidence records the selected view. The focused source regression passed 5,071 assertions and the new fixture generated 364 valid SVG states. Native pixel/occlusion verification remains pending; compare the actual render before qualifying the artwork.

## P0.12 — authored load cues

Optional `transfer({...,load:1})` adds a continuous, bounded bracing envelope: lower before grip, partially extend during lift, sustain through carry, lower at placement and return to the original rest height. The default 0 preserves the earlier pose. The normalized load parameter is performance intensity, not mass. Pelvis lowering is bounded to 10% of thigh length and torso lean is modest; fixed-length IK preserves support and contact or rejects the pose. It is not a physics or balance solver. The -25 and +25 degree fixtures passed at intensity 1, with exact ground/grip targets to floating-point tolerance. Focused source regression passed 6,581 assertions. Use `python scripts/benchmarks/run_transfer.py <new-directory> --angled --braced` for a separate diagnostic; this option is not included in run 46710632060, which tests the earlier oblique projection and hand-depth correction. Native visual acceptance of the braced variant is pending. Do not infer artistic improvement from numerical geometry alone.
