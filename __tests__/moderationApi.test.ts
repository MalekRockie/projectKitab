import { privateApi } from '../services/api/base';
import { blockUser, muteUser, unblockUser, unmuteUser } from '../services/api/user/moderation';

jest.mock('../services/api/base', () => ({
    privateApi: { put: jest.fn(), delete: jest.fn() },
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
