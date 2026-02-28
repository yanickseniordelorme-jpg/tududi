// === AVANCER SIMPLEMENT — Custom Configuration ===

const customConfig = {
    featureFlags: {
        vault: false,
        journal: false,
        dashboard: false,
    },
    vaultPath: process.env.VAULT_PATH || '/vaults/vault-contenu/',
};

module.exports = customConfig;
