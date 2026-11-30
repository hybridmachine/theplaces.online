# Study bookshelf globe, microscope, and sextant — implementation plan

Spec: [2026-11-29-study-bookshelf-instruments-design.md](../specs/2026-11-29-study-bookshelf-instruments-design.md)

## Tasks

1. **Blueprint & furniture kinds (`shared/furniture.js`, `shared/lakeside-interior.js`):**
   - Add `globe: setOn(.32)`, `microscope: setOn(.32)`, and `sextant: setOn(.28)` to `KINDS`.
   - Add `study-globe`, `study-microscope`, and `study-sextant` set on `bookshelf-study-2` in `shared/lakeside-interior.js`.
2. **Shelf-slot carving & instrument recipes (`public/space/interior/furniture.js`):**
   - Define `BOOKSHELF_SHELVES` and `BOOKSHELF_SLOTS` for `globe` (shelf 4, left bay), `sextant` (shelf 3, right bay), and `microscope` (shelf 2, left bay).
   - Update `bookshelf` recipe to carve out cleared intervals for any slotted pieces set on `e.id` so books flank each instrument without overlap, leaving other bookcases untouched.
   - Implement `globe`, `microscope`, and `sextant` recipes using `kit.soup` and `kit.turned` across `wood`, `metal`, and `porcelain` buckets (zero new meshes/draw calls).
3. **Accessible description (`public/scene-description.js`):**
   - Update `FURNISHED_TEXT.study` and `studyText(skippedPieces)` to honestly describe the globe, microscope, and sextant on the shelves when built, omitting any skipped instrument or all three if `bookshelf-study-2` is skipped.
4. **Unit tests (`test/furniture.test.js`, `test/interior.test.js`, `test/interior-furniture.test.js`, `test/space-view.test.js`):**
   - Add unit coverage for kinds, blueprint validity, shelf placement, cleared book pockets, living-room non-regression, vertex color/material verification, lighting weights, determinism, failure isolation, and accessible descriptions.
5. **Visual inspection & browser validation:**
   - Start a throwaway local server on port `4190` (`A_VIEW_DB`), capture and visually inspect close-up and room-scale renders of the study bookshelf (day, night, reading view), refine proportions/orientations if needed.
   - Run `scripts/check-space-browser.mjs` against temp output dirs, confirm study budgets (`≤ 40 ms` build, `≤ 7` meshes, `+7` draw calls), and update `docs/interior-validation/` retained frames, `browser-results.json`, `README.md`, and the spec's **As built** section.
6. **Local CI parity:**
   - Run `bash -n`, `shellcheck` (if installed), `npm run check`, and `npm test`.
