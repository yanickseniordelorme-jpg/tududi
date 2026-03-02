// === AVANCER SIMPLEMENT — Journal Stats ===
import React, { useState, useEffect, useCallback } from 'react';
import { fetchStats } from '../../utils/journalService';
import type { JournalStats as JournalStatsType } from '../../types/journal';

type Period = '7j' | '30j' | '90j' | 'tout';

const PERIODS: { label: string; value: Period }[] = [
    { label: '7j', value: '7j' },
    { label: '30j', value: '30j' },
    { label: '90j', value: '90j' },
    { label: 'Tout', value: 'tout' },
];

function getDatesForPeriod(period: Period): { date_from?: string; date_to?: string } {
    if (period === 'tout') return {};
    const now = new Date();
    const days = period === '7j' ? 7 : period === '30j' ? 30 : 90;
    const from = new Date(now);
    from.setDate(now.getDate() - days);
    return { date_from: from.toISOString().split('T')[0], date_to: now.toISOString().split('T')[0] };
}

interface Props {
    compact?: boolean;
}

const JournalStats: React.FC<Props> = ({ compact = false }) => {
    const [period, setPeriod] = useState<Period>('30j');
    const [stats, setStats] = useState<JournalStatsType | null>(null);
    const [loading, setLoading] = useState(true);

    const loadStats = useCallback(async () => {
        setLoading(true);
        try {
            const data = await fetchStats(getDatesForPeriod(period));
            setStats(data);
        } catch (e) {
            console.error('[AS] JournalStats error:', e);
        } finally {
            setLoading(false);
        }
    }, [period]);

    useEffect(() => { loadStats(); }, [loadStats]);

    if (loading) return <div className="text-gray-500 text-xs p-1">...</div>;
    if (!stats) return null;

    // --- Compact mode (sidebar panel) ---
    if (compact) {
        return (
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-500">Stats</span>
                    <div className="flex gap-0.5">
                        {PERIODS.map(p => (
                            <button
                                key={p.value}
                                onClick={() => setPeriod(p.value)}
                                className={`px-1.5 py-0 rounded text-xs ${
                                    period === p.value ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-gray-300'
                                }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div className="text-center bg-gray-700/50 rounded p-1.5">
                        <div className="text-lg font-bold text-gray-100">
                            {stats.average_mood !== null ? stats.average_mood.toFixed(1) : '—'}
                        </div>
                        <div className="text-xs text-gray-500">Mood</div>
                    </div>
                    <div className="text-center bg-gray-700/50 rounded p-1.5">
                        <div className="text-lg font-bold text-gray-100">
                            {stats.average_energy !== null ? stats.average_energy.toFixed(1) : '—'}
                        </div>
                        <div className="text-xs text-gray-500">Énergie</div>
                    </div>
                    <div className="text-center bg-gray-700/50 rounded p-1.5">
                        <div className="text-lg font-bold text-gray-100">{stats.entry_count}</div>
                        <div className="text-xs text-gray-500">Entrées</div>
                    </div>
                    <div className="text-center bg-gray-700/50 rounded p-1.5">
                        <div className="text-lg font-bold text-amber-400">{stats.streak_days}</div>
                        <div className="text-xs text-gray-500">🔥 Streak</div>
                    </div>
                </div>
            </div>
        );
    }

    // --- Full mode (standalone) ---
    return (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 mb-4">
            <div className="flex items-center justify-between mb-3">
                <span className="text-gray-400 text-sm font-medium">Statistiques</span>
                <div className="flex gap-1">
                    {PERIODS.map(p => (
                        <button
                            key={p.value}
                            onClick={() => setPeriod(p.value)}
                            className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                                period === p.value ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>
            <div className="flex flex-wrap gap-4 items-center">
                <div className="text-center">
                    <div className="text-2xl font-bold text-gray-100">{stats.average_mood !== null ? stats.average_mood.toFixed(1) : '—'}</div>
                    <div className="text-xs text-gray-400">Mood moy.</div>
                </div>
                <div className="text-center">
                    <div className="text-2xl font-bold text-gray-100">{stats.average_energy !== null ? stats.average_energy.toFixed(1) : '—'}</div>
                    <div className="text-xs text-gray-400">Énergie moy.</div>
                </div>
                <div className="text-center">
                    <div className="text-2xl font-bold text-gray-100">{stats.entry_count}</div>
                    <div className="text-xs text-gray-400">Entrées</div>
                </div>
                <div className="text-center">
                    <div className="text-2xl font-bold text-amber-400">{stats.streak_days}</div>
                    <div className="text-xs text-gray-400">🔥 Streak</div>
                </div>
            </div>
        </div>
    );
};

export default JournalStats;
