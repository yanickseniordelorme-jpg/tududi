// === AVANCER SIMPLEMENT — Vault Module ===
'use strict';

var routes = require('./routes');

function init() {
    var { Project } = require('../../../models');
    var projectFolders = require('./projectFolders');
    Project.addHook('afterCreate', 'asCreateVaultFolder', async (project) => {
        try {
            await projectFolders.ensureProjectFolder(project.name);
        } catch (e) {
            console.error('[AS] Vault folder creation failed:', e.message);
        }
    });
    console.log('[AS] Vault: afterCreate hook registered on Project');
}

module.exports = { routes: routes, init: init };
