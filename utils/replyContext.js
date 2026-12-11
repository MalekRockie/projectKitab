export function normalizeParentCommentId(id) {
    return id === '' || id == null ? null : id;
}

export function getReplyContextText(comment) {
    const ancestors = comment.ancestors;
    const candidates = Array.isArray(ancestors)
        ? ancestors.filter(ancestor => ancestor?.status === 'available').map(ancestor => ancestor.username)
        : [
            comment.thread_context?.parent_username || comment.parent_comment?.user?.username,
            comment.thread_context?.grandparent_username,
            comment.thread_context?.post_author_username,
        ];
    const usernames = [];
    for (const username of candidates) {
        if (typeof username !== 'string') {continue;}
        const handle = username.trim().replace(/^@+/, '');
        if (handle && !usernames.some(existing => existing.toLowerCase() === handle.toLowerCase())) {
            usernames.push(handle);
        }
    }
    if (usernames.length > 3) {
        return `@${usernames[0]}, @${usernames[1]} and ${usernames.length - 2} more users`;
    }
    return usernames.map(username => `@${username}`).join(', ');
}

export function getUnavailableThreadText(status, type = 'comment') {
    const subject = type === 'post' ? 'post' : 'comment';
    if (status === 'deleted') {return `This ${subject} was deleted.`;}
    if (status === 'available') {return `${type === 'post' ? 'Post' : 'Comment'} content not included.`;}
    return `This ${subject} is unavailable.`;
}
