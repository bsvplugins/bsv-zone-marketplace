import { extensionForMime } from './detect.js'
import type { AccessModel, ContentKind, Listing } from './types.js'
import { AUDIENCE_LABELS, audienceOf, isMature, type Audience } from './audience.js'
import { storageModeOf } from './storage.js'

/** Categories per content type (spec §7.1). Creators pick one when publishing. */
export const CATEGORIES: Record<ContentKind, string[]> = {
  video: ['Shorts', 'Documentary', 'Education', 'Tutorials', 'Music videos', 'Travel', 'Film & animation', 'Drone & timelapse', 'Gaming', 'Sport & fitness', 'Business & talks', 'Lifestyle', 'Kids & family', 'News & commentary'],
  audio: ['Music', 'Podcasts', 'Audiobooks', 'Sample packs', 'Field recordings', 'Sound effects', 'Meditation & sleep', 'Spoken word', 'Radio & mixes', 'Kids & family'],
  ebook: ['Fiction', 'Non-fiction', 'Business', 'Technology', 'Guides & manuals', 'Comics', 'Education', 'Health & wellbeing', 'Kids & young adult', 'Arts & photography', 'Reports & research', 'Magazines'],
  file: ['Templates', '3D models', 'Presets', 'Software', 'Spreadsheets', 'Fonts', 'Graphics & illustrations', 'Stock photos', 'Code & scripts', 'Datasets', 'Game assets', 'Documents & forms', 'Printables']
}

/**
 * Second level of the taxonomy: genre, topic or type within each category.
 * Listings carry it in `meta.genre`; older listings match by tag.
 */
