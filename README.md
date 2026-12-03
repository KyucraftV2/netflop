# Netflop

Hub de streaming self-hosted à usage privé. Netflix, Canal+ (qui inclut HBO Max et
Apple TV+) et france.tv ne peuvent être ni intégrés en iframe ni passés par un
reverse proxy. Chaque utilisateur reçoit donc **son propre Chrome distant**
([Neko](https://github.com/m1k1o/neko), streamé en WebRTC), affiché dans le hub. Ce
navigateur est créé quand l'utilisateur lance une lecture et supprimé quand il quitte.
Son profil Chrome est conservé entre les séances.

> **Avertissement** : projet personnel, non affilié à Netflix, Canal+, HBO Max, Apple ou
> France Télévisions, ni à TMDB ou JustWatch. Chaque utilisateur se connecte avec **ses
> propres abonnements**. Respecte les conditions d'utilisation de chaque plateforme
> (notamment sur le partage de compte et le nombre d'écrans). Les noms et logos des
> plateformes appartiennent à leurs propriétaires respectifs.

## Architecture

```
Internet ──443──> reverse proxy HTTPS ──> gateway ──┬── /b/<user>/ ──> neko-<user>  (accès vérifié par le hub)
            │                                       └── le reste ───> hub (Next.js)
            └─UDP/TCP 52000-52002 ──────────────────────────────────> neko-<user>  (WebRTC)

netflop-browsers  : gateway, hub (.2), worker (.3), neko-<user> (.10+slot)   ← CDP :9223 réservé à .2/.3
netflop-internal  : hub, worker, migrate, db, docker-proxy (internal, sans Internet)
docker-proxy ── /var/run/docker.sock (lecture seule, seul montage du socket)
```

| Service        | Rôle                                                                  | Réseaux               |
| -------------- | --------------------------------------------------------------------- | --------------------- |
| `gateway`      | Seule entrée HTTP : hub, et navigateurs après contrôle d'accès        | navigateurs           |
| `hub`          | Next.js, routes `/api/*`, contrôle d'accès `/api/browser-auth`        | navigateurs + interne |
| `worker`       | Cycle de vie des navigateurs + suivi de visionnage (`node worker.js`) | interne               |
| `migrate`      | Applique les migrations SQL (`drizzle/`) puis s'arrête                | interne               |
| `db`           | Postgres 18                                                           | interne               |
| `docker-proxy` | API Docker filtrée (conteneurs, réseaux, volumes)                     | interne               |
| `neko-<user>`  | Créé à la demande, jamais dans le compose                             | navigateurs           |

Chaque navigateur a la configuration suivante :

- **Image** : `netflop-browser`, construite depuis `browser/`.
- **Ressources** : 1,5 Go de RAM, 1,5 CPU et 2 Go de `/dev/shm`.
- **WebRTC** : un port par slot, en UDP avec un repli TCP.
- **IP interne fixe** : `172.30.250.(10 + slot)`.
- **Profil** : volume `netflop-profile-<user>` monté sur `/home/neko/chrome-profile`.
- **Routage** : Neko est servi directement sous `/b/<user>/` (`NEKO_SERVER_PATH_PREFIX`), sans StripPrefix.

## Installation

Netflop s'installe sur n'importe quelle machine Linux qui fait tourner Docker et qui est
joignable depuis Internet : serveur dédié, VPS, mini-PC ou NAS à la maison, machine
virtuelle…

### Prérequis

| Élément        | Détail                                                                                                                                    |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Machine        | Linux **x86_64 ou arm64** (Google Chrome n'existe pas pour les autres architectures)                                                      |
| Mémoire        | Environ **1,5 Go par navigateur simultané**, plus environ 1 Go pour le reste (hub, worker, base). Avec 3 navigateurs, prévois 6 Go libres |
| Docker         | Docker Engine ≥ 25 (API 1.44) avec le plugin Compose                                                                                      |
| Reverse proxy  | N'importe quel reverse proxy HTTPS qui transmet les WebSocket (Traefik, Caddy, Nginx, HAProxy…), voir [Reverse proxy](#reverse-proxy)     |
| HTTPS          | Un certificat pour le domaine, géré par le reverse proxy (Let's Encrypt, par exemple)                                                     |
| Nom de domaine | Un enregistrement DNS (ex. `netflop.example.com`) qui pointe vers la machine                                                              |
| Identité       | Un fournisseur d'identité OpenID Connect (voir [Fournisseur d'identité](#fournisseur-didentité-oidc))                                     |
| Réseau         | Une IPv4 publique joignable sur les ports WebRTC (UDP, plus TCP en secours), un par navigateur simultané                                  |
| Catalogue      | Une clé d'API [TMDB](https://www.themoviedb.org/settings/api), gratuite                                                                   |

Derrière une box (NAT) : `PUBLIC_IP` est l'IP publique de la box. Redirige vers la machine
les ports 80 et 443 (reverse proxy) ainsi que les ports WebRTC (`SLOT_PORTS`), en UDP et en TCP.

### 1. Récupérer le code

```bash
git clone https://github.com/KyucraftV2/netflop.git
cd netflop
```

### 2. Configurer

```bash
cp .env.example .env && chmod 600 .env
```

Remplis toutes les valeurs `<...>` du fichier `.env` (chaque variable y est commentée).
Les principales :

| Variable                 | Comment l'obtenir                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `HUB_DOMAIN`, `AUTH_URL` | Ton nom de domaine (`AUTH_URL=https://<HUB_DOMAIN>`)                                     |
| `NETFLOP_HTTP_BIND`      | Où publier la passerelle (défaut `127.0.0.1:8080`), voir [Reverse proxy](#reverse-proxy) |
| `PUBLIC_IP`              | L'IPv4 publique de la machine (ou de la box) : `curl -4 ifconfig.me`                     |
| `AUTH_OIDC_*`            | Voir [Fournisseur d'identité](#fournisseur-didentité-oidc)                               |
| `POSTGRES_PASSWORD`      | `openssl rand -hex 24`                                                                   |
| `AUTH_SECRET`            | `openssl rand -base64 33`                                                                |
| `TMDB_API_KEY`           | La clé ou le jeton v4 de ton compte TMDB                                                 |

### 3. Récupérer les images

Les images sont publiées sur GHCR à chaque mise à jour de `main` (`latest`) et à chaque
version (`v1.2.3` → tag `1.2.3`) :

```bash
docker compose pull                                   # hub, worker, db, docker-proxy
docker compose --profile build pull browser-image     # Neko + Chrome, environ 2 Go
```

| Image                                                 | Architectures | Contenu                             |
| ----------------------------------------------------- | ------------- | ----------------------------------- |
| `ghcr.io/kyucraftv2/netflop-hub`                      | amd64, arm64  | Hub, worker et migrations           |
| `ghcr.io/kyucraftv2/netflop-browser`                  | amd64         | Neko + Google Chrome                |
| `ghcr.io/kyucraftv2/netflop-browser:latest-allowlist` | amd64         | Idem, Chrome limité aux plateformes |

Pour figer une version, renseigne `HUB_IMAGE` et `BROWSER_IMAGE` dans `.env` (par exemple
`ghcr.io/kyucraftv2/netflop-hub:0.2.0`).

**Build local** (fork, modification du code, machine arm64 pour le navigateur) :

```bash
docker compose build                                   # hub
docker compose --profile build build browser-image     # navigateur
```

### 4. Démarrer

```bash
docker compose up -d
docker compose ps               # gateway, hub et db « healthy », worker et docker-proxy « running »
docker compose logs migrate     # « migrations appliquées »
```

### 5. Brancher le reverse proxy

Le reverse proxy envoie tout le trafic du domaine à la passerelle Netflop (service
`gateway`) : voir [Reverse proxy](#reverse-proxy). Il n'a besoin d'aucun accès aux
navigateurs.

### 6. Ouvrir les ports WebRTC

Les ports `SLOT_PORTS` (52000 à 52002 par défaut) doivent être joignables depuis Internet,
en UDP et en TCP :

- **avec ufw** : `sudo scripts/firewall.sh --ufw`, puis `sudo scripts/firewall.sh` pour
  afficher l'état et les commandes de test ;
- **avec un autre pare-feu**, un pare-feu d'hébergeur ou une box : ouvre ou redirige ces
  ports à la main.

### 7. Vérifier

- `https://<HUB_DOMAIN>` affiche la page de connexion.
- Après connexion, lancer une plateforme démarre un navigateur en quelques secondes
  (`docker ps --filter label=netflop.managed=true`).
- Sans session, `curl -sI https://<HUB_DOMAIN>/b/<slug>/` répond `401` (et non `404`).

En cas de souci, voir [Dépannage](#dépannage) et [Diagnostic d'un navigateur](#diagnostic-dun-navigateur).

### Reverse proxy

Netflop n'impose pas de reverse proxy : il suffit qu'il termine le HTTPS pour
`<HUB_DOMAIN>`, transmette **les WebSocket** (indispensables aux navigateurs) et envoie
tout le domaine à la passerelle. Exemples prêts à adapter dans [`examples/`](examples/) :

| Reverse proxy                   | Fichier                                        | Cible                  |
| ------------------------------- | ---------------------------------------------- | ---------------------- |
| Caddy sur l'hôte                | `examples/caddy/Caddyfile`                     | `127.0.0.1:8080`       |
| Nginx sur l'hôte                | `examples/nginx/netflop.conf`                  | `127.0.0.1:8080`       |
| Traefik (provider Docker)       | `examples/traefik/docker-compose.override.yml` | labels sur `gateway`   |
| Autre reverse proxy dans Docker | `examples/docker-network.override.yml`         | `netflop-gateway:3000` |

- **Sur l'hôte** : la passerelle écoute sur `NETFLOP_HTTP_BIND` (`127.0.0.1:8080` par
  défaut, jamais exposée sur Internet).
- **Dans Docker** : copie l'override voulu en `docker-compose.override.yml` (lu
  automatiquement par `docker compose`, ignoré par git) et renseigne `PROXY_NETWORK` dans
  `.env`. La passerelle rejoint alors le réseau du reverse proxy et ne publie plus de port.

Le reverse proxy doit transmettre `X-Forwarded-For` / `X-Forwarded-Proto` (comportement par
défaut de Caddy et Traefik ; à ajouter pour Nginx, voir l'exemple) et ne pas couper un
WebSocket inactif trop tôt (au moins quelques minutes).

### Pare-feu : ufw ne protège pas les ports publiés par Docker

Docker insère ses règles iptables **avant** celles d'ufw. Un port publié par un conteneur
est donc joignable depuis Internet même si ufw le « refuse ». Netflop ne publie que les
ports des slots ; Postgres, docker-proxy et le CDP ne le sont jamais.

Pour verrouiller tous les ports publiés par Docker sur la machine, il existe une option
facultative :

```bash
sudo EXTRA_PUBLIC_PORTS=8448 scripts/firewall.sh --docker-user
```

Elle n'autorise que les ports 80 et 443, les ports des slots et `EXTRA_PUBLIC_PORTS`.
Tout autre port publié par un conteneur est bloqué. **Vérifie bien la liste qu'elle
affiche avant de confirmer.** Ces règles ne survivent pas à un redémarrage. Pour les
rendre persistantes :

```ini
# /etc/systemd/system/netflop-firewall.service
[Unit]
Description=Netflop DOCKER-USER rules
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/chemin/vers/netflop/scripts/firewall.sh --docker-user --yes

[Install]
WantedBy=multi-user.target
```

`sudo systemctl daemon-reload && sudo systemctl enable --now netflop-firewall`

## Fournisseur d'identité (OIDC)

Netflop n'a pas de comptes locaux : la connexion passe par un fournisseur OpenID Connect
(Authentik, Keycloak, Authelia, Zitadel, Kanidm…). Il doit proposer :

- **un client confidentiel** (ID et secret) → `AUTH_OIDC_ID`, `AUTH_OIDC_SECRET` ;
- **la découverte** `<issuer>/.well-known/openid-configuration` → `AUTH_OIDC_ISSUER`
  reprend exactement le champ `issuer` de ce document ;
- **les scopes** `openid`, `email`, `profile` et `offline_access` : le refresh token permet
  au worker de revérifier les droits toutes les 15 min (`ACCESS_RECHECK_MINUTES`) ;
- **un claim de groupes** dans l'ID token et dans `userinfo` (`groups` par défaut, sinon
  `AUTH_OIDC_GROUPS_CLAIM`) ;
- de préférence, un `preferred_username` stable : il sert à créer l'identifiant de
  l'utilisateur dans Netflop.

URL à déclarer dans le client :

| Usage                  | URL                                           |
| ---------------------- | --------------------------------------------- |
| Redirection (callback) | `https://<HUB_DOMAIN>/api/auth/callback/oidc` |
| Après déconnexion      | `https://<HUB_DOMAIN>/login?logout=1`         |

**Groupes** : crée un groupe d'accès (`netflop` par défaut, `NETFLOP_ACCESS_GROUP`) et un
groupe d'administrateurs (`netflop-admins` par défaut, `NETFLOP_ADMIN_GROUP`). Le hub refuse
toute connexion hors du groupe d'accès ; tu peux aussi restreindre l'application côté
fournisseur.

**Déconnexion** : si le fournisseur annonce un `end_session_endpoint`, la déconnexion du hub
ferme aussi la session chez lui ; sinon elle ramène simplement à la page de connexion.

**Avatar** (facultatif) : affiché si le fournisseur envoie un claim `picture`.

Repères selon le fournisseur :

- **Authentik** : provider OAuth2/OpenID confidentiel ; le scope `profile` par défaut
  contient déjà `groups` ; ajoute `offline_access` aux scopes du provider.
- **Keycloak** : client confidentiel ; ajoute un mapper _Group Membership_ (claim `groups`,
  sans chemin complet) au scope dédié du client ; `offline_access` est un scope optionnel.
- **Authelia** : client avec `scopes: [openid, profile, email, groups, offline_access]` et
  `grant_types: [authorization_code, refresh_token]`.
- **Zitadel** : les rôles du projet sont dans un claim spécifique ; utilise une Action pour
  les exposer en `groups`, ou règle `AUTH_OIDC_GROUPS_CLAIM`.

## Gérer les utilisateurs

- **Ajouter un utilisateur** : l'ajouter au groupe d'accès (`netflop`) chez le fournisseur d'identité. Il n'y a rien
  d'autre à faire. À sa première connexion, il choisit ses abonnements (onboarding), puis
  se connecte une fois à chaque plateforme dans son navigateur Netflop.
- **Administrateur** : l'ajouter aussi au groupe admin (`netflop-admins`). Le rôle est relu à
  chaque connexion.
- **Retirer l'accès** : le sortir du groupe d'accès (ou désactiver son compte). Ses
  sessions Netflop sont supprimées et son navigateur arrêté au plus tard 15 min après.
  Pour couper immédiatement :

  ```bash
  docker compose exec db psql -U netflop -c "delete from session where \"userId\" = (select id from \"user\" where slug = '<slug>');"
  ```

  Les pages sont coupées tout de suite, et `/b/<slug>` au plus 30 s plus tard (cache du
  contrôle d'accès).

## Diagnostic d'un navigateur

Pour tester un navigateur sans passer par le hub (image, passerelle, WebRTC) :

```bash
# Crée et démarre neko-alice sur le slot 0
docker compose exec worker node test-browser.js alice
docker compose exec worker node test-browser.js --list

# Via la passerelle : 401 sans session (et non 404 ou 502)
curl -sI https://<HUB_DOMAIN>/b/alice/ | head -1
docker compose logs gateway | grep neko-alice   # aucune erreur « amont injoignable »

# Accès direct, sans la passerelle : tunnel SSH vers l'IP fixe du navigateur
# (slot 0 → 172.30.250.10), puis ouvre l'URL affichée par test-browser.js.
# Le flux WebRTC passe quand même par <PUBLIC_IP>:52000.
ssh -N -L 8080:172.30.250.10:8080 <utilisateur>@<serveur>

docker stats neko-alice                                         # RAM/CPU pendant une lecture
docker compose exec worker node test-browser.js alice --rm      # le volume est conservé
```

## Utilisation au quotidien

- **Ressources** : 3 navigateurs maximum (`MAX_ACTIVE_BROWSERS`). Un 4e utilisateur est mis
  en file d'attente et servi automatiquement.
- **Arrêt automatique** du navigateur dans ces cas :
  - onglet fermé (après 30 s de grâce) ;
  - heartbeat perdu (60 s) ;
  - pas de réponse à « Tu regardes toujours ? » ;
  - vidéo en pause depuis 30 min.
- **Logs lisibles** (JSON, une ligne par événement) :

  ```bash
  docker compose logs -f worker | grep -E 'séance|file|arrêt|JustWatch|TMDB'
  ```

- **Mobile** : ajouter Netflop à l'écran d'accueil (Safari : _Partager → Sur l'écran
  d'accueil_). Le bouton _Clavier_ sert à taper ses identifiants de plateforme.
- **Mode économie de données** (`/profil`) : 1024×576. C'est le plus petit mode 16:9 de
  Neko : il n'y a pas de 480p. Le réglage s'applique au prochain démarrage du navigateur.

## Mise à jour

```bash
cd netflop && git pull                         # docker-compose.yml et .env.example à jour
docker compose pull
docker compose --profile build pull browser-image
docker compose up -d                           # migrations appliquées automatiquement
```

En build local, remplace les deux `pull` par `docker compose build --pull` et
`docker compose --profile build build --pull browser-image`.

Les navigateurs déjà en cours gardent l'ancienne image. La nouvelle s'applique au
démarrage suivant de chaque navigateur.

### Passage à la passerelle (anciennes installations avec Traefik)

Les versions précédentes demandaient Traefik, raccordé au réseau des navigateurs. Depuis
la passerelle :

1. Branche ton reverse proxy sur la passerelle ([Reverse proxy](#reverse-proxy)). Pour
   garder Traefik : `cp examples/traefik/docker-compose.override.yml docker-compose.override.yml`,
   puis dans `.env` renomme `TRAEFIK_NETWORK` en `PROXY_NETWORK` et `CERT_RESOLVER` en
   `TRAEFIK_CERT_RESOLVER` (`TRAEFIK_ENTRYPOINT` ne change pas). Sinon, supprime ces
   variables.
2. `docker compose up -d`, puis détache Traefik du réseau des navigateurs :
   `docker network disconnect netflop-browsers <conteneur traefik>` (et retire
   `netflop-browsers` de sa configuration).
3. Les navigateurs déjà démarrés gardent leurs anciens labels Traefik jusqu'à leur arrêt
   (erreurs de middleware introuvable dans les logs de Traefik, sans effet ensuite).

### Passage aux variables `AUTH_OIDC_*`

Les versions précédentes utilisaient un provider propre à Authentik. Depuis l'OIDC
générique :

1. Dans `.env`, remplace `AUTHENTIK_URL`, `AUTH_AUTHENTIK_ISSUER`, `AUTH_AUTHENTIK_ID` et
   `AUTH_AUTHENTIK_SECRET` par `AUTH_OIDC_ISSUER` (l'ancien issuer, inchangé),
   `AUTH_OIDC_ID` et `AUTH_OIDC_SECRET`.
2. Chez le fournisseur, remplace l'URL de callback `…/api/auth/callback/authentik` par
   `…/api/auth/callback/oidc`.
3. `docker compose up -d` : la migration renomme les comptes existants, les sessions
   restent valides.

### Version majeure de Postgres

Netflop utilise Postgres 18. Une version majeure ne relit pas les fichiers d'une autre :
une installation faite avec une version antérieure (16) doit passer par une sauvegarde
puis une restauration. Les profils Chrome ne sont pas concernés.

```bash
sudo scripts/backup.sh                     # AVANT la mise à jour (ancienne version)
docker compose down
docker volume rm netflop-db                # supprime l'ancienne base (la sauvegarde est faite)
git pull && docker compose pull
sudo scripts/restore.sh /var/backups/netflop/<date> --db   # recrée la base en 18 et redémarre
```

Dependabot ne propose jamais ces montées automatiquement.

## Sauvegarde et restauration

La sauvegarde contient la base Postgres (comptes, abonnements, historique) et les volumes
`netflop-profile-*` (connexions aux plateformes). Elle contient donc des jetons et des
cookies : garde-la chiffrée ou dans un endroit sûr.

```bash
sudo scripts/backup.sh                                     # → /var/backups/netflop/<date>/
sudo scripts/restore.sh /var/backups/netflop/<date>        # base + profils
sudo scripts/restore.sh /var/backups/netflop/<date> --db   # base seule
```

Réglages, dans `.env` ou en variables d'environnement :

| Variable               | Défaut | Rôle                                                                      |
| ---------------------- | ------ | ------------------------------------------------------------------------- |
| `BACKUP_KEEP_DAILY`    | `7`    | Nombre de sauvegardes les plus récentes conservées                        |
| `BACKUP_KEEP_WEEKLY`   | `4`    | Conserve aussi la dernière sauvegarde de chacune des N dernières semaines |
| `BACKUP_AGE_RECIPIENT` | vide   | Clé publique [age](https://age-encryption.org) : chiffre chaque fichier   |
| `BACKUP_RCLONE_REMOTE` | vide   | Destination [rclone](https://rclone.org) (ex. `s3:bucket/netflop`)        |
| `BACKUP_AGE_IDENTITY`  | vide   | Clé privée age utilisée par `restore.sh` (ou `--identity <fichier>`)      |

### Sauvegarde automatique (systemd)

Les profils des navigateurs en cours sont sautés, car leur copie serait incohérente. Le
timer fourni lance donc la sauvegarde chaque nuit vers 4 h 30 :

```bash
sed "s#/srv/netflop#$PWD#" scripts/systemd/netflop-backup.service \
  | sudo tee /etc/systemd/system/netflop-backup.service >/dev/null
sudo cp scripts/systemd/netflop-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now netflop-backup.timer
systemctl list-timers netflop-backup.timer         # prochaine exécution
journalctl -u netflop-backup.service               # journal des sauvegardes
```

### Chiffrement et copie hors machine

```bash
age-keygen -o netflop-backup.key       # garde CE fichier hors de la machine (gestionnaire de mots de passe…)
# Dans .env : BACKUP_AGE_RECIPIENT=<la clé publique « age1… » affichée>
# Optionnel : rclone config, puis BACKUP_RCLONE_REMOTE=<remote>:<chemin>
```

Les fichiers sont chiffrés avant la copie hors machine : le stockage distant ne voit
jamais les données en clair. La rotation ne s'applique qu'au dossier local ; côté
distant, utilise la politique de rétention du stockage (règle de cycle de vie S3…).

### Restaurer

```bash
sudo scripts/restore.sh /var/backups/netflop/<date> --identity netflop-backup.key
```

Options : `--db` ou `--profiles` (une partie seulement), `--yes` (sans confirmation),
`--no-start` (ne pas redémarrer Netflop à la fin). Le script vérifie les sommes de contrôle,
arrête le hub, le worker et les navigateurs, puis restaure.

`scripts/test-backup.sh` enchaîne une sauvegarde chiffrée, une modification des données et
une restauration, puis vérifie le résultat. Il tourne en CI à chaque modification des
scripts. **Il écrase la base locale** : ne le lance que sur une machine de test.

## Dépannage

**Chrome ne démarre pas** :

```bash
docker exec neko-<user> tail -50 /var/log/neko/google-chrome.log
```

- Vérifie que `shm_size` vaut bien 2 Go.
- Profil corrompu : l'utilisateur clique sur _Profil → Réinitialiser mon navigateur_, avec le navigateur éteint.
- Démarrage bloqué au-delà de 3 min : le worker libère le slot tout seul. Regarde `docker compose logs worker`.

**Écran noir ou WebRTC bloqué** :

- Le port du slot doit être joignable en UDP depuis l'extérieur.
- `PUBLIC_IP` doit être la bonne IPv4.
- Le repli TCP passe par le même numéro de port. Un réseau d'entreprise peut bloquer les deux.

**L'iframe reste noire, ou Neko demande un nom** :

- Le hub ouvre `/b/<slug>/?usr=<slug>&pwd=netflop&embed=1`.
- Si une autre version du client Neko ignore ces paramètres, connecte-toi une fois à la
  main dans l'iframe.
- Signale-le : le chemin se règle dans `components/watch/watch-client.tsx`.

**Tapotements ou défilement qui ne passent pas sur mobile** :

- Le client Neko 3 gère le tactile.
- Si le défilement ne passe pas, utilise le bouton _Clavier_ (Tab, Entrée) ou fais défiler
  avec deux doigts.

**Ouverture d'un titre sur la mauvaise page** :

- Le lien JustWatch est peut-être absent (API non officielle). Dans ce cas, Netflop ouvre la
  recherche de la plateforme.
- Après 5 erreurs JustWatch consécutives, le log affiche
  « JustWatch désactivé temporairement » : la désactivation dure 1 h.
- Les modèles d'URL de recherche sont dans `lib/platforms.ts`.

**Le suivi ne reconnaît pas un contenu** :

- Il apparaît dans _Historique → À confirmer_.
- Les sélecteurs DOM et les motifs d'URL de lecture se règlent par plateforme dans
  `lib/platforms.ts`. Ils sont fragiles par nature.

**`/b/<user>/` renvoie 502** :

- Le navigateur n'est pas démarré (`docker ps --filter name=neko-<user>`).
- Regarde `docker compose logs gateway` (« amont injoignable »).

**`/b/<user>/` renvoie 404, ou l'écran reste noir avec un message de connexion perdue** :

- 404 : le reverse proxy n'envoie pas `/b/` à la passerelle (règle limitée à certains chemins).
- Connexion perdue : le reverse proxy ne transmet pas les WebSocket (en-têtes `Upgrade` et
  `Connection` pour Nginx, voir `examples/nginx/netflop.conf`).

**La passerelle répond 503** :

- Le hub est arrêté ou en erreur : `docker compose ps hub`, `docker compose logs hub`.

**docker-proxy refuse les connexions** (SELinux/AppArmor) :

- Ajoute `privileged: true` au service `docker-proxy`, comme le recommande Tecnativa.

**Une plateforme refuse la lecture** :

- Netflix sous Chrome Linux est limité à 720p (Widevine L3) : c'est normal.
- Certains contenus Canal+ (HBO Max, Apple TV+) peuvent exiger un niveau DRM plus élevé. Vérifie `chrome://components` → _Widevine Content Decryption Module_.

## Sécurité (résumé)

- **Réseaux séparés** :
  - les navigateurs ne sont que sur `netflop-browsers`, avec la passerelle, le hub et le worker ;
  - Postgres et docker-proxy sont sur `netflop-internal` (`internal: true`, sans accès
    Internet), injoignables depuis un navigateur ;
  - le reverse proxy ne joint que la passerelle : ni les navigateurs, ni les autres services
    de sa machine ne sont sur leur réseau.
- **Neko** : un mot de passe propre à chaque séance, dérivé d'`AUTH_SECRET` et jamais
  stocké, en plus du contrôle d'accès de la passerelle.
- **CDP** : le relais n'accepte que le hub et le worker (`socat range=…/31`).
- **Revérification des droits OIDC** toutes les 15 min : retrait du groupe ou compte désactivé →
  sessions supprimées.
- **En-têtes du hub** : CSP (`frame-ancestors 'none'`), X-Frame-Options, HSTS, nosniff,
  Permissions-Policy.

- **Socket Docker** : il n'est monté que dans `docker-proxy`, limité aux conteneurs, réseaux
  et volumes. Ni le hub ni le worker n'y accèdent directement.
- **Configuration Docker figée** : la configuration des conteneurs est figée dans
  `lib/browser-spec.ts`. Le seul paramètre variable est le slug, validé par
  `^[a-z0-9_-]{1,32}$`.
- **CDP** : le port 9223 n'écoute que sur l'IP interne fixe du navigateur. Il n'est jamais
  publié ni routé par la passerelle.
- **Navigation** : toute URL ouverte dans Chrome passe par une liste blanche de domaines
  (`validateNavigationUrl`), en https uniquement.
- **Accès aux navigateurs** : chaque requête `/b/<slug>` (HTTP et WebSocket) est vérifiée par
  le hub avant d'atteindre Neko (401 sans session, 403 sur le navigateur d'un autre, chemins
  ambigus refusés), avec `frame-ancestors 'self'` : seul le hub peut l'afficher.
- **Sessions** : stockées en base, cookies `__Secure-`, HttpOnly, SameSite=Lax.
- **Secrets** : la clé TMDB et les secrets restent côté serveur. Pour vérifier :

  ```bash
  docker compose exec hub sh -c 'grep -rl "$TMDB_API_KEY" .next/static || echo OK'
  ```

## Développement

```bash
bun install
bun run dev                 # hub en local (DATABASE_URL vers un Postgres local)
bun run db:generate         # nouvelle migration après modification de lib/db/schema.ts
bun run test                # Vitest (unitaires)
TEST_DATABASE_URL=postgresql://…/netflop_test bun run test   # + intégration (Postgres jetable)
bun run build && E2E_DATABASE_URL=postgresql://…/netflop_e2e bun run test:e2e   # Playwright
CAPTURES=1 bunx playwright test captures   # captures d'écran → e2e/captures/
bun run lint && bun run typecheck && bun run format:check
```

**Attention** : les bases de test (`TEST_DATABASE_URL`, `E2E_DATABASE_URL`) sont **vidées** à
chaque lancement.

**Intégration continue** (`.github/workflows/ci.yml`) : à chaque PR et à chaque push sur
`main`, GitHub Actions lance le lint, les types, le format, les tests unitaires et
d'intégration (Postgres 18), le build et les parcours Playwright. En cas d'échec des
parcours, les traces sont disponibles en artefact `playwright-traces`.
