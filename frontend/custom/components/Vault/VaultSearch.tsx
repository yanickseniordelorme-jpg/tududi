// === AVANCER SIMPLEMENT — Vault Search ===
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { useDebouncedCallback } from 'use-debounce';
import { searchContent } from '../../utils/vaultService';
import type { VaultSearchResult } from '../../types/vault';

interface VaultSearchProps {
    onSelectResult: (path: string) => void;
}

export default function VaultSearch({ onSelectResult }: VaultSearchProps) {
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<VaultSearchResult[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    // Close dropdown on outside click
    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const doSearch = useDebouncedCallback(async (q: string) => {
        if (q.length < 2) {
            setResults([]);
            setIsOpen(false);
            return;
        }
        setIsLoading(true);
        try {
            const res = await searchContent(q);
            setResults(res);
            setIsOpen(true);
        } catch {
            setResults([]);
        } finally {
            setIsLoading(false);
        }
    }, 500);

    const handleChange = useCallback(
        (e: React.ChangeEvent<HTMLInputElement>) => {
            const value = e.target.value;
            setQuery(value);
            doSearch(value);
        },
        [doSearch]
    );

    const handleSelect = useCallback(
        (path: string) => {
            onSelectResult(path);
            setIsOpen(false);
            setQuery('');
        },
        [onSelectResult]
    );

    // Highlight query in text
    function highlightMatch(text: string, q: string) {
        if (!q) return text;
        const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
        return parts.map((part, i) =>
            part.toLowerCase() === q.toLowerCase() ? (
                <mark key={i} className="bg-yellow-200 dark:bg-yellow-700 rounded px-0.5">
                    {part}
                </mark>
            ) : (
                part
            )
        );
    }

    return (
        <div ref={containerRef} className="relative px-3 pb-2">
            {/* Search input */}
            <div className="relative">
                <MagnifyingGlassIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                    type="text"
                    value={query}
                    onChange={handleChange}
                    onFocus={() => results.length > 0 && setIsOpen(true)}
                    placeholder="Rechercher..."
                    className="w-full pl-8 pr-3 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                />
                {isLoading && (
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                        <div className="h-3.5 w-3.5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
            </div>

            {/* Results dropdown */}
            {isOpen && (
                <div className="absolute left-3 right-3 top-full mt-1 z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md shadow-lg max-h-64 overflow-y-auto">
                    {results.length === 0 ? (
                        <p className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">
                            Aucun résultat pour « {query} »
                        </p>
                    ) : (
                        results.map((result) => (
                            <button
                                key={result.path}
                                onClick={() => handleSelect(result.path)}
                                className="w-full text-left px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 border-b border-gray-100 dark:border-gray-700 last:border-b-0"
                            >
                                <div className="text-sm font-medium text-gray-800 dark:text-gray-200 truncate">
                                    {result.path.split('/').pop()}
                                </div>
                                <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                                    {result.path}
                                </div>
                                {result.matches[0] && (
                                    <div className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 truncate">
                                        {highlightMatch(result.matches[0].text, query)}
                                    </div>
                                )}
                            </button>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}