export const GENRES: Record<ContentKind, Record<string, string[]>> = {
  video: {
    Shorts: ['Comedy', 'Music & dance', 'Tips & how-to', 'Sport & fitness', 'Travel', 'Food', 'Gaming', 'Pets & animals', 'Tech & gadgets', 'Behind the scenes', 'News & commentary', 'Art & design', 'Bitcoin & BSV'],
    Documentary: ['Nature', 'History', 'Science', 'Crime', 'Sport', 'People', 'Society & culture', 'Technology', 'Environment', 'Food', 'Music & arts', 'Business'],
    Education: ['Business & finance', 'Bitcoin & BSV', 'Science', 'Languages', 'Coding', 'Maths', 'History', 'Health & medicine', 'Exam prep', 'Lectures', 'Personal development', 'AI & data'],
    Tutorials: ['Photography', 'Design', 'Coding', 'Music production', 'DIY & crafts', 'Cooking', 'Video editing', 'Marketing & SEO', 'Software how-to', 'Home & garden', 'Beauty & style', 'Art & drawing', 'Fitness'],
    'Music videos': ['Live sessions', 'Official videos', 'Covers', 'Concerts', 'Lyric videos', 'Behind the scenes', 'DJ sets'],
    Travel: ['Australia', 'Asia', 'Europe', 'Americas', 'Food & drink', 'Africa', 'Pacific & islands', 'Adventure', 'City guides', 'Road trips', 'Diving & reef'],
    'Film & animation': ['Short films', 'Animation', 'Feature films', 'Series', 'Comedy', 'Drama', 'Horror', 'Sci-fi & fantasy', 'Experimental', 'Trailers'],
    'Drone & timelapse': ['Aerial', 'Timelapse', 'Stock footage', 'Underwater', 'Hyperlapse', 'Slow motion', 'Cityscapes', 'Landscapes'],
    Gaming: ['Gameplay', 'Walkthroughs', 'Reviews', 'Esports', 'Speedruns', 'Game development'],
    'Sport & fitness': ['Workouts', 'Yoga & pilates', 'Coaching', 'Match highlights', 'Outdoor & extreme', 'Motorsport'],
    'Business & talks': ['Conference talks', 'Interviews', 'Webinars', 'Case studies', 'Startups', 'Investing'],
    Lifestyle: ['Vlogs', 'Food', 'Fashion', 'Home', 'Wellbeing', 'Cars & bikes', 'Pets'],
    'Kids & family': ['Cartoons', 'Learning', 'Songs & rhymes', 'Stories', 'Animals'],
    'News & commentary': ['Analysis', 'Interviews', 'Bitcoin & BSV', 'Technology', 'Local']
  },
  audio: {
    Music: ['Electronic', 'Hip-hop', 'Rock', 'Jazz', 'Classical', 'Ambient', 'Lo-fi', 'Pop', 'Soundtrack', 'World', 'R&B & soul', 'Country', 'Folk & acoustic', 'Metal', 'Reggae', 'Blues', 'Indie', 'Latin', 'Dance & house', 'Instrumental'],
    Podcasts: ['Business', 'Technology', 'True crime', 'Comedy', 'Society', 'Health', 'Bitcoin & BSV', 'News', 'Sport', 'Education', 'History', 'Science', 'Arts & culture', 'Interviews'],
    Audiobooks: ['Fiction', 'Non-fiction', 'Kids', 'Self-help', 'Business', 'Biography', 'Sci-fi & fantasy', 'Crime & thriller', 'Romance', 'History'],
    'Sample packs': ['Drums', 'Synths', 'Vocals', 'Loops', 'One-shots', 'Bass', 'Guitar', 'Keys', 'Strings & orchestral', 'FX', 'MIDI packs'],
    'Field recordings': ['Nature', 'Ocean', 'City', 'Weather', 'Wildlife', 'Rainforest', 'Rural', 'Transport', 'Crowds'],
    'Sound effects': ['Foley', 'UI sounds', 'Cinematic', 'Ambience', 'Game audio', 'Impacts', 'Whooshes & transitions', 'Sci-fi', 'Horror', 'Cartoon'],
    'Meditation & sleep': ['Guided meditation', 'Sleep stories', 'Breathing', 'Soundscapes', 'White noise', 'Binaural'],
    'Spoken word': ['Poetry', 'Stand-up', 'Lectures', 'Speeches', 'Radio drama', 'Language lessons'],
    'Radio & mixes': ['DJ mixes', 'Radio shows', 'Live sets', 'Mixtapes'],
    'Kids & family': ['Songs', 'Stories', 'Lullabies', 'Learning']
  },
  ebook: {
    Fiction: ['Sci-fi', 'Fantasy', 'Crime & thriller', 'Romance', 'Literary', 'Horror', 'Historical', 'Mystery', 'Adventure', 'Short stories', 'Humour', 'Poetry'],
    'Non-fiction': ['History', 'Biography', 'Science', 'Self-help', 'Travel', 'Memoir', 'True crime', 'Politics & society', 'Philosophy', 'Nature', 'Sport', 'Religion & spirituality'],
    Business: ['Startups', 'Marketing', 'Finance', 'Leadership', 'Sales', 'Investing', 'Management', 'Economics', 'Small business', 'Careers', 'Valuation'],
    Technology: ['Bitcoin & BSV', 'Programming', 'AI', 'Security', 'Web development', 'Data & analytics', 'Cloud & DevOps', 'Hardware', 'SEO & search'],
    'Guides & manuals': ['How-to', 'Hobbies', 'Cooking', 'Photography', 'User guides', 'DIY & home', 'Gardening', 'Travel guides', 'Fitness', 'Crafts'],
    Comics: ['Graphic novels', 'Manga', 'Webcomics', 'Superhero', 'Kids comics', 'Zines'],
    Education: ['Textbooks', 'Study guides', 'Workbooks', 'Languages', 'Maths & science', 'Teaching resources'],
    'Health & wellbeing': ['Nutrition', 'Fitness', 'Mental health', 'Mindfulness', 'Parenting', 'Relationships'],
    'Kids & young adult': ['Picture books', 'Early readers', 'Middle grade', 'Young adult', 'Activity books'],
    'Arts & photography': ['Photography', 'Art & design', 'Music', 'Film', 'Architecture', 'Fashion'],
    'Reports & research': ['White papers', 'Industry reports', 'Academic papers', 'Case studies', 'Market research'],
    Magazines: ['Technology', 'Business', 'Lifestyle', 'Arts & culture', 'Sport']
  },
  file: {
    Templates: ['Websites', 'Presentations', 'Documents', 'Social media', 'Resumes', 'Email', 'Invoices & quotes', 'Notion & planners', 'UI kits', 'Video templates'],
    '3D models': ['Printable', 'Game assets', 'Architecture', 'Characters', 'Vehicles', 'Jewellery', 'Props', 'Environments', 'Product models'],
    Presets: ['Photo', 'Video', 'Audio', 'LUTs', 'Lightroom', 'Brushes', 'Synth patches', 'Effects chains'],
    Software: ['Desktop apps', 'Mobile apps', 'Plugins', 'Developer tools', 'Games', 'Web apps', 'Browser extensions', 'Utilities', 'WordPress', 'Shopify', 'Scripts & automation'],
    Spreadsheets: ['Finance', 'Planning', 'Business', 'Budgets', 'Calculators', 'Trackers', 'Dashboards'],
    Fonts: ['Sans serif', 'Serif', 'Display', 'Script', 'Monospace', 'Handwritten', 'Icon fonts', 'Variable'],
    'Graphics & illustrations': ['Icons', 'Illustrations', 'Logos', 'Patterns & textures', 'Backgrounds', 'Mockups', 'Vectors', 'Clip art'],
    'Stock photos': ['Nature', 'People', 'Business', 'Food', 'Travel', 'Architecture', 'Product', 'Abstract'],
    'Code & scripts': ['Snippets', 'Libraries', 'Starter kits', 'Smart contracts', 'Automation', 'Themes'],
    Datasets: ['Business', 'Science', 'Geographic', 'Financial', 'AI training', 'Public records'],
    'Game assets': ['Sprites', 'Tilesets', 'Sound packs', 'Shaders', 'Levels & maps', 'UI'],
    'Documents & forms': ['Contracts', 'Policies', 'Checklists', 'Forms', 'Letters', 'Plans'],
    Printables: ['Planners', 'Wall art', 'Cards', 'Labels', 'Colouring', 'Worksheets']
  }
}

