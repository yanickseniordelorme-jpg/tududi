// === AVANCER SIMPLEMENT — Global Tags Service ===
// Agrège les tags de toutes les sources : DB (tâches, projets, notes) + vaults (frontmatter)
'use strict';

const path = require('path');
const fs = require('fs');
const vaultService = require('../vault/service');

// Cache en mémoire avec TTL
let _cache = null;
let _cacheTime = 0;
const CACHE_TTL_MS = 30 * 1000; // 30 secondes

/**
 * Collecter les tags depuis la DB (tâches, projets, notes)
 */
async function getDbTags(userId) {
    if (!userId) return {};
    const db = require('../../../models');
    const { Tag, Task, Project, Note } = db;

    const tags = await Tag.findAll({
        where: { user_id: userId },
        include: [
            { model: Task, attributes: ['uid', 'name'], through: { attributes: [] } },
            { model: Project, attributes: ['uid', 'name'], through: { attributes: [] } },
            { model: Note, attributes: ['uid', 'title'], through: { attributes: [] } },
        ],
    });

    const result = {};

    for (const tag of tags) {
        const name = tag.name.toLowerCase().trim();
        if (!result[name]) {
            result[name] = { name: name, sources: {}, items: {} };
        }

        const tasks = tag.Tasks || [];
        const projects = tag.Projects || [];
        const notes = tag.Notes || [];

        if (tasks.length > 0) {
            result[name].sources.tasks = (result[name].sources.tasks || 0) + tasks.length;
            result[name].items.tasks = (result[name].items.tasks || []).concat(
                tasks.map(t => ({ uid: t.uid, name: t.name }))
            );
        }
        if (projects.length > 0) {
            result[name].sources.projects = (result[name].sources.projects || 0) + projects.length;
            result[name].items.projects = (result[name].items.projects || []).concat(
                projects.map(p => ({ uid: p.uid, name: p.name }))
            );
        }
        if (notes.length > 0) {
            result[name].sources.notes = (result[name].sources.notes || 0) + notes.length;
            result[name].items.notes = (result[name].items.notes || []).concat(
                notes.map(n => ({ uid: n.uid, title: n.title }))
            );
        }
    }

    return result;
}

/**
 * Collecter les tags depuis un vault (frontmatter)
 */
function getVaultTags(vaultName) {
    const result = {};

    let files;
    try {
        files = vaultService.collectMarkdownFiles('', [], vaultName);
    } catch (e) {
        return result;
    }

    const vaultRoot = vaultService.getVaultRoot(vaultName);

    for (const filePath of files) {
        let raw;
        try {
            raw = fs.readFileSync(path.join(vaultRoot, filePath), 'utf8');
        } catch (e) {
            continue;
        }

        const parsed = vaultService.parseFrontmatter(raw);
        const fm = parsed.frontmatter || {};

        // Tags dans frontmatter — peut être 'tags' ou 'thèmes'
        let tags = [];
        if (Array.isArray(fm.tags)) tags = tags.concat(fm.tags);
        if (Array.isArray(fm.thèmes)) tags = tags.concat(fm.thèmes);

        const sourceKey = 'vault-' + vaultName;

        for (const rawTag of tags) {
            const name = String(rawTag).toLowerCase().trim();
            if (!name) continue;

            if (!result[name]) {
                result[name] = { name: name, sources: {}, items: {} };
            }

            result[name].sources[sourceKey] = (result[name].sources[sourceKey] || 0) + 1;
            if (!result[name].items[sourceKey]) result[name].items[sourceKey] = [];
            result[name].items[sourceKey].push({
                vault: vaultName,
                path: filePath,
                title: fm.title || path.basename(filePath, '.md'),
            });
        }
    }

    return result;
}

/**
 * Fusionner deux maps de tags
 */
function mergeTags(target, source) {
    for (const name in source) {
        if (!target[name]) {
            target[name] = source[name];
        } else {
            // Fusionner sources
            for (const srcKey in source[name].sources) {
                target[name].sources[srcKey] = (target[name].sources[srcKey] || 0) + source[name].sources[srcKey];
            }
            // Fusionner items
            for (const srcKey in source[name].items) {
                target[name].items[srcKey] = (target[name].items[srcKey] || []).concat(source[name].items[srcKey]);
            }
        }
    }
    return target;
}

/**
 * Obtenir tous les tags globaux (avec cache)
 */
async function getAllGlobal(userId, forceRefresh) {
    const now = Date.now();

    if (!forceRefresh && _cache && (now - _cacheTime) < CACHE_TTL_MS) {
        return _cache;
    }

    // Collecter depuis toutes les sources en parallèle
    const [dbTags, contenuTags, persoTags] = await Promise.all([
        getDbTags(userId),
        Promise.resolve(getVaultTags('contenu')),
        Promise.resolve(getVaultTags('perso')),
    ]);

    let merged = {};
    mergeTags(merged, dbTags);
    mergeTags(merged, contenuTags);
    mergeTags(merged, persoTags);

    // Convertir en array trié par nombre total d'occurrences DESC
    const result = Object.values(merged).sort((a, b) => {
        const countA = Object.values(a.sources).reduce((sum, n) => sum + n, 0);
        const countB = Object.values(b.sources).reduce((sum, n) => sum + n, 0);
        return countB - countA;
    });

    _cache = result;
    _cacheTime = now;

    return result;
}

/**
 * Obtenir un tag spécifique avec tous ses items
 */
async function getByName(userId, tagName) {
    const all = await getAllGlobal(userId);
    const normalized = tagName.toLowerCase().trim();

    const found = all.find(t => t.name === normalized);
    if (!found) {
        throw { code: 404, message: 'Tag introuvable: ' + tagName };
    }

    return found;
}

/**
 * Invalider le cache (à appeler après write vault / CRUD tasks)
 */
function invalidateCache() {
    _cache = null;
    _cacheTime = 0;
}

module.exports = {
    getAllGlobal,
    getByName,
    invalidateCache,
};
