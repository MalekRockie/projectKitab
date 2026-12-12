import { getDirectMessages, sendFirstDirectMessage } from '../services/api/messages/conversations';
import { privateApi } from '../services/api/base';

jest.mock('../services/api/base', () => ({ privateApi: { get: jest.fn(), post: jest.fn() } }));

it('uses the direct endpoints with an encoded target and idempotency key', async () => {
    jest.mocked(privateApi.get).mockResolvedValueOnce({ data: { conversation_id: 'c', messages: [], next_cursor: null } });
    jest.mocked(privateApi.post).mockResolvedValueOnce({ data: { conversation_id: 'c', message: { id: 'm' } } });
    expect(await getDirectMessages('user/id')).toEqual({ conversation_id: 'c', messages: [], next_cursor: null });
    expect(privateApi.get).toHaveBeenCalledWith('/api/p/v1/conversations/direct/user%2Fid/messages');
    expect(await sendFirstDirectMessage('user/id', 'Hello', 'client-id')).toEqual({ conversation_id: 'c', message: { id: 'm' } });
    expect(privateApi.post).toHaveBeenCalledWith('/api/p/v1/conversations/direct/user%2Fid/messages', {
        content: 'Hello', client_msg_id: 'client-id',
    }, { timeout: 15000 });
});
