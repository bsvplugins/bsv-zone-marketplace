import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SectionPage } from '@/components/SectionPage'
import { sectionBySlug } from '@/lib/sections'

type Props = { params: Promise<{ section: string }>, searchParams: Promise<Record<string, string | string[] | undefined>> }

export async function generateMetadata ({ params }: Props): Promise<Metadata> {
  const s = sectionBySlug((await params).section)
  return s == null ? {} : { title: s.label, description: s.tagline, alternates: { canonical: `/${s.slug}` } }
}

/** /videos, /music, /ebooks, /files: the home page of one content type. */
export default async function SectionRoute ({ params, searchParams }: Props) {
  const section = sectionBySlug((await params).section)
  if (section == null) notFound()
  return <SectionPage section={section} searchParams={await searchParams} />
}
