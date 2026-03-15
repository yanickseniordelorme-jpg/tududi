// === AVANCER SIMPLEMENT — Vault Controller ===
'use strict';

var service = require('./service');
var projectFolders = require('./projectFolders');
var logService = require('../../../services/logService');
var globalTagsService = require('../tags/service');

function handleError(res, err) {
    if (err && err.code && typeof err.code === 'number') {
        return res.status(err.code).json({ error: err.message });
    }
    logService.logError('[AS] Vault controller error:', err);
    return res.status(500).json({ error: 'Erreur interne' });
}

// Extraire le vaultName depuis req (query ou body), défaut 'contenu'
function getVaultName(req) {
    var v = (req.query && req.query.vault) || (req.body && req.body.vault) || 'contenu';
    return v;
}

// POST /vault/classify — Arnold classification via Gemini
async function classifyVault(req, res) {
    try {
        var filePath = req.body.path;
        var vaultName = getVaultName(req);
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }

        var classification = await service.classifyFile(filePath, vaultName);
        var result = await service.applyClassification(filePath, classification, vaultName);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/file/raw?path=...&vault=... — serve raw file (images, etc.)
function getRawFile(req, res) {
    try {
        var filePath = req.query.path;
        var vaultName = getVaultName(req);
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var fullPath = service.resolveFilePath(filePath, vaultName);
        res.sendFile(fullPath);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/tree?vault=contenu|perso
function getTree(req, res) {
    try {
        var vaultName = getVaultName(req);
        var tree = service.getTree('', 0, 10, vaultName);
        res.json(tree);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/file?path=...&vault=...
function getFile(req, res) {
    try {
        var filePath = req.query.path;
        var vaultName = getVaultName(req);
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var file = service.readFile(filePath, vaultName);
        res.json(file);
    } catch (err) {
        handleError(res, err);
    }
}

// PUT /vault/file?path=...&vault=...
function updateFile(req, res) {
    try {
        var filePath = req.query.path;
        var vaultName = getVaultName(req);
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var body = req.body || {};
        var result = service.writeFile(
            filePath,
            body.content,
            body.frontmatter || {},
            body.lastModified,
            vaultName
        );
        if (result.conflict) {
            return res.status(409).json({ conflict: true, lastModified: result.lastModified });
        }
        globalTagsService.invalidateCache();
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /vault/file
function createFile(req, res) {
    try {
        var body = req.body || {};
        var vaultName = getVaultName(req);
        if (!body.path) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var file = service.createFile(body.path, body.content, body.frontmatter, vaultName);
        globalTagsService.invalidateCache();
        res.status(201).json(file);
    } catch (err) {
        handleError(res, err);
    }
}

// DELETE /vault/file?path=...&vault=...
function deleteFile(req, res) {
    try {
        var filePath = req.query.path;
        var vaultName = getVaultName(req);
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var result = service.deleteFile(filePath, vaultName);
        globalTagsService.invalidateCache();
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /vault/folder
function createFolder(req, res) {
    try {
        var body = req.body || {};
        var vaultName = getVaultName(req);
        if (!body.path) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var result = service.createFolder(body.path, vaultName);
        res.status(201).json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// PATCH /vault/rename
function renameItem(req, res) {
    try {
        var body = req.body || {};
        var vaultName = getVaultName(req);
        if (!body.oldPath || !body.newPath) {
            return res.status(400).json({ error: 'Paramètres "oldPath" et "newPath" requis' });
        }
        var result = service.renameItem(body.oldPath, body.newPath, vaultName);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/search?q=...&vault=...
function searchContent(req, res) {
    try {
        var query = req.query.q;
        var vaultName = getVaultName(req);
        if (!query) {
            return res.status(400).json({ error: 'Paramètre "q" requis' });
        }
        var results = service.searchContent(query, 50, vaultName);
        res.json(results);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/links?entity_type=...&entity_uid=... OU ?vault_path=...
async function getLinks(req, res) {
    try {
        var userId = req.currentUser ? req.currentUser.id : null;
        var links = await service.getLinks({
            entity_type: req.query.entity_type,
            entity_uid: req.query.entity_uid,
            vault_path: req.query.vault_path,
            user_id: userId,
        });
        res.json(links);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /vault/links
async function createLink(req, res) {
    try {
        var userId = req.currentUser ? req.currentUser.id : null;
        if (!userId) {
            return res.status(401).json({ error: 'Non authentifié' });
        }
        var body = req.body || {};
        if (!body.vault_path || !body.entity_type || !body.entity_uid) {
            return res.status(400).json({ error: 'vault_path, entity_type et entity_uid requis' });
        }
        var link = await service.createLink({
            vault_path: body.vault_path,
            entity_type: body.entity_type,
            entity_uid: body.entity_uid,
            label: body.label,
            user_id: userId,
        });
        res.status(201).json(link);
    } catch (err) {
        handleError(res, err);
    }
}

// DELETE /vault/links/:uid
async function deleteLink(req, res) {
    try {
        var userId = req.currentUser ? req.currentUser.id : null;
        if (!userId) {
            return res.status(401).json({ error: 'Non authentifié' });
        }
        var result = await service.deleteLink(req.params.uid, userId);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /vault/project-note/:projectUid
async function createProjectNote(req, res) {
    try {
        var userId = req.currentUser ? req.currentUser.id : null;
        if (!userId) {
            return res.status(401).json({ error: 'Non authentifié' });
        }
        var title = req.body && req.body.title;
        if (!title) {
            return res.status(400).json({ error: 'Paramètre "title" requis' });
        }
        var result = await projectFolders.createProjectNote(req.params.projectUid, title, userId);
        res.status(201).json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /vault/task-note/:taskUid
async function createTaskNote(req, res) {
    try {
        var userId = req.currentUser ? req.currentUser.id : null;
        if (!userId) {
            return res.status(401).json({ error: 'Non authentifié' });
        }
        var title = req.body && req.body.title;
        if (!title) {
            return res.status(400).json({ error: 'Paramètre "title" requis' });
        }
        var result = await projectFolders.createTaskNote(req.params.taskUid, title, userId);
        res.status(201).json(result);
    } catch (err) {
        handleError(res, err);
    }
}

module.exports = {
    classifyVault: classifyVault,
    getRawFile: getRawFile,
    getTree: getTree,
    getFile: getFile,
    updateFile: updateFile,
    createFile: createFile,
    deleteFile: deleteFile,
    createFolder: createFolder,
    renameItem: renameItem,
    searchContent: searchContent,
    getLinks: getLinks,
    createLink: createLink,
    deleteLink: deleteLink,
    createProjectNote: createProjectNote,
    createTaskNote: createTaskNote,
};
