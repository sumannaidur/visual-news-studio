// RC.21 event-status evidence in the research claim contract (offline; traceability, not truth).
import assert from 'node:assert/strict';
import {verifyClaims,EVENT_STATUSES} from '../lib/claim-contract.mjs';

const snap = {kind: 'text', path: 'research/snapshots/a.txt', sha256: 'a'.repeat(64)};
const text = 'Europa Clipper is expected to zoom past Earth on Dec. 3. At 3:14 p.m. EST on Dec. 3, NASA’s Europa Clipper swung by Earth at an altitude of only 2,006 miles (3,228 kilometers).';
const load = () => text;
const src = (excerpt, extra = {}) => ({url: 'https://science.nasa.gov/blogs/europa-clipper/2026/12/03/flyby/', title: 'NASA blog', accessed: '2026-12-04', excerpt, snapshot: snap, ...extra});
const ledger = claims => ({schema: 'video-creator.claims', version: 1, claims});
const claim = (event, sources) => ({id: 'earth-flyby', text: 'Europa Clipper flew past Earth on 3 Dec 2026 at 3,228 km.', status: 'verified', sources, event});
const pre = 'Europa Clipper is expected to zoom past Earth on Dec. 3.';
const post = 'At 3:14 p.m. EST on Dec. 3, NASA’s Europa Clipper swung by Earth at an altitude of only 2,006 miles (3,228 kilometers).';

assert.deepEqual(EVENT_STATUSES, ['scheduled', 'planned', 'predicted', 'confirmed-completed', 'unconfirmed', 'cancelled', 'postponed']);
// Ledgers without event blocks keep their existing behaviour.
assert.equal(verifyClaims(ledger([{...claim(undefined, [src(pre)]), event: undefined}]), load)[0].event, undefined);
// The RC.20 defect: a completed claim backed only by future-tense, pre-event sources is refused.
assert.throws(() => verifyClaims(ledger([claim({status: 'confirmed-completed', date: '2026-12-03'}, [src(pre, {published: '2026-11-25'})])]), load), /without a source published on or after 2026-12-03/);
// A later publication date alone is not confirmation.
assert.throws(() => verifyClaims(ledger([claim({status: 'confirmed-completed', date: '2026-12-03'}, [src(pre, {published: '2026-12-03'})])]), load), /confirms the outcome/);
// Post-event confirmation passes and is reported.
const ok = verifyClaims(ledger([claim({status: 'confirmed-completed', date: '2026-12-03'}, [src(post, {published: '2026-12-03', confirms_outcome: true})])]), load)[0];
assert.deepEqual(ok.event, {status: 'confirmed-completed', date: '2026-12-03', confirmedBy: 1});
// Scheduled stays scheduled; once the date has passed the result flags that the outcome is still pending.
assert.equal(verifyClaims(ledger([claim({status: 'scheduled', date: '2026-12-03'}, [src(pre, {published: '2026-11-25'})])]), load)[0].event.outcomePending, true);
// A confirming source contradicts a still-scheduled status.
assert.throws(() => verifyClaims(ledger([claim({status: 'scheduled', date: '2026-12-03'}, [src(post, {published: '2026-12-03', confirms_outcome: true})])]), load), /update the status/);
// Invalid status or dates are refused.
assert.throws(() => verifyClaims(ledger([claim({status: 'happened', date: '2026-12-03'}, [src(pre)])]), load), /needs status/);
assert.throws(() => verifyClaims(ledger([claim({status: 'scheduled', date: '3 Dec'}, [src(pre)])]), load), /needs status/);
assert.throws(() => verifyClaims(ledger([claim({status: 'scheduled', date: '2026-12-03'}, [src(pre, {published: 'Dec 3'})])]), load), /published date/);
console.log('event status: completed outcomes need post-event confirming sources; scheduled events flag pending outcomes (8 checks)');
