export default function LoadingSpinner() {
  return (
    <div className="flex flex-col items-center justify-center py-16">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indeed-blue mb-4"></div>
      <p className="text-gray-500 text-sm">Scraping Indeed... This may take a moment.</p>
      <p className="text-gray-400 text-xs mt-1">Please be patient, we add delays to avoid detection.</p>
    </div>
  );
}
