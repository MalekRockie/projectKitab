const MESSAGES: Record<string, string> = {
    followers: 'Only people the author follows can comment on this post',
    verified: 'Only verified users can comment on this post',
    mutuals: 'Only mutuals of the author can comment on this post',
    nobody: 'Comments are turned off for this post',
};

export const getCommentRestrictionMessage = (permission?: string | null) =>
    (permission && MESSAGES[permission]) || 'You can\'t comment on this post';
