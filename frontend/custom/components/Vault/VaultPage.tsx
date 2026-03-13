// === AVANCER SIMPLEMENT — Vault Page (Main Container) ===
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebouncedCallback } from 'use-debounce';
import { Bars3Icon, CheckIcon, ExclamationTriangleIcon, ClipboardDocumentIcon, ClipboardDocumentCheckIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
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

type VaultName = 'contenu' | 'reseaux' | 'perso';
type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'conflict' | 'error';

function isDarkModeEnabled(): boolean {
    try {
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

    // Trees pour les trois vaults
    const [treeContenu, setTreeContenu] = useState<VaultTreeNode[]>([]);
    const [treeReseaux, setTreeReseaux] = useState<VaultTreeNode[]>([]);
    const [treePerso, setTreePerso] = useState<VaultTreeNode[]>([]);

    // Sélection : vault + chemin
    const [selectedVault, setSelectedVault] = useState<VaultName | null>(null);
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

    const lastModifiedRef = useRef<string | undefined>(undefined);
    const [pathCopied, setPathCopied] = useState(false);

    const [searchParams] = useSearchParams();

    // Load both trees on mount + re-trigger on ?new=true navigation
    useEffect(() => {
        loadTrees();
    }, [searchParams]);

    async function loadTrees() {
        setIsTreeLoading(true);
        try {
            const [dataContenu, dataReseaux, dataPerso] = await Promise.all([
                fetchTree('contenu'),
                fetchTree('reseaux'),
                fetchTree('perso'),
            ]);
            setTreeContenu(dataContenu);
            setTreeReseaux(dataReseaux);
            setTreePerso(dataPerso);

            // Restore last file from localStorage ou query param
            const params = new URLSearchParams(window.location.search);
            const newParam = params.get('new');
            if (newParam === 'true') {
                window.history.replaceState({}, '', window.location.pathname);
                setTimeout(() => {
                    const name = prompt('Nom du fichier (sans .md) :');
                    if (name) {
                        const slug = name.toLowerCase().replace(/[^a-z0-9àâäéèêëïîôùûüÿçœæ]+/g, '-').replace(/^-|-$/g, '');
                        const relativePath = `${slug}.md`;
                        createFile(relativePath, '', { title: name }, 'contenu').then(() => {
                            loadTrees();
                            handleSelectFile(relativePath, 'contenu');
                        });
                    }
                }, 100);
                return;
            }

            const lastVault = (localStorage.getItem('vault-last-vault') as VaultName | null) || 'contenu';
            const pathParam = params.get('path') || localStorage.getItem('vault-last-path');
            if (pathParam && lastVault) {
                setSelectedVault(lastVault);
                setSelectedPath(pathParam);
                setIsFileLoading(true);
                try {
                    const fileData = await fetchFile(pathParam, lastVault);
                    setFileContent(fileData);
                    editorContentRef.current = fileData.content;
                    setInitialContent(fileData.content);
                    setCurrentFrontmatter(fileData.frontmatter);
                    lastModifiedRef.current = fileData.lastModified;
                    setSaveStatus('saved');
                } catch {
                    localStorage.removeItem('vault-last-path');
                    localStorage.removeItem('vault-last-vault');
                    setSelectedPath(null);
                    setSelectedVault(null);
                } finally {
                    setIsFileLoading(false);
                }
            }
        } catch {
            showErrorToast('Erreur de chargement des vaults');
        } finally {
            setIsTreeLoading(false);
        }
    }

    // Select a file
    const handleSelectFile = useCallback(async (filePath: string, vault: VaultName) => {
        setSelectedPath(filePath);
        setSelectedVault(vault);
        localStorage.setItem('vault-last-path', filePath);
        localStorage.setItem('vault-last-vault', vault);
        setIsFileLoading(true);
        setIsMobileTreeOpen(false);
        try {
            const data = await fetchFile(filePath, vault);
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
        async (filePath: string, vault: VaultName, content: string, frontmatter: VaultFrontmatter) => {
            setSaveStatus('saving');
            try {
                const res = await updateFile(filePath, content, frontmatter, lastModifiedRef.current, vault);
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
        if (selectedPath && selectedVault) {
            doSave(selectedPath, selectedVault, content, currentFrontmatter);
        }
    }, [selectedPath, selectedVault, currentFrontmatter, doSave]);

    const handleFrontmatterChange = useCallback((fm: VaultFrontmatter) => {
        setCurrentFrontmatter(fm);
        setSaveStatus('unsaved');
        if (selectedPath && selectedVault) {
            doSave(selectedPath, selectedVault, editorContentRef.current, fm);
        }
    }, [selectedPath, selectedVault, doSave]);

    // Force save (conflict override)
    const handleForceSave = useCallback(async () => {
        if (!selectedPath || !selectedVault) return;
        setSaveStatus('saving');
        try {
            const res = await updateFile(selectedPath, editorContentRef.current, currentFrontmatter, undefined, selectedVault);
            lastModifiedRef.current = res.lastModified;
            setSaveStatus('saved');
        } catch {
            setSaveStatus('error');
        }
    }, [selectedPath, selectedVault, currentFrontmatter]);

    // Reload from disk
    const handleReload = useCallback(async () => {
        if (!selectedPath || !selectedVault) return;
        await handleSelectFile(selectedPath, selectedVault);
    }, [selectedPath, selectedVault, handleSelectFile]);

    // Create file
    const handleCreateFile = useCallback(async (folderPath: string, vault: VaultName) => {
        const name = prompt('Nom du fichier (sans .md) :');
        if (!name) return;
        const slug = slugify(name);
        const relativePath = folderPath ? `${folderPath}/${slug}.md` : `${slug}.md`;
        try {
            await createFile(relativePath, '', { title: name }, vault);
            await loadTrees();
            handleSelectFile(relativePath, vault);
        } catch {
            showErrorToast('Erreur lors de la création du fichier');
        }
    }, [showErrorToast, handleSelectFile]);

    // Create folder
    const handleCreateFolder = useCallback(async (parentPath: string, vault: VaultName) => {
        const name = prompt('Nom du dossier :');
        if (!name) return;
        const slug = slugify(name);
        const relativePath = parentPath ? `${parentPath}/${slug}` : slug;
        try {
            await createFolder(relativePath, vault);
            await loadTrees();
        } catch {
            showErrorToast('Erreur lors de la création du dossier');
        }
    }, [showErrorToast]);

    // Delete
    const handleDelete = useCallback(async (filePath: string, vault: VaultName) => {
        const name = filePath.split('/').pop();
        if (!confirm(`Supprimer "${name}" ?`)) return;
        try {
            await deleteFile(filePath, vault);
            await loadTrees();
            if (selectedPath === filePath && selectedVault === vault) {
                setSelectedPath(null);
                setSelectedVault(null);
                setFileContent(null);
                editorContentRef.current = '';
            }
            showSuccessToast('Élément supprimé');
        } catch {
            showErrorToast('Erreur lors de la suppression');
        }
    }, [selectedPath, selectedVault, showSuccessToast, showErrorToast]);

    // Rename
    const handleRename = useCallback(async (oldPath: string, newPath: string, vault: VaultName) => {
        try {
            await renameItem(oldPath, newPath, vault);
            await loadTrees();
            if (selectedPath === oldPath && selectedVault === vault) {
                setSelectedPath(newPath);
            }
        } catch {
            showErrorToast('Erreur lors du renommage');
        }
    }, [selectedPath, selectedVault, showErrorToast]);

    // Breadcrumb label
    function getBreadcrumbVaultLabel(vault: VaultName): string {
        if (vault === 'perso') return 'Perso';
        if (vault === 'reseaux') return 'Réseaux';
        return 'Contenu';
    }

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

                <div className="flex-1 flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 truncate min-w-0">
                    {selectedPath && selectedVault ? (
                        <>
                            <button
                                onClick={() => {
                                    setSelectedPath(null);
                                    setSelectedVault(null);
                                    window.history.replaceState({}, '', '/custom/vault');
                                }}
                                className="hover:text-gray-900 dark:hover:text-white transition-colors shrink-0"
                            >Vault</button>
                            <span className="text-gray-300 dark:text-gray-600 shrink-0">/</span>
                            <span className="shrink-0">{getBreadcrumbVaultLabel(selectedVault)}</span>
                            {selectedPath.split('/').map((segment, i, arr) => {
                                const isLast = i === arr.length - 1;
                                return (
                                    <span key={i} className="flex items-center gap-1 min-w-0">
                                        <span className="text-gray-300 dark:text-gray-600 shrink-0">/</span>
                                        {isLast ? (
                                            <span className="text-gray-700 dark:text-gray-200 font-medium truncate">{segment}</span>
                                        ) : (
                                            <span className="shrink-0">{segment}</span>
                                        )}
                                    </span>
                                );
                            })}
                            <button
                                onClick={() => {
                                    try {
                                        const fullPath = `/vaults/${selectedVault}/${selectedPath}`;
                                        const ta = document.createElement('textarea');
                                        ta.value = fullPath;
                                        ta.style.position = 'fixed';
                                        ta.style.opacity = '0';
                                        document.body.appendChild(ta);
                                        ta.select();
                                        document.execCommand('copy');
                                        document.body.removeChild(ta);
                                        setPathCopied(true);
                                        setTimeout(() => setPathCopied(false), 2000);
                                    } catch {
                                        // ignore
                                    }
                                }}
                                className="ml-1 p-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors shrink-0"
                                title="Copier le chemin"
                            >
                                {pathCopied ? (
                                    <ClipboardDocumentCheckIcon className="h-3.5 w-3.5 text-green-500" />
                                ) : (
                                    <ClipboardDocumentIcon className="h-3.5 w-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" />
                                )}
                            </button>
                            <button
                                onClick={() => {
                                    if (selectedPath && selectedVault) {
                                        handleSelectFile(selectedPath, selectedVault);
                                    }
                                }}
                                className="ml-0.5 p-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors shrink-0"
                                title="Rafraîchir le fichier"
                            >
                                <ArrowPathIcon className="h-3.5 w-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" />
                            </button>
                        </>
                    ) : (
                        <span className="font-semibold text-gray-700 dark:text-gray-300">Vault</span>
                    )}
                </div>

                <SaveBadge />
            </div>

            {/* Body */}
            <div className="flex-1 flex overflow-hidden relative">
                {/* Sidebar — desktop */}
                <div className="hidden lg:flex flex-col w-80 border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 overflow-hidden shrink-0">
                    <VaultSearch onSelectResult={(path) => {
                        // Search searches vault contenu by default
                        handleSelectFile(path, selectedVault || 'contenu');
                    }} />
                    <div className="flex-1 overflow-hidden">
                        <VaultSidebar
                            treeContenu={treeContenu}
                            treeReseaux={treeReseaux}
                            treePerso={treePerso}
                            selectedPath={selectedPath}
                            selectedVault={selectedVault}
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
                            className="w-80 h-full bg-white dark:bg-gray-900/95 flex flex-col shadow-xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <VaultSearch onSelectResult={(path) => {
                                handleSelectFile(path, selectedVault || 'contenu');
                                setIsMobileTreeOpen(false);
                            }} />
                            <div className="flex-1 overflow-hidden">
                                <VaultSidebar
                                    treeContenu={treeContenu}
                                    treeReseaux={treeReseaux}
                                    treePerso={treePerso}
                                    selectedPath={selectedPath}
                                    selectedVault={selectedVault}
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
                <div className="flex-1 flex flex-row overflow-hidden bg-white dark:bg-gray-950 relative">
                    {selectedPath && selectedVault ? (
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
                                selectedVault={selectedVault}
                                typoConfig={typoConfig}
                                onTypoUpdate={typoUpdate}
                                onTypoReset={typoReset}
                                onClassified={async (newPath) => {
                                    const [dataContenu, dataReseaux, dataPerso] = await Promise.all([
                                        fetchTree('contenu'),
                                        fetchTree('reseaux'),
                                        fetchTree('perso'),
                                    ]);
                                    setTreeContenu(dataContenu);
                                    setTreeReseaux(dataReseaux);
                                    setTreePerso(dataPerso);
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
    );
}
