// === AVANCER SIMPLEMENT — Entity Links Panel ===
// Shows vault files linked to a Tududi entity (task, project, note)
// Designed to be embedded in existing TaskDetail, NoteDetails, etc.
import React, { useState, useEffect, useCallback } from 'react';
import { DocumentTextIcon, XMarkIcon, FolderOpenIcon } from '@heroicons/react/24/outline';
import type { VaultLink } from '../../types/vault';
import { fetchLinks, deleteLink } from '../../utils/vaultService';

interface EntityLinksPanelProps {
    entityType: 'task' | 'project' | 'note' | 'area';
    entityUid: string;
    onNavigateToVault?: (path: string) => void;
    compact?: boolean;
}

export default function EntityLinksPanel({
    entityType,
    entityUid,
    onNavigateToVault,
    compact = false,
}: EntityLinksPanelProps) {
    const [links, setLinks] = useState<VaultLink[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const loadLinks = useCallback(async () => {
        if (!entityUid) return;
        setIsLoading(true);
        try {
            const data = await fetchLinks({ entity_type: entityType, entity_uid: entityUid });
            setLinks(data);
        } catch (err) {
            console.error('[EntityLinks] Failed to load:', err);
        } finally {
            setIsLoading(false);
        }
    }, [entityType, entityUid]);

    useEffect(() => {
        loadLinks();
    }, [loadLinks]);

    const handleRemove = async (uid: string) => {
        try {
            await deleteLink(uid);
            setLinks((prev) => prev.filter((l) => l.uid !== uid));
        } catch (err) {
            console.error('[EntityLinks] Failed to delete:', err);
        }
    };

    const handleNavigate = (path: string) => {
        if (onNavigateToVault) {
            onNavigateToVault(path);
        } else {
            window.location.href = `/custom/vault?path=${encodeURIComponent(path)}`;
        }
    };

    // Don't render if no links and loading is done
    if (!isLoading && links.length === 0) return null;

    if (isLoading) {
        return compact ? null : (
            <div className="text-xs text-gray-400 animate-pulse py-1">
                Chargement des liens vault...
            </div>
        );
    }

    if (compact) {
        return (
            <div className="flex flex-wrap gap-1 mt-1">
                {links.map((link) => (
                    <button
                        key={link.uid}
                        onClick={() => handleNavigate(link.vault_path)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                        title={link.vault_path}
                    >
                        <DocumentTextIcon className="h-2.5 w-2.5" />
                        {link.vault_path.split('/').pop()?.replace('.md', '') || link.vault_path}
                    </button>
                ))}
            </div>
        );
    }

    return (
        <div className="mt-3">
            <div className="flex items-center gap-1.5 mb-1.5">
                <FolderOpenIcon className="h-4 w-4 text-gray-400" />
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Fichiers Vault ({links.length})
                </span>
            </div>
            <div className="space-y-1">
                {links.map((link) => {
                    const filename = link.vault_path.split('/').pop()?.replace('.md', '') || link.vault_path;
                    const folder = link.vault_path.split('/').slice(0, -1).join('/');
                    return (
                        <div
                            key={link.uid}
                            className="flex items-center gap-2 group rounded-md px-2 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
                        >
                            <DocumentTextIcon className="h-4 w-4 text-gray-400 shrink-0" />
                            <button
                                onClick={() => handleNavigate(link.vault_path)}
                                className="flex-1 text-left text-sm text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 truncate"
                            >
                                {filename}
                            </button>
                            {folder && (
                                <span className="text-[10px] text-gray-400 truncate max-w-[120px]" title={folder}>
                                    {folder}
                                </span>
                            )}
                            <button
                                onClick={() => handleRemove(link.uid)}
                                className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-all"
                            >
                                <XMarkIcon className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
