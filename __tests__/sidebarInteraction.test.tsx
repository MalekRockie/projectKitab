import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Dimensions, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { Sidebar } from '../components/sidebar/Sidebar';
import { HomeScreen } from '../screens/HomeScreen';

let mockIsFocused = true;
const mockTimelineUnmount = jest.fn();
const mockUpdateProfile = jest.fn();
let mockUser = { userId: 'user-1', username: 'test', profilePic: '', updateProfile: mockUpdateProfile };
const mockGetAccount = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useIsFocused: () => mockIsFocused }));
jest.mock('react-native-vector-icons/Entypo', () => 'Icon');
jest.mock('react-native-vector-icons/Feather', () => 'Icon');
jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: require('react-native').View },
    useSharedValue: (value: number) => require('react').useRef({ value }).current,
    useAnimatedStyle: (callback: () => unknown) => callback(),
    withTiming: (value: number) => value,
    runOnJS: (callback: unknown) => callback,
}));
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'GestureDetector',
    Gesture: {
        Pan: () => {
            const gesture: Record<string, any> = {};
            ['activeOffsetX', 'failOffsetY', 'onBegin', 'onChange', 'onEnd', 'onFinalize'].forEach(name => {
                gesture[name] = (value: unknown) => { gesture[`${name}Value`] = value; return gesture; };
            });
            return gesture;
        },
    },
}));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../components/common/BottomNavigationBar', () => ({ updateNavigationBarScroll: () => ({ distance: 0 }) }));
jest.mock('../screens/TimelineScreen', () => ({
    TimelineScreen: () => {
        require('react').useEffect(() => () => mockTimelineUnmount(), []);
        return require('react').createElement('Timeline');
    },
}));
jest.mock('../services/storage/store/cUserStore', () => ({ useCUserStore: (selector: (state: object) => unknown) => selector(mockUser) }));
jest.mock('../services/api/user/currentUser', () => ({ getAccount: () => mockGetAccount() }));
jest.mock('../services/api/media', () => ({
    resolveMediaUrl: (url?: string | null) => url?.startsWith('/') ? `https://api.test${url}` : url ?? '',
}));
jest.mock('../services/api/auth/auth', () => ({ Logout: jest.fn() }));
jest.mock('../components/MenuButton/DropDownMenu.jsx', () => ({ DropdownMenu: () => null }));

beforeEach(() => {
    mockUser = { userId: 'user-1', username: 'test', profilePic: '', updateProfile: mockUpdateProfile };
    mockUpdateProfile.mockReset();
    mockGetAccount.mockReset().mockResolvedValue(null);
});

it('loads the account avatar and uses the cached image with a fallback', async () => {
    mockGetAccount.mockResolvedValue({ id: 'user-1', avatar_url: '/local-media/avatar' });
    const props = { visible: false, onClose: jest.fn(), onOpen: jest.fn(), sidebarOffset: { value: 400 }, onNavigateTab: jest.fn() };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<Sidebar {...props} />); });
    expect(mockUpdateProfile).toHaveBeenCalledWith({ profilePic: 'https://api.test/local-media/avatar' });
    expect(renderer!.root.findByType(Image).props.source).toEqual(require('../icons/avatarB.png'));

    mockUser.profilePic = 'https://api.test/local-media/avatar';
    await act(() => { renderer!.update(<Sidebar {...props} />); });
    const avatar = renderer!.root.findByType(Image);
    expect(avatar.props.source).toEqual({ uri: mockUser.profilePic, cache: 'force-cache' });
    await act(() => { avatar.props.onError(); });
    expect(renderer!.root.findByType(Image).props.source).not.toEqual({ uri: mockUser.profilePic, cache: 'force-cache' });
    mockUser.profilePic = 'https://api.test/local-media/new-avatar';
    await act(() => { renderer!.update(<Sidebar {...props} />); });
    expect(renderer!.root.findByType(Image).props.source).toEqual({ uri: mockUser.profilePic, cache: 'force-cache' });
    await act(() => { renderer!.unmount(); });
});

