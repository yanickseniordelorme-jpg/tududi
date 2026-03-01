// === AVANCER SIMPLEMENT — Vault Types ===

export interface VaultTreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: VaultTreeNode[];
  size?: number;
  modified?: string;
}

export interface VaultFrontmatter {
  title?: string;
  type?: string;
  statut?: string;
  langue?: string;
  thèmes?: string[];
  valeur?: number;
  notes_arnold?: string;
  created?: string;
  modified?: string;
  [key: string]: unknown; // Champs supplémentaires non-standard
}

export interface VaultFileContent {
  path: string;
  content: string;
  frontmatter: VaultFrontmatter;
  lastModified: string;
}

export interface VaultLink {
  id?: number;
  uid: string;
  vault_path: string;
  entity_type: 'task' | 'project' | 'note' | 'area';
  entity_uid: string;
  label?: string;
  entity_name?: string;
  created_at?: string;
  updated_at?: string;
}

export interface VaultSearchResult {
  path: string;
  matches: Array<{
    line: number;
    text: string;
    context?: string;
  }>;
  score?: number;
}

// --- Constantes ---

export const FRONTMATTER_TYPES = [
  'article',
  'vidéo',
  'plan',
  'référence',
  'méthode',
  'prompt',
  'liste',
] as const;

export const FRONTMATTER_STATUTS = [
  'brouillon',
  'en_cours',
  'prêt',
  'publié',
  'dépassé',
] as const;

export const FRONTMATTER_LANGUES = ['fr', 'en'] as const;

export const STATUT_COLORS: Record<string, string> = {
  brouillon: 'text-gray-500 bg-gray-100 dark:text-gray-400 dark:bg-gray-800',
  en_cours: 'text-yellow-600 bg-yellow-100 dark:text-yellow-400 dark:bg-yellow-900/30',
  prêt: 'text-green-600 bg-green-100 dark:text-green-400 dark:bg-green-900/30',
  publié: 'text-blue-600 bg-blue-100 dark:text-blue-400 dark:bg-blue-900/30',
  dépassé: 'text-red-500 bg-red-100 dark:text-red-400 dark:bg-red-900/30',
};

// Frontmatter par défaut selon le dossier parent
export const DEFAULT_FRONTMATTER_BY_FOLDER: Record<string, Partial<VaultFrontmatter>> = {
  '01-contenu/cours': { type: 'article', statut: 'brouillon', langue: 'fr' },
  '01-contenu/brouillons': { type: 'article', statut: 'brouillon', langue: 'fr' },
  '01-contenu/articles': { type: 'article', statut: 'en_cours', langue: 'fr' },
  '01-contenu/references': { type: 'référence', statut: 'prêt', langue: 'fr' },
  '01-contenu/posts': { type: 'article', statut: 'brouillon', langue: 'fr' },
  '01-contenu/lexique': { type: 'référence', statut: 'prêt', langue: 'fr' },
};

export const DEFAULT_FRONTMATTER: Partial<VaultFrontmatter> = {
  type: 'article',
  statut: 'brouillon',
  langue: 'fr',
};

export type FrontmatterType = typeof FRONTMATTER_TYPES[number];
export type FrontmatterStatut = typeof FRONTMATTER_STATUTS[number];
export type FrontmatterLangue = typeof FRONTMATTER_LANGUES[number];
