import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, FlatList, Text } from 'react-native';
import BlockedMutedScreen from '../screens/BlockedMutedScreen';
import { useSharedRestriction } from '../hooks/useUserModeration';
import { privateApi } from '../services/api/base';

const mockNavigate = jest.fn();
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (callback: () => void) => require('react').useEffect(() => mockFocused ? callback() : undefined, [callback, mockFocused]),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/api/base', () => ({
    privateApi: { get: jest.fn(), delete: jest.fn() },
}));
jest.mock('../components/common/ScreenHeader', () => 'ScreenHeader');
jest.mock('../components/common/UserAvatar', () => 'UserAvatar');
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));

const user = (id: string) => ({ id, username: id, display_name: null, avatar_url: null });
const page = (users: ReturnType<typeof user>[], next_cursor: string | null = null) => ({ data: { users, next_cursor } });

function RestrictionProbe({ id }: { id: string }) {
    const restriction = useSharedRestriction({}, { user_id: id });
    return <Text testID="restriction">{restriction ?? 'none'}</Text>;
}

beforeEach(() => {
    jest.resetAllMocks();
    mockFocused = true;
});

it('paginates separately, opens profiles, and updates shared restrictions after removal', async () => {
    jest.mocked(privateApi.get)
        .mockResolvedValueOnce(page([user('alice')], 'alice'))
        .mockResolvedValueOnce(page([user('bob')]))
        .mockResolvedValueOnce(page([user('carol')]));
    jest.mocked(privateApi.delete).mockResolvedValue({});
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = ReactTestRenderer.create(<><BlockedMutedScreen /><RestrictionProbe id="alice" /></>);
    });
    expect(renderer!.root.findByProps({ testID: 'restriction' }).props.children).toBe('blocked');
    await act(async () => { await renderer!.root.findByType(FlatList).props.onEndReached(); });
    expect(privateApi.get).toHaveBeenNthCalledWith(2, '/api/p/v1/users/me/blocked', { params: { cursor: 'alice' } });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: "View bob's profile" }).props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith('Profile', { userId: 'bob' });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Unblock alice' }).props.onPress(); });
    expect(privateApi.delete).toHaveBeenCalledWith('/api/p/v1/users/alice/block');
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock alice' })).toHaveLength(0);
    expect(renderer!.root.findByProps({ testID: 'restriction' }).props.children).toBe('none');

    await act(async () => { renderer!.root.findByProps({ accessibilityLabel: 'Muted accounts' }).props.onPress(); });
    expect(privateApi.get).toHaveBeenNthCalledWith(3, '/api/p/v1/users/me/muted', { params: {} });
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock bob' })).toHaveLength(0);
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Unmute carol' }).props.onPress(); });
    expect(privateApi.delete).toHaveBeenCalledWith('/api/p/v1/users/carol/mute');
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unmute carol' })).toHaveLength(0);
    await act(() => renderer!.unmount());
});

it('allows retrying failed loads and keeps a user when removal fails', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.mocked(privateApi.get)
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(page([user('dana')], 'dana'))
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce(page([user('eve')]));
    jest.mocked(privateApi.delete).mockRejectedValueOnce(new Error('offline'));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<BlockedMutedScreen />); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Retry loading accounts' }).props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Unblock dana' }).props.onPress(); });
    expect(alert).toHaveBeenCalledWith('Could not unblock user', 'Please try again.');
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock dana' }).length).toBeGreaterThan(0);
    await act(async () => { await renderer!.root.findByType(FlatList).props.onEndReached(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Retry loading accounts' }).props.onPress(); });
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock eve' }).length).toBeGreaterThan(0);
    await act(() => renderer!.unmount());
    alert.mockRestore();
});

it('ignores a list response that arrives after switching tabs', async () => {
    let resolveBlocked: (value: ReturnType<typeof page>) => void = () => {};
    jest.mocked(privateApi.get)
        .mockReturnValueOnce(new Promise(resolve => { resolveBlocked = resolve; }))
        .mockResolvedValueOnce(page([user('frank')]));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<BlockedMutedScreen />); });
    await act(async () => { renderer!.root.findByProps({ accessibilityLabel: 'Muted accounts' }).props.onPress(); });
    await act(async () => { resolveBlocked(page([user('grace')])); });
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unmute frank' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findAllByProps({ accessibilityLabel: "View grace's profile" })).toHaveLength(0);
    await act(() => renderer!.unmount());
});

it('refreshes the selected list after returning from a profile', async () => {
    jest.mocked(privateApi.get).mockResolvedValueOnce(page([user('heidi')])).mockResolvedValueOnce(page([]));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<BlockedMutedScreen />); });
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock heidi' }).length).toBeGreaterThan(0);
    mockFocused = false;
    await act(() => renderer!.update(<BlockedMutedScreen />));
    mockFocused = true;
    await act(async () => { renderer!.update(<BlockedMutedScreen />); });
    expect(privateApi.get).toHaveBeenCalledTimes(2);
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock heidi' })).toHaveLength(0);
    expect(renderer!.root.findAllByProps({ children: 'No blocked accounts' }).length).toBeGreaterThan(0);
    await act(() => renderer!.unmount());
});

it('removes a user when an unblock completes after switching lists', async () => {
    jest.mocked(privateApi.get)
        .mockResolvedValueOnce(page([user('ivan')]))
        .mockResolvedValueOnce(page([]))
        .mockResolvedValueOnce(page([user('ivan')]));
    let resolveRemoval: (value: object) => void = () => {};
    jest.mocked(privateApi.delete).mockReturnValueOnce(new Promise(resolve => { resolveRemoval = resolve; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<BlockedMutedScreen />); });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Unblock ivan' }).props.onPress(); });
    await act(async () => { renderer!.root.findByProps({ accessibilityLabel: 'Muted accounts' }).props.onPress(); });
    await act(async () => { renderer!.root.findByProps({ accessibilityLabel: 'Blocked accounts' }).props.onPress(); });
    await act(async () => { resolveRemoval({}); });
    expect(renderer!.root.findAllByProps({ accessibilityLabel: 'Unblock ivan' })).toHaveLength(0);
    await act(() => renderer!.unmount());
});
