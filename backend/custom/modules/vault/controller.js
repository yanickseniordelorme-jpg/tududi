// === AVANCER SIMPLEMENT — Vault Controller ===
'use strict';

var service = require('./service');
var logService = require('../../../services/logService');

function handleError(res, err) {
    if (err && err.code && typeof err.code === 'number') {
        return res.status(err.code).json({ error: err.message });
    }
    logService.logError('[AS] Vault controller error:', err);
    return res.status(500).json({ error: 'Erreur interne' });
}


// POST /vault/classify — Arnold classification via Gemini
async function classifyVault(req, res) {
    try {
        var filePath = req.body.path;
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }

        var classification = await service.classifyFile(filePath);
        var result = await service.applyClassification(filePath, classification);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/file/raw?path=... — serve raw file (images, etc.)
function getRawFile(req, res) {
    try {
        var filePath = req.query.path;
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var fullPath = service.resolveFilePath(filePath);
        res.sendFile(fullPath);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/tree
function getTree(req, res) {
    try {
        var tree = service.getTree();
        res.json(tree);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/file?path=...
function getFile(req, res) {
    try {
        var filePath = req.query.path;
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var file = service.readFile(filePath);
        res.json(file);
    } catch (err) {
        handleError(res, err);
    }
}

// PUT /vault/file?path=...
function updateFile(req, res) {
    try {
        var filePath = req.query.path;
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var body = req.body || {};
        var result = service.writeFile(
            filePath,
            body.content,
            body.frontmatter || {},
            body.lastModified
        );
        if (result.conflict) {
            return res.status(409).json({ conflict: true, lastModified: result.lastModified });
        }
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /vault/file
function createFile(req, res) {
    try {
        var body = req.body || {};
        if (!body.path) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var file = service.createFile(body.path, body.content, body.frontmatter);
        res.status(201).json(file);
    } catch (err) {
        handleError(res, err);
    }
}

// DELETE /vault/file?path=...
function deleteFile(req, res) {
    try {
        var filePath = req.query.path;
        if (!filePath) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var result = service.deleteFile(filePath);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /vault/folder
function createFolder(req, res) {
    try {
        var body = req.body || {};
        if (!body.path) {
            return res.status(400).json({ error: 'Paramètre "path" requis' });
        }
        var result = service.createFolder(body.path);
        res.status(201).json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// PATCH /vault/rename
function renameItem(req, res) {
    try {
        var body = req.body || {};
        if (!body.oldPath || !body.newPath) {
            return res.status(400).json({ error: 'Paramètres "oldPath" et "newPath" requis' });
        }
        var result = service.renameItem(body.oldPath, body.newPath);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /vault/search?q=...
function searchContent(req, res) {
    try {
        var query = req.query.q;
        if (!query) {
            return res.status(400).json({ error: 'Paramètre "q" requis' });
        }
        var results = service.searchContent(query);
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
};
