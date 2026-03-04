// === AVANCER SIMPLEMENT — Typography Settings Panel ===
import React, { useState, useEffect, useCallback } from 'react';
import { AdjustmentsHorizontalIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

const STORAGE_KEY = 'vault-typography';

export interface TypographyConfig {
    h1: number;
    h2: number;
    h3: number;
    h4: number;
    body: number;
    lineHeight: number;
    maxWidth: number;
    blockSpacing: number;
    listSpacing: number;
}

const DEFAULTS: TypographyConfig = {
    h1: 24,
    h2: 20,
    h3: 18,
    h4: 16,
    body: 16,
    lineHeight: 1.7,
    maxWidth: 900,
    blockSpacing: 3,
    listSpacing: 1,
};

const RANGES: Record<keyof TypographyConfig, { min: number; max: number; step: number; unit: string }> = {
    h1:           { min: 18, max: 36, step: 1,    unit: 'px' },
    h2:           { min: 16, max: 30, step: 1,    unit: 'px' },
    h3:           { min: 14, max: 26, step: 1,    unit: 'px' },
    h4:           { min: 13, max: 22, step: 1,    unit: 'px' },
    body:         { min: 13, max: 22, step: 1,    unit: 'px' },
    lineHeight:   { min: 1.2, max: 2.4, step: 0.1, unit: '' },
    maxWidth:     { min: 600, max: 1400, step: 50,  unit: 'px' },
    blockSpacing: { min: 0, max: 12, step: 1,     unit: 'px' },
    listSpacing:  { min: 0, max: 12, step: 1,     unit: 'px' },
};

const LABELS: Record<keyof TypographyConfig, string> = {
    h1: 'H1',
    h2: 'H2',
    h3: 'H3',
    h4: 'H4',
    body: 'Texte',
    lineHeight: 'Interligne',
    maxWidth: 'Largeur',
    blockSpacing: 'Blocs',
    listSpacing: 'Listes',
};

function loadConfig(): TypographyConfig {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return { ...DEFAULTS };
}

function saveConfig(config: TypographyConfig) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

export function applyTypographyVars(config: TypographyConfig) {
    const root = document.documentElement;
    root.style.setProperty('--vault-h1', `${config.h1}px`);
    root.style.setProperty('--vault-h2', `${config.h2}px`);
    root.style.setProperty('--vault-h3', `${config.h3}px`);
    root.style.setProperty('--vault-h4', `${config.h4}px`);
    root.style.setProperty('--vault-body', `${config.body}px`);
    root.style.setProperty('--vault-line-height', `${config.lineHeight}`);
    root.style.setProperty('--vault-max-width', `${config.maxWidth}px`);
    root.style.setProperty('--vault-block-spacing', `${config.blockSpacing}px`);
    root.style.setProperty('--vault-list-spacing', `${config.listSpacing}px`);
}

export function useTypography() {
    const [config, setConfig] = useState<TypographyConfig>(loadConfig);

    useEffect(() => {
        applyTypographyVars(config);
    }, [config]);

    const update = useCallback((key: keyof TypographyConfig, value: number) => {
        setConfig((prev) => {
            const next = { ...prev, [key]: value };
            saveConfig(next);
            applyTypographyVars(next);
            return next;
        });
    }, []);

    const reset = useCallback(() => {
        saveConfig(DEFAULTS);
        applyTypographyVars(DEFAULTS);
        setConfig({ ...DEFAULTS });
    }, []);

    return { config, update, reset };
}

interface Props {
    config: TypographyConfig;
    onUpdate: (key: keyof TypographyConfig, value: number) => void;
    onReset: () => void;
}

export default function TypographySettings({ config, onUpdate, onReset }: Props) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="border-t border-gray-200 dark:border-gray-700/50">
            <button
                onClick={() => setIsOpen((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs uppercase tracking-wider font-medium text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-400 transition-colors"
            >
                <span className="flex items-center gap-1">
                    <AdjustmentsHorizontalIcon className="h-3.5 w-3.5" />
                    Typographie
                </span>
                <span>{isOpen ? '−' : '+'}</span>
            </button>

            {isOpen && (
                <div className="px-3 pb-3 space-y-2">
                    {(Object.keys(LABELS) as Array<keyof TypographyConfig>).map((key) => {
                        const range = RANGES[key];
                        const val = config[key];
                        const display = range.unit
                            ? `${val}${range.unit}`
                            : val.toFixed(1);

                        return (
                            <div key={key} className="flex items-center gap-2">
                                <span className="text-xs text-gray-500 dark:text-gray-400 w-16 shrink-0">
                                    {LABELS[key]}
                                </span>
                                <input
                                    type="range"
                                    min={range.min}
                                    max={range.max}
                                    step={range.step}
                                    value={val}
                                    onChange={(e) => onUpdate(key, parseFloat(e.target.value))}
                                    className="flex-1 h-1.5 accent-blue-500 dark:accent-blue-400"
                                />
                                <span className="text-xs text-gray-400 dark:text-gray-500 w-10 text-right tabular-nums">
                                    {display}
                                </span>
                            </div>
                        );
                    })}
                    <button
                        onClick={onReset}
                        className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-300 transition-colors mt-1.5"
                    >
                        <ArrowPathIcon className="h-3 w-3" />
                        Réinitialiser
                    </button>
                </div>
            )}
        </div>
    );
}
