// === AVANCER SIMPLEMENT — Journal Types ===

export interface JournalEntry {
    uid: string;
    date: string; // YYYY-MM-DD
    content: string;
    mood: number | null; // 1-10
    energy: number | null; // 1-10
    entry_type: 'dump' | 'checkin' | 'reflection';
    area_uid: string | null;
    source_vault_path: string | null;
    tags: string[];
    created_at: string;
    updated_at: string;
}

export interface JournalEntryCreate {
    content: string;
    date?: string;
    mood?: number | null;
    energy?: number | null;
    entry_type?: 'dump' | 'checkin' | 'reflection';
    area_uid?: string | null;
    source_vault_path?: string | null;
    tags?: string[];
}

export interface JournalEntryUpdate {
    content?: string;
    date?: string;
    mood?: number | null;
    energy?: number | null;
    entry_type?: 'dump' | 'checkin' | 'reflection';
    area_uid?: string | null;
    tags?: string[];
}

export interface JournalStats {
    average_mood: number | null;
    average_energy: number | null;
    entry_count: number;
    streak_days: number;
    entries_by_type: {
        dump: number;
        checkin: number;
        reflection: number;
    };
}

export interface JournalFilters {
    date_from?: string;
    date_to?: string;
    area_uid?: string;
    entry_type?: string;
    has_mood?: boolean;
    tags?: string[];
    limit?: number;
    offset?: number;
    q?: string;
}
