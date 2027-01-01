export default function IncubatorLoading() {
  return (
    <div className="min-h-screen bg-[#f8fafc] flex">
      <div className="hidden md:block w-64 bg-white border-r border-slate-200 animate-pulse" />
      <div className="flex-1 flex flex-col min-w-0">
        <div className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <div className="h-5 w-40 rounded bg-slate-200 animate-pulse" />
          <div className="h-8 w-8 rounded-full bg-slate-200 animate-pulse" />
        </div>
        <main className="p-6 space-y-6">
          <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        </main>
      </div>
    </div>
  );
}
