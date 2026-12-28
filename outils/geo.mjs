// Petite géométrie. Les points sont en kilomètres (plan local autour de Crest) ou en millimètres sur la feuille.

/** @typedef {[number, number]} Point */
/** @typedef {Point[]} Ligne */

const KX = 111.32 * Math.cos((44.72 * Math.PI) / 180)
const KY = 111.13

/** @type {(lat: number, lon: number) => Point} */
export const xy = (lat, lon) => [lon * KX, -lat * KY]

/** Les lignes d'une géométrie GeoJSON, en kilomètres. @returns {Ligne[]} */
export const lignes = (g) =>
  (g.type === 'LineString' ? [g.coordinates] : g.coordinates).map((c) => c.map((q) => xy(q[1], q[0])))

/** @type {(a: Point, b: Point) => number} */
export const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])

/** @type {(c: Ligne) => number} */
export const longueur = (c) => c.reduce((s, q, i) => s + (i ? dist(q, c[i - 1]) : 0), 0)

/** @type {(P: Ligne) => Point} */
export const milieu = (P) => [0, 1].map((d) => P.reduce((s, p) => s + p[d], 0) / P.length)

/** Moyenne glissante, qui laisse les deux bouts en place. @type {(P: Ligne, n: number) => Ligne} */
export const lisser = (P, n) =>
  P.map((_, i) => {
    const m = Math.min(n, i, P.length - 1 - i)
    return milieu(P.slice(i - m, i + m + 1))
  })

/** Un point tous les `d` au plus. @type {(c: Ligne, d: number) => Ligne} */
export const pas = (c, d) => {
  const o = [c[0]]
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1]
    const b = c[i]
    const n = Math.max(1, Math.ceil(dist(a, b) / d))
    for (let j = 1; j <= n; j++) o.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n])
  }
  return o
}

/** Le début d'une ligne, sur une longueur `max`. @type {(c: Ligne, max: number) => Ligne} */
export const couper = (c, max) => {
  const o = [c[0]]
  let s = 0
  for (let i = 1; i < c.length; i++) {
    const l = dist(c[i - 1], c[i])
    if (s + l >= max) {
      const u = (max - s) / l
      o.push([0, 1].map((k) => c[i - 1][k] + (c[i][k] - c[i - 1][k]) * u))
      break
    }
    o.push(c[i])
    s += l
  }
  return o
}

/** Recoud bout à bout les lignes qui se touchent (à 2 m près). @type {(L: Ligne[]) => Ligne[]} */
export const coudre = (L) => {
  L = L.map((c) => [...c])
  for (let encore = true; encore;) {
    encore = false
    for (let i = 0; i < L.length && !encore; i++)
      for (let j = 0; j < L.length && !encore; j++)
        if (i !== j)
          for (const c of [L[j], [...L[j]].reverse()])
            if (dist(L[i].at(-1), c[0]) < 0.002) {
              L[i] = [...L[i], ...c.slice(1)]
              L.splice(j, 1)
              encore = true
              break
            }
  }
  return L
}

/** Distance d'un point à un segment. @type {(p: Point, a: Point, b: Point) => number} */
export const versSegment = (p, a, b) => {
  const u = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2 || 1)
  const k = Math.max(0, Math.min(1, t))
  return dist(p, [a[0] + u[0] * k, a[1] + u[1] * k])
}

/** Le point est-il dans le polygone ? @type {(R: Ligne, p: Point) => boolean} */
export const dans = (R, p) => {
  let c = false
  for (let i = 0, j = R.length - 1; i < R.length; j = i++)
    if (
      R[i][1] > p[1] !== R[j][1] > p[1] &&
      p[0] < ((R[j][0] - R[i][0]) * (p[1] - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]
    )
      c = !c
  return c
}

const cote = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])

/** Le segment ab traverse-t-il une des lignes ? @type {(L: Ligne[], a: Point, b: Point) => boolean} */
export const croise = (L, a, b) =>
  L.some((l) =>
    l.some(
      (q, i) =>
        i && cote(a, b, l[i - 1]) * cote(a, b, q) < 0 && cote(l[i - 1], q, a) * cote(l[i - 1], q, b) < 0,
    ),
  )

/** Direction de a vers b, en degrés. @type {(a: Point, b: Point) => number} */
export const cap = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI

/** Ramène un angle entre -180 et 180. @type {(a: number) => number} */
export const tour = (a) => ((a + 540) % 360) - 180

/** Écart entre deux angles, de 0 à 180. @type {(a: number, b: number) => number} */
export const ecart = (a, b) => Math.abs(((((a - b + 540) % 360) + 360) % 360) - 180)
