import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, RefreshControl } from 'react-native';
import { TimelineScreen } from '../screens/TimelineScreen';
import { muteUser, unmuteUser, blockUser } from '../services/api/user/moderation';

const mockRefresh = jest.fn().mockResolvedValue({ posts: [] });
jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/api/user/moderation', () => ({
    muteUser: jest.fn().mockResolvedValue({}),
    unmuteUser: jest.fn().mockResolvedValue({}),
    blockUser: jest.fn().mockResolvedValue({}),
    unblockUser: jest.fn().mockResolvedValue({}),
}));
jest.mock('../services/api/feed/useFeed', () => ({
    useFeed: () => ({ feedKey: 'foryou', refresh: mockRefresh, loadMore: jest.fn(), hasNext: false }),
}));
jest.mock('../services/storage/store/postStore', () => ({
    usePStore: (selector: (state: object) => unknown) => selector({ feeds: { foryou: ['first', 'second'] } }),
}));
jest.mock('../components/posts/postComp', () => {
    const ReactModule = require('react');
    const { Pressable, Text } = require('react-native');
    return ({ postId, onMuted }: { postId: string; onMuted: (user: object) => void }) => {
        const { toggleMute } = require('../hooks/useUserModeration').useUserModeration('author');
        return ReactModule.createElement(Pressable, {
            accessibilityLabel: `Mute from ${postId}`,
            onPress: async () => {
                if (await toggleMute()) onMuted({ userId: 'author', username: 'author' });
            },
        }, ReactModule.createElement(Text, null, `Post ${postId}`));
    };
});
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));

it('replaces only the selected post and restores it after undo', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<TimelineScreen onTimelineScroll={jest.fn()} />); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Mute from first' }).props.onPress(); });

    expect(muteUser).toHaveBeenCalledWith('author');
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Mute from first' })).toHaveLength(0);
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Mute from second' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Undo mute' }).length).toBeGreaterThan(0);

    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Undo mute' }).props.onPress(); });
    expect(unmuteUser).toHaveBeenCalledWith('author');
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Mute from first' }).length).toBeGreaterThan(0);

    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Mute from first' }).props.onPress(); });
    mockRefresh.mockRejectedValueOnce(new Error('Refresh failed'));
    await act(async () => {
        await expect(renderer!.root.findByType(RefreshControl).props.onRefresh()).rejects.toThrow('Refresh failed');
    });
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Undo mute' }).length).toBeGreaterThan(0);
    await act(async () => { await renderer!.root.findByType(RefreshControl).props.onRefresh(); });
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Mute from first' }).length).toBeGreaterThan(0);
    // Reset the shared state for the next test.
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Mute from first' }).props.onPress(); });
    await act(() => { renderer!.unmount(); });
});

it('offers a confirmed block and keeps the notice after a failed undo', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.mocked(unmuteUser).mockRejectedValueOnce(new Error('Failed'));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<TimelineScreen onTimelineScroll={jest.fn()} />); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Mute from first' }).props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Undo mute' }).props.onPress(); });
    expect(alert).toHaveBeenCalledWith('Something went wrong', 'Please try again.');
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Undo mute' }).length).toBeGreaterThan(0);

    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Block user' }).props.onPress(); });
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2];
    await act(async () => { await buttons?.find(button => button.text === 'Block')?.onPress?.(); });
    expect(blockUser).toHaveBeenCalledWith('author');
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock user' }).length).toBeGreaterThan(0);
    alert.mockRestore();
    await act(() => { renderer!.unmount(); });
});
