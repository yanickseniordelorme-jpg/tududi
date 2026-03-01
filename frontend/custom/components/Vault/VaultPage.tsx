// === AVANCER SIMPLEMENT — Vault Page (Main Container) ===
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useDebouncedCallback } from 'use-debounce';
import { Bars3Icon, CheckIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { useToast } from '../../../components/Shared/ToastContext';
import VaultSidebar from './VaultSidebar';
import VaultEditor from './VaultEditor';
import FrontmatterPanel from './FrontmatterPanel';
import { useTypography, applyTypographyVars } from './TypographySettings';
import VaultSearch from './VaultSearch';
import type { VaultTreeNode, VaultFileContent, VaultFrontmatter } from '../../types/vault';
import {
    fetchTree,
    fetchFile,
    updateFile,
    createFile,
    deleteFile,
    createFolder,
    renameItem,
} from '../../utils/vaultService';

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'error';

function isDarkModeEnabled(): boolean {
    try {
        // Core app uses 'darkMode' key; some pages use 'isDarkMode' — check both
        return (
            localStorage.getItem('darkMode') === 'true' ||
            JSON.parse(localStorage.getItem('isDarkMode') || 'false') ||
            document.documentElement.classList.contains('dark') ||
            document.body.classList.contains('dark-mode')
        );
    } catch {
        return false;
    }
}

function slugify(name: string): string {
    return name
        .toLowerCase()
        .replace(/[àáâã]/g, 'a')
        .replace(/[éèêë]/g, 'e')
        .replace(/[îï]/g, 'i')
        .replace(/[ôö]/g, 'o')
        .replace(/[ùûü]/g, 'u')
        .replace(/[^a-z0-9\-_]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
}

export default function VaultPage() {
    const { showSuccessToast, showErrorToast } = useToast();

    const [tree, setTree] = useState<VaultTreeNode[]>([]);
    const [selectedPath, setSelectedPath] = useState<string | null>(null);
    const [fileContent, setFileContent] = useState<VaultFileContent | null>(null);
    const editorContentRef = useRef('');
    const [initialContent, setInitialContent] = useState('');
    const [currentFrontmatter, setCurrentFrontmatter] = useState<VaultFrontmatter>({});
    const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
    const [isTreeLoading, setIsTreeLoading] = useState(true);
    const [isFileLoading, setIsFileLoading] = useState(false);
    const [isMobileTreeOpen, setIsMobileTreeOpen] = useState(false);
    const [isFrontmatterCollapsed, setIsFrontmatterCollapsed] = useState(false);
    const isDarkMode = isDarkModeEnabled();
    const { config: typoConfig, update: typoUpdate, reset: typoReset } = useTypography();

    // Track last saved state to detect conflict
    const lastModifiedRef = useRef<string | undefined>(undefined);

    // Load tree on mount
    useEffect(() => {
        loadTree();
    }, []);

    async function loadTree() {
        setIsTreeLoading(true);
        try {
            const data = await fetchTree();
            setTree(data);
            // === AVANCER SIMPLEMENT === Auto-open file from ?path= query param or create from ?new=true
            const params = new URLSearchParams(window.location.search);
            const newParam = params.get('new');
            if (newParam === 'true') {
                // Clear the ?new=true from URL
                window.history.replaceState({}, '', window.location.pathname);
                // Trigger new file creation at root after a tick
                setTimeout(() => {
                    const name = prompt('Nom du fichier (sans .md) :');
                    if (name) {
                        const slug = name.toLowerCase().replace(/[^a-z0-9àâäéèêëïîôùûüÿçœæ]+/g, '-').replace(/^-|-$/g, '');
                        const relativePath = `${slug}.md`;
                        createFile(relativePath, '', { title: name }).then(() => {
                            loadTree();
                            handleSelectFile(relativePath);
                        });
                    }
                }, 100);
            }
            const pathParam = params.get('path');
            if (pathParam) {
                setSelectedPath(pathParam);
                setIsFileLoading(true);
                const fileData = await fetchFile(pathParam);
                setFileContent(fileData);
                editorContentRef.current = fileData.content;
                setInitialContent(fileData.content);
                setCurrentFrontmatter(fileData.frontmatter);
                lastModifiedRef.current = fileData.lastModified;
                setSaveStatus('saved');
                setIsFileLoading(false);
            }
        } catch {
            showErrorToast('Erreur de chargement du vault');
        } finally {
            setIsTreeLoading(false);
        }
    }

    // Select a file
    const handleSelectFile = useCallback(async (path: string) => {
        setSelectedPath(path);
        setIsFileLoading(true);
        setIsMobileTreeOpen(false);
        try {
            const data = await fetchFile(path);
            setFileContent(data);
            editorContentRef.current = data.content;
            setInitialContent(data.content);
            setCurrentFrontmatter(data.frontmatter);
            lastModifiedRef.current = data.lastModified;
            setSaveStatus('saved');
        } catch {
            showErrorToast('Erreur de chargement du fichier');
        } finally {
            setIsFileLoading(false);
        }
    }, [showErrorToast]);

    // Auto-save with debounce (3s)
    const doSave = useDebouncedCallback(
        async (path: string, content: string, frontmatter: VaultFrontmatter) => {
            setSaveStatus('saving');
            try {
                const res = await updateFile(path, content, frontmatter, lastModifiedRef.current);
                if (res.conflict) {
                    setSaveStatus('conflict');
                    showErrorToast('Ce fichier a été modifié ailleurs. Rechargez ou forcez la sauvegarde.');
                } else {
                    lastModifiedRef.current = res.lastModified;
                    setSaveStatus('saved');
                }
            } catch {
                setSaveStatus('error');
                showErrorToast('Erreur lors de la sauvegarde');
            }
        },
        3000
    );

    const handleEditorChange = useCallback((content: string) => {
        editorContentRef.current = content;
        setSaveStatus('unsaved');
        if (selectedPath) {
            doSave(selectedPath, content, currentFrontmatter);
        }
    }, [selectedPath, currentFrontmatter, doSave]);

    const handleFrontmatterChange = useCallback((fm: VaultFrontmatter) => {
        setCurrentFrontmatter(fm);
        setSaveStatus('unsaved');
        if (selectedPath) {
            doSave(selectedPath, editorContentRef.current, fm);
        }
    }, [selectedPath, doSave]);

    // Force save (conflict override)
    const handleForceSave = useCallback(async () => {
        if (!selectedPath) return;
        setSaveStatus('saving');
        try {
            const res = await updateFile(selectedPath, editorContentRef.current, currentFrontmatter);
            lastModifiedRef.current = res.lastModified;
            setSaveStatus('saved');
        } catch {
            setSaveStatus('error');
        }
    }, [selectedPath, currentFrontmatter]);

    // Reload from disk (conflict resolution)
    const handleReload = useCallback(async () => {
        if (!selectedPath) return;
        await handleSelectFile(selectedPath);
    }, [selectedPath, handleSelectFile]);

    // Create file
    const handleCreateFile = useCallback(async (folderPath: string) => {
        const name = prompt('Nom du fichier (sans .md) :');
        if (!name) return;
        const slug = slugify(name);
        const relativePath = folderPath ? `${folderPath}/${slug}.md` : `${slug}.md`;
        try {
            await createFile(relativePath, '', { title: name });
            await loadTree();
            handleSelectFile(relativePath);
        } catch {
            showErrorToast('Erreur lors de la création du fichier');
        }
    }, [showErrorToast, handleSelectFile]);

    // Create folder
    const handleCreateFolder = useCallback(async (parentPath: string) => {
        const name = prompt('Nom du dossier :');
        if (!name) return;
        const slug = slugify(name);
        const relativePath = parentPath ? `${parentPath}/${slug}` : slug;
        try {
            await createFolder(relativePath);
            await loadTree();
        } catch {
            showErrorToast('Erreur lors de la création du dossier');
        }
    }, [showErrorToast]);

    // Delete
    const handleDelete = useCallback(async (path: string) => {
        const name = path.split('/').pop();
        if (!confirm(`Supprimer "${name}" ?`)) return;
        try {
            await deleteFile(path);
            await loadTree();
            if (selectedPath === path) {
                setSelectedPath(null);
                setFileContent(null);
                editorContentRef.current = '';
            }
            showSuccessToast('Élément supprimé');
        } catch {
            showErrorToast('Erreur lors de la suppression');
        }
    }, [selectedPath, showSuccessToast, showErrorToast]);

    // Rename
    const handleRename = useCallback(async (oldPath: string, newPath: string) => {
        try {
            await renameItem(oldPath, newPath);
            await loadTree();
            if (selectedPath === oldPath) {
                setSelectedPath(newPath);
            }
        } catch {
            showErrorToast('Erreur lors du renommage');
        }
    }, [selectedPath, showErrorToast]);

    // Save status badge
    function SaveBadge() {
        if (saveStatus === 'saving') {
            return <span className="text-xs text-gray-400 animate-pulse">Sauvegarde...</span>;
        }
        if (saveStatus === 'saved') {
            return (
                <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                    <CheckIcon className="h-3.5 w-3.5" /> Sauvegardé
                </span>
            );
        }
        if (saveStatus === 'unsaved') {
            return <span className="text-xs text-yellow-500">● Non sauvegardé</span>;
        }
        if (saveStatus === 'conflict') {
            return (
                <span className="flex items-center gap-1 text-xs text-red-500">
                    <ExclamationTriangleIcon className="h-3.5 w-3.5" />
                    Conflit —{' '}
                    <button onClick={handleReload} className="underline hover:no-underline">
                        Recharger
                    </button>{' '}
                    /{' '}
                    <button onClick={handleForceSave} className="underline hover:no-underline">
                        Forcer
                    </button>
                </span>
            );
        }
        if (saveStatus === 'error') {
            return <span className="text-xs text-red-500">Erreur sauvegarde</span>;
        }
        return null;
    }

    return (
        <div className="vault-root h-full flex flex-col overflow-hidden">
            {/* Header */}
            <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shrink-0">
                {/* Mobile menu button */}
                <button
                    className="lg:hidden p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700"
                    onClick={() => setIsMobileTreeOpen((v) => !v)}
                >
                    <Bars3Icon className="h-5 w-5 text-gray-500" />
                </button>

                <h1 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex-1 truncate">
                    {selectedPath ? selectedPath.split('/').pop() : 'Vault'}
                </h1>

                <SaveBadge />
            </div>

            {/* Body */}
            <div className="flex-1 flex overflow-hidden relative">
                {/* Sidebar — desktop */}
                <div className="hidden lg:flex flex-col w-64 border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 overflow-hidden shrink-0">
                    <VaultSearch onSelectResult={handleSelectFile} />
                    <div className="flex-1 overflow-hidden">
                        <VaultSidebar
                            tree={tree}
                            selectedPath={selectedPath}
                            onSelectFile={handleSelectFile}
                            onCreateFile={handleCreateFile}
                            onCreateFolder={handleCreateFolder}
                            onRename={handleRename}
                            onDelete={handleDelete}
                            isLoading={isTreeLoading}
                        />
                    </div>
                </div>

                {/* Mobile sidebar overlay */}
                {isMobileTreeOpen && (
                    <div
                        className="lg:hidden fixed inset-0 z-40 bg-black/40"
                        onClick={() => setIsMobileTreeOpen(false)}
                    >
                        <div
                            className="w-80 h-full bg-white dark:bg-gray-900 flex flex-col shadow-xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <VaultSearch onSelectResult={handleSelectFile} />
                            <div className="flex-1 overflow-hidden">
                                <VaultSidebar
                                    tree={tree}
                                    selectedPath={selectedPath}
                                    onSelectFile={handleSelectFile}
                                    onCreateFile={handleCreateFile}
                                    onCreateFolder={handleCreateFolder}
                                    onRename={handleRename}
                                    onDelete={handleDelete}
                                    isLoading={isTreeLoading}
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* Editor + Frontmatter */}
                <div className="flex-1 flex flex-col overflow-hidden bg-white dark:bg-gray-950 relative">
                    {/* Breadcrumb */}
                    {selectedPath && (
                        <div className="flex items-center gap-1 px-4 py-1.5 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shrink-0">
                            <button
                                onClick={() => { setSelectedPath(null); window.history.replaceState({}, '', '/custom/vault'); }}
                                className="hover:text-gray-900 dark:hover:text-white transition-colors"
                            >Vault</button>
                            {selectedPath.split('/').map((segment, i, arr) => {
                                const isLast = i === arr.length - 1;
                                const partialPath = arr.slice(0, i + 1).join('/');
                                return (
                                    <span key={partialPath} className="flex items-center gap-1">
                                        <span className="text-gray-300 dark:text-gray-600">/</span>
                                        {isLast ? (
                                            <span className="text-gray-700 dark:text-gray-200 font-medium">{segment}</span>
                                        ) : (
                                            <button
                                                onClick={() => handleSelectFile(partialPath)}
                                                className="hover:text-gray-900 dark:hover:text-white transition-colors"
                                            >{segment}</button>
                                        )}
                                    </span>
                                );
                            })}
                        </div>
                    )}
                    <div className="flex-1 flex flex-row overflow-hidden">
                    {selectedPath ? (
                        <>
                            <div className="flex-1 overflow-y-auto min-h-0">
                                <VaultEditor
                                    content={initialContent}
                                    onChange={handleEditorChange}
                                    isDarkMode={isDarkMode}
                                    isLoading={isFileLoading}
                                />
                            </div>
                            <FrontmatterPanel
                                frontmatter={currentFrontmatter}
                                onChange={handleFrontmatterChange}
                                isCollapsed={isFrontmatterCollapsed}
                                onToggleCollapse={() => setIsFrontmatterCollapsed((v) => !v)}
                                vaultPath={selectedPath || undefined}
                                typoConfig={typoConfig}
                                onTypoUpdate={typoUpdate}
                                onTypoReset={typoReset}
                                onClassified={async (newPath) => {
                                    const data = await fetchTree();
                                    setTree(data);
                                    setSelectedPath(newPath);
                                    window.history.replaceState({}, '', '/custom/vault?path=' + encodeURIComponent(newPath));
                                    showSuccessToast('Fichier classé par Arnold ✨');
                                }}
                            />
                        </>
                    ) : (
                        <div className="flex-1 flex items-center justify-center text-gray-400 dark:text-gray-600 h-full">
                            <div className="text-center">
                                <p className="text-lg mb-2">📂</p>
                                <p className="text-sm">Sélectionne un fichier pour commencer</p>
                            </div>
                        </div>
                    )}
                    </div>
                </div>
            </div>
        </div>
    );
}
