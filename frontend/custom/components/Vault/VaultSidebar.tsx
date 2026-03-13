// === AVANCER SIMPLEMENT — Vault Sidebar (File Tree — deux sections) ===
import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
    FolderIcon,
    FolderOpenIcon,
    DocumentTextIcon,
    DocumentPlusIcon,
    FolderPlusIcon,
    PlusIcon,
    EllipsisHorizontalIcon,
    ChevronDownIcon,
    ChevronRightIcon,
} from '@heroicons/react/24/outline';
import type { VaultTreeNode } from '../../types/vault';

type VaultName = 'contenu' | 'reseaux' | 'perso';

interface VaultSidebarProps {
    treeContenu: VaultTreeNode[];
    treeReseaux: VaultTreeNode[];
    treePerso: VaultTreeNode[];
    selectedPath: string | null;
    selectedVault: VaultName | null;
    onSelectFile: (path: string, vault: VaultName) => void;
    onCreateFile: (folderPath: string, vault: VaultName) => void;
    onCreateFolder: (parentPath: string, vault: VaultName) => void;
    onRename: (oldPath: string, newPath: string, vault: VaultName) => void;
    onDelete: (path: string, vault: VaultName) => void;
    isLoading: boolean;
}

// --- Context menu ---

interface ContextMenuState {
    x: number;
    y: number;
    node: VaultTreeNode;
    vault: VaultName;
}

function ContextMenu({
    state,
    onClose,
    onCreateFile,
    onCreateFolder,
    onRename,
    onDelete,
}: {
    state: ContextMenuState;
    onClose: () => void;
    onCreateFile: (folderPath: string, vault: VaultName) => void;
    onCreateFolder: (parentPath: string, vault: VaultName) => void;
    onRename: (path: string, vault: VaultName) => void;
    onDelete: (path: string, vault: VaultName) => void;
}) {
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                onClose();
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [onClose]);

    const isFolder = state.node.type === 'folder';
    const items: Array<{ label: string; action: () => void }> = [];

    if (isFolder) {
        items.push({ label: 'Nouveau fichier ici', action: () => { onCreateFile(state.node.path, state.vault); onClose(); } });
        items.push({ label: 'Nouveau dossier ici', action: () => { onCreateFolder(state.node.path, state.vault); onClose(); } });
    }
    items.push({ label: 'Renommer', action: () => { onRename(state.node.path, state.vault); onClose(); } });
    items.push({ label: 'Supprimer', action: () => { onDelete(state.node.path, state.vault); onClose(); } });

    return (
        <div
            ref={menuRef}
            className="fixed z-50 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md shadow-lg py-1 min-w-[160px]"
            style={{ top: state.y, left: state.x }}
        >
            {items.map((item) => (
                <button
                    key={item.label}
                    onClick={item.action}
                    className="w-full text-left px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                    {item.label}
                </button>
            ))}
        </div>
    );
}

// --- Tree node ---

