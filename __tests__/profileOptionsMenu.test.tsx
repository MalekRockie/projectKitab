import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, Modal, Pressable } from 'react-native';
import ProfileOptionsMenu from '../components/profile/ProfileOptionsMenu';
import { privateApi } from '../services/api/base';

const mockToggleMute = jest.fn();
const mockToggleBlock = jest.fn();
jest.mock('../hooks/useUserModeration', () => ({
    useUserModeration: () => ({
        blocked: false,
        muted: false,
        toggleMute: mockToggleMute,
        toggleBlock: mockToggleBlock,
    }),
}));
jest.mock('../services/api/base', () => ({
    privateApi: { post: jest.fn().mockResolvedValue({ data: {} }) },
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

it('offers mute, block and a user report in one profile menu', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
        renderer = ReactTestRenderer.create(
            <ProfileOptionsMenu userId="user-123" username="author" isBlocked={false} isMuted={false} />,
        );
    });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Profile options' }).props.onPress(); });
    const action = (label: string) => renderer!.root.findAllByType(Pressable).find(node =>
        node.findAllByProps({ children: label }).length > 0);

    await act(() => { action('Mute user')!.props.onPress(); });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Profile options' }).props.onPress(); });
    await act(() => { action('Block user')!.props.onPress(); });
    expect(mockToggleMute).toHaveBeenCalledTimes(1);
    expect(mockToggleBlock).toHaveBeenCalledTimes(1);
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Profile options' }).props.onPress(); });
    await act(() => { action('Report user')!.props.onPress(); });
    await act(() => { action('Impersonation')!.props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Submit report' }).props.onPress(); });
    expect(privateApi.post).toHaveBeenCalledWith('/api/p/v1/reports', {
        target_type: 'USER',
        target_id: 'user-123',
        category: 'IMPERSONATION',
    });
    expect(renderer!.root.findAllByType(Modal)[1].props.visible).toBe(false);
    expect(alert).toHaveBeenCalledWith('Report submitted', expect.any(String));
    alert.mockRestore();
    await act(() => { renderer!.unmount(); });
});

it('keeps the user report form open when submission fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.mocked(privateApi.post).mockRejectedValueOnce(new Error('Network failure'));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
        renderer = ReactTestRenderer.create(
            <ProfileOptionsMenu userId="user-123" username="author" isBlocked={false} isMuted={false} />,
        );
    });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Profile options' }).props.onPress(); });
    const action = (label: string) => renderer!.root.findAllByType(Pressable).find(node =>
        node.findAllByProps({ children: label }).length > 0);
    await act(() => { action('Report user')!.props.onPress(); });
    await act(() => { action('Spam or scam')!.props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Submit report' }).props.onPress(); });
    expect(alert).toHaveBeenCalledWith('Could not submit report', 'Please try again.');
    expect(renderer!.root.findAllByType(Modal)[1].props.visible).toBe(true);
    expect(renderer!.root.findByProps({ accessibilityLabel: 'Submit report' }).props.disabled).toBe(false);
    alert.mockRestore();
    await act(() => { renderer!.unmount(); });
});
