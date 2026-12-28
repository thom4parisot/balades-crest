// L'élastique : chaque bout de chemin est un ressort, qui garde sa direction et change de longueur
import {couper, dist, lisser, milieu, pas} from './geo.mjs'

/**
 * Étire la balade là où il se passe quelque chose, et la raccourcit ailleurs.
 * @param {ReturnType<typeof import('./trace.mjs').boucle>} B
 * @param {{i: number, P: import('./geo.mjs').Ligne}[]} acces chemins qui mènent à la balade
 * @param {object} o
 * @param {number} o.mou   longueur d'un bout où il ne se passe rien
 * @param {number} o.fort  longueur ajoutée autour d'un croisement
 * @param {(i: number) => number} o.poids
 * @param {[number, number][]} o.colle points de la balade à superposer (tronçons faits deux fois)
 * @returns {{avant: import('./geo.mjs').Ligne, apres: import('./geo.mjs').Ligne, n: number, croisements: number[][], acces: number[][]}}
 *   tous les points avant et après ; les `n` premiers sont ceux de la balade, les listes donnent les rangs des autres
 */
export function elastique(B, acces, {mou, fort, poids, colle}) {
  const X = lisser(B.X, 2)
  const P = [...X]
  const nb = X.length
  const A = []
  const pres = (i, c) => Math.exp(-((((i - c.i) * 0.01) / 0.045) ** 2))
  const g = (i) => poids(i) * (mou + fort * Math.max(0, ...B.croisements.map((c) => pres(i, c))))
  for (let i = 1; i < nb; i++) A.push([i - 1, i, (g(i - 1) + g(i)) / 2])
  A.push([nb - 1, 0, 1])
  for (const [i, j] of colle) A.push([i, j, 1])
  const accrocher = (Q, i, force) => {
    const rangs = [i]
    let L = 0
    for (let j = 1; j < Q.length; j++) {
      L += dist(Q[j - 1], Q[j])
      P.push([X[i][0] + Q[j][0] - Q[0][0], X[i][1] + Q[j][1] - Q[0][1]])
      A.push([rangs.at(-1), P.length - 1, force(L)])
      rangs.push(P.length - 1)
    }
    return rangs
  }
  const croisements = B.croisements.flatMap((c) =>
    c.autres.map((o) => accrocher(couper(o.c, 0.05), c.i, () => mou + fort)),
  )
  const chemins = acces.map((a) =>
    accrocher(pas(a.P, 0.02), a.i, (L) => mou + Math.max(0, g(a.i) - mou) * Math.exp(-L / 0.03)),
  )
  // moindres carrés, par gradient conjugué
  const n = P.length
  const V = Array.from({length: n}, () => [])
  const w = A.map(([i, j, f]) => 1 / (0.004 + dist(P[i], P[j]) * (f < 0.8 ? 3 : 1)))
  A.forEach(([i, j], k) => {
    V[i].push([j, w[k]])
    V[j].push([i, w[k]])
  })
  const mul = (v) => v.map((x, i) => V[i].reduce((s, [j, q]) => s + q * (x - v[j]), 0) + (i ? 0 : x))
  const [x, y] = [0, 1].map((d) => {
    const r = new Array(n).fill(0)
    A.forEach(([i, j, f], k) => {
      const t = (P[j][d] - P[i][d]) * f * w[k]
      r[j] += t
      r[i] -= t
    })
    const x = new Array(n).fill(0)
    let p = [...r]
    let rr = r.reduce((s, v) => s + v * v, 0)
    for (let it = 0; it < 4 * n && rr > 1e-16; it++) {
      const q = mul(p)
      const al = rr / p.reduce((s, v, i) => s + v * q[i], 0)
      let r2 = 0
      for (let i = 0; i < n; i++) {
        x[i] += al * p[i]
        r[i] -= al * q[i]
        r2 += r[i] * r[i]
      }
      p = p.map((v, i) => r[i] + (r2 / rr) * v)
      rr = r2
    }
    return x
  })
  return {avant: P, apres: x.map((v, i) => [v, y[i]]), n: nb, croisements, acces: chemins}
}

/** Plie le reste du plan comme la balade : une mise à l'échelle générale, puis chaque point suit ses voisins. */
export function plier(X, Z) {
  const cx = milieu(X)
  const cz = milieu(Z)
  let a = 0
  let b = 0
  let q = 0
  X.forEach((p, i) => {
    const [x, y] = [p[0] - cx[0], p[1] - cx[1]]
    const [u, v] = [Z[i][0] - cz[0], Z[i][1] - cz[1]]
    a += x * u + y * v
    b += x * v - y * u
    q += x * x + y * y
  })
  a /= q
  b /= q
  const echelle = (p) => {
    const [x, y] = [p[0] - cx[0], p[1] - cx[1]]
    return [cz[0] + a * x - b * y, cz[1] + b * x + a * y]
  }
  const reste = X.map((p, i) => {
    const l = echelle(p)
    return [Z[i][0] - l[0], Z[i][1] - l[1]]
  })
  return (p) => {
    let s = 0
    let u = 0
    let v = 0
    for (let i = 0; i < X.length; i += 2) {
      const d = (p[0] - X[i][0]) ** 2 + (p[1] - X[i][1]) ** 2
      const w = 1 / (d * d + 2e-7)
      s += w
      u += w * reste[i][0]
      v += w * reste[i][1]
    }
    const l = echelle(p)
    return [l[0] + u / s, l[1] + v / s]
  }
}

/** Centre des lignes dans une boîte, à la bonne échelle. */
export function caler(P, w, h, x0, y0) {
  const a = [0, 1].map((d) => Math.min(...P.map((p) => p[d])))
  const z = [0, 1].map((d) => Math.max(...P.map((p) => p[d])))
  const k = Math.min(w / (z[0] - a[0]), h / (z[1] - a[1]))
  return (p) => [x0 + w / 2 + (p[0] - (a[0] + z[0]) / 2) * k, y0 + h / 2 + (p[1] - (a[1] + z[1]) / 2) * k]
}
