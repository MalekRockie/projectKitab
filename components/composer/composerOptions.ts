import { CommentPermission, PostVisibility } from '../../services/api/feed/post/createPost';

export type ComposerOption<T extends string> = { value: T; label: string; description: string; icon: string };

export const VISIBILITY_OPTIONS: ComposerOption<PostVisibility>[] = [
    { value: 'public', label: 'Everyone', description: 'Anyone can see this post', icon: 'public' },
    { value: 'followers', label: 'Followers', description: 'Only people who follow you', icon: 'people' },
    { value: 'private', label: 'Only me', description: 'Visible only to you', icon: 'lock' },
];

export const COMMENT_OPTIONS: ComposerOption<CommentPermission>[] = [
    { value: 'everyone', label: 'Everyone can reply', description: 'Anyone who can see the post', icon: 'public' },
    { value: 'followers', label: 'Followers', description: 'Only people who follow you', icon: 'people' },
    { value: 'verified', label: 'Verified accounts', description: 'Only verified accounts', icon: 'verified' },
    { value: 'mutuals', label: 'Mutuals', description: 'Only people you follow back', icon: 'how-to-reg' },
    { value: 'nobody', label: 'No one', description: 'Replies are turned off', icon: 'block' },
];
