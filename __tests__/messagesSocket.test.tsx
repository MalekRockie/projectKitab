import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { useMessagesSocket } from '../services/messages/useMessagesSocket';
import { MessagesConnectionProvider, SocketSend, useMessagesConnection } from '../services/messages/MessagesConnection';

jest.mock('../services/storage/store/tstore', () => ({
    useUTStore: (selector: (value: object) => unknown) => selector({ userToken: 'token' }),
}));
jest.mock('../services/api/messages/socketConfig', () => ({ getMessagesWebSocketUrl: () => 'ws://example.test' }));
jest.mock('../services/storage/store/cUserStore', () => ({
    useCUserStore: (selector: (value: object) => unknown) => selector({ userId: 'me' }),
}));

it('routes server errors and ignores frames from a replaced socket', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(global, 'WebSocket');
    const sockets: Array<{
        onmessage?: (event: { data: string }) => void;
        onclose?: () => void;
        close: jest.Mock;
    }> = [];
    Object.defineProperty(global, 'WebSocket', {
        configurable: true,
        value: jest.fn().mockImplementation(() => {
            const socket = { close: jest.fn() };
            sockets.push(socket);
            return socket;
        }),
    });
    const onMessage = jest.fn();
    const onError = jest.fn();
    const onDisconnect = jest.fn();
    let reconnect: () => void = () => {};
    function Harness() {
        reconnect = useMessagesSocket(true, onMessage, onError, onDisconnect).reconnect;
        return null;
    }
    let renderer: ReactTestRenderer.ReactTestRenderer;
    try {
        await act(() => { renderer = ReactTestRenderer.create(<Harness />); });
        await act(() => sockets[0].onmessage?.({ data: JSON.stringify({ event: 'error', data: { message: 'forbidden' } }) }));
        expect(onError).toHaveBeenCalledWith('forbidden');
        await act(() => reconnect());
        expect(sockets[0].close).toHaveBeenCalledTimes(1);
        await act(() => sockets[0].onmessage?.({ data: JSON.stringify({ event: 'error', data: { message: 'stale' } }) }));
        expect(onError).toHaveBeenCalledTimes(1);
        await act(() => sockets[1].onclose?.());
        expect(onDisconnect).toHaveBeenCalledTimes(1);
        await act(() => renderer!.unmount());
    } finally {
        if (descriptor) {
            Object.defineProperty(global, 'WebSocket', descriptor);
        }
    }
});

it('shares one socket and send queue across screens, including after a screen closes', async () => {
        const descriptor = Object.getOwnPropertyDescriptor(global, 'WebSocket');
        const sockets: Array<{ readyState: number; onmessage?: (event: { data: string }) => void; close: jest.Mock; send: jest.Mock }> = [];
        const constructor = Object.assign(jest.fn().mockImplementation(() => {
            const socket = { readyState: 1, close: jest.fn(), send: jest.fn() };
            sockets.push(socket);
            return socket;
        }), { OPEN: 1 });
        Object.defineProperty(global, 'WebSocket', { configurable: true, value: constructor });
        const received = jest.fn();
        const sends: Record<string, (item: SocketSend) => void> = {};
        function Consumer({ name }: { name: string }) {
            sends[name] = useMessagesConnection(received, jest.fn()).send;
            return null;
        }
        function Harness({ second }: { second: boolean }) {
            return <MessagesConnectionProvider><Consumer name="first" />{second ? <Consumer name="second" /> : null}</MessagesConnectionProvider>;
        }
        let renderer: ReactTestRenderer.ReactTestRenderer;
        try {
            await act(async () => { renderer = ReactTestRenderer.create(<Harness second />); });
            expect(sockets).toHaveLength(1);
            await act(() => {
                sends.first({ id: 'one', destination: { conversation_id: 'c' }, body: 'Hello' });
                sends.second({ id: 'two', destination: { conversation_id: 'c' }, body: 'Again' });
            });
            expect(sockets[0].send).toHaveBeenCalledTimes(1);
            await act(() => renderer!.update(<Harness second={false} />));
            expect(sockets[0].close).not.toHaveBeenCalled();
            await act(() => sockets[0].onmessage?.({ data: JSON.stringify({
                event: 'message.new', data: { id: 'server-one', conversation_id: 'c', sender_id: 'me', content: 'Hello', created_at: '2026-01-01T00:00:00Z' },
            }) }));
            expect(sockets[0].send).toHaveBeenCalledTimes(2);
            expect(received).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'server-one' }), 'one');
            await act(() => renderer!.unmount());
        } finally {
            if (descriptor) {
                Object.defineProperty(global, 'WebSocket', descriptor);
            }
        }
});
