import {
  createMessageSendEvent,
  findIncomingCircleChannelMessage,
  findIncomingMessage,
  mapConversationMessage,
} from '../services/messages/messageMapping';

describe('message replies', () => {
  const direct = {
    id: 'reply',
    conversation_id: 'conversation',
    sender_id: 'sender',
    content: 'Hello',
    created_at: '2026-01-01T00:00:00Z',
  };
  const circle = {
    id: 'reply',
    channel_id: 'channel',
    sender: {user_id: 'sender'},
    content: 'Hello',
    created_at: '2026-01-01T00:00:00Z',
  };

  it('preserves direct reply IDs from socket frames and maps them for display', () => {
    const message = findIncomingMessage({
      data: {...direct, reply_to_message_id: 'original'},
    });
    expect(message?.reply_to_message_id).toBe('original');
    expect(
      mapConversationMessage(message!, undefined, 'sender').replyToMessageId,
    ).toBe('original');
  });

  it('preserves circle reply IDs from socket frames', () => {
    expect(
      findIncomingCircleChannelMessage({
        data: {...circle, reply_to_message_id: 'original'},
      })?.reply_to_message_id,
    ).toBe('original');
  });

  it('accepts messages without a reply ID', () => {
    expect(findIncomingMessage({data: direct})?.reply_to_message_id).toBeNull();
    expect(
      findIncomingCircleChannelMessage({data: circle})?.reply_to_message_id,
    ).toBeNull();
  });

  it.each([{channel_id: 'channel'}, {conversation_id: 'conversation'}])(
    'sends replies to %o',
    destination => {
      expect(
        createMessageSendEvent(destination, 'I agree!', 'original'),
      ).toEqual({
        event: 'message.send',
        data: {
          ...destination,
          content: 'I agree!',
          reply_to_message_id: 'original',
        },
      });
      expect(createMessageSendEvent(destination, 'Hello')).toEqual({
        event: 'message.send',
        data: {...destination, content: 'Hello'},
      });
    },
  );
});

describe('message media', () => {
  const destination = {conversation_id: 'conversation'};

  it('adds media_ids to the send event only when media is attached', () => {
    expect(createMessageSendEvent(destination, 'Look', undefined, ['a', 'b'])).toEqual({
      event: 'message.send',
      data: {...destination, content: 'Look', media_ids: ['a', 'b']},
    });
    expect(createMessageSendEvent(destination, 'Look', undefined, [])).toEqual({
      event: 'message.send',
      data: {...destination, content: 'Look'},
    });
  });

  it('keeps media ids from incoming frames and maps them to served urls', () => {
    const frame = {
      type: 'message.new',
      payload: {id: 'm', conversation_id: 'c', sender_id: 's', content: '', media_ids: ['x', 'y'], created_at: '2026-01-01T00:00:00Z'},
    };
    const message = findIncomingMessage(frame)!;
    expect(message.media_ids).toEqual(['x', 'y']);
    expect(mapConversationMessage(message, undefined, 's').media?.map(item => item.id)).toEqual(['x', 'y']);
    expect(mapConversationMessage(message, undefined, 's').media?.[0].url).toContain('/local-media/x');
  });
});

it('sends the client message id so retries can be deduplicated', () => {
  expect(createMessageSendEvent({channel_id: 'c'}, 'Hi', undefined, undefined, 'client-1')).toEqual({
    event: 'message.send',
    data: {channel_id: 'c', content: 'Hi', client_msg_id: 'client-1'},
  });
});
