# The observation car

The optional native wallpaper uses two independent Three.js surfaces. The wide view looks through a fixed train window. The portrait view holds the player and library. Blender renders the static lighting and the distant terrain during the art build. At runtime the renderer moves the foreground, pleated linen, cables, boats, mist, reflections, trackside shadows and steam. Playback is offline.

## Build on a fresh checkout

Install the project dependencies, Chrome, FFmpeg on PATH and Blender 5.x. Run these commands in PowerShell from the repository root. Set `$blender` to the installed executable. Allow a few gigabytes for the sources and renders. Use a separate checkout for a rebuild so a failed render cannot replace the current pack. The build keeps personal wallpapers, game art, film covers and listening history out of the previews.

```powershell
$blender = 'blender.exe'
$art = '.runtime/HomeStudio'
npm run home:materials
npm run home:objects
node tools/coach/sources.mjs scratch/coach-assets
node tools/coach/sky.mjs scratch/coach-assets/the_sky_is_on_fire_8k.hdr $art
node tools/coach/skies.mjs scratch/coach-assets $art
node tools/coach/woodland.mjs scratch/coach-assets "$art/woodland.bin"
node --input-type=module -e "import {cliff} from './tools/coach/raster.mjs'; await cliff('scratch/coach-assets', '$art')"
node tools/coach/relief.mjs scratch/teton $art --fetch
node tools/coach/terrain.mjs scratch/locations --fetch

function Build-CoachLayer($shot, $size, $samples, $light) {
    & $blender --background --factory-startup --disable-autoexec --python-exit-code 4 --python tools/coach/render.py -- scratch/coach-assets $shot --size $size --samples $samples --light $light --out $art
    if ($LASTEXITCODE) { throw "Render failed for $shot ($light)" }
}
Build-CoachLayer window 3840 96 both
Build-CoachLayer window 3840 96 reverse
Build-CoachLayer linen 2560 96 both
Build-CoachLayer linen 2560 96 reverse
Build-CoachLayer seat 2592 80 both
Build-CoachLayer salon 2048 64 sun
Build-CoachLayer grove 3072 28 sun

foreach ($stop in 'fuji','giza','picchu','amalfi','matterhorn') {
    & $blender --background --factory-startup --disable-autoexec --python-exit-code 4 --python tools/coach/landscape.py -- scratch/locations $stop --size 3840 --samples 54 --out $art
    if ($LASTEXITCODE) { throw "Render failed for $stop" }
}
node tools/coach/cards.mjs
node tools/build-screen.mjs
node --test test/journey.test.mjs
node test/desktop-settings-pc.mjs
npm run test:picker
```

The [asset manifest](sources.json) pins 53 files by size and SHA-256, about 396 MB. The original Teton builder checks 20 tiles. The [five other terrain groups](worlds.json) verify another 77 tiles before decoding. Omit `--fetch` to reuse downloaded tiles. The grove must be ready before the landscapes. Lighting can vary slightly with the rendering device and Blender version.

The [packager](pack.mjs) accepts only named local layers and bounded thumbnails. The original single-window pack still works. With no pack the desk and local wallpaper picker remain available. Keep `.runtime/HomeStudio` across updates and leave all generated art, temporary builds and test captures out of Git. The files are separate from the movie cache.

## Route and references

The train follows an invented route. Elevations come from real sites. The camera, timing, landmark scale, light, water levels and neighbouring buildings are an artistic composition. No real railway is implied.

| Stop | What to look for |
| --- | --- |
| Grand Teton | The original sunset lake, wooded islands, village, lighthouse and reflected peaks. |
| [Mount Fuji](https://www.japan.travel/en/spot/1334/) | A snow cap, a five-storey pagoda, maple islands and lakeside gates. |
| [Giza Plateau](https://egymonuments.gov.eg/archaeological-sites/giza-plateau/) | Three different pyramid profiles, palm groves, limestone and a sunlit desert. |
| [Machu Picchu](https://whc.unesco.org/en/list/274/) | Terraced stonework, green ridges and low clouds. |
| [Amalfi Coast](https://www.italia.it/en/campania/salerno/positano) | Hillside homes, a tiled dome and passing sails. |
| [Matterhorn](https://zermatt.swiss/en/p/riffelsee-01tVj000005DnxqIAC) | Alpine water at dusk, a cable crossing and lit chalets. |

A full motion cycle lasts 144 seconds. Route mode changes places in the middle of a short tunnel. Only the current and upcoming landscape need to be resident. The next image loads up to 28 seconds ahead, or 16 seconds on the quick tour. Uploading a few rows at a time keeps a whole 4K image off the critical path of a single frame. If a landscape is missing or arrives after the tunnel, the previous scenery stays visible until another covered transition. Single view omits the tunnel. A sleeping display holds its animation clock.

## Light and depth

The track runs at 45 km/h. At each change of scenery the camera passes through a 53 m bore. The cliff, stone arch, lining, electrical fittings and lamp pools use separate ray intersections. The shaded interior appears in the glass from a second, reflected camera. The scenery changes while the exterior is occluded. Older packs without the interior, rock or tree meshes retain working fallbacks.

The foreground trees are three-dimensional. The build keeps branch geometry and folds measured clusters of leaves into compact meshes. Individual trees rotate, bend, pick up warm light from behind and cast shadows through the glass. The treetops on the distant shore use cheaper silhouettes.

## Art and data credits

[Poly Haven](https://polyhaven.com/license) provides the CC0 camera, trees, veneers, fabric textures and sky probes. See the manifest for every input. Key pieces include [Camera 01](https://polyhaven.com/a/Camera_01), [Rock Face 03](https://polyhaven.com/a/rock_face_03), [Black Walnut Veneer 02](https://polyhaven.com/a/black_walnut_veneer_02), [Fir Sapling Medium](https://polyhaven.com/a/fir_sapling_medium), [Tree Small 02](https://polyhaven.com/a/tree_small_02), [The Sky Is On Fire](https://polyhaven.com/a/the_sky_is_on_fire) and [Brown Leather](https://polyhaven.com/a/brown_leather).

The shelf uses the CC0 [8 mm projector](https://polyhaven.com/a/filmstrip_projector_8mm). Original equipment geometry takes cues from the [Sony WM-2](https://www.sony.com/en/SonyInfo/design/gallery/WM-2/), [DualSense controller](https://www.playstation.com/en-us/accessories/dualsense-wireless-controller/) and [Panasonic RX-5600](https://www.hifiengine.com/manual_library/panasonic/rx-5600.shtml).

[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supplied the terrain on 31 December 2026. See the [source acknowledgments](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

> United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
>
> Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers.

The National Oceanic and Atmospheric Administration provides global ETOPO1 data.
