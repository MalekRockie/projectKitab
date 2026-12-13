import { Image } from 'react-native';
import { privateApi } from '../services/api/base';
import { getMyComments, getMyPosts, getUserComments, getUserPosts, toggleFollowUser } from '../services/api/user/currentUser';
import { usePStore } from '../services/storage/store/postStore';
import { getAuthorDisplayName } from '../utils/authorName';

jest.mock('../services/api/base', () => ({ privateApi: { get: jest.fn(), post: jest.fn() } }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

it('posts to the follow toggle endpoint with an encoded user ID', async () => {
    privateApi.post.mockResolvedValueOnce({ data: '' });
    await toggleFollowUser('user/id');
    expect(privateApi.post).toHaveBeenCalledWith('/api/p/v1/follow/user%2Fid');
});

it('uses the response avatar for profile posts without changing a shared post author', async () => {
    const sharedPost = { id: 'original', user_avatar: '/local-media/original' };
    const data = {
        avatar_url: '/local-media/mine',
        posts: [{ id: '1', user_id: 'me', username: 'me', postblocks: [], shared_post: sharedPost }],
        pagination: { page: 1, has_next: false, total_posts: 1 },
    };
    privateApi.get.mockResolvedValueOnce({ data });

    const response = await getMyPosts();
    expect(response.posts[0].user_avatar).toBe('/local-media/mine');
    expect(response.posts[0].shared_post.user_avatar).toBe('/local-media/original');
    expect(data.posts[0].user_avatar).toBeUndefined();
    usePStore.getState().addPosts(response, 'profileAll');
    expect(usePStore.getState().getPost('1').user_avatar).toBe('/local-media/mine');
});

it('replaces an already cached profile avatar, including when it is removed', async () => {
    const post = { id: 'cached', user_id: 'me', username: 'me', postblocks: [] };
    const pagination = { page: 1, has_next: false, total_posts: 1 };
    privateApi.get
        .mockResolvedValueOnce({ data: { avatar_url: '/local-media/old', posts: [post], pagination } })
        .mockResolvedValueOnce({ data: { avatar_url: '/local-media/new', posts: [post], pagination } })
        .mockResolvedValueOnce({ data: { avatar_url: null, posts: [post], pagination } });

    for (const avatar of ['/local-media/old', '/local-media/new', null]) {
        usePStore.getState().addPosts(await getMyPosts(), 'profileAll');
        expect(usePStore.getState().getPost('cached').user_avatar).toBe(avatar);
    }
});

it('preserves per-post avatars when the response has no top-level avatar', async () => {
    const data = { posts: [{ user_avatar: '/existing' }], pagination: {} };
    privateApi.get.mockResolvedValueOnce({ data });
    expect(await getMyPosts()).toBe(data);
});

it('fetches another user’s paginated posts and applies their response avatar', async () => {
    privateApi.get.mockResolvedValueOnce({ data: {
        avatar_url: '/local-media/other',
        posts: [{ id: 'post', shared_post: { user_avatar: '/original' } }],
        pagination: { page: 2 },
    } });
    const response = await getUserPosts('user/id', { page: 2, limit: 20 });
    expect(privateApi.get).toHaveBeenCalledWith('/api/p/v1/users/user%2Fid/posts', { params: { page: 2, limit: 20 } });
    expect(response.posts[0]).toMatchObject({
        user_avatar: '/local-media/other', shared_post: { user_avatar: '/original' },
    });
});

it('fetches another user’s comments with encoded ID and pagination', async () => {
    const data = { comments: [{ id: 'reply', parent_comment: { id: 'parent' } }], total_count: 1, has_more: false };
    privateApi.get.mockResolvedValueOnce({ data });
    expect(await getUserComments('user/id', { page: 2, limit: 20 })).toBe(data);
    expect(privateApi.get).toHaveBeenCalledWith('/api/p/v1/users/user%2Fid/comments', { params: { page: 2, limit: 20 } });
});

it('fetches the current user’s comments from the posts endpoint', async () => {
    const data = { comments: [{ id: 'reply', parent_comment: { id: 'parent' } }], total_count: 1, has_more: false };
    privateApi.get.mockResolvedValueOnce({ data });
    expect(await getMyComments({ page: 2, limit: 20 })).toBe(data);
    expect(privateApi.get).toHaveBeenCalledWith('/api/p/v1/users/me/posts', { params: { type: 'comments', page: 2, limit: 20 } });
});

it('retains the media ID when storing a post block', () => {
    usePStore.getState().addPostEntities([{
        id: 'media-post', user_id: 'me',
        postblocks: [{ id: 'video-block', block_type: 'video', content: '/video', media_id: 'asset-id' }],
    }]);
    expect(usePStore.getState().getPost('media-post').postblocks[0].mediaId).toBe('asset-id');
});

it('preserves and updates shared author display names across post responses', () => {
    const pagination = { page: 1, has_next: false, total_posts: 1 };
    const post = { id: 'name-post', user_id: 'name-user', username: 'handle', postblocks: [] };
    usePStore.getState().addPosts({ posts: [{ ...post, display_name: 'First name' }], pagination }, 'following');
    expect(getAuthorDisplayName(usePStore.getState().getPost(post.id))).toBe('First name');

    usePStore.getState().addPostEntities([{ ...post, id: 'another-name-post', display_name: 'Updated name' }]);
    expect(getAuthorDisplayName(usePStore.getState().getPost(post.id))).toBe('Updated name');

    usePStore.getState().addPosts({ posts: [{ ...post, id: 'without-name' }], pagination }, 'foryou');
    expect(getAuthorDisplayName(usePStore.getState().getPost(post.id))).toBe('Updated name');

    usePStore.getState().addPostEntities([{ ...post, id: 'removed-name', display_name: null }]);
    expect(getAuthorDisplayName(usePStore.getState().getPost(post.id))).toBe('handle');
});

it('retains a display name when another post in the same response omits it', () => {
    const base = { user_id: 'same-batch-user', username: 'handle', postblocks: [] };
    usePStore.getState().addPostEntities([
        { ...base, id: 'batch-one', display_name: 'Batch name' },
        { ...base, id: 'batch-two' },
    ]);
    expect(getAuthorDisplayName(usePStore.getState().getPost('batch-two'))).toBe('Batch name');
});
