# Piano Trainer Studio: project instructions

## Start here

- Check Git status before editing. Preserve existing user changes; never reset or discard them.
- Start routine work on `dev` and verify its upstream is `origin/dev` before editing and again before pushing. Fresh clones open on `main`, the stable GitHub default and live website source. With a clean checkout, run `git switch dev` before starting work.
- Read `docs/PROJECT_CONTEXT.md` for current capabilities and decisions, then the documentation relevant to the requested change.
- Use `docs/ARCHITECTURE.md` for module boundaries and `docs/DEVELOPMENT.md` for running, testing, and release guidance.
- Inspect the current implementation before editing. The current working tree is the implementation baseline; historical chat attachments and old filenames are not replacement sources.
- Implement only the requested scope. Preserve existing behavior except for explicitly requested changes. Do not reintroduce removed score logic or UI controls.
- Future ideas and historical discussion are context, not authorization to implement them.

## Strict rendering and feedback requirements

- Preserve OSMD/VexFlow engraving, beam layout behavior, and the existing anchor coordinate system. Do not recalculate beam groups during resize or introduce a separate beam re-layout after the initial render.
- Beam groups must never drift when the window resizes.
- Feedback notes must anchor to the original rendered VexFlow note positions using the established geometry/cache pipeline. Never replace them with cursor centers or independently recalculated musical positions.
- Preserve separate anchors for simultaneous chord notes, including side-shifted same-stem noteheads. Do not collapse distinct XML notes merely because their timestamps match.
- Preserve notehead selection safeguards for ornaments, lead-ins, augmentation dots, fingering, lyrics, and annotations.
- Clef changes must not displace feedback notes; fallback MIDI notes and accidentals must remain on the correct staff lines.
- Hidden/non-rendered cue or ornamental notes must not become required ghost notes.
- Keep debug overlays in their own layer. Diagnostics must not own production matching or geometry rules or interfere with rendering.
- Pass original MXL data directly to OSMD for ordinary rendering. Never substitute converter-normalized XML as the ordinary MXL render source. Separate XML extraction for hand assignment/transposition and explicitly requested transposition remain supported.

## Strict timing, input, and routing requirements

- Keep `trainer-timing.js` limited to timing calculations. Cursor advancement and orchestration belong in `trainer-core.js`.
- Preserve current-measure remainder timing for realtime structural jumps, backward repeats, and alternate-ending skips. Do not replace it with first-note fallback lengths or raw iterator timestamp deltas for those transitions.
- Preserve count-in handoff, metronome synchronization, score tempo changes, tempo scaling, ties, and loop boundaries. Do not rewrite the playback scheduler as incidental cleanup.
- Preserve the differences between Realtime, Wait for Me, and Follow Me. Preserve one-hand early-input handling, rest/inactive-hand progression, wrong-note suppression, and prevention of already-satisfied-note deadlocks.
- Mode changes must not overwrite saved audio/MIDI routing preferences. Preserve immediate output cleanup on pause/reset and audio recovery on focus/resume.
- MIDI input must continue through `triggerVirtualKey()` so matching, scoring, audio, and LEDs share the existing path.
- Hand roles are performance roles, independent of display staff/clef. Preserve voice mapping across staves, staff fallback, accompaniment/ignore behavior, and score-specific persistence.
- Preserve the shared LED frame pipeline and keep the Node helper transport-only.
- Preserve existing browser data and backup compatibility. Never clear storage as part of routine testing.

## Validation and documentation

- Follow the affected-area regression checklist in `docs/DEVELOPMENT.md`. Run appropriate checks and state exactly what was and was not tested.
- Before finalizing code changes, run syntax checks for changed JavaScript and exercise the affected behavior in the browser when browser access is available. Run any relevant automated tests if present; add focused regression coverage when practical for a substantive bug fix. Do not stop at suggesting tests that you can run yourself.
- For UI changes, inspect the result at relevant viewport sizes and verify the affected controls. For playback/input changes, exercise the affected practice modes and navigation paths. Hardware-dependent checks may require the user's MIDI piano/LED setup; report them as pending when unavailable.
- Syntax checks do not establish browser, MIDI, engraving, timing, or hardware correctness. Do not report unperformed manual checks as passed.
- For work affecting protected systems, verify the relevant regression cases. If required scores/hardware are unavailable, identify the outstanding verification in the handoff.
- Keep fixes to fragile systems focused. Avoid unrelated refactors, vendor-library changes, dependency additions, and UI redesigns.
- Update the relevant current documentation when behavior, architecture, workflows, limitations, or project rules change. Avoid duplicating rules across documents; link to their canonical location.
- For player-facing changes, check the [player guides and Quick start](docs/DEVELOPMENT.md#player-guides-and-quick-start) in the same task. Verify affected steps, control names, screenshots, sample downloads and links in Markdown and the formatted readers.
- Maintain `docs/TODO.md` during authorized work: add or update material outstanding bugs, requested enhancements, and necessary follow-up checks; distinguish reproduced defects, unverified risks, and recommendations, and link to supporting evidence. Check affected entries when starting a task and record completion/validation or pending acceptance when finishing. Do not implement unrelated backlog items or mark an issue fixed from documentation or syntax checks alone.
- Historical notes in `docs/DEV_NOTES.md` explain past fixes, not current setup or release policy.
- Do not bump application versions for documentation-only changes. Follow `docs/DEVELOPMENT.md` when a release/version update is requested.

## Git and completion handoff

- The owner authorizes routine commits and pushes to `dev`. After validation, review the diff, commit only the requested changes and push to `origin/dev` without asking again. Verify the remote commit. Preserve unrelated work and report validation limits.
- Require the owner's explicit approval for each promotion to `main`. Review the complete `main...dev` change set, including earlier unpublished work. Use a pull request from `dev` to `main` for an approved promotion. Never push directly to `main`, enable automatic merging or weaken branch protections. If the proposed changes grow beyond the approved scope, get fresh approval. A merge deploys the website.
- After each approved merge to `main`, sync `dev` as part of the same task without asking again. Fetch both branches, verify the clean `dev` checkout matches `origin/dev`, run `git merge --ff-only origin/main` on `dev`, push to `origin/dev`, and verify the remote tip. If local work or branch divergence prevents the fast-forward, preserve the work and report the blocker. Never force-push or reset a branch to sync it.
- Version bumps, tags, GitHub releases, changes to Latest and Pages settings each need explicit authorization. A request to merge alone covers the resulting website deployment. See [version and release policy](docs/DEVELOPMENT.md#version-and-release-policy).
- After every update that changes project files, summarize the changes, validation results, and remaining risks or manual checks.
- Use a concise, imperative commit title and a description explaining the final change and actual validation. Label tests that were not run and omit claims about unverified behavior. Report the commit and push result in the final response; provide suggested commit text only when the work remains uncommitted.
- For a read-only chat with no changes, state that no commit is needed.
- End with the Git status/change scope so the user can review the work.
