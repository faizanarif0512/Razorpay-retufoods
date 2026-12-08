// Shown instantly while an account page loads on the server
export default function Loading() {
  return (
    <div className="bg-retu-warm-white/40 min-h-[85vh] py-12" aria-busy="true" aria-label="Loading">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
        <div className="h-3 w-32 bg-retu-border rounded mb-3" />
        <div className="h-8 w-72 bg-retu-border rounded mb-10" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-36 bg-white border border-retu-border rounded-2xl" />
          ))}
        </div>
        <div className="h-48 mt-6 bg-white border border-retu-border rounded-2xl" />
      </div>
    </div>
  );
}
