# balades-crest

Voir le site : `hugo server`

Redessiner les cartes (Node 22) :

```sh
node outils/donnees.mjs   # une fois : télécharge les données de l'IGN et de l'Insee
node outils/cartes.mjs    # toutes les balades, ou une seule : node outils/cartes.mjs la-tour
```

Les choix faits à la main sont dans `outils/balades.mjs`, les traces dans `outils/traces/`.
