import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import MessagesScreen from '../screens/MessagesScreen';
import { getConversationMessages, getConversations, getDirectMessages, sendFirstDirectMessage } from '../services/api/messages/conversations';
import type { ConversationMessage } from '../services/api/messages/conversations';
import type { CircleChannelMessage } from '../services/api/messages/circles';
import { getCircles } from '../services/api/messages/circles';
import { MessagesConnectionProvider } from '../services/messages/MessagesConnection';

function ScreenWithConnection(screenProps: React.ComponentProps<typeof MessagesScreen>) {
    return <MessagesConnectionProvider><MessagesScreen {...screenProps} /></MessagesConnectionProvider>;
}

const mockSend = jest.fn();
const mockClose = jest.fn();
const mockReconnect = jest.fn();
let mockWidth = 375;
let mockIsFocused = true;
let mockIncoming: (message: ConversationMessage | CircleChannelMessage) => void;
let mockSendError: (message: string) => void;
let mockDisconnect: () => void;
jest.mock('react-native', () => {
    const actual = jest.requireActual('react-native');
    const mocked = Object.create(actual);
    Object.defineProperty(mocked, 'useWindowDimensions', {
        value: () => ({ width: mockWidth, height: 812, scale: 1, fontScale: 1 }),
    });
    return mocked;
});
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockIsFocused }));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('react-native-reanimated', () => {
    const transition = { duration: () => undefined };
    return {
        __esModule: true, default: { View: require('react-native').View },
        SlideInLeft: transition, SlideInRight: transition, SlideOutLeft: transition, SlideOutRight: transition,
        runOnJS: (fn: unknown) => fn, useSharedValue: (value: number) => ({ value }),
    };
});
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'GestureDetector',
    Gesture: { Pan: () => {
        const gesture: Record<string, () => unknown> = {};
        ['activeOffsetX', 'failOffsetX', 'failOffsetY', 'onTouchesDown', 'onBegin', 'onEnd'].forEach(name => {
            gesture[name] = () => gesture;
        });
        return gesture;
    } },
}));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../services/storage/store/cUserStore', () => ({
    useCUserStore: (selector: (value: object) => unknown) => selector({ userId: 'me', username: 'me', displayName: 'Me' }),
}));
jest.mock('../services/api/messages/conversations', () => ({
    getConversations: jest.fn(), getConversationMessages: jest.fn(), getDirectMessages: jest.fn(), sendFirstDirectMessage: jest.fn(),
}));
jest.mock('../services/api/media', () => ({ pickAttachments: jest.fn(), uploadAttachments: jest.fn(), getUploadErrorMessage: jest.fn() }));
jest.mock('../services/api/messages/circles', () => ({
    getCircles: jest.fn().mockResolvedValue([]), getCircleFolders: jest.fn().mockResolvedValue([]),
    buildCircleLayout: (circles: { id: string }[]) => circles.map(circle => ({ type: 'circle', id: circle.id })),
    getCircleChannels: jest.fn().mockResolvedValue({ categories: [], channels: [{ id: 'channel-1', name: 'general' }] }),
    getCircleChannelMessages: jest.fn().mockResolvedValue({ messages: [], has_more: false, next_before: null, next_before_id: null }),
}));
jest.mock('../services/messages/useMessagesSocket', () => ({
    useMessagesSocket: (_enabled: boolean, onMessage: typeof mockIncoming, onError: typeof mockSendError, onDisconnect: typeof mockDisconnect) => {
        mockIncoming = onMessage;
        mockSendError = onError;
        mockDisconnect = onDisconnect;
        return { socketRef: { current: { readyState: 1, send: mockSend, close: mockClose } }, status: 'connected', reconnect: mockReconnect };
    },
}));
jest.mock('../components/messages/useCircleDrawer', () => ({
    useCircleDrawer: () => ({ closeDrawer: jest.fn(), openDrawer: jest.fn(), openGesture: {}, dragGesture: {}, style: {} }),
}));
jest.mock('../components/messages/useCircleDetails', () => () => ({ details: null, save: jest.fn() }));
jest.mock('../components/messages/ChatView', () => 'ChatView');
jest.mock('../components/messages/DirectInbox', () => 'DirectInbox');
jest.mock('../components/messages/CircleChannelList', () => 'CircleChannelList');
jest.mock('../components/messages/CircleDrawer', () => 'CircleDrawer');
jest.mock('../components/messages/CircleHeader', () => 'CircleHeader');
jest.mock('../components/messages/CircleEditDialog', () => 'CircleEditDialog');
jest.mock('../components/messages/CircleProfileSheet', () => 'CircleProfileSheet');
jest.mock('../components/messages/CircleMembersDialog', () => 'CircleMembersDialog');
jest.mock('../components/messages/CircleManager', () => 'CircleManager');
jest.mock('../components/messages/CircleNameDialog', () => 'CircleNameDialog');
jest.mock('../components/messages/CircleRail', () => 'CircleRail');

