// === AVANCER SIMPLEMENT — Vault Service ===
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const config = require('../../config');

// Lazy-load VaultLink to avoid circular deps at startup
let _VaultLink = null;
function getVaultLink() {
    if (!_VaultLink) {
        _VaultLink = require('../../models/VaultLink');
    }
    return _VaultLink;
}

// --- Path security ---

const VAULT_ROOT = path.resolve(config.vaultPath);

const IGNORED_NAMES = new Set(['.git', '.obsidian', '.trash', '.DS_Store', 'node_modules']);

function resolveSafe(relativePath) {
    if (!relativePath || typeof relativePath !== 'string') {
        throw { code: 400, message: 'Chemin requis' };
    }
    const resolved = path.resolve(VAULT_ROOT, relativePath);
    if (!resolved.startsWith(VAULT_ROOT + path.sep) && resolved !== VAULT_ROOT) {
        throw { code: 403, message: 'Path traversal interdit' };
    }
    return resolved;
}

function isIgnored(name) {
    return name.startsWith('.') || IGNORED_NAMES.has(name);
}

// --- File tree ---

function getTree(dirPath, depth, maxDepth) {
    dirPath = dirPath || '';
    depth = depth || 0;
    maxDepth = maxDepth || 10;
    if (depth > maxDepth) return [];

    const absoluteDir = dirPath ? resolveSafe(dirPath) : VAULT_ROOT;
    if (!fs.existsSync(absoluteDir) || !fs.statSync(absoluteDir).isDirectory()) {
        return [];
    }

    const entries = fs.readdirSync(absoluteDir, { withFileTypes: true });
    const folders = [];
    const files = [];

    for (const entry of entries) {
        if (isIgnored(entry.name)) continue;

        const relativePath = dirPath ? path.join(dirPath, entry.name) : entry.name;

        if (entry.isDirectory()) {
            folders.push({
                name: entry.name,
                path: relativePath,
                type: 'folder',
                children: getTree(relativePath, depth + 1, maxDepth),
            });
        } else if (entry.isFile()) {
            const stat = fs.statSync(path.join(absoluteDir, entry.name));
            files.push({
                name: entry.name,
                path: relativePath,
                type: 'file',
                size: stat.size,
                modified: stat.mtime.toISOString(),
            });
        }
    }

    folders.sort(function(a, b) { return a.name.localeCompare(b.name); });
    files.sort(function(a, b) { return a.name.localeCompare(b.name); });

    return folders.concat(files);
}

// --- Frontmatter parsing ---

function parseFrontmatter(rawContent) {
    const trimmed = rawContent.trimStart();
    if (!trimmed.startsWith('---')) {
        return { frontmatter: {}, content: rawContent };
    }

    const endIndex = trimmed.indexOf('---', 3);
    if (endIndex === -1) {
        return { frontmatter: {}, content: rawContent };
    }

    const yamlBlock = trimmed.substring(3, endIndex).trim();
    const rest = trimmed.substring(endIndex + 3).replace(/^\n+/, '');

    var frontmatter = {};
    try {
        frontmatter = yaml.load(yamlBlock) || {};
    } catch (e) {
        frontmatter = {};
    }

    return { frontmatter: frontmatter, content: rest };
}

function serializeFrontmatter(frontmatter, content) {
    const yamlStr = yaml.dump(frontmatter, {
        lineWidth: -1,
        quotingType: '"',
        forceQuotes: false,
        noRefs: true,
    });
    return '---\n' + yamlStr + '---\n\n' + content;
}

// --- File operations ---

function readFile(relativePath) {
    const resolved = resolveSafe(relativePath);

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        throw { code: 404, message: 'Fichier introuvable' };
    }

    const raw = fs.readFileSync(resolved, 'utf8');
    const stat = fs.statSync(resolved);
    const parsed = parseFrontmatter(raw);

    return {
        path: relativePath,
        content: parsed.content,
        frontmatter: parsed.frontmatter,
        lastModified: stat.mtime.toISOString(),
    };
}

