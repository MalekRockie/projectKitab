import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { FlatList, Image, Pressable } from 'react-native';
import ProfilePostsPager from '../components/profile/ProfilePostsPager';
import { getMyPosts, getUserPosts } from '../services/api/user/currentUser';
import { usePStore } from '../services/storage/store/postStore';
import PostComponent from '../components/posts/postComp';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/api/base', () => ({ privateApi: {} }));
jest.mock('../services/api/user/currentUser', () => ({ getMyPosts: jest.fn(), getUserPosts: jest.fn() }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('../components/posts/postComp', () => jest.fn(() => null));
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
        const gesture: Record<string, () => unknown> = {};
        ['activeOffsetX', 'failOffsetY', 'onBegin', 'onChange', 'onEnd'].forEach(name => { gesture[name] = () => gesture; });
        return gesture;
    } },
}));

const response = (posts: object[] = []) => ({
    posts,
    pagination: { page: 1, has_next: false, total_posts: posts.length },
});

beforeEach(() => {
    jest.clearAllMocks();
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
