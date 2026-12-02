# Integrated scene craft — bounded reusable helpers

Use the original-artwork, native renderer, speech-clock and seven-stage production contracts. Assemble the self-contained named export `createSceneCraft` from `scripts/lib/scene-craft.mjs` alongside relevant project-local source modules with SHA-256 pins. No ready-made scenes, media or dependencies. Use only capabilities pertinent to the topic.

## Character performance

`performance({rig,duration,keys,contacts,limits,balance,tolerance})` consumes the actual Paper characterRig. Pose keys are [absolute seconds,pose], spanning zero through duration (up to 300 seconds). Author individual fixed-length joint angles and pelvis placement; omitted joints use neutral. Angles are explicit paths, not auto turning. Smooth blends are followed by oriented grip/sole contact solving. Contacts: {side,limb,from,to,target,angle,bend,enter,exit,support}; target is an independent projected point or deterministic time callback. Ramps prevent interior instantaneous activation, but IK bend branches and actual poses still require continuous inspection. Overlapping contacts on the same limb fail. Limits are author-defined projected joint ranges, not universal anatomy. Optional balance:{footHalfWidth,margin} checks pelvis projection relative to full-weight supported feet; it is not center of mass or dynamic stability. at(t) returns pose and constraint diagnostics; audit(fps) checks frame times and boundaries. Use actual actor.draw with current speaker expressions/verified vocal activity. Correct unreachable contacts and inspect fingers, weight, posture, expression and motion. Do not assert natural human animation from numeric tests.

## Environment and atmosphere

Use spatial-projection for actual world geometry, shared camera/light and directional shadows. atmosphere({seed,count,width,height,velocity,size,opacity,depth,haze}) gives at most 512 deterministic numeric particles; size/opacity/depth are [min,max] ranges, opacity and depth 0–1. at(t) gives bounded wrapping positions, size, opacity and depth; transmission(depth) gives exponential haze attenuation. Time 0–600s. Author the actual relevant materials, weather, contour, lighting and foreground/midground/background. No fluid simulation or stock setting. Keep field sparse, avoid irrelevant motion and review occlusion.

## Physical interactions

gravity({height,velocity,acceleration,restitution,stopSpeed,duration}) evaluates one vertical contact point above one stationary support plane (y up), including exact impact times and bounded rebounds, at most 64 impacts. No general collisions, friction, rotation or multi-body solver. Use consistent justified units; label illustrative parameters. contactGeometry(a,b,{tolerance}) checks independently authored projected [left,top,right,bottom] bounds for overlap, full footprint support and vertical gap (screen y down). Bounding rectangles do not prove shape collision. Combine with scene-world contacts, native rig IK and scene-actions sequencing. Do not substitute simplified motion for required realistic motion.

## Sound design

spatial({source,listener,referenceDistance,panWidth}) maps actual projected 2D positions to mixer pan/distance. ambiencePositions({start,end,sourceAt,listenerAt,referenceDistance,panWidth,keys}) generates 2–32 ordered source-local position keys. foleyLayout({events,sampleRate,sampleCount,sourceSha256,rules,listenerAt,referenceDistance,panWidth}) accepts scene-world soundEvents on the narration clock. Explicit rules keyed by event id require matching action/material, file and gain_db; unmapped events reported, unused rules fail. Returns existing Foley block; no media synthesis or automatic license verification. Verify actual scene source hash and sound manifest bytes/rights; use existing mixer, loudness, separation, sync and listening review. Distinguish synthetic from recorded sounds. Do not add misleading sounds or treat projected distance as real acoustics.

## Production integration and correction

Confirm installed capabilities and resource limits. Use scene-actions for dependencies, scene-world for persistent objects, spatial-projection for surfaces and scene-craft for bounded performance, atmosphere, vertical impacts and audio layout. Use actual measured speech, original subject geometry and the appropriate native renderer; no universal draw adapter is implied. Inspect the hardest actual scene before expanding; run relevant numeric audits, then existing preflight, full preview and preview-review-v3. Fix material defects in the source, revalidate pins and rerender within resource budget. Keep one active browser and lower-scale preview, existing gates and separate human approval. Do not download models or add paid tools. Actual 8 GB host performance, native integration and artistic quality must be tested in Antigravity.

Structural regression: node scripts/tests/test-scene-craft.mjs. No media output.