const target = { userId: 'other', username: 'sam', displayName: 'Sam', requestId: 'one' };
const message = {
    id: 'message-1', conversation_id: 'conversation-1', sender_id: 'me', content: 'Hello',
    is_deleted: false, is_edited: false, created_at: '2026-01-01T00:00:00Z',
};
const missing = { isAxiosError: true, response: { status: 404, data: { code: 'direct_conversation_not_found' } } };
const props = {
    onOpenSidebar: jest.fn(), onNavigationBarVisibilityChange: jest.fn(), bottomBarVisible: true,
    route: { params: { directTarget: target } },
};
const chat = (renderer: ReactTestRenderer.ReactTestRenderer) => renderer.root.findByType('ChatView' as any);

beforeEach(() => {
    jest.clearAllMocks();
    mockWidth = 375;
    mockIsFocused = true;
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(getConversations).mockResolvedValue({ conversations: [], next_cursor: null });
    jest.mocked(getConversationMessages).mockResolvedValue({ messages: [], next_cursor: null });
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

it.each([375, 1000])('opens the profile chat directly at width %i and returns to its origin', async width => {
    mockWidth = width;
    jest.mocked(getDirectMessages).mockReturnValue(new Promise(() => {}));
    const goBack = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} onBackToOrigin={goBack} />); });
    expect(chat(renderer!).props.title).toBe('Sam');
    expect(chat(renderer!).props.loading).toBe(true);
    expect(chat(renderer!).props.backLabel).toBe('Go back');
    expect(renderer!.root.findAllByType('DirectInbox' as any)).toHaveLength(0);
    expect(renderer!.root.findAllByType('CircleDrawer' as any)).toHaveLength(0);
    expect(getCircles).not.toHaveBeenCalled();
    await act(() => chat(renderer!).props.onBack());
    expect(goBack).toHaveBeenCalledTimes(1);
    await act(() => renderer!.unmount());
});

it('refreshes the inbox when the Messages tab regains focus', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} route={undefined} />); });
    expect(getConversations).toHaveBeenCalledTimes(1);
    mockIsFocused = false;
    await act(async () => renderer!.update(<ScreenWithConnection {...props} route={undefined} />));
    mockIsFocused = true;
    await act(async () => renderer!.update(<ScreenWithConnection {...props} route={undefined} />));
    expect(getConversations).toHaveBeenCalledTimes(2);
    await act(() => renderer!.unmount());
});

it('opens an existing conversation with its messages', async () => {
    jest.mocked(getDirectMessages).mockResolvedValue({ conversation_id: 'conversation-1', messages: [message], next_cursor: null });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    expect(getDirectMessages).toHaveBeenCalledWith('other');
    expect(chat(renderer!).props.title).toBe('Sam');
    expect(chat(renderer!).props.messages.map((item: { id: string }) => item.id)).toEqual(['message-1']);
    expect(chat(renderer!).props.composer.connection.status).toBe('connected');
    await act(() => renderer!.unmount());
});

