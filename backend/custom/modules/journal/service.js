// === AVANCER SIMPLEMENT — Journal Service (filesystem via vault-perso) ===
'use strict';

const fs = require('fs');
const path = require('path');
const { nanoid } = require('nanoid');

// Utilise le vault service pour toutes les opérations filesystem
const vaultService = require('../vault/service');

const JOURNAL_VAULT = 'perso';
const JOURNAL_BASE_DIR = 'journal';

// --- Helpers ---

/**
 * Construire le chemin relatif d'un fichier journal
 * Structure : journal/YYYY/MM/YYYY-MM-DD-{entry_type}-{uid}.md
 */
function buildFilePath(date, entry_type, uid) {
    var parts = date.split('-'); // ['YYYY', 'MM', 'DD']
    var year = parts[0];
    var month = parts[1];
    var fileName = date + '-' + entry_type + '-' + uid + '.md';
    return path.join(JOURNAL_BASE_DIR, year, month, fileName);
}

/**
 * Scanner récursivement le dossier journal et retourner les données parsées
 */
function scanJournalFiles(filters) {
    filters = filters || {};
    var results = [];

    var files;
    try {
        files = vaultService.collectMarkdownFiles(JOURNAL_BASE_DIR, [], JOURNAL_VAULT);
    } catch (e) {
        // Journal directory doesn't exist yet — return empty
        return results;
    }

    for (var i = 0; i < files.length; i++) {
        var filePath = files[i];
        var raw;
        try {
            var vaultRoot = vaultService.getVaultRoot(JOURNAL_VAULT);
            var resolved = path.join(vaultRoot, filePath);
            raw = fs.readFileSync(resolved, 'utf8');
        } catch (e) {
            continue;
        }

        var parsed = vaultService.parseFrontmatter(raw);
        var fm = parsed.frontmatter || {};

        // Filtre par date
        if (filters.date_from && fm.date && fm.date < filters.date_from) continue;
        if (filters.date_to && fm.date && fm.date > filters.date_to) continue;

        // Filtre par entry_type
        if (filters.entry_type && fm.entry_type !== filters.entry_type) continue;

        // Filtre par area_uid
        if (filters.area_uid && fm.area_uid !== filters.area_uid) continue;

        // Filtre texte (recherche dans contenu)
        if (filters.q) {
            var q = filters.q.toLowerCase();
            if (!parsed.content.toLowerCase().includes(q)) continue;
        }

        results.push({
            _filePath: filePath,
            _content: parsed.content,
            frontmatter: fm,
        });
    }

    // Tri par date DESC, puis par uid (pour stabilité)
    results.sort(function(a, b) {
        var dateA = a.frontmatter.date || '';
        var dateB = b.frontmatter.date || '';
        if (dateB !== dateA) return dateB.localeCompare(dateA);
        var uidA = a.frontmatter.uid || '';
        var uidB = b.frontmatter.uid || '';
        return uidB.localeCompare(uidA);
    });

    return results;
}

/**
 * Convertir un enregistrement scanné en format API
 */
function formatEntry(record) {
    var fm = record.frontmatter || {};
    return {
        uid: fm.uid || '',
        date: fm.date || '',
        content: record._content || '',
        mood: fm.mood !== undefined ? fm.mood : null,
        energy: fm.energy !== undefined ? fm.energy : null,
        entry_type: fm.entry_type || 'dump',
        area_uid: fm.area_uid || null,
        source_vault_path: record._filePath || null,
        tags: Array.isArray(fm.tags) ? fm.tags : [],
        created_at: fm.created || fm.date || '',
        updated_at: fm.modified || fm.date || '',
    };
}

// --- API publique ---

async function getAll(userId, filters) {
    filters = filters || {};
    var limit = parseInt(filters.limit) || 50;
    var offset = parseInt(filters.offset) || 0;

    var all = scanJournalFiles(filters);
    var total = all.length;

    var paged = all.slice(offset, offset + limit);
    var entries = paged.map(formatEntry);

    return { entries: entries, total: total, limit: limit, offset: offset };
}

async function getByUid(userId, uid) {
    var all = scanJournalFiles();

    for (var i = 0; i < all.length; i++) {
        if (all[i].frontmatter.uid === uid) {
            return formatEntry(all[i]);
        }
    }

    throw { code: 404, message: 'Entrée introuvable' };
}

