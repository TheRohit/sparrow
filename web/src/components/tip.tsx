import { Button } from '@ui-sdk/react/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

export function Tip({ label, trigger, children }: { label: string; trigger: ReactElement; children: ReactNode }) {
  return (
    <Tooltip type="label" delay={400}>
      <TooltipTrigger render={trigger}>{children}</TooltipTrigger>
      <TooltipContent className="kl-tip" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function IconButton({
  label,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, 'children'> & { label: string; children: ReactNode }) {
  return (
    <Tip label={label} trigger={<Button {...props} />}>
      {children}
    </Tip>
  )
}