/** Every genre of a kind (optionally of some categories), de-duplicated in taxonomy order. */
export function genresOf (kind: ContentKind, categories: string[] = []): string[] {
  const cats = categories.length > 0 ? categories : Object.keys(GENRES[kind])
  return [...new Set(cats.flatMap((c) => GENRES[kind][c] ?? []))]
}

/** A listing's genre: `meta.genre`, or a tag that names a genre of its category. */
export function genreOf (l: Pick<Listing, 'kind' | 'meta'>): string | undefined {
  if (l.meta.genre != null && l.meta.genre !== '') return l.meta.genre
  const options = l.meta.category != null ? (GENRES[l.kind][l.meta.category] ?? []) : genresOf(l.kind)
  const tags = new Set((l.meta.tags ?? []).map((t) => t.toLowerCase()))
  return options.find((g) => tags.has(g.toLowerCase()))
}

export const KIND_LABELS: Record<ContentKind, string> = { video: 'Videos', audio: 'Music & audio', ebook: 'Ebooks', file: 'Files & software' }

export const ACCESS_LABELS: Record<AccessModel, string> = { free: 'Free', ppv: 'Pay per view', buy: 'Buy to own', rent: 'Rent', chapter: 'Pay per chapter', metered: 'Pay as you go' }

export type PriceBand = 'free' | 'under-0.001' | '0.001-0.005' | 'over-0.005'
export type LengthBand = 'under-10' | '10-30' | 'over-30'
export type PublishedBand = 'day' | 'week' | 'month' | 'year'
export type SortKey = 'relevance' | 'popular' | 'trending' | 'rated' | 'newest' | 'price-asc' | 'price-desc' | 'longest'
export type LicenceFacet = 'transferable' | 'resale-offers'
export type ExtraFacet = 'preview' | 'following'
export type SizeBand = 'under-10mb' | '10-100mb' | '100mb-1gb' | 'over-1gb'
export type PagesBand = 'under-100' | '100-300' | 'over-300'

export const PRICE_BANDS: Array<{ value: PriceBand; label: string }> = [
  { value: 'free', label: 'Free' },
  { value: 'under-0.001', label: 'Under 0.001 BSV' },
  { value: '0.001-0.005', label: '0.001 – 0.005 BSV' },
  { value: 'over-0.005', label: 'Over 0.005 BSV' }
]
export const LENGTH_BANDS: Array<{ value: LengthBand; label: string }> = [
  { value: 'under-10', label: 'Under 10 min' },
  { value: '10-30', label: '10 – 30 min' },
  { value: 'over-30', label: 'Over 30 min' }
]
export const SIZE_BANDS: Array<{ value: SizeBand; label: string }> = [
  { value: 'under-10mb', label: 'Under 10 MB' },
  { value: '10-100mb', label: '10 – 100 MB' },
  { value: '100mb-1gb', label: '100 MB – 1 GB' },
  { value: 'over-1gb', label: 'Over 1 GB' }
]
export const PAGES_BANDS: Array<{ value: PagesBand; label: string }> = [
  { value: 'under-100', label: 'Under 100 pages' },
  { value: '100-300', label: '100 – 300 pages' },
  { value: 'over-300', label: 'Over 300 pages' }
]
export const PUBLISHED_BANDS: Array<{ value: PublishedBand; label: string }> = [
  { value: 'day', label: 'Past 24 hours' },
  { value: 'week', label: 'Past week' },
  { value: 'month', label: 'Past month' },
  { value: 'year', label: 'Past year' }
]
export const SORTS: Array<{ value: SortKey; label: string }> = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'popular', label: 'Most bought' },
  { value: 'trending', label: 'Trending this week' },
  { value: 'rated', label: 'Top rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'longest', label: 'Longest' }
]

