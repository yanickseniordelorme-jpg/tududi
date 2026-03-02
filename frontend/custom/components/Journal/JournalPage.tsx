// === AVANCER SIMPLEMENT — Journal Page ===
import React, { useState, useEffect, useCallback } from 'react';
import JournalStats from './JournalStats';
import {
    fetchEntries,
    createEntry,
    updateEntry,
    deleteEntry,
} from '../../utils/journalService';
import type { JournalEntry, JournalEntryCreate, JournalEntryUpdate } from '../../types/journal';
import { getApiPath } from '../../../config/paths';
import { getDefaultHeaders } from '../../../utils/authUtils';

interface Area {
    id: number;
    name: string;
}

function getMoodColor(mood: number | null): string {
    if (mood === null) return '';
    if (mood <= 3) return 'bg-red-900 text-red-200';
    if (mood <= 6) return 'bg-yellow-900 text-yellow-200';
    return 'bg-green-900 text-green-200';
}

const ENTRY_TYPE_LABELS: Record<string, string> = {
    dump: 'Dump',
    checkin: 'Check-in',
    reflection: 'Réflexion',
};

const ENTRY_TYPE_COLORS: Record<string, string> = {
    dump: 'bg-blue-900 text-blue-200',
    checkin: 'bg-green-900 text-green-200',
    reflection: 'bg-purple-900 text-purple-200',
};

function todayStr(): string {
    return new Date().toISOString().split('T')[0];
}

interface FormState {
    content: string;
    date: string;
    mood: number | null;
    energy: number | null;
    entry_type: 'dump' | 'checkin' | 'reflection';
    tags: string; // virgule-séparés
    area_id: string;
}

const defaultForm = (): FormState => ({
    content: '',
    date: todayStr(),
    mood: null,
    energy: null,
    entry_type: 'dump',
    tags: '',
    area_id: '',
});