function TreeNode({
    node,
    depth,
    selectedPath,
    selectedVault,
    currentVault,
    expandedFolders,
    onToggleFolder,
    onSelectFile,
    onContextMenu,
    onCreateFile,
    onCreateFolder,
}: {
    node: VaultTreeNode;
    depth: number;
    selectedPath: string | null;
    selectedVault: VaultName | null;
    currentVault: VaultName;
    expandedFolders: Set<string>;
    onToggleFolder: (path: string, vault: VaultName) => void;
    onSelectFile: (path: string, vault: VaultName) => void;
    onContextMenu: (e: React.MouseEvent, node: VaultTreeNode, vault: VaultName) => void;
    onCreateFile: (folderPath: string, vault: VaultName) => void;
    onCreateFolder: (parentPath: string, vault: VaultName) => void;
}) {
    const isFolder = node.type === 'folder';
    // Clé unique = vault:path pour éviter les collisions entre vaults
    const folderKey = `${currentVault}:${node.path}`;
    const isExpanded = expandedFolders.has(folderKey);
    const isSelected = node.path === selectedPath && currentVault === selectedVault;
    const paddingLeft = 8 + depth * 16;

    if (isFolder) {
        return (
            <>
                <button
                    className={`flex items-center w-full py-1.5 pr-2 text-sm rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 group`}
                    style={{ paddingLeft }}
                    onClick={() => onToggleFolder(node.path, currentVault)}
                    onContextMenu={(e) => onContextMenu(e, node, currentVault)}
                >
                    {isExpanded ? (
                        <FolderOpenIcon className="h-4 w-4 mr-1.5 text-blue-500 flex-shrink-0" />
                    ) : (
                        <FolderIcon className="h-4 w-4 mr-1.5 text-gray-400 flex-shrink-0" />
                    )}
                    <span className="truncate font-medium">{node.name}</span>
                    <span className="ml-auto flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                        <span
                            onClick={(e) => { e.stopPropagation(); onCreateFile(node.path, currentVault); }}
                            className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                            title="Nouveau fichier ici"
                        >
                            <DocumentPlusIcon className="h-3.5 w-3.5" />
                        </span>
                        <span
                            onClick={(e) => { e.stopPropagation(); onCreateFolder(node.path, currentVault); }}
                            className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                            title="Nouveau sous-dossier ici"
                        >
                            <FolderPlusIcon className="h-3.5 w-3.5" />
                        </span>
                        <span
                            onClick={(e) => { e.stopPropagation(); onContextMenu(e, node, currentVault); }}
                            className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                        >
                            <EllipsisHorizontalIcon className="h-4 w-4" />
                        </span>
                    </span>
                </button>
                {isExpanded && node.children && (
                    <div>
                        {node.children.map((child) => (
                            <TreeNode
                                key={child.path}
                                node={child}
                                depth={depth + 1}
                                selectedPath={selectedPath}
                                selectedVault={selectedVault}
                                currentVault={currentVault}
                                expandedFolders={expandedFolders}
                                onToggleFolder={onToggleFolder}
                                onSelectFile={onSelectFile}
                                onContextMenu={onContextMenu}
                                onCreateFile={onCreateFile}
                                onCreateFolder={onCreateFolder}
                            />
                        ))}
                    </div>
                )}
            </>
        );
    }

    return (
        <button
            className={`flex items-center w-full py-1.5 pr-2 text-sm rounded-md group ${
                isSelected
                    ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
            }`}
            style={{ paddingLeft }}
            onClick={() => onSelectFile(node.path, currentVault)}
            onContextMenu={(e) => onContextMenu(e, node, currentVault)}
        >
            <DocumentTextIcon className="h-4 w-4 mr-1.5 flex-shrink-0" />
            <span className="truncate">{node.name}</span>
            <span
                className="ml-auto opacity-0 group-hover:opacity-100"
                onClick={(e) => { e.stopPropagation(); onContextMenu(e, node, currentVault); }}
            >
                <EllipsisHorizontalIcon className="h-4 w-4 text-gray-400" />
            </span>
        </button>
    );
}

// --- Skeleton ---

function TreeSkeleton() {
    return (
        <div className="space-y-2 p-3">
            {[...Array(6)].map((_, i) => (
                <div
                    key={i}
                    className="h-5 bg-gray-200 dark:bg-gray-700 rounded animate-pulse"
                    style={{ width: `${60 + (i * 7) % 30}%`, marginLeft: i % 3 === 0 ? 0 : 16 }}
                />
            ))}
        </div>
    );
}

// --- Persistence ---

const STORAGE_KEY = 'vault-expanded-folders';
const SECTION_CONTENU_KEY = 'vault-section-contenu-open';
const SECTION_RESEAUX_KEY = 'vault-section-reseaux-open';
const SECTION_PERSO_KEY = 'vault-section-perso-open';

function loadExpandedFolders(): Set<string> {
    try {
        const stored = sessionStorage.getItem(STORAGE_KEY);
        if (stored) return new Set(JSON.parse(stored));
    } catch { /* ignore */ }
    return new Set<string>();
}