export interface SearchQuery {
  q: string
  kind: ContentKind[]
  category: string[]
  /** Genre, topic or type within the category (GENRES). */
  genre: string[]
  price: PriceBand[]
  access: AccessModel[]
  format: string[]
  length: LengthBand[]
  size: SizeBand[]
  pages: PagesBand[]
  published: PublishedBand[]
  storage: Array<'outputs' | 'uhrp'>
  /** Resellable licence, or resale copies on sale now (spec §13.5). */
  licence: LicenceFacet[]
  /** Software platforms (Windows, macOS, Linux…). */
  platform: string[]
  /** Free preview; from creators the viewer follows. */
  extras: ExtraFacet[]
  /** Audience rating (spec §11.3). 18+ listings are left out unless 'mature' is chosen here. */
  audience: Audience[]
  /** Identity keys the viewer follows (for the "following" extra). Not part of the URL. */
  followingKeys?: string[]
  /** Creator handle or identity key (from `by:` or a creator link). */
  creator?: string
  minSats?: number
  maxSats?: number
  sort: SortKey
}

export type FacetKey = 'kind' | 'category' | 'genre' | 'price' | 'access' | 'licence' | 'platform' | 'extras' | 'format' | 'length' | 'size' | 'pages' | 'published' | 'storage' | 'audience'
export const FACET_KEYS: FacetKey[] = ['kind', 'category', 'genre', 'price', 'access', 'licence', 'platform', 'extras', 'format', 'length', 'size', 'pages', 'published', 'storage', 'audience']

export const LICENCE_LABELS: Record<LicenceFacet, string> = { transferable: 'Resellable licence', 'resale-offers': 'Resale copies on sale' }
export const EXTRA_LABELS: Record<ExtraFacet, string> = { preview: 'Free preview', following: 'From creators you follow' }

export const emptyQuery = (): SearchQuery => ({ q: '', kind: [], category: [], genre: [], price: [], access: [], licence: [], platform: [], extras: [], format: [], length: [], size: [], pages: [], published: [], storage: [], audience: [], sort: 'relevance' })

/** One-tap filters shown above results (each sets one facet value). */
export const QUICK_FILTERS: Array<{ label: string, key: FacetKey, value: string }> = [
  { label: 'Free', key: 'price', value: 'free' },
  { label: 'Under 0.001 BSV', key: 'price', value: 'under-0.001' },
  { label: 'Buy to own', key: 'access', value: 'buy' },
  { label: 'Pay as you go', key: 'access', value: 'metered' },
  { label: 'Resellable', key: 'licence', value: 'transferable' },
  { label: 'Free preview', key: 'extras', value: 'preview' },
  { label: 'Fully on-chain', key: 'storage', value: 'outputs' },
  { label: 'Following', key: 'extras', value: 'following' }
]

/** File format shown to users, from the MIME type. */
export function formatOf (mime: string): string {
  const map: Record<string, string> = {
    'video/mp4': 'MP4', 'video/quicktime': 'MOV', 'audio/mpeg': 'MP3', 'audio/wav': 'WAV', 'application/pdf': 'PDF',
    'application/epub+zip': 'EPUB', 'application/zip': 'ZIP', 'model/stl': 'STL', 'image/vnd.adobe.photoshop': 'PSD',
    'image/png': 'PNG', 'image/jpeg': 'JPG', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
    'audio/flac': 'FLAC', 'audio/x-flac': 'FLAC', 'audio/ogg': 'OGG', 'audio/mp4': 'M4A', 'audio/aac': 'AAC', 'video/webm': 'WEBM', 'video/x-matroska': 'MKV',
    'model/gltf-binary': 'GLB', 'model/obj': 'OBJ', 'font/ttf': 'TTF', 'font/otf': 'OTF', 'font/woff2': 'WOFF2',
    'application/x-apple-diskimage': 'DMG', 'application/vnd.microsoft.portable-executable': 'EXE', 'text/csv': 'CSV'
  }
  if (map[mime] != null) return map[mime]
  // Otherwise the usual file extension for the type. A raw subtype made labels like "X-APP", "QUICK" and "OCTET".
  const ext = extensionForMime(mime)
  if (ext != null) return ext.toUpperCase()
  const sub = mime.split('/')[1] ?? ''
  return /^[a-z0-9]{2,5}$/i.test(sub) && sub !== 'octet' ? sub.toUpperCase() : 'FILE'
}

