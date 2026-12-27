# Base Vie

Plan de course et suivi pour l'équipe d'assistance : où aller, quand partir, quoi donner au coureur.

**[Ouvrir l'app](https://thomasgui26.github.io/base-vie/)**

![Écran de suivi sur ordinateur](docs/suivi.jpg)

## Ce que fait l'app

- **Créer une course** à partir d'un GPX : tracé, dénivelé, et ravitos déjà nommés dans le fichier.
- **Placer les ravitos** en touchant la carte ou en tapant le kilomètre, avec pause prévue et barrière horaire.
- **Lister ce qu'il ne faut pas oublier** à chaque ravito : à donner, à récupérer, à vérifier. Le total à charger dans la voiture se calcule tout seul.
- **Suivre la course** : l'équipe pointe « Arrivé » puis « Reparti ». Les heures suivantes sont recalculées et la position du coureur est estimée sur le tracé.
- **Y aller** : l'itinéraire vers le prochain ravito s'ouvre dans Google Maps, Waze ou Plans, avec l'heure à laquelle partir.

La position entre deux ravitos est une estimation, pas du GPS. Un lien LiveTrack ou LiveTrail peut être ajouté dans les réglages de la course.

## Sur téléphone

![Suivi, ravitos et récap sur téléphone](docs/telephone.jpg)

Ouvre l'app dans le navigateur, puis ajoute-la à l'écran d'accueil :

- iPhone : bouton Partager, puis « Sur l'écran d'accueil » ;
- Android : menu du navigateur, puis « Ajouter à l'écran d'accueil ».

Elle s'ouvre ensuite sans réseau. Les portions de carte déjà affichées restent visibles : fais défiler le parcours une fois avant de partir.

Fais-le **avant** de créer ta course : sur iPhone, l'app de l'écran d'accueil et Safari ne partagent pas leurs données.

## Où sont les données

Les courses restent sur l'appareil, dans la mémoire du navigateur. Il n'y a ni compte ni serveur. Pour garder une copie ou changer de téléphone : Réglages, puis « Exporter la course ».

L'app appelle ces services publics, sans clé :

| Service | Usage |
| --- | --- |
| [IGN Géoplateforme](https://geoservices.ign.fr) | Photos aériennes en France |
| [Sentinel-2 cloudless](https://s2maps.eu) (EOX) | Photos satellite ailleurs |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Relief |
| [OpenFreeMap](https://openfreemap.org) | Noms, routes et mode Plan |
| [OSRM](https://project-osrm.org) | Temps de trajet : reçoit les points GPS de deux ravitos |

## Comment les heures sont calculées

1. Le parcours est converti en kilomètres de plat équivalents. En trail, 100 m de montée valent 1 km de plat, et les descentes raides coûtent aussi.
2. Le temps visé, moins les pauses, est réparti sur cet effort, avec un départ un peu plus rapide que la fin. Une heure saisie à la main est respectée et le reste s'ajuste autour.
3. À chaque pointage, l'allure réelle est comparée à l'allure prévue. Les étapes récentes comptent plus, et le plan garde du poids au début de la course.
4. Heure de départ de l'équipe = arrivée du coureur, moins l'avance voulue, moins le trajet, et jamais avant que le coureur soit reparti du ravito précédent.

Le détail est dans [`src/lib/plan.ts`](src/lib/plan.ts).

## Développement

Il faut Node 22.12 ou plus récent.

```bash
npm install
npm run dev      # serveur local
npm test         # tests des calculs
npm run build    # version à mettre en ligne, dans dist/
```

| Dossier | Contenu |
| --- | --- |
| `src/lib` | Calculs et données, sans interface, avec leurs tests |
| `src/map` | Carte MapLibre et recoloriage des photos satellite |
| `src/views` | Écrans |
| `src/components` | Éléments partagés par les écrans |
| `src/styles` | Feuilles de style |

Chaque envoi sur `main` teste l'app puis la met en ligne avec GitHub Pages.

## Crédits

Photos © IGN et Sentinel-2 cloudless 2016 par EOX (données Copernicus Sentinel modifiées). Relief : Tilezen Joerd. Plan : © OpenMapTiles, © contributeurs OpenStreetMap. Le parcours d'exemple a été tracé avec BRouter à partir d'OpenStreetMap et ne correspond à aucune épreuve réelle.
