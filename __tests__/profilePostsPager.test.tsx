import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Dimensions, FlatList, Image, Pressable, StyleSheet } from 'react-native';
import ProfilePostsPager from '../components/profile/ProfilePostsPager';
import { getMyComments, getMyPosts, getUserComments, getUserPosts } from '../services/api/user/currentUser';
import { usePStore } from '../services/storage/store/postStore';
import PostComponent from '../components/posts/postComp';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/api/base', () => ({ privateApi: {} }));
jest.mock('../services/api/user/currentUser', () => ({ getMyComments: jest.fn(), getMyPosts: jest.fn(), getUserPosts: jest.fn(), getUserComments: jest.fn() }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../components/posts/postComp', () => jest.fn(() => null));
jest.mock('../components/posts/CommentItem', () => 'CommentItem');
jest.mock('../components/posts/EmbeddedPost', () => 'EmbeddedPost');
jest.mock('../components/posts/RepostAction', () => 'RepostAction');
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: require('react-native').View },
    useSharedValue: (value: number) => require('react').useRef({ value }).current,
    useAnimatedStyle: (callback: () => unknown) => callback(),
    withTiming: (value: number) => value,
    runOnJS: (callback: unknown) => callback,
}));
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'GestureDetector',
    Gesture: { Pan: () => {
        const gesture: Record<string, any> = {};
        ['activeOffsetX', 'failOffsetY', 'onBegin', 'onChange', 'onEnd'].forEach(name => {
            gesture[name] = (value: unknown) => { gesture[`${name}Value`] = value; return gesture; };
        });
        return gesture;
    } },
}));

const response = (posts: object[] = []) => ({
    posts,
    pagination: { page: 1, has_next: false, total_posts: posts.length },
});

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getMyComments).mockReset().mockResolvedValue({ comments: [], total_count: 0, has_more: false });
    usePStore.getState().reset();
    jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
});
afterEach(() => jest.restoreAllMocks());

it('loads another user’s posts and uses a neutral empty state', async () => {
    jest.mocked(getUserPosts).mockResolvedValue(response());
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    expect(getUserPosts).toHaveBeenCalledWith('other', { page: 1, limit: 20 });
    expect(getMyPosts).not.toHaveBeenCalled();
    expect(renderer!.root.findAllByProps({ children: 'No posts to show yet.' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findAllByProps({ children: 'You haven’t shared any posts yet.' })).toHaveLength(0);
    await act(() => { renderer!.unmount(); });
});

it('keeps self posts and filters on the existing endpoint', async () => {
    jest.mocked(getMyPosts).mockResolvedValue(response());
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf userId="me" />); });
    expect(getMyPosts).toHaveBeenCalledWith({ page: 1, limit: 20 });
    expect(renderer!.root.findAllByProps({ children: 'You haven’t shared any posts yet.' }).length).toBeGreaterThan(0);
    const mediaTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Media' }).length > 0)!;
    await act(async () => { mediaTab.props.onPress(); });
    expect(getMyPosts).toHaveBeenCalledWith({ page: 1, limit: 20, hasMedia: true });
    await act(() => { renderer!.unmount(); });
});

it('moves the profile indicator with the pager on swipes and taps', async () => {
    jest.mocked(getMyPosts).mockResolvedValue(response());
    const width = Dimensions.get('window').width;
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf userId="me" />); });
    const tabs = renderer!.root.findAllByType(Pressable).filter(node => node.props.accessibilityRole === 'tab');
    await act(() => {
        tabs.forEach((tab, index) => tab.props.onLayout({ nativeEvent: { layout: { x: index * 100, width: 100 } } }));
    });
    const indicator = () => StyleSheet.flatten(renderer!.root.findByProps({ testID: 'profile-tab-indicator' }).props.style);
    expect(indicator()).toMatchObject({ opacity: 1, width: 100, transform: [{ translateX: 0 }] });
    const gesture = renderer!.root.findByType('GestureDetector' as any).props.gesture;
    await act(() => {
        gesture.onBeginValue();
        gesture.onChangeValue({ translationX: -width * 0.5 });
        renderer!.update(<ProfilePostsPager isSelf userId="me" />);
    });
    expect(indicator()).toMatchObject({ width: 100, transform: [{ translateX: 50 }] });
    await act(async () => { gesture.onEndValue({ velocityX: 0 }); });
    expect(indicator()).toMatchObject({ width: 100, transform: [{ translateX: 100 }] });
    await act(async () => { tabs[2].props.onPress(); });
    expect(indicator()).toMatchObject({ width: 100, transform: [{ translateX: 200 }] });
    const backGesture = renderer!.root.findByType('GestureDetector' as any).props.gesture;
    await act(() => {
        backGesture.onBeginValue();
        backGesture.onChangeValue({ translationX: width * 0.5 });
        renderer!.update(<ProfilePostsPager isSelf userId="me" />);
    });
    expect(indicator()).toMatchObject({ width: 100, transform: [{ translateX: 150 }] });
    await act(async () => { backGesture.onEndValue({ velocityX: 0 }); });
    await act(async () => { tabs[1].props.onPress(); });
    await act(async () => { tabs[1].props.onPress(); });
    expect(renderer!.root.findAllByProps({ children: 'All media' }).length).toBeGreaterThan(0);
    await act(() => { renderer!.unmount(); });
});