const priceBandOf = (sats: number): PriceBand =>
  sats === 0 ? 'free' : sats < 100_000 ? 'under-0.001' : sats <= 500_000 ? '0.001-0.005' : 'over-0.005'

function lengthBandOf (l: Listing): LengthBand | undefined {
  const d = l.meta.durationSec
  if (d == null) return undefined
  return d < 600 ? 'under-10' : d <= 1800 ? '10-30' : 'over-30'
}

function sizeBandOf (bytes: number): SizeBand {
  return bytes < 10e6 ? 'under-10mb' : bytes < 100e6 ? '10-100mb' : bytes < 1e9 ? '100mb-1gb' : 'over-1gb'
}

function pagesBandOf (l: Listing): PagesBand | undefined {
  const p = l.meta.pages
  if (p == null) return undefined
  return p < 100 ? 'under-100' : p <= 300 ? '100-300' : 'over-300'
}

function publishedBandsOf (l: Listing, now: number): PublishedBand[] {
  if (l.createdAt == null) return []
  const days = (now - Date.parse(l.createdAt)) / 86_400_000
  const bands: PublishedBand[] = []
  if (days <= 1) bands.push('day')
  if (days <= 7) bands.push('week')
  if (days <= 31) bands.push('month')
  if (days <= 366) bands.push('year')
  return bands
}

/** The facet values a listing has for one facet (published can match several bands). */
function valuesOf (l: Listing, key: FacetKey, now: number, following: Set<string> = new Set()): string[] {
  switch (key) {
    case 'licence': {
      const v: string[] = []
      if (l.access.resale?.allowed === true) v.push('transferable')
      if ((l.offers ?? 0) > 0) v.push('resale-offers')
      return v
    }
    case 'platform': return l.meta.platforms ?? []
    case 'extras': {
      const v: string[] = []
      if (l.access.preview != null || l.access.model === 'metered' || l.access.model === 'chapter' || l.meta.preview != null) v.push('preview')
      if (following.has(l.creatorKey)) v.push('following')
      return v
    }
    case 'kind': return [l.kind]
    case 'category': return l.meta.category != null ? [l.meta.category] : []
    case 'genre': { const g = genreOf(l); return g != null ? [g] : [] }
    case 'size': return [sizeBandOf(l.meta.size)]
    case 'pages': { const b = pagesBandOf(l); return b != null ? [b] : [] }
    case 'price': return [priceBandOf(l.access.priceSats)]
    case 'access': return [l.access.model]
    case 'format': return [formatOf(l.meta.mime)]
    case 'length': { const b = lengthBandOf(l); return b != null ? [b] : [] }
    case 'published': return publishedBandsOf(l, now)
    case 'storage': return [storageModeOf(l)]
    case 'audience': return [audienceOf(l)]
  }
}

/**
 * Pull search shortcuts out of the text: `type:ebook`, `cat:"guides & manuals"`,
 * `price:<0.002`, `price:>0.001`, `by:@handle`, `free`. Returns the remaining
 * words and the filters to add.
 */
export function parseShortcuts (input: string): { text: string; add: Partial<SearchQuery> } {
  const add: Partial<SearchQuery> = {}
  const kinds: Record<string, ContentKind> = { video: 'video', videos: 'video', audio: 'audio', music: 'audio', ebook: 'ebook', ebooks: 'ebook', book: 'ebook', file: 'file', files: 'file' }
  const rest: string[] = []
  const tokens = input.match(/\S+:"[^"]*"|\S+/g) ?? []
  for (const raw of tokens) {
    const t = raw.toLowerCase()
    const val = t.includes(':') ? t.slice(t.indexOf(':') + 1).replace(/^"|"$/g, '') : ''
    if (t.startsWith('type:') && kinds[val] != null) add.kind = [...(add.kind ?? []), kinds[val]]
    else if (t.startsWith('cat:') && val !== '') {
      const all = Object.values(CATEGORIES).flat()
      const match = all.find((c) => c.toLowerCase() === val)
      if (match != null) add.category = [...(add.category ?? []), match]
    } else if (t.startsWith('price:<') && !isNaN(Number(val.slice(1)))) add.maxSats = Math.round(Number(val.slice(1)) * 1e8)
    else if (t.startsWith('price:>') && !isNaN(Number(val.slice(1)))) add.minSats = Math.round(Number(val.slice(1)) * 1e8)
    else if (t.startsWith('by:') && val !== '') add.creator = val.replace(/^@/, '')
    else if (t === 'free') add.price = [...(add.price ?? []), 'free']
    else rest.push(raw)
  }
  return { text: rest.join(' '), add }
}

