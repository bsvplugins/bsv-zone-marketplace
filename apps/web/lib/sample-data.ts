import type { AccessModel, ContentKind, Listing } from '@bsvzone/shared'
import { bsvToSats, meteredTerms } from '@bsvzone/shared'

/**
 * Sample listings that mirror the design canvas. Used until the BSV Zone overlay
 * is live (set NEXT_PUBLIC_USE_OVERLAY=1). They have no payees, so their pay
 * buttons stay disabled.
 */
interface Seed {
  slug: string
  kind: ContentKind
  title: string
  handle: string
  price: number
  model?: AccessModel
  durationSec?: number
  pages?: number
  size: number
  mime: string
  description?: string
  tags?: string[]
  category: string
  /** Genre, topic or type within the category (GENRES). */
  genre?: string
  /** Demo sales so Trending and Best sellers have something to rank. */
  sales?: number
  trend?: number
  /** Days since publishing, for the "Published" filter and Newest sort. */
  age: number
  contents?: string
  platforms?: string[]
  version?: string
}

const seeds: Seed[] = [
  { slug: 'reef-at-night', genre: 'Nature', sales: 42, trend: 9, kind: 'video', title: 'Reef at Night: A Season on the Outer Barrier', handle: 'saltwaterfilms', price: 0.0042, model: 'ppv', durationSec: 2538, size: 6.8e9, mime: 'video/mp4', description: 'A season of night dives on the outer reef: coral spawning, hunting reef sharks and the bioluminescent plankton that light up the water after dark.', tags: ['reef', 'diving', 'nature'], category: 'Documentary', age: 2 },
  { slug: 'overlay-from-scratch', genre: 'Coding', sales: 18, trend: 6, kind: 'video', title: 'Building a BSV Overlay Service from Scratch', handle: 'chaindev', price: 0, model: 'free', durationSec: 1684, size: 1.1e9, mime: 'video/mp4', tags: ['bsv', 'dev'] , category: 'Tutorials', age: 0 },
  { slug: 'synth-jam', genre: 'Live sessions', sales: 11, trend: 3, kind: 'video', title: 'Studio Session: Live Synth Jam in One Take', handle: 'lowtideaudio', price: 0.001, model: 'ppv', durationSec: 1071, size: 7.2e8, mime: 'video/mp4' , category: 'Music videos', age: 7 },
  { slug: 'macro-lighting', genre: 'Photography', sales: 27, trend: 5, kind: 'video', title: 'Macro Jewellery Photography Lighting Setup', handle: 'benchlight', price: 0.0008, model: 'ppv', durationSec: 756, size: 5.1e8, mime: 'video/mp4' , category: 'Tutorials', age: 3 },
  { slug: 'outback-drone', genre: 'Aerial', sales: 9, trend: 4, kind: 'video', title: 'Outback Drone Timelapse, 8K Master Cut', handle: 'redearthskies', price: 0.015, model: 'buy', durationSec: 552, size: 9.4e9, mime: 'video/mp4' , category: 'Drone & timelapse', age: 1 },
  { slug: 'valuing-a-business', genre: 'Business & finance', sales: 31, trend: 7, kind: 'video', title: 'Valuing a Small Business: A Plain Walkthrough', handle: 'ledgerlessons', price: 0.00005, model: 'metered', durationSec: 2020, size: 1.3e9, mime: 'video/mp4' , category: 'Education', age: 4 },
  { slug: 'street-food', genre: 'Food & drink', sales: 14, trend: 2, kind: 'video', title: 'Street Food Nights in Brisbane', handle: 'eatthecity', price: 0, model: 'free', durationSec: 1265, size: 8.8e8, mime: 'video/mp4' , category: 'Travel', age: 6 },
  { slug: 'micropayments-10', genre: 'Bitcoin & BSV', sales: 22, trend: 1, kind: 'video', title: 'Micropayments Explained in Ten Minutes', handle: 'satoshischool', price: 0, model: 'free', durationSec: 600, size: 4.2e8, mime: 'video/mp4' , category: 'Education', age: 14 },

  { slug: 'satoshi-ledger', genre: 'History', sales: 36, trend: 2, kind: 'ebook', title: 'The Satoshi Ledger', handle: 'a.calder', price: 0.003, model: 'buy', pages: 312, size: 2.2e7, mime: 'application/pdf' , category: 'Non-fiction', age: 45 },
  { slug: 'reef-keeper', genre: 'Hobbies', sales: 19, trend: 3, kind: 'ebook', title: 'Reef Keeper’s Field Guide', handle: 'm.okafor', price: 0.0018, model: 'buy', pages: 184, size: 3.1e7, mime: 'application/pdf' , category: 'Guides & manuals', age: 21 },
  { slug: 'permanent-ink', genre: 'Literary', sales: 24, trend: 5, kind: 'ebook', title: 'Permanent Ink', handle: 'j.rennick', price: 0.0025, model: 'buy', pages: 264, size: 4.0e6, mime: 'application/epub+zip' , category: 'Fiction', age: 30 },
  { slug: 'southern-gems', genre: 'How-to', sales: 12, trend: 6, kind: 'ebook', title: 'Gems of the Southern Hemisphere', handle: 'l.haddad', price: 0.004, model: 'buy', pages: 220, size: 4.8e7, mime: 'application/pdf', description: 'A practical guide to the sapphires, opals, pearls and diamonds of Australia and the southern oceans: where they come from, how to grade them, and what moves their price at market.' , category: 'Guides & manuals', age: 4 },
  { slug: 'build-on-overlays', genre: 'Bitcoin & BSV', sales: 40, trend: 8, kind: 'ebook', title: 'Build on Overlays', handle: 't.ng', price: 0, model: 'free', pages: 148, size: 9.0e6, mime: 'application/pdf' , category: 'Technology', age: 9 },
  { slug: 'small-business-big-value', genre: 'Finance', sales: 15, trend: 1, kind: 'ebook', title: 'Small Business, Big Value', handle: 'r.ellis', price: 0.0022, model: 'buy', pages: 196, size: 1.2e7, mime: 'application/pdf' , category: 'Business', age: 60 },

  { slug: 'low-tide', genre: 'Electronic', sales: 33, trend: 8, kind: 'audio', title: 'Low Tide (Extended Mix)', handle: 'lowtideaudio', price: 0.0004, model: 'buy', durationSec: 402, size: 1.5e7, mime: 'audio/mpeg' , category: 'Music', age: 5 },
  { slug: 'ledger-podcast-41', genre: 'Technology', sales: 28, trend: 6, kind: 'audio', title: 'The Ledger Podcast, Ep. 41', handle: 'chaintalk', price: 0, model: 'free', durationSec: 3490, size: 5.6e7, mime: 'audio/mpeg' , category: 'Podcasts', age: 2 },
  { slug: 'rainforest', genre: 'Nature', sales: 8, trend: 2, kind: 'audio', title: 'Rainforest Field Recording', handle: 'wildarchive', price: 0.0012, model: 'buy', durationSec: 1440, size: 2.5e8, mime: 'audio/wav' , category: 'Field recordings', age: 14 },
  { slug: 'lofi-3', genre: 'Loops', sales: 21, trend: 4, kind: 'audio', title: 'Lo-fi Beats Pack Vol. 3', handle: 'benchlight', price: 0.002, model: 'buy', durationSec: 2285, size: 9.1e7, mime: 'audio/mpeg' , category: 'Sample packs', age: 11 },

  { slug: 'reef-blues-presets', genre: 'Photo', sales: 26, trend: 5, kind: 'file', title: 'Lightroom Preset Pack: Reef Blues', handle: 'saltwaterfilms', price: 0.0015, model: 'buy', size: 8.4e7, mime: 'application/zip' , contents: '12 presets · XMP', category: 'Presets', age: 8 },
  { slug: 'ring-cad', genre: 'Printable', sales: 13, trend: 3, kind: 'file', title: 'Ring Setting CAD Models (6 sizes)', handle: 'benchlight', price: 0.003, model: 'buy', size: 1.2e7, mime: 'model/stl' , contents: '6 sizes · print-ready', category: '3D models', age: 12 },
  { slug: 'poster-templates', genre: 'Social media', sales: 17, trend: 4, kind: 'file', title: 'Poster Template Bundle', handle: 'studiogrid', price: 0.001, model: 'buy', size: 2.1e8, mime: 'image/vnd.adobe.photoshop' , contents: '8 layered posters', category: 'Templates', age: 3 },
  { slug: 'valuation-worksheet', genre: 'Finance', sales: 29, trend: 6, kind: 'file', title: 'Business Valuation Worksheet', handle: 'ledgerlessons', price: 0, model: 'free', size: 2.0e6, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' , contents: '5 sheets · formulas', category: 'Spreadsheets', age: 1 },
  { slug: 'night-swim', genre: 'Ambient', sales: 19, trend: 7, kind: 'audio', title: 'Night Swim', handle: 'lowtideaudio', price: 0.0003, model: 'buy', durationSec: 258, size: 1.0e7, mime: 'audio/mpeg', category: 'Music', age: 3 },
  { slug: 'reef-ambience', genre: 'Ambience', sales: 10, trend: 2, kind: 'audio', title: 'Reef Ambience: Underwater Library', handle: 'lowtideaudio', price: 0.002, model: 'buy', durationSec: 3300, size: 4.1e8, mime: 'audio/wav', category: 'Sound effects', age: 6 },
  { slug: 'permanent-ink-audio', genre: 'Fiction', sales: 7, trend: 1, kind: 'audio', title: 'Permanent Ink (Audiobook)', handle: 'j.rennick', price: 0.0025, model: 'buy', durationSec: 33120, size: 4.6e8, mime: 'audio/mpeg', category: 'Audiobooks', age: 18 },
  { slug: 'reef-stories', genre: 'Society', sales: 16, trend: 3, kind: 'audio', title: 'Reef Stories, Episode 12', handle: 'saltwaterfilms', price: 0, model: 'free', durationSec: 2460, size: 3.9e7, mime: 'audio/mpeg', category: 'Podcasts', age: 4 },
  { slug: 'shoot-list-planner', genre: 'Desktop apps', sales: 12, trend: 4, kind: 'file', title: 'Shoot List Planner', handle: 'saltwaterfilms', price: 0.004, model: 'buy', size: 4.8e7, mime: 'application/zip', category: 'Software', age: 5, description: 'Plan shoots, gear and locations, with offline maps and call sheets.', platforms: ['Windows', 'macOS'], version: '2.4.1' },
  { slug: 'batch-watermarker', genre: 'Plugins', sales: 20, trend: 5, kind: 'file', title: 'Batch Watermarker', handle: 'benchlight', price: 0.0015, model: 'buy', size: 2.2e7, mime: 'application/zip', category: 'Software', age: 9, description: 'Watermark and resize hundreds of photos at once, right in the browser.', platforms: ['Web', 'macOS'], version: '1.9.0' },
  { slug: 'invoice-cli', genre: 'Developer tools', sales: 35, trend: 9, kind: 'file', title: 'Invoice CLI', handle: 'ledgerlessons', price: 0, model: 'free', size: 6.0e6, mime: 'application/zip', category: 'Software', age: 2, description: 'Turn a CSV of jobs into tidy PDF invoices from the command line.', platforms: ['Linux', 'macOS', 'Windows'], version: '0.8.3' },
  { slug: 'reef-colour-luts', genre: 'Plugins', sales: 9, trend: 2, kind: 'file', title: 'Reef Colour LUTs', handle: 'saltwaterfilms', price: 0.002, model: 'buy', size: 3.1e7, mime: 'application/zip', category: 'Software', age: 12, description: 'Colour-grading LUTs and a plugin for underwater footage.', platforms: ['Plugin', 'macOS', 'Windows'], version: '3.0.0' }  ,
  // More samples so every section and category home page has shelves to show.
  { slug: 'coral-spawning', kind: 'video', title: 'The Night the Reef Spawns', handle: 'saltwaterfilms', price: 0.002, model: 'ppv', durationSec: 1980, size: 2.4e9, mime: 'video/mp4', category: 'Documentary', genre: 'Science', sales: 17, trend: 6, age: 9 },
  { slug: 'gold-rush-history', kind: 'video', title: 'Gold Fever: Queensland 1867', handle: 'pastframes', price: 0.0012, model: 'ppv', durationSec: 2890, size: 3.0e9, mime: 'video/mp4', category: 'Documentary', genre: 'History', sales: 8, trend: 2, age: 20 },
  { slug: 'surf-season', kind: 'video', title: 'Cyclone Swell: A Surf Season', handle: 'redearthskies', price: 0, model: 'free', durationSec: 1320, size: 1.6e9, mime: 'video/mp4', category: 'Documentary', genre: 'Sport', trend: 3, age: 2 },
  { slug: 'bsv-wallet-basics', kind: 'video', title: 'BRC-100 Wallets for Beginners', handle: 'satoshischool', price: 0.00003, model: 'metered', durationSec: 1500, size: 9.0e8, mime: 'video/mp4', category: 'Education', genre: 'Bitcoin & BSV', sales: 25, trend: 8, age: 5 },
  { slug: 'japanese-basics', kind: 'video', title: 'Japanese for Travellers: Week One', handle: 'linguaclips', price: 0.0006, model: 'buy', durationSec: 2400, size: 1.4e9, mime: 'video/mp4', category: 'Education', genre: 'Languages', sales: 6, trend: 1, age: 33 },
  { slug: 'logo-design-flow', kind: 'video', title: 'Logo Design From Brief to Brand Kit', handle: 'studiogrid', price: 0.0015, model: 'buy', durationSec: 3120, size: 2.2e9, mime: 'video/mp4', category: 'Tutorials', genre: 'Design', sales: 21, trend: 5, age: 6 },
  { slug: 'sourdough', kind: 'video', title: 'Sourdough in a Small Kitchen', handle: 'eatthecity', price: 0, model: 'free', durationSec: 940, size: 6.1e8, mime: 'video/mp4', category: 'Tutorials', genre: 'Cooking', trend: 4, age: 1 },
  { slug: 'mixing-vocals', kind: 'video', title: 'Mixing Vocals That Sit in the Track', handle: 'lowtideaudio', price: 0.00004, model: 'metered', durationSec: 2210, size: 1.3e9, mime: 'video/mp4', category: 'Tutorials', genre: 'Music production', sales: 14, trend: 6, age: 10 },
  { slug: 'harbour-lights', kind: 'video', title: 'Harbour Lights (Official Video)', handle: 'lowtideaudio', price: 0, model: 'free', durationSec: 245, size: 3.2e8, mime: 'video/mp4', category: 'Music videos', genre: 'Official videos', trend: 5, age: 4 },
  { slug: 'kyoto-48', kind: 'video', title: '48 Hours in Kyoto', handle: 'wanderframes', price: 0.0009, model: 'ppv', durationSec: 1710, size: 1.9e9, mime: 'video/mp4', category: 'Travel', genre: 'Asia', sales: 12, trend: 3, age: 8 },
  { slug: 'paper-boats', kind: 'video', title: 'Paper Boats (Short Film)', handle: 'smallscreen', price: 0.0005, model: 'buy', durationSec: 1080, size: 1.2e9, mime: 'video/mp4', category: 'Film & animation', genre: 'Short films', sales: 10, trend: 4, age: 15 },
  { slug: 'pixel-fox', kind: 'video', title: 'Pixel Fox, Episode 1', handle: 'smallscreen', price: 0, model: 'free', durationSec: 660, size: 5.0e8, mime: 'video/mp4', category: 'Film & animation', genre: 'Animation', trend: 6, age: 3 },
  { slug: 'storm-timelapse', kind: 'video', title: 'Supercell Timelapse, Western Downs', handle: 'redearthskies', price: 0.003, model: 'buy', durationSec: 420, size: 4.4e9, mime: 'video/mp4', category: 'Drone & timelapse', genre: 'Timelapse', sales: 7, trend: 2, age: 11 },

  { slug: 'neon-harbour', kind: 'audio', title: 'Neon Harbour (LP)', handle: 'lowtideaudio', price: 0.003, model: 'buy', durationSec: 2580, size: 9.5e7, mime: 'audio/mpeg', category: 'Music', genre: 'Electronic', sales: 29, trend: 9, age: 6 },
  { slug: 'basement-cyphers', kind: 'audio', title: 'Basement Cyphers Vol. 2', handle: 'rhymeledger', price: 0.0008, model: 'buy', durationSec: 2100, size: 7.8e7, mime: 'audio/mpeg', category: 'Music', genre: 'Hip-hop', sales: 18, trend: 6, age: 9 },
  { slug: 'blue-hour-trio', kind: 'audio', title: 'Blue Hour Trio: Live at the Tivoli', handle: 'tivolisessions', price: 0.0015, model: 'buy', durationSec: 3300, size: 5.2e8, mime: 'audio/wav', category: 'Music', genre: 'Jazz', sales: 11, trend: 3, age: 20 },
  { slug: 'garage-anthems', kind: 'audio', title: 'Garage Anthems', handle: 'fuzzbox', price: 0.0006, model: 'buy', durationSec: 1980, size: 7.0e7, mime: 'audio/mpeg', category: 'Music', genre: 'Rock', sales: 9, trend: 4, age: 2 },
  { slug: 'nocturnes-piano', kind: 'audio', title: 'Nocturnes for Solo Piano', handle: 'ivoryroom', price: 0.0012, model: 'buy', durationSec: 2760, size: 4.6e8, mime: 'audio/wav', category: 'Music', genre: 'Classical', sales: 13, trend: 2, age: 27 },
  { slug: 'study-loops', kind: 'audio', title: 'Rainy Window Study Session', handle: 'benchlight', price: 0.00002, model: 'metered', durationSec: 3600, size: 1.3e8, mime: 'audio/mpeg', category: 'Music', genre: 'Lo-fi', sales: 24, trend: 8, age: 4 },
  { slug: 'founder-files', kind: 'audio', title: 'Founder Files: Bootstrapping to $1M', handle: 'chaintalk', price: 0, model: 'free', durationSec: 2940, size: 4.7e7, mime: 'audio/mpeg', category: 'Podcasts', genre: 'Business', trend: 7, age: 1 },
  { slug: 'cold-case-qld', kind: 'audio', title: 'Cold Case Queensland, Ep. 7', handle: 'casefiles', price: 0.0001, model: 'buy', durationSec: 3120, size: 5.0e7, mime: 'audio/mpeg', category: 'Podcasts', genre: 'True crime', sales: 16, trend: 5, age: 3 },
  { slug: 'dragon-tide-audio', kind: 'audio', title: 'The Dragon Tide (Audiobook)', handle: 'storyhouse', price: 0.002, model: 'buy', durationSec: 41200, size: 5.9e8, mime: 'audio/mpeg', category: 'Audiobooks', genre: 'Fiction', sales: 8, trend: 2, age: 25 },
  { slug: 'breakbeat-drums', kind: 'audio', title: 'Breakbeat Drum Kit: 400 Hits', handle: 'fuzzbox', price: 0.001, model: 'buy', durationSec: 900, size: 3.1e8, mime: 'audio/wav', category: 'Sample packs', genre: 'Drums', sales: 20, trend: 6, age: 7 },
  { slug: 'analog-synth-pads', kind: 'audio', title: 'Analog Synth Pads', handle: 'lowtideaudio', price: 0.0012, model: 'buy', durationSec: 1500, size: 4.2e8, mime: 'audio/wav', category: 'Sample packs', genre: 'Synths', sales: 12, trend: 3, age: 13 },
  { slug: 'ocean-swell', kind: 'audio', title: 'Ocean Swell at Dawn', handle: 'wildarchive', price: 0, model: 'free', durationSec: 1800, size: 3.0e8, mime: 'audio/wav', category: 'Field recordings', genre: 'Ocean', trend: 2, age: 5 },
  { slug: 'ui-click-kit', kind: 'audio', title: 'UI Click & Notify Kit', handle: 'studiogrid', price: 0.0004, model: 'buy', durationSec: 120, size: 2.0e7, mime: 'audio/wav', category: 'Sound effects', genre: 'UI sounds', sales: 15, trend: 4, age: 10 },

  { slug: 'last-ledger', kind: 'ebook', title: 'The Last Ledger', handle: 'k.morrow', price: 0.002, model: 'buy', pages: 344, size: 3.6e6, mime: 'application/epub+zip', category: 'Fiction', genre: 'Sci-fi', sales: 22, trend: 7, age: 8 },
  { slug: 'salt-and-iron', kind: 'ebook', title: 'Salt and Iron', handle: 'e.vance', price: 0.0018, model: 'buy', pages: 412, size: 4.1e6, mime: 'application/epub+zip', category: 'Fiction', genre: 'Fantasy', sales: 17, trend: 5, age: 14 },
  { slug: 'dead-reckoning', kind: 'ebook', title: 'Dead Reckoning', handle: 'p.shaw', price: 0.0003, model: 'chapter', pages: 288, size: 2.9e6, mime: 'application/epub+zip', category: 'Fiction', genre: 'Crime & thriller', sales: 26, trend: 8, age: 3 },
  { slug: 'deep-time', kind: 'ebook', title: 'Deep Time: A Reef’s Life', handle: 'm.okafor', price: 0.0016, model: 'buy', pages: 236, size: 3.8e7, mime: 'application/pdf', category: 'Non-fiction', genre: 'Science', sales: 9, trend: 2, age: 19 },
  { slug: 'zero-to-launch', kind: 'ebook', title: 'Zero to Launch', handle: 'r.ellis', price: 0.0014, model: 'buy', pages: 172, size: 6.0e6, mime: 'application/epub+zip', category: 'Business', genre: 'Startups', sales: 19, trend: 6, age: 7 },
  { slug: 'search-is-changing', kind: 'ebook', title: 'Search Is Changing: Marketing for AI Answers', handle: 'd.reyes', price: 0.0012, model: 'buy', pages: 98, size: 5.0e6, mime: 'application/pdf', category: 'Business', genre: 'Marketing', sales: 23, trend: 9, age: 2 },
  { slug: 'scripts-to-contracts', kind: 'ebook', title: 'From Script to Contract on BSV', handle: 't.ng', price: 0.0025, model: 'buy', pages: 260, size: 1.1e7, mime: 'application/pdf', category: 'Technology', genre: 'Programming', sales: 14, trend: 4, age: 12 },
  { slug: 'practical-ai', kind: 'ebook', title: 'Practical AI for Small Teams', handle: 'n.ortiz', price: 0, model: 'free', pages: 84, size: 4.0e6, mime: 'application/pdf', category: 'Technology', genre: 'AI', trend: 6, age: 1 },
  { slug: 'weeknight-cooking', kind: 'ebook', title: 'Thirty-Minute Weeknights', handle: 'eatthecity', price: 0.0008, model: 'buy', pages: 156, size: 6.2e7, mime: 'application/pdf', category: 'Guides & manuals', genre: 'Cooking', sales: 11, trend: 3, age: 16 },
  { slug: 'reef-runners', kind: 'ebook', title: 'Reef Runners #1', handle: 'inkwell', price: 0.0005, model: 'buy', pages: 48, size: 8.8e7, mime: 'application/pdf', category: 'Comics', genre: 'Graphic novels', sales: 13, trend: 5, age: 6 },

  { slug: 'portfolio-site', kind: 'file', title: 'Portfolio Website Template', handle: 'studiogrid', price: 0.002, model: 'buy', size: 1.8e7, mime: 'application/zip', contents: 'HTML · CSS · 6 pages', category: 'Templates', genre: 'Websites', sales: 18, trend: 5, age: 5 },
  { slug: 'pitch-deck', kind: 'file', title: 'Investor Pitch Deck (24 slides)', handle: 'studiogrid', price: 0.0012, model: 'buy', size: 6.4e7, mime: 'application/zip', contents: 'Keynote · PowerPoint', category: 'Templates', genre: 'Presentations', sales: 14, trend: 4, age: 9 },
  { slug: 'low-poly-reef', kind: 'file', title: 'Low-poly Reef Asset Pack', handle: 'polyocean', price: 0.0025, model: 'buy', size: 1.4e8, mime: 'model/gltf-binary', contents: '64 models · GLB', category: '3D models', genre: 'Game assets', sales: 10, trend: 3, age: 14 },
  { slug: 'cinematic-luts', kind: 'file', title: 'Cinematic Video Presets', handle: 'redearthskies', price: 0.0015, model: 'buy', size: 4.5e7, mime: 'application/zip', contents: '20 LUTs · CUBE', category: 'Presets', genre: 'Video', sales: 12, trend: 4, age: 7 },
  { slug: 'dive-log-app', kind: 'file', title: 'Dive Log for iPhone', handle: 'polyocean', price: 0.001, model: 'buy', size: 3.8e7, mime: 'application/zip', category: 'Software', genre: 'Mobile apps', platforms: ['iOS'], version: '1.2.0', sales: 8, trend: 2, age: 10 },
  { slug: 'tide-runner', kind: 'file', title: 'Tide Runner (Indie Game)', handle: 'smallscreen', price: 0.003, model: 'buy', size: 8.9e8, mime: 'application/zip', category: 'Software', genre: 'Games', platforms: ['Windows', 'macOS', 'Linux'], version: '1.0.4', sales: 21, trend: 7, age: 4 },
  { slug: 'cashflow-forecast', kind: 'file', title: '12-Month Cash Flow Forecast', handle: 'ledgerlessons', price: 0.0006, model: 'buy', size: 1.5e6, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', contents: '3 sheets · charts', category: 'Spreadsheets', genre: 'Planning', sales: 16, trend: 5, age: 6 },
  { slug: 'tidewater-sans', kind: 'file', title: 'Tidewater Sans (Font Family)', handle: 'typeharbour', price: 0.002, model: 'buy', size: 4.2e6, mime: 'font/otf', contents: '8 weights · OTF', category: 'Fonts', genre: 'Sans serif', sales: 11, trend: 3, age: 18 },
  { slug: 'saltbrush-script', kind: 'file', title: 'Saltbrush Script', handle: 'typeharbour', price: 0, model: 'free', size: 1.1e6, mime: 'font/ttf', contents: '1 weight · TTF', category: 'Fonts', genre: 'Script', trend: 4, age: 2 }
]

// SAMPLE_LISTINGS=0 (server only, read when the site starts) leaves the samples out, so tests can see the site
// with nothing but listings shaped like real ones. That is how it looks live, where the overlay is on.
export const sampleListings: Listing[] = (process.env.SAMPLE_LISTINGS === '0' ? [] : seeds).map((s) => ({
  id: s.slug,
  kind: s.kind,
  creatorKey: `sample-${s.handle}`,
  creatorHandle: s.handle,
  meta: { title: s.title, description: s.description, tags: s.tags, mime: s.mime, size: s.size, durationSec: s.durationSec, pages: s.pages, category: s.category, genre: s.genre, contents: s.contents, platforms: s.platforms, version: s.version },
  sales: s.sales,
  trend: s.trend,
  createdAt: new Date(Date.now() - s.age * 86_400_000).toISOString(),
  storage: s.model === 'metered' ? { mode: 'segments', segments: [] } : s.size > 1e7 && s.kind !== 'ebook' ? { mode: 'uhrp', url: '' } : { mode: 'outputs', chunks: [] },
  sha256: '',
  access: {
    model: s.model ?? (s.price === 0 ? 'free' : 'buy'),
    priceSats: bsvToSats(s.price),
    rentSeconds: s.model === 'ppv' ? 30 * 24 * 3600 : undefined,
    metered: s.model === 'metered' && s.durationSec != null ? meteredTerms(s.durationSec) : undefined,
    resale: (s.model ?? 'buy') === 'buy' && s.price > 0 ? { allowed: true, royaltyBps: 1000 } : undefined,
    payees: [],
    preview: s.kind === 'ebook' ? { pages: 12 } : s.kind === 'video' ? { seconds: 120 } : undefined
  },
  encrypted: s.price > 0
}))
