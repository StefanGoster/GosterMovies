# The observation car

The optional native wallpaper uses two independently rendered Three.js surfaces. The Window shelf uses the same rail clock as the main scene with a second off-axis camera. A [Universal Dock](https://www.crutchfield.com/p_472UNVDOC2/Apple-Universal-Dock.html) supports the Classic, with [Time in Title](https://cdsassets.apple.com/live/6GJYWVAV/user/ma1195_ipod_classic_160gb_user_guide.pdf#page=41). The cabinet takes its inlay and timber cues from [heritage Pullman carriages](https://www.belmond.com/en/stories/belmond-british-pullman). The wide view looks through a train window. In Couch view the eye drops toward the table and follows Hero. Tunnel reflections use only a live pass of the same desk. The lamp takes its size from the [Mathmos Astro](https://mathmos.com/product/astro-the-original-lava-lamp-silver/). The portrait view holds the player and library. At runtime the renderer moves the foreground, pleated linen, cables, boats, mist, reflections, trackside shadows and steam.

## Build on a fresh checkout

Install the project dependencies, Chrome, FFmpeg on PATH, uv and Blender 5.x. Run these commands in PowerShell from the repository root. Set `$blender` to the installed executable. Allow a few gigabytes for the sources and renders. Use a separate checkout for a rebuild so a failed render cannot replace the current pack. The build keeps personal wallpapers, game art, film covers and listening history out of the previews.

```powershell
$blender = 'blender.exe'
$art = '.runtime/HomeStudio'
npm run home:materials
npm run home:objects
node tools/coach/sources.mjs scratch/coach-assets
node tools/coach/controller.mjs $art
node tools/coach/sky.mjs scratch/coach-assets/the_sky_is_on_fire_8k.hdr $art
node tools/coach/skies.mjs scratch/coach-assets $art
node tools/coach/woodland.mjs scratch/coach-assets "$art/woodland.bin"
node --input-type=module -e "import {cliff} from './tools/coach/raster.mjs'; await cliff('scratch/coach-assets', '$art')"
node tools/coach/relief.mjs scratch/teton $art --fetch
uv venv --python 3.12 scratch/relief-env
$python = 'scratch/relief-env/Scripts/python.exe'
uv pip install --python $python --only-binary :all: onnxruntime==1.22.0 numpy==2.2.6
node tools/coach/vistas.mjs scratch/vista-src $art $python --fetch

function Build-CoachLayer($shot, $size, $samples, $light) {
    & $blender --background --factory-startup --disable-autoexec --python-exit-code 4 --python tools/coach/render.py -- scratch/coach-assets $shot --size $size --samples $samples --light $light --out $art
    if ($LASTEXITCODE) { throw "Render failed for $shot ($light)" }
}
Build-CoachLayer window 3840 96 both
Build-CoachLayer window 3840 96 reverse
Build-CoachLayer table 3840 44 both
Build-CoachLayer table 3840 44 reverse
node tools/coach/camera.mjs scratch/coach-assets $art
Build-CoachLayer linen 2560 96 both
Build-CoachLayer linen 2560 96 reverse
Build-CoachLayer seat 2592 80 both
Build-CoachLayer ledge 2624 72 both
Build-CoachLayer ledge 2624 72 reverse
Build-CoachLayer grove 3072 28 sun

node tools/coach/cards.mjs
node tools/build-screen.mjs
node --test test/journey.test.mjs test/coach*.test.mjs
node test/coach-route-pc.mjs
node test/train-motion-pc.mjs
node test/desktop-settings-pc.mjs
npm run test:picker
```

The [asset manifest](sources.json) pins 53 files by size and SHA-256, about 396 MB. The current trip uses the 20 original elevation tiles for Wyoming. Five earlier Blender landscapes remain compatible as a fallback for installations with the old pack. Omit `--fetch` to reuse previously verified sources. The builder refuses to replace an existing terrain file. Rebuild in a clean staging directory. Lighting can vary slightly with the rendering device and Blender version.

The [packager](pack.mjs) accepts only named local layers and bounded thumbnails. The original single-window pack still works. With no pack the desk and local wallpaper picker remain available. Keep `.runtime/HomeStudio` across updates and leave all generated art, temporary builds and test captures out of Git. The files are separate from the movie cache.

## Route and references

The train follows an invented route. The camera, timing, landmark scale, light, water levels and neighbouring buildings are an artistic composition. No real railway is implied.

| Stop | What to look for |
| --- | --- |
| Grand Teton | The original sunset lake, wooded islands, village, lighthouse and reflected peaks. |
| [Mount Fuji](https://www.japan.travel/en/spot/1334/) | A snow cap, a five-storey pagoda, maple islands and lakeside gates. |
| [Giza Plateau](https://egymonuments.gov.eg/archaeological-sites/giza-plateau/) | Limestone casing, a moving riverbank, palms and an Egyptian sailing barge. |
| [Machu Picchu](https://whc.unesco.org/en/list/274/) | Terraced stonework, green ridges and low clouds. |
| [Amalfi Coast](https://www.italia.it/en/campania/salerno/positano) | Hillside homes, a tiled dome and passing sails. |
| [Matterhorn](https://zermatt.swiss/en/p/riffelsee-01tVj000005DnxqIAC) | Alpine water at dusk, a cable crossing and lit chalets. |
| [Lake Bled](https://www.bled.si/en/what-to-see-do/attractions/38/pletna-boat/) | Slovenia. Watch the striped canopies of the flat-bottomed pletna boats go past the island. |
| [Milford Sound](https://www.newzealand.com/nz/milford-sound/) | New Zealand. Mist crosses the steep sides of the fiord behind a sightseeing boat. |
| [Göreme](https://whc.unesco.org/en/list/357/) | Türkiye. Wind carries a fleet of hot-air balloons past carved tuff formations. |
| [Monument Valley](https://navajonationparks.org/tribal-parks/monument-valley/) | Navajo Nation. Near ledges move across the red buttes in low sunlight. |
| [Hạ Long Bay](https://whc.unesco.org/en/list/672/) | Vietnam. Junks pass through gaps between limestone stacks. |
| [Reine](https://www.visitnorway.com/places-to-go/northern-norway/the-lofoten-islands/) | Norway. Aurora over the Lofoten Islands and lit fishing cabins on timber posts. |

The foreground repeats after 144 seconds. The 12-stop quick tour repeats after 288 seconds. Route mode changes places in the middle of a short tunnel. The original Teton terrain and Giza geometry remain available. Only the current and next photographic landscapes stay loaded. The next image loads up to 28 seconds ahead, or 16 seconds on the quick tour. Uploading a few rows at a time keeps a whole 4K image off the critical path of a single frame. If a landscape is missing or arrives after the tunnel, the previous scenery stays visible until another covered transition. Single view omits the tunnel. A sleeping display holds its animation clock.

## The table

The three cropped plates are at the same 3840 × 2160 framing as the original car. Each holds the lower 2520 × 540 region starting at x = 1200. The live pass uses [Camera 01](https://polyhaven.com/a/Camera_01) with its verified geometry and nine material maps, a turned porcelain cup, a separate saucer and a flexible ticket. The camera and plate share the same lens and table height. The shadow projection updates as the objects move. The rest of the interior uses its existing light bakes.

The four files travel together in the private graphics cache. The portrait screen loads none of them. The landscape uses the original tabletop if the set is absent or cannot be decoded. Reduced motion keeps the objects at rest and the controls usable. The camera captures only the landscape layer at the instant of the click.

## Light and depth

The track runs at 45 km/h. At each change of scenery the camera passes through a 53 m bore. The cliff, stone arch, lining, electrical fittings and lamp pools use separate ray intersections. The shaded interior appears in the glass from a second, reflected camera. The scenery changes while the exterior is occluded. Older packs without the interior, rock or tree meshes retain working fallbacks.

The foreground trees are three-dimensional. The build keeps branch geometry and folds measured clusters of leaves into compact meshes. Individual trees rotate, bend, pick up warm light from behind and cast shadows through the glass. The distant shore groups the smaller trees by species, with fewer triangles per tree. The older pack falls back to cutouts.

## Art and data credits

Blender lights the carriage. The train's far terrain combines surveyed heights, photographic surfaces with estimated relief and original 3D geometry. The graphics run locally. No model, Python installation, subscription or online image service is needed to ride.

The [view manifest](views.json) records the image page, photographer, individual license, dimensions, digest and framing for ten main landscapes and six companion exposures. The [rock manifest](rock.json) credits three additional photographs. Four strips from these photos wrap the [measured cliff profiles](../wallpaper/rock-profiles.js). Source images, cropped textures, depth maps, model weights and renders stay local. Retain the source license and attribution for each adapted texture when sharing it. The PC shows the credits in Settings and records the main landscape credit inside the JPEG at the instant of the shutter.

The offline builder verifies the digest before decoding. [Depth Anything V2 Small](https://huggingface.co/depth-anything/Depth-Anything-V2-Small) supplies relative depth through a pinned [ONNX conversion](https://huggingface.co/onnx-community/depth-anything-v2-small/tree/4472b7362082ad9968fee890ca0f1e5aca36b93d). The model estimates distances. The hand-aligned shoreline, sky cutout, lens, relative depth range and camera travel provide the final projection. Each view uses a 513 × 193 grid of 16-bit samples. A second photograph beyond the frame of the main image fills the left window where needed. Both windows share the same light, moving objects and clock. They are sight lines for a scenic illustration and can differ on either side of the window frame.

The sailboats use [Oceanis 34.1](https://www.beneteau.com/en-us/oceanis/oceanis-341) proportions. The Old Kingdom view imagines newly faced pyramids and a boat on the [former river branch](https://pmc.ncbi.nlm.nih.gov/articles/PMC9477388/). The [Khafre](https://egymonuments.gov.eg/monuments/pyramid-complex-of-khafre-khefren/) and [Menkaure](https://egymonuments.gov.eg/en/monuments/pyramid-complex-of-menkaure) complexes guide the layout. Modern trains, water levels, lighting, boats and foreground placements are artistic choices.

[Poly Haven](https://polyhaven.com/license) provides the CC0 camera, trees, veneers, fabric textures and sky probes. See the manifest for every input. Key pieces include [Camera 01](https://polyhaven.com/a/Camera_01), [Rock Face 03](https://polyhaven.com/a/rock_face_03), [Black Walnut Veneer 02](https://polyhaven.com/a/black_walnut_veneer_02), [Fir Sapling Medium](https://polyhaven.com/a/fir_sapling_medium), [Tree Small 02](https://polyhaven.com/a/tree_small_02), [The Sky Is On Fire](https://polyhaven.com/a/the_sky_is_on_fire) and [Brown Leather](https://polyhaven.com/a/brown_leather).

**Controller credit.** [PS5 Controller](https://sketchfab.com/3d-models/ps5-controller-b7bb9c5102a04cb0b1966c6d02bad7d6) by [Taohid Animation](https://sketchfab.com/taohidanimation), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [SafaElmali's preparation](https://github.com/SafaElmali/dualsense-studio/blob/77ad9437c85b0c8990b6a66b167a5f56332757a2/controller/ATTRIBUTION.md) separates the connected pieces, applies transforms and labels controls. Goster Home batches the static parts, adjusts the lighting, warms the light bar and animates the sticks and cross button. The file is optional, downloaded only by the art builder and verified at packaging. Keep this credit with any export. The older procedural controller is the fallback.

The shelf uses the CC0 [8 mm projector](https://polyhaven.com/a/filmstrip_projector_8mm). Original equipment geometry takes cues from the [Sony WM-2](https://www.sony.com/en/SonyInfo/design/gallery/WM-2/), [DualSense controller](https://www.playstation.com/en-us/accessories/dualsense-wireless-controller/) and [Panasonic RX-5600](https://www.hifiengine.com/manual_library/panasonic/rx-5600.shtml).

[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) supplied the terrain on 31 December 2026. See the [source acknowledgments](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

> United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
>
> Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers.

The National Oceanic and Atmospheric Administration provides global ETOPO1 data.

### Local loading and checks

The native bundle loads JavaScript modules from its own virtual host and keeps room artwork separate. The portable file export still contains its room textures. The packager checks the installed files on disk. Before decoding an image or reading a mesh the renderer also compares its bytes to the scene manifest. Each display allows four simultaneous reads and up to three attempts per file. A discarded view cancels pending loads.

Run `node --test test/coach-data.test.mjs` for corruption and cancellation tests. The settings test and thumbnail generator serve only their temporary public scene through a random loopback port. They substitute that exact test origin in memory. They use a separate headless browser without a Windows desktop attachment, certificate installation, library access or wallpaper launch.

### Offscreen checks

Run `npm run test:coach` after building the 12-stop pack. Use `npm run test:coach -- --edge` for Microsoft Edge. The headless browser renders one complete 288-second circuit at 60 sample times per second in each orientation, plus the closing frame. It checks the stop at every step, motion between successive thumbnails, light changes across each tunnel midpoint and pixel equality at the loop seam. Starting the portrait camera at Fuji compares a direct photograph upload with the copy prepared in the background. The geometry tests separately check the waterline, hull clearance, flight paths and tree roots against the generated meshes.

A 4K hardware WebGL profile sampled 4,656 frames across two accelerated laps. The table shows the first frame submitted at each of the three most expensive initial changes, including the switch at the centre of the tunnel. The scene now prepares its shaders, both directions of window lighting and static Egyptian shadow map before they come into view. Clearing the next render target before uploading the first strip also reduced the time spent in the slowest one percent of samples.

| First visit | CPU submission before | CPU submission after | Including a forced pixel read before | Including a forced pixel read after |
| --- | ---: | ---: | ---: | ---: |
| Mount Fuji | 39.9 ms | 4.4 ms | 50.1 ms | 6.4 ms |
| Giza | 44.6 ms | 2.8 ms | 47.2 ms | 5.1 ms |
| Göreme | 60.1 ms | 2.1 ms | 66.8 ms | 3.7 ms |

Blocking reads deliberately wait for the graphics queue. The 99th percentile across all samples fell from 3.3 to 3.0 ms. The longest remaining sample including a read was 10.9 ms. Three samples exceeded 8.33 ms, down from nine.

A separate eight-lap run measured 18,624 samples. The 99th percentile was 3.1 ms. Eighteen samples exceeded 8.33 ms and one reached 35.1 ms. After the first lap the renderer reported 116 geometries and 20 to 21 textures at stop boundaries. Some isolated Chromium tests also exited unexpectedly during development. The full loop passed in Chrome and Edge. Neither result rules out a problem in the Windows renderer.

These isolated measurements exclude Windows composition, monitor scanout, other running apps and power management. For a physical refresh check, use the already running desk's frame counters and verify idle suspension on both screens. Never start a second render host for profiling.
