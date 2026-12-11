export function getAuthorDisplayName(content, fallback = '') {
    const author = content?.user ?? content?.author;
    const displayName = author?.display_name !== undefined ? author.display_name : content?.display_name;
    if (typeof displayName === 'string' && displayName.trim()) {
        return displayName;
    }
    return author?.username || content?.username || author?.handle || fallback;
}
