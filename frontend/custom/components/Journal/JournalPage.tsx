// === AVANCER SIMPLEMENT — Journal Page (BlockNote WYSIWYG) ===
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import '../../styles/vault-editor.css';
import JournalStats from './JournalStats';
import {
    fetchEntries,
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

    useEffect(() => {
        if (!editor) return;
        if (loadedContentRef.current === content && hasLoadedRef.current) return;
        loadedContentRef.current = content;
        hasLoadedRef.current = true;
        isLoadingContent.current = true;
        try {
            const blocks = editor.tryParseMarkdownToBlocks(content || '');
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
                const md = editor.blocksToMarkdownLossy(editor.document);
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
            const res = await fetchEntries({ limit: 100 });
            setEntries(res.entries);
            setTotal(res.total);
        } catch (e) {
            console.error('[Journal] load error:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadEntries(); }, [loadEntries]);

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

    // --- Render ---

    return (
        <div className="flex h-[calc(100vh-3.5rem)] bg-[#111827] text-gray-100 overflow-hidden">

            {/* LEFT — Entry list */}
            <div className={`${hasEditor ? 'hidden lg:flex' : 'flex'} flex-col w-full lg:w-64 xl:w-72 border-r border-gray-700 bg-gray-800/50 flex-shrink-0`}>
                {/* Header */}
                <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700">
                    <span className="text-sm font-semibold text-gray-300">Journal</span>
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
                                <div key={i} className="h-14 bg-gray-700 rounded animate-pulse" />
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
                                className={`cursor-pointer px-3 py-2 border-b border-gray-700/50 transition-colors ${
                                    selected?.uid === entry.uid
                                        ? 'bg-gray-700'
                                        : 'hover:bg-gray-700/50'
                                }`}
                            >
                                <div className="flex items-center justify-between mb-0.5">
                                    <span className="text-xs text-gray-400 font-medium">{formatDate(entry.date)}</span>
                                    <div className="flex gap-1">
                                        {entry.mood !== null && (
                                            <span className={`text-xs px-1.5 py-0 rounded-full ${getMoodColor(entry.mood)}`}>
                                                {getMoodEmoji(entry.mood)} {entry.mood}
                                            </span>
                                        )}
                                        <span className={`text-xs px-1.5 py-0 rounded-full ${TYPE_COLORS[entry.entry_type] || ''}`}>
                                            {TYPE_LABELS[entry.entry_type]}
                                        </span>
                                    </div>
                                </div>
                                <p className="text-gray-300 text-xs leading-relaxed line-clamp-2">
                                    {entry.content.substring(0, 80)}{entry.content.length > 80 ? '…' : ''}
                                </p>
                            </div>
                        ))
                    )}
                </div>
            </div>

            {/* CENTER — Editor */}
            {hasEditor ? (
                <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                    {/* Top bar */}
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-gray-700 bg-gray-800/70 flex-shrink-0">
                        <div className="flex items-center gap-3">
                            {/* Back button on mobile */}
                            <button
                                onClick={() => { setShowList(true); setSelected(null); setIsNew(false); }}
                                className="lg:hidden text-gray-400 hover:text-gray-200 text-sm"
                            >
                                ← Retour
                            </button>
                            <span className="text-sm text-gray-300 font-medium">
                                {isNew ? 'Nouvelle entrée' : formatDate(date)}
                            </span>
                            <span className={`text-xs px-1.5 py-0.5 rounded ${
                                saveStatus === 'saved' ? 'text-green-400' :
                                saveStatus === 'saving' ? 'text-blue-400' :
                                'text-amber-400'
                            }`}>
                                {saveStatus === 'saved' ? '✓ Sauvegardé' :
                                 saveStatus === 'saving' ? '⟳ Sauvegarde...' :
                                 '● Non sauvegardé'}
                            </span>
                        </div>
                        {!isNew && currentUidRef.current && (
                            <button
                                onClick={handleDelete}
                                className="text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded hover:bg-red-900/30"
                            >
                                Supprimer
                            </button>
                        )}
                    </div>

                    {/* BlockNote */}
                    <div className="flex-1 overflow-y-auto vault-editor-scroll bg-[#111827]">
                        <JournalEditor
                            key={currentUidRef.current || 'new'}
                            content={content}
                            onChange={handleContentChange}
                            isDark={isDark}
                        />
                    </div>
                </div>
            ) : (
                <div className="hidden lg:flex flex-1 items-center justify-center text-gray-500 text-sm">
                    Sélectionne une entrée ou crée-en une nouvelle
                </div>
            )}

            {/* RIGHT — Meta panel */}
            {hasEditor && (
                <div className="hidden xl:flex flex-col w-64 border-l border-gray-700 bg-gray-800/50 flex-shrink-0 overflow-y-auto">
                    <div className="px-3 py-2 border-b border-gray-700">
                        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Métadonnées</span>
                    </div>

                    <div className="p-3 space-y-4">
                        {/* Date */}
                        <div>
                            <label className="block text-xs text-gray-400 mb-1">Date</label>
                            <input
                                type="date"
                                value={date}
                                onChange={e => handleMetaChange(setDate, e.target.value)}
                                className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-blue-500"
                            />
                        </div>

                        {/* Type */}
                        <div>
                            <label className="block text-xs text-gray-400 mb-1">Type</label>
                            <select
                                value={entryType}
                                onChange={e => handleMetaChange(setEntryType, e.target.value as 'dump' | 'checkin' | 'reflection')}
                                className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-blue-500"
                            >
                                <option value="dump">Dump</option>
                                <option value="checkin">Check-in</option>
                                <option value="reflection">Réflexion</option>
                            </select>
                        </div>

                        {/* Mood */}
                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-xs text-gray-400">
                                    Mood {mood !== null ? `${getMoodEmoji(mood)} ${mood}/10` : ''}
                                </label>
                                {mood !== null && (
                                    <button
                                        onClick={() => handleMetaChange(setMood, null)}
                                        className="text-xs text-gray-500 hover:text-gray-300"
                                    >×</button>
                                )}
                            </div>
                            <input
                                type="range"
                                min={1} max={10}
                                value={mood ?? 5}
                                onChange={e => handleMetaChange(setMood, parseInt(e.target.value))}
                                className="w-full accent-blue-500"
                            />
                            <div className="flex justify-between text-xs text-gray-600 -mt-0.5">
                                <span>😞</span><span>😐</span><span>😊</span>
                            </div>
                        </div>

                        {/* Energy */}
                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="text-xs text-gray-400">
                                    Énergie {energy !== null ? `🔋 ${energy}/10` : ''}
                                </label>
                                {energy !== null && (
                                    <button
                                        onClick={() => handleMetaChange(setEnergy, null)}
                                        className="text-xs text-gray-500 hover:text-gray-300"
                                    >×</button>
                                )}
                            </div>
                            <input
                                type="range"
                                min={1} max={10}
                                value={energy ?? 5}
                                onChange={e => handleMetaChange(setEnergy, parseInt(e.target.value))}
                                className="w-full accent-green-500"
                            />
                        </div>

                        {/* Tags */}
                        <div>
                            <label className="block text-xs text-gray-400 mb-1">Tags</label>
                            <input
                                type="text"
                                value={tags}
                                onChange={e => handleMetaChange(setTags, e.target.value)}
                                placeholder="tag1, tag2"
                                className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm placeholder-gray-500 focus:outline-none focus:border-blue-500"
                            />
                        </div>

                        {/* Area */}
                        {areas.length > 0 && (
                            <div>
                                <label className="block text-xs text-gray-400 mb-1">Domaine</label>
                                <select
                                    value={areaId}
                                    onChange={e => handleMetaChange(setAreaId, e.target.value)}
                                    className="w-full bg-gray-700 border border-gray-600 rounded px-2 py-1.5 text-gray-100 text-sm focus:outline-none focus:border-blue-500"
                                >
                                    <option value="">— Aucun —</option>
                                    {areas.map(a => (
                                        <option key={a.id} value={String(a.id)}>{a.name}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    {/* Stats en bas */}
                    <div className="mt-auto border-t border-gray-700 p-2">
                        <JournalStats compact />
                    </div>
                </div>
            )}
        </div>
    );
}
