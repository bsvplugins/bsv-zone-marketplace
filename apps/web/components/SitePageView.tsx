import Link from 'next/link'
import { connection } from 'next/server'
import { brand } from '@/lib/brand'
import { renderMarkdown } from '@/lib/markdown'
import { STANDARD_PAGES, pagePath } from '@/lib/site-pages'
import { siteData } from '@/lib/site-store'

/** Footer links on an independent marketplace: its own pages, then the shared BSV Zone ones that still apply to the catalogue. */
export async function SiteFooterLinks () {
  await connection()
  const pages = (await siteData()).pages.filter((p) => p.footer)
  return (
    <p className="muted legal-foot">
      {pages.map((p) => <span key={p.slug}><Link href={pagePath(p.slug)}>{p.title}</Link> · </span>)}
      <Link href="/report">Report</Link> · <a href="https://bsv.zone/terms" rel="noopener">BSV Zone catalogue terms</a> · <Link href="/child-safety">Child safety</Link> · <a href={brand.sourceUrl} rel="noopener">Source code</a>
    </p>
  )
}

/**
 * One of an independent marketplace's own pages, as its admin wrote it (spec §13.22).
 * A standard page they have not written yet says so, rather than showing BSV Zone's.
 */
export async function SitePageView ({ slug }: { slug: string }) {
  const page = (await siteData()).pages.find((p) => p.slug === slug)
  const standard = STANDARD_PAGES.find((p) => p.slug === slug)
  return (
    <div className="container">
      <article className="legal">
        <h1>{page?.title ?? standard?.title ?? 'Page not found'}</h1>
        {page != null
          ? (
            <>
              <p className="muted">Last updated {page.updatedAt.slice(0, 10)}. Questions: <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a></p>
              <div dangerouslySetInnerHTML={{ __html: renderMarkdown(page.body) }} />
            </>
            )
          : <p>{brand.name} has not published this page yet. Contact <a href={`mailto:${brand.supportEmail}`}>{brand.supportEmail}</a>.</p>}
        <SiteFooterLinks />
      </article>
    </div>
  )
}
