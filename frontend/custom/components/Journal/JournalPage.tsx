// === AVANCER SIMPLEMENT — Journal Page (BlockNote WYSIWYG) ===
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import { XMarkIcon, ClipboardDocumentIcon, ClipboardDocumentCheckIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import '@blocknote/mantine/style.css';
import '../../styles/vault-editor.css';
import JournalStats from './JournalStats';
import TypographySettings, { useTypography } from '../Vault/TypographySettings';
import {
    fetchEntries,
    fetchEntry,
    createEntry,
    updateEntry,
    deleteEntry,
} from '../../utils/journalService';
import type { JournalEntry, JournalFilters } from '../../types/journal';
import { getApiPath } from '../../../config/paths';
import { getDefaultHeaders } from '../../../utils/authUtils';

// --- Helpers ---

function todayStr(): string {
    return new Date().toISOString().split('T')[0];
}

function formatDate(dateStr: string): string {
    try {
        const d = new Date(dateStr + 'T12:00:00');
        return d.toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' });
    } catch {
        return dateStr;
    }
}

function getMoodEmoji(mood: number | null): string {
    if (mood === null) return '';
    if (mood <= 3) return '😞';
    if (mood <= 6) return '😐';
    return '😊';
}

function getMoodColor(mood: number | null): string {
    if (mood === null) return '';
    if (mood <= 3) return 'bg-red-900/60 text-red-200';
    if (mood <= 6) return 'bg-yellow-900/60 text-yellow-200';
    return 'bg-green-900/60 text-green-200';
}

const TYPE_LABELS: Record<string, string> = { dump: 'Dump', checkin: 'Check-in', reflection: 'Réflexion' };
const TYPE_COLORS: Record<string, string> = {
    dump: 'bg-blue-900/60 text-blue-200',
    checkin: 'bg-green-900/60 text-green-200',
    reflection: 'bg-purple-900/60 text-purple-200',
};

function detectDarkMode(): boolean {
    if (typeof window === 'undefined') return true;
    const lsDark = localStorage.getItem('darkMode');
    const lsIsDark = localStorage.getItem('isDarkMode');
    if (lsDark === 'true' || lsIsDark === 'true') return true;
    if (lsDark === 'false' || lsIsDark === 'false') return false;
    return document.documentElement.classList.contains('dark') || document.body.classList.contains('dark');
}

interface Area { id: number; name: string; uid?: string; }

// --- BlockNote Editor ---

function JournalEditor({ content, onChange, isDark }: {
    content: string;
    onChange: (md: string) => void;
    isDark: boolean;
}) {
    const editor = useCreateBlockNote({
        placeholders: { emptyDocument: 'Écris ici... Slash (/) pour les commandes.' },
    });

    const isLoadingContent = useRef(false);
    const loadedContentRef = useRef<string | null>(null);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const hasLoadedRef = useRef(false);

    // ── Empty-line preservation (same strategy as VaultEditor) ──────
    const ZWS = '\u200B';

    const encodeBlankLines = (md: string): string =>
        md.replace(/\u00A0/g, '').replace(/^[ \t]*$/gm, ZWS);

    const isEmptyBlock = (block: any): boolean => {
        if (block.type !== 'paragraph') return false;
        if (!block.content || block.content.length === 0) return true;
        if (block.content.length === 1 && block.content[0].type === 'text') {
            const text = block.content[0].text || '';
            return /^[\s\u00A0\u200B]*$/.test(text);
        }
        return false;
    };

    const blocksToMarkdown = (ed: typeof editor): string => {
        const parts: string[] = [];
        for (const block of ed.document) {
            if (isEmptyBlock(block)) {
                parts.push('');
            } else {
                const md = ed.blocksToMarkdownLossy([block]).replace(/\n$/, '');
                parts.push(md);
            }
        }
        return parts.join('\n\n') + '\n';
    };

    useEffect(() => {
        if (!editor) return;
        if (loadedContentRef.current === content && hasLoadedRef.current) return;
        loadedContentRef.current = content;
        hasLoadedRef.current = true;
        isLoadingContent.current = true;
        try {
            const blocks = editor.tryParseMarkdownToBlocks(encodeBlankLines(content || ''));
            editor.replaceBlocks(editor.document, blocks);
        } catch (err) {
            console.error('[Journal] parse error:', err);
        }
        requestAnimationFrame(() => { isLoadingContent.current = false; });
    }, [editor, content]);

    useEffect(() => {
        if (!editor) return;
        const unsub = editor.onChange(() => {
            if (isLoadingContent.current) return;
            try {
                const md = blocksToMarkdown(editor);
                loadedContentRef.current = md;
                onChangeRef.current(md);
            } catch (err) {
                console.error('[Journal] serialize error:', err);
            }
        });
        return () => { if (typeof unsub === 'function') unsub(); };
    }, [editor]);

    return <BlockNoteView editor={editor} theme={isDark ? 'dark' : 'light'} />;
}

// --- Main Page ---

export default function JournalPage() {
    const [entries, setEntries] = useState<JournalEntry[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState<JournalEntry | null>(null);
    const [isNew, setIsNew] = useState(false);
    const [areas, setAreas] = useState<Area[]>([]);
    const isDark = detectDarkMode();
    const { config: typoConfig, update: typoUpdate, reset: typoReset } = useTypography();

    // Current entry state
    const [content, setContent] = useState('');
    const [date, setDate] = useState(todayStr());
    const [mood, setMood] = useState<number | null>(null);
    const [energy, setEnergy] = useState<number | null>(null);
    const [entryType, setEntryType] = useState<'dump' | 'checkin' | 'reflection'>('dump');
    const [tags, setTags] = useState('');
    const [areaId, setAreaId] = useState('');

    // Save state
    const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving'>('saved');
    const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const currentUidRef = useRef<string | null>(null);
    const contentRef = useRef(content);
    contentRef.current = content;

    // Mobile sidebar
    const [showList, setShowList] = useState(true);

    // Load areas
    useEffect(() => {
        fetch(getApiPath('v1/areas'), { credentials: 'include', headers: getDefaultHeaders() })
            .then(r => r.json())
            .then(data => setAreas(Array.isArray(data) ? data : (data.areas || [])))
            .catch(() => {});
    }, []);

    // Load entries
    const loadEntries = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetchEntries({ limit: 5 });
            setEntries(res.entries);
            setTotal(res.total);
            // Restore last opened entry
            const lastUid = localStorage.getItem('journal-last-uid');
            if (lastUid) {
                const lastEntry = res.entries.find((e: JournalEntry) => e.uid === lastUid);
                if (lastEntry) {
                    setSelected(lastEntry);
                    currentUidRef.current = lastEntry.uid;
                    setContent(lastEntry.content || '');
                    setDate(lastEntry.date);
                    setMood(lastEntry.mood);
                    setEnergy(lastEntry.energy);
                    setEntryType(lastEntry.entry_type);
                    setTags((lastEntry.tags || []).join(', '));
                    setAreaId(lastEntry.area_uid ? String(lastEntry.area_uid) : '');
                    setSaveStatus('saved');
                    setIsNew(false);
                    setShowList(false);
                }
            }
        } catch (e) {
            console.error('[Journal] load error:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    const [searchParams] = useSearchParams();

    useEffect(() => { loadEntries(); }, [loadEntries]);

    // Handle ?new=true from sidebar + button
    useEffect(() => {
        if (searchParams.get('new') === 'true') {
            window.history.replaceState({}, '', window.location.pathname);
            newEntry();
        }
    }, [searchParams]);

    // --- Auto-save ---

    const doSave = useCallback(async () => {
        const uid = currentUidRef.current;
        const md = contentRef.current;

        if (isNew && !uid) {
            // First save — create
            setSaveStatus('saving');
            try {
                const created = await createEntry({
                    content: md,
                    date,
                    mood,
                    energy,
                    entry_type: entryType,
                    tags: tags.split(',').map(t => t.trim()).filter(Boolean),
                    area_uid: areaId || null,
                });
                currentUidRef.current = created.uid;
                setSelected(created);
                setIsNew(false);
                setEntries(prev => [created, ...prev]);
                setTotal(t => t + 1);
                setSaveStatus('saved');
            } catch (e) {
                console.error('[Journal] create error:', e);
                setSaveStatus('unsaved');
            }
            return;
        }

        if (!uid) return;

        setSaveStatus('saving');
        try {
            const updated = await updateEntry(uid, {
                content: md,
                date,
                mood,
                energy,
                entry_type: entryType,
                tags: tags.split(',').map(t => t.trim()).filter(Boolean),
                area_uid: areaId || null,
            });
            setSelected(updated);
            setEntries(prev => prev.map(e => e.uid === updated.uid ? updated : e));
            setSaveStatus('saved');
        } catch (e) {
            console.error('[Journal] update error:', e);
            setSaveStatus('unsaved');
        }
    }, [isNew, date, mood, energy, entryType, tags, areaId]);

    const scheduleSave = useCallback(() => {
        setSaveStatus('unsaved');
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        saveTimerRef.current = setTimeout(() => doSave(), 3000);
    }, [doSave]);

    // Keyboard shortcut
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
                doSave();
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [doSave]);

    // --- Entry selection ---

    function selectEntry(entry: JournalEntry) {
        // Save pending changes first
        if (saveTimerRef.current) {
            clearTimeout(saveTimerRef.current);
            doSave();
        }
        setSelected(entry);
        setIsNew(false);
        currentUidRef.current = entry.uid;
        setContent(entry.content || '');
        setDate(entry.date);
        setMood(entry.mood);
        setEnergy(entry.energy);
        setEntryType(entry.entry_type);
        setTags((entry.tags || []).join(', '));
        setAreaId(entry.area_uid ? String(entry.area_uid) : '');
        setSaveStatus('saved');
        setShowList(false);
        // Persist last opened entry
        localStorage.setItem('journal-last-uid', entry.uid);
    }

    function newEntry() {
        if (saveTimerRef.current) {
            clearTimeout(saveTimerRef.current);
            doSave();
        }
        setSelected(null);
        setIsNew(true);
        currentUidRef.current = null;
        setContent('');
        setDate(todayStr());
        setMood(null);
        setEnergy(null);
        setEntryType('dump');
        setTags('');
        setAreaId('');
        setSaveStatus('saved');
        setShowList(false);
    }

    async function handleDelete() {
        const uid = currentUidRef.current;
        if (!uid || !confirm('Supprimer cette entrée ?')) return;
        try {
            await deleteEntry(uid);
            setEntries(prev => prev.filter(e => e.uid !== uid));
            setTotal(t => t - 1);
            setSelected(null);
            currentUidRef.current = null;
            setContent('');
            setIsNew(false);
            setShowList(true);
        } catch (e) {
            console.error('[Journal] delete error:', e);
        }
    }

    // Content change from editor
    function handleContentChange(md: string) {
        setContent(md);
        scheduleSave();
    }

    // Meta changes also trigger save
    function handleMetaChange<T>(setter: React.Dispatch<React.SetStateAction<T>>, value: T) {
        setter(value);
        // Schedule save on next tick so state is updated
        setTimeout(() => scheduleSave(), 50);
    }

    const hasEditor = selected !== null || isNew;
    const [isMetaCollapsed, setIsMetaCollapsed] = useState(false);
    const [pathCopied, setPathCopied] = useState(false);

    // Shared CSS classes matching Vault FrontmatterPanel
    const inputClass = 'w-full rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-2.5 py-1.5 text-sm text-gray-900 dark:text-gray-100 focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/50 transition-colors';
    const labelClass = 'block text-xs uppercase tracking-wider font-medium text-gray-400 dark:text-gray-500 mb-1';

    // Save badge (aligned with Vault style)
    function SaveBadge() {
        if (saveStatus === 'saving') {
            return <span className="text-xs text-gray-400 animate-pulse">Sauvegarde...</span>;
        }
        if (saveStatus === 'saved') {
            return <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">✓ Sauvegardé</span>;
        }
        if (saveStatus === 'unsaved') {
            return <span className="text-xs text-yellow-500">● Non sauvegardé</span>;
        }
        return null;
    }

    // --- Render ---

    return (
        <div className="vault-root h-full flex flex-col overflow-hidden">

            {/* Header — above the 3-column layout, same style as Vault */}
            <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shrink-0">
                {/* Mobile back button */}
                {hasEditor && (
                    <button
                        onClick={() => { setShowList(true); setSelected(null); setIsNew(false); }}
                        className="lg:hidden p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 text-sm"
                    >
                        ← Retour
                    </button>
                )}

                <div className="flex-1 flex items-center gap-1 text-sm text-gray-500 dark:text-gray-400 truncate min-w-0">
                    <span className="font-semibold text-gray-700 dark:text-gray-300 shrink-0">Journal</span>
                    {hasEditor && (
                        <>
                            <span className="text-gray-300 dark:text-gray-600 shrink-0">/</span>
                            {!isNew && selected?.source_vault_path ? (
                                <>
                                    {selected.source_vault_path.split('/').map((segment, i, arr) => {
                                        const isLast = i === arr.length - 1;
                                        return (
                                            <span key={i} className="flex items-center gap-1 min-w-0">
                                                {i > 0 && <span className="text-gray-300 dark:text-gray-600 shrink-0">/</span>}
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
                                                const fullPath = `/vaults/vault-perso/${selected.source_vault_path}`;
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
                                        onClick={async () => {
                                            if (selected?.uid) {
                                                try {
                                                    const fresh = await fetchEntry(selected.uid);
                                                    selectEntry(fresh);
                                                } catch { /* ignore */ }
                                            }
                                        }}
                                        className="ml-0.5 p-0.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors shrink-0"
                                        title="Rafraîchir l'entrée"
                                    >
                                        <ArrowPathIcon className="h-3.5 w-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" />
                                    </button>
                                </>
                            ) : (
                                <span className="text-gray-700 dark:text-gray-200 font-medium truncate">
                                    {isNew ? 'Nouvelle entrée' : formatDate(date)}
                                </span>
                            )}
                        </>
                    )}
                </div>

                <SaveBadge />

                {!isNew && currentUidRef.current && (
                    <button
                        onClick={handleDelete}
                        className="text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded hover:bg-red-900/30"
                    >
                        Supprimer
                    </button>
                )}
            </div>

            {/* Body — 3-column layout */}
            <div className="flex-1 flex overflow-hidden relative">

                {/* LEFT — Entry list (same as Vault sidebar) */}
                <div className={`${hasEditor ? 'hidden lg:flex' : 'flex'} flex-col w-80 border-r border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 flex-shrink-0 overflow-hidden`}>
                    {/* Header */}
                    <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 dark:border-gray-700">
                        <span className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Entrées</span>
                        <button
                            onClick={newEntry}
                            className="w-7 h-7 flex items-center justify-center rounded-md bg-blue-600 hover:bg-blue-700 text-white text-lg leading-none"
                            title="Nouvelle entrée"
                        >
                            +
                        </button>
                    </div>

                    {/* Entry list */}
                    <div className="flex-1 overflow-y-auto">
                        {loading ? (
                            <div className="p-3 space-y-2">
                                {[...Array(5)].map((_, i) => (
                                    <div key={i} className="h-14 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" />
                                ))}
                            </div>
                        ) : entries.length === 0 ? (
                            <div className="p-4 text-center text-gray-500 text-sm">
                                Aucune entrée.
                                <button onClick={newEntry} className="block mx-auto mt-2 text-blue-400 underline text-xs">
                                    Créer la première
                                </button>
                            </div>
                        ) : (
                            entries.map(entry => (
                                <div
                                    key={entry.uid}
                                    onClick={() => selectEntry(entry)}
                                    className={`cursor-pointer px-3 py-2 border-b border-gray-200/50 dark:border-gray-700/50 transition-colors ${
                                        selected?.uid === entry.uid
                                            ? 'bg-gray-200 dark:bg-gray-700'
                                            : 'hover:bg-gray-100 dark:hover:bg-gray-700/50'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-0.5">
                                        <span className="text-sm text-gray-500 dark:text-gray-400 font-medium">{formatDate(entry.date)}</span>
                                        <div className="flex gap-1">
                                            {entry.mood !== null && (
                                                <span className={`text-sm px-1.5 py-0 rounded-full ${getMoodColor(entry.mood)}`}>
                                                    {getMoodEmoji(entry.mood)} {entry.mood}
                                                </span>
                                            )}
                                            <span className={`text-sm px-1.5 py-0 rounded-full ${TYPE_COLORS[entry.entry_type] || ''}`}>
                                                {TYPE_LABELS[entry.entry_type]}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed line-clamp-2">
                                        {entry.content.substring(0, 80)}{entry.content.length > 80 ? '…' : ''}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* CENTER — Editor (same bg as Vault) */}
                {hasEditor ? (
                    <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-white dark:bg-gray-950">
                        {/* BlockNote */}
                        <div className="flex-1 overflow-y-auto vault-editor-scroll">
                            <JournalEditor
                                key={currentUidRef.current || 'new'}
                                content={content}
                                onChange={handleContentChange}
                                isDark={isDark}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="hidden lg:flex flex-1 items-center justify-center text-gray-400 dark:text-gray-600 h-full">
                        <div className="text-center">
                            <p className="text-lg mb-2">📓</p>
                            <p className="text-sm">Sélectionne une entrée ou crée-en une nouvelle</p>
                        </div>
                    </div>
                )}

                {/* RIGHT — Meta panel (matching Vault FrontmatterPanel) */}
                {hasEditor && (
                    isMetaCollapsed ? (
                        <div className="shrink-0 w-8 border-l border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 flex flex-col items-center pt-3 gap-2">
                            <button
                                onClick={() => setIsMetaCollapsed(false)}
                                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-200 transition-colors"
                                title="Afficher les métadonnées"
                            >
                                ℹ
                            </button>
                        </div>
                    ) : (
                        <div className="w-80 shrink-0 border-l border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 flex flex-col overflow-hidden">
                            {/* Header — same as FrontmatterPanel */}
                            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 dark:border-gray-700">
                                <span className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                    Métadonnées
                                </span>
                                <button
                                    onClick={() => setIsMetaCollapsed(true)}
                                    className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                                >
                                    <XMarkIcon className="h-4 w-4" />
                                </button>
                            </div>

                            {/* Fields */}
                            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
                                {/* Date */}
                                <div>
                                    <label className={labelClass}>Date</label>
                                    <input
                                        type="date"
                                        value={date}
                                        onChange={e => handleMetaChange(setDate, e.target.value)}
                                        className={inputClass}
                                    />
                                </div>

                                {/* Type + Area on same row (like Vault Type/Statut) */}
                                <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                        <label className={labelClass}>Type</label>
                                        <select
                                            value={entryType}
                                            onChange={e => handleMetaChange(setEntryType, e.target.value as 'dump' | 'checkin' | 'reflection')}
                                            className={inputClass}
                                        >
                                            <option value="dump">Dump</option>
                                            <option value="checkin">Check-in</option>
                                            <option value="reflection">Réflexion</option>
                                        </select>
                                    </div>
                                    {areas.length > 0 && (
                                        <div>
                                            <label className={labelClass}>Domaine</label>
                                            <select
                                                value={areaId}
                                                onChange={e => handleMetaChange(setAreaId, e.target.value)}
                                                className={inputClass}
                                            >
                                                <option value="">—</option>
                                                {areas.map(a => (
                                                    <option key={a.id} value={String(a.id)}>{a.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                </div>

                                {/* Mood + Energy on same row (like Vault Langue/Valeur) */}
                                <div className="grid grid-cols-2 gap-1.5">
                                    <div>
                                        <label className={labelClass}>
                                            Mood <span className="text-gray-400">{mood !== null ? `${mood}/10` : '—/10'}</span>
                                        </label>
                                        <input
                                            type="range"
                                            min={1} max={10}
                                            value={mood ?? 5}
                                            onChange={e => handleMetaChange(setMood, parseInt(e.target.value))}
                                            className="w-full h-1.5 mt-1.5 accent-gray-400 dark:accent-gray-500"
                                        />
                                        {mood !== null && (
                                            <button
                                                onClick={() => handleMetaChange(setMood, null)}
                                                className="text-xs text-gray-400 hover:text-gray-300 mt-0.5"
                                            >clear</button>
                                        )}
                                    </div>
                                    <div>
                                        <label className={labelClass}>
                                            Énergie <span className="text-gray-400">{energy !== null ? `${energy}/10` : '—/10'}</span>
                                        </label>
                                        <input
                                            type="range"
                                            min={1} max={10}
                                            value={energy ?? 5}
                                            onChange={e => handleMetaChange(setEnergy, parseInt(e.target.value))}
                                            className="w-full h-1.5 mt-1.5 accent-gray-400 dark:accent-gray-500"
                                        />
                                        {energy !== null && (
                                            <button
                                                onClick={() => handleMetaChange(setEnergy, null)}
                                                className="text-xs text-gray-400 hover:text-gray-300 mt-0.5"
                                            >clear</button>
                                        )}
                                    </div>
                                </div>

                                {/* Tags */}
                                <div>
                                    <label className={labelClass}>Tags</label>
                                    <input
                                        type="text"
                                        value={tags}
                                        onChange={e => handleMetaChange(setTags, e.target.value)}
                                        placeholder="+ tag"
                                        className={inputClass}
                                    />
                                </div>
                            </div>

                            {/* Stats */}
                            <div className="border-t border-gray-200 dark:border-gray-700/50 p-2">
                                <JournalStats compact />
                            </div>

                            {/* Typography settings — bottom, like Vault */}
                            <TypographySettings config={typoConfig} onUpdate={typoUpdate} onReset={typoReset} />
                        </div>
                    )
                )}
            </div>
        </div>
    );
}
