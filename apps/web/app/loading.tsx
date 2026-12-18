/** Loading skeleton (audit phase 2): shown while a server page waits on the API or overlay. */
export default function Loading () {
  return (
    <div className="container" aria-busy="true" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingTop: 28 }}>
      <span className="sr-only">Loading…</span>
      <div className="skeleton" style={{ width: 'min(420px, 70%)', height: 36 }} />
      <div className="skeleton" style={{ width: 'min(260px, 50%)', height: 16 }} />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 18 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="skeleton" style={{ aspectRatio: '16 / 9', borderRadius: 14 }} />
            <div className="skeleton" style={{ width: '80%', height: 16 }} />
            <div className="skeleton" style={{ width: '50%', height: 14 }} />
          </div>
        ))}
      </div>
    </div>
  )
}
