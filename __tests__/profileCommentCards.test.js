import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, Image, Pressable, TouchableOpacity } from 'react-native';
import ProfileCommentThread from '../components/profile/ProfileCommentThread';
import CommentRestrictionSheet from '../components/posts/CommentRestrictionSheet';
import PostDetailActions from '../components/posts/PostDetailActions';
import { getReplyContextText } from '../utils/replyContext';

const mockNavigate = jest.fn();
const mockGetPost = jest.fn();
const mockUpdatePost = jest.fn();
const mockTogglePostLike = jest.fn();
const mockBookmarkTarget = jest.fn();
let mockUsers = {};
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../services/storage/store/postStore', () => ({
    usePStore: Object.assign(
        selector => selector({ entities: { users: mockUsers } }),
        { getState: () => ({ getPost: mockGetPost, updatePost: mockUpdatePost }) },
    ),
}));
jest.mock('../services/api/base', () => ({ privateApi: {} }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('../components/Media/CustomSocialVideoPlayer', () => 'Video');
jest.mock('../components/posts/ReportContentSheet', () => 'ReportContentSheet');
jest.mock('../services/api/feed/post/post', () => ({
    getCommentReplies: jest.fn(),
    togglePostLike: (...args) => mockTogglePostLike(...args),
    bookmarkTarget: (...args) => mockBookmarkTarget(...args),
}));
jest.mock('../components/posts/RepostAction', () => 'RepostAction');

const parent = {
    id: 'parent', parent_comment_id: 'grandparent', created_at: '2026-12-10T12:00:00Z',
    user: { username: 'sara', display_name: 'Sara' },
    blocks: [{ id: 'parent-block', block_type: 'text', content: 'Parent content' }],
};
const reply = {
    id: 'reply', post_id: 'post', parent_comment_id: 'parent', parent_comment: parent,
    created_at: '2026-12-10T12:05:00Z', user: { username: 'malek', display_name: 'Malek' },
    blocks: [{ id: 'reply-block', block_type: 'text', content: 'Reply content' }],
    ancestors: [
        { type: 'comment', id: 'parent', username: 'sara', status: 'available' },
        { type: 'comment', id: 'grandparent', username: 'adam', status: 'available' },
        { type: 'comment', id: 'older', username: 'noor', status: 'available' },
        { type: 'post', id: 'post', username: 'talia', status: 'available' },
    ],
};

beforeEach(() => {
    mockNavigate.mockReset();
    mockGetPost.mockReset();
    mockUpdatePost.mockReset();
    mockTogglePostLike.mockReset();
    mockBookmarkTarget.mockReset();
    mockUsers = {};
});

it('shows connected parent and reply, and preserves the ancestor path when either opens', async () => {
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={reply} />); });
    expect(renderer.root.findAllByProps({ children: 'Parent content' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'Reply content' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'More in this thread' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: '@sara, @adam and 2 more users' }).length).toBeGreaterThan(0);
    for (const id of ['thread-line-bar', 'thread-line-parent', 'thread-line-reply']) {
        expect(renderer.root.findAllByProps({ testID: id }).length).toBeGreaterThan(0);
    }

    const cards = renderer.root.findAllByType(Pressable);
    const parentCard = cards.find(node => node.findAllByProps({ children: 'Parent content' }).length > 0);
    const replyCard = cards.find(node => node.findAllByProps({ children: 'Reply content' }).length > 0);
    const commentLike = replyCard.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Like comment');
    expect(commentLike.findByProps({ children: 0 })).toBeDefined();
    await act(() => { parentCard.props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('MainApp', expect.objectContaining({
        params: expect.objectContaining({
            comment: parent,
            ancestors: [
                { ...reply.ancestors[3], contextOnly: true },
                { ...reply.ancestors[2], contextOnly: true },
                { ...reply.ancestors[1], contextOnly: true },
            ],
        }),
    }));
    await act(() => { replyCard.props.onPress(); });
    expect(mockNavigate.mock.calls[1][1].params.ancestors).toEqual([
        { ...reply.ancestors[3], contextOnly: true },
        { ...reply.ancestors[2], contextOnly: true },
        { ...reply.ancestors[1], contextOnly: true },
        parent,
    ]);
    await act(() => { renderer.unmount(); });
});

it('uses the same compact action bar for the parent post and profile comment', async () => {
    const direct = {
        ...reply,
        parent_comment_id: '',
        parent_comment: null,
        parent_post: { id: 'post', likes_count: 7, comments_count: 3, SharesCount: 2, postblocks: [] },
        ancestors: [reply.ancestors[3]],
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={direct} />); });
    const bars = renderer.root.findAllByType(PostDetailActions);
    expect(bars).toHaveLength(2);
    expect(bars.map(bar => [bar.props.compact, bar.props.targetType ?? 'post'])).toEqual([[true, 'post'], [true, 'comment']]);
    expect(bars[0].props.likesCount).toBe(7);
    expect(bars[1].props.likesCount).toBe(0);
    expect(bars[1].props.commentCount).toBe(0);
    expect(bars[1].findAllByType('RepostAction')).toHaveLength(0);
    const commentLike = bars[1].findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Like comment');
    const stopPropagation = jest.fn();
    await act(() => { commentLike.props.onPress({ stopPropagation }); });
    expect(stopPropagation).toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Comment interactions are not available yet.');
    expect(mockTogglePostLike).not.toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
    alert.mockRestore();
    await act(() => { renderer.unmount(); });
});

