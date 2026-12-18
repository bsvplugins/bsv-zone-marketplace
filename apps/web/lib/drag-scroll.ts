/**
 * Lets a mouse drag a horizontal scroller sideways, like a finger swipe.
 * Touch and trackpads already scroll natively, so only mouse pointers are
 * handled. A drag of more than 6 px swallows the click that follows it, so
 * letting go over a card does not open it. Returns a cleanup function.
 */
export function dragScroll (row: HTMLElement): () => void {
  let id: number | null = null
  let startX = 0
  let startLeft = 0
  let moved = false

  const down = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    id = e.pointerId; startX = e.clientX; startLeft = row.scrollLeft; moved = false
  }
  const move = (e: PointerEvent): void => {
    if (id !== e.pointerId) return
    const dx = e.clientX - startX
    if (!moved && Math.abs(dx) < 6) return
    if (!moved) {
      moved = true
      row.setPointerCapture(e.pointerId)
      row.dataset.dragging = 'true'
    }
    row.scrollLeft = startLeft - dx
  }
  const up = (e: PointerEvent): void => {
    if (id !== e.pointerId) return
    id = null
    if (row.hasPointerCapture(e.pointerId)) row.releasePointerCapture(e.pointerId)
    delete row.dataset.dragging
  }
  const click = (e: MouseEvent): void => {
    if (!moved) return
    moved = false
    e.preventDefault(); e.stopPropagation()
  }
  const noDrag = (e: DragEvent): void => { e.preventDefault() }

  row.addEventListener('pointerdown', down)
  row.addEventListener('pointermove', move)
  row.addEventListener('pointerup', up)
  row.addEventListener('pointercancel', up)
  row.addEventListener('click', click, true)
  row.addEventListener('dragstart', noDrag)
  return () => {
    row.removeEventListener('pointerdown', down)
    row.removeEventListener('pointermove', move)
    row.removeEventListener('pointerup', up)
    row.removeEventListener('pointercancel', up)
    row.removeEventListener('click', click, true)
    row.removeEventListener('dragstart', noDrag)
  }
}
