import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, Modal, Pressable } from 'react-native';
import PostOptionsMenu from '../components/posts/PostOptionsMenu';
import ReportContentSheet from '../components/posts/ReportContentSheet';

jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/api/user/moderation', () => ({
    muteUser: jest.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce({}),
    unmuteUser: jest.fn(), blockUser: jest.fn(), unblockUser: jest.fn(),
}));
jest.mock('../services/api/base', () => ({
    privateApi: { put: jest.fn(), delete: jest.fn(), post: jest.fn() },
}));
jest.mock('../services/storage/store/cUserStore', () => ({
    useCUserStore: (selector: (state: object) => unknown) => selector({ userId: 'viewer' }),
}));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: require('react-native').View },
    Easing: { in: () => ({}), out: () => ({}), cubic: {} },
    interpolate: () => 1,
    runOnJS: (fn: unknown) => fn,
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useSharedValue: (value: number) => require('react').useRef({ value }).current,
    withTiming: (value: number, _: unknown, callback?: (finished: boolean) => void) => {
        callback?.(true);
        return value;
    },
}));
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'GestureDetector',
    Gesture: { Pan: () => {
        const gesture = { onStart: () => gesture, onUpdate: () => gesture, onEnd: () => gesture };
        return gesture;
    } },
}));

it('replaces the post only when the mute request succeeds', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onMuted = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = ReactTestRenderer.create(<PostOptionsMenu post={{ user_id: 'target', username: 'target' }} style={undefined} onMuted={onMuted} />);
    });
    const pressMute = async () => {
        await act(() => {
            renderer!.root.findByProps({ accessibilityLabel: 'Post options' }).props.onPress({ stopPropagation: jest.fn() });
        });
        const button = renderer!.root.findAllByType(Pressable).find(node =>
            node.findAllByProps({ children: 'Mute user' }).length > 0);
        await act(async () => { button!.props.onPress(); });
    };

    await pressMute();
    expect(alert).toHaveBeenCalledWith('Something went wrong', 'Please try again.');
    expect(onMuted).not.toHaveBeenCalled();
    await pressMute();
    expect(onMuted).toHaveBeenCalledWith({ userId: 'target', username: 'target' });
    alert.mockRestore();
    await act(() => { renderer!.unmount(); });
});

it('closes via the backdrop, handle and system request without treating events as callbacks', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<PostOptionsMenu post={{ id: 'post', user_id: 'target' }} style={undefined} onMuted={undefined} />);
    });
    const open = () => renderer!.root.findByProps({ accessibilityLabel: 'Post options' }).props.onPress({ stopPropagation: jest.fn() });
    for (const index of [0, 1]) {
        await act(() => { open(); });
        const closeButtons = renderer!.root.findAllByType(Pressable).filter(node => node.props.accessibilityLabel === 'Close post options');
        expect(closeButtons).toHaveLength(2);
        await act(() => { closeButtons[index].props.onPress({ nativeEvent: {} }); });
        expect(renderer!.root.findAllByType(Modal)[0].props.visible).toBe(false);
    }
    await act(() => { open(); });
    await act(() => { renderer!.root.findAllByType(Modal)[0].props.onRequestClose({ nativeEvent: {} }); });
    expect(renderer!.root.findAllByType(Modal)[0].props.visible).toBe(false);
    await act(() => { renderer!.unmount(); });
});

it('opens the report form after dismissing post options', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<PostOptionsMenu post={{ id: 'post-123', user_id: 'target' }} style={undefined} onMuted={undefined} />);
    });
    await act(() => {
        renderer!.root.findByProps({ accessibilityLabel: 'Post options' }).props.onPress({ stopPropagation: jest.fn() });
    });
    const reportButton = renderer!.root.findAllByType(Pressable).find(node =>
        node.findAllByProps({ children: 'Report post' }).length > 0);
    await act(() => { reportButton!.props.onPress(); });
    expect(renderer!.root.findAllByType(Modal)[0].props.visible).toBe(false);
    expect(renderer!.root.findByType(ReportContentSheet).props).toMatchObject({
        visible: true,
        targetId: 'post-123',
        targetType: 'POST',
    });
    await act(() => { renderer!.unmount(); });
});
