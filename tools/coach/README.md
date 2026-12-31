# Build the optional train compartment

The installed Windows wallpaper reads nine local files under `.runtime/HomeStudio`. The desktop never runs Blender. The lit and shaded passes come from one physically scaled scene in Cycles. The train window is transparent. Three.js renders the moving scenery through it and draws the clock and player separately on the portrait display. The panorama, water reflection and curtain shadows share a 144-second clock. The clock on the desk uses local time.

## Rebuild from public sources

Run these steps from the repository root with the project dependencies, Chrome and Blender 5.x installed. Set `$blender` to the path to Blender if it is not on PATH. Use a fresh output directory for a rebuild. Keep any existing pack until the replacement has been checked. This is a one-time graphics build for a fresh checkout. Existing installations keep the local images across application updates.

```powershell
$blender = 'blender.exe'
npm run home:materials
node tools/coach/sources.mjs scratch/coach-assets
node tools/coach/sky.mjs scratch/coach-assets/the_sky_is_on_fire_8k.hdr .runtime/HomeStudio
node tools/coach/relief.mjs scratch/teton .runtime/HomeStudio --fetch
& $blender --background --factory-startup --disable-autoexec --python-exit-code 4 --python tools/coach/render.py -- scratch/coach-assets window --size 3840 --samples 92 --light both --out .runtime/HomeStudio
& $blender --background --factory-startup --disable-autoexec --python-exit-code 4 --python tools/coach/render.py -- scratch/coach-assets seat --size 2304 --samples 72 --light both --out .runtime/HomeStudio
& $blender --background --factory-startup --disable-autoexec --python-exit-code 4 --python tools/coach/render.py -- scratch/coach-assets grove --size 3072 --samples 28 --out .runtime/HomeStudio
node tools/coach/cards.mjs
node tools/build-screen.mjs
npm run test:picker
```

The source manifest pins 42 public files, about 280 MB, by size and SHA-256. Existing files are checked before reuse. The terrain builder verifies the 20 source tiles as a set. Omit `--fetch` to work from existing tile files. The images and output from Cycles can vary slightly across GPU and Blender versions. The optional pack is separate from the managed movie cache.

`pack.mjs` only copies the two window passes, the two seat passes, the grove, the sky, the elevation data and the two small preview images. A clean installation without these files keeps the earlier desk and can still display a saved local background. Keep source assets, render outputs and screenshots out of Git.

## Art and data credits

The notebook, camera, tree models, sky and material maps are [CC0 assets from Poly Haven](https://polyhaven.com/license). The exact public paths and checksums are in [sources.json](sources.json). Source pages include [Binder Notebook](https://polyhaven.com/a/binder_notebook), [Camera](https://polyhaven.com/a/Camera_01), [Fir Sapling Medium](https://polyhaven.com/a/fir_sapling_medium), [Tree Small 02](https://polyhaven.com/a/tree_small_02), [The Sky Is On Fire](https://polyhaven.com/a/the_sky_is_on_fire), [Brown Leather](https://polyhaven.com/a/brown_leather), [Denim Fabric](https://polyhaven.com/a/denim_fabric) and [Waffle Pique Cotton](https://polyhaven.com/a/waffle_pique_cotton). The walnut maps use the existing Home material manifest.

[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) provide the elevation samples for the Tetons. [Source attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) for the US elevation data follows.

> United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.

The route, lighting, buildings and water simulation are artistic staging. No local Workshop project, game art or personal footage is used in this build.
