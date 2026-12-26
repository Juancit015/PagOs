import { Link } from 'react-router-dom'

import logoPagOs from '../assets/logo-pagos.png'
import { useHealth } from '../features/health/useHealth'
import { useAuth } from '../features/auth/useAuth'
import { APP_VERSION } from '../shared/version'

const upcoming = [
  {
    stage: 'Etapa 3',
    title: 'Ingresos y dashboard',
    detail: 'Registra tus cobros diarios y mira tu mes en un vistazo.',
  },
  {
    stage: 'Etapa 4',
    title: 'Historial y estadísticas',
    detail: 'Filtra tus ingresos y descubre tus mejores días, semanas y meses.',
  },
  {
    stage: 'Etapa 5',
    title: 'Importación CSV/XLSX',
    detail: 'Sube tu Excel o CSV, revisa la vista previa y confirma.',
  },
  {
    stage: 'Etapas 6 y 7',
    title: 'PAGOs AI',
    detail: 'Pregunta por tus números y crea ingresos con confirmación.',
  },
]

export default function HomePage() {
  const { user } = useAuth()
  const health = useHealth()
  const profile = user?.profile

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Tus ingresos, claros
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Hola, {profile?.display_name ?? 'bienvenido'}
        </h1>
        <p className="mt-4 max-w-2xl text-slate-600">
          Este es tu espacio para registrar tus ingresos día a día, entender tus números y
          consultarlos con un agente de IA. Ya puedes personalizar tu perfil y tu foto.
        </p>

        <div
          role="status"
          aria-live="polite"
          className="mt-6 inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm"
        >
          {health.status === 'loading' && (
            <span className="text-slate-600">Comprobando conexión con la API…</span>
          )}
          {health.status === 'ok' && (
            <>
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500"
              />
              <span className="font-medium text-emerald-700">
                API conectada · Base de datos operativa
              </span>
              <span className="text-slate-500">(versión {health.data.version})</span>
            </>
          )}
          {health.status === 'error' && (
            <>
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full bg-red-500"
              />
              <span className="font-medium text-red-700">API no disponible</span>
              <span className="text-slate-600">{health.message}</span>
            </>
          )}
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Tu cuenta
          </h2>
          <p className="mt-2 font-semibold text-slate-900">{user?.email}</p>
          <p className="mt-1 text-sm text-slate-600">
            {user?.is_admin ? 'Administrador de esta instancia' : 'Usuario'}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Moneda y zona horaria
          </h2>
          <p className="mt-2 font-semibold text-slate-900">
            {profile?.currency_code} · {profile?.timezone}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {profile?.locale === 'es' ? 'Idioma: Español' : `Idioma: ${profile?.locale}`}
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
            Tu oficio
          </h2>
          <p className="mt-2 font-semibold text-slate-900">
            {profile?.occupation === 'Otro' && profile.occupation_custom
              ? profile.occupation_custom
              : profile?.occupation}
          </p>
          <Link
            to="/profile"
            className="mt-3 inline-block text-sm font-semibold text-emerald-700 hover:underline"
          >
            Editar mi perfil
          </Link>
        </article>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-slate-900">Lo que viene en las próximas etapas</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {upcoming.map((item) => (
            <li
              key={item.stage}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                {item.stage}
              </span>
              <h3 className="mt-1 font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{item.detail}</p>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <img src={logoPagOs} alt="" aria-hidden="true" className="h-6 w-auto" />
          <span>PagOs v{APP_VERSION}</span>
        </div>
      </div>
    </div>
  )
}
