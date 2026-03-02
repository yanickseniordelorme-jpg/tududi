// === AVANCER SIMPLEMENT — JournalEntry Model ===
'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../../models');

const JournalEntry = sequelize.define(
    'JournalEntry',
    {
        uid: {
            type: DataTypes.STRING,
            allowNull: false,
            unique: true,
        },
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
        date: {
            type: DataTypes.DATEONLY,
            allowNull: false,
        },
        content: {
            type: DataTypes.TEXT,
            allowNull: false,
        },
        mood: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        energy: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        entry_type: {
            type: DataTypes.STRING,
            allowNull: false,
            defaultValue: 'dump',
            validate: {
                isIn: [['dump', 'checkin', 'reflection']],
            },
        },
        area_id: {
            type: DataTypes.INTEGER,
            allowNull: true,
        },
        source_vault_path: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
    },
    {
        tableName: 'as_journal_entries',
        timestamps: true,
        underscored: true,
    }
);

module.exports = JournalEntry;
