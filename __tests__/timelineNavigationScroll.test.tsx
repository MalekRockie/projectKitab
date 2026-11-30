import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { useSharedValue } from 'react-native-reanimated';
import { HomeScreen } from '../screens/HomeScreen';
import { TimelineScreen } from '../screens/TimelineScreen';

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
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
            const gesture: Record<string, () => unknown> = {};
            ['activeOffsetX', 'failOffsetY', 'onBegin', 'onChange', 'onEnd'].forEach(name => {
                gesture[name] = () => gesture;
            });
            return gesture;
        },
    },
}));
jest.mock('../screens/TimelineScreen', () => ({ TimelineScreen: () => null }));

it('ignores top bounce when updating the bottom bar but responds to real scrolling', async () => {
    const onVisibilityChange = jest.fn();
    const TestHome = () => {
        const sidebarOffset = useSharedValue(400);
        return <HomeScreen onOpenSidebar={jest.fn()} sidebarOffset={sidebarOffset} onNavigationBarVisibilityChange={onVisibilityChange} />;
    };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<TestHome />);
    });
    const timeline = renderer!.root.findAllByType(TimelineScreen).find(node => node.props.tabType === 'foryou')!;
    const scroll = (offset: number) => timeline.props.onTimelineScroll(offset, 'foryou', true, true, 500);

    await act(() => { scroll(0); scroll(60); });
    expect(onVisibilityChange).toHaveBeenLastCalledWith(false);
    await act(() => { scroll(10); scroll(0); });
    expect(onVisibilityChange).toHaveBeenLastCalledWith(true);
    onVisibilityChange.mockClear();

    await act(() => { scroll(-70); scroll(-30); scroll(0); });
    expect(onVisibilityChange).not.toHaveBeenCalled();

    await act(() => { scroll(21); });
    expect(onVisibilityChange).toHaveBeenCalledWith(false);
    await act(() => { renderer!.unmount(); });
});

it('ignores bottom bounce and still reveals the bar when scrolling back up', async () => {
    const onVisibilityChange = jest.fn();
    const TestHome = () => {
        const sidebarOffset = useSharedValue(400);
        return <HomeScreen onOpenSidebar={jest.fn()} sidebarOffset={sidebarOffset} onNavigationBarVisibilityChange={onVisibilityChange} />;
    };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<TestHome />); });
    const timeline = renderer!.root.findAllByType(TimelineScreen).find(node => node.props.tabType === 'foryou')!;
    const scroll = (offset: number, max = 500) => timeline.props.onTimelineScroll(offset, 'foryou', true, true, max);

    await act(() => { scroll(400); scroll(500); });
    expect(onVisibilityChange).toHaveBeenLastCalledWith(false);
    onVisibilityChange.mockClear();
    await act(() => { scroll(570); scroll(530); scroll(500); });
    expect(onVisibilityChange).not.toHaveBeenCalled();
    await act(() => { scroll(475); });
    expect(onVisibilityChange).toHaveBeenLastCalledWith(true);
    onVisibilityChange.mockClear();
    await act(() => { scroll(0, 0); scroll(50, 0); scroll(0, 0); });
    expect(onVisibilityChange).not.toHaveBeenCalled();
    await act(() => { renderer!.unmount(); });
});
