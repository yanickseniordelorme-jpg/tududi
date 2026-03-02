#!/usr/bin/env node
// === AVANCER SIMPLEMENT — Script de migration Journal DB → Vault Perso ===
// Usage : node backend/custom/scripts/migrate-journal-to-vault.js
// À lancer manuellement depuis la racine du projet

'use strict';

const path = require('path');

// Charger les variables d'env
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

async function main() {
    console.log('[AS] Migration Journal DB → vault-perso/journal/');
    console.log('[AS] Chargement des modèles...');

    // Charger Sequelize et les modèles
    const db = require('../../models');
    const JournalEntry = require('../models/JournalEntry');
    const journalService = require('../modules/journal/service');

    // Attendre que la DB soit ready
    await db.sequelize.authenticate();
    console.log('[AS] DB connectée.');

    // Récupérer toutes les entrées
    let entries;
    try {
        entries = await JournalEntry.findAll({
            order: [['date', 'ASC'], ['created_at', 'ASC']],
        });
    } catch (e) {
        console.error('[AS] Erreur lecture DB:', e.message);
        process.exit(1);
    }

    console.log(`[AS] ${entries.length} entrée(s) trouvée(s) en DB.`);

    if (entries.length === 0) {
        console.log('[AS] Rien à migrer.');
        process.exit(0);
    }

    let success = 0;
    let errors = 0;

    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const label = `[${i + 1}/${entries.length}] uid=${entry.uid} date=${entry.date}`;

        try {
            // Récupérer les tags de cette entrée
            let tags = [];
            try {
                const { QueryTypes } = require('sequelize');
                const rows = await db.sequelize.query(
                    'SELECT t.name FROM tags t INNER JOIN as_journal_entry_tags jt ON jt.tag_id = t.id WHERE jt.journal_entry_id = :entryId',
                    { replacements: { entryId: entry.id }, type: QueryTypes.SELECT }
                );
                tags = rows.map(r => r.name);
            } catch (e) {
                // Table peut ne pas exister — on continue sans tags
                console.warn(`${label} — tags non récupérés: ${e.message}`);
            }

            // Préparer les données
            const data = {
                content: entry.content || '',
                date: entry.date,
                mood: entry.mood,
                energy: entry.energy,
                entry_type: entry.entry_type || 'dump',
                area_uid: entry.area_uid || null,
                tags: tags,
            };

            // Créer via le service (qui écrit le fichier .md)
            // On passe userId=1 (migration, pas d'auth nécessaire)
            await journalService.create(entry.user_id || 1, data);

            console.log(`${label} — ✓ migré`);
            success++;
        } catch (e) {
            console.error(`${label} — ✗ ERREUR: ${e.message || JSON.stringify(e)}`);
            errors++;
            // Ne pas crasher — continuer avec les autres entrées
        }
    }

    console.log(`\n[AS] Migration terminée : ${success} succès, ${errors} erreur(s)`);

    if (errors > 0) {
        console.log('[AS] Les entrées en erreur restent en DB. Re-lancer le script pour réessayer.');
    }

    process.exit(errors > 0 ? 1 : 0);
}

main().catch(function(e) {
    console.error('[AS] Erreur fatale:', e);
    process.exit(1);
});
