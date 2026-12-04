import { Message, getGroupedMessageIds } from '../services/messages/messageMapping';

const msg = (id: string, minute: number, senderId = 'a', extra: Partial<Message> = {}): Message => ({
    id,
    author: senderId,
    body: id,
    time: '',
    senderId,
    createdAt: new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString(),
    ...extra,
});

it('groups a sender\'s messages until 10 minutes after the first one in the run', () => {
    const grouped = getGroupedMessageIds([
        msg('1', 0), msg('2', 6), msg('3', 9), msg('4', 10), msg('5', 12), msg('6', 13, 'b'), msg('7', 14, 'a'),
    ]);
    expect([...grouped]).toEqual(['2', '3', '5']);
});

it('starts a new run after a reply and for messages without timestamps', () => {
    const grouped = getGroupedMessageIds([
        msg('1', 0), msg('2', 1, 'a', { replyToMessageId: '1' }), msg('3', 2), msg('4', 3, 'a', { createdAt: undefined }),
    ]);
    expect([...grouped]).toEqual(['3']);
});

describe('channel message frames', () => {
    const { findIncomingCircleChannelMessage } = require('../services/messages/messageMapping');
    const data = { id: 'm1', channel_id: 'c1', sender_id: 'u1', content: 'Hello!', created_at: '2026-12-03T13:44:58Z' };

    it('reads the sender profile from a message.new frame', () => {
        const sender = { user_id: 'u1', username: 'malek', display_name: 'Malek', nickname: 'Nick', is_member: true };
        const message = findIncomingCircleChannelMessage({ event: 'message.new', data: { ...data, sender } });
        expect(message.sender).toMatchObject({ user_id: 'u1', username: 'malek', display_name: 'Malek', nickname: 'Nick', is_member: true });
    });

    it('still accepts frames that only carry sender_id', () => {
        const message = findIncomingCircleChannelMessage({ event: 'message.new', data });
        expect(message.sender.user_id).toBe('u1');
    });
});
