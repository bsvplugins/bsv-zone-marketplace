import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SitePageView } from '@/components/SitePageView'
import { brand } from '@/lib/brand'
import { STANDARD_PAGES } from '@/lib/site-pages'
import { siteData } from '@/lib/site-store'

export const dynamic = 'force-dynamic'

export async function generateMetadata ({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const page = brand.operator ? (await siteData()).pages.find((p) => p.slug === slug) : undefined
  return { title: page?.title ?? 'Page' }
}

/** Any other page an independent marketplace wrote in its site admin (spec §13.22). */
export default async function OperatorPage ({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!brand.operator || STANDARD_PAGES.some((p) => p.slug === slug)) notFound()
  if ((await siteData()).pages.find((p) => p.slug === slug) == null) notFound()
  return <SitePageView slug={slug} />
}
