// node outils/donnees.mjs   → outils/donnees/*.json
// Télécharge autour de Crest ce qu'il faut pour dessiner les cartes : BD TOPO (IGN) et carreaux Filosofi (Insee)
import {mkdirSync, writeFileSync} from 'node:fs'

const SERVICE = 'https://data.geopf.fr/wfs/ows'
const PAGE = 5000

/** Ouest, sud, est, nord */
const ZONE = [4.9, 44.694, 5.092, 44.772]
const HABITEE = [4.965, 44.7, 5.065, 44.755]

const COUCHES = [
  {type: 'BDTOPO_V3:troncon_de_route'},
  {type: 'BDTOPO_V3:troncon_de_voie_ferree'},
  {type: 'BDTOPO_V3:troncon_hydrographique'},
  {type: 'BDTOPO_V3:batiment', filtre: 'nombre_d_etages >= 3 AND nombre_de_logements >= 8'},
  {type: 'INSEE.FILOSOFI.INDICATORS:carreaux_200m', zone: HABITEE, geom: 'geom'},
]

async function page({type, filtre, zone = ZONE, geom = 'geometrie'}, debut) {
  const cql = `BBOX(${geom},${zone.join()},'EPSG:4326')${filtre ? ` AND ${filtre}` : ''}`
  const q = new URLSearchParams({
    SERVICE: 'WFS',
    VERSION: '2.0.0',
    REQUEST: 'GetFeature',
    OUTPUTFORMAT: 'application/json',
    SRSNAME: 'EPSG:4326',
    TYPENAMES: type,
    COUNT: `${PAGE}`,
    STARTINDEX: `${debut}`,
    CQL_FILTER: cql,
  })
  const r = await fetch(`${SERVICE}?${q}`)
  const texte = await r.text()
  if (!r.ok || !texte.startsWith('{'))
    throw new Error(`${type} : réponse ${r.status}, ${texte.slice(0, 200)}`)
  return JSON.parse(texte)
}

const dossier = new URL('donnees/', import.meta.url)
mkdirSync(dossier, {recursive: true})
await Promise.all(
  COUCHES.map(async (couche) => {
    const features = []
    for (let total = Infinity; features.length < total;) {
      const p = await page(couche, features.length)
      total = p.numberMatched ?? p.totalFeatures
      if (!p.features.length && features.length < total) throw new Error(`${couche.type} : liste incomplète`)
      features.push(...p.features)
    }
    const nom = couche.type.split(':')[1]
    writeFileSync(new URL(`${nom}.json`, dossier), JSON.stringify({features}))
    console.log(`${nom} : ${features.length}`)
  }),
)
