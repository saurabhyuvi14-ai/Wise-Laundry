import { useRouteError } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { Button } from '../ui/Button'
import { isStaleBuildError } from '../../utils/staleBuild'

/** Shown instead of a blank error page if a screen fails to open. */
export function RouteError() {
  const error = useRouteError()
  const newVersion = isStaleBuildError(error)
  if (import.meta.env.DEV) console.error(error)

  return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-4">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-white p-8 text-center shadow-soft">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <RefreshCw className="size-5" aria-hidden />
        </span>
        <h1 className="mt-4 text-xl font-extrabold tracking-tight">
          {newVersion ? 'A new version is ready' : 'Something went wrong'}
        </h1>
        <p className="mt-2 text-sm text-navy-500">
          {newVersion ? 'Wise Laundry was just updated. Reload to continue.' : 'Please reload the page. If it keeps happening, try again in a minute.'}
        </p>
        <Button size="lg" className="mt-6 w-full" onClick={() => window.location.reload()}>
          Reload
        </Button>
        <a href="/" className="mt-3 inline-block text-sm font-semibold text-brand-700 hover:underline">Go to home</a>
      </div>
    </div>
  )
}
