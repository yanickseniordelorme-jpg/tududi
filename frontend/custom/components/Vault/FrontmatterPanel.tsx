// === AVANCER SIMPLEMENT — Frontmatter Panel (Right Sidebar) ===
import React, { useCallback, useEffect, useState } from 'react';
import { XMarkIcon, InformationCircleIcon, SparklesIcon } from '@heroicons/react/24/outline';
import TypographySettings, { TypographyConfig } from './TypographySettings';
import VaultLinksWidget from './VaultLinksWidget';
import type { VaultFrontmatter } from '../../types/vault';
import { classifyFile, fetchGlobalTags, GlobalTag } from '../../utils/vaultService';
import {
    FRONTMATTER_TYPES,
    FRONTMATTER_STATUTS,
    FRONTMATTER_LANGUES,
    STATUT_COLORS,
} from '../../types/vault';
import { getApiPath } from '../../../config/paths';
import { getDefaultHeaders } from '../../../utils/authUtils';

type VaultName = 'contenu' | 'reseaux' | 'perso';

interface Area { id: number; name: string; uid?: string; }

interface FrontmatterPanelProps {
    frontmatter: VaultFrontmatter;
    onChange: (updated: VaultFrontmatter) => void;
    isReadOnly?: boolean;
    isCollapsed?: boolean;
    onToggleCollapse?: () => void;
    vaultPath?: string;
    selectedVault?: VaultName;
    typoConfig?: TypographyConfig;
    onTypoUpdate?: (key: keyof TypographyConfig, value: number) => void;
    onTypoReset?: () => void;
    onClassified?: (newPath: string, frontmatter: Record<string, unknown>) => void;
}

