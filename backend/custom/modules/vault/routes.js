// === AVANCER SIMPLEMENT — Vault Routes ===
'use strict';

var express = require('express');
var router = express.Router();
var controller = require('./controller');

// File tree
router.get('/vault/tree', controller.getTree);

// File CRUD
router.get('/vault/file', controller.getFile);
router.put('/vault/file', controller.updateFile);
router.post('/vault/file', controller.createFile);
router.delete('/vault/file', controller.deleteFile);

// Folder
router.post('/vault/folder', controller.createFolder);

// Rename (file or folder)
router.patch('/vault/rename', controller.renameItem);

// Arnold classify
router.post('/vault/classify', controller.classifyVault);

// Raw file serving (images, etc.)
router.get('/vault/file/raw', controller.getRawFile);

// Search
router.get('/vault/search', controller.searchContent);

// Vault links (bidirectional bridge)
router.get('/vault/links', controller.getLinks);
router.post('/vault/links', controller.createLink);
router.delete('/vault/links/:uid', controller.deleteLink);

// Project/Task note creation
router.post('/vault/project-note/:projectUid', controller.createProjectNote);
router.post('/vault/task-note/:taskUid', controller.createTaskNote);

module.exports = router;
