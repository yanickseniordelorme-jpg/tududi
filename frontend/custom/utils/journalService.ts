// === AVANCER SIMPLEMENT — Journal API Service ===

import {
    handleAuthResponse,
    getDefaultHeaders,
    getPostHeaders,
} from '../../utils/authUtils';
import { getApiPath } from '../../config/paths';
import type {
    JournalEntry,
    JournalEntryCreate,
    JournalEntryUpdate,
    JournalStats,
    JournalFilters,
} from '../types/journal';

interface JournalListResponse {
    entries: JournalEntry[];
    total: number;
    limit: number;
    offset: number;
}

export const fetchEntries = async (filters?: JournalFilters): Promise<JournalListResponse> => {
    const params = new URLSearchParams();
    if (filters) {
        if (filters.date_from) params.set('date_from', filters.date_from);
        if (filters.date_to) params.set('date_to', filters.date_to);
        if (filters.area_uid) params.set('area_id', filters.area_uid);
        if (filters.entry_type) params.set('entry_type', filters.entry_type);
        if (filters.q) params.set('q', filters.q);
        if (filters.limit !== undefined) params.set('limit', String(filters.limit));
        if (filters.offset !== undefined) params.set('offset', String(filters.offset));
    }
    const qs = params.toString() ? '?' + params.toString() : '';
    const response = await fetch(getApiPath(`v1/journal${qs}`), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to fetch journal entries.');
    return response.json();
};

export const fetchEntry = async (uid: string): Promise<JournalEntry> => {
    const response = await fetch(getApiPath(`v1/journal/${uid}`), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to fetch journal entry.');
    return response.json();
};

export const createEntry = async (data: JournalEntryCreate): Promise<JournalEntry> => {
    const response = await fetch(getApiPath('v1/journal'), {
        method: 'POST',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify(data),
    });
    await handleAuthResponse(response, 'Failed to create journal entry.');
    return response.json();
};

export const updateEntry = async (uid: string, data: JournalEntryUpdate): Promise<JournalEntry> => {
    const response = await fetch(getApiPath(`v1/journal/${uid}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: getPostHeaders(),
        body: JSON.stringify(data),
    });
    await handleAuthResponse(response, 'Failed to update journal entry.');
    return response.json();
};

export const deleteEntry = async (uid: string): Promise<void> => {
    const response = await fetch(getApiPath(`v1/journal/${uid}`), {
        method: 'DELETE',
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to delete journal entry.');
};

export const fetchStats = async (filters?: { date_from?: string; date_to?: string }): Promise<JournalStats> => {
    const params = new URLSearchParams();
    if (filters) {
        if (filters.date_from) params.set('date_from', filters.date_from);
        if (filters.date_to) params.set('date_to', filters.date_to);
    }
    const qs = params.toString() ? '?' + params.toString() : '';
    const response = await fetch(getApiPath(`v1/journal/stats${qs}`), {
        credentials: 'include',
        headers: getDefaultHeaders(),
    });
    await handleAuthResponse(response, 'Failed to fetch journal stats.');
    return response.json();
};