it.each([
    ['deleted', 'This comment was deleted.'],
    ['not_found', 'This comment is unavailable.'],
])('shows a %s parent placeholder without exposing missing content', async (status, message) => {
    const missing = {
        ...reply,
        parent_unavailable_reason: status,
        ancestor_chain_incomplete_reason: status === 'not_found' ? status : null,
        ancestors: [
            { type: 'comment', id: 'parent', username: null, status },
            { type: 'post', id: 'post', username: 'talia', status: 'available' },
        ],
    };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={missing} />); });
    expect(renderer.root.findAllByProps({ children: message }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'Parent content' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ children: '@talia' }).length).toBeGreaterThan(0);
    const replyCard = renderer.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Reply content' }).length > 0);
    await act(() => { replyCard.props.onPress(); });
    expect(mockNavigate.mock.calls[0][1].params.ancestors[1]).toMatchObject({ id: 'parent', status, contextOnly: true });
    await act(() => { renderer.unmount(); });
});

it('renders a top-level comment without a parent line or thread bar', async () => {
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={{ ...reply, parent_comment_id: null, parent_comment: null, ancestors: [reply.ancestors[3]] }} />); });
    expect(renderer.root.findAllByProps({ children: 'Reply content' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'More in this thread' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'thread-line-parent' })).toHaveLength(0);
    await act(() => { renderer.unmount(); });
});

it('uses cached profile avatars and returned parent comment avatars in the thread and navigation', async () => {
    mockUsers = {
        owner: { avatar: '/local-media/owner-avatar' },
        parentUser: { avatar: '/local-media/older-parent-avatar' },
    };
    const parentComment = {
        ...parent, user_id: 'parentUser',
        user: { username: 'sara', avatar_url: '/local-media/parent-avatar' },
    };
    const profileComment = {
        ...reply, user_id: 'owner', parent_comment: parentComment,
        user: { username: 'malek' },
    };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={profileComment} profileUserId="owner" profileAvatar="/local-media/header" />); });
    const cards = renderer.root.findAllByType(Pressable);
    const parentCard = cards.find(node => node.findAllByProps({ children: 'Parent content' }).length > 0);
    const replyCard = cards.find(node => node.findAllByProps({ children: 'Reply content' }).length > 0);
    expect(parentCard.findByType(Image).props.source).toEqual({ uri: 'http://api.test/local-media/parent-avatar', cache: 'force-cache' });
    expect(replyCard.findByType(Image).props.source).toEqual({ uri: 'http://api.test/local-media/owner-avatar', cache: 'force-cache' });
    await act(() => { replyCard.props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('MainApp', expect.objectContaining({
        params: expect.objectContaining({
            comment: expect.objectContaining({ user_avatar: '/local-media/owner-avatar' }),
            ancestors: expect.arrayContaining([expect.objectContaining({ id: 'parent', user_avatar: '/local-media/parent-avatar' })]),
        }),
    }));
    await act(() => { renderer.unmount(); });
});

it('uses a cached parent-post avatar and the profile header when the owner has no cached posts', async () => {
    mockUsers = { postAuthor: { avatar: '/local-media/post-avatar' } };
    const direct = {
        ...reply, user_id: 'owner', parent_comment_id: '', parent_comment: null,
        parent_post: { id: 'post', user_id: 'postAuthor', user_avatar: null, postblocks: [] },
        ancestors: [reply.ancestors[3]],
    };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={direct} profileUserId="owner" profileAvatar="/local-media/header" />); });
    const postCard = renderer.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === 'Open parent post');
    const replyCard = renderer.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Reply content' }).length > 0);
    expect(postCard.findByType(Image).props.source).toEqual({ uri: 'http://api.test/local-media/post-avatar', cache: 'force-cache' });
    expect(replyCard.findByType(Image).props.source).toEqual({ uri: 'http://api.test/local-media/header', cache: 'force-cache' });
    await act(() => { renderer.unmount(); });
});

