// === AVANCER SIMPLEMENT — Journal Service ===
'use strict';

const { nanoid } = require('nanoid');
const { Op, QueryTypes } = require('sequelize');

// Lazy-load JournalEntry pour éviter les dépendances circulaires
let _model = null;
function getModel() {
    if (!_model) {
        _model = require('../../models/JournalEntry');
    }
    return _model;
}

// Accès à sequelize et modèles upstream
function getDb() {
    return require('../../../models');
}

// --- Helpers tags ---

async function getOrCreateTag(db, name, userId) {
    const trimmed = name.trim().toLowerCase();
    if (!trimmed) return null;

    var [tag] = await db.Tag.findOrCreate({
        where: { name: trimmed, user_id: userId },
        defaults: { name: trimmed, user_id: userId },
    });
    return tag;
}

async function getEntryTags(db, entryId) {
    var rows = await db.sequelize.query(
        'SELECT t.name FROM tags t INNER JOIN as_journal_entry_tags jt ON jt.tag_id = t.id WHERE jt.journal_entry_id = :entryId',
        { replacements: { entryId }, type: QueryTypes.SELECT }
    );
    return rows.map(function(r) { return r.name; });
}

async function setEntryTags(db, entryId, tagNames, userId) {
    // Supprimer les anciens liens
    await db.sequelize.query(
        'DELETE FROM as_journal_entry_tags WHERE journal_entry_id = :entryId',
        { replacements: { entryId }, type: QueryTypes.DELETE }
    );

    if (!tagNames || tagNames.length === 0) return;

    for (var i = 0; i < tagNames.length; i++) {
        var tag = await getOrCreateTag(db, tagNames[i], userId);
        if (!tag) continue;
        try {
            await db.sequelize.query(
                'INSERT INTO as_journal_entry_tags (journal_entry_id, tag_id) VALUES (:entryId, :tagId)',
                { replacements: { entryId, tagId: tag.id }, type: QueryTypes.INSERT }
            );
        } catch (e) {
            // Ignorer les doublons
        }
    }
}

function formatEntry(entry, tags) {
    return {
        uid: entry.uid,
        date: entry.date,
        content: entry.content,
        mood: entry.mood,
        energy: entry.energy,
        entry_type: entry.entry_type,
        area_id: entry.area_id,
        source_vault_path: entry.source_vault_path,
        tags: tags || [],
        created_at: entry.created_at,
        updated_at: entry.updated_at,
    };
}

// --- API publique ---

async function getAll(userId, filters) {
    filters = filters || {};
    var JournalEntry = getModel();
    var db = getDb();

    var where = { user_id: userId };

    if (filters.date_from) {
        where.date = where.date || {};
        where.date[Op.gte] = filters.date_from;
    }
    if (filters.date_to) {
        where.date = where.date || {};
        where.date[Op.lte] = filters.date_to;
    }
    if (filters.area_id) {
        where.area_id = filters.area_id;
    }
    if (filters.entry_type) {
        where.entry_type = filters.entry_type;
    }
    if (filters.q) {
        where.content = { [Op.like]: '%' + filters.q + '%' };
    }

    var limit = parseInt(filters.limit) || 50;
    var offset = parseInt(filters.offset) || 0;

    var entries = await JournalEntry.findAll({
        where: where,
        order: [['date', 'DESC'], ['created_at', 'DESC']],
        limit: limit,
        offset: offset,
    });

    var total = await JournalEntry.count({ where: where });

    var result = [];
    for (var i = 0; i < entries.length; i++) {
        var tags = await getEntryTags(db, entries[i].id);
        result.push(formatEntry(entries[i], tags));
    }

    return { entries: result, total: total, limit: limit, offset: offset };
}

async function getByUid(userId, uid) {
    var JournalEntry = getModel();
    var db = getDb();

    var entry = await JournalEntry.findOne({ where: { uid: uid, user_id: userId } });
    if (!entry) throw { code: 404, message: 'Entrée introuvable' };

    var tags = await getEntryTags(db, entry.id);
    return formatEntry(entry, tags);
}

