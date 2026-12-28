// Une carte de balade, dans n'importe quelle boîte, avec ou sans plis. Même recette pour toutes.
import {coudre, croise, dans, dist, lisser, milieu, pas, xy} from './geo.mjs'
import {CARRES, DROME, QUARTIERS_HLM, RAIL, VOIES, aPied, departementale} from './ign.mjs'
import {boucle, pieges, suivie} from './trace.mjs'
import {caler, elastique, plier} from './elastique.mjs'
import {NOIR, ROUGE, chemin, empiler, immeubles, n2, numero, picto, trait, vague} from './dessin.mjs'

/** @typedef {import('./geo.mjs').Point} Point */
/** @typedef {import('./geo.mjs').Ligne} Ligne */
/** @typedef {[number, number, number, number]} Boite x1, y1, x2, y2 */

/**
 * Tout ce qui se calcule une seule fois par balade, quelle que soit la feuille.
 * @param {import('./balades.mjs').Balade} o
 */
export function preparer(o) {
  const B = boucle(o.id)
  const {X} = B
  const acces = QUARTIERS_HLM.filter((q) => o.quartiers?.includes(q.nom))
    .map((quartier) => ({quartier, ...aPied(quartier.p, X)}))
    .filter((a) => a.P && a.km > 0.04 && a.km <= 1.25)

  // les tronçons faits deux fois sont superposés
  const colle = []
  X.forEach((q, i) => {
    let m = 0.014
    let j = -1
    for (let u = i + 25; u < X.length - Math.max(0, 25 - i); u++) {
      const d = dist(q, X[u])
      if (d < m) {
        m = d
        j = u
      }
    }
    if (j > 0) colle.push([i, j])
  })

  const el = o.elastique ?? 1
  const autour = X.map((x) => CARRES.reduce((s, c) => s + (dist(c.c, x) < 0.32 ? c.habitants : 0), 0))
  const max = Math.max(...autour, 1)
  const poids = (i) => 1 - el + el * (0.42 + 1.1 * Math.min(1, autour[i] / max / 0.6))
  return {
    ...o,
    B,
    acces,
    E: elastique(B, acces, {mou: 1 - 0.5 * el, fort: 1.5 * el, poids, colle}),
    pieges: pieges(X),
  }
}

/** La place déjà prise sur la feuille, au demi-millimètre : plus c'est gênant de passer dessus, plus c'est haut. */
function grille(W, H, cadre) {
  const q = 0.5
  const nx = Math.ceil(W / q)
  const ny = Math.ceil(H / q)
  const g = new Float32Array(nx * ny)
  const point = ([x, y], r, v) => {
    for (let i = Math.max(0, Math.floor((x - r) / q)); i <= Math.min(nx - 1, (x + r) / q); i++)
      for (let j = Math.max(0, Math.floor((y - r) / q)); j <= Math.min(ny - 1, (y + r) / q); j++)
        g[j * nx + i] = Math.max(g[j * nx + i], v)
  }
  return {
    point,
    /** @param {Ligne} L */
    ligne(L, r, v = 1) {
      if (L.length) for (const p of pas(L, 0.6)) point(p, r, v)
    },
    /** @param {Boite} b */
    boite([x1, y1, x2, y2], v) {
      for (let x = x1; x <= x2; x += q) for (let y = y1; y <= y2; y += q) point([x, y], 0.1, v)
    },
    /** @param {Boite} b @returns {number} */
    gene([x1, y1, x2, y2]) {
      if (x1 < cadre[0] || y1 < cadre[1] || x2 > cadre[2] || y2 > cadre[3]) return 1e6
      let s = 0
      for (let i = Math.floor(x1 / q); i <= x2 / q; i++)
        for (let j = Math.floor(y1 / q); j <= y2 / q; j++) s += g[j * nx + i] ?? 0
      return s
    },
  }
}

/** @type {(c: Point, rx: number, ry?: number) => Boite} */
const autourDe = (c, rx, ry = rx) => [c[0] - rx, c[1] - ry, c[0] + rx, c[1] + ry]

