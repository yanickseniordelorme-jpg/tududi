// === AVANCER SIMPLEMENT — Project Folders Service ===
'use strict';

const vaultService = require('./service');

function slugify(name) {
    return name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        || 'sans-nom';
}

function getProjectFolderPath(projectName) {
    return 'projets/' + slugify(projectName);
}

function ensureProjectFolder(projectName) {
    var folderPath = getProjectFolderPath(projectName);
    try {
        vaultService.createFolder(folderPath, 'contenu');
    } catch (e) {
        // 409 = folder already exists, that's fine
        if (!e || e.code !== 409) throw e;
    }
    return folderPath;
}

async function createProjectNote(projectUid, title, userId) {
    var { Project } = require('../../../models');

    var project = await Project.findOne({ where: { uid: projectUid } });
    if (!project) {
        throw { code: 404, message: 'Projet introuvable' };
    }

    var folderPath = ensureProjectFolder(project.name);
    var today = new Date().toISOString().split('T')[0];
    var titleSlug = slugify(title);
    var filePath = folderPath + '/' + today + '-' + titleSlug + '.md';

    var file = vaultService.createFile(filePath, '', {
        title: title,
        type: 'note',
        statut: 'brouillon',
    }, 'contenu');

    var link = await vaultService.createLink({
        vault_path: filePath,
        entity_type: 'project',
        entity_uid: projectUid,
        label: title,
        user_id: userId,
    });

    return { file: file, links: [link] };
}

async function createTaskNote(taskUid, title, userId) {
    var { Task, Project } = require('../../../models');

    var task = await Task.findOne({
        where: { uid: taskUid },
        include: [{ model: Project, required: false }],
    });
    if (!task) {
        throw { code: 404, message: 'Tâche introuvable' };
    }

    var folderPath;
    if (task.Project) {
        folderPath = ensureProjectFolder(task.Project.name);
    } else {
        folderPath = 'projets/_sans-projet';
        try {
            vaultService.createFolder(folderPath, 'contenu');
        } catch (e) {
            if (!e || e.code !== 409) throw e;
        }
    }

    var today = new Date().toISOString().split('T')[0];
    var titleSlug = slugify(title);
    var filePath = folderPath + '/' + today + '-' + titleSlug + '.md';

    var file = vaultService.createFile(filePath, '', {
        title: title,
        type: 'note',
        statut: 'brouillon',
    }, 'contenu');

    var links = [];

    // Link to task
    var taskLink = await vaultService.createLink({
        vault_path: filePath,
        entity_type: 'task',
        entity_uid: taskUid,
        label: title,
        user_id: userId,
    });
    links.push(taskLink);

    // Also link to project if task has one
    if (task.Project) {
        var projectLink = await vaultService.createLink({
            vault_path: filePath,
            entity_type: 'project',
            entity_uid: task.Project.uid,
            label: title,
            user_id: userId,
        });
        links.push(projectLink);
    }

    return { file: file, links: links };
}

module.exports = {
    slugify: slugify,
    getProjectFolderPath: getProjectFolderPath,
    ensureProjectFolder: ensureProjectFolder,
    createProjectNote: createProjectNote,
    createTaskNote: createTaskNote,
};
