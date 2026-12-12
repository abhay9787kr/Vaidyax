export function MapLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-full bg-emerald-600" aria-hidden="true" />
        Available Beds (Simulated)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-full bg-amber-600" aria-hidden="true" />
        Low Availability (Simulated)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-full bg-red-600" aria-hidden="true" />
        No Available Beds (Simulated)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-3 rounded-full bg-sky-600" aria-hidden="true" />
        Your Location / City Center
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-1 w-4 rounded bg-teal-700" aria-hidden="true" />
        Estimated Road Route
      </span>
    </div>
  )
}
