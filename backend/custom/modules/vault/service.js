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

const VAULT_WHITELIST = ['contenu', 'reseaux', 'perso'];

function getVaultRoot(vaultName) {
    var name = vaultName || 'contenu';
    if (!VAULT_WHITELIST.includes(name)) {
        throw { code: 400, message: 'Vault invalide : doit être contenu, reseaux ou perso' };
    }
    if (name === 'perso') {
        return path.resolve(config.vaultPersoPath);
    }
    if (name === 'reseaux') {
        return path.resolve(config.vaultReseauxPath);
    }
    return path.resolve(config.vaultPath);
}

const IGNORED_NAMES = new Set(['.git', '.obsidian', '.trash', '.DS_Store', 'node_modules']);

function resolveSafe(relativePath, vaultName) {
    if (!relativePath || typeof relativePath !== 'string') {
        throw { code: 400, message: 'Chemin requis' };
    }
    var vaultRoot = getVaultRoot(vaultName);
    var resolved = path.resolve(vaultRoot, relativePath);
    if (!resolved.startsWith(vaultRoot + path.sep) && resolved !== vaultRoot) {
        throw { code: 403, message: 'Path traversal interdit' };
    }
    return resolved;
}

function isIgnored(name) {
    return name.startsWith('.') || IGNORED_NAMES.has(name);
}

// --- File tree ---

function getTree(dirPath, depth, maxDepth, vaultName) {
    dirPath = dirPath || '';
    depth = depth || 0;
    maxDepth = maxDepth || 10;
    if (depth > maxDepth) return [];

    var vaultRoot = getVaultRoot(vaultName);
    var absoluteDir = dirPath ? resolveSafe(dirPath, vaultName) : vaultRoot;
    if (!fs.existsSync(absoluteDir) || !fs.statSync(absoluteDir).isDirectory()) {
        return [];
    }

    var entries = fs.readdirSync(absoluteDir, { withFileTypes: true });
    var folders = [];
    var files = [];

    for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (isIgnored(entry.name)) continue;

        var relativePath = dirPath ? path.join(dirPath, entry.name) : entry.name;

        if (entry.isDirectory()) {
            folders.push({
                name: entry.name,
                path: relativePath,
                type: 'folder',
                children: getTree(relativePath, depth + 1, maxDepth, vaultName),
            });
        } else if (entry.isFile()) {
            var stat = fs.statSync(path.join(absoluteDir, entry.name));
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
    var trimmed = rawContent.trimStart();
    if (!trimmed.startsWith('---')) {
        return { frontmatter: {}, content: rawContent };
    }

    var endIndex = trimmed.indexOf('---', 3);
    if (endIndex === -1) {
        return { frontmatter: {}, content: rawContent };
    }

    var yamlBlock = trimmed.substring(3, endIndex).trim();
    var rest = trimmed.substring(endIndex + 3).replace(/^\n+/, '');

    var frontmatter = {};
    try {
        frontmatter = yaml.load(yamlBlock) || {};
    } catch (e) {
        frontmatter = {};
    }

    return { frontmatter: frontmatter, content: rest };
}

function serializeFrontmatter(frontmatter, content) {
    var yamlStr = yaml.dump(frontmatter, {
        lineWidth: -1,
        quotingType: '"',
        forceQuotes: false,
        noRefs: true,
    });
    return '---\n' + yamlStr + '---\n\n' + content;
}

// --- File operations ---

function readFile(relativePath, vaultName) {
    var resolved = resolveSafe(relativePath, vaultName);

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        throw { code: 404, message: 'Fichier introuvable' };
    }

    var raw = fs.readFileSync(resolved, 'utf8');
    var stat = fs.statSync(resolved);
    var parsed = parseFrontmatter(raw);

    return {
        path: relativePath,
        content: parsed.content,
        frontmatter: parsed.frontmatter,
        lastModified: stat.mtime.toISOString(),
    };
}

