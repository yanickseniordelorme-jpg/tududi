// === AVANCER SIMPLEMENT — Global Tags Page ===
// Remplace la page Tags upstream pour afficher les tags unifiés (DB + Vaults)
import React, { useState, useEffect } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/solid';
import { fetchGlobalTags, GlobalTag } from '../../utils/vaultService';

const SOURCE_LABELS: Record<string, string> = {
    tasks: 'Tâches',
    projects: 'Projets',
    notes: 'Notes',
    'vault-contenu': 'Vault Contenu',
    'vault-perso': 'Vault Perso',
};

const SOURCE_COLORS: Record<string, string> = {
    tasks: 'bg-blue-500/20 text-blue-300',
    projects: 'bg-purple-500/20 text-purple-300',
    notes: 'bg-green-500/20 text-green-300',
    'vault-contenu': 'bg-amber-500/20 text-amber-300',
    'vault-perso': 'bg-rose-500/20 text-rose-300',
};

function parseSources(sources: string[]): { key: string; count: number }[] {
    return sources.map((s) => {
        const [key, countStr] = s.split(':');
        return { key, count: parseInt(countStr, 10) || 0 };
    });
}

const GlobalTags: React.FC = () => {
    const [tags, setTags] = useState<GlobalTag[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearchExpanded, setIsSearchExpanded] = useState(false);
    const [selectedTag, setSelectedTag] = useState<string | null>(null);
    const [selectedDetail, setSelectedDetail] = useState<Record<string, unknown> | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);

    useEffect(() => {
        fetchGlobalTags()
            .then((t) => {
                setTags(t);
                setLoading(false);
            })
            .catch(() => setLoading(false));
    }, []);

    const loadDetail = async (tagName: string) => {
        if (selectedTag === tagName) {
            setSelectedTag(null);
            setSelectedDetail(null);
            return;
        }
        setSelectedTag(tagName);
        setDetailLoading(true);
        try {
            const resp = await fetch(`/api/v1/tags/global/${encodeURIComponent(tagName)}`, {
                credentials: 'include',
            });
            if (resp.ok) {
                const data = await resp.json();
                setSelectedDetail(data);
            }
        } catch {
            // ignore
        }
        setDetailLoading(false);
    };

    const filteredTags = tags.filter((tag) =>
        tag.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Group alphabetically
    const grouped = filteredTags.reduce(
        (groups, tag) => {
            const letter = tag.name.charAt(0).toUpperCase();
            if (!groups[letter]) groups[letter] = [];
            groups[letter].push(tag);
            return groups;
        },
        {} as Record<string, GlobalTag[]>
    );
    const sortedKeys = Object.keys(grouped).sort();
    sortedKeys.forEach((k) =>
        grouped[k].sort((a, b) => a.name.localeCompare(b.name))
    );

    if (loading) {
        return (
            <div className="flex items-center justify-center h-screen bg-gray-100 dark:bg-gray-900">
                <div className="text-xl font-semibold text-gray-700 dark:text-gray-200">
                    Chargement des tags...
                </div>
            </div>
        );
    }

    return (
        <div className="w-full px-2 sm:px-4 lg:px-6 pt-4 pb-8">
            <div className="w-full">
                {/* Header */}
                <div className="flex items-center justify-between mb-8">
                    <h2 className="text-2xl font-light">
                        Tags
                        <span className="ml-2 text-sm text-gray-500 dark:text-gray-400">
                            {filteredTags.length} tags
                        </span>
                    </h2>
                    <button
                        type="button"
                        onClick={() => setIsSearchExpanded(!isSearchExpanded)}
                        className={`flex items-center transition-all duration-300 focus:outline-none rounded-lg p-2 ${
                            isSearchExpanded
                                ? 'bg-blue-50/70 dark:bg-blue-900/20'
                                : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700'
                        }`}
                    >
                        <MagnifyingGlassIcon className="h-5 w-5 text-gray-600 dark:text-gray-200" />
                    </button>
                </div>

                {/* Search */}
                <div
                    className={`transition-all duration-300 ease-in-out ${
                        isSearchExpanded ? 'max-h-24 opacity-100 mb-4' : 'max-h-0 opacity-0 mb-0'
                    } overflow-hidden`}
                >
                    <div className="flex items-center bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-md shadow-sm px-4 py-3">
                        <MagnifyingGlassIcon className="h-5 w-5 text-gray-600 dark:text-gray-400 mr-2" />
                        <input
                            type="text"
                            placeholder="Rechercher un tag..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-transparent border-none focus:ring-0 focus:outline-none dark:text-white"
                        />
                    </div>
                </div>

                {/* Tags Grid */}
                {filteredTags.length === 0 ? (
                    <p className="text-gray-700 dark:text-gray-300">Aucun tag trouvé.</p>
                ) : (
                    <div className="space-y-8">
                        {sortedKeys.map((letter) => (
                            <div key={letter}>
                                <div className="mb-4">
                                    <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                                        {letter}
                                    </h3>
                                    <hr className="border-gray-300 dark:border-gray-600" />
                                </div>

                                <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {grouped[letter].map((tag) => {
                                        const sources = parseSources(tag.sources);
                                        const isOpen = selectedTag === tag.name;
                                        return (
                                            <li
                                                key={tag.name}
                                                className={`bg-white dark:bg-gray-900 shadow rounded-lg p-4 cursor-pointer transition-all ${
                                                    isOpen ? 'ring-1 ring-blue-500' : 'hover:bg-gray-50 dark:hover:bg-gray-800'
                                                }`}
                                                onClick={() => loadDetail(tag.name)}
                                            >
                                                <div className="flex items-center justify-between gap-2 mb-2">
                                                    <span className="text-md font-semibold text-gray-900 dark:text-gray-100 truncate">
                                                        {tag.name}
                                                    </span>
                                                    <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0">
                                                        {tag.total}
                                                    </span>
                                                </div>
                                                {/* Source badges */}
                                                <div className="flex flex-wrap gap-1">
                                                    {sources.map((src) => (
                                                        <span
                                                            key={src.key}
                                                            className={`text-xs px-1.5 py-0.5 rounded ${
                                                                SOURCE_COLORS[src.key] || 'bg-gray-500/20 text-gray-300'
                                                            }`}
                                                        >
                                                            {SOURCE_LABELS[src.key] || src.key} ({src.count})
                                                        </span>
                                                    ))}
                                                </div>

                                                {/* Detail panel */}
                                                {isOpen && (
                                                    <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
                                                        {detailLoading ? (
                                                            <p className="text-xs text-gray-400">Chargement...</p>
                                                        ) : selectedDetail ? (
                                                            <div className="space-y-2 text-xs">
                                                                {renderDetailItems(selectedDetail)}
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

function renderDetailItems(detail: Record<string, unknown>): React.ReactNode {
    const items = detail.items as Record<string, Array<Record<string, string>>> | undefined;
    if (!items) return null;

    const sections: React.ReactNode[] = [];

    for (const [sourceKey, entries] of Object.entries(items)) {
        if (!Array.isArray(entries) || entries.length === 0) continue;
        const label = SOURCE_LABELS[sourceKey] || sourceKey;

        sections.push(
            <div key={sourceKey}>
                <p className="font-medium text-gray-500 dark:text-gray-400 mb-1">
                    {label}
                </p>
                <ul className="space-y-0.5 ml-2">
                    {entries.map((item, i) => {
                        const displayName = item.name || item.title || item.path || item.uid || '?';
                        return (
                            <li key={i} className="text-gray-300 truncate" title={displayName}>
                                • {displayName}
                            </li>
                        );
                    })}
                </ul>
            </div>
        );
    }

    return sections.length > 0 ? sections : <p className="text-gray-400">Aucun item lié</p>;
}

export default GlobalTags;