/** Ne garde qu'une ligne là où plusieurs se suivent à moins de `e` (deux sens d'une route, bras de rivière). */
const unique = (L, e) => {
  const o = []
  for (const c of L.sort((a, z) => z.length - a.length)) {
    const deja = [...o]
    let suite = []
    const finir = () => {
      if (suite.length > 6) o.push(suite)
      suite = []
    }
    for (const q of c) {
      const double =
        deja.some((v) => v.some((w) => dist(w, q) < e)) ||
        suite.some((w, j) => suite.length - j > 25 && dist(w, q) < e * 0.5)
      if (!double) suite.push(q)
      else if (suite.length) {
        suite.push(q)
        finir()
      }
    }
    finir()
  }
  return o
}

/** Raccorde les bouts d'une même ligne, à moins de `e`, de préférence dans le même sens. */
const recoller = (L, e, u) => {
  L = L.map((c) => [...c])
  const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0])
  for (;;) {
    let m
    for (let i = 0; i < L.length; i++)
      for (let j = 0; j < L.length; j++)
        if (i !== j)
          for (const a of [L[i], [...L[i]].reverse()])
            for (const z of [L[j], [...L[j]].reverse()]) {
              const p = a.at(-1)
              const q = z[0]
              const d = dist(p, q)
              if (d > e) continue
              const tourne = angle(a.at(-6) ?? a[0], p) - angle(q, z[5] ?? z.at(-1))
              const k = d + (1 - Math.cos(tourne)) * 8 * u
              if (k < e && (!m || k < m.k)) m = {k, i, j, c: [...a, ...z]}
            }
    if (!m) return L.map((c) => lisser(c, 2))
    L = [...L.filter((_, x) => x !== m.i && x !== m.j), m.c]
  }
}

/** Coupe les lignes là où elles passent à moins de `e` des autres. */
const loinDe = (L, autres, e) =>
  L.flatMap((c) => {
    const o = [[]]
    for (const q of c)
      if (!autres.some((v) => v.some((w) => dist(w, q) < e))) o.at(-1).push(q)
      else if (o.at(-1).length) o.push([])
    return o.filter((x) => x.length > 8)
  })

/** Découpe la balade en morceaux de route et de terre. */
const morceaux = (P, terre) => {
  const o = []
  for (let a = 0, i = 1; i <= terre.length; i++)
    if (i === terre.length || terre[i] !== terre[a]) {
      o.push({terre: terre[a], P: P.slice(a, i + 1)})
      a = i
    }
  return o
}

/** Les rues entières qui relient la balade à elle-même, ou à une départementale : elles aident à se repérer. */
function ruesUtiles(b, departementales, zone) {
  const {X} = b.B
  const versBalade = (p) => Math.min(9, ...X.map((x) => dist(x, p)))
  const D = departementales.flatMap((c) => pas(c, 0.02)).filter(zone)
  const versRoute = (p) => D.reduce((m, q) => Math.min(m, dist(p, q)), 9)
  const rues = []
  const goudron = VOIES.filter((v) => v.nom && /Route à/.test(v.nature))
  for (const nom of new Set(goudron.filter((v) => versBalade(v.c[0]) < 0.5).map((v) => v.nom))) {
    const L = coudre(goudron.filter((v) => v.nom === nom).map((v) => v.c))
    if (/^place/.test(nom) || !L.some((c) => c.some((p) => versBalade(p) < 0.012))) continue
    for (const c of L) {
      const Q = pas(c, 0.01)
      let suite = []
      const finir = () => {
        if (suite.length > 12) {
          const a = Q[Math.max(0, suite[0] - 2)]
          const z = Q[Math.min(Q.length - 1, suite.at(-1) + 2)]
          const [da, dz] = [versBalade(a), versBalade(z)]
          if ((da < 0.03 || versRoute(a) < 0.03) && (dz < 0.03 || versRoute(z) < 0.03))
            rues.push({
              nom,
              c: [a, ...suite.map((i) => Q[i]), z],
              utile: suite.length + (da < 0.03 && dz < 0.03 ? 1e4 : 0),
            })
        }
        suite = []
      }
      Q.forEach((p, k) => (versBalade(p) > 0.013 ? suite.push(k) : finir()))
      finir()
    }
  }
  return rues
    .sort((a, z) => z.utile - a.utile)
    .filter((o, i, L) => L.findIndex((v) => v.nom === o.nom) === i)
    .slice(0, b.rues ?? 2)
}

