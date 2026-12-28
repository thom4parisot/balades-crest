// Les briques du dessin : traits, pictos, numéros, immeubles, vagues, noms coupés en lignes
import {dist, pas} from './geo.mjs'

export const ROUGE = '#e8442e'
export const NOIR = '#111'

/** Deux décimales suffisent */
export const n2 = (x) => (+x).toFixed(2)

export const chemin = (P) => 'M' + P.map((p) => p.map(n2).join(' ')).join('L')

export const trait = (d, epaisseur, plus = '', couleur = NOIR) =>
  `<path d="${d}" fill="none" stroke="${couleur}" stroke-width="${epaisseur}" ${plus}/>`

const PICTOS = {
  gare: '<rect x="2.6" y="1.7" width="4.8" height="5.4" rx="1.1" fill="#fff"/><rect x="3.4" y="2.6" width="3.2" height="1.9" fill="#111"/><circle cx="3.8" cy="5.8" r=".45" fill="#111"/><circle cx="6.2" cy="5.8" r=".45" fill="#111"/><path d="M3.3 7.4L2.5 8.6M6.7 7.4L7.5 8.6" stroke="#fff" stroke-width=".7"/>',
  pousse:
    '<path d="M5 8.6V4.6" stroke="#fff" stroke-width=".9"/><path d="M5 5.6C2.6 5.7 1.7 4.3 1.6 2.6C3.8 2.5 5 3.6 5 5.6Z" fill="#fff"/><path d="M5 4.8C5 2.8 6.3 1.6 8.4 1.6C8.4 3.7 7.2 4.9 5 4.8Z" fill="#fff"/>',
  monument:
    '<path d="M1.7 1.5H3.4V2.9H4.15V1.5H5.85V2.9H6.6V1.5H8.3V4.6H7.4V8.6H6V7A1 1 0 0 0 4 7V8.6H2.6V4.6H1.7Z" fill="#fff"/>',
  croix: '<path d="M5 1.7V8.4M2.9 3.9H7.1" stroke="#fff" stroke-width="1.3"/>',
  mairie:
    '<path d="M1.7 4L5 1.7L8.3 4Z" fill="#fff"/><path d="M2.8 4.7V7.2M5 4.7V7.2M7.2 4.7V7.2" stroke="#fff" stroke-width=".9"/><path d="M1.7 7.9H8.3" stroke="#fff" stroke-width=".8"/>',
}

export const picto = (nom, c, r) =>
  `<g transform="translate(${n2(c[0] - r)} ${n2(c[1] - r)}) scale(${n2(r / 5)})"><rect x="-1" y="-1" width="12" height="12" rx="2.6" fill="#fff"/><rect width="10" height="10" rx="1.8" fill="${NOIR}"/>${PICTOS[nom]}</g>`

/** Pastille numérotée d'une loupe */
export const numero = (x, y, n, r) =>
  `<circle cx="${n2(x)}" cy="${n2(y)}" r="${n2(r * 1.26)}" fill="#fff"/><circle cx="${n2(x)}" cy="${n2(y)}" r="${r}" fill="${NOIR}"/><text x="${n2(x)}" y="${n2(y + r * 0.49)}" font-size="${n2(r * 1.45)}" font-weight="800" fill="#fff" text-anchor="middle">${n}</text>`

/** Les trois immeubles les plus au cœur du quartier, à leur vraie forme */
export const immeubles = (quartier, q, k) => {
  const L = quartier.immeubles
    .filter((b) => dist(b.p, quartier.p) < 0.1)
    .sort((a, z) => dist(a.p, quartier.p) - dist(z.p, quartier.p))
    .slice(0, 3)
  if (!L.length) return `<circle cx="${n2(q[0])}" cy="${n2(q[1])}" r="1" fill="${NOIR}"/>`
  const place = (p) => [0, 1].map((d) => q[d] + (p[d] - quartier.p[d]) * k * 1000)
  return L.map((b) => `<path d="${chemin(b.c.map(place))}Z" fill="${NOIR}"/>`).join('')
}

/** Une ligne d'eau, à `ecart` de l'axe */
export const vague = (P, ecart, hauteur, longueur = 2.9) => {
  const Q = pas(P, 0.35)
  let L = 0
  return chemin(
    Q.map((p, i) => {
      if (i) L += dist(Q[i - 1], p)
      const a = Q[Math.max(0, i - 4)]
      const z = Q[Math.min(Q.length - 1, i + 4)]
      const l = dist(a, z) || 1
      const v = Math.sin((L / longueur) * Math.PI * 2) * hauteur + ecart
      return [p[0] - ((z[1] - a[1]) / l) * v, p[1] + ((z[0] - a[0]) / l) * v]
    }),
  )
}

/** « avenue des Arbres Écrits » → avenue des / Arbres / Écrits */
export const empiler = (nom) => {
  const m = nom.match(
    /^((?:rue|chemin|avenue|route|montée|allée|quai|place|boulevard|promenade|impasse|voie|pont)(?: (?:de la|des|du|de|d’))?) (.+)$/i,
  )
  if (!m) return nom.length > 9 ? nom.split(' ') : [nom]
  const mots = m[2].split(/(?<=-)|\s/)
  if (m[2].length <= 12 || mots.length < 2) return [m[1], m[2]]
  const joindre = (x) => x.reduce((o, v) => o + (o && !o.endsWith('-') ? ' ' : '') + v, '')
  const coupes = mots.slice(1).map((_, i) => [joindre(mots.slice(0, i + 1)), joindre(mots.slice(i + 1))])
  const large = (L) => Math.max(...L.map((l) => l.length))
  return [m[1], ...coupes.reduce((b, L) => (large(L) < large(b) ? L : b))]
}