/** A TXID or listing ID ("txid.vout") typed into search opens that item directly. */
export function asListingId (input: string): string | undefined {
  const t = input.trim()
  if (/^[0-9a-f]{64}\.\d+$/i.test(t)) return t
  if (/^[0-9a-f]{64}$/i.test(t)) return `${t}.0`
  return undefined
}

/** Most distinct words a search uses; longer queries are cut, not refused. */
export const MAX_SEARCH_WORDS = 16
/** Longest search text accepted by the API and overlay. */
export const MAX_SEARCH_CHARS = 256

function relevance (l: Listing, words: string[]): number {
  if (words.length === 0) return 0
  const title = l.meta.title.toLowerCase()
  const tags = (l.meta.tags ?? []).join(' ').toLowerCase()
  const other = `${l.creatorHandle ?? ''} ${l.meta.category ?? ''} ${genreOf(l) ?? ''} ${l.meta.description ?? ''}`.toLowerCase()
  let score = 0
  for (const w of words) {
    if (title.includes(w)) score += title.startsWith(w) ? 6 : 4
    if (tags.includes(w)) score += 3
    if (other.includes(w)) score += 1
  }
  return score
}

export interface FacetCount { value: string; count: number }
export interface SearchResult {
  results: Listing[]
  total: number
  /** For each facet, counts computed with every other facet applied (so options never lead to zero results silently). */
  facets: Record<FacetKey, FacetCount[]>
}

