'use strict';

const { safeCreateTable, safeAddIndex } = require('../../utils/migration-utils');

module.exports = {
    async up(queryInterface, Sequelize) {
        await safeCreateTable(queryInterface, 'as_vault_links', {
            id: {
                allowNull: false,
                autoIncrement: true,
                primaryKey: true,
                type: Sequelize.INTEGER,
            },
            uid: {
                type: Sequelize.TEXT,
                allowNull: false,
                unique: true,
            },
            vault_path: {
                type: Sequelize.TEXT,
                allowNull: false,
            },
            entity_type: {
                type: Sequelize.TEXT,
                allowNull: false,
            },
            entity_uid: {
                type: Sequelize.TEXT,
                allowNull: false,
            },
            label: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            user_id: {
                type: Sequelize.INTEGER,
                allowNull: false,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: true,
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: true,
            },
        });

        await safeAddIndex(queryInterface, 'as_vault_links', ['entity_type', 'entity_uid'], {
            name: 'idx_as_vault_links_entity',
        });

        await safeAddIndex(queryInterface, 'as_vault_links', ['vault_path'], {
            name: 'idx_as_vault_links_path',
        });
    },

    async down(queryInterface) {
        await queryInterface.dropTable('as_vault_links');
    },
};
