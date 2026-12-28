import React from 'react';
import type {
  GrassFieldConfig,
  TerrainTexturePaletteSettings,
  TerrainTextureSlotId,
} from '../../../types/maker';
import { FieldLabel } from '../../ui/MakerUI';

interface WorldTerrainMaterialControlsProps {
  activeSlot: TerrainTextureSlotId;
  activeTextureLabel: string;
  pal: TerrainTexturePaletteSettings;
  grassCfg: GrassFieldConfig;
  patchTexturePalette: (
    label: string,
    updater: (cur: TerrainTexturePaletteSettings) => TerrainTexturePaletteSettings,
    recordUndo?: boolean
  ) => void;
  patchGrassEdge: (patch: Partial<GrassFieldConfig>, recordUndo?: boolean) => void;
}

export const WorldTerrainMaterialControls: React.FC<WorldTerrainMaterialControlsProps> = ({
  activeSlot,
  activeTextureLabel,
  pal,
  grassCfg,
  patchTexturePalette,
  patchGrassEdge,
}) => (
  <div className="p-3 rounded-2xl bg-[#D1E2CE] dark:bg-[#0F1C14] border-2 border-[#365B43] space-y-2.5">
    <div className="flex items-center justify-between gap-2">
      <FieldLabel text={`${activeTextureLabel} Up-Close Style & Feel`} />
      <span className="text-[10px] font-black uppercase text-[#26734D] dark:text-[#F3C454]">
        In-Game Detail
      </span>
    </div>

    {activeSlot === 'snow' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Snow Look (Flat Powder ↔ Melted Slush ↔ Icy)</span>
            <span className="tabular-nums text-[#38BDF8]">
              {pal.snow.finish < 0.33
                ? 'Soft Powder'
                : pal.snow.finish < 0.68
                ? 'Melted Specular'
                : 'Icy Glaze'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.snow.finish}
            onChange={(e) =>
              patchTexturePalette('adjust snow finish', (cur) => ({
                ...cur,
                snow: { ...cur.snow, finish: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#38BDF8]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Sun Sparkle &amp; Specular Glint</span>
            <span className="tabular-nums text-[#38BDF8]">
              {Math.round(pal.snow.sparkle * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.snow.sparkle}
            onChange={(e) =>
              patchTexturePalette('adjust snow sparkle', (cur) => ({
                ...cur,
                snow: { ...cur.snow, sparkle: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#38BDF8]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Wind Drift Relief &amp; Bumps</span>
            <span className="tabular-nums text-[#38BDF8]">
              {Math.round(pal.snow.relief * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.snow.relief}
            onChange={(e) =>
              patchTexturePalette('adjust snow drift relief', (cur) => ({
                ...cur,
                snow: { ...cur.snow, relief: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#38BDF8]"
          />
        </label>
      </>
    )}

    {activeSlot === 'moss' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Moss Type (Smooth Clumps ↔ Stained Lichen ↔ Fuzzy)</span>
            <span className="tabular-nums text-[#2BB673]">
              {pal.moss.style < 0.34
                ? 'Smooth Clumps'
                : pal.moss.style < 0.68
                ? 'Stained Lichen'
                : 'Fuzzy Carpet'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.moss.style}
            onChange={(e) =>
              patchTexturePalette('adjust moss style', (cur) => ({
                ...cur,
                moss: { ...cur.moss, style: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#2BB673]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Clump Hue Range (Deep Emerald ↔ Golden Lichen)</span>
            <span className="tabular-nums text-[#2BB673]">
              {Math.round(pal.moss.hueShift * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.moss.hueShift}
            onChange={(e) =>
              patchTexturePalette('adjust moss hue shift', (cur) => ({
                ...cur,
                moss: { ...cur.moss, hueShift: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#2BB673]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Clump Cushion Size &amp; Spread</span>
            <span className="tabular-nums text-[#2BB673]">
              {Math.round(pal.moss.clumpSpread * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.moss.clumpSpread}
            onChange={(e) =>
              patchTexturePalette('adjust moss clump spread', (cur) => ({
                ...cur,
                moss: { ...cur.moss, clumpSpread: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#2BB673]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Fuzzy Micro-Bump</span>
            <span className="tabular-nums text-[#2BB673]">
              {Math.round(pal.moss.fuzziness * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.moss.fuzziness}
            onChange={(e) =>
              patchTexturePalette('adjust moss fuzziness', (cur) => ({
                ...cur,
                moss: { ...cur.moss, fuzziness: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#2BB673]"
          />
        </label>
      </>
    )}

    {activeSlot === 'rocks' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Rock Pattern (Craggy ↔ Smooth ↔ Stratified ↔ Cartoon)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.rocks.style < 0.24
                ? 'Craggy Alpine'
                : pal.rocks.style < 0.52
                ? 'Smooth Stone'
                : pal.rocks.style < 0.78
                ? 'Stratified Layers'
                : 'Cartoon Pattern'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.rocks.style}
            onChange={(e) =>
              patchTexturePalette('adjust rock style', (cur) => ({
                ...cur,
                rocks: { ...cur.rocks, style: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Surface Sheen (Matte Stone ↔ Reflective Wet)</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.rocks.reflectivity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.rocks.reflectivity}
            onChange={(e) =>
              patchTexturePalette('adjust rock reflectivity', (cur) => ({
                ...cur,
                rocks: { ...cur.rocks, reflectivity: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>3D Crag &amp; Crevice Relief</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.rocks.relief * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.rocks.relief}
            onChange={(e) =>
              patchTexturePalette('adjust rock relief', (cur) => ({
                ...cur,
                rocks: { ...cur.rocks, relief: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
      </>
    )}

    {activeSlot === 'cracks' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Crack Pattern (Hairline ↔ Deep Chipped ↔ Spreading)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.cracks.pattern < 0.34
                ? 'Hairline Fine'
                : pal.cracks.pattern < 0.68
                ? 'Deep Chipped'
                : 'Wide Spreading'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.cracks.pattern}
            onChange={(e) =>
              patchTexturePalette('adjust crack pattern', (cur) => ({
                ...cur,
                cracks: { ...cur.cracks, pattern: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Crevice Darkness &amp; Depth</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.cracks.depthDarkness * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.cracks.depthDarkness}
            onChange={(e) =>
              patchTexturePalette('adjust crack darkness', (cur) => ({
                ...cur,
                cracks: { ...cur.cracks, depthDarkness: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Chipped Edge Width</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.cracks.chipWidth * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.cracks.chipWidth}
            onChange={(e) =>
              patchTexturePalette('adjust crack chip width', (cur) => ({
                ...cur,
                cracks: { ...cur.cracks, chipWidth: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
      </>
    )}

    {activeSlot === 'pebbles' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Pebble Shape (Crushed Gravel ↔ Smooth River Stones)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.pebbles.smoothness < 0.4 ? 'Rough Gravel' : 'Smooth Stones'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.pebbles.smoothness}
            onChange={(e) =>
              patchTexturePalette('adjust pebble smoothness', (cur) => ({
                ...cur,
                pebbles: { ...cur.pebbles, smoothness: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Size Mix (Random Mixed Sizes ↔ Uniform Size)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.pebbles.sizeUniformity < 0.5 ? 'Mixed Sizes' : 'Uniform Size'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.pebbles.sizeUniformity}
            onChange={(e) =>
              patchTexturePalette('adjust pebble size uniformity', (cur) => ({
                ...cur,
                pebbles: { ...cur.pebbles, sizeUniformity: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Stone Packing Density</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.pebbles.density * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.pebbles.density}
            onChange={(e) =>
              patchTexturePalette('adjust pebble density', (cur) => ({
                ...cur,
                pebbles: { ...cur.pebbles, density: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Up-Close 3D Pebble Bump</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.pebbles.bump * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.pebbles.bump}
            onChange={(e) =>
              patchTexturePalette('adjust pebble 3D bump', (cur) => ({
                ...cur,
                pebbles: { ...cur.pebbles, bump: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
      </>
    )}

    {activeSlot === 'sand' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Sand Tone (Shell White ↔ Golden Beach ↔ Desert Ochre)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.sand.warmthHue < 0.33
                ? 'Shell White'
                : pal.sand.warmthHue < 0.68
                ? 'Golden Beach'
                : 'Desert Ochre'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.sand.warmthHue}
            onChange={(e) =>
              patchTexturePalette('adjust sand tone', (cur) => ({
                ...cur,
                sand: { ...cur.sand, warmthHue: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Wind Ripples &amp; Grain Relief</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.sand.grainRipple * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.sand.grainRipple}
            onChange={(e) =>
              patchTexturePalette('adjust sand ripple', (cur) => ({
                ...cur,
                sand: { ...cur.sand, grainRipple: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Sparkle &amp; Wet Sheen</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.sand.wetSheen * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.sand.wetSheen}
            onChange={(e) =>
              patchTexturePalette('adjust sand sheen', (cur) => ({
                ...cur,
                sand: { ...cur.sand, wetSheen: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
      </>
    )}

    {activeSlot === 'soil' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Soil Tone (Dark Garden Loam ↔ Rich Peat ↔ Red Clay)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.soil.earthTone < 0.34
                ? 'Dark Farm Loam'
                : pal.soil.earthTone < 0.68
                ? 'Rich Peat'
                : 'Red Clay Loam'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.soil.earthTone}
            onChange={(e) =>
              patchTexturePalette('adjust soil tone', (cur) => ({
                ...cur,
                soil: { ...cur.soil, earthTone: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Tilled Field Clumps &amp; Furrows</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.soil.clumpFurrow * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.soil.clumpFurrow}
            onChange={(e) =>
              patchTexturePalette('adjust soil clump furrow', (cur) => ({
                ...cur,
                soil: { ...cur.soil, clumpFurrow: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Up-Close Tactile Grit Bump</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.soil.gritRelief * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.soil.gritRelief}
            onChange={(e) =>
              patchTexturePalette('adjust soil grit relief', (cur) => ({
                ...cur,
                soil: { ...cur.soil, gritRelief: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
      </>
    )}

    {activeSlot === 'dirt' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Dirt Warmth (Golden Trail ↔ Rich Sienna ↔ Umber)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.dirt.warmthTone < 0.34
                ? 'Golden Trail'
                : pal.dirt.warmthTone < 0.68
                ? 'Rich Sienna'
                : 'Deep Umber'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.dirt.warmthTone}
            onChange={(e) =>
              patchTexturePalette('adjust dirt warmth tone', (cur) => ({
                ...cur,
                dirt: { ...cur.dirt, warmthTone: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Embedded Trail Grit &amp; Small Stones</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.dirt.trailGrit * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.dirt.trailGrit}
            onChange={(e) =>
              patchTexturePalette('adjust dirt trail grit', (cur) => ({
                ...cur,
                dirt: { ...cur.dirt, trailGrit: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Up-Close Tactile Bump</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.dirt.bumpRelief * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.dirt.bumpRelief}
            onChange={(e) =>
              patchTexturePalette('adjust dirt bump relief', (cur) => ({
                ...cur,
                dirt: { ...cur.dirt, bumpRelief: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
      </>
    )}

    {activeSlot === 'grass' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Grass Hue (Lush Emerald ↔ Sunlit Meadow Gold)</span>
            <span className="tabular-nums text-[#2BB673]">
              {Math.round(pal.grass.hueVariation * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.grass.hueVariation}
            onChange={(e) =>
              patchTexturePalette('adjust grass hue variation', (cur) => ({
                ...cur,
                grass: { ...cur.grass, hueVariation: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#2BB673]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Up-Close Blade &amp; Tuft Grain (Anti-Tile Detail)</span>
            <span className="tabular-nums text-[#2BB673]">
              {Math.round(pal.grass.bladeDetail * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.grass.bladeDetail}
            onChange={(e) =>
              patchTexturePalette('adjust grass blade detail', (cur) => ({
                ...cur,
                grass: { ...cur.grass, bladeDetail: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#2BB673]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Sunlit Meadow Patch Dapple</span>
            <span className="tabular-nums text-[#2BB673]">
              {Math.round(pal.grass.patchDapple * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.grass.patchDapple}
            onChange={(e) =>
              patchTexturePalette('adjust grass patch dapple', (cur) => ({
                ...cur,
                grass: { ...cur.grass, patchDapple: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#2BB673]"
          />
        </label>
        <div className="pt-1.5 border-t border-[#365B43]/40 space-y-1.5">
          <label className="flex items-center justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB] cursor-pointer">
            <span>3D Grass Overhang Lip on Dirt &amp; Banks</span>
            <input
              type="checkbox"
              checked={grassCfg.underlayerOverhang !== false}
              onChange={(e) => patchGrassEdge({ underlayerOverhang: e.target.checked }, true)}
              className="accent-[#2BB673] w-4 h-4"
            />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
              <span>Grass-to-Dirt Edge Lip Contrast</span>
              <span className="tabular-nums text-[#2BB673]">
                {Math.round((grassCfg.underlayerContrast ?? 0.92) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.15}
              max={1.5}
              step={0.05}
              value={grassCfg.underlayerContrast ?? 0.92}
              onChange={(e) => patchGrassEdge({ underlayerContrast: Number(e.target.value) })}
              className="w-full accent-[#2BB673]"
            />
          </label>
        </div>
      </>
    )}

    {activeSlot === 'leaves' && (
      <>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Autumn Hue Mix (Golden Birch ↔ Amber Oak ↔ Russet)</span>
            <span className="tabular-nums text-[#F3C454]">
              {pal.leaves.autumnHueMix < 0.34
                ? 'Golden Birch'
                : pal.leaves.autumnHueMix < 0.68
                ? 'Amber Oak'
                : 'Crisp Russet'}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.leaves.autumnHueMix}
            onChange={(e) =>
              patchTexturePalette('adjust leaves autumn hue', (cur) => ({
                ...cur,
                leaves: { ...cur.leaves, autumnHueMix: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
        <label className="block space-y-0.5">
          <div className="flex justify-between text-[11px] font-extrabold text-slate-800 dark:text-[#EFE9DB]">
            <span>Leaf Scatter &amp; Crunch Relief</span>
            <span className="tabular-nums text-[#F3C454]">
              {Math.round(pal.leaves.crunchRelief * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.04}
            value={pal.leaves.crunchRelief}
            onChange={(e) =>
              patchTexturePalette('adjust leaves crunch relief', (cur) => ({
                ...cur,
                leaves: { ...cur.leaves, crunchRelief: Number(e.target.value) },
              }))
            }
            className="w-full accent-[#F3C454]"
          />
        </label>
      </>
    )}
  </div>
);
