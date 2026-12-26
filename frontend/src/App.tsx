import logoPagOs from './assets/logo-pagos.png'
import { useHealth } from './features/health/useHealth'

const upcoming = [
  { stage: 'Etapa 2', title: 'Cuentas y perfil', detail: 'Regístrate, inicia sesión y personaliza tu moneda y zona horaria.' },
  { stage: 'Etapa 3', title: 'Ingresos y dashboard', detail: 'Registra tus cobros diarios y mira tu mes en un vistazo.' },
  { stage: 'Etapa 4', title: 'Historial y estadísticas', detail: 'Filtra tus ingresos y descubre tus mejores días, semanas y meses.' },
  { stage: 'Etapa 5', title: 'Importación CSV/XLSX', detail: 'Sube tu Excel o CSV, revisa la vista previa y confirma.' },
  { stage: 'Etapas 6 y 7', title: 'PAGOs AI', detail: 'Pregunta por tus números y crea ingresos con confirmación.' },
]

function App() {
  const health = useHealth()

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <img src={logoPagOs} alt="PagOs" className="h-11 w-auto" />
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            v0.1.0 · Etapa 1
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
            Tus ingresos, claros
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Bienvenido a PagOs
          </h1>
          <p className="mt-4 max-w-2xl text-slate-600">
            El espacio para trabajadores independientes y pequeños emprendedores que cobran
            día a día: registra tus ingresos, entiende tus números y consúltalos con un agente
            de IA.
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

        <section className="mt-10">
          <h2 className="text-lg font-semibold">Lo que viene en las próximas etapas</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {upcoming.map((item) => (
              <li
                key={item.stage}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  {item.stage}
                </span>
                <h3 className="mt-1 font-semibold">{item.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{item.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-6 py-4 text-sm text-slate-500">
          <span>PagOs · Licencia MIT</span>
          <a
            className="font-medium text-emerald-700 hover:underline"
            href="https://github.com/Juancit015/PagOs"
            target="_blank"
            rel="noreferrer"
          >
            github.com/Juancit015/PagOs
          </a>
        </div>
      </footer>
    </div>
  )
}

export default App
