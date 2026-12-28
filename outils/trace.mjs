// La balade, lue dans le GPX : la boucle, le sol, les croisements, et les endroits où on peut se perdre
import {readFileSync} from 'node:fs'
import {cap, couper, dist, ecart, longueur, milieu, pas, tour, versSegment, xy} from './geo.mjs'
import {CARREFOURS, NOEUDS, VOIES, cle} from './ign.mjs'

/** Un point tous les 10 m. @returns {{X: import('./geo.mjs').Ligne, km: number[]}} */
function lire(id) {
  const gpx = readFileSync(new URL(`traces/${id}.gpx`, import.meta.url), 'utf8')
  const p = [...gpx.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)"/g)].map((m) => xy(+m[1], +m[2]))
  const X = p.flatMap((q, i) => {
    if (!i) return []
    const a = p[i - 1]
    const n = Math.max(1, Math.round(dist(a, q) / 0.01))
    return Array.from({length: n}, (_, j) => [0, 1].map((c) => a[c] + ((q[c] - a[c]) * j) / n))
  })
  X.push(p.at(-1))
  let s = 0
  return {X, km: X.map((q, i) => (s += i ? dist(X[i - 1], q) : 0))}
}

/** Les croisements où on hésite, dans ce sens de marche. */
function hesitations(X) {
  const pt = (i) => X[Math.max(0, Math.min(X.length - 1, i))]
  const pres = (p, a, z) => Math.min(9, ...X.slice(Math.max(0, a), z + 1).map((q) => dist(q, p)))
  const passages = []
  for (const n of CARREFOURS) {
    const d = X.map((q) => dist(q, n.p))
    for (let i = 3; i < X.length - 3; i++)
      if (
        d[i] < 0.016 &&
        d[i] === Math.min(...d.slice(Math.max(0, i - 8), i + 9)) &&
        !passages.some((o) => o.n === n && Math.abs(o.i - i) < 9)
      )
        passages.push({n, i})
  }
  passages.sort((a, z) => a.i - z.i)
  const groupes = []
  for (const o of passages) {
    const g = groupes.at(-1)
    if (g && o.i - g.at(-1).i <= 3) g.push(o)
    else groupes.push([o])
  }
  return groupes
    .map((g) => {
      const a = g[0].i
      const z = g.at(-1).i
      const entree = cap(pt(a - 4), pt(a))
      const virage = tour(cap(pt(z), pt(z + 4)) - entree)
      const autres = []
      let avant
      let apres
      for (const o of g)
        for (const {voie, c} of o.n.b) {
          const q = couper(c, 0.03).at(-1)
          if (pres(q, a - 12, z + 12) < 0.012) {
            if (pres(q, a - 12, a - 1) < pres(q, z + 1, z + 12)) avant ??= voie
            else apres ??= voie
          } else if (voie.nature !== 'Rond-point' && !g.some((w) => w !== o && dist(w.n.p, c.at(-1)) < 0.003))
            autres.push({voie, c, a: tour(cap(c[0], q) - entree)})
        }
      return {i: Math.round((a + z) / 2), virage, autres, avant, apres}
    })
    .filter((c) => c.autres.length && hesite(c))
}

/** Virage marqué, voie plus droite ou plus grande que la nôtre, changement de sol : ça s'additionne. */
function hesite({virage, autres, avant, apres}) {
  const route = (v) => v && !v.terre
  if (route(avant) && route(apres) && avant.nom === apres.nom && autres.every((x) => x.voie.terre))
    return false
  const angle = Math.abs(virage)
  const devant = autres.filter((x) => Math.abs(x.a) < 50)
  const plusGrande = (x) => apres && x.voie.imp < apres.imp
  const sorte = (v) => (v.terre ? (/Sentier|Escalier/.test(v.nature) ? 'sentier' : 'chemin') : 'route')
  let h = 0
  if (angle > 35) h += 3
  if (autres.some((x) => Math.abs(x.a) < angle - 8)) h += 2
  if (devant.length) h++
  if (devant.some(plusGrande)) h++
  if (avant && apres && sorte(avant) !== sorte(apres)) h++
  if (autres.some(plusGrande)) h++
  if (angle > 12 && angle <= 35 && devant.some((x) => x.a * virage < 0)) h++
  return h >= 3
}

