// Sources and Tags moved under Library (nav redesign). API paths (/api/sources, /api/tags) are unchanged.
export const legacyRedirects = ["sources", "tags"].flatMap((k) => [
	{ source: `/${k}`, destination: `/library/${k}`, permanent: true },
	{ source: `/${k}/:path*`, destination: `/library/${k}/:path*`, permanent: true },
]);
