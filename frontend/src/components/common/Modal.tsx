import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { button, panel } from '@/utils/styles'

export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-labelledby="dialog-title"
      className={`${panel} m-auto w-[min(92vw,500px)] p-6 backdrop:bg-slate-900/50`}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="dialog-title" className="text-lg font-bold">
          {title}
        </h2>
        <button className={button} onClick={close} aria-label="Close dialog">
          <X size={16} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

