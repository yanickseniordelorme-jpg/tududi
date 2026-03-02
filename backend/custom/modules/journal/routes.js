// === AVANCER SIMPLEMENT — Journal Routes ===
'use strict';

var express = require('express');
var router = express.Router();
var controller = require('./controller');

// IMPORTANT: /journal/stats AVANT /journal/:uid
router.get('/journal', controller.list);
router.get('/journal/stats', controller.stats);
router.post('/journal', controller.create);
router.get('/journal/:uid', controller.getOne);
router.patch('/journal/:uid', controller.update);
router.delete('/journal/:uid', controller.delete);

module.exports = router;