export default function JournalPage() {
    const [entries, setEntries] = useState<JournalEntry[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [form, setForm] = useState<FormState>(defaultForm());
    const [saving, setSaving] = useState(false);
    const [areas, setAreas] = useState<Area[]>([]);

    // Filtres
    const [filterDateFrom, setFilterDateFrom] = useState('');
    const [filterDateTo, setFilterDateTo] = useState('');
    const [filterType, setFilterType] = useState('');
    const [filterArea, setFilterArea] = useState('');

    // Charger les areas
    useEffect(() => {
        fetch(getApiPath('v1/areas'), {
            credentials: 'include',
            headers: getDefaultHeaders(),
        })
            .then((r) => r.json())
            .then((data) => setAreas(Array.isArray(data) ? data : (data.areas || [])))
            .catch(() => {});
    }, []);

    const loadEntries = useCallback(async () => {
        setLoading(true);
        try {
            const filters: Record<string, string> = {};
            if (filterDateFrom) filters.date_from = filterDateFrom;
            if (filterDateTo) filters.date_to = filterDateTo;
            if (filterType) filters.entry_type = filterType;
            if (filterArea) filters.area_id = filterArea;
            const res = await fetchEntries(filters);
            setEntries(res.entries);
            setTotal(res.total);
        } catch (e) {
            console.error('[AS] JournalPage loadEntries:', e);
        } finally {
            setLoading(false);
        }
    }, [filterDateFrom, filterDateTo, filterType, filterArea]);

    useEffect(() => {
        loadEntries();
    }, [loadEntries]);

    function openCreateForm() {
        setForm(defaultForm());
        setEditMode(false);
        setShowForm(true);
        setSelectedEntry(null);
    }

    function openEditForm(entry: JournalEntry) {
        setForm({
            content: entry.content,
            date: entry.date,
            mood: entry.mood,
            energy: entry.energy,
            entry_type: entry.entry_type,
            tags: (entry.tags || []).join(', '),
            area_id: entry.area_uid ? String(entry.area_uid) : '',
        });
        setEditMode(true);
        setShowForm(true);
        setSelectedEntry(entry);
    }

    function cancelForm() {
        setShowForm(false);
        setEditMode(false);
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setSaving(true);
        try {
            const tagsArr = form.tags
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean);
            if (editMode && selectedEntry) {
                const data: JournalEntryUpdate = {
                    content: form.content,
                    date: form.date,
                    mood: form.mood,
                    energy: form.energy,
                    entry_type: form.entry_type,
                    tags: tagsArr,
                    area_uid: form.area_id || null,
                };
                const updated = await updateEntry(selectedEntry.uid, data);
                setEntries((prev) => prev.map((e) => (e.uid === updated.uid ? updated : e)));
                setSelectedEntry(updated);
            } else {
                const data: JournalEntryCreate = {
                    content: form.content,
                    date: form.date,
                    mood: form.mood,
                    energy: form.energy,
                    entry_type: form.entry_type,
                    tags: tagsArr,
                    area_uid: form.area_id || null,
                };
                const created = await createEntry(data);
                setEntries((prev) => [created, ...prev]);
                setTotal((t) => t + 1);
                setSelectedEntry(created);
            }
            setShowForm(false);
            setEditMode(false);
        } catch (err) {
            console.error('[AS] Journal submit error:', err);
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(uid: string) {
        if (!confirm('Supprimer cette entrée ?')) return;
        try {
            await deleteEntry(uid);
            setEntries((prev) => prev.filter((e) => e.uid !== uid));
            setTotal((t) => t - 1);
            if (selectedEntry?.uid === uid) {
                setSelectedEntry(null);
                setShowForm(false);
            }
        } catch (e) {
            console.error('[AS] Journal delete error:', e);
        }
    }

    // Formulaire de création/édition
    const EntryForm = (
        <form onSubmit={handleSubmit} className="space-y-4">
            {/* Content */}
            <div>
                <label className="block text-sm text-gray-300 mb-1">Contenu *</label>
                <textarea
                    value={form.content}
                    onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                    required
                    rows={6}
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-y"
                    placeholder="Écris ici..."
                />
            </div>

            {/* Date + Type */}
            <div className="flex gap-3">
                <div className="flex-1">
                    <label className="block text-sm text-gray-300 mb-1">Date</label>
                    <input
                        type="date"
                        value={form.date}
                        onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-gray-100 focus:outline-none focus:border-blue-500"
                    />
                </div>
                <div className="flex-1">
                    <label className="block text-sm text-gray-300 mb-1">Type</label>
                    <select
                        value={form.entry_type}
                        onChange={(e) => setForm((f) => ({ ...f, entry_type: e.target.value as 'dump' | 'checkin' | 'reflection' }))}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-gray-100 focus:outline-none focus:border-blue-500"
                    >
                        <option value="dump">Dump</option>
                        <option value="checkin">Check-in</option>
                        <option value="reflection">Réflexion</option>
                    </select>
                </div>
            </div>

            {/* Mood */}
            <div>
                <label className="block text-sm text-gray-300 mb-1">
                    Mood {form.mood !== null ? `(${form.mood}/10)` : '(non défini)'}
                </label>
                <div className="flex items-center gap-3">
                    <input
                        type="range"
                        min={1}
                        max={10}
                        value={form.mood ?? 5}
                        onChange={(e) => setForm((f) => ({ ...f, mood: parseInt(e.target.value) }))}
                        className="flex-1 accent-blue-500"
                    />
                    <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, mood: null }))}
                        className="text-xs text-gray-400 hover:text-gray-200 px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
                    >
                        Clear
                    </button>
                </div>
            </div>

            {/* Energy */}
            <div>
                <label className="block text-sm text-gray-300 mb-1">
                    Énergie {form.energy !== null ? `(${form.energy}/10)` : '(non défini)'}
                </label>
                <div className="flex items-center gap-3">
                    <input
                        type="range"
                        min={1}
                        max={10}
                        value={form.energy ?? 5}
                        onChange={(e) => setForm((f) => ({ ...f, energy: parseInt(e.target.value) }))}
                        className="flex-1 accent-blue-500"
                    />
                    <button
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, energy: null }))}
                        className="text-xs text-gray-400 hover:text-gray-200 px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
                    >
                        Clear
                    </button>
                </div>
            </div>

            {/* Tags */}
            <div>
                <label className="block text-sm text-gray-300 mb-1">Tags (séparés par virgule)</label>
                <input
                    type="text"
                    value={form.tags}
                    onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                    placeholder="tag1, tag2, tag3"
                    className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-gray-100 placeholder-gray-500 focus:outline-none focus:border-blue-500"
                />
            </div>

            {/* Area */}
            {areas.length > 0 && (
                <div>
                    <label className="block text-sm text-gray-300 mb-1">Domaine</label>
                    <select
                        value={form.area_id}
                        onChange={(e) => setForm((f) => ({ ...f, area_id: e.target.value }))}
                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-gray-100 focus:outline-none focus:border-blue-500"
                    >
                        <option value="">— Aucun —</option>
                        {areas.map((a) => (
                            <option key={a.id} value={String(a.id)}>
                                {a.name}
                            </option>
                        ))}
                    </select>
                </div>
            )}

            {/* Boutons */}
            <div className="flex gap-2 justify-end">
                <button
                    type="button"
                    onClick={cancelForm}
                    className="px-4 py-2 rounded bg-gray-700 text-gray-300 hover:bg-gray-600 text-sm"
                >
                    Annuler
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 text-sm font-medium"
                >
                    {saving ? 'Sauvegarde...' : editMode ? 'Mettre à jour' : 'Créer'}
                </button>
            </div>
        </form>
    );

    // Vue détail d'une entrée
    const EntryDetail = selectedEntry && !showForm && (
        <div className="space-y-4">
            <div className="flex items-start justify-between">
                <div>
                    <div className="text-gray-400 text-sm">{selectedEntry.date}</div>
                    <div className="flex gap-2 mt-1 flex-wrap">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${ENTRY_TYPE_COLORS[selectedEntry.entry_type] || 'bg-gray-700 text-gray-300'}`}>
                            {ENTRY_TYPE_LABELS[selectedEntry.entry_type]}
                        </span>
                        {selectedEntry.mood !== null && (
                            <span className={`text-xs px-2 py-0.5 rounded-full ${getMoodColor(selectedEntry.mood)}`}>
                                Mood {selectedEntry.mood}/10
                            </span>
                        )}
                        {selectedEntry.energy !== null && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-900 text-indigo-200">
                                Énergie {selectedEntry.energy}/10
                            </span>
                        )}
                    </div>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => openEditForm(selectedEntry)}
                        className="px-3 py-1.5 text-sm bg-gray-700 text-gray-300 rounded hover:bg-gray-600"
                    >
                        Modifier
                    </button>
                    <button
                        onClick={() => handleDelete(selectedEntry.uid)}
                        className="px-3 py-1.5 text-sm bg-red-900 text-red-200 rounded hover:bg-red-800"
                    >
                        Supprimer
                    </button>
                </div>
            </div>

            <div className="prose prose-invert max-w-none">
                <pre className="whitespace-pre-wrap text-gray-100 font-sans text-sm leading-relaxed bg-gray-700 rounded p-4">
                    {selectedEntry.content}
                </pre>
            </div>

            {selectedEntry.tags && selectedEntry.tags.length > 0 && (
                <div className="flex gap-1 flex-wrap">
                    {selectedEntry.tags.map((tag) => (
                        <span key={tag} className="text-xs px-2 py-0.5 rounded-full bg-gray-700 text-gray-300">
                            #{tag}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );

    return (
        <div className="min-h-screen bg-[#111827] text-gray-100">
            <div className="max-w-7xl mx-auto px-4 py-6">
                {/* Titre + bouton */}
                <div className="flex items-center justify-between mb-4">
                    <h1 className="text-2xl font-bold text-gray-100">Journal</h1>
                    <button
                        onClick={openCreateForm}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
                    >
                        + Nouvelle entrée
                    </button>
                </div>

                {/* Stats */}
                <JournalStats />

                {/* Filtres */}
                <div className="bg-gray-800 border border-gray-700 rounded-lg p-3 mb-4 flex flex-wrap gap-3 items-end">
                    <div>
                        <label className="block text-xs text-gray-400 mb-1">Du</label>
                        <input
                            type="date"
                            value={filterDateFrom}
                            onChange={(e) => setFilterDateFrom(e.target.value)}
                            className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-gray-100 text-sm focus:outline-none focus:border-blue-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-400 mb-1">Au</label>
                        <input
                            type="date"
                            value={filterDateTo}
                            onChange={(e) => setFilterDateTo(e.target.value)}
                            className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-gray-100 text-sm focus:outline-none focus:border-blue-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs text-gray-400 mb-1">Type</label>
                        <select
                            value={filterType}
                            onChange={(e) => setFilterType(e.target.value)}
                            className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-gray-100 text-sm focus:outline-none focus:border-blue-500"
                        >
                            <option value="">Tous</option>
                            <option value="dump">Dump</option>
                            <option value="checkin">Check-in</option>
                            <option value="reflection">Réflexion</option>
                        </select>
                    </div>
                    {areas.length > 0 && (
                        <div>
                            <label className="block text-xs text-gray-400 mb-1">Domaine</label>
                            <select
                                value={filterArea}
                                onChange={(e) => setFilterArea(e.target.value)}
                                className="bg-gray-700 border border-gray-600 rounded px-2 py-1 text-gray-100 text-sm focus:outline-none focus:border-blue-500"
                            >
                                <option value="">Tous</option>
                                {areas.map((a) => (
                                    <option key={a.id} value={String(a.id)}>
                                        {a.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}
                    {(filterDateFrom || filterDateTo || filterType || filterArea) && (
                        <button
                            onClick={() => {
                                setFilterDateFrom('');
                                setFilterDateTo('');
                                setFilterType('');
                                setFilterArea('');
                            }}
                            className="text-xs text-gray-400 hover:text-gray-200 px-2 py-1 rounded bg-gray-700 hover:bg-gray-600"
                        >
                            Réinitialiser
                        </button>
                    )}
                </div>

                {/* Layout split */}
                <div className="flex flex-col lg:flex-row gap-4">
                    {/* Liste */}
                    <div className={`${(showForm || selectedEntry) ? 'lg:w-1/2' : 'w-full'} space-y-2`}>
                        {loading ? (
                            <div className="animate-pulse text-gray-500 p-4">Chargement...</div>
                        ) : entries.length === 0 ? (
                            <div className="text-gray-500 p-4 text-center">
                                Aucune entrée.{' '}
                                <button onClick={openCreateForm} className="text-blue-400 underline">
                                    Créer la première.
                                </button>
                            </div>
                        ) : (
                            entries.map((entry) => (
                                <div
                                    key={entry.uid}
                                    onClick={() => {
                                        setSelectedEntry(entry);
                                        setShowForm(false);
                                        setEditMode(false);
                                    }}
                                    className={`cursor-pointer rounded-lg p-3 border transition-colors ${
                                        selectedEntry?.uid === entry.uid
                                            ? 'border-blue-500 bg-gray-700'
                                            : 'border-gray-700 bg-gray-800 hover:bg-gray-700'
                                    }`}
                                >
                                    <div className="flex items-start justify-between">
                                        <span className="text-gray-400 text-xs">{entry.date}</span>
                                        <div className="flex gap-1">
                                            <span className={`text-xs px-1.5 py-0.5 rounded-full ${ENTRY_TYPE_COLORS[entry.entry_type] || 'bg-gray-700 text-gray-300'}`}>
                                                {ENTRY_TYPE_LABELS[entry.entry_type]}
                                            </span>
                                            {entry.mood !== null && (
                                                <span className={`text-xs px-1.5 py-0.5 rounded-full ${getMoodColor(entry.mood)}`}>
                                                    {entry.mood}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-gray-300 text-sm mt-1 line-clamp-2">
                                        {entry.content.substring(0, 80)}{entry.content.length > 80 ? '…' : ''}
                                    </p>
                                    {entry.tags && entry.tags.length > 0 && (
                                        <div className="flex gap-1 mt-1 flex-wrap">
                                            {entry.tags.slice(0, 3).map((tag) => (
                                                <span key={tag} className="text-xs text-gray-500">#{tag}</span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                        {total > entries.length && (
                            <div className="text-center text-gray-500 text-sm pt-2">
                                {entries.length} / {total} entrées
                            </div>
                        )}
                    </div>

                    {/* Détail / Formulaire */}
                    {(showForm || selectedEntry) && (
                        <div className="lg:w-1/2 bg-gray-800 border border-gray-700 rounded-lg p-4">
                            {showForm ? (
                                <>
                                    <h2 className="text-lg font-semibold text-gray-100 mb-4">
                                        {editMode ? 'Modifier l\'entrée' : 'Nouvelle entrée'}
                                    </h2>
                                    {EntryForm}
                                </>
                            ) : (
                                EntryDetail
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