function writeFile(relativePath, content, frontmatter, expectedLastModified, vaultName) {
    var resolved = resolveSafe(relativePath, vaultName);

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        throw { code: 404, message: 'Fichier introuvable' };
    }

    // Optimistic concurrency check
    if (expectedLastModified) {
        var currentMtime = fs.statSync(resolved).mtime.toISOString();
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

function createFile(relativePath, content, frontmatter, vaultName) {
    content = content || '';
    frontmatter = frontmatter || {};
    var resolved = resolveSafe(relativePath, vaultName);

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

    return readFile(relativePath, vaultName);
}

function deleteFile(relativePath, vaultName) {
    var resolved = resolveSafe(relativePath, vaultName);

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

function createFolder(relativePath, vaultName) {
    var resolved = resolveSafe(relativePath, vaultName);

    if (fs.existsSync(resolved)) {
        throw { code: 409, message: 'Le dossier existe déjà' };
    }

    fs.mkdirSync(resolved, { recursive: true });
    return { success: true };
}

function renameItem(oldPath, newPath, vaultName) {
    var resolvedOld = resolveSafe(oldPath, vaultName);
    var resolvedNew = resolveSafe(newPath, vaultName);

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

function collectMarkdownFiles(dirPath, results, vaultName) {
    dirPath = dirPath || '';
    results = results || [];
    var vaultRoot = getVaultRoot(vaultName);
    var absoluteDir = dirPath ? resolveSafe(dirPath, vaultName) : vaultRoot;
    if (!fs.existsSync(absoluteDir)) return results;

    var entries = fs.readdirSync(absoluteDir, { withFileTypes: true });

    for (var i = 0; i < entries.length; i++) {
        var entry = entries[i];
        if (isIgnored(entry.name)) continue;

        var relativePath = dirPath ? path.join(dirPath, entry.name) : entry.name;

        if (entry.isDirectory()) {
            collectMarkdownFiles(relativePath, results, vaultName);
        } else if (entry.isFile() && entry.name.endsWith('.md')) {
            results.push(relativePath);
        }
    }

    return results;
}

function searchContent(query, maxResults, vaultName) {
    maxResults = maxResults || 50;
    if (!query || query.length < 2) {
        return [];
    }

    var files = collectMarkdownFiles('', [], vaultName);
    var escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var results = [];

    for (var f = 0; f < files.length; f++) {
        var filePath = files[f];
        var resolved = resolveSafe(filePath, vaultName);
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

    // Validate vault_path exists (use contenu vault by default for links)
    try {
        resolveSafe(data.vault_path, data.vault || 'contenu');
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


// --- Arnold Classify (Gemini Flash) ---

var GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

async function classifyFile(relativePath, vaultName) {
    if (!GEMINI_API_KEY) {
        throw { code: 500, message: 'GEMINI_API_KEY non configurée' };
    }

    // Read file
    var fileData = readFile(relativePath, vaultName);
    var content = fileData.content || '';
    var existingFm = fileData.frontmatter || {};
    var contentPreview = content.substring(0, 3000);

    // Get linked entities (best effort)
    var linkedEntities = '';
    try {
        var links = await getLinks({ vault_path: relativePath }, null);
        linkedEntities = links.map(function(l) {
            return l.entity_type + ': ' + (l.label || l.entity_uid);
        }).join(', ');
    } catch(e) {}

    var prompt = 'Tu es Arnold, assistant d\'organisation de contenu pour Avancer Simplement (thérapie/relation d\'aide).\n\n'
        + 'Analyse ce fichier vault et retourne un JSON avec les métadonnées.\n\n'
        + 'FICHIER: ' + relativePath + '\n'
        + 'CONTENU (extrait):\n' + contentPreview + '\n\n'
        + 'LIENS TUDUDI: ' + (linkedEntities || 'aucun') + '\n'
        + 'FRONTMATTER EXISTANT: ' + JSON.stringify(existingFm) + '\n\n'
        + 'DOSSIERS:\n'
        + '- 01-contenu/articles : articles de blog, textes de fond\n'
        + '- 01-contenu/brouillons : contenu en cours de rédaction\n'
        + '- 01-contenu/posts : posts réseaux sociaux (courts)\n'
        + '- 01-contenu/references : docs de référence, guides, prompts\n'
        + '- 01-contenu/cours : matériel de formation\n'
        + '- 01-contenu/lexique : définitions, glossaires\n'
        + '- _triage : fichiers inclassables ou à revoir\n\n'
        + 'TYPES: article, vidéo, plan, référence, méthode, prompt, liste\n'
        + 'STATUTS: brouillon, en_cours, prêt, publié, dépassé\n'
        + 'LANGUES: fr, en\n\n'
        + 'Retourne UNIQUEMENT un JSON valide (pas de markdown, pas de texte autour):\n'
        + '{"type":"...","statut":"...","langue":"...","tags":["tag1","tag2"],"notes_arnold":"1-2 phrases utiles","target_folder":"dossier/cible"}\n\n'
        + 'Règles:\n'
        + '- Tags en kebab-case, 2-5 tags pertinents\n'
        + '- Contenu vide/court → statut brouillon, target_folder _triage\n'
        + '- notes_arnold = observation utile, pas un résumé\n'
        + '- Garde les valeurs existantes si déjà correctes';

    // Call Gemini
    var https = require('https');
    var url = '/v1beta/models/gemini-2.5-flash:generateContent?key=' + GEMINI_API_KEY;
    var response = await new Promise(function(resolve, reject) {
        var body = JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
        });
        var options = {
            hostname: 'generativelanguage.googleapis.com',
            path: url,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
            },
        };
        var req = https.request(options, function(res) {
            var data = '';
            res.on('data', function(chunk) { data += chunk; });
            res.on('end', function() {
                try { resolve(JSON.parse(data)); }
                catch(e) { reject(new Error('Réponse Gemini invalide')); }
            });
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });

    if (response.error) {
        throw { code: 502, message: 'Gemini: ' + (response.error.message || 'erreur') };
    }

    var rawText = response.candidates[0].content.parts[0].text.trim();
    rawText = rawText.replace(/^```json\n?/, '').replace(/\n?```$/, '').trim();
    var classification;
    try { classification = JSON.parse(rawText); }
    catch(e) { throw { code: 502, message: 'JSON invalide: ' + rawText.substring(0, 200) }; }

    return classification;
}

async function applyClassification(relativePath, classification, vaultName) {
    // 1. Update frontmatter
    var fileData = readFile(relativePath, vaultName);
    var content = fileData.content || '';
    var fm = fileData.frontmatter || {};

    if (classification.type) fm.type = classification.type;
    if (classification.statut) fm.statut = classification.statut;
    if (classification.langue) fm.langue = classification.langue;
    if (classification.tags && classification.tags.length > 0) fm.thèmes = classification.tags;
    if (classification.notes_arnold) fm.notes_arnold = classification.notes_arnold;
    fm.modified = new Date().toISOString().split('T')[0];

    writeFile(relativePath, content, fm, undefined, vaultName);

    // 2. Move if needed
    var targetFolder = classification.target_folder || '_triage';
    var currentFolder = relativePath.includes('/') ? relativePath.substring(0, relativePath.lastIndexOf('/')) : '';
    var fileName = relativePath.includes('/') ? relativePath.substring(relativePath.lastIndexOf('/') + 1) : relativePath;
    var newPath = targetFolder + '/' + fileName;

    var moved = false;
    if (currentFolder !== targetFolder && relativePath !== newPath) {
        var targetAbsolute = resolveSafe(targetFolder, vaultName);
        if (!fs.existsSync(targetAbsolute)) {
            fs.mkdirSync(targetAbsolute, { recursive: true });
        }
        var newAbsolute = resolveSafe(newPath, vaultName);
        if (fs.existsSync(newAbsolute)) {
            var base = fileName.replace(/\.md$/, '');
            newPath = targetFolder + '/' + base + '-' + Date.now() + '.md';
        }
        renameItem(relativePath, newPath, vaultName);

        // Update vault links
        try {
            var VaultLink = getVaultLink();
            await VaultLink.update({ vault_path: newPath }, { where: { vault_path: relativePath } });
        } catch(e) {}

        moved = true;
    }

    return {
        frontmatter: fm,
        moved: moved,
        oldPath: relativePath,
        newPath: moved ? newPath : relativePath,
        classification: classification,
    };
}

// Expose absolute path (for raw file serving)
function resolveFilePath(relativePath, vaultName) {
    return resolveSafe(relativePath, vaultName);
}

module.exports = {
    classifyFile: classifyFile,
    applyClassification: applyClassification,
    resolveFilePath: resolveFilePath,
    getVaultRoot: getVaultRoot,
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
    collectMarkdownFiles: collectMarkdownFiles,
};