it('shows the first message pending without reopening the chat, then acknowledges it', async () => {
    jest.mocked(getDirectMessages).mockRejectedValue(missing);
    let resolveSend!: (value: { conversation_id: string; message: typeof message }) => void;
    jest.mocked(sendFirstDirectMessage).mockReturnValue(new Promise(done => { resolveSend = done; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    const originalChat = chat(renderer!);
    const listKey = originalChat.props.listKey;
    expect(chat(renderer!).props.composer.connection).toBeUndefined();
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(() => { chat(renderer!).props.composer.onSend(); chat(renderer!).props.composer.onSend(); });
    expect(sendFirstDirectMessage).toHaveBeenCalledTimes(1);
    expect(chat(renderer!).props.messages[0]).toMatchObject({ body: 'Hello', deliveryStatus: 'sending' });
    expect(chat(renderer!).props.composer.value).toBe('');
    await act(async () => resolveSend({ conversation_id: 'conversation-1', message }));
    expect(chat(renderer!)).toBe(originalChat);
    expect(chat(renderer!).props.listKey).toBe(listKey);
    expect(chat(renderer!).props.messages.map((item: { id: string }) => item.id)).toEqual(['message-1']);
    expect(chat(renderer!).props.messages[0].deliveryStatus).toBeUndefined();
    await act(() => chat(renderer!).props.composer.onChangeText('Next'));
    await act(() => chat(renderer!).props.composer.onSend());
    expect(mockSend).toHaveBeenCalledTimes(1);
    await act(() => renderer!.unmount());
});

it('marks a rejected or unacknowledged first message as failed', async () => {
    jest.useFakeTimers();
    jest.mocked(getDirectMessages).mockRejectedValue(missing);
    jest.mocked(sendFirstDirectMessage).mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(new Promise(() => {}));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(async () => chat(renderer!).props.composer.onSend());
    expect(chat(renderer!).props.messages[0]).toMatchObject({ body: 'Hello', deliveryStatus: 'failed' });
    expect(chat(renderer!).props.error).toBeNull();
    await act(() => chat(renderer!).props.composer.onChangeText('Another'));
    await act(() => chat(renderer!).props.composer.onSend());
    expect(chat(renderer!).props.messages[1].deliveryStatus).toBe('sending');
    await act(() => jest.advanceTimersByTime(15000));
    expect(chat(renderer!).props.messages[1]).toMatchObject({ body: 'Another', deliveryStatus: 'failed' });
    expect(chat(renderer!).props.composer.disabled).toBe(false);
    await act(() => renderer!.unmount());
});

it('reconciles a late first-message acknowledgment after a timeout', async () => {
    jest.useFakeTimers();
    jest.mocked(getDirectMessages).mockRejectedValue(missing);
    let resolveSend!: (value: { conversation_id: string; message: typeof message }) => void;
    jest.mocked(sendFirstDirectMessage).mockReturnValue(new Promise(done => { resolveSend = done; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(() => chat(renderer!).props.composer.onSend());
    await act(() => jest.advanceTimersByTime(15000));
    expect(chat(renderer!).props.messages[0].deliveryStatus).toBe('failed');
    await act(async () => resolveSend({ conversation_id: 'conversation-1', message }));
    expect(chat(renderer!).props.messages).toHaveLength(1);
    expect(chat(renderer!).props.messages[0].id).toBe('message-1');
    expect(chat(renderer!).props.messages[0].deliveryStatus).toBeUndefined();
    await act(() => renderer!.unmount());
});

it('serializes socket sends and marks each one acknowledged or failed', async () => {
    jest.mocked(getDirectMessages).mockResolvedValue({ conversation_id: 'conversation-1', messages: [], next_cursor: null });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(() => chat(renderer!).props.composer.onSend());
    await act(() => chat(renderer!).props.composer.onChangeText('Another'));
    await act(() => chat(renderer!).props.composer.onSend());
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(chat(renderer!).props.messages.map((item: { deliveryStatus: string }) => item.deliveryStatus)).toEqual(['sending', 'sending']);
    await act(() => mockIncoming(message));
    expect(mockSend).toHaveBeenCalledTimes(2);
    expect(chat(renderer!).props.messages[0].deliveryStatus).toBeUndefined();
    await act(() => mockSendError('forbidden'));
    expect(chat(renderer!).props.messages[1]).toMatchObject({ body: 'Another', deliveryStatus: 'failed' });
    expect(chat(renderer!).props.error).toBeNull();
    await act(() => renderer!.unmount());
});

it('fails pending socket messages on timeout or disconnect', async () => {
    jest.useFakeTimers();
    jest.mocked(getDirectMessages).mockResolvedValue({ conversation_id: 'conversation-1', messages: [], next_cursor: null });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(() => chat(renderer!).props.composer.onSend());
    await act(() => jest.advanceTimersByTime(15000));
    expect(chat(renderer!).props.messages[0].deliveryStatus).toBe('failed');
    expect(mockClose).toHaveBeenCalledTimes(1);
    expect(mockReconnect).toHaveBeenCalledTimes(1);
    await act(() => chat(renderer!).props.composer.onChangeText('Again'));
    await act(() => chat(renderer!).props.composer.onSend());
    await act(() => mockDisconnect());
    expect(chat(renderer!).props.messages[1].deliveryStatus).toBe('failed');
    await act(() => renderer!.unmount());
});

it('shows a failure when the socket throws while sending', async () => {
    jest.mocked(getDirectMessages).mockResolvedValue({ conversation_id: 'conversation-1', messages: [], next_cursor: null });
    mockSend.mockImplementationOnce(() => { throw new Error('socket closed'); });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(() => chat(renderer!).props.composer.onSend());
    expect(chat(renderer!).props.messages[0]).toMatchObject({ body: 'Hello', deliveryStatus: 'failed' });
    expect(chat(renderer!).props.error).toBeNull();
    await act(() => renderer!.unmount());
});

it('applies the same pending and acknowledgment behavior to circle messages', async () => {
    jest.mocked(getCircles).mockResolvedValueOnce([{
        id: 'circle-1', owner_id: 'me', name: 'Circle', is_animated_icon: false,
        joined_at: '2026-01-01T00:00:00Z', display_order: 0, folder_id: null,
    }]);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} route={undefined} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(() => chat(renderer!).props.composer.onSend());
    expect(chat(renderer!).props.messages[0].deliveryStatus).toBe('sending');
    await act(() => mockIncoming({
        id: 'circle-message', channel_id: 'channel-1', content: 'Hello',
        sender: { user_id: 'me', username: 'me', is_member: true },
        is_deleted: false, is_edited: false, is_pinned: false, created_at: '2026-01-01T00:00:00Z',
    }));
    expect(chat(renderer!).props.messages).toHaveLength(1);
    expect(chat(renderer!).props.messages[0]).toMatchObject({ id: 'circle-message', body: 'Hello' });
    expect(chat(renderer!).props.messages[0].deliveryStatus).toBeUndefined();
    await act(() => renderer!.unmount());
});

it('surfaces unrelated lookup errors and retries instead of creating a conversation', async () => {
    jest.mocked(getDirectMessages).mockRejectedValueOnce({ isAxiosError: true, response: { status: 404, data: { code: 'user_not_found' } } }).mockRejectedValueOnce(missing);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    expect(chat(renderer!).props.error).toMatch(/couldn’t open/);
    expect(chat(renderer!).props.composer.disabled).toBe(true);
    expect(sendFirstDirectMessage).not.toHaveBeenCalled();
    await act(async () => chat(renderer!).props.onRetry());
    expect(chat(renderer!).props.error).toBeNull();
    expect(chat(renderer!).props.composer.disabled).toBe(false);
    await act(() => renderer!.unmount());
});

it('ignores a lookup that resolves after navigating back', async () => {
    let resolve!: (value: { conversation_id: string; messages: typeof message[]; next_cursor: null }) => void;
    jest.mocked(getDirectMessages).mockReturnValue(new Promise(done => { resolve = done; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.onBack());
    await act(async () => resolve({ conversation_id: 'conversation-1', messages: [message], next_cursor: null }));
    expect(renderer!.root.findAllByType('ChatView' as any)).toHaveLength(0);
    await act(() => renderer!.unmount());
});

it('keeps a newly sent conversation when an older inbox request finishes', async () => {
    let resolveInbox!: (value: { conversations: []; next_cursor: null }) => void;
    jest.mocked(getConversations).mockReturnValue(new Promise(done => { resolveInbox = done; }));
    jest.mocked(getDirectMessages).mockRejectedValue(missing);
    jest.mocked(sendFirstDirectMessage).mockResolvedValue({ conversation_id: 'conversation-1', message });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(async () => chat(renderer!).props.composer.onSend());
    await act(async () => resolveInbox({ conversations: [], next_cursor: null }));
    await act(() => chat(renderer!).props.onBack());
    expect(renderer!.root.findByType('DirectInbox' as any).props.conversations.map((item: { id: string }) => item.id)).toEqual(['conversation-1']);
    await act(() => renderer!.unmount());
});

it('does not open an old conversation when its first send resolves after switching targets', async () => {
    let resolveSend!: (value: { conversation_id: string; message: typeof message }) => void;
    jest.mocked(getDirectMessages).mockRejectedValue(missing);
    jest.mocked(sendFirstDirectMessage).mockReturnValue(new Promise(done => { resolveSend = done; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ScreenWithConnection {...props} />); });
    await act(() => chat(renderer!).props.composer.onChangeText('Hello'));
    await act(() => chat(renderer!).props.composer.onSend());
    await act(async () => renderer!.update(<ScreenWithConnection {...props} route={{ params: { directTarget: {
        userId: 'another', username: 'lee', displayName: 'Lee', requestId: 'two',
    } } }} />));
    await act(async () => resolveSend({ conversation_id: 'conversation-1', message }));
    expect(chat(renderer!).props.title).toBe('Lee');
    expect(chat(renderer!).props.messages).toEqual([]);
    await act(() => renderer!.unmount());
});
