import type { ContentKind, FacetKey, SearchQuery } from '@bsvzone/shared'
import { CATEGORIES, GENRES, KIND_LABELS } from '@bsvzone/shared'

/**
 * Each content type has its own home page: /videos, /music, /ebooks, /files,
 * and a page per category (/music/podcasts). The mixed home page stays at /.
 */
export interface Section {
  slug: string
  kind: ContentKind
  label: string
  /** Short name for tabs and the phone tab strip. */
  short: string
  tagline: string
  /** What the second level of the taxonomy is called here. */
  genreLabel: string
  /** Accent colour for the hero and tiles. */
  color: string
  /** Text colour on a solid `color` fill. */
  ink: string
  /** Darker shade of `color` for decoration. */
  deep: string
  /** One-word call to action used by the home hero. */
  verb: string
  icon: string
  publishLabel: string
  /** One-tap filters for this section (each sets one facet value). */
  quick: Array<{ label: string, key: FacetKey, value: string }>
  /** Facets shown in this section's filter panel, in order. */
  facets: FacetKey[]
}

export const SECTIONS: Section[] = [
  {
    slug: 'videos', kind: 'video', label: KIND_LABELS.video, short: 'Videos', icon: 'video', color: 'var(--c-video)', ink: 'var(--c-video-ink)', deep: 'var(--c-video-deep)', verb: 'Watch.',
    tagline: 'Documentaries, tutorials, films and footage. Pay per view, pay as you watch, or own it.',
    genreLabel: 'Topic', publishLabel: 'Publish a video',
    quick: [
      { label: 'Free', key: 'price', value: 'free' },
      { label: 'Pay as you watch', key: 'access', value: 'metered' },
      { label: 'Buy to own', key: 'access', value: 'buy' },
      { label: 'Under 10 min', key: 'length', value: 'under-10' },
      { label: 'Over 30 min', key: 'length', value: 'over-30' },
      { label: 'New this week', key: 'published', value: 'week' },
      { label: 'Resellable', key: 'licence', value: 'transferable' }
    ],
    facets: ['category', 'genre', 'price', 'access', 'length', 'format', 'licence', 'extras', 'published', 'storage', 'audience']
  },
  {
    slug: 'music', kind: 'audio', label: KIND_LABELS.audio, short: 'Music', icon: 'music', color: 'var(--c-music)', ink: 'var(--c-music-ink)', deep: 'var(--c-music-deep)', verb: 'Listen.',
    tagline: 'Albums, podcasts, audiobooks, sample packs and sounds, paid straight to the artist.',
    genreLabel: 'Genre', publishLabel: 'Publish audio',
    quick: [
      { label: 'Free', key: 'price', value: 'free' },
      { label: 'Pay as you listen', key: 'access', value: 'metered' },
      { label: 'Buy to own', key: 'access', value: 'buy' },
      { label: 'Under 10 min', key: 'length', value: 'under-10' },
      { label: 'Over 30 min', key: 'length', value: 'over-30' },
      { label: 'Lossless (WAV)', key: 'format', value: 'WAV' },
      { label: 'New this week', key: 'published', value: 'week' }
    ],
    facets: ['category', 'genre', 'price', 'access', 'length', 'format', 'licence', 'extras', 'published', 'storage', 'audience']
  },
  {
    slug: 'ebooks', kind: 'ebook', label: KIND_LABELS.ebook, short: 'Ebooks', icon: 'book', color: 'var(--c-ebook)', ink: 'var(--c-ebook-ink)', deep: 'var(--c-ebook-deep)', verb: 'Read.',
    tagline: 'Fiction, guides, business and tech books. Read a free sample, then rent or own the book.',
    genreLabel: 'Genre', publishLabel: 'Publish an ebook',
    quick: [
      { label: 'Free', key: 'price', value: 'free' },
      { label: 'Free sample', key: 'extras', value: 'preview' },
      { label: 'Pay per chapter', key: 'access', value: 'chapter' },
      { label: 'EPUB', key: 'format', value: 'EPUB' },
      { label: 'PDF', key: 'format', value: 'PDF' },
      { label: 'Under 100 pages', key: 'pages', value: 'under-100' },
      { label: 'Resellable', key: 'licence', value: 'transferable' }
    ],
    facets: ['category', 'genre', 'price', 'access', 'pages', 'format', 'licence', 'extras', 'published', 'storage', 'audience']
  },
  {
    slug: 'files', kind: 'file', label: KIND_LABELS.file, short: 'Files', icon: 'file', color: 'var(--c-file)', ink: 'var(--c-file-ink)', deep: 'var(--c-file-deep)', verb: 'Make.',
    tagline: 'Templates, 3D models, presets, fonts and software, verified against the chain before you open them.',
    genreLabel: 'Type', publishLabel: 'Publish a file',
    quick: [
      { label: 'Free', key: 'price', value: 'free' },
      { label: 'Software', key: 'category', value: 'Software' },
      { label: 'Windows', key: 'platform', value: 'Windows' },
      { label: 'macOS', key: 'platform', value: 'macOS' },
      { label: 'Linux', key: 'platform', value: 'Linux' },
      { label: 'Under 10 MB', key: 'size', value: 'under-10mb' },
      { label: 'Resellable', key: 'licence', value: 'transferable' }
    ],
    facets: ['category', 'genre', 'price', 'access', 'platform', 'size', 'format', 'licence', 'extras', 'published', 'storage', 'audience']
  }
]

export const slugify = (s: string): string => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const sectionBySlug = (slug: string): Section | undefined => SECTIONS.find((s) => s.slug === slug)
export const sectionByKind = (kind: ContentKind): Section => SECTIONS.find((s) => s.kind === kind) as Section
export const categoryBySlug = (kind: ContentKind, slug: string): string | undefined => CATEGORIES[kind].find((c) => slugify(c) === slug)

/** Link to a section, a category in it, or a genre in a category. */
export function sectionHref (kind: ContentKind, category?: string, genre?: string): string {
  const s = sectionByKind(kind)
  const base = category != null ? `/${s.slug}/${slugify(category)}` : `/${s.slug}`
  return genre != null ? `${base}?genre=${encodeURIComponent(genre)}` : base
}

/** Genres of one category, or of the whole section. */
export const genresFor = (kind: ContentKind, category?: string): string[] =>
  category != null ? (GENRES[kind][category] ?? []) : [...new Set(Object.values(GENRES[kind]).flat())]

/** Does the query narrow the page beyond the section (and category) itself? Then the page shows results. */
export function hasFilters (q: SearchQuery): boolean {
  const keys: FacetKey[] = ['genre', 'price', 'access', 'licence', 'platform', 'extras', 'format', 'length', 'size', 'pages', 'published', 'storage', 'audience']
  return q.q.trim() !== '' || q.sort !== 'relevance' || q.minSats != null || q.maxSats != null || q.creator != null ||
    keys.some((k) => (q[k] as string[]).length > 0)
}
