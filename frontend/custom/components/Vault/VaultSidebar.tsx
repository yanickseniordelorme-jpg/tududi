// === AVANCER SIMPLEMENT — Vault Sidebar (File Tree) ===
import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
    FolderIcon,
    FolderOpenIcon,
    DocumentTextIcon,
    PlusIcon,
    EllipsisHorizontalIcon,
} from '@heroicons/react/24/outline';
import type { VaultTreeNode } from '../../types/vault';

interface VaultSidebarProps {
    tree: VaultTreeNode[];
    selectedPath: string | null;
    onSelectFile: (path: string) => void;
    onCreateFile: (folderPath: string) => void;
    onCreateFolder: (parentPath: string) => void;
    onRename: (oldPath: string, newPath: string) => void;
    onDelete: (path: string) => void;
    isLoading: boolean;
}

// --- Context menu ---

interface ContextMenuState {
    x: number;
    y: number;
    node: VaultTreeNode;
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
    onCreateFile: (folderPath: string) => void;
    onCreateFolder: (parentPath: string) => void;
    onRename: (path: string) => void;
    onDelete: (path: string) => void;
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
        items.push({ label: 'Nouveau fichier ici', action: () => { onCreateFile(state.node.path); onClose(); } });
        items.push({ label: 'Nouveau dossier ici', action: () => { onCreateFolder(state.node.path); onClose(); } });
    }
    items.push({ label: 'Renommer', action: () => { onRename(state.node.path); onClose(); } });
    items.push({ label: 'Supprimer', action: () => { onDelete(state.node.path); onClose(); } });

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
    expandedFolders,
    onToggleFolder,
    onSelectFile,
    onContextMenu,
}: {
    node: VaultTreeNode;
    depth: number;
    selectedPath: string | null;
    expandedFolders: Set<string>;
    onToggleFolder: (path: string) => void;
    onSelectFile: (path: string) => void;
    onContextMenu: (e: React.MouseEvent, node: VaultTreeNode) => void;
}) {
    const isFolder = node.type === 'folder';
    const isExpanded = expandedFolders.has(node.path);
    const isSelected = node.path === selectedPath;
    const paddingLeft = 8 + depth * 16;

    if (isFolder) {
        return (
            <>
                <button
                    className={`flex items-center w-full py-1.5 pr-2 text-sm rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 group`}
                    style={{ paddingLeft }}
                    onClick={() => onToggleFolder(node.path)}
                    onContextMenu={(e) => onContextMenu(e, node)}
                >
                    {isExpanded ? (
                        <FolderOpenIcon className="h-4 w-4 mr-1.5 text-blue-500 flex-shrink-0" />
                    ) : (
                        <FolderIcon className="h-4 w-4 mr-1.5 text-gray-400 flex-shrink-0" />
                    )}
                    <span className="truncate font-medium">{node.name}</span>
                    <span
                        className="ml-auto opacity-0 group-hover:opacity-100"
                        onClick={(e) => { e.stopPropagation(); onContextMenu(e, node); }}
                    >
                        <EllipsisHorizontalIcon className="h-4 w-4 text-gray-400" />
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
                                expandedFolders={expandedFolders}
                                onToggleFolder={onToggleFolder}
                                onSelectFile={onSelectFile}
                                onContextMenu={onContextMenu}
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
            onClick={() => onSelectFile(node.path)}
            onContextMenu={(e) => onContextMenu(e, node)}
        >
            <DocumentTextIcon className="h-4 w-4 mr-1.5 flex-shrink-0" />
            <span className="truncate">{node.name}</span>
            <span
                className="ml-auto opacity-0 group-hover:opacity-100"
                onClick={(e) => { e.stopPropagation(); onContextMenu(e, node); }}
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
                    style={{ width: `${60 + Math.random() * 30}%`, marginLeft: i % 3 === 0 ? 0 : 16 }}
                />
            ))}
        </div>
    );
}

// --- Main sidebar ---

const STORAGE_KEY = 'vault-expanded-folders';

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

export default function VaultSidebar({
    tree,
    selectedPath,
    onSelectFile,
    onCreateFile,
    onCreateFolder,
    onRename,
    onDelete,
    isLoading,
}: VaultSidebarProps) {
    const [expandedFolders, setExpandedFolders] = useState<Set<string>>(loadExpandedFolders);
    const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

    const onToggleFolder = useCallback((path: string) => {
        setExpandedFolders((prev) => {
            const next = new Set(prev);
            if (next.has(path)) {
                next.delete(path);
            } else {
                next.add(path);
            }
            saveExpandedFolders(next);
            return next;
        });
    }, []);

    const handleContextMenu = useCallback((e: React.MouseEvent, node: VaultTreeNode) => {
        e.preventDefault();
        e.stopPropagation();
        setContextMenu({ x: e.clientX, y: e.clientY, node });
    }, []);

    const handleRename = useCallback((path: string) => {
        const name = path.split('/').pop() || '';
        const newName = prompt('Nouveau nom :', name);
        if (newName && newName !== name) {
            const parts = path.split('/');
            parts[parts.length - 1] = newName;
            onRename(path, parts.join('/'));
        }
    }, [onRename]);

    if (isLoading) {
        return (
            <div className="h-full flex flex-col">
                <div className="p-3 border-b border-gray-200 dark:border-gray-700">
                    <span className="text-base font-semibold text-gray-500">Vault</span>
                </div>
                <TreeSkeleton />
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col">
            {/* Header */}
            <div className="p-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <span className="text-base font-semibold text-gray-700 dark:text-gray-300">Vault</span>
                <button
                    onClick={() => onCreateFile('')}
                    className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400"
                    title="Nouveau fichier"
                >
                    <PlusIcon className="h-4 w-4" />
                </button>
            </div>

            {/* Tree */}
            <div className="flex-1 overflow-y-auto p-1.5">
                {tree.length === 0 ? (
                    <p className="text-sm text-gray-500 dark:text-gray-400 p-3 text-center">
                        Vault vide
                    </p>
                ) : (
                    tree.map((node) => (
                        <TreeNode
                            key={node.path}
                            node={node}
                            depth={0}
                            selectedPath={selectedPath}
                            expandedFolders={expandedFolders}
                            onToggleFolder={onToggleFolder}
                            onSelectFile={onSelectFile}
                            onContextMenu={handleContextMenu}
                        />
                    ))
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
