// === AVANCER SIMPLEMENT — Vault Editor (BlockNote WYSIWYG) ===
import React, { useEffect, useRef } from 'react';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import '../../styles/vault-editor.css';
import { getApiPath } from '../../../config/paths';

const MAX_EDITABLE_SIZE = 80_000; // 80KB — beyond this, show raw textarea

interface VaultEditorProps {
    content: string;
    onChange: (markdown: string) => void;
    isDarkMode?: boolean;
    isLoading?: boolean;
    placeholder?: string;
}

function LoadingSkeleton() {
    return (
        <div className="flex-1 p-4 space-y-3">
            {[...Array(5)].map((_, i) => (
                <div
                    key={i}
                    className="h-5 bg-gray-200 dark:bg-gray-700 rounded animate-pulse"
                    style={{ width: `${50 + (i % 3) * 20}%` }}
                />
            ))}
        </div>
    );
}

function RawEditor({ content, onChange, isDarkMode }: {
    content: string;
    onChange: (md: string) => void;
    isDarkMode: boolean;
}) {
    return (
        <div className="flex-1 flex flex-col overflow-hidden p-2">
            <div className="text-xs text-amber-600 dark:text-amber-400 mb-2 px-2">
                ⚠️ Fichier trop volumineux pour l'éditeur visuel — mode texte brut
            </div>
            <textarea
                className={`flex-1 w-full resize-none p-4 font-mono text-sm rounded border
                    ${isDarkMode
                        ? 'bg-gray-900 text-gray-100 border-gray-700'
                        : 'bg-white text-gray-900 border-gray-300'}
                    focus:outline-none focus:ring-2 focus:ring-blue-500`}
                value={content}
                onChange={(e) => onChange(e.target.value)}
                spellCheck={false}
            />
        </div>
    );
}

function BlockNoteEditor({ content, onChange, isDarkMode, placeholder }: {
    content: string;
    onChange: (md: string) => void;
    isDarkMode: boolean;
    placeholder?: string;
}) {
    const editor = useCreateBlockNote({
        placeholders: {
            emptyDocument: placeholder ?? 'Commencez à écrire ou tapez / pour les commandes...',
        },
        // Serve vault images via the API file endpoint
        uploadFile: async (file: File) => {
            // For now, return a blob URL so pasted/dropped images render in-editor
            return URL.createObjectURL(file);
        },
    });

    // Resolve vault-relative image paths via MutationObserver
    const imageObserverRef = useRef<MutationObserver | null>(null);
    useEffect(() => {
        const rewrite = () => {
            document.querySelectorAll('.vault-editor-scroll img').forEach((img) => {
                const el = img as HTMLImageElement;
                const src = el.getAttribute('src') || '';
                if (src && !src.startsWith('http') && !src.startsWith('blob:') && !src.startsWith('data:') && !src.includes('v1/vault')) {
                    el.src = getApiPath(`v1/vault/file/raw?path=${encodeURIComponent(src)}`);
                }
            });
        };

        const observer = new MutationObserver(rewrite);
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
        imageObserverRef.current = observer;
        // Initial run after content settles
        const t = setTimeout(rewrite, 800);

        return () => {
            observer.disconnect();
            clearTimeout(t);
        };
    }, []);

    // Guard: skip onChange callback when we're programmatically loading content
    const isLoadingContent = useRef(false);
    // Track which content string is currently loaded
    const loadedContentRef = useRef<string | null>(null);
    // Stable onChange ref
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;

    // Track if initial load is done
    const hasLoadedRef = useRef(false);

    // ── Empty-line preservation ──────────────────────────────────────
    // BlockNote's tryParseMarkdownToBlocks collapses consecutive blank
    // lines into a single paragraph break. We fix this with a two-sided
    // workaround:
    //
    // LOAD:  Replace each truly blank line with a Zero-Width Space (ZWS)
    //        so BlockNote creates a paragraph block for it.
    // SAVE:  Walk the block tree — any block whose text is only ZWS / NBSP
    //        / whitespace is treated as an empty line → output "".
    //
    // ZWS (\u200B) is invisible, won't render, and never leaks into the
    // saved file because decoding always strips it back.

    const ZWS = '\u200B';

    /**
     * Pre-process Markdown before feeding to BlockNote's parser.
     * Blank lines (empty or whitespace-only) become a line with a single ZWS
     * so the parser creates a paragraph block for each one.
     * Also strip any leftover NBSP from previous buggy saves.
     */
    const encodeBlankLines = (md: string): string =>
        md.replace(/\u00A0/g, '') // clean up old NBSP pollution
          .replace(/^[ \t]*$/gm, ZWS);

    /** Check if a block is "empty" (no meaningful text content) */
    const isEmptyBlock = (block: any): boolean => {
        if (block.type !== 'paragraph') return false;
        if (!block.content || block.content.length === 0) return true;
        if (block.content.length === 1 && block.content[0].type === 'text') {
            const text = block.content[0].text || '';
            return /^[\s\u00A0\u200B]*$/.test(text);
        }
        return false;
    };

    /**
     * Serialize blocks to Markdown, preserving empty paragraph blocks as
     * blank lines. Each non-empty block is serialized individually via
     * BlockNote's built-in serializer; empty blocks become "".
     */
    const blocksToMarkdown = (ed: typeof editor): string => {
        const doc = ed.document;
        const parts: string[] = [];

        for (const block of doc) {
            if (isEmptyBlock(block)) {
                parts.push('');
            } else {
                const md = ed.blocksToMarkdownLossy([block]).replace(/\n$/, '');
                parts.push(md);
            }
        }

        return parts.join('\n\n') + '\n';
    };

    // Load content into editor ONLY on initial mount or file switch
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
            console.error('[VaultEditor] Failed to parse markdown:', err);
        }

        requestAnimationFrame(() => {
            isLoadingContent.current = false;
        });
    }, [editor, content]);

    // Wire up onChange — subscribe once
    useEffect(() => {
        if (!editor) return;

        const unsubscribe = editor.onChange(() => {
            if (isLoadingContent.current) return;

            try {
                const md = blocksToMarkdown(editor);
                loadedContentRef.current = md;
                onChangeRef.current(md);
            } catch (err) {
                console.error('[VaultEditor] Failed to serialize markdown:', err);
            }
        });

        return () => {
            if (typeof unsubscribe === 'function') unsubscribe();
        };
    }, [editor]);

    return (
        <BlockNoteView
            editor={editor}
            theme={isDarkMode ? 'dark' : 'light'}
        />
    );
}

export default function VaultEditor({
    content,
    onChange,
    isDarkMode = false,
    isLoading = false,
    placeholder,
}: VaultEditorProps) {
    if (isLoading) {
        return <LoadingSkeleton />;
    }

    if (content.length > MAX_EDITABLE_SIZE) {
        return <RawEditor content={content} onChange={onChange} isDarkMode={isDarkMode} />;
    }

    return (
        <div className="flex-1 overflow-y-auto vault-editor-scroll bg-gray-950">
            <BlockNoteEditor
                content={content}
                onChange={onChange}
                isDarkMode={isDarkMode}
                placeholder={placeholder}
            />
        </div>
    );
}
