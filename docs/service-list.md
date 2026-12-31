# Catalogue des services

Ce document liste les services d'AREA, leurs actions (événements détectés) et leurs réactions
(tâches exécutées) : d'abord ce qui fonctionne aujourd'hui, puis ce qui est prévu pour le rendu
final du 17 janvier 2027.

Le serveur publie le même catalogue, pour les services déjà livrés, sur `GET /about.json` : les
clients y lisent les identifiants, les descriptions et les paramètres, sans liste écrite en dur.
Pour ajouter un service, voir [services.md](services.md).

## Vue d'ensemble

| Service | À quoi il sert | Connexion | Actions | Réactions | État |
| --- | --- | --- | --- | --- | --- |
| Timer | Lancer un workflow à heure fixe ou à intervalle régulier | Aucune | 2 | 0 | Disponible |
| Discord | Prévenir une équipe dans un salon | URL de webhook | 0, puis 1 | 1 | Réaction disponible, action prévue |
| ntfy | Recevoir une notification sur son téléphone | Nom d'un sujet | 1 | 1 | Prévu |
| Gmail | Réagir à un mail, en envoyer, les classer | OAuth2 | 1 | 2 | Prévu |
| Google Drive | Suivre un dossier, y ranger des fichiers | OAuth2 | 1 | 1 | Disponible |
| GitHub | Suivre et créer des issues | OAuth2 | 1 | 1 | Prévu |

Le catalogue contient aussi `echo`, un service d'exemple pour les développeurs. Il n'est pas
compté ici.

## Disponible aujourd'hui

### Timer (`timer`)

| Type | Identifiant | Paramètres | Valeurs publiées |
| --- | --- | --- | --- |
| Action : chaque jour à heure fixe | `timer.every_day` | `time` (HH:MM), `timezone` (facultatif, `Europe/Paris` par défaut) | `firedAt`, `date`, `time` |
| Action : toutes les X minutes | `timer.every_interval` | `minutes` (1 à 10080), `timezone` (facultatif) | `firedAt`, `date`, `time` |

Le Timer ne fait que déclencher : il n'a pas de réaction.

### Discord (`discord`)

| Type | Identifiant | Paramètres | Valeurs publiées |
| --- | --- | --- | --- |
| Réaction : envoyer un message | `discord.send_webhook_message` | `webhookUrl`, `content` (2000 caractères au plus), `username` (facultatif) | `status`, `sentAt` |

L'utilisateur colle l'URL du webhook de son salon. Cette URL est un secret : elle est masquée dans
l'historique des exécutions.

### Google Drive (`drive`)

| Type | Identifiant | Paramètres | Valeurs publiées |
| --- | --- | --- | --- |
| Action : nouveau fichier dans un dossier | `drive.file_added` | `folder` | `fileId`, `name`, `mimeType`, `url`, `createdAt` |
| Réaction : créer un fichier texte | `drive.create_file` | `folder`, `name` (255 caractères au plus), `content` | `fileId`, `name`, `url`, `createdAt` |

`folder` est le lien du dossier, son identifiant, ou `root` pour « Mon Drive ».

L'action détecte les fichiers créés ou importés dans le dossier, pas dans ses sous-dossiers. Un
fichier déplacé depuis un autre dossier n'est pas détecté s'il a été créé avant. Les fichiers
créés par AREA sont ignorés : sinon, un workflow qui écrit dans le dossier qu'il surveille se
relancerait sans fin.

## Prévu pour le rendu final

Les identifiants et les paramètres ci-dessous peuvent encore changer pendant le développement.

### Sans OAuth2

| Service | Type | Identifiant | Paramètres |
| --- | --- | --- | --- |
| Discord | Action : nouveau message dans un salon | `discord.message_posted` | Salon |
| ntfy | Action : nouveau message sur un sujet | `ntfy.message_received` | Sujet |
| ntfy | Réaction : envoyer une notification | `ntfy.send_notification` | Sujet, titre, message |

Un webhook Discord ne permet que d'écrire : lire les messages demandera un bot ajouté au serveur
Discord.

### Avec OAuth2

| Service | Type | Identifiant | Paramètres |
| --- | --- | --- | --- |
| Gmail | Action : nouveau mail reçu | `gmail.mail_received` | Aucun |
| Gmail | Réaction : envoyer un mail | `gmail.send_mail` | Destinataire, objet, texte |
| Gmail | Réaction : ajouter un libellé à un mail | `gmail.add_label` | Mail, libellé |
| GitHub | Action : nouvelle issue dans un dépôt | `github.issue_opened` | Dépôt |
| GitHub | Réaction : créer une issue | `github.create_issue` | Dépôt, titre, texte |

Ces services dépendent de la connexion OAuth2. Le flux générique est disponible ;
les actions et réactions de ces connecteurs restent à brancher.

## Par rapport aux minimums du sujet

Pour un groupe de 4 :

| Exigence | Minimum | Aujourd'hui | Prévu au final |
| --- | --- | --- | --- |
| Services | 5 | 3 | 6 |
| Services avec OAuth2 | La moitié | 1 | 3 |
| Actions et réactions | 10 | 5 | 13 |

Le sujet demande une action et une réaction par service. Le Timer n'a pas de réaction : même
sans lui, il reste 5 services, dont 3 avec OAuth2, et 11 actions et réactions.

## Exemples d'usage

- **Possible aujourd'hui :** chaque matin à 9 h, rappeler la réunion du jour dans le salon Discord
  de l'équipe (Timer, puis Discord).
- **Au rendu final :** un mail de facture arrive (Gmail). Son texte est enregistré dans Drive, le
  mail reçoit le libellé « Facture », l'équipe est prévenue sur Discord et une notification part
  sur le téléphone (ntfy). Ce workflow contient quatre réactions.