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

export const fetchTree = async (): Promise<VaultTreeNode[]> => {
    const response = await fetch(getApiPath('v1/vault/tree'), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to fetch vault tree.');
    return response.json();
};

export const fetchFile = async (path: string): Promise<VaultFileContent> => {
    const response = await fetch(
        getApiPath(`v1/vault/file?path=${encodeURIComponent(path)}`),
        {
            credentials: 'include',
            headers: getDefaultHeaders(),
        }
    );
    await handleAuthResponse(response, 'Failed to fetch vault file.');
    return response.json();
};

export const updateFile = async (
    path: string,
    content: string,
    frontmatter: VaultFrontmatter,
    lastModified?: string
): Promise<{ conflict?: boolean; success?: boolean; lastModified?: string }> => {
    const response = await fetch(
        getApiPath(`v1/vault/file?path=${encodeURIComponent(path)}`),
        {
            method: 'PUT',
            credentials: 'include',
            headers: getPostHeaders(),
            body: JSON.stringify({ content, frontmatter, lastModified }),
        }
    );

    // 409 = conflict, don't throw
    if (response.status === 409) {
        return response.json();
    }

    await handleAuthResponse(response, 'Failed to update vault file.');
    return response.json();
};

export const createFile = async (
    path: string,
    content?: string,
    frontmatter?: Partial<VaultFrontmatter>
): Promise<VaultFileContent> => {
    const response = await fetch(getApiPath('v1/vault/file'), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ path, content, frontmatter }),
    });
    await handleAuthResponse(response, 'Failed to create vault file.');
    return response.json();
};

export const deleteFile = async (path: string): Promise<void> => {
    const response = await fetch(
        getApiPath(`v1/vault/file?path=${encodeURIComponent(path)}`),
        {
            method: 'DELETE',
            credentials: 'include',
            headers: getDefaultHeaders(),
        }
    );
    await handleAuthResponse(response, 'Failed to delete vault file.');
};

export const createFolder = async (path: string): Promise<void> => {
    const response = await fetch(getApiPath('v1/vault/folder'), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ path }),
    });
    await handleAuthResponse(response, 'Failed to create vault folder.');
};

export const renameItem = async (
    oldPath: string,
    newPath: string
): Promise<void> => {
    const response = await fetch(getApiPath('v1/vault/rename'), {
        method: 'PATCH',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify({ oldPath, newPath }),
    });
    await handleAuthResponse(response, 'Failed to rename vault item.');
};

export const searchContent = async (
    query: string
): Promise<VaultSearchResult[]> => {
    const response = await fetch(
        getApiPath(`v1/vault/search?q=${encodeURIComponent(query)}`),
        {
            credentials: 'include',
            headers: getDefaultHeaders(),
        }
    );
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

// Arnold classify — auto-fill metadata and move file
// Arnold classify — synchronous via Gemini
export async function classifyFile(path: string): Promise<{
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
        body: JSON.stringify({ path }),
    });
    if (!response.ok) {
        const err = await response.json().catch(() => ({ error: 'Erreur' }));
        throw new Error(err.error || `Erreur: ${response.status}`);
    }
    return response.json();
}
