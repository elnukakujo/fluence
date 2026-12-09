/** Shown at once while a page's server data loads (Home, Study, Library, a language…): the page's own shape, so nothing jumps when it arrives. */
export default function Loading() {
	return (
		<main className="flex flex-col gap-6" aria-busy="true" aria-live="polite">
			<div className="flex flex-col gap-2"><div className="skeleton h-9 w-2/3 max-w-sm" /><div className="skeleton h-4 w-1/2 max-w-xs" /></div>
			<div className="dash-grid">
				<div className="flex flex-col gap-4">
					<div className="skeleton h-24" /><div className="skeleton h-24" /><div className="skeleton h-24" />
				</div>
				<div className="skeleton hidden h-56 lg:block" />
			</div>
		</main>
	);
}
