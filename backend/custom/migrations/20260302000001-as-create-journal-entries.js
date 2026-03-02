// === AVANCER SIMPLEMENT — Migration Journal Entries ===
'use strict';

const { safeCreateTable, safeAddIndex } = require('../../utils/migration-utils');

module.exports = {
    async up(queryInterface, Sequelize) {
        // Table principale
        await safeCreateTable(queryInterface, 'as_journal_entries', {
            id: {
                allowNull: false,
                autoIncrement: true,
                primaryKey: true,
                type: Sequelize.INTEGER,
            },
            uid: {
                type: Sequelize.STRING,
                allowNull: false,
                unique: true,
            },
            user_id: {
                type: Sequelize.INTEGER,
                allowNull: false,
            },
            date: {
                type: Sequelize.DATEONLY,
                allowNull: false,
            },
            content: {
                type: Sequelize.TEXT,
                allowNull: false,
            },
            mood: {
                type: Sequelize.INTEGER,
                allowNull: true,
            },
            energy: {
                type: Sequelize.INTEGER,
                allowNull: true,
            },
            entry_type: {
                type: Sequelize.STRING,
                allowNull: false,
                defaultValue: 'dump',
            },
            area_id: {
                type: Sequelize.INTEGER,
                allowNull: true,
            },
            source_vault_path: {
                type: Sequelize.TEXT,
                allowNull: true,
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

        // Table de liaison entries <-> tags
        await safeCreateTable(queryInterface, 'as_journal_entry_tags', {
            id: {
                allowNull: false,
                autoIncrement: true,
                primaryKey: true,
                type: Sequelize.INTEGER,
            },
            journal_entry_id: {
                type: Sequelize.INTEGER,
                allowNull: false,
                references: {
                    model: 'as_journal_entries',
                    key: 'id',
                },
                onDelete: 'CASCADE',
            },
            tag_id: {
                type: Sequelize.INTEGER,
                allowNull: false,
                references: {
                    model: 'tags',
                    key: 'id',
                },
                onDelete: 'CASCADE',
            },
        });

        // Index as_journal_entries
        await safeAddIndex(queryInterface, 'as_journal_entries', ['user_id', 'date'], {
            name: 'idx_as_journal_entries_user_date',
        });

        await safeAddIndex(queryInterface, 'as_journal_entries', ['user_id', 'entry_type'], {
            name: 'idx_as_journal_entries_user_type',
        });

        // Index unique as_journal_entry_tags
        await safeAddIndex(queryInterface, 'as_journal_entry_tags', ['journal_entry_id', 'tag_id'], {
            name: 'idx_as_journal_entry_tags_unique',
            unique: true,
        });
    },

    async down(queryInterface) {
        await queryInterface.dropTable('as_journal_entry_tags');
        await queryInterface.dropTable('as_journal_entries');
    },
};
