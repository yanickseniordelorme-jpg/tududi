// === AVANCER SIMPLEMENT — Vault API Service ===

import {
    handleAuthResponse,
    getDefaultHeaders,
    getPostHeaders,
} from '../../utils/authUtils';
import { getApiPath } from '../../config/paths';
import type {
    VaultTreeNode,
    VaultFileContent,
    VaultFrontmatter,
    VaultSearchResult,
    VaultLink,
} from '../types/vault';

type VaultName = 'contenu' | 'reseaux' | 'perso';

function vaultParam(vault?: VaultName): string {
    return vault && vault !== 'contenu' ? `vault=${vault}` : 'vault=contenu';
}

function appendVault(baseUrl: string, vault?: VaultName): string {
    const param = vaultParam(vault);
    return baseUrl.includes('?') ? `${baseUrl}&${param}` : `${baseUrl}?${param}`;
}

export const fetchTree = async (vault?: VaultName): Promise<VaultTreeNode[]> => {
    const url = appendVault(getApiPath('v1/vault/tree'), vault);
    const response = await fetch(url, {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to fetch vault tree.');
    return response.json();
};

export const fetchFile = async (filePath: string, vault?: VaultName): Promise<VaultFileContent> => {
    const base = getApiPath(`v1/vault/file?path=${encodeURIComponent(filePath)}`);
    const url = `${base}&${vaultParam(vault)}`;
    const response = await fetch(url, {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to fetch vault file.');
    return response.json();
};

export const updateFile = async (
    filePath: string,
    content: string,
    frontmatter: VaultFrontmatter,
    lastModified?: string,
    vault?: VaultName
): Promise<{ conflict?: boolean; success?: boolean; lastModified?: string }> => {
    const base = getApiPath(`v1/vault/file?path=${encodeURIComponent(filePath)}`);
    const url = `${base}&${vaultParam(vault)}`;
    const response = await fetch(url, {
        method: 'PUT',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ content, frontmatter, lastModified }),
    });

    // 409 = conflict, don't throw
    if (response.status === 409) {
        return response.json();
    }

    await handleAuthResponse(response, 'Failed to update vault file.');
    return response.json();
};

export const createFile = async (
    filePath: string,
    content?: string,
    frontmatter?: Partial<VaultFrontmatter>,
    vault?: VaultName
): Promise<VaultFileContent> => {
    const response = await fetch(getApiPath('v1/vault/file'), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ path: filePath, content, frontmatter, vault: vault || 'contenu' }),
    });
    await handleAuthResponse(response, 'Failed to create vault file.');
    return response.json();
};

export const deleteFile = async (filePath: string, vault?: VaultName): Promise<void> => {
    const base = getApiPath(`v1/vault/file?path=${encodeURIComponent(filePath)}`);
    const url = `${base}&${vaultParam(vault)}`;
    const response = await fetch(url, {
        method: 'DELETE',
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to delete vault file.');
};

export const createFolder = async (filePath: string, vault?: VaultName): Promise<void> => {
    const response = await fetch(getApiPath('v1/vault/folder'), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ path: filePath, vault: vault || 'contenu' }),
    });
    await handleAuthResponse(response, 'Failed to create vault folder.');
};

export const renameItem = async (
    oldPath: string,
    newPath: string,
    vault?: VaultName
): Promise<void> => {
    const response = await fetch(getApiPath('v1/vault/rename'), {
        method: 'PATCH',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ oldPath, newPath, vault: vault || 'contenu' }),
    });
    await handleAuthResponse(response, 'Failed to rename vault item.');
};

export const searchContent = async (
    query: string,
    vault?: VaultName
): Promise<VaultSearchResult[]> => {
    const base = getApiPath(`v1/vault/search?q=${encodeURIComponent(query)}`);
    const url = `${base}&${vaultParam(vault)}`;
    const response = await fetch(url, {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to search vault content.');
    return response.json();
};

export const fetchLinks = async (params: {
    entity_type?: string;
    entity_uid?: string;
    vault_path?: string;
}): Promise<VaultLink[]> => {
    const searchParams = new URLSearchParams();
    if (params.entity_type) searchParams.set('entity_type', params.entity_type);
    if (params.entity_uid) searchParams.set('entity_uid', params.entity_uid);
    if (params.vault_path) searchParams.set('vault_path', params.vault_path);

    const response = await fetch(
        getApiPath(`v1/vault/links?${searchParams.toString()}`),
        {
            credentials: 'include',
            headers: getDefaultHeaders(),
        }
    );
    await handleAuthResponse(response, 'Failed to fetch vault links.');
    return response.json();
};

export const createLink = async (data: {
    vault_path: string;
    entity_type: string;
    entity_uid: string;
    label?: string;
}): Promise<VaultLink> => {
    const response = await fetch(getApiPath('v1/vault/links'), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify(data),
    });
    await handleAuthResponse(response, 'Failed to create vault link.');
    return response.json();
};

export const deleteLink = async (uid: string): Promise<void> => {
    const response = await fetch(getApiPath(`v1/vault/links/${uid}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to delete vault link.');
};

// Project/Task note creation
export const createProjectNote = async (
    projectUid: string,
    title: string
): Promise<{ file: VaultFileContent; links: VaultLink[] }> => {
    const response = await fetch(getApiPath(`v1/vault/project-note/${projectUid}`), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ title }),
    });
    await handleAuthResponse(response, 'Failed to create project note.');
    return response.json();
};

export const createTaskNote = async (
    taskUid: string,
    title: string
): Promise<{ file: VaultFileContent; links: VaultLink[] }> => {
    const response = await fetch(getApiPath(`v1/vault/task-note/${taskUid}`), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ title }),
    });
    await handleAuthResponse(response, 'Failed to create task note.');
    return response.json();
};

// Global tags — agrégation cross-module
export interface GlobalTag {
    name: string;
    sources: string[];
    total: number;
}

export const fetchGlobalTags = async (): Promise<GlobalTag[]> => {
    const response = await fetch(getApiPath('v1/tags/global'), {
        method: 'GET',
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    if (!response.ok) return [];
    const data = await response.json();
    return data.tags || [];
};

// Arnold classify — auto-fill metadata and move file
export async function classifyFile(filePath: string, vault?: VaultName): Promise<{
    frontmatter: Record<string, unknown>;
    moved: boolean;
    oldPath: string;
    newPath: string;
    classification: Record<string, unknown>;
}> {
    const response = await fetch(getApiPath('v1/vault/classify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ path: filePath, vault: vault || 'contenu' }),
    });
    if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Erreur' }));
        throw new Error(err.error || `Erreur: ${response.status}`);
    }
    return response.json();
}