function writeFile(relativePath, content, frontmatter, expectedLastModified) {
    const resolved = resolveSafe(relativePath);

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        throw { code: 404, message: 'Fichier introuvable' };
    }

    // Optimistic concurrency check
    if (expectedLastModified) {
        const currentMtime = fs.statSync(resolved).mtime.toISOString();
        if (currentMtime !== expectedLastModified) {
            return { conflict: true, lastModified: currentMtime };
        }
    }

    var updatedFrontmatter = Object.assign({}, frontmatter, {
        modified: new Date().toISOString().split('T')[0],
    });

    var serialized = serializeFrontmatter(updatedFrontmatter, content);
    fs.writeFileSync(resolved, serialized, 'utf8');

    var newStat = fs.statSync(resolved);
    return {
        success: true,
        lastModified: newStat.mtime.toISOString(),
    };
}

// Default frontmatter based on parent folder
var FOLDER_DEFAULTS = {
    '01-contenu/cours': { type: 'article', statut: 'brouillon', langue: 'fr' },
    '01-contenu/brouillons': { type: 'article', statut: 'brouillon', langue: 'fr' },
    '01-contenu/articles': { type: 'article', statut: 'en_cours', langue: 'fr' },
    '01-contenu/references': { type: 'référence', statut: 'prêt', langue: 'fr' },
    '01-contenu/posts': { type: 'article', statut: 'brouillon', langue: 'fr' },
    '01-contenu/lexique': { type: 'référence', statut: 'prêt', langue: 'fr' },
};
var DEFAULT_FM = { type: 'article', statut: 'brouillon', langue: 'fr' };

function getDefaultFrontmatter(relativePath) {
    var dir = path.dirname(relativePath);
    if (FOLDER_DEFAULTS[dir]) return Object.assign({}, FOLDER_DEFAULTS[dir]);
    var keys = Object.keys(FOLDER_DEFAULTS);
    for (var i = 0; i < keys.length; i++) {
        if (dir.startsWith(keys[i])) return Object.assign({}, FOLDER_DEFAULTS[keys[i]]);
    }
    return Object.assign({}, DEFAULT_FM);
}

function createFile(relativePath, content, frontmatter) {
    content = content || '';
    frontmatter = frontmatter || {};
    var resolved = resolveSafe(relativePath);

    if (fs.existsSync(resolved)) {
        throw { code: 409, message: 'Le fichier existe déjà' };
    }

    var parentDir = path.dirname(resolved);
    if (!fs.existsSync(parentDir)) {
        fs.mkdirSync(parentDir, { recursive: true });
    }

    var today = new Date().toISOString().split('T')[0];
    var defaults = getDefaultFrontmatter(relativePath);
    var mergedFrontmatter = Object.assign({}, defaults, frontmatter, {
        created: frontmatter.created || today,
        modified: today,
    });

    var serialized = serializeFrontmatter(mergedFrontmatter, content);
    fs.writeFileSync(resolved, serialized, 'utf8');

    return readFile(relativePath);
}

function deleteFile(relativePath) {
    var resolved = resolveSafe(relativePath);

    if (!fs.existsSync(resolved)) {
        throw { code: 404, message: 'Fichier introuvable' };
    }

    var stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
        var entries = fs.readdirSync(resolved);
        if (entries.length > 0) {
            throw { code: 400, message: 'Le dossier n\'est pas vide' };
        }
        fs.rmdirSync(resolved);
    } else {
        fs.unlinkSync(resolved);
    }

    return { success: true };
}

function createFolder(relativePath) {
    var resolved = resolveSafe(relativePath);

    if (fs.existsSync(resolved)) {
        throw { code: 409, message: 'Le dossier existe déjà' };
    }

    fs.mkdirSync(resolved, { recursive: true });
    return { success: true };
}

function renameItem(oldPath, newPath) {
    var resolvedOld = resolveSafe(oldPath);
    var resolvedNew = resolveSafe(newPath);

    if (!fs.existsSync(resolvedOld)) {
        throw { code: 404, message: 'Élément introuvable' };
    }

    if (fs.existsSync(resolvedNew)) {
        throw { code: 409, message: 'Un élément avec ce nom existe déjà' };
    }

    var newParent = path.dirname(resolvedNew);
    if (!fs.existsSync(newParent)) {
        fs.mkdirSync(newParent, { recursive: true });
    }

    fs.renameSync(resolvedOld, resolvedNew);
    return { success: true };
}

// --- Search ---

function collectMarkdownFiles(dirPath, results) {
    dirPath = dirPath || '';
    results = results || [];
    var absoluteDir = dirPath ? resolveSafe(dirPath) : VAULT_ROOT;
    if (!fs.existsSync(absoluteDir)) return results;

    var entries = fs.readdirSync(absoluteDir, { withFileTypes: true });

    for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (isIgnored(entry.name)) continue;

        var relativePath = dirPath ? path.join(dirPath, entry.name) : entry.name;

        if (entry.isDirectory()) {
            collectMarkdownFiles(relativePath, results);
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
            results.push(relativePath);
        }
    }

    return results;
}