async function create(userId, data) {
    var JournalEntry = getModel();
    var db = getDb();

    if (!data.content || !data.content.trim()) {
        throw { code: 400, message: 'Le contenu est requis' };
    }

    var today = new Date().toISOString().split('T')[0];

    var entry = await JournalEntry.create({
        uid: nanoid(16),
        user_id: userId,
        date: data.date || today,
        content: data.content,
        mood: data.mood !== undefined ? data.mood : null,
        energy: data.energy !== undefined ? data.energy : null,
        entry_type: data.entry_type || 'dump',
        area_id: data.area_id || null,
        source_vault_path: data.source_vault_path || null,
    });

    // Tags
    if (data.tags && data.tags.length > 0) {
        await setEntryTags(db, entry.id, data.tags, userId);
    }

    // VaultLink si source_vault_path fourni
    if (data.source_vault_path) {
        try {
            var VaultLink = require('../../models/VaultLink');
            await VaultLink.create({
                uid: nanoid(16),
                vault_path: data.source_vault_path,
                entity_type: 'note',
                entity_uid: entry.uid,
                label: 'Journal',
                user_id: userId,
            });
        } catch (e) {
            // Non-bloquant
            console.warn('[AS] Journal: échec création VaultLink', e.message);
        }
    }

    var tags = await getEntryTags(db, entry.id);
    return formatEntry(entry, tags);
}

async function update(userId, uid, data) {
    var JournalEntry = getModel();
    var db = getDb();

    var entry = await JournalEntry.findOne({ where: { uid: uid, user_id: userId } });
    if (!entry) throw { code: 404, message: 'Entrée introuvable' };

    var updates = {};
    if (data.content !== undefined) updates.content = data.content;
    if (data.date !== undefined) updates.date = data.date;
    if (data.mood !== undefined) updates.mood = data.mood;
    if (data.energy !== undefined) updates.energy = data.energy;
    if (data.entry_type !== undefined) updates.entry_type = data.entry_type;
    if (data.area_id !== undefined) updates.area_id = data.area_id;

    await entry.update(updates);

    if (data.tags !== undefined) {
        await setEntryTags(db, entry.id, data.tags, userId);
    }

    var tags = await getEntryTags(db, entry.id);
    return formatEntry(entry, tags);
}

async function remove(userId, uid) {
    var JournalEntry = getModel();

    var deleted = await JournalEntry.destroy({ where: { uid: uid, user_id: userId } });
    if (deleted === 0) throw { code: 404, message: 'Entrée introuvable' };

    return { success: true };
}

async function getStats(userId, filters) {
    filters = filters || {};
    var db = getDb();

    var dateWhere = '';
    var replacements = { userId: userId };

    if (filters.date_from) {
        dateWhere += ' AND date >= :dateFrom';
        replacements.dateFrom = filters.date_from;
    }
    if (filters.date_to) {
        dateWhere += ' AND date <= :dateTo';
        replacements.dateTo = filters.date_to;
    }

    // Moyennes mood/energy + count
    var statsRows = await db.sequelize.query(
        'SELECT ' +
        '  AVG(CASE WHEN mood IS NOT NULL THEN mood END) as avg_mood, ' +
        '  AVG(CASE WHEN energy IS NOT NULL THEN energy END) as avg_energy, ' +
        '  COUNT(*) as entry_count ' +
        'FROM as_journal_entries ' +
        'WHERE user_id = :userId' + dateWhere,
        { replacements: replacements, type: QueryTypes.SELECT }
    );
    var statsRow = statsRows[0] || {};

    // Répartition par entry_type
    var typeRows = await db.sequelize.query(
        'SELECT entry_type, COUNT(*) as cnt ' +
        'FROM as_journal_entries ' +
        'WHERE user_id = :userId' + dateWhere + ' ' +
        'GROUP BY entry_type',
        { replacements: replacements, type: QueryTypes.SELECT }
    );

    var entriesByType = { dump: 0, checkin: 0, reflection: 0 };
    for (var i = 0; i < typeRows.length; i++) {
        var row = typeRows[i];
        if (entriesByType[row.entry_type] !== undefined) {
            entriesByType[row.entry_type] = parseInt(row.cnt) || 0;
        }
    }

    // Streak — jours consécutifs jusqu'à aujourd'hui
    var allDates = await db.sequelize.query(
        'SELECT DISTINCT date FROM as_journal_entries WHERE user_id = :userId ORDER BY date DESC',
        { replacements: { userId: userId }, type: QueryTypes.SELECT }
    );

    var streak = 0;
    var today = new Date();
    today.setHours(0, 0, 0, 0);

    for (var j = 0; j < allDates.length; j++) {
        var d = new Date(allDates[j].date);
        d.setHours(0, 0, 0, 0);
        var expected = new Date(today);
        expected.setDate(today.getDate() - j);
        expected.setHours(0, 0, 0, 0);

        if (d.getTime() === expected.getTime()) {
            streak++;
        } else {
            break;
        }
    }

    return {
        average_mood: statsRow.avg_mood !== null ? Math.round(parseFloat(statsRow.avg_mood) * 10) / 10 : null,
        average_energy: statsRow.avg_energy !== null ? Math.round(parseFloat(statsRow.avg_energy) * 10) / 10 : null,
        entry_count: parseInt(statsRow.entry_count) || 0,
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