it('loads and paginates your comments with their parent context', async () => {
    const parent = { id: 'parent', user_id: 'other', user: { username: 'author', display_name: 'Comment Author' }, blocks: [{ content: 'Parent text' }] };
    const comment = { id: 'reply', user_id: 'me', post_id: 'post', parent_comment_id: 'parent', parent_comment: parent, user: { username: 'me', display_name: 'My Name' }, blocks: [{ content: 'My reply' }] };
    jest.mocked(getMyPosts).mockResolvedValue(response());
    jest.mocked(getMyComments)
        .mockResolvedValueOnce({ comments: [comment], total_count: 2, has_more: true })
        .mockResolvedValueOnce({ comments: [{ id: 'direct', post_id: 'another-post', parent_post: { id: 'another-post', postblocks: [] } }], total_count: 2, has_more: false });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf userId="me" profileAvatar="/mine" />); });
    expect(getMyComments).not.toHaveBeenCalled();
    const commentsTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Comments' }).length > 0)!;
    await act(async () => { commentsTab.props.onPress(); });
    expect(getMyComments).toHaveBeenCalledWith({ page: 1, limit: 20 });
    expect(getMyPosts).toHaveBeenCalledTimes(1);
    expect(getUserComments).not.toHaveBeenCalled();
    const list = renderer!.root.findAllByType(FlatList).find(node => node.props.data.some((item: { id?: string }) => item.id === 'reply'))!;
    const cards = list.findAllByType('CommentItem' as never);
    expect(cards[0].props).toMatchObject({ comment: parent, threadPosition: 'parent' });
    expect(cards[1].props).toMatchObject({ comment: { ...comment, user_avatar: '/mine' }, ancestors: [parent], showReplyContext: true });
    const more = renderer!.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Load more comments' }).length > 0)!;
    await act(async () => { more.props.onPress(); });
    expect(getMyComments).toHaveBeenLastCalledWith({ page: 2, limit: 20 });
    expect(list.props.data.map((item: { id: string }) => item.id)).toEqual(['reply', 'direct']);
    expect(list.findAllByType('EmbeddedPost' as never)).toHaveLength(1);
    await act(() => { commentsTab.props.onPress(); });
    expect(renderer!.root.findAllByProps({ children: 'Comments & replies' })).toHaveLength(0);
    await act(() => { renderer!.unmount(); });
});

it('allows retrying an invalid own-comments response', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(getMyPosts).mockResolvedValue(response());
    jest.mocked(getMyComments)
        .mockResolvedValueOnce({ comments: [], total_count: 0 })
        .mockResolvedValueOnce({ comments: [{ id: 'my-comment' }], total_count: 1, has_more: false });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf userId="me" />); });
    const commentsTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Comments' }).length > 0)!;
    await act(async () => { commentsTab.props.onPress(); });
    const retry = renderer!.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Try again' }).length > 0)!;
    await act(async () => { retry.props.onPress(); });
    expect(getMyComments).toHaveBeenLastCalledWith({ page: 1, limit: 20 });
    expect(renderer!.root.findAllByType('CommentItem' as never)[0].props.comment.id).toBe('my-comment');
    await act(() => { renderer!.unmount(); });
});