function searchContent(query, maxResults) {
    maxResults = maxResults || 50;
    if (!query || query.length < 2) {
        return [];
    }

    var files = collectMarkdownFiles();
    var escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var results = [];

    for (var f = 0; f < files.length; f++) {
        var filePath = files[f];
        var resolved = resolveSafe(filePath);
        var raw;
        try {
            raw = fs.readFileSync(resolved, 'utf8');
        } catch (e) {
            continue;
        }

        var parsed = parseFrontmatter(raw);
        var lines = parsed.content.split('\n');
        var matches = [];

        for (var i = 0; i < lines.length; i++) {
            var lineRegex = new RegExp(escapedQuery, 'gi');
            if (lineRegex.test(lines[i])) {
                var contextParts = [];
                if (lines[i - 1]) contextParts.push(lines[i - 1].trim());
                contextParts.push(lines[i].trim());
                if (lines[i + 1]) contextParts.push(lines[i + 1].trim());

                matches.push({
                    line: i + 1,
                    text: lines[i].trim(),
                    context: contextParts.join(' … '),
                });
            }
        }

        if (matches.length > 0) {
            results.push({
                path: filePath,
                matches: matches,
                score: matches.length,
            });
        }
    }

    results.sort(function(a, b) {
        return b.score - a.score || a.path.localeCompare(b.path);
    });
    return results.slice(0, maxResults);
}

// --- Vault links (DB) ---

async function getLinks(filters) {
    var VaultLink = getVaultLink();
    var where = {};

    if (filters.entity_type && filters.entity_uid) {
        where.entity_type = filters.entity_type;
        where.entity_uid = filters.entity_uid;
    }
    if (filters.vault_path) {
        where.vault_path = filters.vault_path;
    }
    if (filters.user_id) {
        where.user_id = filters.user_id;
    }

    return VaultLink.findAll({ where: where, order: [['created_at', 'DESC']] });
}

async function createLink(data) {
    var VaultLink = getVaultLink();

    // Validate vault_path exists
    try {
        resolveSafe(data.vault_path);
    } catch (e) {
        throw { code: 400, message: 'Chemin vault invalide' };
    }

    var { nanoid } = require('nanoid');
    return VaultLink.create({
        uid: nanoid(16),
        vault_path: data.vault_path,
        entity_type: data.entity_type,
        entity_uid: data.entity_uid,
        label: data.label,
        user_id: data.user_id,
    });
}

async function deleteLink(uid, user_id) {
    var VaultLink = getVaultLink();
    var deleted = await VaultLink.destroy({ where: { uid: uid, user_id: user_id } });
    if (deleted === 0) {
        throw { code: 404, message: 'Lien introuvable' };
    }
    return { success: true };
}


// --- Arnold Classify (fire-and-forget via signal file) ---

function requestArnoldClassify(relativePath) {
    // Verify file exists
    resolveSafe(relativePath);

    // Write signal file in vault
    var signalDir = path.join(VAULT_ROOT, '.arnold');
    if (!fs.existsSync(signalDir)) {
        fs.mkdirSync(signalDir, { recursive: true });
    }
    var signalFile = path.join(signalDir, 'classify-' + Date.now() + '.json');
    var signal = {
        action: 'classify',
        path: relativePath,
        timestamp: new Date().toISOString(),
    };
    fs.writeFileSync(signalFile, JSON.stringify(signal, null, 2));

    return { sent: true, path: relativePath };
}

// Expose absolute path (for raw file serving)
function resolveFilePath(relativePath) {
    return resolveSafe(relativePath);
}

module.exports = {
    requestArnoldClassify: requestArnoldClassify,
    resolveFilePath: resolveFilePath,
    getTree: getTree,
    readFile: readFile,
    writeFile: writeFile,
    createFile: createFile,
    deleteFile: deleteFile,
    createFolder: createFolder,
    renameItem: renameItem,
    searchContent: searchContent,
    getLinks: getLinks,
    createLink: createLink,
    deleteLink: deleteLink,
    resolveSafe: resolveSafe,
    parseFrontmatter: parseFrontmatter,
    serializeFrontmatter: serializeFrontmatter,
};
