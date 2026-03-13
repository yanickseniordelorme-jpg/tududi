// === AVANCER SIMPLEMENT — Custom Configuration ===

const customConfig = {
    featureFlags: {
        vault: true,
        journal: true,
        dashboard: false,
    },
    vaultPath: process.env.VAULT_PATH || '/vaults/vault-contenu/',
    vaultReseauxPath: process.env.VAULT_RESEAUX_PATH || '/vaults/vault-reseaux-sociaux/',
    vaultPersoPath: process.env.VAULT_PERSO_PATH || '/vaults/vault-perso/',
};

module.exports = customConfig;