it('does not use the profile owner’s avatar for an unrelated parent', async () => {
    const profileComment = {
        ...reply, user_id: 'owner',
        parent_comment: { ...parent, user_id: 'different-user' },
    };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={profileComment} profileUserId="owner" profileAvatar="/local-media/header" />); });
    const parentCard = renderer.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Parent content' }).length > 0);
    expect(parentCard.findByType(Image).props.source).toEqual(require('../icons/avatar.png'));
    await act(() => { renderer.unmount(); });
});

it('shows the returned parent post for an empty parent comment ID', async () => {
    const parentPost = {
        id: 'post', user_id: 'post-author', username: 'talia', display_name: 'Talia Name',
        created_at: '2026-12-10T12:00:00Z',
        postblocks: [
            { id: 'text', block_type: 'text', content: 'Post content', display_order: 1 },
            { id: 'image', block_type: 'image', content: '/local-media/image', display_order: 2 },
        ],
    };
    const direct = { ...reply, parent_comment_id: '', parent_comment: null, parent_post: parentPost, ancestors: [reply.ancestors[3]] };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={direct} />); });
    expect(renderer.root.findAllByProps({ children: 'This comment is unavailable.' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ children: 'Post content' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'Talia Name' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByType(Image).some(image => image.props.source?.uri === 'http://api.test/local-media/image')).toBe(true);
    expect(renderer.root.findAllByProps({ children: 'More in this thread' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'thread-line-parent' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: 'thread-line-reply' }).length).toBeGreaterThan(0);
    const postCard = renderer.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === 'Open parent post');
    await act(() => { postCard.props.onPress({ stopPropagation: jest.fn() }); });
    expect(mockNavigate).toHaveBeenLastCalledWith('MainApp', expect.objectContaining({
        screen: 'PostScreen',
        params: { post: expect.objectContaining({ id: 'post', user: expect.objectContaining({ username: 'talia', display_name: 'Talia Name' }) }) },
    }));
    const replyCard = renderer.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Reply content' }).length > 0);
    await act(() => { replyCard.props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('MainApp', expect.objectContaining({
        screen: 'CommentScreen',
        params: expect.objectContaining({ ancestors: [], post: expect.objectContaining({ id: 'post' }) }),
    }));
    await act(() => { renderer.unmount(); });
});

it('shows post counts and performs parent post actions without creating a cached entity', async () => {
    const direct = {
        ...reply,
        parent_comment_id: '',
        parent_comment: null,
        parent_post: { id: 'post', likes_count: 7, comments_count: 3, SharesCount: 2, is_liked: false, postblocks: [] },
        ancestors: [reply.ancestors[3]],
    };
    mockTogglePostLike.mockImplementation(async (id, count, update) => {
        update(id, { isLiked: true, likesCount: count + 1 });
        return { liked: true };
    });
    mockBookmarkTarget.mockResolvedValue(true);
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={direct} />); });
    const postCard = renderer.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === 'Open parent post');
    const replyButton = postCard.findAllByType(Pressable).find(node => node.props.accessibilityLabel === 'Reply to post');
    expect(replyButton.findByProps({ children: 3 })).toBeDefined();
    const repost = postCard.findByType('RepostAction');
    expect(repost.props.count).toBe(2);
    const likeButton = postCard.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Like post');
    expect(likeButton.findByProps({ children: 7 })).toBeDefined();
    const stopPropagation = jest.fn();
    await act(async () => { await likeButton.props.onPress({ stopPropagation }); });
    expect(stopPropagation).toHaveBeenCalled();
    expect(mockTogglePostLike).toHaveBeenCalledWith('post', 7, expect.any(Function));
    const unlikeButton = postCard.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Unlike post');
    expect(unlikeButton.findByProps({ children: 8 })).toBeDefined();
    const bookmarkButton = postCard.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Bookmark post');
    await act(async () => { await bookmarkButton.props.onPress({ stopPropagation }); });
    expect(mockBookmarkTarget).toHaveBeenCalledWith('post', 'post');
    expect(postCard.findAllByType(TouchableOpacity).some(node => node.props.accessibilityLabel === 'Remove bookmark')).toBe(true);
    expect(mockUpdatePost).not.toHaveBeenCalled();
    await act(() => { replyButton.props.onPress({ stopPropagation }); });
    expect(mockNavigate).toHaveBeenLastCalledWith('MainApp', expect.objectContaining({
        screen: 'CommentComposerScreen',
        params: { post: expect.objectContaining({ id: 'post', likesCount: 8, isLiked: true, isBookmarked: true }) },
    }));
    await act(() => { renderer.unmount(); });
});

