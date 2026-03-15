#!/usr/bin/env node
// === AVANCER SIMPLEMENT — Création rétroactive des dossiers vault par projet ===
// Usage : node backend/custom/scripts/create-project-folders.js

'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

async function main() {
    console.log('[AS] Création rétroactive des dossiers projet dans vault-contenu/projets/');

    const db = require('../../models');
    const projectFolders = require('../modules/vault/projectFolders');

    await db.sequelize.authenticate();
    console.log('[AS] DB connectée.');

    var projects = await db.Project.findAll();
    console.log('[AS] ' + projects.length + ' projets trouvés.');

    var created = 0;
    var skipped = 0;

    for (var project of projects) {
        try {
            projectFolders.ensureProjectFolder(project.name);
            created++;
            console.log('  ✓ ' + project.name + ' → projets/' + projectFolders.slugify(project.name));
        } catch (e) {
            skipped++;
            console.error('  ✗ ' + project.name + ' : ' + e.message);
        }
    }

    // Créer aussi le dossier _sans-projet
    try {
        var vaultService = require('../modules/vault/service');
        vaultService.createFolder('projets/_sans-projet', 'contenu');
        console.log('  ✓ projets/_sans-projet');
    } catch (e) {
        if (e && e.code === 409) {
            console.log('  - projets/_sans-projet (existe déjà)');
        } else {
            console.error('  ✗ projets/_sans-projet : ' + e.message);
        }
    }

    console.log('[AS] Terminé : ' + created + ' créés, ' + skipped + ' erreurs.');
    process.exit(0);
}

main().catch(function(e) {
    console.error('[AS] Erreur fatale:', e);
    process.exit(1);
});
