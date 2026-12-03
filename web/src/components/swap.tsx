import { useEffect, useRef } from 'react'

export function Swap({ children }: { children: string }) {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
  }, [])
  return (
    <span key={children} className="kl-swap" data-enter={mounted.current ? '' : undefined}>
      {children}
    </span>
  )
}

/* A swapping label that always takes the width of its widest option, so nothing beside it moves. */
export function SwapFit({ options, children }: { options: string[]; children: string }) {
  return (
    <span className="kl-fit">
      {options.map((option) => (
        <span key={option} aria-hidden="true">
          {option}
        </span>
      ))}
      <Swap>{children}</Swap>
    </span>
  )
}
