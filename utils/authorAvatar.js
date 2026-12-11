export function getAuthorAvatar(content) {
    return [
        content?.user_avatar,
        content?.avatar_url,
        content?.user?.user_avatar,
        content?.user?.avatar_url,
        content?.user?.avatar,
        content?.author?.avatar_url,
        content?.author?.avatar,
    ].find(value => typeof value === 'string' && value.trim()) || undefined;
}
