import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    CheckCircleIcon,
    FolderIcon,
    FolderOpenIcon,
    RectangleStackIcon,
    DocumentTextIcon,
    TagIcon,
    BookOpenIcon,
} from '@heroicons/react/24/outline';
import { searchUniversal, searchJournal } from '../../utils/searchService';
import { getApiPath } from '../../config/paths';

interface SearchResultsProps {
    searchQuery: string;
    selectedFilters: string[];
    selectedPriority: string | null;
    selectedDue: string | null;
    selectedDefer: string | null;
    selectedTags: string[];
    selectedExtras: string[];
    onClose: () => void;
}

interface SearchResult {
    type: 'Task' | 'Project' | 'Area' | 'Note' | 'Tag' | 'Vault' | 'Journal';
    id: number;
    uid?: string;
    name: string;
    title?: string;
    description?: string;
    priority?: string;
    status?: string;
}

const SearchResults: React.FC<SearchResultsProps> = ({
    searchQuery,
    selectedFilters,
    selectedPriority,
    selectedDue,
    selectedDefer,
    selectedTags,
    selectedExtras,
    onClose,
}) => {
    const { t } = useTranslation();
    const [results, setResults] = useState<SearchResult[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        const fetchResults = async () => {
            if (
                !searchQuery.trim() &&
                selectedFilters.length === 0 &&
                !selectedPriority &&
                !selectedDue &&
                !selectedDefer &&
                selectedTags.length === 0 &&
                selectedExtras.length === 0
            ) {
                setResults([]);
                return;
            }

            setIsLoading(true);
            try {
                // === AVANCER SIMPLEMENT — Search vault in parallel ===
                const isVaultOnly = selectedFilters.length === 1 && selectedFilters.includes('Vault');
                const includeVault = selectedFilters.length === 0 || selectedFilters.includes('Vault');
                const includeStandard = !isVaultOnly;

                const promises: Promise<SearchResult[]>[] = [];

                // Standard Tududi search (skip if Vault-only filter)
                if (includeStandard && searchQuery.trim()) {
                    const standardFilters = selectedFilters.filter(f => f !== 'Vault');
                    promises.push(
                        searchUniversal({
                            query: searchQuery,
                            filters: standardFilters.length > 0 ? standardFilters : undefined,
                            priority: selectedPriority || undefined,
                            due: selectedDue || undefined,
                            defer: selectedDefer || undefined,
                            tags: selectedTags.length > 0 ? selectedTags : undefined,
                            extras: selectedExtras.length > 0 ? selectedExtras : undefined,
                        }).then(d => d.results)
                    );
                } else if (includeStandard) {
                    promises.push(
                        searchUniversal({
                            query: searchQuery,
                            filters: selectedFilters.filter(f => f !== 'Vault'),
                            priority: selectedPriority || undefined,
                            due: selectedDue || undefined,
                            defer: selectedDefer || undefined,
                            tags: selectedTags.length > 0 ? selectedTags : undefined,
                            extras: selectedExtras.length > 0 ? selectedExtras : undefined,
                        }).then(d => d.results)
                    );
                } else {
                    promises.push(Promise.resolve([]));
                }

                // Vault search (only if query has text and vault is included)
                if (includeVault && searchQuery.trim().length >= 2) {
                    promises.push(
                        fetch(getApiPath(`v1/vault/search?q=${encodeURIComponent(searchQuery.trim())}&limit=10`), {
                            credentials: 'include',
                        })
                        .then(r => r.ok ? r.json() : [])
                        .then(data => {
                            const vaultResults = Array.isArray(data) ? data : (data.results || []);
                            return vaultResults.map((item: { path: string; matches?: Array<{ text: string }>; frontmatter?: { title?: string } }, idx: number) => ({
                                type: 'Vault' as const,
                                id: idx,
                                uid: item.path,
                                name: item.path.split('/').pop()?.replace(/\.md$/, '') || item.path,
                                description: item.matches?.[0]?.text || item.path,
                            }));
                        })
                        .catch(() => [] as SearchResult[])
                    );
                } else {
                    promises.push(Promise.resolve([]));
                }

                // === AVANCER SIMPLEMENT — Journal search ===
                const includeJournal = selectedFilters.length === 0 || selectedFilters.includes('Journal');
                if (includeJournal && searchQuery.trim().length >= 2) {
                    promises.push(
                        searchJournal(searchQuery.trim())
                            .then(items => items.map((item, idx) => ({
                                type: 'Journal' as const,
                                id: 90000 + idx,
                                uid: item.uid,
                                name: item.name,
                                description: item.description,
                            })))
                            .catch(() => [] as SearchResult[])
                    );
                } else {
                    promises.push(Promise.resolve([]));
                }

                const [standardResults, vaultResults, journalResults] = await Promise.all(promises);
                setResults([...standardResults, ...vaultResults, ...journalResults]);
            } catch (error) {
                console.error('Search failed:', error);
                setResults([]);
            } finally {
                setIsLoading(false);
            }
        };

        const debounceTimer = setTimeout(fetchResults, 300);
        return () => clearTimeout(debounceTimer);
    }, [
        searchQuery,
        selectedFilters,
        selectedPriority,
        selectedDue,
        selectedDefer,
        selectedTags,
        selectedExtras,
    ]);

    const getIcon = (type: string) => {
        switch (type) {
            case 'Task':
                return <CheckCircleIcon className="h-5 w-5 text-blue-500" />;
            case 'Project':
                return <FolderIcon className="h-5 w-5 text-purple-500" />;
            case 'Area':
                return (
                    <RectangleStackIcon className="h-5 w-5 text-green-500" />
                );
            case 'Note':
                return <DocumentTextIcon className="h-5 w-5 text-yellow-500" />;
            case 'Tag':
                return <TagIcon className="h-5 w-5 text-pink-500" />;
            // === AVANCER SIMPLEMENT ===
            case 'Vault':
                return <FolderOpenIcon className="h-5 w-5 text-teal-500" />;
            // === AVANCER SIMPLEMENT — Journal ===
            case 'Journal':
                return <BookOpenIcon className="h-5 w-5 text-amber-500" />;
            default:
                return null;
        }
    };

    const createSlug = (name: string): string => {
        return name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
    };

    const handleResultClick = (result: SearchResult) => {
        // Close the dropdown before navigating
        onClose();

        // Also close mobile search bar if on mobile
        if (window.innerWidth < 768) {
            window.dispatchEvent(new CustomEvent('closeMobileSearch'));
        }

        switch (result.type) {
            case 'Task':
                // Tasks use uid directly
                if (result.uid) {
                    navigate(`/task/${result.uid}`);
                }
                break;
            case 'Project': {
                // Projects need uid-slug format
                if (result.uid) {
                    const slug = createSlug(result.name);
                    navigate(`/project/${result.uid}-${slug}`);
                }
                break;
            }
            case 'Area': {
                // Areas navigate to projects page with area filter
                if (result.uid) {
                    const slug = createSlug(result.name);
                    navigate(`/projects?area=${result.uid}-${slug}`);
                }
                break;
            }
            case 'Note': {
                // Notes need uid-slug format
                const noteName = result.title || result.name;
                if (result.uid && noteName) {
                    const slug = createSlug(noteName);
                    navigate(`/note/${result.uid}-${slug}`);
                }
                break;
            }
            case 'Tag': {
                // Tags use uid-slug format
                if (result.uid) {
                    const slug = createSlug(result.name);
                    navigate(`/tag/${result.uid}-${slug}`);
                }
                break;
            }
            // === AVANCER SIMPLEMENT ===
            case 'Vault': {
                if (result.uid) {
                    navigate(`/custom/vault?path=${encodeURIComponent(result.uid)}`);
                }
                break;
            }
            // === AVANCER SIMPLEMENT — Journal ===
            case 'Journal': {
                navigate('/custom/journal');
                break;
            }
        }
    };

    if (isLoading) {
        return (
            <div
                className="p-8 text-center text-gray-500 dark:text-gray-400"
                data-testid="search-loading"
            >
                <div className="animate-pulse">Searching...</div>
            </div>
        );
    }

    if (
        !searchQuery.trim() &&
        selectedFilters.length === 0 &&
        !selectedPriority &&
        !selectedDue &&
        selectedTags.length === 0
    ) {
        return (
            <div
                className="p-8 text-center text-gray-500 dark:text-gray-400"
                data-testid="search-empty"
            >
                <p className="text-sm">{t('search.startTyping')}</p>
            </div>
        );
    }

    if (results.length === 0) {
        return (
            <div
                className="p-8 text-center text-gray-500 dark:text-gray-400"
                data-testid="search-no-results"
            >
                <p className="text-sm">{t('search.noResults')}</p>
            </div>
        );
    }

    // Group results by type
    const groupedResults = results.reduce(
        (acc, result) => {
            if (!acc[result.type]) {
                acc[result.type] = [];
            }
            acc[result.type].push(result);
            return acc;
        },
        {} as Record<string, SearchResult[]>
    );

    return (
        <div className="flex-1 overflow-y-auto" data-testid="search-results">
            {Object.entries(groupedResults).map(([type, typeResults]) => (
                <div
                    key={type}
                    className="border-b border-gray-200 dark:border-gray-700 last:border-b-0"
                    data-testid={`search-results-${type.toLowerCase()}`}
                >
                    <div className="px-4 py-2 bg-gray-50 dark:bg-gray-900 text-xs font-semibold text-gray-600 dark:text-gray-400">
                        {type}s
                    </div>
                    <div>
                        {typeResults.map((result) => (
                            <button
                                key={`${result.type}-${result.id}`}
                                onClick={() => handleResultClick(result)}
                                className="w-full px-4 py-3 flex items-center hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-left"
                                data-testid={`search-result-${result.type.toLowerCase()}-${result.id}`}
                            >
                                <div className="flex-shrink-0">
                                    {getIcon(result.type)}
                                </div>
                                <div className="ml-3 flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                                        {result.name || result.title}
                                    </p>
                                    {result.description && (
                                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                            {result.description}
                                        </p>
                                    )}
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default SearchResults;
