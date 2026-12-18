import Link from 'next/link'
import type { ReactNode } from 'react'
import { SiteFooterLinks } from '@/components/SitePageView'
import { brand } from '@/lib/brand'

/** Shared layout for the Terms and Privacy pages. */
export function LegalPage ({ title, updated, children }: { title: string, updated: string, children: ReactNode }) {
  return (
    <div className="container">
      <article className="legal">
        <h1>{title}</h1>
        <p className="muted">Last updated {updated}. Questions: <a href="mailto:support@bsv.zone">support@bsv.zone</a></p>
        {children}
        {brand.operator ? <SiteFooterLinks /> : <p className="muted legal-foot"><Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link> · <Link href="/child-safety">Child safety</Link> · <Link href="/legal">Legal contacts</Link> · <Link href="/report">Report</Link> · <Link href="/transparency">Transparency</Link> · <Link href="/operators">Run a marketplace</Link> · <Link href="/support">Support</Link></p>}
      </article>
    </div>
  )
}
