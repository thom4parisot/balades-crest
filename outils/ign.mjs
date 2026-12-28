// Le fond : rues, rivière, voie ferrée, immeubles. Données de l'IGN et de l'Insee, téléchargées par donnees.mjs
import {readFileSync} from 'node:fs'
import {ORTHOGRAPHE, QUARTIERS} from './balades.mjs'
import {coudre, dans, dist, lignes, milieu} from './geo.mjs'

const lire = (f) => JSON.parse(readFileSync(new URL(`donnees/${f}.json`, import.meta.url), 'utf8')).features

// ---- les noms de rues, écrits comme sur une plaque

const ABREGES = {
  CHE: 'chemin',
  CH: 'chemin',
  AV: 'avenue',
  R: 'rue',
  RUE: 'rue',
  QU: 'quai',
  PL: 'place',
  RTE: 'route',
  ALL: 'allée',
  PROM: 'promenade',
  MTE: 'montée',
  IMP: 'impasse',
  BD: 'boulevard',
  SQ: 'square',
  VC: 'voie',
}
const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'à', 'et', 'en', 'sur'])

/** @type {(n?: string) => string} */
const propre = (n) => {
  if (!n) return ''
  const mots = n
    .trim()
    .replace(/\bd l /gi, "de l'")
    .replace(/\b([dl])['’ ](?=[a-zéèà])/gi, "$1'")
    .split(/\s+/)
  const abrege = ABREGES[mots[0].toUpperCase()]
  if (abrege) mots[0] = abrege
  const voie =
    abrege ||
    Object.values(ABREGES).includes(mots[0].toLowerCase()) ||
    /^(montée|chemin|pont|quai)$/i.test(mots[0])
  const casse = (x) =>
    PETITS.has(x.toLowerCase()) ? x.toLowerCase() : x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()
  const nom = mots
    .map((m, i) =>
      i === 0 && (voie || PETITS.has(m.toLowerCase()))
        ? m.toLowerCase()
        : m
            .split(/(['’-])/)
            .map(casse)
            .join(''),
    )
    .join(' ')
    .replace(/'/g, '’')
  return ORTHOGRAPHE[nom] ?? nom
}

// ---- les voies

/**
 * @typedef {object} Voie
 * @property {string} nom
 * @property {string} numero    D 93, D 538…
 * @property {string} nature    nature IGN
 * @property {number} imp       importance IGN, de 1 (grande route) à 6 (sentier)
 * @property {boolean} terre    chemin ou sentier
 * @property {boolean} roulante route au sens large, même empierrée
 * @property {boolean} rond     rond-point
 * @property {import('./geo.mjs').Ligne} c
 */

/** @type {Voie[]} */
export const VOIES = lire('troncon_de_route').flatMap((o) => {
  const p = o.properties
  return lignes(o.geometry).map((c) => ({
    nom: propre(
      p.nom_voie_ban_gauche ||
        p.nom_voie_ban_droite ||
        p.nom_collaboratif_gauche ||
        p.nom_collaboratif_droite,
    ),
    numero: p.cpx_numero || '',
    nature: p.nature,
    imp: +p.importance,
    terre: /Sentier|Escalier|Chemin|empierr/.test(p.nature),
    roulante: /^(Route|Rond|Bretelle|Type auto)/.test(p.nature),
    rond: /Rond/.test(p.nature),
    c,
  }))
})

const grille = (n) => (p) => `${Math.round(p[0] * n)},${Math.round(p[1] * n)}`

/** Clé d'un nœud du réseau, à un demi-mètre près */
export const cle = grille(2000)

/** Les nœuds du réseau, avec les voies qui en partent. */
const noeuds = (cle) => {
  const N = new Map()
  for (const voie of VOIES)
    for (const c of [voie.c, [...voie.c].reverse()]) {
      const k = cle(c[0])
      if (!N.has(k)) N.set(k, {p: c[0], b: []})
      N.get(k).b.push({voie, c})
    }
  return N
}
export const NOEUDS = noeuds(cle)
export const CARREFOURS = [...noeuds(grille(500)).values()].filter((n) => n.b.length > 2)

/** Une départementale, sans ses bretelles ni ses ronds-points */
export const departementale = (numero, imp = [2, 3, 4]) =>
  coudre(
    VOIES.filter((v) => v.numero === numero && imp.includes(v.imp) && !/Bretelle|Rond/.test(v.nature)).map(
      (v) => v.c,
    ),
  )

export const RAIL = coudre(
  lire('troncon_de_voie_ferree')
    .filter((o) => /principale/.test(o.properties.nature))
    .flatMap((o) => lignes(o.geometry)),
)

/** Les tronçons de la Drôme, recousus dans le sens du courant */
export const DROME = (() => {
  const L = lire('troncon_hydrographique')
    .filter((o) => !/buse/.test(o.properties.nature))
    .filter((o) => /Drôme/.test(o.properties.cpx_toponyme_de_cours_d_eau ?? ''))
    .map((o) => ({
      nom: o.properties.cpx_toponyme_de_cours_d_eau,
      canal: /Canal/.test(o.properties.nature),
      c: lignes(o.geometry)[0],
    }))
  const suite = (a, b) =>
    a !== b && a.nom === b.nom && a.canal === b.canal && dist(a.c.at(-1), b.c[0]) < 0.002
  for (let i = 0; i < L.length; i++)
    for (let j; (j = L.findIndex((b) => suite(L[i], b))) >= 0;) {
      L[i].c = [...L[i].c, ...L[j].c.slice(1)]
      L.splice(j, 1)
      if (j < i) i--
    }
  return L.map((o) => o.c)
})()

// ---- où on habite : les carrés de 200 m de l'Insee, et les immeubles de l'IGN

export const CARRES = lire('carreaux_200m').map((o) => {
  const g = lignes({type: 'Polygon', coordinates: o.geometry.coordinates[0]})[0]
  return {
    g,
    c: [0, 1].map((d) => (g[0][d] + g[2][d]) / 2),
    habitants: +o.properties.ind,
    hlm: +o.properties.log_soc,
  }
})

/** Immeuble = au moins 3 étages et 8 logements */
const IMMEUBLES = lire('batiment')
  .filter((o) => o.properties.nombre_d_etages >= 3 && o.properties.nombre_de_logements >= 8)
  .map((o) => {
    const g = o.geometry
    const c = lignes({
      type: 'Polygon',
      coordinates: g.type === 'Polygon' ? g.coordinates : g.coordinates[0],
    })[0]
    return {c, p: milieu(c), logements: o.properties.nombre_de_logements}
  })

const rueProche = (p) => {
  let m = 9
  let nom = ''
  for (const v of VOIES)
    if (v.nom)
      for (const q of v.c) {
        const d = dist(q, p)
        if (d < m) {
          m = d
          nom = v.nom
        }
      }
  return nom
}

/**
 * Les quartiers populaires : carrés voisins d'au moins 16 logements sociaux.
 * @type {{nom: string, p: import('./geo.mjs').Point, immeubles: {c: import('./geo.mjs').Ligne, p: import('./geo.mjs').Point}[]}[]}
 */
export const QUARTIERS_HLM = (() => {
  const G = []
  for (const c of CARRES.filter((c) => c.hlm >= 16)) {
    const voisins = G.filter((g) => g.some((o) => dist(o.c, c.c) < 0.3))
    for (const g of voisins) G.splice(G.indexOf(g), 1)
    G.push([c, ...voisins.flat()])
  }
  return G.map((g) => {
    const immeubles = IMMEUBLES.filter((b) => g.some((c) => dans(c.g, b.p)))
    const fort = [...g].sort((a, z) => z.hlm - a.hlm)[0]
    const la = immeubles.filter((b) => dans(fort.g, b.p))
    const total = la.reduce((s, b) => s + b.logements, 0)
    const p = la.length ? [0, 1].map((d) => la.reduce((s, b) => s + b.p[d] * b.logements, 0) / total) : fort.c
    const rues = {}
    for (const b of la.length ? la : [{p, logements: 1}]) {
      const n = rueProche(b.p)
      rues[n] = (rues[n] ?? 0) + b.logements
    }
    const rue = Object.entries(rues).sort((a, z) => z[1] - a[1])[0][0]
    return {nom: QUARTIERS[rue] ?? rue, p, immeubles, hlm: Math.round(g.reduce((s, c) => s + c.hlm, 0))}
  }).sort((a, z) => z.hlm - a.hlm)
})()

// ---- à pied, par les vraies rues

const auMetre = grille(1000)
const POINTS = new Map()
const VOISINS = new Map()
for (const v of VOIES)
  for (let i = 1; i < v.c.length; i++) {
    const [a, z] = [v.c[i - 1], v.c[i]]
    const [ka, kz] = [auMetre(a), auMetre(z)]
    const l = dist(a, z)
    const effort = l * (v.imp <= 3 ? 1.6 : 1) // on évite les grandes routes
    for (const [k, p, vers] of [
      [ka, a, kz],
      [kz, z, ka],
    ]) {
      POINTS.set(k, p)
      if (!VOISINS.has(k)) VOISINS.set(k, [])
      VOISINS.get(k).push([vers, l, effort])
    }
  }

/**
 * Le chemin le plus court entre un lieu et la balade.
 * @param {import('./geo.mjs').Point} p
 * @param {import('./geo.mjs').Ligne} X la balade
 * @returns {{i: number, P: import('./geo.mjs').Ligne, km: number} | null} `P` part de la balade, au point `i`
 */
export function aPied(p, X, max = 1.6) {
  let depart
  let m = 9
  for (const [k, q] of POINTS) {
    const d = dist(q, p)
    if (d < m) {
      m = d
      depart = k
    }
  }
  const C = new Map([[depart, [0, 0, null]]])
  const file = [[0, depart]]
  const vus = new Set()
  while (file.length) {
    let premier = 0
    for (let i = 1; i < file.length; i++) if (file[i][0] < file[premier][0]) premier = i
    const [effort, k] = file.splice(premier, 1)[0]
    if (vus.has(k)) continue
    vus.add(k)
    if (effort > max) return null
    const q = POINTS.get(k)
    let i = -1
    let dm = 0.013
    X.forEach((x, j) => {
      const d = dist(x, q)
      if (d < dm) {
        dm = d
        i = j
      }
    })
    if (i >= 0) {
      const P = [X[i]]
      for (let u = k; u; u = C.get(u)[2]) P.push(POINTS.get(u))
      return {i, P, km: C.get(k)[1] + m}
    }
    for (const [v, l, w] of VOISINS.get(k) ?? []) {
      const n = effort + w
      if (!C.has(v) || n < C.get(v)[0]) {
        C.set(v, [n, C.get(k)[1] + l, k])
        file.push([n, v])
      }
    }
  }
  return null
}
