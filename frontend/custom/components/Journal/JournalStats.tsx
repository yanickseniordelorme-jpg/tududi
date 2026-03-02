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
    return {
        date_from: from.toISOString().split('T')[0],
        date_to: now.toISOString().split('T')[0],
    };
}

const TYPE_COLORS: Record<string, string> = {
    dump: 'bg-blue-900 text-blue-200',
    checkin: 'bg-green-900 text-green-200',
    reflection: 'bg-purple-900 text-purple-200',
};

const JournalStats: React.FC = () => {
    const [period, setPeriod] = useState<Period>('30j');
    const [stats, setStats] = useState<JournalStatsType | null>(null);
    const [loading, setLoading] = useState(true);

    const loadStats = useCallback(async () => {
        setLoading(true);
        try {
            const filters = getDatesForPeriod(period);
            const data = await fetchStats(filters);
            setStats(data);
        } catch (e) {
            console.error('[AS] JournalStats error:', e);
        } finally {
            setLoading(false);
        }
    }, [period]);

    useEffect(() => {
        loadStats();
    }, [loadStats]);

    return (
        <div className="bg-gray-800 border border-gray-700 rounded-lg p-4 mb-4">
            {/* Sélecteur de période */}
            <div className="flex items-center justify-between mb-3">
                <span className="text-gray-400 text-sm font-medium">Statistiques</span>
                <div className="flex gap-1">
                    {PERIODS.map((p) => (
                        <button
                            key={p.value}
                            onClick={() => setPeriod(p.value)}
                            className={`px-2 py-0.5 rounded text-xs font-medium transition-colors ${
                                period === p.value
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>
            </div>

            {loading ? (
                <div className="animate-pulse text-gray-500 text-sm">Chargement...</div>
            ) : stats ? (
                <div className="flex flex-wrap gap-4 items-center">
                    {/* Mood */}
                    <div className="text-center">
                        <div className="text-2xl font-bold text-gray-100">
                            {stats.average_mood !== null ? stats.average_mood.toFixed(1) : '—'}
                        </div>
                        <div className="text-xs text-gray-400">Mood moy.</div>
                    </div>

                    {/* Energy */}
                    <div className="text-center">
                        <div className="text-2xl font-bold text-gray-100">
                            {stats.average_energy !== null ? stats.average_energy.toFixed(1) : '—'}
                        </div>
                        <div className="text-xs text-gray-400">Énergie moy.</div>
                    </div>

                    {/* Entrées */}
                    <div className="text-center">
                        <div className="text-2xl font-bold text-gray-100">{stats.entry_count}</div>
                        <div className="text-xs text-gray-400">Entrées</div>
                    </div>

                    {/* Streak */}
                    <div className="text-center">
                        <div className="text-2xl font-bold text-amber-400">{stats.streak_days}</div>
                        <div className="text-xs text-gray-400">Jours conséc.</div>
                    </div>

                    {/* Répartition par type */}
                    <div className="flex gap-2 flex-wrap ml-auto">
                        {(Object.entries(stats.entries_by_type) as [string, number][]).map(([type, count]) => (
                            <span
                                key={type}
                                className={`text-xs px-2 py-0.5 rounded-full font-medium ${TYPE_COLORS[type] || 'bg-gray-700 text-gray-300'}`}
                            >
                                {type}: {count}
                            </span>
                        ))}
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default JournalStats;