it('updates an existing cached post and reports failed actions without changing counts', async () => {
    const direct = {
        ...reply,
        parent_comment_id: '',
        parent_comment: null,
        parent_post: { id: 'post', likes_count: 7, comments_count: 3, postblocks: [] },
        ancestors: [reply.ancestors[3]],
    };
    mockGetPost.mockReturnValue({ id: 'post' });
    mockTogglePostLike.mockResolvedValueOnce(null).mockImplementationOnce(async (id, count, update) => {
        update(id, { isLiked: true, likesCount: count + 1 });
        return { liked: true };
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={direct} />); });
    const likeButton = renderer.root.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Like post');
    await act(async () => { await likeButton.props.onPress({ stopPropagation: jest.fn() }); });
    expect(alert).toHaveBeenCalled();
    expect(likeButton.findByProps({ children: 7 })).toBeDefined();
    expect(mockUpdatePost).not.toHaveBeenCalled();
    await act(async () => { await likeButton.props.onPress({ stopPropagation: jest.fn() }); });
    expect(mockUpdatePost).toHaveBeenCalledWith('post', { isLiked: true, likesCount: 8 });
    alert.mockRestore();
    await act(() => { renderer.unmount(); });
});

it('honors post reply restrictions and reports unavailable sharing and bookmark failures', async () => {
    const direct = {
        ...reply,
        parent_comment_id: '',
        parent_comment: null,
        parent_post: { id: 'post', can_comment: false, comment_permission: 'nobody', postblocks: [] },
        ancestors: [reply.ancestors[3]],
    };
    mockBookmarkTarget.mockResolvedValue(false);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={direct} />); });
    const stopPropagation = jest.fn();
    const restricted = renderer.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === 'Replies are restricted');
    await act(() => { restricted.props.onPress({ stopPropagation }); });
    expect(renderer.root.findByType(CommentRestrictionSheet).props.visible).toBe(true);
    expect(mockNavigate).not.toHaveBeenCalled();
    const bookmark = renderer.root.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Bookmark post');
    await act(async () => { await bookmark.props.onPress({ stopPropagation }); });
    expect(alert).toHaveBeenCalledWith('Could not update your bookmark. Please try again.');
    const share = renderer.root.findAllByType(TouchableOpacity).find(node => node.props.accessibilityLabel === 'Share post');
    await act(() => { share.props.onPress({ stopPropagation }); });
    expect(alert).toHaveBeenCalledWith('Sharing is not available yet.');
    expect(stopPropagation).toHaveBeenCalledTimes(3);
    alert.mockRestore();
    await act(() => { renderer.unmount(); });
});

it('does not invent a parent when an empty ID has no parent post', async () => {
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={{ ...reply, parent_comment_id: '', parent_comment: null, ancestors: [reply.ancestors[3]] }} />); });
    expect(renderer.root.findAllByProps({ children: 'This comment is unavailable.' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'thread-line-parent' })).toHaveLength(0);
    await act(() => { renderer.unmount(); });
});

it('does not show a supplied parent post marked unavailable', async () => {
    const direct = {
        ...reply,
        parent_comment_id: '',
        parent_comment: null,
        parent_post: { id: 'post', username: 'secret', postblocks: [{ block_type: 'text', content: 'Hidden post' }] },
        ancestors: [{ type: 'post', id: 'post', status: 'deleted', username: 'secret' }],
    };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfileCommentThread comment={direct} />); });
    expect(renderer.root.findAllByProps({ children: 'Hidden post' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Open parent post' })).toHaveLength(0);
    const replyCard = renderer.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Reply content' }).length > 0);
    await act(() => { replyCard.props.onPress(); });
    expect(mockNavigate).toHaveBeenLastCalledWith('MainApp', expect.objectContaining({
        params: expect.objectContaining({ post: undefined, ancestors: [expect.objectContaining({ type: 'post', status: 'deleted' })] }),
    }));
    await act(() => { renderer.unmount(); });
});

it('connects a direct parent without an extra continuation bar when no earlier ancestor is supplied', async () => {
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<ProfileCommentThread comment={{
            ...reply,
            parent_comment: { ...parent, parent_comment_id: null },
            ancestors: [reply.ancestors[0]],
        }} />);
    });
    expect(renderer.root.findAllByProps({ testID: 'thread-line-parent' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ testID: 'thread-line-reply' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'More in this thread' })).toHaveLength(0);
    await act(() => { renderer.unmount(); });
});

it('counts distinct available usernames, excluding missing placeholders', () => {
    expect(getReplyContextText({ ancestors: [
        { username: 'sara', status: 'available' },
        { username: 'SARA', status: 'available' },
        { username: null, status: 'deleted' },
        { username: 'adam', status: 'available' },
        { username: 'talia', status: 'available' },
    ] })).toBe('@sara, @adam, @talia');
    expect(getReplyContextText({ ancestors: [
        { username: 'sara', status: 'available' },
        { username: 'adam', status: 'available' },
        { username: 'noor', status: 'available' },
        { username: 'talia', status: 'available' },
    ] })).toBe('@sara, @adam and 2 more users');
});