it('paginates another user’s posts and does not request unsupported filters', async () => {
    jest.mocked(getUserPosts)
        .mockResolvedValueOnce({
            posts: [{ id: 'first', user_id: 'other', username: 'other', postblocks: [] }],
            pagination: { page: 1, has_next: true, total_posts: 2 },
        })
        .mockResolvedValueOnce({
            posts: [{ id: 'second', user_id: 'other', username: 'other', postblocks: [] }],
            pagination: { page: 2, has_next: false, total_posts: 2 },
        });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    const list = renderer!.root.findAllByType(FlatList).find(node => node.props.data.includes('first'))!;
    await act(async () => { list.props.onEndReached(); });
    expect(getUserPosts).toHaveBeenLastCalledWith('other', { page: 2, limit: 20 });
    expect(usePStore.getState().feeds['profile:other:profileAll']).toEqual(['first', 'second']);
    const mediaTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Media' }).length > 0)!;
    await act(async () => { mediaTab.props.onPress(); });
    expect(getUserPosts).toHaveBeenCalledTimes(2);
    expect(renderer!.root.findAllByProps({ children: 'This content isn’t available on other profiles yet.' }).length).toBeGreaterThan(0);
    await act(() => { renderer!.unmount(); });
});

it('reuses cached timeline avatars when an older profile response lacks an avatar', async () => {
    usePStore.getState().addPosts(response([
        { id: 'existing', user_id: 'other', username: 'other', user_avatar: '/cached', postblocks: [] },
    ]), 'following');
    jest.mocked(getUserPosts).mockResolvedValue(response([
        { id: 'existing', user_id: 'other', username: 'other', user_avatar: null, postblocks: [] },
        { id: 'new-post', user_id: 'other', username: 'other', postblocks: [], shared_post: { user_avatar: '/original' } },
    ]));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    expect(usePStore.getState().getPost('existing').user_avatar).toBe('/cached');
    expect(usePStore.getState().getPost('new-post').user_avatar).toBe('/cached');
    expect(usePStore.getState().getPost('new-post').shared_post.user_avatar).toBe('/original');
    expect(usePStore.getState().feeds.following).toEqual(['existing']);
    await act(() => { renderer!.unmount(); });
});

it('respects an explicit updated or removed profile avatar', async () => {
    usePStore.getState().addPosts(response([
        { id: 'updated-post', user_id: 'other', username: 'other', user_avatar: '/old', postblocks: [] },
    ]), 'following');
    jest.mocked(getUserPosts).mockResolvedValue({
        ...response([{ id: 'updated-post', user_id: 'other', username: 'other', user_avatar: null, postblocks: [] }]),
        avatar_url: null,
    });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    expect(usePStore.getState().getPost('updated-post').user_avatar).toBeNull();
    await act(() => { renderer!.unmount(); });
});

it('isolates profile feeds and ignores a response after its profile is closed', async () => {
    let finish!: (value: object) => void;
    jest.mocked(getUserPosts)
        .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
        .mockResolvedValueOnce(response([{ id: 'b-post', user_id: 'b', username: 'b', postblocks: [] }]));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfilePostsPager key="a" isSelf={false} userId="a" />); });
    await act(async () => { renderer!.update(<ProfilePostsPager key="b" isSelf={false} userId="b" />); });
    expect(usePStore.getState().feeds['profile:b:profileAll']).toEqual(['b-post']);
    await act(async () => { finish(response([{ id: 'a-post', user_id: 'a', username: 'a', postblocks: [] }])); });
    expect(usePStore.getState().feeds['profile:a:profileAll']).toEqual([]);
    expect(usePStore.getState().feeds['profile:b:profileAll']).toEqual(['b-post']);
    await act(() => { renderer!.unmount(); });
});

