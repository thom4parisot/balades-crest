// Une loupe : le vrai plan du carrefour, la balade en rouge, ce qu'on laisse en noir
import {couper, dist, longueur, pas, versSegment} from './geo.mjs'
import {VOIES} from './ign.mjs'
import {NOIR, ROUGE, chemin, n2, numero} from './dessin.mjs'

const bouts = (v) => [v.c[0], v.c.at(-1)]
const touche = (p, q) => dist(p, q) < 0.002

/**
 * @param {import('./geo.mjs').Ligne} X la balade
 * @param {ReturnType<typeof import('./trace.mjs').pieges>[number]} piege
 * @param {number} n son numéro
 */
export function loupe(X, {c: centre, rayon, noeuds: carrefours}, n) {
  const r = 13.2
  const f = (p) => [0, 1].map((d) => 14 + ((p[d] - centre[d]) * r) / rayon)
  const loin = (p) => Math.min(...X.slice(1).map((q, i) => (dist(q, p) < 0.06 ? versSegment(p, X[i], q) : 9)))
  const trace = pas(X, 0.003)

  // les voies que la balade suit, et les autres
  const rouges = []
  const noires = []
  for (const v of VOIES) {
    if (/Escalier/.test(v.nature)) continue
    const Q = pas(v.c, 0.004)
    if (!Q.some((p) => dist(p, centre) < rayon * 1.15)) continue
    const dedans = Q.filter((p) => dist(p, centre) < rayon * 1.4)
    ;(dedans.every((p) => loin(p) < 0.011) ? rouges : noires).push(v)
  }
  // un petit bout rouge qui ne mène nulle part n'est pas la balade (sauf si elle passe hors des voies de l'IGN)
  const suivies = () => rouges.flatMap((v) => pas(v.c, 0.003))
  const avant = suivies()
  const horsVoie = trace.some((p) => dist(p, centre) < rayon && !avant.some((q) => dist(p, q) < 0.012))
  const pendante = (v) =>
    longueur(v.c) < 0.02 &&
    bouts(v).some((p) => !rouges.some((w) => w !== v && bouts(w).some((q) => touche(p, q))))
  if (!horsVoie)
    for (let v; (v = rouges.find(pendante));) {
      rouges.splice(rouges.indexOf(v), 1)
      noires.push(v)
    }

  // les voies noires qui partent de la balade, prolongées tout droit jusqu'au bord
  const noeuds = [...rouges.flatMap(bouts), ...carrefours].filter((p) => dist(p, centre) < rayon * 1.1)
  const gardees = new Set()
  const cap = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0])
  const depuis = (v, p) => (touche(v.c[0], p) ? v.c : [...v.c].reverse())
  for (const p0 of noeuds)
    for (const v0 of noires) {
      if (!bouts(v0).some((p) => touche(p, p0))) continue
      let v = v0
      let p = p0
      while (v && !gardees.has(v)) {
        gardees.add(v)
        const c = depuis(v, p)
        const fin = c.at(-1)
        const h = cap(c.at(-2), fin)
        if (noeuds.some((q) => touche(q, fin)) || dist(fin, centre) > rayon * 1.2) break
        const suite = noires
          .filter((w) => w !== v && bouts(w).some((q) => touche(q, fin)))
          .map((w) => {
            const d = depuis(w, fin)
            return {w, droit: Math.cos(cap(d[0], d[1]) - h)}
          })
          .sort((a, b) => b.droit - a.droit)[0]
        p = fin
        v = suite?.droit > 0.5 ? suite.w : null
      }
    }

  // là où la balade passe hors des voies, on dessine la trace, raccordée au reste
  const apres = suivies()
  const hors = [[]]
  for (const p of trace)
    if (dist(p, centre) < rayon * 1.4 && !apres.some((q) => dist(p, q) < 0.012)) hors.at(-1).push(p)
    else if (hors.at(-1).length) hors.push([])
  const raccords = hors
    .filter((h) => h.length > 3)
    .map((h) => {
      const proche = (p) => apres.reduce((b, q) => (dist(q, p) < dist(b, p) ? q : b), [99, 99])
      const [a, z] = [proche(h[0]), proche(h.at(-1))]
      return [...(dist(a, h[0]) < 0.02 ? [a] : []), ...h, ...(dist(z, h.at(-1)) < 0.02 ? [z] : [])]
    })

  const versDehors = (c) => (dist(c[0], centre) < dist(c.at(-1), centre) ? c : [...c].reverse())
  const zoom = 0.055 / rayon ** 0.5 / 0.055 ** 0.5
  const tracer = (c, epaisseur, couleur, tirets) =>
    `<path d="${chemin(couper(versDehors(c), rayon * 3).map(f))}" fill="none" stroke="${couleur}" stroke-width="${n2(epaisseur * zoom)}"${tirets ? ` stroke-dasharray="${tirets}"` : ''}/>`
  const dessin = [
    ...[...gardees].map((v) => tracer(v.c, 1.1, NOIR, v.terre && '1.2 2')),
    ...[...rouges.map((v) => v.c), ...raccords].map((c) => tracer(c, 4.2, '#fff')),
    ...raccords.map((c) => tracer(c, 2.5, ROUGE)),
    ...rouges.map((v) => tracer(v.c, 2.5, ROUGE, v.terre && '3 4.1')),
  ].join('')
  return `<svg class="loupe" viewBox="0 0 28 28" role="img" aria-label="Loupe ${n}"><clipPath id="loupe-${n}"><circle cx="14" cy="14" r="${r}"/></clipPath><g clip-path="url(#loupe-${n})">${dessin}</g><circle cx="14" cy="14" r="${r}" fill="none" stroke="${NOIR}" stroke-width=".55"/>${numero(4, 4, n, 3)}</svg>`
}
