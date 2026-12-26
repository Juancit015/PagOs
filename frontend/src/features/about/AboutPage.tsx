import { APP_VERSION } from '../../shared/version'

export default function AboutPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Acerca de PagOs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Versión {APP_VERSION} · Licencia MIT · Código abierto
        </p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Qué es PagOs</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          PagOs es un sistema web para trabajadores independientes y pequeños emprendedores
          que cobran día a día. Te ayuda a registrar tus ingresos, ver tu mes con claridad y
          consultar tus números con un agente de inteligencia artificial.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Es software libre bajo licencia MIT: puedes usarlo, estudiarlo, modificarlo y
          compartirlo. Puedes ver el código y reportar problemas en el repositorio de GitHub.
        </p>
        <a
          className="mt-4 inline-flex text-sm font-semibold text-emerald-700 hover:underline"
          href="https://github.com/Juancit015/PagOs"
          target="_blank"
          rel="noreferrer"
        >
          github.com/Juancit015/PagOs
        </a>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Tecnología</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          PagOs está construido como una aplicación web con React, TypeScript y Vite en el
          frontend; FastAPI y SQLAlchemy en el backend; y PostgreSQL como base de datos.
          Todo se ejecuta localmente con Docker Compose.
        </p>
      </section>

      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <h2 className="text-lg font-semibold text-amber-900">Sobre la inteligencia artificial</h2>
        <p className="mt-2 text-sm leading-relaxed text-amber-900">
          Las respuestas que genere el agente de IA (PAGOs AI) pueden contener errores y no
          constituyen asesoría financiera, contable ni tributaria. Verifica siempre la
          información antes de tomar decisiones.
        </p>
      </section>
    </div>
  )
}