it('clears all profile lists on close without removing timeline or bookmark entities', async () => {
    const timelinePost = { id: 'timeline-post', user_id: 'me', username: 'me', postblocks: [] };
    const profilePost = { id: 'profile-post', user_id: 'me', username: 'me', postblocks: [] };
    const bookmarkPost = { id: 'bookmark-post', user_id: 'me', username: 'me', postblocks: [] };
    usePStore.getState().addPosts(response([timelinePost]), 'following');
    usePStore.getState().addPostEntities([bookmarkPost], { bookmarked: true });
    jest.mocked(getMyPosts).mockResolvedValue(response([profilePost]));

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf userId="me" />); });
    const mediaTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Media' }).length > 0)!;
    await act(async () => { mediaTab.props.onPress(); });
    expect(usePStore.getState().feeds.profileAll).toEqual(['profile-post']);
    expect(usePStore.getState().feeds.profileMedia).toEqual(['profile-post']);

    await act(() => { renderer!.unmount(); });
    expect(usePStore.getState().feeds.profileAll).toEqual([]);
    expect(usePStore.getState().feeds.profileMedia).toEqual([]);
    expect(usePStore.getState().pagination.profileAll).toEqual({ page: 1, hasNext: false });
    expect(usePStore.getState().feeds.following).toEqual(['timeline-post']);
    expect(usePStore.getState().getPost('timeline-post')).toBeTruthy();
    expect(usePStore.getState().getPost('bookmark-post').isBookmarked).toBe(true);
    expect(usePStore.getState().getPost('profile-post')).toBeTruthy();
});

it('never renders a persisted profile list while waiting for a fresh response', async () => {
    usePStore.getState().addPosts(response([
        { id: 'stale-post', user_id: 'other', username: 'other', postblocks: [] },
    ]), 'profile:other:profileAll');
    let finish!: (value: object) => void;
    jest.mocked(getUserPosts).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    const renderedPostIds = () => jest.mocked(PostComponent).mock.calls.map(([props]) =>
        'postId' in props ? props.postId : undefined);
    expect(renderedPostIds()).not.toContain('stale-post');
    expect(renderer!.root.findAllByType(FlatList).every(node => node.props.data.length === 0)).toBe(true);
    await act(async () => { finish(response([{ id: 'fresh-post', user_id: 'other', username: 'other', postblocks: [] }])); });
    expect(renderer!.root.findAllByType(FlatList).some(node => node.props.data.includes('fresh-post'))).toBe(true);
    expect(renderedPostIds()).toContain('fresh-post');
    await act(() => { renderer!.unmount(); });
});

