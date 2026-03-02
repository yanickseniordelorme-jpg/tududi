# PLAN — Vault Personnelle + Journal intégré

## Objectif

1. La page Vault affiche **deux sections** dans la sidebar gauche :
   - **Vault Contenu** (haut) — l'arbre actuel (`/vaults/vault-contenu/`)
   - **Vault Personnelle** (bas) — nouvel arbre (`/vaults/vault-perso/`)
2. Le **Journal** est intégré dans la Vault Personnelle — les entrées journal deviennent des fichiers .md dans un dossier `journal/` de vault-perso, avec les métadonnées (mood, energy, type, tags, area) en frontmatter YAML.
3. La page `/custom/journal` séparée est retirée (ou redirige vers vault).
4. L'entrée "Journal" dans le SidebarNav principal disparaît (ou navigue vers vault section perso > journal).

## Architecture actuelle

- **Vault backend** : filesystem pur, path sécurisé depuis `config.vaultPath` = `/vaults/vault-contenu/`
- **Journal backend** : table PostgreSQL `as_journal_entries` + `as_journal_entry_tags`, API REST `/v1/journal`
- **Frontend Vault** : `VaultPage.tsx` → `VaultSidebar.tsx` (arbre fichiers) + `VaultEditor.tsx` (BlockNote) + `FrontmatterPanel.tsx`
- **Frontend Journal** : `JournalPage.tsx` tout-en-un avec son propre BlockNote editor + meta panel
- **Config** : `backend/custom/config.js` — `vaultPath` = unique, pointe sur vault-contenu
- **Volume Docker** : `/home/openclaw/tools/tududi/vaults/` monté en `/vaults/` — contient déjà `vault-contenu/` ET `vault-perso/`
- **SidebarNav** : 2 entrées séparées (Vault + Journal) dans `frontend/components/Sidebar/SidebarNav.tsx`

## Phase 1 — Backend : Support multi-vault + Journal comme fichiers

### 1.1 Config multi-vault
- **Fichier** : `backend/custom/config.js`
- Ajouter `vaultPersoPath: process.env.VAULT_PERSO_PATH || '/vaults/vault-perso/'`
- Le Dockerfile / docker-compose doit avoir `VAULT_PERSO_PATH` (ou le default `/vaults/vault-perso/` suffit vu le volume)

### 1.2 API Vault — support du paramètre `vault`
- **Fichiers** : `backend/custom/modules/vault/routes.js`, `controller.js`, `service.js`
- Chaque endpoint vault accepte un query param `vault=contenu|perso` (default: `contenu`)
- Le service résout le bon `VAULT_ROOT` selon le param
- **Refactor service.js** : extraire `VAULT_ROOT` en fonction `getVaultRoot(vaultName)` qui retourne le path approprié
- Tous les appels existants (`getTree`, `readFile`, `writeFile`, `createFile`, etc.) passent par `getVaultRoot`
- Sécurité : whitelist `['contenu', 'perso']` — pas d'injection de path

### 1.3 Journal → Fichiers markdown dans vault-perso
- **Nouveau** : Les entrées journal sont sauvegardées comme fichiers .md dans `vault-perso/journal/YYYY/MM/YYYY-MM-DD-{type}.md`
- Frontmatter YAML :
  ```yaml
  ---
  type: journal
  entry_type: dump|checkin|reflection
  date: "2026-03-02"
  mood: 7
  energy: 6
  area_uid: "d544qk2u084bk7u"
  tags: [gratitude, énergie]
  created: "2026-03-02"
  modified: "2026-03-02"
  ---
  ```
- **Migration** : script one-shot qui lit toutes les `as_journal_entries` et crée les fichiers .md correspondants dans vault-perso
- L'API `/v1/journal` reste **temporairement** pour la migration, mais la lecture/écriture passe par le filesystem vault

### 1.4 API Journal refactorée (filesystem-backed)
- Les endpoints `/v1/journal` appellent maintenant le vault service avec `vault=perso` + filtre sur le dossier `journal/`
- `GET /v1/journal` → scan le dossier `vault-perso/journal/`, parse les frontmatter, retourne la liste
- `POST /v1/journal` → crée un fichier .md dans vault-perso/journal/
- `PATCH /v1/journal/:uid` → met à jour via vault writeFile
- `DELETE /v1/journal/:uid` → supprime via vault deleteFile
- `GET /v1/journal/stats` → scan + agrège les frontmatter

## Phase 2 — Frontend : Sidebar à 2 sections + Journal intégré

### 2.1 VaultSidebar — deux sections
- **Fichier** : `frontend/custom/components/Vault/VaultSidebar.tsx`
- La sidebar affiche 2 sections avec headers :
  - **CONTENU** : arbre vault-contenu (tree actuel)
  - **PERSONNEL** : arbre vault-perso (nouveau tree)