/** Terre (true) ou route (false), en chaque point. */
function sol(X) {
  const proches = VOIES.filter((r) => r.c.some((p) => X.some((q, i) => i % 5 === 0 && dist(q, p) < 0.25)))
  const S = X.map((q, i) => suivie(X, i, proches, 0.03)?.terre ?? null)
  for (let i = 0; i < S.length; i++) S[i] ??= S[i - 1] ?? S.find((s) => s !== null)
  for (let k = 0; k < 2; k++)
    for (let a = 0, i = 1; i <= S.length; i++)
      if (i === S.length || S[i] !== S[a]) {
        if (a && i < S.length && i - a < 7) S.fill(S[a - 1], a, i)
        a = i
      }
  return S
}

/** La voie suivie au point i : la plus proche, et dans la bonne direction. */
export function suivie(X, i, voies, max) {
  const q = X[i]
  const dir = cap(X[Math.max(0, i - 2)], X[Math.min(X.length - 1, i + 2)])
  let m = max
  let v = null
  for (const r of voies)
    for (let j = 1; j < r.c.length; j++) {
      const [a, z] = [r.c[j - 1], r.c[j]]
      if (Math.min(dist(a, q), dist(z, q)) > 0.25) continue
      let e = Math.abs(cap(a, z) - dir) % 180
      e = Math.min(e, 180 - e)
      const k = versSegment(q, a, z) + ((e * Math.PI) / 180) * 0.012
      if (k < m) {
        m = k
        v = r
      }
    }
  return v
}

/**
 * La boucle, sans le trajet pour venir et repartir.
 * @returns {{X: import('./geo.mjs').Ligne, km: number[], terre: boolean[],
 *   croisements: {i: number, autres: {voie: import('./ign.mjs').Voie, c: import('./geo.mjs').Ligne}[]}[]}}
 */
export function boucle(id) {
  const T = lire(id)
  const n = T.X.length
  let a = 0
  let z = n - 1
  let mieux = 0
  for (let i = 0; i < n * 0.2; i++)
    for (let j = Math.floor(n * 0.8); j < n; j++)
      if (i + n - j > mieux && dist(T.X[i], T.X[j]) < 0.014) {
        mieux = i + n - j
        a = i
        z = j
      }
  const X = T.X.slice(a, z + 1)
  const m = X.length
  const W = 15 // on déborde un peu, pour voir les croisements à la jointure
  const XX = [...X.slice(-W), ...X, ...X.slice(0, W)]
  const croisements = [
    ...hesitations(XX).map((c) => ({...c, i: c.i - W})),
    ...hesitations([...XX].reverse()).map((c) => ({...c, i: m + W - 1 - c.i})),
  ]
    .filter((c) => c.i >= 0 && c.i < m)
    .sort((p, q) => p.i - q.i)
    .reduce((o, c) => {
      const p = o.at(-1)
      if (p && c.i - p.i < 4) {
        for (const x of c.autres) if (!p.autres.some((y) => y.voie === x.voie)) p.autres.push(x)
      } else o.push({...c, autres: [...c.autres]})
      return o
    }, [])
  for (const c of croisements) {
    const g = []
    const ici = X.slice(Math.max(0, c.i - 9), c.i + 10)
    for (const x of [...c.autres].sort((p, q) => p.voie.imp - q.voie.imp || (p.voie.terre ? 1 : -1))) {
      const q = couper(x.c, 0.035).at(-1)
      const t = cap(x.c[0], q)
      if (
        g.length < 4 &&
        !g.some((y) => Math.abs(tour(y.t - t)) < 38) &&
        ici.every((v) => dist(v, q) > 0.011)
      )
        g.push({...x, t})
    }
    c.autres = g
  }
  return {X, km: T.km.slice(a, z + 1), terre: sol(X), croisements}
}

// ---- où peut-on se perdre ?

/** Une branche, prolongée tant qu'il n'y a pas de choix */
const prolonger = (b, l) => {
  const c = [...b.c]
  const vues = new Set([b.voie])
  while (longueur(c) < l) {
    const n = NOEUDS.get(cle(c.at(-1)))
    if (n?.b.length !== 2) break
    const x = n.b.find((x) => !vues.has(x.voie))
    if (!x) break
    vues.add(x.voie)
    c.push(...x.c.slice(1))
  }
  return couper(c, l)
}