function saveExpandedFolders(folders: Set<string>) {
    try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...folders]));
    } catch { /* ignore */ }
}

function loadSectionOpen(key: string, defaultVal: boolean): boolean {
    try {
        const val = localStorage.getItem(key);
        if (val !== null) return val === 'true';
    } catch { /* ignore */ }
    return defaultVal;
}

// --- Section header component ---

function SectionHeader({
    label,
    isOpen,
    onToggle,
    onCreateFile,
    onCreateFolder,
}: {
    label: string;
    isOpen: boolean;
    onToggle: () => void;
    onCreateFile: () => void;
    onCreateFolder: () => void;
}) {
    return (
        <div className="flex items-center px-3 py-1.5 border-b border-gray-200 dark:border-gray-700 group">
            <button
                onClick={onToggle}
                className="flex items-center flex-1 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
            >
                {isOpen ? (
                    <ChevronDownIcon className="h-3 w-3 mr-1 flex-shrink-0" />
                ) : (
                    <ChevronRightIcon className="h-3 w-3 mr-1 flex-shrink-0" />
                )}
                {label}
            </button>
            <span className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all">
                <button
                    onClick={(e) => { e.stopPropagation(); onCreateFile(); }}
                    className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                    title={`Nouveau fichier — ${label}`}
                >
                    <DocumentPlusIcon className="h-3.5 w-3.5" />
                </button>
                <button
                    onClick={(e) => { e.stopPropagation(); onCreateFolder(); }}
                    className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                    title={`Nouveau dossier — ${label}`}
                >
                    <FolderPlusIcon className="h-3.5 w-3.5" />
                </button>
            </span>
        </div>
    );
}

// --- Main sidebar ---

