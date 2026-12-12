import { useEffect, useRef, useState } from 'react';
import { ConversationMessage } from '../api/messages/conversations';
import { CircleChannelMessage } from '../api/messages/circles';
import { getMessagesWebSocketUrl } from '../api/messages/socketConfig';
import { useUTStore } from '../storage/store/tstore';
import { findIncomingCircleChannelMessage, findIncomingMessage } from './messageMapping';

export type SocketStatus = 'idle' | 'connecting' | 'connected' | 'error';

export function useMessagesSocket(
    enabled: boolean,
    onMessage: (message: ConversationMessage | CircleChannelMessage) => void,
    onSendError: (message: string) => void,
    onDisconnect: () => void,
) {
    const userToken = useUTStore(state => state.userToken);
    const [status, setStatus] = useState<SocketStatus>('idle');
    const [retryCount, setRetryCount] = useState(0);
    const socketRef = useRef<WebSocket | null>(null);
    // Kept in a ref so a new handler identity never tears down the connection.
    const onMessageRef = useRef(onMessage);
    onMessageRef.current = onMessage;
    const onSendErrorRef = useRef(onSendError);
    onSendErrorRef.current = onSendError;
    const onDisconnectRef = useRef(onDisconnect);
    onDisconnectRef.current = onDisconnect;

    useEffect(() => {
        if (!enabled || !userToken) {
            setStatus('idle');
            return;
        }

        setStatus('connecting');
        const socket = new WebSocket(getMessagesWebSocketUrl(), [], {
            headers: { Authorization: `Bearer ${userToken}` },
        });
        socketRef.current = socket;

        socket.onopen = () => setStatus('connected');
        socket.onerror = error => {
            if (socketRef.current !== socket) return;
            console.warn('Direct messaging socket error', error);
            setStatus('error');
            onDisconnectRef.current();
        };
        socket.onclose = () => {
            if (socketRef.current === socket) {
                setStatus('error');
                onDisconnectRef.current();
            }
        };
        socket.onmessage = event => {
            if (socketRef.current !== socket) return;
            try {
                const payload = JSON.parse(event.data);
                if (payload?.event === 'error') {
                    onSendErrorRef.current(typeof payload.data?.message === 'string' ? payload.data.message : 'Messaging server error');
                    return;
                }
                const incoming = findIncomingMessage(payload) ?? findIncomingCircleChannelMessage(payload);
                if (!incoming) {
                    console.warn('Ignoring unrecognized direct-message socket frame', {
                        event: payload?.event,
                        keys: payload && typeof payload === 'object' ? Object.keys(payload) : [],
                        dataKeys: payload?.data && typeof payload.data === 'object' ? Object.keys(payload.data) : [],
                    });
                    return;
                }
                onMessageRef.current(incoming);
            } catch (error) {
                console.warn('Could not parse messaging socket event', error);
            }
        };

        return () => {
            if (socketRef.current === socket) socketRef.current = null;
            socket.close();
        };
    }, [enabled, retryCount, userToken]);

    return { socketRef, status, reconnect: () => setRetryCount(count => count + 1) };
}