it('ignores a late response from a previous visit to the same profile', async () => {
    let finish!: (value: object) => void;
    jest.mocked(getUserPosts)
        .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
        .mockResolvedValueOnce(response([{ id: 'fresh', user_id: 'other', username: 'other', postblocks: [] }]));
    let first: ReactTestRenderer.ReactTestRenderer;
    let second: ReactTestRenderer.ReactTestRenderer;
    await act(() => { first = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    await act(() => { first!.unmount(); });
    await act(async () => { second = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    await act(async () => { finish(response([{ id: 'old', user_id: 'other', username: 'other', postblocks: [] }])); });
    expect(usePStore.getState().feeds['profile:other:profileAll']).toEqual(['fresh']);
    await act(() => { second!.unmount(); });
});

it('shows a retry instead of stale posts when the fresh request fails', async () => {
    usePStore.getState().addPosts(response([
        { id: 'stale-post', user_id: 'other', username: 'other', postblocks: [] },
    ]), 'profile:other:profileAll');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(getUserPosts).mockRejectedValueOnce(new Error('Network failed'));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    expect(renderer!.root.findAllByProps({ children: 'Try again' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findAllByType(FlatList).every(node => node.props.data.length === 0)).toBe(true);
    await act(() => { renderer!.unmount(); });
});

it('retains a profile list until its last open instance closes', async () => {
    jest.mocked(getUserPosts).mockResolvedValue(response([
        { id: 'post', user_id: 'other', username: 'other', postblocks: [] },
    ]));
    let first: ReactTestRenderer.ReactTestRenderer;
    let second: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { first = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    await act(async () => { second = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    await act(() => { first!.unmount(); });
    expect(usePStore.getState().feeds['profile:other:profileAll']).toEqual(['post']);
    await act(() => { second!.unmount(); });
    expect(usePStore.getState().feeds['profile:other:profileAll']).toEqual([]);
});

it('loads and paginates another user’s comments with their direct parent', async () => {
    const parent = { id: 'parent', blocks: [{ content: 'Parent content' }], user: { username: 'bob' } };
    const comment = { id: 'reply', post_id: 'outside-post', user: { username: 'other' }, blocks: [{ content: 'A reply' }], thread_context: { parent_username: 'bob' }, parent_comment: parent };
    jest.mocked(getUserPosts).mockResolvedValue(response());
    jest.mocked(getUserComments)
        .mockResolvedValueOnce({ comments: [comment], total_count: 2, has_more: true })
        .mockResolvedValueOnce({ comments: [{ id: 'second', post_id: 'another-post' }], total_count: 2, has_more: false });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    expect(getUserComments).not.toHaveBeenCalled();
    const commentsTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Comments' }).length > 0)!;
    await act(async () => { commentsTab.props.onPress(); });
    expect(getUserComments).toHaveBeenCalledWith('other', { page: 1, limit: 20 });
    expect(getUserPosts).toHaveBeenCalledTimes(1);
    const list = renderer!.root.findAllByType(FlatList).find(node => node.props.data.some((item: { id?: string }) => item.id === 'reply'))!;
    const cards = list.findAllByType('CommentItem' as never);
    expect(cards[0].props).toMatchObject({ comment: parent, threadPosition: 'parent', allowThreadWithoutPost: true });
    expect(cards[1].props).toMatchObject({ comment, ancestors: [parent], showReplyContext: true, threadPosition: 'reply' });
    const more = renderer!.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Load more comments' }).length > 0)!;
    await act(async () => { more.props.onPress(); });
    expect(getUserComments).toHaveBeenLastCalledWith('other', { page: 2, limit: 20 });
    expect(list.props.data.map((item: { id: string }) => item.id)).toEqual(['reply', 'second']);
    await act(() => { renderer!.unmount(); });
});

it('updates comment avatars when the profile posts arrive after the comments', async () => {
    let finish!: (value: object) => void;
    jest.mocked(getUserPosts).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    jest.mocked(getUserComments).mockResolvedValueOnce({
        comments: [{ id: 'comment', user_id: 'other', user: { username: 'other' } }],
        total_count: 1,
        has_more: false,
    });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" profileAvatar="/header" />); });
    const commentsTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Comments' }).length > 0)!;
    await act(async () => { commentsTab.props.onPress(); });
    const card = () => renderer!.root.findAllByType('CommentItem' as never)[0];
    expect(card().props.comment.user_avatar).toBe('/header');
    await act(async () => { finish(response([{ id: 'post', user_id: 'other', username: 'other', user_avatar: '/cached-avatar', postblocks: [] }])); });
    expect(card().props.comment.user_avatar).toBe('/cached-avatar');
    await act(() => { renderer!.unmount(); });
});

it('retries failed comment refreshes from the first page', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(getUserPosts).mockResolvedValue(response());
    jest.mocked(getUserComments)
        .mockResolvedValueOnce({ comments: [{ id: 'first' }], has_more: false, total_count: 1 })
        .mockRejectedValueOnce(new Error('Network failed'))
        .mockResolvedValueOnce({ comments: [{ id: 'fresh' }], has_more: false, total_count: 1 });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    const commentsTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Comments' }).length > 0)!;
    await act(async () => { commentsTab.props.onPress(); });
    const list = renderer!.root.findAllByType(FlatList).find(node => node.props.data.some((item: { id?: string }) => item.id === 'first'))!;
    await act(async () => { list.props.refreshControl.props.onRefresh(); });
    const retry = renderer!.root.findAllByType(Pressable).find(node => node.findAllByProps({ children: 'Try again' }).length > 0)!;
    await act(async () => { retry.props.onPress(); });
    expect(getUserComments).toHaveBeenLastCalledWith('other', { page: 1, limit: 20 });
    expect(list.props.data.map((item: { id: string }) => item.id)).toEqual(['fresh']);
    await act(() => { renderer!.unmount(); });
});

it('ignores a comments response after the profile closes', async () => {
    let finish!: (value: object) => void;
    jest.mocked(getUserPosts).mockResolvedValue(response());
    jest.mocked(getUserComments).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfilePostsPager isSelf={false} userId="other" />); });
    const commentsTab = renderer!.root.findAllByType(Pressable).find(node => node.props.accessibilityRole === 'tab' && node.findAllByProps({ children: 'Comments' }).length > 0)!;
    await act(async () => { commentsTab.props.onPress(); });
    await act(() => { renderer!.unmount(); });
    await act(async () => { finish({ comments: [{ id: 'late' }], has_more: false, total_count: 1 }); });
    expect(usePStore.getState().feeds['profile:other:profileComments']).toEqual([]);
});