async function create(userId, data) {
    if (!data.content || !data.content.trim()) {
        throw { code: 400, message: 'Le contenu est requis' };
    }

    var today = new Date().toISOString().split('T')[0];
    var uid = nanoid(16);
    var date = data.date || today;
    var entry_type = data.entry_type || 'dump';

    var filePath = buildFilePath(date, entry_type, uid);

    var frontmatter = {
        type: 'journal',
        entry_type: entry_type,
        date: date,
        uid: uid,
        created: today,
        modified: today,
    };

    if (data.mood !== undefined && data.mood !== null) frontmatter.mood = data.mood;
    if (data.energy !== undefined && data.energy !== null) frontmatter.energy = data.energy;
    if (data.area_uid) frontmatter.area_uid = data.area_uid;
    if (data.tags && data.tags.length > 0) frontmatter.tags = data.tags;

    // createFile gère la création du dossier parent si nécessaire
    vaultService.createFile(filePath, data.content, frontmatter, JOURNAL_VAULT);

    var created = await getByUid(userId, uid);
    return created;
}

async function update(userId, uid, data) {
    var all = scanJournalFiles();

    var record = null;
    for (var i = 0; i < all.length; i++) {
        if (all[i].frontmatter.uid === uid) {
            record = all[i];
            break;
        }
    }

    if (!record) throw { code: 404, message: 'Entrée introuvable' };

    var fm = Object.assign({}, record.frontmatter);
    var content = record._content;

    if (data.content !== undefined) content = data.content;
    if (data.date !== undefined) fm.date = data.date;
    if (data.mood !== undefined) fm.mood = data.mood;
    if (data.energy !== undefined) fm.energy = data.energy;
    if (data.entry_type !== undefined) fm.entry_type = data.entry_type;
    if (data.area_uid !== undefined) fm.area_uid = data.area_uid;
    if (data.tags !== undefined) fm.tags = data.tags;
    fm.modified = new Date().toISOString().split('T')[0];

    // writeFile met à jour le fichier existant
    vaultService.writeFile(record._filePath, content, fm, undefined, JOURNAL_VAULT);

    return await getByUid(userId, uid);
}

async function remove(userId, uid) {
    var all = scanJournalFiles();

    var record = null;
    for (var i = 0; i < all.length; i++) {
        if (all[i].frontmatter.uid === uid) {
            record = all[i];
            break;
        }
    }

    if (!record) throw { code: 404, message: 'Entrée introuvable' };

    vaultService.deleteFile(record._filePath, JOURNAL_VAULT);
    return { success: true };
}

async function getStats(userId, filters) {
    filters = filters || {};

    var all = scanJournalFiles({
        date_from: filters.date_from,
        date_to: filters.date_to,
    });

    var entry_count = all.length;
    var mood_sum = 0;
    var mood_count = 0;
    var energy_sum = 0;
    var energy_count = 0;
    var entriesByType = { dump: 0, checkin: 0, reflection: 0 };

    for (var i = 0; i < all.length; i++) {
        var fm = all[i].frontmatter;
        if (fm.mood !== undefined && fm.mood !== null) {
            mood_sum += Number(fm.mood);
            mood_count++;
        }
        if (fm.energy !== undefined && fm.energy !== null) {
            energy_sum += Number(fm.energy);
            energy_count++;
        }
        var et = fm.entry_type || 'dump';
        if (entriesByType[et] !== undefined) {
            entriesByType[et]++;
        }
    }

    // Streak — jours consécutifs jusqu'à aujourd'hui
    var uniqueDates = [];
    var seenDates = {};
    for (var j = 0; j < all.length; j++) {
        var d = all[j].frontmatter.date;
        if (d && !seenDates[d]) {
            seenDates[d] = true;
            uniqueDates.push(d);
        }
    }
    uniqueDates.sort(function(a, b) { return b.localeCompare(a); }); // DESC

    var streak = 0;
    var today = new Date();
    today.setHours(0, 0, 0, 0);

    for (var k = 0; k < uniqueDates.length; k++) {
        var entryDate = new Date(uniqueDates[k] + 'T12:00:00');
        entryDate.setHours(0, 0, 0, 0);
        var expected = new Date(today);
        expected.setDate(today.getDate() - k);
        expected.setHours(0, 0, 0, 0);

        if (entryDate.getTime() === expected.getTime()) {
            streak++;
        } else {
            break;
        }
    }

    return {
        average_mood: mood_count > 0 ? Math.round((mood_sum / mood_count) * 10) / 10 : null,
        average_energy: energy_count > 0 ? Math.round((energy_sum / energy_count) * 10) / 10 : null,
        entry_count: entry_count,
        streak_days: streak,
        entries_by_type: entriesByType,
    };
}

module.exports = {
    getAll: getAll,
    getByUid: getByUid,
    create: create,
    update: update,
    delete: remove,
    getStats: getStats,
};
