import { useEffect, useState } from 'react'

/** While pinch-zoomed, a sideways drag has to pan the page instead of changing song. */
export function usePinchZoomed(): boolean {
  const [zoomed, setZoomed] = useState(false)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => setZoomed(viewport.scale > 1.01)
    update()
    viewport.addEventListener('resize', update)
    return () => viewport.removeEventListener('resize', update)
  }, [])
  return zoomed
}
