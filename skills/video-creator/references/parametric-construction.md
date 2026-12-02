# Project-authored motion (migration candidate)

This replaces the previous packaged subject-construction API. The skill supplies tools, not recognizable subjects. All drawing functions, contours, view choices, clothing, furniture and geometry belong to the current project. Never copy test markers as artwork.

Paper `paperConstruction` v2 exports transfer, walk, seated, conversation, compileAction, perform and vocalEnvelope. An actor must supply its rig and draw(pose,expression); transfer additionally needs body(pose,expression) and hands(pose,expression) for depth composition. A transfer object supplies width, height, two local grip points (grips), optional gripAngle and draw(position); support surfaces supply supportY and span. All coordinates are authored, projected units. No built-in subject fallback. Lateral walk defaults to profile and needs actor.view='profile' and actor.facing=+1 or -1 in travel direction. Explicit facing='camera' is for intentional frontal illustration only. Generic planar IK and state checks are not realistic human physics.

Use the native ctx.beats.perform path for measured phrase/word anchors. Existing compileAction cue API remains. This migration is not a complete beat compiler or pose-sheet inspection gate. Author and inspect original pose sheets locally; fix the actual visible defects. No claim of artistic success until rendered project work is compared.

For reconstruction of old topics calling person, interior, workSurface, boxProp or chair, use pinned baseline 04549bc41510407b6a58f82e5d580268e402ec3d. The new package intentionally has no compatibility fallback for them. Synthetic test markers remain isolated under scripts/tests/fixtures, never automatically loaded.
