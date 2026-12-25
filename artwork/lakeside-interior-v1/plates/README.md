# Plates for the cabin interior

A plate is a seamless, flat-lit photorealistic surface texture that supplies a slot in `public/assets/lakeside-interior-v1/`. Put it here as `<slot>.png`; `scripts/prepare-interior-assets.ts` levels low-frequency lighting gradients, ensures seamless wrapping, and encodes each slot to WebP without modifying files in this folder.

| Slot | File here | Export size (px) | Target character |
| --- | --- | --- | --- |
| `plaster` | `plaster.png` | 512 × 512 | Fine matte warm-white lime plaster with subtle troweled grain |
| `floorboards` | `floorboards.png` | 1024 × 1024 | Horizontal wide oak floorboards with clean plank seams and natural wood grain |
| `wood` | `wood.png` | 1024 × 1024 | Fine horizontal natural oak furniture wood grain (no plank seams), neutral light tone |
| `fabric` | `fabric.png` | 512 × 512 | Neutral off-white fine woven linen/cotton cloth with clear warp-and-weft threads |
| `rug` | `rug.png` | 512 × 512 | Neutral light woven wool flatweave rug texture |
| `hearthstone` | `hearthstone.png` | 1024 × 1024 | Natural dressed cottage sandstone/limestone courses with recessed mortar |
| `wicker` | `wicker.png` | 512 × 512 | Natural interlocking woven rattan/willow basketry |

`porcelain` (512 × 512 clean glazed white ceramic) and `metal` (512 × 512 fine brushed/cast neutral metal) are synthesized deterministically in `scripts/interior-painter/painter.ts`, though a plate placed here overrides them too.

Export all slots or one slot. Build first, because the exporter runs the compiled painter from `dist/`:

```sh
npm run build
node scripts/prepare-interior-assets.ts
node scripts/prepare-interior-assets.ts --only wood,fabric
```

Inspect the 2×2 tiled contact sheet at `docs/interior-validation/art-sheet.png` after exporting.
