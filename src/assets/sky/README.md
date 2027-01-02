# Milky Way map

From NASA's Scientific Visualization Studio, Deep Star Maps 2020 (https://svs.gsfc.nasa.gov/4851),
credit "NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC."
The Milky Way layer of the star map: the light of the stars too faint to see one by one, and the
dust in front of it, without the bright stars (the pages draw those from their own catalogue).

- `milkyway_2020_4k.jpg`: from `milkyway_2020_4k.exr` (4096×2048, linear light, half floats).
  Plate carrée in J2000 equatorial coordinates: RA 0h at the centre and rising to the left, north up.
  Saved as `sqrt(min(light, 0.7) / 0.7)` in 8 bits, JPEG quality 82; the shader reads `c² × 0.7`.

`milkyWayMap.ts` draws it with WebGL 2 on the 天象 pages and behind every 天书 page (`GalaxyBackdrop.tsx`).
It is not precached (`scripts/pwa.ts`): it is fetched the first time one of those pages opens, and
until then, or without WebGL 2, the pages draw their own Milky Way (`galaxy.ts`).

# The charts' plate

- `plate.webp`: the disc of dark glass and the light round its edge that the 八字, 紫微, 七政 and 星盘
  wheels lie on (`chartParts.tsx`). Computed for this project (no source picture).
