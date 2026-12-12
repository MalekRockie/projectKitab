import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Image } from 'react-native';
import SettingsScreen from '../screens/SettingsScreen';
import { useCUserStore } from '../services/storage/store/cUserStore';
import { getAccount } from '../services/api/user/currentUser';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('@react-native-async-storage/async-storage', () =>
    require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/api/user/currentUser', () => ({ getAccount: jest.fn() }));
jest.mock('../services/api/media', () => ({
    resolveMediaUrl: (url?: string | null) => url?.startsWith('/') ? `https://api.test${url}` : url ?? '',
}));
jest.mock('../services/storage/store/useSettingsStore', () => ({
    useUserSettingsStore: (selector: (value: object) => unknown) => selector({ language: 'English', theme: 'system' }),
}));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../components/common/ScreenHeader', () => 'ScreenHeader');
jest.mock('../components/settings/SectionHeader', () => 'SectionHeader');
jest.mock('../components/settings/SettingRow', () => 'SettingRow');

beforeEach(() => {
    jest.clearAllMocks();
    useCUserStore.getState().clearProfile();
});

it('shows the account username and avatar and opens account settings', async () => {
    jest.mocked(getAccount).mockResolvedValue({ id: 'user-1', username: 'alice', avatar_url: '/local-media/avatar' });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<SettingsScreen />); });
    expect(renderer!.root.findAllByProps({ children: '@alice' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findByType(Image).props.source).toEqual({ uri: 'https://api.test/local-media/avatar', cache: 'force-cache' });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Edit profile' }).props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith('AccountSettings');
    await act(() => { renderer!.unmount(); });
});

it('falls back after an image error and uses a new avatar when the profile changes', async () => {
    useCUserStore.getState().updateProfile({ userId: 'user-1', username: 'alice', profilePic: 'https://api.test/old' });
    jest.mocked(getAccount).mockResolvedValue({ id: 'user-1', username: 'alice', avatar_url: 'https://api.test/old' });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<SettingsScreen />); });
    await act(() => { renderer!.root.findByType(Image).props.onError(); });
    expect(renderer!.root.findByType(Image).props.source).toEqual(require('../icons/avatarB.png'));
    await act(() => { useCUserStore.getState().updateProfile({ username: 'newname', profilePic: 'https://api.test/new' }); });
    expect(renderer!.root.findAllByProps({ children: '@newname' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findByType(Image).props.source).toEqual({ uri: 'https://api.test/new', cache: 'force-cache' });
    await act(() => { renderer!.unmount(); });
});

it('does not replace a newer username or avatar with a late account response', async () => {
    useCUserStore.getState().updateProfile({ userId: 'user-1', username: 'old', profilePic: 'https://api.test/old' });
    let finish!: (account: object) => void;
    jest.mocked(getAccount).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<SettingsScreen />); });
    await act(() => { useCUserStore.getState().updateProfile({ username: 'updated', profilePic: 'https://api.test/updated' }); });
    await act(async () => { finish({ id: 'user-1', username: 'old', avatar_url: 'https://api.test/old' }); });
    expect(renderer!.root.findAllByProps({ children: '@updated' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findByType(Image).props.source).toEqual({ uri: 'https://api.test/updated', cache: 'force-cache' });
    await act(() => { renderer!.unmount(); });
});

it('does not replace the signed-in user with another account', async () => {
    useCUserStore.getState().updateProfile({ userId: 'user-1', username: 'alice', profilePic: 'https://api.test/alice' });
    jest.mocked(getAccount).mockResolvedValue({ id: 'user-2', username: 'bob', avatar_url: 'https://api.test/bob' });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<SettingsScreen />); });
    expect(renderer!.root.findAllByProps({ children: '@alice' }).length).toBeGreaterThan(0);
    expect(renderer!.root.findByType(Image).props.source).toEqual({ uri: 'https://api.test/alice', cache: 'force-cache' });
    await act(() => { renderer!.unmount(); });
});

it('shows an unavailable state if no account can be loaded', async () => {
    jest.mocked(getAccount).mockResolvedValue(null);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<SettingsScreen />); });
    expect(renderer!.root.findAllByProps({ children: 'Profile unavailable' }).length).toBeGreaterThan(0);
    await act(() => { renderer!.unmount(); });
});