/** Tous les carrefours de la balade : par où on arrive, par où on repart, ce qu'on laisse. */
function carrefours(X) {
  const m = X.length
  const L = []
  const bout = (P) => couper(P, 0.022).at(-1)
  for (const n of NOEUDS.values()) {
    if (n.b.length < 3) continue
    const passages = []
    X.forEach((x, i) => {
      const d = dist(x, n.p)
      if (d >= 0.013) return
      const g = passages.at(-1)
      if (!g || i - g.i >= 6) passages.push({i, d})
      else if (d < g.d) Object.assign(g, {i, d})
    })
    for (const {i} of passages) {
      const br = n.b.map((b) => ({voie: b.voie, P: prolonger(b, 0.035)}))
      const loin = (P, a, z) => {
        const F = pas(
          Array.from({length: z - a + 1}, (_, j) => X[(i + a + j + m) % m]),
          0.002,
        )
        return Math.max(...pas(couper(P, 0.028), 0.004).map((q) => Math.min(...F.map((f) => dist(f, q)))))
      }
      const avant = br.map((b) => loin(b.P, -5, 0))
      const apres = br.map((b) => loin(b.P, 0, 5))
      let e
      for (let x = 0; x < br.length; x++)
        for (let y = 0; y < br.length; y++)
          if (x !== y && (!e || avant[x] + apres[y] < e.k)) e = {k: avant[x] + apres[y], x, y}
      const arrivee = cap(bout(br[e.x].P), n.p)
      const angle = (b) => Math.round(tour(cap(n.p, bout(b.P)) - arrivee))
      L.push({
        i,
        p: n.p,
        k: e.k,
        virage: angle(br[e.y]),
        de: br[e.x].voie,
        vers: br[e.y].voie,
        autres: br.filter((_, j) => j !== e.x && j !== e.y).map((b) => ({voie: b.voie, a: angle(b)})),
      })
    }
  }
  return L.sort((a, z) => a.i - z.i)
}

/** On suit la mauvaise voie, toujours au plus droit, pendant 400 m. */
const errer = (voie, p) => {
  const c0 = [voie.c, [...voie.c].reverse()].find((c) => dist(c[0], p) < 0.002)
  if (!c0) return []
  const c = [...c0]
  const vues = new Set([voie])
  while (longueur(c) < 0.4) {
    const z = c.at(-1)
    const h = cap(c.at(-2), z)
    const n = (NOEUDS.get(cle(z))?.b ?? [])
      .filter((x) => !vues.has(x.voie))
      .map((x) => ({x, e: ecart(cap(z, couper(x.c, 0.02).at(-1)), h)}))
      .sort((a, b) => a.e - b.e)[0]
    if (!n) break
    vues.add(n.x.voie)
    c.push(...n.x.c.slice(1))
  }
  return couper(c, 0.4)
}

/**
 * Les endroits à montrer en loupe : la mauvaise voie semble plus naturelle que la bonne (`doute`),
 * et au bout de 400 m on est loin de la balade (`perte`, en mètres). Dans un sens ou dans l'autre.
 * @returns {{i: number, c: import('./geo.mjs').Point, rayon: number, noeuds: import('./geo.mjs').Point[]}[]}
 */
export function pieges(X, doute = 60, perte = 100) {
  const loin = (p) => Math.min(...X.slice(1).map((q, i) => versSegment(p, X[i], q)))
  const Z = []
  for (const c of carrefours(X)) {
    if (c.k > 0.03) continue
    const perdu = [
      [180, c.virage, c.de, c.vers],
      [c.virage, 180, c.vers, c.de],
    ].some(([entre, sort, vient, va]) =>
      c.autres.some(({voie, a}) => {
        const devie = (a) => 180 - ecart(a, entre)
        let s = devie(sort) - devie(a)
        if (voie.nom && voie.nom === vient.nom && va.nom !== vient.nom) s += 25
        if (va.nom && va.nom === vient.nom && voie.nom !== vient.nom) s -= 25
        if (vient.roulante !== voie.roulante && vient.roulante === va.roulante) s -= 20
        if (vient.roulante === voie.roulante && vient.roulante !== va.roulante) s += 20
        if (Math.round(s) < doute) return false
        const P = errer(voie, c.p)
        return P.length > 0 && Math.round(loin(P.at(-1)) * 1000) >= perte
      }),
    )
    if (!perdu) continue
    const z = Z.find((z) => z.some((q) => dist(q.p, c.p) < 0.045))
    z ? z.push(c) : Z.push([c])
  }
  return Z.map((C) => {
    const c = milieu(C.map((o) => o.p))
    return {
      i: Math.min(...C.map((o) => o.i)),
      c,
      rayon: Math.max(0.055, ...C.map((o) => dist(o.p, c) + 0.035)),
      noeuds: C.map((o) => o.p),
    }
  }).sort((a, b) => a.i - b.i)
}
