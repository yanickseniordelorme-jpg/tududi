// === AVANCER SIMPLEMENT — Vault Links Widget ===
// Shows linked Tududi entities for the current vault file, with autocomplete to add new links
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    LinkIcon,
    XMarkIcon,
    MagnifyingGlassIcon,
    DocumentTextIcon,
    ClipboardDocumentListIcon,
    FolderIcon,
} from '@heroicons/react/24/outline';
import { useDebouncedCallback } from 'use-debounce';
import type { VaultLink } from '../../types/vault';
import { fetchLinks, createLink, deleteLink } from '../../utils/vaultService';
import { getApiPath } from '../../../config/paths';

interface VaultLinksWidgetProps {
    vaultPath: string;
}

interface SearchResult {
    uid: string;
    title: string;
    type: 'task' | 'project' | 'note';
}

const ENTITY_ICONS: Record<string, React.ElementType> = {
    task: ClipboardDocumentListIcon,
    project: FolderIcon,
    note: DocumentTextIcon,
};

const ENTITY_LABELS: Record<string, string> = {
    task: 'Tâche',
    project: 'Projet',
    note: 'Note',
};

const ENTITY_COLORS: Record<string, string> = {
    task: 'text-blue-400',
    project: 'text-purple-400',
    note: 'text-emerald-400',
};

