// Shown instantly while the dashboard loads on the server
export default function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-8 rounded-full border-2 border-gray-200 border-t-pink-500 animate-spin" />
    </div>
  );
}
