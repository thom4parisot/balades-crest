// Tout ce qui se choisit à la main est ici. Le reste est calculé.

/**
 * @typedef {object} Balade
 * @property {string} id       nom du fichier GPX dans traces/, et de la page du site
 * @property {string} nom
 * @property {[string, number[]?][]} routes   départementales dessinées (et leur importance IGN)
 * @property {string[]} [quartiers]           d'où on l'attrape
 * @property {{picto: string, lat: number, lon: number, point?: number}[]} [aimants]
 *   lieux connus ; `point` = rang du point de la trace, si le picto se pose sur la balade
 * @property {{nom: string|string[], km?: number, lat?: number, lon?: number}[]} [lieux]
 * @property {number} [rues]       rues noires dessinées en entier (2)
 * @property {number} [elastique]  0 = plan fidèle, 1 = les endroits habités et les carrefours prennent de la place
 * @property {number} [lisse]      lissage de la rivière et du rail
 * @property {number} [doux]       lissage de la balade (1)
 * @property {number} [serre]      gêne acceptée pour placer un nom de rue (40)
 * @property {{marge: [number, number]}} papier
 * @property {{W: number, H: number, marge: [number, number], u: number}} ecran
 */

const gare = {picto: 'gare', lat: 44.7301, lon: 5.0162}
const tour = {picto: 'monument', lat: 44.7302, lon: 5.0236}
const mairie = {picto: 'mairie', lat: 44.7282, lon: 5.024}

/** @type {Balade[]} */
export const BALADES = [
  {
    id: 'la-tour',
    nom: 'La Tour',
    routes: [['D93'], ['D538', [2, 3]]],
    quartiers: ['Berlette', 'Saint-Jean', 'les Acacias', 'Mazorel'],
    aimants: [
      {picto: 'croix', lat: 44.7333, lon: 5.0088, point: 521},
      gare,
      {picto: 'pousse', lat: 44.7396, lon: 5.0073},
      tour,
    ],
    lieux: [{nom: 'le vallon', km: 3.2}],
    papier: {marge: [20, 12]},
    ecran: {W: 112, H: 150, marge: [14, 9], u: 1.05},
  },
  {
    id: 'divajeu',
    nom: 'Divajeu',
    routes: [['D93'], ['D104', [2, 3]], ['D538', [2, 3]]],
    quartiers: ['Mazorel', 'les Acacias', 'rue Loubet', 'la Chevalerie'],
    aimants: [gare, tour],
    rues: 1,
    elastique: 0.8,
    papier: {marge: [20, 14]},
    ecran: {W: 112, H: 175, marge: [14, 12], u: 1.05},
  },
  {
    id: 'les-deux-rives',
    nom: 'Les deux rives',
    routes: [['D93'], ['D164']],
    quartiers: ['les Acacias', 'la Prairie', 'Aouste', 'rue Loubet'],
    aimants: [gare, mairie, tour],
    rues: 0,
    elastique: 0.5,
    lisse: 8,
    doux: 2,
    serre: 60,
    papier: {marge: [13, 14]},
    ecran: {W: 112, H: 104, marge: [8, 12], u: 0.95},
  },
  {
    id: 'les-ramieres',
    nom: 'Les Ramières',
    routes: [['D93'], ['D104', [2, 3]], ['D125', [2, 3]]],
    lieux: [{nom: ['la Gare', 'des Ramières'], lat: 44.749, lon: 4.9201}],
    elastique: 0.3,
    lisse: 8,
    doux: 3,
    papier: {marge: [18, 16]},
    ecran: {W: 112, H: 100, marge: [8, 13], u: 0.95},
  },
]

/** Le nom courant d'un quartier, d'après la rue de ses immeubles */
export const QUARTIERS = {
  'rue Colonel Odon': 'la Prairie',
  'rue du Père Marc Castalan': 'Saint-Jean',
  'rue du Temple': 'les Acacias',
  'rue Jean Jaurès': 'Berlette',
  'route de Fontagnal': 'Aouste',
  'rue Charles Péguy': 'Mazorel',
  'rue des Auberts': 'les Auberts',
  'rue Émile Loubet': 'rue Loubet',
  'avenue Jean Rabot': 'la Chevalerie',
  'avenue Charles Armorin': 'le Grand Saint-Jean',
}

/** Noms de rues à corriger dans les données de l'IGN */
export const ORTHOGRAPHE = {
  'rue Sainte Euphemie': 'rue Sainte-Euphémie',
  'avenue des Arbres Ecrits': 'avenue des Arbres Écrits',
  'rue Emile Loubet': 'rue Émile Loubet',
  'rue Sainte Marie': 'rue Sainte-Marie',
  'rue Edouard Athénor': 'rue Édouard Athénor',
  'avenue de Judee': 'avenue de Judée',
  'quai Berangier de la Blache': 'quai Bérangier de la Blache',
  'les Seterees': 'les Séterées',
  'Voi de la Chevalerie': 'voie de la Chevalerie',
  'la Gare d’Allex Route de Grane': 'route de Grane',
}
