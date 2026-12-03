import { cn } from '@/lib/utils'

export function SparkMark({ className, live }: { className?: string; live?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn('size-5 fill-ember', live && 'origin-center animate-glow', className)}
    >
      <path d="M12 1c.6 5.6 2.6 8.4 10 11-7.4 2.6-9.4 5.400-10 11-.6-5.600-2.600-8.400-10-11 7.400-2.600 9.400-5.400 10-11Z" />
    </svg>
  )
}

export function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('size-3.5 fill-current', className)}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  )
}