/** A query with its text shortcuts folded into the filters, and the words left to match. Shared by every search engine so they agree. */
export function resolveQuery (query: SearchQuery): { q: SearchQuery, words: string[] } {
  const { text, add } = parseShortcuts(query.q)
  const q: SearchQuery = {
    ...query,
    kind: [...new Set([...query.kind, ...(add.kind ?? [])])],
    category: [...new Set([...query.category, ...(add.category ?? [])])],
    price: [...new Set([...query.price, ...(add.price ?? [])])],
    creator: query.creator ?? add.creator,
    minSats: query.minSats ?? add.minSats,
    maxSats: query.maxSats ?? add.maxSats
  }
  // Bounded work per search (security audit findings 7 and 9): at most MAX_SEARCH_WORDS distinct words.
  const words = [...new Set(text.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, MAX_SEARCH_WORDS)
  return { q, words }
}

/** The order results start in before any sort is applied: newest first, then by ID. Ties in a sort keep this order. */
export const catalogueOrder = (a: Listing, b: Listing): number =>
  (b.createdAt != null ? Date.parse(b.createdAt) : 0) - (a.createdAt != null ? Date.parse(a.createdAt) : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/** Bump when the columns below change meaning, so stored rows are rebuilt. */
export const SEARCH_INDEX_VERSION = 2

/**
 * One listing as a search index row (spec §7.1): every facet value worked out
 * once, with the same code the in-memory search uses, so a database can filter,
 * count and sort without loading listings. Text is lower-cased here, never by
 * the database, so both engines match the same strings.
 */
export interface SearchRow {
  id: string
  kind: string
  category: string | null
  genre: string | null
  priceSats: number
  priceBand: string
  access: string
  format: string
  lengthBand: string | null
  sizeBand: string
  pagesBand: string | null
  storage: string
  platforms: string[]
  transferable: boolean
  preview: boolean
  audience: Audience
  creatorKey: string
  creatorHandle: string
  sha256: string
  /** Publication time in ms, 0 when unknown. */
  createdMs: number
  /** What "Longest" sorts by: seconds of media, or pages × 60. */
  sizeRank: number
  title: string
  tags: string
  other: string
}

export function searchRowOf (l: Listing): SearchRow {
  const one = (key: FacetKey): string | null => valuesOf(l, key, 0)[0] ?? null
  return {
    id: l.id,
    kind: l.kind,
    category: one('category'),
    genre: one('genre'),
    priceSats: l.access.priceSats,
    priceBand: one('price') as string,
    access: l.access.model,
    format: one('format') as string,
    lengthBand: one('length'),
    sizeBand: one('size') as string,
    pagesBand: one('pages'),
    storage: one('storage') as string,
    platforms: valuesOf(l, 'platform', 0),
    transferable: valuesOf(l, 'licence', 0).includes('transferable'),
    preview: valuesOf(l, 'extras', 0).includes('preview'),
    audience: audienceOf(l),
    creatorKey: l.creatorKey,
    creatorHandle: (l.creatorHandle ?? '').toLowerCase(),
    sha256: (l.sha256 ?? '').toLowerCase(),
    createdMs: l.createdAt != null ? Date.parse(l.createdAt) || 0 : 0,
    sizeRank: l.meta.durationSec ?? (l.meta.pages != null ? l.meta.pages * 60 : 0),
    title: l.meta.title.toLowerCase(),
    tags: (l.meta.tags ?? []).join(' ').toLowerCase(),
    other: `${l.creatorHandle ?? ''} ${l.meta.category ?? ''} ${genreOf(l) ?? ''} ${l.meta.description ?? ''}`.toLowerCase()
  }
}

/** Filter, rank and facet listings (spec §7.1). Used by the web app over samples and by the API over its index. */
export function searchListings (listings: Listing[], query: SearchQuery, now = Date.now()): SearchResult {
  const { q, words } = resolveQuery(query)
  const scores = new Map<Listing, number>()

  const base = listings.filter((l) => {
    if (words.length > 0) {
      const s = relevance(l, words)
      if (s === 0) return false
      scores.set(l, s)
    }
    if (q.creator != null && (l.creatorHandle ?? '').toLowerCase() !== q.creator.toLowerCase() && l.creatorKey !== q.creator) return false
    if (q.minSats != null && l.access.priceSats < q.minSats) return false
    if (q.maxSats != null && l.access.priceSats > q.maxSats) return false
    return true
  })

  const following = new Set(q.followingKeys ?? [])
  const selected = (key: FacetKey): string[] => (q[key] as string[] | undefined) ?? []
  // 18+ listings are only found by choosing that audience (spec §11.3). The audience filter itself still counts them,
  // so the choice is offered.
  const wantsMature = selected('audience').includes('mature')
  const passes = (l: Listing, except?: FacetKey): boolean =>
    (except === 'audience' || wantsMature || !isMature(l)) && FACET_KEYS.every((k) => k === except || selected(k).length === 0 || valuesOf(l, k, now, following).some((v) => selected(k).includes(v)))

  const facets = {} as Record<FacetKey, FacetCount[]>
  for (const key of FACET_KEYS) {
    const counts = new Map<string, number>()
    for (const l of base) {
      if (!passes(l, key)) continue
      for (const v of valuesOf(l, key, now, following)) counts.set(v, (counts.get(v) ?? 0) + 1)
    }
    for (const v of selected(key)) if (!counts.has(v)) counts.set(v, 0)
    facets[key] = [...counts.entries()].map(([value, count]) => ({ value, count }))
  }

  let results = base.filter((l) => passes(l))
  const size = (l: Listing): number => l.meta.durationSec ?? (l.meta.pages != null ? l.meta.pages * 60 : 0)
  const time = (l: Listing): number => (l.createdAt != null ? Date.parse(l.createdAt) : 0)
  switch (q.sort) {
    case 'popular': results = results.sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0) || time(b) - time(a)); break
    case 'trending': results = results.sort((a, b) => (b.trend ?? 0) - (a.trend ?? 0) || (b.sales ?? 0) - (a.sales ?? 0) || time(b) - time(a)); break
    // Rated listings first, best average on top; more ratings break ties, so one 5-star rating doesn't outrank fifty.
    case 'rated': results = results.sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0) || (b.sales ?? 0) - (a.sales ?? 0)); break
    case 'newest': results = results.sort((a, b) => time(b) - time(a)); break
    case 'price-asc': results = results.sort((a, b) => a.access.priceSats - b.access.priceSats); break
    case 'price-desc': results = results.sort((a, b) => b.access.priceSats - a.access.priceSats); break
    case 'longest': results = results.sort((a, b) => size(b) - size(a)); break
    default: if (words.length > 0) results = results.sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))
  }
  return { results, total: results.length, facets }
}

