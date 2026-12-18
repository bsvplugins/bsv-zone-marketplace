'use client'

import { Icon } from './Icon'

/** Phones: a search field under the large title that opens full-screen search. */
export function PhoneSearchPill () {
  return (
    <button type="button" className="search-pill" onClick={() => window.dispatchEvent(new Event('bsvzone:palette'))}>
      <Icon name="search" size={18} />Videos, music, ebooks, creators
    </button>
  )
}
