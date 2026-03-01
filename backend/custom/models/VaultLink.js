'use strict';

const { DataTypes } = require('sequelize');
const { sequelize } = require('../../models');

const VaultLink = sequelize.define(
    'VaultLink',
    {
        uid: {
            type: DataTypes.TEXT,
            allowNull: false,
            unique: true,
        },
        vault_path: {
            type: DataTypes.TEXT,
            allowNull: false,
        },
        entity_type: {
            type: DataTypes.TEXT,
            allowNull: false,
            validate: {
                isIn: [['task', 'project', 'note', 'area']],
            },
        },
        entity_uid: {
            type: DataTypes.TEXT,
            allowNull: false,
        },
        label: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        user_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
        },
    },
    {
        tableName: 'as_vault_links',
        timestamps: true,
        underscored: true,
    }
);

VaultLink.addHook('beforeCreate', (model) => {
    if (!model.uid) {
        const { nanoid } = require('nanoid');
        model.uid = nanoid(16);
    }
});

module.exports = VaultLink;