it('ignores an account response belonging to a different user', async () => {
    mockGetAccount.mockResolvedValue({ id: 'other-user', avatar_url: '/local-media/other' });
    const props = { visible: false, onClose: jest.fn(), onOpen: jest.fn(), sidebarOffset: { value: 400 }, onNavigateTab: jest.fn() };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(async () => { renderer = ReactTestRenderer.create(<Sidebar {...props} />); });
    expect(mockUpdateProfile).not.toHaveBeenCalled();
    await act(() => { renderer!.unmount(); });
});

it('does not replace a newer avatar with a late account response', async () => {
    let finish!: (account: object) => void;
    mockGetAccount.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    const props = { visible: false, onClose: jest.fn(), onOpen: jest.fn(), sidebarOffset: { value: 400 }, onNavigateTab: jest.fn() };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<Sidebar {...props} />); });
    mockUser.profilePic = 'https://api.test/local-media/updated';
    await act(() => { renderer!.update(<Sidebar {...props} />); });
    await act(async () => { finish({ id: 'user-1', avatar_url: '/local-media/old' }); });
    expect(mockUpdateProfile).not.toHaveBeenCalled();
    await act(() => { renderer!.unmount(); });
});

it('passes touches through the wrapper while retaining the open backdrop', async () => {
    const onClose = jest.fn();
    const props = { visible: false, onClose, onOpen: jest.fn(), sidebarOffset: { value: 400 }, onNavigateTab: jest.fn() };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<Sidebar {...props} />); });
    expect(renderer!.root.findAllByProps({ pointerEvents: 'box-none' }).length).toBeGreaterThan(0);
    await act(() => { renderer!.update(<Sidebar {...props} visible />); });
    const backdrop = renderer!.root.findAllByProps({ pointerEvents: 'auto' }).find(node => typeof node.props.onPress === 'function');
    expect(backdrop).toBeDefined();
    await act(() => { backdrop!.props.onPress(); });
    expect(onClose).toHaveBeenCalled();
});

it('swipes between timeline tabs and opens the sidebar beyond the rightmost tab', async () => {
    mockTimelineUnmount.mockClear();
    const onOpenSidebar = jest.fn();
    const width = Dimensions.get('window').width;
    let renderer: ReactTestRenderer.ReactTestRenderer;
    const props = { onOpenSidebar, sidebarOffset: { value: width } as any, onNavigationBarVisibilityChange: jest.fn() };
    await act(() => { renderer = ReactTestRenderer.create(<HomeScreen {...props} />); });
    let detector = renderer!.root.findByType('GestureDetector' as any);
    expect(detector.findByProps({ testID: 'home-swipe-viewport' }).props.collapsable).toBe(false);
    let gesture = detector.props.gesture;
    expect(gesture.failOffsetYValue).toEqual([-5, 5]);
    expect(renderer!.root.findAllByType('Timeline' as any)).toHaveLength(2);
    await act(() => {
        gesture.onBeginValue();
        gesture.onChangeValue({ translationX: width * 0.75 });
        gesture.onEndValue({ velocityX: 0 });
    });
    const following = renderer!.root.findAllByProps({ children: 'Following' }).find(node => node.props.style);
    expect(StyleSheet.flatten(following!.props.style).fontWeight).toBe('600');
    await act(() => { mockIsFocused = false; renderer!.update(<HomeScreen {...props} />); });
    await act(() => { mockIsFocused = true; renderer!.update(<HomeScreen {...props} />); });
    expect(mockTimelineUnmount).not.toHaveBeenCalled();
    const retainedFollowing = renderer!.root.findAllByProps({ children: 'Following' }).find(node => node.props.style);
    expect(StyleSheet.flatten(retainedFollowing!.props.style).fontWeight).toBe('600');
    detector = renderer!.root.findByType('GestureDetector' as any);
    expect(detector.props.gesture).toBe(gesture);
    gesture = detector.props.gesture;
    await act(() => {
        gesture.onBeginValue();
        gesture.onChangeValue({ translationX: -width * 0.75 });
        gesture.onEndValue({ velocityX: 0 });
    });
    await act(() => {
        gesture.onBeginValue();
        gesture.onChangeValue({ translationX: -width * 0.7 });
        gesture.onEndValue({ velocityX: 0 });
    });
    expect(onOpenSidebar).toHaveBeenCalledTimes(1);
    await act(() => { renderer!.unmount(); });
});

