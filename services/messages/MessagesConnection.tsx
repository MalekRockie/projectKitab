import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ConversationMessage } from '../api/messages/conversations';
import { CircleChannelMessage } from '../api/messages/circles';
import { useCUserStore } from '../storage/store/cUserStore';
import { createMessageSendEvent } from './messageMapping';
import { SocketStatus, useMessagesSocket } from './useMessagesSocket';

type IncomingMessage = ConversationMessage | CircleChannelMessage;
export type SocketSend = { id: string; destination: { conversation_id: string } | { channel_id: string }; body: string; replyToId?: string; mediaIds?: string[]; clientMsgId?: string };
type Listener = {
    onMessage: (message: IncomingMessage, acknowledgedId?: string) => void;
    onFailed: (items: SocketSend[]) => void;
};
type Connection = {
    status: SocketStatus;
    reconnect: () => void;
    send: (item: SocketSend) => void;
    subscribe: (listener: Listener) => () => void;
};

const ACK_TIMEOUT_MS = 15000;
const MessagesConnectionContext = createContext<Connection | null>(null);

export function MessagesConnectionProvider({ children }: { children: React.ReactNode }) {
    const [enabled, setEnabled] = useState(false);
    const currentUserId = useCUserStore(state => state.userId);
    const listeners = useRef(new Set<Listener>());
    const queue = useRef<SocketSend[]>([]);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const subscribe = useCallback((listener: Listener) => {
        listeners.current.add(listener);
        setEnabled(true);
        return () => { listeners.current.delete(listener); };
    }, []);

    function failQueue() {
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        const failed = queue.current;
        queue.current = [];
        if (failed.length) listeners.current.forEach(listener => listener.onFailed(failed));
    }

    function handleError(error: string) {
        console.warn('Messaging server rejected a message', error);
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        const failed = queue.current.shift();
        if (failed) listeners.current.forEach(listener => listener.onFailed([failed]));
        sendNext();
    }

    function handleMessage(incoming: IncomingMessage) {
        const pending = queue.current[0];
        const senderId = 'channel_id' in incoming ? incoming.sender.user_id : incoming.sender_id;
        const destinationMatches = pending && ('channel_id' in incoming
            ? 'channel_id' in pending.destination && pending.destination.channel_id === incoming.channel_id
            : 'conversation_id' in pending.destination && pending.destination.conversation_id === incoming.conversation_id);
        const acknowledged = Boolean(currentUserId) && senderId === currentUserId && destinationMatches && (incoming.client_msg_id && pending.clientMsgId
                ? incoming.client_msg_id === pending.clientMsgId
                : pending.body === incoming.content && (pending.replyToId ?? null) === (incoming.reply_to_message_id ?? null)) ? pending : undefined;
        if (acknowledged) {
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
            queue.current.shift();
        }
        listeners.current.forEach(listener => listener.onMessage(incoming, acknowledged?.id));
        if (acknowledged) sendNext();
    }

    const { socketRef, status, reconnect } = useMessagesSocket(enabled, handleMessage, handleError, failQueue);

    function sendNext() {
        const next = queue.current[0];
        if (!next) return;
        const socket = socketRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) {
            console.warn('Messaging connection closed before sending');
            failQueue();
            return;
        }
        try {
            socket.send(JSON.stringify(createMessageSendEvent(next.destination, next.body, next.replyToId, next.mediaIds, next.clientMsgId)));
            timer.current = setTimeout(() => {
                console.warn('Timed out waiting for message acknowledgment');
                failQueue();
                socketRef.current = null;
                socket.close();
                reconnect();
            }, ACK_TIMEOUT_MS);
        } catch (error) {
            console.warn('Could not send message', error);
            failQueue();
        }
    }

    function send(item: SocketSend) {
        queue.current.push(item);
        if (queue.current.length === 1) sendNext();
    }

    useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
        queue.current = [];
    }, []);

    return (
        <MessagesConnectionContext.Provider value={{ status, reconnect, send, subscribe }}>
            {children}
        </MessagesConnectionContext.Provider>
    );
}

export function useMessagesConnection(onMessage: Listener['onMessage'], onFailed: Listener['onFailed']) {
    const connection = useContext(MessagesConnectionContext);
    if (!connection) throw new Error('MessagesConnectionProvider is missing');
    const callbacks = useRef({ onMessage, onFailed });
    callbacks.current = { onMessage, onFailed };
    const { subscribe } = connection;
    useEffect(() => subscribe({
        onMessage: (message, acknowledgedId) => callbacks.current.onMessage(message, acknowledgedId),
        onFailed: items => callbacks.current.onFailed(items),
    }), [subscribe]);
    return connection;
}
