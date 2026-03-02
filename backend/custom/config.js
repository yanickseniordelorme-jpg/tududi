// === AVANCER SIMPLEMENT — Custom Configuration ===

const customConfig = {
    featureFlags: {
        vault: true,
        journal: true,
        dashboard: false,
    },
    vaultPath: process.env.VAULT_PATH || '/vaults/vault-contenu/',
};

module.exports = customConfig;
