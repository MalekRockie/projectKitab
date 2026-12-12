import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, Pressable } from 'react-native';
import { ProfileScreen } from '../screens/profileScreen';
import { getPublicProfile, toggleFollowUser } from '../services/api/user/currentUser';

const mockUpdateProfile = jest.fn();
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
    useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('../services/storage/store/cUserStore', () => ({
    useCUserStore: (selector: (state: object) => unknown) => selector({ userId: 'me', updateProfile: mockUpdateProfile }),
}));
jest.mock('../services/api/user/currentUser', () => ({
    getCurrentUser: jest.fn(), getPublicProfile: jest.fn(), toggleFollowUser: jest.fn(),
}));
jest.mock('../services/api/media', () => ({ resolveMediaUrl: (url?: string) => url ?? '' }));
jest.mock('../components/common/UserAvatar', () => ({ avatarImageSource: (_url: unknown, fallback: unknown) => fallback }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../components/common/ScreenHeader', () => 'ScreenHeader');
jest.mock('../components/profile/ProfilePostsPager', () => 'ProfilePostsPager');
jest.mock('../components/profile/ProfileOptionsMenu', () => 'ProfileOptionsMenu');
jest.mock('../components/profile/EditProfileModal', () => 'EditProfileModal');
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');

const profile = (isFollowing: boolean, followers = 3) => ({
    id: 'other', username: 'other', is_following: isFollowing, followers_count: followers, following_count: 2,
});
const findButton = (renderer: ReactTestRenderer.ReactTestRenderer, label: string) =>
    renderer.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === label);

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('toggles once, then shows the server-confirmed following state and count', async () => {
    let finish!: () => void;
    jest.mocked(getPublicProfile).mockResolvedValueOnce(profile(false)).mockResolvedValueOnce(profile(true, 4)).mockResolvedValueOnce(profile(false, 3));
    jest.mocked(toggleFollowUser)
        .mockReturnValueOnce(new Promise(resolve => { finish = () => resolve(); }))
        .mockResolvedValueOnce(undefined);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfileScreen route={{ params: { userId: 'other' } }} />); });
    const pager = renderer!.root.findByType('ProfilePostsPager' as any);
    const follow = findButton(renderer!, 'Follow')!;
    await act(() => { follow.props.onPress(); follow.props.onPress(); });
    expect(toggleFollowUser).toHaveBeenCalledTimes(1);
    expect(toggleFollowUser).toHaveBeenCalledWith('other');
    expect(findButton(renderer!, 'Follow')!.props.disabled).toBe(true);
    await act(async () => { finish(); });
    expect(findButton(renderer!, 'Unfollow')).toBeDefined();
    expect(renderer!.root.findByType('ProfilePostsPager' as any)).toBe(pager);
    expect(renderer!.root.findAllByProps({ children: 4 }).length).toBeGreaterThan(0);
    await act(async () => { await findButton(renderer!, 'Unfollow')!.props.onPress(); });
    expect(toggleFollowUser).toHaveBeenCalledTimes(2);
    expect(findButton(renderer!, 'Follow')).toBeDefined();
    expect(renderer!.root.findByType('ProfilePostsPager' as any)).toBe(pager);
    await act(() => { renderer!.unmount(); });
});

it('uses the refreshed state rather than assuming the toggle result', async () => {
    jest.mocked(getPublicProfile).mockResolvedValueOnce(profile(false)).mockResolvedValueOnce(profile(false));
    jest.mocked(toggleFollowUser).mockResolvedValueOnce(undefined);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfileScreen route={{ params: { userId: 'other' } }} />); });
    await act(async () => { await findButton(renderer!, 'Follow')!.props.onPress(); });
    expect(findButton(renderer!, 'Follow')).toBeDefined();
    expect(findButton(renderer!, 'Unfollow')).toBeUndefined();
    await act(() => { renderer!.unmount(); });
});

it('refreshes after a toggle failure without sending a second toggle', async () => {
    jest.mocked(getPublicProfile).mockResolvedValueOnce(profile(true)).mockResolvedValueOnce(profile(false, 2));
    jest.mocked(toggleFollowUser).mockRejectedValueOnce(new Error('Network failed'));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfileScreen route={{ params: { userId: 'other' } }} />); });
    await act(async () => { await findButton(renderer!, 'Unfollow')!.props.onPress(); });
    expect(Alert.alert).toHaveBeenCalledWith('Could not confirm follow status', expect.any(String));
    await act(async () => { await findButton(renderer!, 'Refresh follow status')!.props.onPress(); });
    expect(toggleFollowUser).toHaveBeenCalledTimes(1);
    expect(findButton(renderer!, 'Follow')).toBeDefined();
    expect(renderer!.root.findAllByProps({ children: 2 }).length).toBeGreaterThan(0);
    await act(() => { renderer!.unmount(); });
});

it('keeps the follow state unverified if the profile refresh fails', async () => {
    jest.mocked(getPublicProfile).mockResolvedValueOnce(profile(false)).mockResolvedValueOnce(null);
    jest.mocked(toggleFollowUser).mockResolvedValueOnce(undefined);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfileScreen route={{ params: { userId: 'other' } }} />); });
    await act(async () => { await findButton(renderer!, 'Follow')!.props.onPress(); });
    expect(findButton(renderer!, 'Refresh follow status')).toBeDefined();
    expect(findButton(renderer!, 'Unfollow')).toBeUndefined();
    expect(Alert.alert).toHaveBeenCalled();
    await act(() => { renderer!.unmount(); });
});

it('does not show follow controls on your own profile', async () => {
    jest.mocked(getPublicProfile).mockResolvedValueOnce({ id: 'me', username: 'me', is_self: true });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfileScreen route={{ params: { userId: 'me' } }} />); });
    expect(findButton(renderer!, 'Follow')).toBeUndefined();
    expect(findButton(renderer!, 'Unfollow')).toBeUndefined();
    expect(findButton(renderer!, 'Message user')).toBeUndefined();
    await act(() => { renderer!.unmount(); });
});

it('opens a direct message from another profile', async () => {
    jest.mocked(getPublicProfile).mockResolvedValueOnce(profile(false));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfileScreen route={{ params: { userId: 'other' } }} />); });
    const message = findButton(renderer!, 'Message user')!;
    expect(message).toBeDefined();
    await act(() => { message.props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith('ProfileDirectChat', {
        directTarget: { userId: 'other', username: 'other', displayName: undefined, requestId: expect.any(String) },
    });
    expect(toggleFollowUser).not.toHaveBeenCalled();
    await act(() => { renderer!.unmount(); });
});

it('does not apply an old follow result to a different profile', async () => {
    let finish!: () => void;
    jest.mocked(getPublicProfile).mockResolvedValueOnce(profile(false)).mockResolvedValueOnce({
        id: 'another', username: 'another', is_following: false, followers_count: 9,
    });
    jest.mocked(toggleFollowUser).mockReturnValueOnce(new Promise(resolve => { finish = () => resolve(); }));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<ProfileScreen route={{ params: { userId: 'other' } }} />); });
    await act(() => { findButton(renderer!, 'Follow')!.props.onPress(); });
    await act(async () => { renderer!.update(<ProfileScreen route={{ params: { userId: 'another' } }} />); });
    await act(async () => { finish(); });
    expect(findButton(renderer!, 'Follow')).toBeDefined();
    expect(getPublicProfile).toHaveBeenCalledTimes(2);
    expect(renderer!.root.findAllByProps({ children: 9 }).length).toBeGreaterThan(0);
    await act(() => { renderer!.unmount(); });
});
