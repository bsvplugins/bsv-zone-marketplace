'use client'

import { useCallback } from 'react'
import type { ContentKind } from '@bsvzone/shared'
import { apiAuthed } from './api'
import { useWallet } from './wallet'

/** Admin API shapes (spec §13.11). */
export interface DayPoint { day: string, purchases: number, volumeSats: number, feeSats: number, newMembers: number, newListings: number }
export interface Overview {
  days: number
  totals: { members: number, creators: number, listings: number, liveListings: number, byKind: Record<ContentKind, number>, suspended: number, verified: number, openReports: number, takedowns: number }
  period: { purchases: number, volumeSats: number, feeSats: number, newMembers: number, newListings: number, reports: number }
  previous: { purchases: number, volumeSats: number, feeSats: number, newMembers: number, newListings: number }
  series: DayPoint[]
  topCreators: Array<{ identityKey: string, displayName?: string, handle?: string, earnedSats: number }>
  topListings: Array<{ id: string, title: string, kind?: ContentKind, purchases: number }>
}
export interface MemberRow { identityKey: string, displayName?: string, handle?: string, joinedAt?: string, listings: number, liveListings: number, purchasesOfTheirs: number, earnedSats: number, openReports: number, suspended: boolean, verified: boolean, moderator: boolean }
export interface MemberStatus { identityKey: string, suspended: boolean, suspendReason?: string, suspendNote?: string, suspendedAt?: string, suspendedBy?: string, verified: boolean, verifiedAt?: string, verifiedBy?: string }
export interface AuditEntry { id: string, actorKey: string, actorHandle?: string, action: string, target: string, targetType: 'member' | 'listing' | 'report' | 'takedown' | 'settings', note?: string, at: string }
export interface MemberDetail {
  identityKey: string
  profile?: { displayName: string, handle: string, termsVersion: string, joinedAt: string }
  status: MemberStatus
  moderator: boolean
  platform: boolean
  listings: Array<{ id: string, kind: ContentKind, title: string, createdAt?: string, priceSats: number, model: string, sales: number, takenDown: boolean }>
  earnings: { purchases: number, volumeSats: number, feeSats: number, recent: Array<{ paymentTxid: string, listingId: string, satoshis: number, role: string, at: string }> }
  purchasesMade: number
  reports: Array<{ id: string, listingId: string, reason: string, note: string, status: string, createdAt: string }>
  audit: AuditEntry[]
}

export const AUDIT_LABELS: Record<string, string> = {
  suspend: 'Suspended',
  reinstate: 'Reinstated',
  verify: 'Verified',
  unverify: 'Removed verification',
  'report-dismissed': 'Dismissed report',
  'report-actioned': 'Actioned report',
  takedown: 'Published takedown',
  'takedown-reversed': 'Reversed takedown',
  'promotion-settings': 'Changed promotion settings',
  'verification-settings': 'Changed verification fee',
  'verification-declined': 'Declined verification',
  'onramp-settings': 'Changed card top-up',
  'operator-approved': 'Approved a marketplace',
  'operator-suspended': 'Suspended a marketplace',
  'operator-reset': 'Sent a marketplace back for review'
}

/** Authenticated calls to the admin API; throws with the API's message on failure. */
export function useAdmin (): <T>(path: string, init?: { method?: string, body?: unknown }) => Promise<T> {
  const { authFetch } = useWallet()
  return useCallback(async <T,>(path: string, init: { method?: string, body?: unknown } = {}): Promise<T> => {
    if (authFetch == null) throw new Error('Connect a moderator wallet')
    const r = await apiAuthed<T & { error?: string }>(authFetch, path, init)
    if (r.status >= 400) throw new Error((r.data as { error?: string } | undefined)?.error ?? `Request failed (${r.status})`)
    return r.data
  }, [authFetch])
}
