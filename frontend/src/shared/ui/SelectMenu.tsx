import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

import { inputBaseClass } from './styles'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface SelectMenuProps {
  id?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  onBlur?: () => void
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  placeholder?: string
  className?: string
}

function firstEnabledIndex(options: SelectOption[]): number {
  return options.findIndex((option) => !option.disabled)
}

function lastEnabledIndex(options: SelectOption[]): number {
  for (let index = options.length - 1; index >= 0; index -= 1) {
    if (!options[index]?.disabled) return index
  }
  return -1
}

function nextEnabledIndex(
  options: SelectOption[],
  currentIndex: number,
  step: 1 | -1,
): number {
  const count = options.length
  if (count === 0) return -1
  let index = currentIndex
  for (let attempt = 0; attempt < count; attempt += 1) {
    index = (index + step + count) % count
    if (!options[index]?.disabled) return index
  }
  return currentIndex
}

function ChevronIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4 shrink-0 text-slate-500"
    >
      <path d="M5.5 7.5 10 12l4.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      data-testid="select-menu-check"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="h-4 w-4 shrink-0 text-emerald-700"
    >
      <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function SelectMenu({
  id: idProp,
  value,
  options,
  onChange,
  onBlur,
  disabled = false,
  invalid = false,
  describedBy,
  placeholder = '',
  className = '',
}: SelectMenuProps) {
  const generatedId = useId()
  const id = idProp ?? generatedId
  const listboxId = `${id}-listbox`
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<Array<HTMLLIElement | null>>([])

  const selectedIndex = options.findIndex((option) => option.value === value)
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null

  const optionId = (index: number) => `${id}-option-${index}`

  const openPanel = () => {
    if (disabled || options.length === 0) return
    const selectedEnabled =
      selectedIndex >= 0 && !options[selectedIndex]?.disabled ? selectedIndex : -1
    const initialIndex =
      selectedEnabled >= 0 ? selectedEnabled : firstEnabledIndex(options)
    if (initialIndex < 0) return
    setActiveIndex(initialIndex)
    setOpen(true)
  }

  const closePanel = (restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  const selectOption = (index: number) => {
    const option = options[index]
    if (!option || option.disabled) return
    onChange(option.value)
    setOpen(false)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    optionRefs.current[activeIndex]?.scrollIntoView?.({ block: 'nearest' })
  }, [open, activeIndex])

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return

    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        openPanel()
      }
      return
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActiveIndex((current) => nextEnabledIndex(options, current, 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActiveIndex((current) => nextEnabledIndex(options, current, -1))
        break
      case 'Home':
        event.preventDefault()
        setActiveIndex(firstEnabledIndex(options))
        break
      case 'End':
        event.preventDefault()
        setActiveIndex(lastEnabledIndex(options))
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        selectOption(activeIndex)
        break
      case 'Escape':
        event.preventDefault()
        closePanel(true)
        break
      case 'Tab':
        setOpen(false)
        break
      default:
        break
    }
  }

  return (
    <div ref={rootRef} className={`relative w-full min-w-0 ${className}`.trim()}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        aria-invalid={invalid ? 'true' : 'false'}
        aria-describedby={describedBy}
        disabled={disabled}
        className={`${inputBaseClass} flex min-w-0 items-center justify-between gap-1.5 py-2 pl-3 pr-2.5 text-left ${
          invalid ? 'border-red-400' : ''
        }`}
        onClick={() => {
          if (open) {
            setOpen(false)
          } else {
            openPanel()
          }
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (open) setOpen(false)
          onBlur?.()
        }}
      >
        <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span
          className={`shrink-0 ${
            open ? 'rotate-180 transition-transform' : 'transition-transform'
          }`}
        >
          <ChevronIcon />
        </span>
      </button>

      <ul
        id={listboxId}
        role="listbox"
        hidden={!open}
        className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-x-hidden overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-left shadow-lg"
      >
        {options.map((option, index) => {
          const isSelected = index === selectedIndex
          const isActive = index === activeIndex
          const optionTone = isSelected
            ? 'font-semibold text-emerald-800'
            : option.disabled
              ? 'text-slate-400'
              : 'text-slate-700'
          return (
            <li
              key={`${option.value}-${index}`}
              id={optionId(index)}
              ref={(node) => {
                optionRefs.current[index] = node
              }}
              role="option"
              aria-selected={isSelected}
              aria-disabled={option.disabled ? 'true' : undefined}
              className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition ${optionTone} ${
                option.disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50'
              } ${isActive && !option.disabled ? 'bg-slate-100' : ''}`}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => {
                if (!option.disabled) setActiveIndex(index)
              }}
              onClick={() => selectOption(index)}
            >
              <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                {option.label}
              </span>
              {isSelected && <CheckIcon />}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
