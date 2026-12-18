import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SectionPage } from '@/components/SectionPage'
import { categoryBySlug, sectionBySlug } from '@/lib/sections'
import { SITE } from '@/lib/brand'

type Props = { params: Promise<{ section: string, category: string }>, searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata ({ params }: Props): Promise<Metadata> {
  const p = await params
  const s = sectionBySlug(p.section)
  const c = s != null ? categoryBySlug(s.kind, p.category) : undefined
  return s == null || c == null ? {} : { title: `${c} · ${s.label}`, description: `${c} on ${SITE}, paid to the creator in BSV.`, alternates: { canonical: `/${p.section}/${p.category}` } }
}

/** /music/podcasts and the like: one category's home page inside its section. */
export default async function CategoryRoute ({ params, searchParams }: Props) {
  const p = await params
  const section = sectionBySlug(p.section)
  const category = section != null ? categoryBySlug(section.kind, p.category) : undefined
  if (section == null || category == null) notFound()
  return <SectionPage section={section} category={category} searchParams={await searchParams} />
}
