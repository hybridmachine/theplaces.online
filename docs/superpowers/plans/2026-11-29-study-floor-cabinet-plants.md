# Study floor cabinet, climbing ivy, and moth orchids — implementation plan

Spec: `docs/superpowers/specs/2026-11-29-study-floor-cabinet-plants-design.md`.

## Tasks

1. **Blueprint & furniture kinds (`shared/furniture.js`, `shared/lakeside-interior.js`)**
   - Add `'floor-cabinet': solid([1.22, .35], .84)`, `'potted-ivy': setOn(1.5)`, and `'moth-orchid': setOn(.58)` to `KINDS`.
   - Replace `bookshelf-study-1` in `shared/lakeside-interior.js` with `study-cabinet`, `study-ivy`, `study-orchid-white`, and `study-orchid-purple`.

2. **Kit helper (`public/space/interior/furniture-kit.js`)**
   - Add `soup(at, build, {tile})` helper exposing `tri`, `quad`, `poly`, and `tube` primitives that build one `BufferGeometry` weighed once with `lit(g, at.room)`.

3. **Recipes (`public/space/interior/furniture.js`)**
   - Implement `RECIPES['floor-cabinet']`: white satin `porcelain` carcass, subtly overhanging flat top, 4 short square corner legs (rear legs clearing baseboard) + 2 center support feet, 3 upper Shaker-panelled drawers with crescent finger-pull cutouts, 2 flanking lower Shaker-panelled doors with dark `iron` vertical bar pulls, and 1 open center bay split by a middle shelf into 2 shadowed cubbies with a small book stack on the lower shelf.
   - Implement `RECIPES['potted-ivy']`: turned terracotta pot + dark soil disc on the left side of the cabinet top (`x = -0.34`), lush bushy crown, trailing front/side shoots, and 5 primary climbing vines (+ side branches) hugging `1.2 cm` off the back wall up to `z ≈ 2.25 m`, populated with ~145 folded 5-lobed ivy leaves in varied rich greens.
   - Implement `RECIPES['moth-orchid']`: turned glazed ceramic pots + dark bark + thin bamboo stake to the right of the ivy (`x = +0.08` white, `x = +0.39` light purple), arching basal rosettes of broad Phalaenopsis leaves, curved flower spikes, sculptural 5-petal moth-shaped blooms with protruding central labellum (white petals + golden-yellow lip for `study-orchid-white`; light lavender-purple petals + rich violet-magenta lip for `study-orchid-purple`), and unopened buds.

4. **Accessible description & tests**
   - Update `FURNISHED_TEXT.study` in `public/scene-description.js` and its test in `test/space-view.test.js`.
   - Update study IDs in `test/interior.test.js` and add unit tests in `test/furniture.test.js` and `test/interior-furniture.test.js`.

5. **Visual inspection & refinement**
   - Run a throwaway server against a temp SQLite DB and capture close-up + study-wide screenshots (day & night/lit) via Playwright.
   - Inspect renders visually and refine cabinet detailing, ivy climb trajectories/leaf silhouette, and moth orchid bloom shape/colors as needed.

6. **CI parity, browser suite & spec close-out**
   - Run `bash -n`, `shellcheck`, `npm run check`, `npm test`.
   - Run `scripts/check-space-browser.mjs` into temp validation dirs and verify all budgets and checks pass.
   - Append the **As built** section with measured figures to `docs/superpowers/specs/2026-11-29-study-floor-cabinet-plants-design.md`.