/** Les rues que la balade suit sur plus de 100 m, la plus longue d'abord. `a` et `z` : rangs sur la balade. */
function ruesSuivies(X) {
  const nommees = VOIES.filter((v) => v.nom)
  const S = []
  X.forEach((_, i) => {
    const nom = suivie(X, i, nommees, 0.02)?.nom ?? ''
    if (S.at(-1)?.nom === nom) S.at(-1).z = i
    else S.push({nom, a: i, z: i})
  })
  const F = []
  for (const g of S.filter((g) => g.nom)) {
    const f = F.findLast((f) => f.nom === g.nom)
    if (f && g.a - f.z < 6) f.z = g.z
    else F.push(g)
  }
  return F.filter((g) => g.z - g.a > 9)
    .sort((a, z) => z.z - z.a - (a.z - a.a))
    .filter((g, i, L) => L.findIndex((v) => v.nom === g.nom) === i)
}

/** Décale la carte pour que les points importants tombent loin des plis. */
function eviterPlis(cles, tout, taille, marge, plis) {
  if (!plis.length) return 0
  const [min, max] = [marge - Math.min(...tout), taille - marge - Math.max(...tout)]
  let m
  for (let s = min - 6; s <= max + 6; s += 0.5) {
    const k = Math.min(6, ...cles.flatMap((q) => plis.map((x) => Math.abs(q + s - x)))) - Math.abs(s) * 0.05
    if (!m || k > m.k) m = {k, s}
  }
  return m?.s ?? 0
}

/**
 * Dessine la balade dans une boîte de W × H mm.
 * @param {ReturnType<typeof preparer>} b
 * @param {object} o
 * @param {number} o.W
 * @param {number} o.H
 * @param {[number, number]} o.marge  autour de la balade : sur les côtés, en haut et en bas
 * @param {{x: number[], y: number[]}} [o.plis] rien d'important dessus
 * @param {number} [o.u]     grosseur des traits et des textes
 * @param {number} [o.bord]  bande blanche tout autour
 * @returns {{svg: string, P: Ligne, oublis: string[]}} `P` : la balade sur la feuille ; `oublis` : ce qui n'a pas tenu
 */