it('moves the timeline indicator with the pager on swipes and taps', async () => {
    const width = Dimensions.get('window').width;
    const props = { onOpenSidebar: jest.fn(), sidebarOffset: { value: width } as any, onNavigationBarVisibilityChange: jest.fn() };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<HomeScreen {...props} />); });
    const tabs = renderer!.root.findAllByType(TouchableOpacity).filter(node => node.props.accessibilityRole === 'tab');
    await act(() => {
        tabs[0].props.onLayout({ nativeEvent: { layout: { x: 100, width: 90 } } });
        tabs[1].props.onLayout({ nativeEvent: { layout: { x: 190, width: 70 } } });
    });
    const indicator = () => StyleSheet.flatten(renderer!.root.findByProps({ testID: 'timeline-tab-indicator' }).props.style);
    expect(indicator()).toMatchObject({ opacity: 1, width: 70, transform: [{ translateX: 190 }] });

    const gesture = renderer!.root.findByType('GestureDetector' as any).props.gesture;
    await act(() => {
        gesture.onBeginValue();
        gesture.onChangeValue({ translationX: width * 0.5 });
        renderer!.update(<HomeScreen {...props} />);
    });
    expect(indicator()).toMatchObject({ width: 80, transform: [{ translateX: 145 }] });
    await act(() => {
        gesture.onEndValue({ velocityX: 0 });
        renderer!.update(<HomeScreen {...props} />);
    });
    expect(indicator()).toMatchObject({ width: 70, transform: [{ translateX: 190 }] });
    await act(() => { tabs[0].props.onPress(); });
    expect(indicator()).toMatchObject({ width: 90, transform: [{ translateX: 100 }] });
    await act(() => {
        gesture.onBeginValue();
        gesture.onChangeValue({ translationX: width * 0.5 });
        renderer!.update(<HomeScreen {...props} />);
    });
    expect(indicator()).toMatchObject({ width: 90, transform: [{ translateX: 100 }] });
    await act(() => {
        gesture.onEndValue({ velocityX: 0 });
        tabs[0].props.onLayout({ nativeEvent: { layout: { x: 80, width: 110 } } });
    });
    expect(indicator()).toMatchObject({ width: 110, transform: [{ translateX: 80 }] });
    await act(() => { renderer!.unmount(); });
});

it('keeps the active timeline tab aligned after the window width changes', async () => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions');
    dimensions.mockReturnValue({ width: 400, height: 800, scale: 1, fontScale: 1 });
    const props = { onOpenSidebar: jest.fn(), sidebarOffset: { value: 400 } as any, onNavigationBarVisibilityChange: jest.fn() };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<HomeScreen {...props} />); });
    const tabs = renderer!.root.findAllByType(TouchableOpacity).filter(node => node.props.accessibilityRole === 'tab');
    await act(() => {
        tabs[0].props.onLayout({ nativeEvent: { layout: { x: 100, width: 90 } } });
        tabs[1].props.onLayout({ nativeEvent: { layout: { x: 190, width: 70 } } });
    });
    dimensions.mockReturnValue({ width: 600, height: 800, scale: 1, fontScale: 1 });
    await act(() => { renderer!.update(<HomeScreen {...props} />); });
    await act(() => { renderer!.update(<HomeScreen {...props} />); });
    const indicator = StyleSheet.flatten(renderer!.root.findByProps({ testID: 'timeline-tab-indicator' }).props.style);
    expect(indicator).toMatchObject({ width: 70, transform: [{ translateX: 190 }] });
    await act(() => { renderer!.unmount(); });
    dimensions.mockRestore();
});
