import { privateApi } from '../services/api/base';
import { blockUser, getModeratedUsers, muteUser, unblockUser, unmuteUser } from '../services/api/user/moderation';

jest.mock('../services/api/base', () => ({
    privateApi: { get: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

it('uses the versioned user endpoints for blocking and muting', () => {
    blockUser('user-123');
    unblockUser('user-123');
    muteUser('user-123');
    unmuteUser('user-123');

    expect(privateApi.put).toHaveBeenNthCalledWith(1, '/api/p/v1/users/user-123/block');
    expect(privateApi.delete).toHaveBeenNthCalledWith(1, '/api/p/v1/users/user-123/block');
    expect(privateApi.put).toHaveBeenNthCalledWith(2, '/api/p/v1/users/user-123/mute');
    expect(privateApi.delete).toHaveBeenNthCalledWith(2, '/api/p/v1/users/user-123/mute');
});

it('loads moderated users with the optional cursor and validates the response', async () => {
    const page = {
        users: [{ id: 'user-123', username: 'alice', display_name: null, avatar_url: null }],
        next_cursor: 'user-123',
    };
    jest.mocked(privateApi.get).mockResolvedValueOnce({ data: page }).mockResolvedValueOnce({ data: { users: [], next_cursor: null } });
    await expect(getModeratedUsers('blocked')).resolves.toEqual(page);
    await expect(getModeratedUsers('muted', 'user-123')).resolves.toEqual({ users: [], next_cursor: null });
    expect(privateApi.get).toHaveBeenNthCalledWith(1, '/api/p/v1/users/me/blocked', { params: {} });
    expect(privateApi.get).toHaveBeenNthCalledWith(2, '/api/p/v1/users/me/muted', { params: { cursor: 'user-123' } });

    jest.mocked(privateApi.get).mockResolvedValueOnce({ data: {} });
    await expect(getModeratedUsers('blocked')).rejects.toThrow('Invalid moderated users response');
});
