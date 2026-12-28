// node outils/cartes.mjs [balade…]   → assets/cartes/*.svg
import {existsSync, mkdirSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {BALADES} from './balades.mjs'

if (!existsSync(new URL('donnees/', import.meta.url))) {
  console.error('Il manque les données de l’IGN. À faire une fois : node outils/donnees.mjs')
  process.exit(1)
}
const {carte, preparer} = await import('./carte.mjs')
const {loupe} = await import('./loupe.mjs')
const {ROUGE, chemin} = await import('./dessin.mjs')

const DOSSIER = new URL('../assets/cartes/', import.meta.url)

// La feuille : A4 en largeur, pliée tous les 59,4 mm et à mi-hauteur. Le premier volet est pour la couverture et les
// infos ; la carte prend le reste, avec les loupes dessous, ou dans le dernier volet s'il y en a deux au plus.
const VOLET = 59.4
const feuille = (loupes) => {
  const volets = loupes > 2 ? 4 : 3
  const x = Array.from({length: volets - 1}, (_, i) => +(VOLET * (i + 1)).toFixed(1))
  return {W: +(VOLET * volets).toFixed(1), H: loupes > 2 ? 172 : 210, bord: 5, u: 1.1, plis: {x, y: [105]}}
}

/** La forme de la balade, pour la page d'accueil */
const silhouette = (P) => {
  const [x, y] = [0, 1].map((d) => P.map((p) => p[d])).map((v) => [Math.min(...v), Math.max(...v)])
  const k = 60 / Math.max(x[1] - x[0], y[1] - y[0])
  const d = P.map((p) => [32 + (p[0] - (x[0] + x[1]) / 2) * k, 32 + (p[1] - (y[0] + y[1]) / 2) * k])
  return `<svg class="forme" viewBox="0 0 64 64" aria-hidden="true"><path d="${chemin(d)}Z" fill="none" stroke="${ROUGE}" stroke-width="2.4" stroke-linejoin="round"/></svg>`
}

const choix = process.argv.slice(2)
const inconnues = choix.filter((id) => !BALADES.some((b) => b.id === id))
if (inconnues.length) {
  console.error(
    `Balade inconnue : ${inconnues.join(', ')}. Au choix : ${BALADES.map((b) => b.id).join(', ')}`,
  )
  process.exit(1)
}

mkdirSync(DOSSIER, {recursive: true})
for (const o of BALADES.filter((b) => !choix.length || choix.includes(b.id))) {
  const ecrire = (nom, svg) => writeFileSync(new URL(`${o.id}-${nom}.svg`, DOSSIER), svg)
  const b = preparer(o)
  const papier = carte(b, {...feuille(b.pieges.length), ...o.papier})
  const ecran = carte(b, o.ecran)
  for (const f of readdirSync(DOSSIER)) if (f.startsWith(`${o.id}-loupe-`)) rmSync(new URL(f, DOSSIER))
  ecrire('papier', papier.svg)
  ecrire('ecran', ecran.svg)
  ecrire('forme', silhouette(ecran.P))
  b.pieges.forEach((p, i) => ecrire(`loupe-${i + 1}`, loupe(b.B.X, p, i + 1)))
  console.log(`${o.nom} : ${b.pieges.length} loupes`)
  if (papier.oublis.length) console.log(`  pas de place sur le papier : ${papier.oublis.join(', ')}`)
  if (ecran.oublis.length) console.log(`  pas de place à l’écran : ${ecran.oublis.join(', ')}`)
}
