// === AVANCER SIMPLEMENT — Custom Module Loader ===

const fs = require('fs');
const path = require('path');
const config = require('./config');

function registerRoutes(app, basePath, requireAuth) {
    const modulesDir = path.join(__dirname, 'modules');

    if (!fs.existsSync(modulesDir)) return;

    const modules = fs.readdirSync(modulesDir)
        .filter(f => {
            const fullPath = path.join(modulesDir, f);
            return fs.statSync(fullPath).isDirectory();
        });

    for (const mod of modules) {
        // Check feature flag if one exists
        if (config.featureFlags[mod] === false) {
            console.log(`[AS] Module skipped (disabled): ${mod}`);
            continue;
        }

        const modIndex = path.join(modulesDir, mod, 'index.js');
        if (fs.existsSync(modIndex)) {
            const module = require(modIndex);
            if (module.routes) {
                app.use(basePath, requireAuth, module.routes);
                console.log(`[AS] Module loaded: ${mod}`);
            }
            if (typeof module.init === 'function') {
                module.init();
                console.log(`[AS] Module initialized: ${mod}`);
            }
        }
    }
}

module.exports = { registerRoutes };
