'use client'

import { useEffect, useState } from 'react'

/** True while the media query matches. False on the server and the first render. */
export function useMedia (query: string): boolean {
  const [match, setMatch] = useState(false)
  useEffect(() => {
    const m = window.matchMedia(query)
    const on = (): void => setMatch(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return match
}
