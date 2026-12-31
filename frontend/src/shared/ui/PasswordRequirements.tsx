export interface PasswordRequirementItem {
  id: string
  label: string
  met: boolean
}

interface PasswordRequirementsProps {
  id: string
  requirements: PasswordRequirementItem[]
  className?: string
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      data-testid="password-requirement-check"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="mt-0.5 h-3.5 w-3.5 shrink-0"
    >
      <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PendingIcon() {
  return (
    <svg
      aria-hidden="true"
      data-testid="password-requirement-pending"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className="mt-0.5 h-3.5 w-3.5 shrink-0"
    >
      <circle cx="10" cy="10" r="5.5" />
    </svg>
  )
}

export default function PasswordRequirements({
  id,
  requirements,
  className = '',
}: PasswordRequirementsProps) {
  return (
    <ul
      id={id}
      aria-label="Requisitos de contraseña"
      className={`mt-2 space-y-1 text-xs ${className}`.trim()}
    >
      {requirements.map((requirement) => (
        <li
          key={requirement.id}
          data-requirement={requirement.id}
          data-met={requirement.met ? 'true' : 'false'}
          className={`flex items-start gap-1.5 ${
            requirement.met ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          {requirement.met ? <CheckIcon /> : <PendingIcon />}
          <span>{requirement.label}</span>
          <span className="sr-only">{requirement.met ? 'Cumplido' : 'Pendiente'}</span>
        </li>
      ))}
    </ul>
  )
}