export default function VaultLinksWidget({ vaultPath }: VaultLinksWidgetProps) {
    const [links, setLinks] = useState<VaultLink[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<SearchResult[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    // Load links for this vault path
    const loadLinks = useCallback(async () => {
        if (!vaultPath) return;
        try {
            const data = await fetchLinks({ vault_path: vaultPath });
            setLinks(data);
        } catch (err) {
            console.error('[VaultLinks] Failed to load links:', err);
        }
    }, [vaultPath]);

    useEffect(() => {
        loadLinks();
    }, [loadLinks]);

    // Search entities
    const doSearch = useDebouncedCallback(async (q: string) => {
        if (q.length < 2) {
            setResults([]);
            return;
        }
        setIsLoading(true);
        try {
            // Search tasks, notes, projects in parallel
            const [tasksRes, notesRes, projectsRes] = await Promise.all([
                fetch(getApiPath(`search?q=${encodeURIComponent(q)}&limit=5&type=active`), {
                    credentials: 'include',
                }),
                fetch(getApiPath(`notes?limit=5`), {
                    credentials: 'include',
                }),
                fetch(getApiPath(`projects?limit=5`), {
                    credentials: 'include',
                }),
            ]);

            const items: SearchResult[] = [];

            if (tasksRes.ok) {
                const data = await tasksRes.json();
                // Search API returns {results: [...]} with items having .name
                const tasks = data.results || data.tasks || (Array.isArray(data) ? data : []);
                for (const t of tasks) {
                    const name = t.name || t.title || '';
                    if (name.toLowerCase().includes(q.toLowerCase())) {
                        items.push({ uid: t.uid, title: name, type: 'task' });
                    }
                }
            }

            if (notesRes.ok) {
                const data = await notesRes.json();
                const notes = Array.isArray(data) ? data : data.notes || [];
                for (const n of notes) {
                    if (n.title?.toLowerCase().includes(q.toLowerCase())) {
                        items.push({ uid: n.uid, title: n.title, type: 'note' });
                    }
                }
            }

            if (projectsRes.ok) {
                const data = await projectsRes.json();
                const projects = Array.isArray(data) ? data : data.projects || [];
                for (const p of projects) {
                    if (p.name?.toLowerCase().includes(q.toLowerCase())) {
                        items.push({ uid: p.uid, title: p.name, type: 'project' });
                    }
                }
            }

            // Filter out already-linked entities
            const linkedUids = new Set(links.map((l) => l.entity_uid));
            setResults(items.filter((r) => !linkedUids.has(r.uid)).slice(0, 8));
        } catch (err) {
            console.error('[VaultLinks] Search error:', err);
        } finally {
            setIsLoading(false);
        }
    }, 300);

    const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setQuery(e.target.value);
        doSearch(e.target.value);
    };

    const handleAddLink = async (result: SearchResult) => {
        try {
            await createLink({
                vault_path: vaultPath,
                entity_type: result.type,
                entity_uid: result.uid,
                label: result.title,
            });
            setQuery('');
            setResults([]);
            setIsSearching(false);
            await loadLinks();
        } catch (err) {
            console.error('[VaultLinks] Failed to create link:', err);
        }
    };

    const handleRemoveLink = async (uid: string) => {
        try {
            await deleteLink(uid);
            setLinks((prev) => prev.filter((l) => l.uid !== uid));
        } catch (err) {
            console.error('[VaultLinks] Failed to delete link:', err);
        }
    };

    const handleToggleSearch = () => {
        setIsSearching((v) => !v);
        if (!isSearching) {
            setTimeout(() => inputRef.current?.focus(), 50);
        } else {
            setQuery('');
            setResults([]);
        }
    };

    return (
        <div className="border-t border-gray-200 dark:border-gray-700/50">
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-1.5">
                <span className="text-[10px] uppercase tracking-wider font-medium text-gray-400 dark:text-gray-500 flex items-center gap-1">
                    <LinkIcon className="h-3 w-3" />
                    Liens ({links.length})
                </span>
                <button
                    onClick={handleToggleSearch}
                    className="text-[10px] text-gray-400 hover:text-gray-300 transition-colors"
                >
                    {isSearching ? '✕' : '+'}
                </button>
            </div>

            {/* Linked entities */}
            {links.length > 0 && (
                <div className="px-3 pb-1.5 space-y-1">
                    {links.map((link) => {
                        const Icon = ENTITY_ICONS[link.entity_type] || DocumentTextIcon;
                        const color = ENTITY_COLORS[link.entity_type] || 'text-gray-400';
                        return (
                            <div
                                key={link.uid}
                                className="flex items-center gap-1.5 group text-xs"
                            >
                                <Icon className={`h-3 w-3 shrink-0 ${color}`} />
                                <span className="text-gray-300 truncate flex-1" title={link.label || link.entity_uid}>
                                    {link.label || link.entity_uid}
                                </span>
                                <button
                                    onClick={() => handleRemoveLink(link.uid)}
                                    className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition-all"
                                >
                                    <XMarkIcon className="h-3 w-3" />
                                </button>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Search input */}
            {isSearching && (
                <div className="px-3 pb-2">
                    <div className="relative">
                        <MagnifyingGlassIcon className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-gray-500" />
                        <input
                            ref={inputRef}
                            type="text"
                            value={query}
                            onChange={handleQueryChange}
                            placeholder="Chercher tâche, note, projet..."
                            className="w-full pl-6 pr-2 py-1 text-xs rounded border border-gray-700 bg-gray-800/50 text-gray-200 placeholder-gray-500 focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/50"
                        />
                    </div>

                    {/* Results dropdown */}
                    {(results.length > 0 || isLoading) && (
                        <div className="mt-1 rounded border border-gray-700 bg-gray-800 overflow-hidden max-h-48 overflow-y-auto">
                            {isLoading && (
                                <div className="px-2 py-1.5 text-[10px] text-gray-500 animate-pulse">
                                    Recherche...
                                </div>
                            )}
                            {results.map((r) => {
                                const Icon = ENTITY_ICONS[r.type] || DocumentTextIcon;
                                const color = ENTITY_COLORS[r.type] || 'text-gray-400';
                                const label = ENTITY_LABELS[r.type] || r.type;
                                return (
                                    <button
                                        key={`${r.type}-${r.uid}`}
                                        onClick={() => handleAddLink(r)}
                                        className="w-full flex items-center gap-2 px-2 py-1.5 text-xs text-gray-300 hover:bg-gray-700 transition-colors text-left"
                                    >
                                        <Icon className={`h-3.5 w-3.5 shrink-0 ${color}`} />
                                        <span className="truncate flex-1">{r.title}</span>
                                        <span className="text-[10px] text-gray-500 shrink-0">{label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
