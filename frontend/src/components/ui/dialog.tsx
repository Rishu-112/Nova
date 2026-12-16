import * as DialogPr from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function Dialog({ open, onOpenChange, title, description, children, className, footer }: {
  open: boolean; onOpenChange: (v: boolean) => void; title: ReactNode; description?: ReactNode; children?: ReactNode; className?: string; footer?: ReactNode
}) {
  return (
    <DialogPr.Root open={open} onOpenChange={onOpenChange}>
      <DialogPr.Portal>
        <DialogPr.Overlay className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-sm data-[state=open]:animate-[fade-in_.2s_ease]" />
        <DialogPr.Content className={cn('fixed left-1/2 top-1/2 z-[90] max-h-[88vh] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-card p-6 shadow-2xl focus:outline-none', className)}>
          <div className="mb-4 pr-8">
            <DialogPr.Title className="text-lg font-semibold">{title}</DialogPr.Title>
            {description && <DialogPr.Description className="mt-1 text-sm text-fg-2">{description}</DialogPr.Description>}
          </div>
          {children}
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-2">{footer}</div>}
          <DialogPr.Close className="absolute right-4 top-4 rounded-lg p-1.5 text-fg-3 transition hover:bg-card-2 hover:text-fg" aria-label="Close">
            <X className="size-4" />
          </DialogPr.Close>
        </DialogPr.Content>
      </DialogPr.Portal>
    </DialogPr.Root>
  )
}
