// === AVANCER SIMPLEMENT — Global Tags Controller ===
'use strict';

const service = require('./service');

async function getAllGlobal(req, res) {
    try {
        const userId = (req.currentUser || req.user || {}).id;
        const forceRefresh = req.query.refresh === 'true';
        const tags = await service.getAllGlobal(userId, forceRefresh);

        // Format simplifié pour la liste (sans items détaillés)
        const summary = tags.map(t => ({
            name: t.name,
            sources: Object.entries(t.sources).map(([src, count]) => src + ':' + count),
            total: Object.values(t.sources).reduce((sum, n) => sum + n, 0),
        }));

        res.json({ tags: summary, total: summary.length });
    } catch (err) {
        console.error('[AS] Global tags error:', err);
        res.status(err.code || 500).json({ error: err.message || 'Erreur serveur' });
    }
}

async function getByName(req, res) {
    try {
        const userId = (req.currentUser || req.user || {}).id;
        const tagName = decodeURIComponent(req.params.name);
        const tag = await service.getByName(userId, tagName);

        res.json(tag);
    } catch (err) {
        if (err.code === 404) {
            res.status(404).json({ error: err.message });
        } else {
            console.error('[AS] Global tag detail error:', err);
            res.status(500).json({ error: err.message || 'Erreur serveur' });
        }
    }
}

module.exports = { getAllGlobal, getByName };