export default function VaultSidebar({
    treeContenu,
    treeReseaux,
    treePerso,
    selectedPath,
    selectedVault,
    onSelectFile,
    onCreateFile,
    onCreateFolder,
    onRename,
    onDelete,
    isLoading,
}: VaultSidebarProps) {
    const [expandedFolders, setExpandedFolders] = useState<Set<string>>(loadExpandedFolders);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
    const [sectionContenuOpen, setSectionContenuOpen] = useState(() => loadSectionOpen(SECTION_CONTENU_KEY, true));
    const [sectionReseauxOpen, setSectionReseauxOpen] = useState(() => loadSectionOpen(SECTION_RESEAUX_KEY, false));
    const [sectionPersoOpen, setSectionPersoOpen] = useState(() => loadSectionOpen(SECTION_PERSO_KEY, true));

    const toggleSection = useCallback((key: string, setter: React.Dispatch<React.SetStateAction<boolean>>) => {
        setter(prev => {
            const next = !prev;
            try { localStorage.setItem(key, String(next)); } catch { /* ignore */ }
            return next;
        });
    }, []);

    const onToggleFolder = useCallback((nodePath: string, vault: VaultName) => {
        const key = `${vault}:${nodePath}`;
        setExpandedFolders((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            saveExpandedFolders(next);
            return next;
        });
    }, []);

    const handleContextMenu = useCallback((e: React.MouseEvent, node: VaultTreeNode, vault: VaultName) => {
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({ x: e.clientX, y: e.clientY, node, vault });
    }, []);

    const handleRename = useCallback((nodePath: string, vault: VaultName) => {
        const name = nodePath.split('/').pop() || '';
        const newName = prompt('Nouveau nom :', name);
        if (newName && newName !== name) {
            const parts = nodePath.split('/');
            parts[parts.length - 1] = newName;
            onRename(nodePath, parts.join('/'), vault);
        }
    }, [onRename]);

    if (isLoading) {
        return (
            <div className="h-full flex flex-col">
                <div className="p-3 border-b border-gray-200 dark:border-gray-700">
                    <span className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Vault</span>
                </div>
                <TreeSkeleton />
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col">
            {/* Tree */}
            <div className="flex-1 overflow-y-auto">
                {/* Section CONTENU */}
                <SectionHeader
                    label="Contenu"
                    isOpen={sectionContenuOpen}
                    onToggle={() => toggleSection(SECTION_CONTENU_KEY, setSectionContenuOpen)}
                    onCreateFile={() => onCreateFile('', 'contenu')}
                    onCreateFolder={() => onCreateFolder('', 'contenu')}
                />
                {sectionContenuOpen && (
                    <div className="p-1.5">
                        {treeContenu.length === 0 ? (
                            <p className="text-xs text-gray-500 dark:text-gray-400 p-2 text-center">Vault vide</p>
                        ) : (
                            treeContenu.map((node) => (
                                <TreeNode
                                    key={node.path}
                                    node={node}
                                    depth={0}
                                    selectedPath={selectedPath}
                                    selectedVault={selectedVault}
                                    currentVault="contenu"
                                    expandedFolders={expandedFolders}
                                    onToggleFolder={onToggleFolder}
                                    onSelectFile={onSelectFile}
                                    onContextMenu={handleContextMenu}
                                    onCreateFile={onCreateFile}
                                    onCreateFolder={onCreateFolder}
                                />
                            ))
                        )}
                    </div>
                )}

                {/* Section RÉSEAUX SOCIAUX */}
                <SectionHeader
                    label="Réseaux sociaux"
                    isOpen={sectionReseauxOpen}
                    onToggle={() => toggleSection(SECTION_RESEAUX_KEY, setSectionReseauxOpen)}
                    onCreateFile={() => onCreateFile('', 'reseaux')}
                    onCreateFolder={() => onCreateFolder('', 'reseaux')}
                />
                {sectionReseauxOpen && (
                    <div className="p-1.5">
                        {treeReseaux.length === 0 ? (
                            <p className="text-xs text-gray-500 dark:text-gray-400 p-2 text-center">Vault vide</p>
                        ) : (
                            treeReseaux.map((node) => (
                                <TreeNode
                                    key={node.path}
                                    node={node}
                                    depth={0}
                                    selectedPath={selectedPath}
                                    selectedVault={selectedVault}
                                    currentVault="reseaux"
                                    expandedFolders={expandedFolders}
                                    onToggleFolder={onToggleFolder}
                                    onSelectFile={onSelectFile}
                                    onContextMenu={handleContextMenu}
                                    onCreateFile={onCreateFile}
                                    onCreateFolder={onCreateFolder}
                                />
                            ))
                        )}
                    </div>
                )}

                {/* Section PERSONNEL */}
                <SectionHeader
                    label="Personnel"
                    isOpen={sectionPersoOpen}
                    onToggle={() => toggleSection(SECTION_PERSO_KEY, setSectionPersoOpen)}
                    onCreateFile={() => onCreateFile('', 'perso')}
                    onCreateFolder={() => onCreateFolder('', 'perso')}
                />
                {sectionPersoOpen && (
                    <div className="p-1.5">
                        {treePerso.length === 0 ? (
                            <p className="text-xs text-gray-500 dark:text-gray-400 p-2 text-center">Vault vide</p>
                        ) : (
                            treePerso.map((node) => (
                                <TreeNode
                                    key={node.path}
                                    node={node}
                                    depth={0}
                                    selectedPath={selectedPath}
                                    selectedVault={selectedVault}
                                    currentVault="perso"
                                    expandedFolders={expandedFolders}
                                    onToggleFolder={onToggleFolder}
                                    onSelectFile={onSelectFile}
                                    onContextMenu={handleContextMenu}
                                    onCreateFile={onCreateFile}
                                    onCreateFolder={onCreateFolder}
                                />
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Context menu */}
            {contextMenu && (
                <ContextMenu
                    state={contextMenu}
                    onClose={() => setContextMenu(null)}
                    onCreateFile={onCreateFile}
                    onCreateFolder={onCreateFolder}
                    onRename={handleRename}
                    onDelete={onDelete}
                />
            )}
        </div>
    );
}