- Chaque section a son propre header collapsible, bouton +, arbre
- Le `VaultPage.tsx` fetch 2 trees : `fetchTree('contenu')` et `fetchTree('perso')`

### 2.2 VaultPage — gestion multi-vault
- **Fichier** : `frontend/custom/components/Vault/VaultPage.tsx`
- Le state `selectedPath` inclut maintenant le vault source (ex: `{vault: 'perso', path: 'journal/2026/03/...'}`)
- Tous les appels API passent le param `vault=contenu|perso`
- L'éditeur BlockNote + FrontmatterPanel restent les mêmes (un seul éditeur)
- Le FrontmatterPanel détecte si c'est un fichier journal (frontmatter `type: journal`) et affiche les champs mood/energy/entry_type en plus

### 2.3 FrontmatterPanel — mode journal
- **Fichier** : `frontend/custom/components/Vault/FrontmatterPanel.tsx`
- Si `frontmatter.type === 'journal'` : afficher les sliders mood/energy, select entry_type, area selector
- Sinon : comportement actuel (type contenu, statut, langue, etc.)
- Les champs journal viennent du code actuel de JournalPage (réutilisé)

### 2.4 vaultService.ts — support param vault
- **Fichier** : `frontend/custom/utils/vaultService.ts`
- Toutes les fonctions acceptent un param optionnel `vault?: 'contenu' | 'perso'`
- Ajouté au query string : `?vault=perso`

### 2.5 SidebarNav — retirer Journal, garder Vault
- **Fichier** : `frontend/components/Sidebar/SidebarNav.tsx`
- Retirer l'entrée Journal séparée
- Vault reste (et couvre maintenant les deux vaults + journal)

### 2.6 Routes — retirer /custom/journal (ou redirect)
- **Fichier** : `frontend/custom/routes.tsx`
- Retirer la route journal OU la remplacer par un redirect vers `/custom/vault?vault=perso&path=journal`

### 2.7 Cleanup
- Retirer `JournalPage.tsx`, `JournalStats.tsx` (code intégré dans FrontmatterPanel)
- Retirer `journalService.ts` (remplacé par vaultService avec vault=perso)
- Garder `journal.ts` types pour référence migration

## Phase 3 — Migration & cleanup

### 3.1 Script de migration DB → fichiers
- Lit toutes les entrées `as_journal_entries` + tags
- Crée les fichiers .md correspondants dans `/vaults/vault-perso/journal/YYYY/MM/`
- Nommage : `YYYY-MM-DD-{entry_type}.md` (si doublon le même jour/type, ajouter un suffixe)
- Vérifie que le contenu est identique avant/après

### 3.2 Nettoyage DB (après validation)
- Les tables `as_journal_entries` et `as_journal_entry_tags` restent en place comme backup
- Pas de drop immédiat — on valide d'abord que tout fonctionne

## Risques & points d'attention

1. **Performance** : scanner le filesystem pour les stats journal peut être lent si beaucoup d'entrées → index en mémoire ou cache
2. **Concurrence** : 2 vaults = 2 VAULT_ROOT dans le service → bien isoler pour éviter les path traversal
3. **Tags journal** : actuellement en DB (table liaison) → en frontmatter YAML c'est un simple array. Perte de la normalisation DB mais gain en simplicité.
4. **area_uid en frontmatter** : stocker le uid de l'area, pas l'id numérique (pour portabilité)
5. **Pas casser l'existant** : la vault contenu doit continuer à fonctionner exactement comme avant
6. **localStorage keys** : `vault-last-path` et `journal-last-uid` doivent être adaptés pour le nouveau système

## Ordre d'exécution

1. Backend : config multi-vault + refactor service.js (1.1, 1.2)
2. Backend : API journal filesystem (1.3, 1.4)  
3. Frontend : vaultService multi-vault (2.4)
4. Frontend : VaultSidebar 2 sections (2.1)
5. Frontend : VaultPage multi-vault (2.2)
6. Frontend : FrontmatterPanel mode journal (2.3)
7. Frontend : SidebarNav + routes cleanup (2.5, 2.6)
8. Migration DB → fichiers (3.1)
9. Test E2E + cleanup (2.7, 3.2)

## Stack technique
- Backend : Node.js, Sequelize, filesystem
- Frontend : React, BlockNote, TailwindCSS
- Deploy : `npm run build` → `docker build -t tududi-as:latest .` → Portainer stack redeploy
- Volume : `/home/openclaw/tools/tududi/vaults/` → `/vaults/` dans le container
