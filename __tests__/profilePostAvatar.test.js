import { Image } from 'react-native';
import { privateApi } from '../services/api/base';
import { getMyPosts, getUserPosts } from '../services/api/user/currentUser';
import { usePStore } from '../services/storage/store/postStore';

jest.mock('../services/api/base', () => ({ privateApi: { get: jest.fn() } }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
});

afterEach(() => jest.restoreAllMocks());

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

it('retains the media ID when storing a post block', () => {
    usePStore.getState().addPostEntities([{
        id: 'media-post', user_id: 'me',
        postblocks: [{ id: 'video-block', block_type: 'video', content: '/video', media_id: 'asset-id' }],
    }]);
    expect(usePStore.getState().getPost('media-post').postblocks[0].mediaId).toBe('asset-id');
});
