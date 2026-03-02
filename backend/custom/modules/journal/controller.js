// === AVANCER SIMPLEMENT — Journal Controller ===
'use strict';

var service = require('./service');
var logService = require('../../../services/logService');

function handleError(res, err) {
    if (err && err.code && typeof err.code === 'number') {
        return res.status(err.code).json({ error: err.message });
    }
    logService.logError('[AS] Journal controller error:', err);
    return res.status(500).json({ error: 'Erreur interne' });
}

// GET /journal
async function list(req, res) {
    try {
        var userId = req.currentUser.id;
        var filters = {
            date_from: req.query.date_from,
            date_to: req.query.date_to,
            area_id: req.query.area_id,
            entry_type: req.query.entry_type,
            q: req.query.q,
            limit: req.query.limit,
            offset: req.query.offset,
        };
        var result = await service.getAll(userId, filters);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /journal/stats
async function stats(req, res) {
    try {
        var userId = req.currentUser.id;
        var filters = {
            date_from: req.query.date_from,
            date_to: req.query.date_to,
        };
        var result = await service.getStats(userId, filters);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

// GET /journal/:uid
async function getOne(req, res) {
    try {
        var userId = req.currentUser.id;
        var entry = await service.getByUid(userId, req.params.uid);
        res.json(entry);
    } catch (err) {
        handleError(res, err);
    }
}

// POST /journal
async function create(req, res) {
    try {
        var userId = req.currentUser.id;
        var entry = await service.create(userId, req.body || {});
        res.status(201).json(entry);
    } catch (err) {
        handleError(res, err);
    }
}

// PATCH /journal/:uid
async function update(req, res) {
    try {
        var userId = req.currentUser.id;
        var entry = await service.update(userId, req.params.uid, req.body || {});
        res.json(entry);
    } catch (err) {
        handleError(res, err);
    }
}

// DELETE /journal/:uid
async function remove(req, res) {
    try {
        var userId = req.currentUser.id;
        var result = await service.delete(userId, req.params.uid);
        res.json(result);
    } catch (err) {
        handleError(res, err);
    }
}

module.exports = {
    list: list,
    getOne: getOne,
    create: create,
    update: update,
    delete: remove,
    stats: stats,
};
