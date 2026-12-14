import { Conversation, ConversationMessage } from '../api/messages/conversations';
import { CircleChannelMessage } from '../api/messages/circles';
import type { MediaKind } from '../api/media';
import { API_BASE_URL } from '../../config/env';

export type MessageMedia = { id: string; url: string; kind?: MediaKind };

export type Message = { id: string; author: string; body: string; time: string; own?: boolean; senderId?: string; avatarUrl?: string | null; createdAt?: string; replyToMessageId?: string | null; media?: MessageMedia[]; deliveryStatus?: 'sending' | 'failed' };

export const MESSAGE_RUN_WINDOW_MS = 10 * 60 * 1000;

// A run is consecutive messages from one sender; it ends once a message is 10 minutes after the run's first one.
export function getGroupedMessageIds(messages: Message[]) {
    const grouped = new Set<string>();
    let runStart: Message | null = null;
    for (const message of messages) {
        const sender = (item: Message) => item.senderId ?? (item.own ? 'own' : item.author);
        const start = runStart ? Date.parse(runStart.createdAt ?? '') : NaN;
        const current = Date.parse(message.createdAt ?? '');
        const continues = runStart !== null
            && !message.replyToMessageId
            && sender(runStart) === sender(message)
            && current >= start
            && current - start < MESSAGE_RUN_WINDOW_MS;
        if (continues) {
            grouped.add(message.id);
        } else {
            runStart = message;
        }
    }
    return grouped;
}

export function createMessageSendEvent(destination: { channel_id: string } | { conversation_id: string }, content: string, replyToMessageId?: string, mediaIds?: string[], clientMsgId?: string) {
    return {
        event: 'message.send',
        data: {
            ...destination,
            content,
            ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
            ...(mediaIds?.length ? { media_ids: mediaIds } : {}),
            ...(clientMsgId ? { client_msg_id: clientMsgId } : {}),
        },
    };
}

// Messages only carry media IDs; the server serves each asset at /local-media/<id>.
export const mapMessageMedia = (mediaIds?: string[]): MessageMedia[] | undefined =>
    mediaIds?.length ? mediaIds.map(id => ({ id, url: `${API_BASE_URL}/local-media/${id}` })) : undefined;

const parseMediaIds = (value: unknown) =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined;

export const getConversationName = (conversation: Conversation) =>
    conversation.participant.display_name || conversation.participant.username || 'Unknown person';

export const getConversationInitials = (conversation: Conversation) =>
    getConversationName(conversation).split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();

export const formatMessageTime = (dateString: string) =>
    new Date(dateString).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function mapConversationMessage(message: ConversationMessage, conversation: Conversation | undefined, currentUserId: string): Message {
    const own = Boolean(currentUserId) && message.sender_id === currentUserId;
    return {
        id: message.id,
        author: own ? 'You' : conversation ? getConversationName(conversation) : 'Participant',
        body: message.is_deleted ? 'This message was deleted.' : message.content,
        time: formatMessageTime(message.created_at),
        createdAt: message.created_at,
        own,
        replyToMessageId: message.reply_to_message_id,
        media: mapMessageMedia(message.media_ids),
    };
}

// The server's frame envelope isn't fixed, so search the payload for anything shaped like a message.
export function findIncomingMessage(frame: unknown): ConversationMessage | null {
    const pending = [frame];
    const seen = new Set<object>();

    while (pending.length > 0) {
        const candidate = pending.shift();
        if (!candidate || typeof candidate !== 'object' || seen.has(candidate)) continue;
        seen.add(candidate);

        const value = candidate as Record<string, unknown>;
        const id = value.id ?? value.message_id;
        const conversationId = value.conversation_id ?? value.conversationId;
        const senderId = value.sender_id ?? value.senderId ?? value.SenderID;
        const content = value.content ?? value.body ?? value.text;

        if (id && conversationId && senderId && typeof content === 'string') {
            return {
                id: String(id),
                conversation_id: String(conversationId),
                sender_id: String(senderId),
                content,
                reply_to_message_id: typeof value.reply_to_message_id === 'string' ? value.reply_to_message_id : null,
                media_ids: parseMediaIds(value.media_ids),
                client_msg_id: typeof value.client_msg_id === 'string' ? value.client_msg_id : undefined,
                is_deleted: Boolean(value.is_deleted ?? value.deleted),
                is_edited: Boolean(value.is_edited ?? value.edited),
                created_at: String(value.created_at ?? value.createdAt ?? new Date().toISOString()),
            };
        }

        Object.values(value).forEach(child => {
            if (child && typeof child === 'object') pending.push(child);
        });
    }

    return null;
}

export function findIncomingCircleChannelMessage(frame: unknown): CircleChannelMessage | null {
    const pending = [frame];
    const seen = new Set<object>();

    while (pending.length > 0) {
        const candidate = pending.shift();
        if (!candidate || typeof candidate !== 'object' || seen.has(candidate)) continue;
        seen.add(candidate);

        const value = candidate as Record<string, unknown>;
        const id = value.id ?? value.message_id;
        const channelId = value.channel_id ?? value.channelId;
        const senderId = value.sender_id ?? value.senderId;
        // Older servers only send sender_id, so fall back to a bare sender rather than dropping the frame.
        const sender = value.sender ?? (senderId ? { user_id: senderId } : undefined);
        const content = value.content;
        if (
            id
            && channelId
            && sender
            && typeof sender === 'object'
            && typeof content === 'string'
        ) {
            const senderValue = sender as Record<string, unknown>;
            const userId = senderValue.user_id ?? senderValue.userId;
            if (userId) {
                return {
                    id: String(id),
                    channel_id: String(channelId),
                    sender: {
                        user_id: String(userId),
                        username: String(senderValue.username ?? 'Unknown member'),
                        display_name: typeof senderValue.display_name === 'string' ? senderValue.display_name : null,
                        nickname: typeof senderValue.nickname === 'string' ? senderValue.nickname : null,
                        avatar_url: typeof senderValue.avatar_url === 'string' ? senderValue.avatar_url : null,
                        is_member: Boolean(senderValue.is_member),
                    },
                    content,
                    reply_to_message_id: typeof value.reply_to_message_id === 'string' ? value.reply_to_message_id : null,
                    media_ids: parseMediaIds(value.media_ids),
                client_msg_id: typeof value.client_msg_id === 'string' ? value.client_msg_id : undefined,
                    is_deleted: Boolean(value.is_deleted ?? value.deleted),
                    is_edited: Boolean(value.is_edited ?? value.edited),
                    is_pinned: Boolean(value.is_pinned ?? value.pinned),
                    created_at: String(value.created_at ?? value.createdAt ?? new Date().toISOString()),
                };
            }
        }

        Object.values(value).forEach(child => {
            if (child && typeof child === 'object') pending.push(child);
        });
    }

    return null;
}
