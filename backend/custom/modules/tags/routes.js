// === AVANCER SIMPLEMENT — Global Tags Routes ===
'use strict';

const express = require('express');
const router = express.Router();
const controller = require('./controller');

// GET /api/v1/tags/global — Liste tous les tags agrégés (DB + vaults)
router.get('/tags/global', controller.getAllGlobal);

// GET /api/v1/tags/global/:name — Détail d'un tag avec tous ses items
router.get('/tags/global/:name', controller.getByName);

module.exports = router;
