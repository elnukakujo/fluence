/** "A very long lesson title" -> "A very lo…esson title": both ends stay readable, the full text belongs in `title`. */
export function middleEllipsis(text: string, max = 28): string {
	const chars = [...text];
	if (chars.length <= max) return text;
	const keep = max - 1, head = Math.ceil(keep / 2);
	return chars.slice(0, head).join("") + "…" + chars.slice(chars.length - (keep - head)).join("");
}
