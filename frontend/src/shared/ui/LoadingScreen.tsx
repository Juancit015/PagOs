export function LoadingScreen({ label = 'Cargando…' }: { label?: string }) {
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center gap-3 px-6 text-sm text-slate-600"
    >
      <span
        aria-hidden="true"
        className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent"
      />
      <span>{label}</span>
    </div>
  )
}