const LIST_KEYS = ['kind', 'category', 'genre', 'price', 'access', 'licence', 'platform', 'extras', 'format', 'length', 'size', 'pages', 'published', 'storage', 'audience'] as const

/**
 * No dead ends (spec §7.1): when a search finds nothing, which single filter
 * to drop and how many results that would give. Best first.
 */
export type RecoveryKey = FacetKey | 'maxSats' | 'minSats' | 'q'

/** Every way of dropping a single filter from a search, with the search that is left. */
export function recoveryQueries (query: SearchQuery): Array<{ key: RecoveryKey, value: string, query: SearchQuery }> {
  const out: Array<{ key: RecoveryKey, value: string, query: SearchQuery }> = []
  for (const k of FACET_KEYS) {
    for (const v of (query[k] as string[]) ?? []) out.push({ key: k, value: v, query: { ...query, [k]: (query[k] as string[]).filter((x) => x !== v) } })
  }
  if (query.maxSats != null) out.push({ key: 'maxSats', value: String(query.maxSats), query: { ...query, maxSats: undefined } })
  if (query.minSats != null) out.push({ key: 'minSats', value: String(query.minSats), query: { ...query, minSats: undefined } })
  if (query.q.trim() !== '') out.push({ key: 'q', value: query.q, query: { ...query, q: '' } })
  return out
}

/** Best four ways out of an empty search, given how many results each would give. */
export const bestRecoveries = (options: Array<{ key: RecoveryKey, value: string, count: number }>): Array<{ key: RecoveryKey, value: string, count: number }> =>
  options.filter((o) => o.count > 0).sort((a, b) => b.count - a.count).slice(0, 4)

export function recoveryOptions (listings: Listing[], query: SearchQuery, now = Date.now()): Array<{ key: RecoveryKey, value: string, count: number }> {
  return bestRecoveries(recoveryQueries(query).map((r) => ({ key: r.key, value: r.value, count: searchListings(listings, r.query, now).total })))
}

/** Read a search from URL parameters (repeated keys = multiple values). */
export function queryFromParams (get: (key: string) => string | null, getAll: (key: string) => string[]): SearchQuery {
  const q = emptyQuery()
  q.q = get('q') ?? ''
  for (const k of LIST_KEYS) (q[k] as string[]) = getAll(k).filter(Boolean)
  const creator = get('by')
  if (creator != null && creator !== '') q.creator = creator
  const min = get('min'); const max = get('max')
  if (min != null && min !== '' && !isNaN(Number(min))) q.minSats = Math.round(Number(min) * 1e8)
  if (max != null && max !== '' && !isNaN(Number(max))) q.maxSats = Math.round(Number(max) * 1e8)
  const sort = get('sort') as SortKey | null
  if (sort != null && SORTS.some((s) => s.value === sort)) q.sort = sort
  return q
}

/** Write a search to URL parameters. */
export function queryToParams (q: SearchQuery): URLSearchParams {
  const p = new URLSearchParams()
  if (q.q !== '') p.set('q', q.q)
  for (const k of LIST_KEYS) for (const v of q[k] as string[]) p.append(k, v)
  if (q.creator != null) p.set('by', q.creator)
  if (q.minSats != null) p.set('min', String(q.minSats / 1e8))
  if (q.maxSats != null) p.set('max', String(q.maxSats / 1e8))
  if (q.sort !== 'relevance') p.set('sort', q.sort)
  return p
}

/** Human label for a facet value. */
export function facetLabel (key: FacetKey, value: string): string {
  switch (key) {
    case 'kind': return KIND_LABELS[value as ContentKind] ?? value
    case 'price': return PRICE_BANDS.find((b) => b.value === value)?.label ?? value
    case 'access': return ACCESS_LABELS[value as AccessModel] ?? value
    case 'length': return LENGTH_BANDS.find((b) => b.value === value)?.label ?? value
    case 'size': return SIZE_BANDS.find((b) => b.value === value)?.label ?? value
    case 'pages': return PAGES_BANDS.find((b) => b.value === value)?.label ?? value
    case 'published': return PUBLISHED_BANDS.find((b) => b.value === value)?.label ?? value
    case 'storage': return value === 'outputs' ? 'Fully on-chain' : 'UHRP hosted'
    case 'licence': return LICENCE_LABELS[value as LicenceFacet] ?? value
    case 'extras': return EXTRA_LABELS[value as ExtraFacet] ?? value
    case 'audience': return AUDIENCE_LABELS[value as Audience] ?? value
    default: return value
  }
}
