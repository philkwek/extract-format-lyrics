import { useEffect, useRef, type RefObject } from 'react'

/** False once the page is gone, so slow work doesn't navigate away from the next page. */
export function useMountedRef(): RefObject<boolean> {
  const ref = useRef(true)
  useEffect(() => {
    ref.current = true
    return () => {
      ref.current = false
    }
  }, [])
  return ref
}