export function carte(b, {W, H, marge, plis = {x: [], y: []}, u = 1, bord = 4}) {
  const {B, E} = b
  const cadre = [bord, bord, W - bord, H - bord]
  const G = grille(W, H, cadre)
  const oublis = []
  let s = ''

  // ---- du terrain à la feuille
  const arrivees = E.acces.map((r) => E.apres[r.at(-1)])
  const poser = caler([...E.apres.slice(0, E.n), ...arrivees], W - 2 * marge[0], H - 2 * marge[1], ...marge)
  const cles = [...b.pieges.map((z) => E.apres[z.i]), ...arrivees].map(poser)
  const tout = [...E.apres.slice(0, E.n), ...arrivees].map(poser)
  const decalage = [W, H].map((taille, d) =>
    eviterPlis(
      cles.map((q) => q[d]),
      tout.map((q) => q[d]),
      taille,
      marge[d],
      d ? plis.y : plis.x,
    ),
  )
  const surFeuille = (q) => poser(q).map((v, d) => v + decalage[d])
  const Z = E.apres.map(surFeuille)
  const P = lisser([...Z.slice(0, E.n), Z[0]], b.doux ?? 1)
  const rangs = [...Array(E.n).keys(), ...E.acces.flatMap((r) => r.slice(1))]
  const plan = plier(
    rangs.map((i) => E.avant[i]),
    rangs.map((i) => E.apres[i]),
  )
  /** @type {(q: Point) => Point} */
  const placer = (q) => surFeuille(plan(q))
  const visible = (q, m = 0) =>
    q[0] > cadre[0] + m && q[0] < cadre[2] - m && q[1] > cadre[1] + m && q[1] < cadre[3] - m
  const limites = [0, 1]
    .map((d) => B.X.map((q) => q[d]))
    .map((v) => [Math.min(...v) - 2.5, Math.max(...v) + 2.5])
  const zone = (q) => limites.every(([min, max], d) => q[d] > min && q[d] < max)
  const placerLignes = (L, n = 3) =>
    L.flatMap((c) => {
      const o = [[]]
      for (const q of pas(c, 0.02)) {
        const v = zone(q) && placer(q)
        if (v && visible(v)) o.at(-1).push(v)
        else if (o.at(-1).length) o.push([])
      }
      return o.filter((x) => x.length > 5).map((x) => lisser(x, n))
    })
  for (const x of plis.x) G.boite([x - 1.2, 0, x + 1.2, H], 6)
  for (const y of plis.y) G.boite([0, y - 1.2, W, y + 1.2], 6)

  // ---- la rivière
  const riviere = recoller(unique(placerLignes(DROME, b.lisse ?? 5), 7 * u), 22 * u, u)
    .sort((a, z) => z.length - a.length)
    .slice(0, 1)
  for (const c of riviere) {
    for (const k of [-0.55, 0.55]) s += trait(vague(c, k * u, 0.4 * u), 0.16 * u)
    G.ligne(c, 1.2 * u, 2)
  }

  // ---- les départementales, prolongées jusqu'à celle d'à côté
  const routes = b.routes.map(([numero, imp]) => {
    const terrain = departementale(numero, imp)
    const L = unique(placerLignes(terrain), 3.6 * u).filter((c) => c.length > 8)
    return {
      nom: numero.replace('D', 'D '),
      terrain,
      L: recoller(L, 14 * u, u).filter((c) => dist(c[0], c.at(-1)) > 14 * u),
    }
  })
  for (const r of routes)
    for (const c of r.L)
      for (const [q, ajouter] of [
        [c[0], 'unshift'],
        [c.at(-1), 'push'],
      ]) {
        if (!visible(q, 5)) continue
        let m = {d: 13 * u}
        for (const w of routes.filter((o) => o !== r).flatMap((o) => o.L.flat())) {
          const d = dist(q, w)
          if (d < m.d) m = {d, w}
        }
        if (m.w && m.d > 0.3) c[ajouter](m.w)
      }
  const lignesRoutes = routes.flatMap((r) => r.L)
  const terrainRoutes = routes.flatMap((r) => r.terrain)

  // ---- la voie ferrée
  const rail = recoller(unique(placerLignes(RAIL, b.lisse ?? 3), 2.5 * u), 8 * u, u)
  const railVisible = loinDe(rail, [...lignesRoutes, P], 1.7 * u)
  for (const c of railVisible) {
    const Q = pas(c, 0.5)
    let traverses = ''
    for (let i = 3; i < Q.length - 3; i += Math.round(8 * u)) {
      const [a, z] = [Q[i - 2], Q[i + 2]]
      const l = dist(a, z) || 1
      const n = [(-(z[1] - a[1]) / l) * 0.75 * u, ((z[0] - a[0]) / l) * 0.75 * u]
      traverses += `M${n2(Q[i][0] - n[0])} ${n2(Q[i][1] - n[1])}L${n2(Q[i][0] + n[0])} ${n2(Q[i][1] + n[1])}`
    }
    s += trait(chemin(c), 2.6 * u, '', '#fff') + trait(chemin(c), 0.2 * u) + trait(traverses, 0.2 * u)
    G.ligne(c, 0.9 * u, 3)
  }

  for (const c of lignesRoutes) s += trait(chemin(c), 1.5 * u, '', '#fff')
  for (const c of lignesRoutes) {
    s += trait(chemin(c), 0.5 * u)
    G.ligne(c, 0.8 * u, 5)
  }
  const rondsPoints = []
  for (const v of VOIES.filter((v) => v.rond && b.routes.some(([n]) => n === v.numero))) {
    const c = milieu(v.c)
    if (!rondsPoints.some((o) => dist(o, c) < 0.06)) rondsPoints.push(c)
  }
  for (const q of rondsPoints.map(placer).filter((q) => visible(q, 2))) {
    s += `<circle cx="${n2(q[0])}" cy="${n2(q[1])}" r="${1.5 * u}" fill="#fff" stroke="${NOIR}" stroke-width="${0.6 * u}"/>`
    G.point(q, 1.8 * u, 2)
  }

  // ---- les rues noires
  const rues = ruesUtiles(b, terrainRoutes, zone).map(({nom, c}) => {
    const L = lisser(c.map(placer), 3)
    const sortie = L.findIndex((q) => !visible(q))
    if (sortie < 0) return {nom, L}
    return {nom, L: sortie > 8 ? L.slice(0, sortie) : L.slice(L.findLastIndex((q) => !visible(q)) + 1)}
  })
  for (const {L} of rues) {
    s += trait(chemin(L), 0.32 * u)
    G.ligne(L, 0.5)
  }

  // ---- le départ des rues qu'on laisse
  const amorce = (L) => {
    const Q = pas(L, 0.3)
    let l = 0
    const i = Q.findIndex((q, i) => i && (l += dist(q, Q[i - 1])) > 5.5 * u)
    return i < 0 ? Q : Q.slice(0, i + 1)
  }
  const laissees = B.croisements
    .flatMap((c) => c.autres)
    .map((o, i) => ({nom: o.voie.nom, L: amorce(E.croisements[i].map((r) => Z[r]))}))
    .filter((o) => !rues.some((g) => g.nom === o.nom))
  for (const {L} of laissees) {
    s += trait(chemin(L), 0.32 * u)
    G.ligne(L, 0.5)
  }

  // ---- la balade
  s += trait(chemin(P), 1.9 * u, '', '#fff')
  for (const {L} of laissees) s += trait(chemin(L.slice(0, 3)), 0.32 * u)
  for (const m of morceaux(P, [...B.terre, B.terre[0]])) {
    const tirets = m.terre ? `stroke-dasharray="${n2(2.6 * u)} ${n2(2.1 * u)}"` : ''
    s += trait(chemin(m.P), +u.toFixed(2), tirets, ROUGE)
  }
  G.ligne(P, 0.9 * u, 4)

  // ---- d'où on l'attrape
  const pointilles = []
  const acces = b.acces
    .map((a, i) => ({...a, Q: E.acces[i].map((r) => Z[r])}))
    .filter((a) => visible(a.Q.at(-1), 3))
  for (const {Q, quartier} of acces) {
    const z = Q.at(-1)
    const l = dist(z, Q[0]) || 1
    if (l < 7 * u) for (const d of [0, 1]) z[d] = Q[0][d] + ((z[d] - Q[0][d]) / l) * 7 * u // trop près : on écarte
    const L = pas(Q, 0.5).filter(
      (q) => dist(q, z) > 2.6 * u && dist(q, Q[0]) > 1.4 * u && !pointilles.some((t) => dist(t, q) < 0.9 * u),
    )
    const suites = [[]]
    for (const q of L) {
      if (suites.at(-1).length && dist(suites.at(-1).at(-1), q) > 2.5) suites.push([])
      suites.at(-1).push(q)
    }
    for (const c of suites.filter((c) => c.length > 4))
      s += trait(chemin(c), 0.5 * u, `stroke-dasharray="0 ${1.45 * u}"`)
    pointilles.push(...pas(Q, 0.5))
    G.ligne(L, 0.6, 4)
    if (!b.aimants?.some((m) => m.point && dist(P[m.point], Q[0]) < 7 * u))
      s += `<circle cx="${n2(Q[0][0])}" cy="${n2(Q[0][1])}" r="${1.1 * u}" fill="#fff" stroke="${NOIR}" stroke-width="${0.4 * u}"/>`
    s += immeubles(quartier, z, 0.055 * u)
    G.point(Q[0], 1.4 * u, 3)
    G.boite(autourDe(z, 2.6 * u), 4)
  }

  // ---- les numéros des loupes, au plus près du carrefour
  b.pieges.forEach((piege, n) => {
    const q = P[piege.i]
    const r = 2.4 * u
    let m
    for (let a = 0; a < 32; a++)
      for (const d of [4, 4.6, 5.4, 6.4, 7.5]) {
        const c = [q[0] + Math.cos((a * Math.PI) / 16) * d * u, q[1] + Math.sin((a * Math.PI) / 16) * d * u]
        const k = G.gene(autourDe(c, r)) + d * 2
        if (!m || k < m.k) m = {k, c}
      }
    s += numero(m.c[0], m.c[1], n + 1, +r.toFixed(2))
    G.boite(autourDe(m.c, r + 0.4), 9)
  })

  // ---- les aimants : du bon côté de la balade, des routes, du rail et de la rivière
  const reperes = [...lignesRoutes, ...railVisible, ...riviere]
  const terrainReperes = [...terrainRoutes, ...RAIL, ...DROME]
  for (const a of b.aimants ?? []) {
    const r = 2.5 * u
    let c = P[a.point]
    if (!a.point) {
      const v = xy(a.lat, a.lon)
      const t = placer(v)
      const i = B.X.reduce((m, x, j) => (dist(x, v) < dist(B.X[m], v) ? j : m), 0)
      const estGare = a.picto === 'gare'
      const dedans = dans(B.X, v)
      const enFace = croise(estGare ? RAIL : terrainReperes, B.X[i], v)
      let m
      for (let x = -12; x <= 12; x += 0.5)
        for (let y = -12; y <= 12; y += 0.5) {
          const d = Math.hypot(x, y)
          if (d > 12) continue
          const c = [t[0] + x, t[1] + y]
          let k = G.gene(autourDe(c, r + 0.5)) * (estGare ? 0.12 : 1) + d * 2
          if (m && k >= m.k) continue
          if (dans(P, c) !== dedans) k += 300
          if (croise(estGare ? rail : reperes, P[i], c) !== enFace) k += 150
          if (!m || k < m.k) m = {k, c}
        }
      if (!m || m.k > 1e5) {
        oublis.push(a.picto)
        continue
      }
      c = m.c
    }
    s += picto(a.picto, c, r)
    G.boite(autourDe(c, r + 0.5), 9)
  }

  // ---- les noms : toujours à l'horizontale, empilés, ferrés à gauche

  /**
   * Cherche la meilleure place autour des ancres, et écrit.
   * @param {string[]} T une entrée par ligne
   * @param {[Point, number?][]} ancres points à nommer, avec un malus
   * @param {object} o
   * @param {number} o.taille   hauteur de la première ligne
   * @param {number} [o.suite]  hauteur des suivantes
   * @param {number} [o.pres]   distance minimale à l'ancre
   * @param {number} [o.loin]   ce que coûte chaque millimètre d'éloignement
   * @param {number} [o.max]    gêne au-delà de laquelle on renonce
   * @param {Ligne} [o.rue]     la ligne nommée : le nom doit être plus près d'elle que du reste de la balade
   */
  const ecrire = (T, ancres, o) => {
    const {couleur = NOIR, graisse = 500, pres = 1.4, loin = 1.2, max = 1e5, rue, style = ''} = o
    const t = o.taille * u
    const t2 = (o.suite ?? o.taille) * u
    const l = Math.max(
      T[0].length * t * (graisse > 600 ? 0.45 : 0.415),
      ...T.slice(1).map((x) => x.length * t2 * 0.415),
    )
    const h = t * 0.8 + (T.length - 1) * t2 * 1.02 + 0.3 * t
    const murs = [P, ...reperes, ...rues.map((r) => r.L)]
    const ailleurs = rue && P.filter((p) => !rue.some((v) => dist(v, p) < 1.5))
    const vers = (L, c) => Math.min(...L.map((p) => dist(p, c)))
    let m
    for (const [q, malus = 0] of ancres) {
      if (!visible(q)) continue
      for (const d of [0, 0.8, 1.8, 3, 4.5, 6.5, 9].map((d) => d + pres))
        for (let a = 0; a < 16; a++) {
          const [x, y] = [Math.cos((a * Math.PI) / 8), Math.sin((a * Math.PI) / 8)]
          const e = 1 / Math.max(Math.abs(x) / (l / 2 + d * u), Math.abs(y) / (h / 2 + d * u))
          const c = [q[0] + x * e, q[1] + y * e]
          let k = malus + d * loin + (Math.abs(x) < 0.3 ? 1 : 0)
          if (m && k >= m.k) continue
          k += G.gene(autourDe(c, l / 2 + 0.7 * u, h / 2 + 0.6 * u)) * 1.5
          if (m && k >= m.k) continue
          const part = Math.min(1, (1.2 * u) / (dist(q, c) || 1))
          const q1 = [0, 1].map((i) => q[i] + (c[i] - q[i]) * part)
          if (croise(murs, q1, c)) k += 90
          if (rue && vers(rue, c) > vers(ailleurs, c)) k += 90
          if (!m || k < m.k) m = {k, c}
        }
    }
    if (!m || m.k > max) return oublis.push(T.join(' '))
    const [x, y] = [m.c[0] - l / 2, m.c[1] - h / 2]
    G.boite([x, y, x + l, y + h], 14)
    const petite = t2 < t
    s += `<text ${style}x="${n2(x)}" font-weight="${graisse}" fill="${couleur}">`
    T.forEach((texte, i) => {
      const base = y + t * 0.8 + i * t2 * 1.02 + (i && petite ? 0.1 * t : 0)
      s += `<tspan x="${n2(x)}" y="${n2(base)}" font-size="${n2(i ? t2 : t)}"${i && petite ? ' font-weight="500"' : ''}>${texte}</tspan>`
    })
    s += '</text>'
  }

  for (const {quartier, km, Q} of acces)
    ecrire([quartier.nom, `à ${Math.max(1, Math.round(km * 15))} min`], [[Q.at(-1)]], {
      taille: 4.1,
      suite: 3.2,
      graisse: 700,
      pres: 3,
      loin: 4,
    })
  for (const l of b.lieux ?? []) {
    const q = l.km ? P[B.km.findIndex((km) => km >= l.km)] : placer(xy(l.lat, l.lon))
    ecrire([l.nom].flat(), [[q]], {taille: 4.2, graisse: 700, couleur: ROUGE, pres: 1.6})
  }
  const auMilieu = (L) => L.map((q, i) => [q, Math.abs(i / L.length - 0.5) * 5])
  const suivies = ruesSuivies(B.X)
  for (const r of suivies.slice(0, 12)) {
    const rue = pas(P.slice(r.a, r.z + 1), 1)
    const style = {taille: 3.3, graisse: 600, couleur: ROUGE, loin: 3}
    ecrire(empiler(r.nom), auMilieu(rue), {...style, max: b.serre ?? 40, rue})
  }
  for (const r of rues.filter((r) => !suivies.some((g) => g.nom === r.nom))) {
    const rue = pas(r.L, 1)
    ecrire(empiler(r.nom), auMilieu(rue), {taille: 3.3, loin: 3, max: 40, rue})
  }

  // ---- les plaques des départementales
  for (const {nom, L} of routes) {
    const l = ((nom.length * 1.9 + 2.2) / 2) * u
    const h = 2.3 * u
    let m
    for (const q of L.flatMap((c) => pas(c, 2))) {
      const k = G.gene(autourDe(q, l + 0.8, h + 0.8)) + (visible(q, 9) ? 0 : 15)
      if (!m || k < m.k) m = {k, q}
    }
    if (!m || m.k >= 800) {
      oublis.push(nom)
      continue
    }
    s += `<g transform="translate(${m.q.map(n2).join(' ')})"><rect x="${n2(-l)}" y="${n2(-h)}" width="${n2(2 * l)}" height="${n2(2 * h)}" rx="${0.9 * u}" fill="#fff" stroke="${NOIR}" stroke-width="${0.35 * u}"/><text y="${n2(1.25 * u)}" text-anchor="middle" font-size="${n2(3.6 * u)}" font-weight="700">${nom}</text></g>`
    G.boite(autourDe(m.q, l, h), 9)
  }
  for (const c of riviere)
    ecrire(
      ['la Drôme'],
      pas(c, 2).map((q) => [q]),
      {taille: 4, max: 90, pres: 2, style: 'font-style="italic" '},
    )

  return {
    svg: `<svg class="carte" viewBox="0 0 ${W} ${H}" role="img" aria-label="Carte de la balade ${b.nom}">${s}</svg>`,
    P,
    oublis,
  }
}
