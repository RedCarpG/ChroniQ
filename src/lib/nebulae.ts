// The brighter emission nebulae, for the Milky Way of the 天象 page (the map and the 穹顶 view): the
// glowing hydrogen clouds that long-exposure photographs show as dull red patches along the band.

const RAD = Math.PI / 180

/**
 * The brighter emission nebulae (glowing hydrogen), as long-exposure photographs of the Milky Way show
 * them: right ascension and declination (J2000, degrees), radius (degrees) and how strongly each
 * shows. (Barnard's Loop and the ring round λ Orionis were left out: drawn as arcs of patches they
 * came out as neat circles, which no photograph shows.)
 */
export const NEBULAE: readonly [number, number, number, number][] = [
  // Sagittarius, Scutum, Serpens: Lagoon, Trifid, Omega, Eagle
  [270.9, -24.38, 0.6, 1], [270.6, -23.03, 0.25, 0.5], [275.11, -16.18, 0.3, 0.6], [274.7, -13.81, 0.4, 0.5],
  // Scorpius: the Prawn, the Cat's Paw and its neighbour; the faint cloud round ζ Ophiuchi
  [254.3, -40.33, 0.6, 0.4], [260.2, -35.95, 0.3, 0.4], [261.2, -34.2, 0.3, 0.3], [249.3, -10.6, 3.5, 0.18],
  // Cygnus and Cepheus: North America and Pelican, the clouds round Sadr, IC 1396
  [314.75, 44.33, 1.2, 0.9], [312.75, 44.35, 0.5, 0.4], [305.5, 40.25, 1.6, 0.55], [324.75, 57.5, 1.4, 0.45],
  // Cassiopeia: the Heart and the Soul
  [38.2, 61.45, 0.8, 0.4], [42.8, 60.4, 0.8, 0.35],
  // Perseus: the California Nebula
  [60.75, 36.4, 1.1, 0.45],
  // Orion: the Great Nebula
  [83.82, -5.39, 0.7, 1],
  // Monoceros and Canis Major: the Rosette, the Cone's cloud, the Seagull
  [98.44, 4.98, 0.7, 0.7], [100.25, 9.9, 0.5, 0.3], [106, -10.5, 1, 0.35],
  // Carina and Centaurus (for the south): the Carina Nebula, the Running Chicken
  [161.25, -59.87, 1, 1], [174.5, -63, 0.7, 0.4],
]
export const NEBULA_V = (() => {
  const v = new Float64Array(NEBULAE.length * 3)
  NEBULAE.forEach(([ra, dec], i) => {
    const a = ra * RAD
    const d = dec * RAD
    v[i * 3] = Math.cos(d) * Math.cos(a)
    v[i * 3 + 1] = Math.cos(d) * Math.sin(a)
    v[i * 3 + 2] = Math.sin(d)
  })
  return v
})()