export default function FrontmatterPanel({
    frontmatter,
    onChange,
    isReadOnly = false,
    isCollapsed = false,
    onToggleCollapse,
    vaultPath,
    selectedVault,
    typoConfig,
    onTypoUpdate,
    onTypoReset,
    onClassified,
}: FrontmatterPanelProps) {
    const isJournal = frontmatter.type === 'journal';

    const updateField = useCallback(
        (field: string, value: unknown) => {
            onChange({ ...frontmatter, [field]: value });
        },
        [frontmatter, onChange]
    );

    // Tags handlers (unified pour journal.tags et contenu.thèmes)
    const handleAddTag = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>, field: 'tags' | 'thèmes') => {
            if (e.key === 'Enter') {
                const input = e.currentTarget;
                const value = input.value.trim();
                const current = (frontmatter[field] as string[] | undefined) || [];
                if (value && !current.includes(value)) {
                    updateField(field, [...current, value]);
                    input.value = '';
                }
                e.preventDefault();
            }
        },
        [frontmatter, updateField]
    );

    const handleRemoveTag = useCallback(
        (tag: string, field: 'tags' | 'thèmes') => {
            const current = (frontmatter[field] as string[] | undefined) || [];
            updateField(field, current.filter((t) => t !== tag));
        },
        [frontmatter, updateField]
    );

    // Compat: thèmes pour vault contenu
    const handleAddTheme = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => handleAddTag(e, 'thèmes'),
        [handleAddTag]
    );
    const handleRemoveTheme = useCallback(
        (theme: string) => handleRemoveTag(theme, 'thèmes'),
        [handleRemoveTag]
    );

    // Arnold classify — synchronous via Gemini
    const [classifyStatus, setClassifyStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');

    // Global tags autocomplete
    const [globalTagNames, setGlobalTagNames] = useState<string[]>([]);
    useEffect(() => {
        fetchGlobalTags().then((tags) => {
            setGlobalTagNames(tags.map((t) => t.name));
        }).catch(() => {});
    }, []);

    const handleClassify = useCallback(async () => {
        if (!vaultPath || classifyStatus === 'working') return;
        setClassifyStatus('working');
        try {
            const result = await classifyFile(vaultPath, selectedVault || 'contenu');
            onChange(result.frontmatter as VaultFrontmatter);
            if (result.moved && onClassified) {
                onClassified(result.newPath, result.frontmatter);
            }
            setClassifyStatus('done');
            setTimeout(() => setClassifyStatus('idle'), 3000);
        } catch {
            setClassifyStatus('error');
            setTimeout(() => setClassifyStatus('idle'), 3000);
        }
    }, [vaultPath, selectedVault, classifyStatus, onChange, onClassified]);

    // Areas (pour mode journal)
    const [areas, setAreas] = useState<Area[]>([]);
    useEffect(() => {
        if (!isJournal) return;
        fetch(getApiPath('v1/areas'), { credentials: 'include', headers: getDefaultHeaders() })
            .then(r => r.json())
            .then(data => setAreas(Array.isArray(data) ? data : (data.areas || [])))
            .catch(() => {});
    }, [isJournal]);

    const statutColor = frontmatter.statut
        ? STATUT_COLORS[frontmatter.statut] || ''
        : '';

    const inputClass =
        'w-full rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 px-2.5 py-1.5 text-sm text-gray-900 dark:text-gray-100 focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/50 disabled:opacity-50 transition-colors';
    const labelClass = 'block text-xs uppercase tracking-wider font-medium text-gray-400 dark:text-gray-500 mb-1';

    // Collapsed: slim vertical tab on the right edge
    if (isCollapsed) {
        return (
            <div className="shrink-0 w-8 border-l border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 flex flex-col items-center pt-3 gap-2">
                <button
                    onClick={onToggleCollapse}
                    className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-200 transition-colors"
                    title="Afficher les métadonnées"
                >
                    <InformationCircleIcon className="h-4 w-4" />
                </button>
            </div>
        );
    }

    return (
        <div className="w-80 shrink-0 border-l border-gray-200 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-900/50 flex flex-col overflow-hidden">
            {/* Global tags datalist for autocomplete */}
            <datalist id="global-tags-list">
                {globalTagNames.map((t) => (
                    <option key={t} value={t} />
                ))}
            </datalist>
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200 dark:border-gray-700">
                <span className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    {isJournal ? 'Journal' : 'Métadonnées'}
                </span>
                <div className="flex items-center gap-1">
                    {vaultPath && !isJournal && (
                        <button
                            onClick={handleClassify}
                            disabled={classifyStatus === 'working'}
                            className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-all ${
                                classifyStatus === 'working'
                                    ? 'bg-amber-500/20 text-amber-400 cursor-wait'
                                    : classifyStatus === 'done'
                                    ? 'bg-green-500/20 text-green-400'
                                    : classifyStatus === 'error'
                                    ? 'bg-red-500/20 text-red-400'
                                    : 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 hover:text-amber-300'
                            }`}
                            title="Arnold analyse et classe ce fichier"
                        >
                            <SparklesIcon className={`h-3.5 w-3.5 ${classifyStatus === 'working' ? 'animate-spin' : ''}`} />
                            {classifyStatus === 'working' ? '...' : classifyStatus === 'done' ? 'Classé ✓' : classifyStatus === 'error' ? 'Erreur' : 'Arnold'}
                        </button>
                    )}
                    <button
                        onClick={onToggleCollapse}
                        className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                    >
                        <XMarkIcon className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Classify status */}
            {classifyStatus === 'done' && (
                <div className="mx-3 mt-2 px-2 py-1.5 rounded bg-green-500/10 text-green-400 text-xs">
                    ✨ Fichier classé et déplacé
                </div>
            )}

            {/* Fields */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">

                {/* ============================================
                    MODE JOURNAL (frontmatter.type === 'journal')
                    ============================================ */}
                {isJournal ? (
                    <>
                        {/* Date */}
                        <div>
                            <label className={labelClass}>Date</label>
                            <input
                                type="date"
                                value={String(frontmatter.date || '')}
                                onChange={(e) => updateField('date', e.target.value)}
                                disabled={isReadOnly}
                                className={inputClass}
                            />
                        </div>

                        {/* Type + Area on same row */}
                        <div className="grid grid-cols-2 gap-1.5">
                            <div>
                                <label className={labelClass}>Type</label>
                                <select
                                    value={String(frontmatter.entry_type || 'dump')}
                                    onChange={(e) => updateField('entry_type', e.target.value)}
                                    disabled={isReadOnly}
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
                                        value={String(frontmatter.area_uid || '')}
                                        onChange={(e) => updateField('area_uid', e.target.value || null)}
                                        disabled={isReadOnly}
                                        className={inputClass}
                                    >
                                        <option value="">—</option>
                                        {areas.map((a) => (
                                            <option key={a.id} value={a.uid || String(a.id)}>{a.name}</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                        </div>

                        {/* Mood + Énergie on same row */}
                        <div className="grid grid-cols-2 gap-1.5">
                            <div>
                                <label className={labelClass}>
                                    Mood{' '}
                                    <span className="text-gray-400">
                                        {frontmatter.mood !== undefined && frontmatter.mood !== null
                                            ? `${frontmatter.mood}/10`
                                            : '—/10'}
                                    </span>
                                </label>
                                <input
                                    type="range"
                                    min={1} max={10}
                                    value={frontmatter.mood !== undefined && frontmatter.mood !== null ? Number(frontmatter.mood) : 5}
                                    onChange={(e) => updateField('mood', parseInt(e.target.value, 10))}
                                    disabled={isReadOnly}
                                    className="w-full h-1.5 mt-1.5 accent-gray-400 dark:accent-gray-500"
                                />
                                {frontmatter.mood !== undefined && frontmatter.mood !== null && !isReadOnly && (
                                    <button
                                        onClick={() => updateField('mood', null)}
                                        className="text-xs text-gray-400 hover:text-gray-300 mt-0.5"
                                    >clear</button>
                                )}
                            </div>
                            <div>
                                <label className={labelClass}>
                                    Énergie{' '}
                                    <span className="text-gray-400">
                                        {frontmatter.energy !== undefined && frontmatter.energy !== null
                                            ? `${frontmatter.energy}/10`
                                            : '—/10'}
                                    </span>
                                </label>
                                <input
                                    type="range"
                                    min={1} max={10}
                                    value={frontmatter.energy !== undefined && frontmatter.energy !== null ? Number(frontmatter.energy) : 5}
                                    onChange={(e) => updateField('energy', parseInt(e.target.value, 10))}
                                    disabled={isReadOnly}
                                    className="w-full h-1.5 mt-1.5 accent-gray-400 dark:accent-gray-500"
                                />
                                {frontmatter.energy !== undefined && frontmatter.energy !== null && !isReadOnly && (
                                    <button
                                        onClick={() => updateField('energy', null)}
                                        className="text-xs text-gray-400 hover:text-gray-300 mt-0.5"
                                    >clear</button>
                                )}
                            </div>
                        </div>

                        {/* Tags journal */}
                        <div>
                            <label className={labelClass}>Tags</label>
                            <div className="flex flex-wrap gap-1 mb-1">
                                {((frontmatter.tags as string[] | undefined) || []).map((tag) => (
                                    <span
                                        key={tag}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                                    >
                                        {tag}
                                        {!isReadOnly && (
                                            <button
                                                onClick={() => handleRemoveTag(tag, 'tags')}
                                                className="hover:text-red-500 transition-colors"
                                            >
                                                <XMarkIcon className="h-2.5 w-2.5" />
                                            </button>
                                        )}
                                    </span>
                                ))}
                            </div>
                            {!isReadOnly && (
                                <input
                                    type="text"
                                    list="global-tags-list"
                                    onKeyDown={(e) => handleAddTag(e, 'tags')}
                                    placeholder="+ tag"
                                    className={inputClass}
                                />
                            )}
                        </div>

                        {/* Dates */}
                        <div className="pt-1 border-t border-gray-200 dark:border-gray-700/50 space-y-0.5">
                            {frontmatter.created && (
                                <p className="text-xs text-gray-400 dark:text-gray-600">
                                    Créé : {String(frontmatter.created)}
                                </p>
                            )}
                            {frontmatter.modified && (
                                <p className="text-xs text-gray-400 dark:text-gray-600">
                                    Modifié : {String(frontmatter.modified)}
                                </p>
                            )}
                            {frontmatter.uid && (
                                <p className="text-xs text-gray-400 dark:text-gray-600 font-mono">
                                    uid: {String(frontmatter.uid)}
                                </p>
                            )}
                        </div>
                    </>
                ) : (
                    /* ============================================
                       MODE CONTENU (comportement original)
                       ============================================ */
                    <>
                        {/* Title */}
                        <div>
                            <label className={labelClass}>Titre</label>
                            <input
                                type="text"
                                value={frontmatter.title || ''}
                                onChange={(e) => updateField('title', e.target.value)}
                                disabled={isReadOnly}
                                placeholder="—"
                                className={inputClass}
                            />
                        </div>

                        {/* Type + Statut on same row */}
                        <div className="grid grid-cols-2 gap-1.5">
                            <div>
                                <label className={labelClass}>Type</label>
                                <select
                                    value={frontmatter.type || ''}
                                    onChange={(e) => updateField('type', e.target.value)}
                                    disabled={isReadOnly}
                                    className={inputClass}
                                >
                                    <option value="">—</option>
                                    {FRONTMATTER_TYPES.map((t) => (
                                        <option key={t} value={t}>{t}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>Statut</label>
                                <select
                                    value={frontmatter.statut || ''}
                                    onChange={(e) => updateField('statut', e.target.value)}
                                    disabled={isReadOnly}
                                    className={inputClass}
                                >
                                    <option value="">—</option>
                                    {FRONTMATTER_STATUTS.map((s) => (
                                        <option key={s} value={s}>{s.replace('_', ' ')}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        {/* Statut badge */}
                        {statutColor && (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${statutColor}`}>
                                {(frontmatter.statut || '').replace('_', ' ')}
                            </span>
                        )}

                        {/* Langue + Valeur on same row */}
                        <div className="grid grid-cols-2 gap-1.5">
                            <div>
                                <label className={labelClass}>Langue</label>
                                <select
                                    value={frontmatter.langue || ''}
                                    onChange={(e) => updateField('langue', e.target.value)}
                                    disabled={isReadOnly}
                                    className={inputClass}
                                >
                                    <option value="">—</option>
                                    {FRONTMATTER_LANGUES.map((l) => (
                                        <option key={l} value={l}>{l.toUpperCase()}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className={labelClass}>
                                    Valeur <span className="text-gray-400">{frontmatter.valeur ?? '—'}/10</span>
                                </label>
                                <input
                                    type="range"
                                    min="1"
                                    max="10"
                                    value={frontmatter.valeur ?? 5}
                                    onChange={(e) => updateField('valeur', parseInt(e.target.value, 10))}
                                    disabled={isReadOnly}
                                    className="w-full h-1.5 mt-1.5 accent-gray-400 dark:accent-gray-500"
                                />
                            </div>
                        </div>

                        {/* Thèmes */}
                        <div>
                            <label className={labelClass}>Tags</label>
                            <div className="flex flex-wrap gap-1 mb-1">
                                {(frontmatter.thèmes || []).map((theme) => (
                                    <span
                                        key={theme}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                                    >
                                        {theme}
                                        {!isReadOnly && (
                                            <button
                                                onClick={() => handleRemoveTheme(theme)}
                                                className="hover:text-red-500 transition-colors"
                                            >
                                                <XMarkIcon className="h-2.5 w-2.5" />
                                            </button>
                                        )}
                                    </span>
                                ))}
                            </div>
                            {!isReadOnly && (
                                <input
                                    type="text"
                                    list="global-tags-list"
                                    onKeyDown={handleAddTheme}
                                    placeholder="+ tag"
                                    className={inputClass}
                                />
                            )}
                        </div>

                        {/* Notes Arnold */}
                        <div>
                            <label className={labelClass}>Notes Arnold</label>
                            <textarea
                                value={frontmatter.notes_arnold || ''}
                                onChange={(e) => updateField('notes_arnold', e.target.value)}
                                disabled={isReadOnly}
                                rows={2}
                                placeholder="..."
                                className={inputClass + ' resize-none'}
                            />
                        </div>

                        {/* Dates */}
                        <div className="pt-1 border-t border-gray-200 dark:border-gray-700/50 space-y-0.5">
                            {frontmatter.created && (
                                <p className="text-xs text-gray-400 dark:text-gray-600">
                                    Créé : {frontmatter.created}
                                </p>
                            )}
                            {frontmatter.modified && (
                                <p className="text-xs text-gray-400 dark:text-gray-600">
                                    Modifié : {frontmatter.modified}
                                </p>
                            )}
                        </div>
                    </>
                )}
            </div>

            {/* Vault links — seulement pour vault contenu, pas journal */}
            {vaultPath && !isJournal && <VaultLinksWidget vaultPath={vaultPath} />}

            {/* Typography settings */}
            {typoConfig && onTypoUpdate && onTypoReset && (
                <TypographySettings
                    config={typoConfig}
                    onUpdate={onTypoUpdate}
                    onReset={onTypoReset}
                />
            )}
        </div>
    );
}
