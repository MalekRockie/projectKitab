import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Dimensions, PanResponder } from 'react-native';
import GalleryViewer from '../components/Media/GalleryViewer';

const mockSeek = jest.fn();
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 20 }) }));
jest.mock('react-native-pager-view', () => 'PagerView');
jest.mock('react-native-gesture-handler', () => ({ PanGestureHandler: 'PanGestureHandler' }));
jest.mock('react-native-video', () => {
    const ReactModule = require('react');
    return ReactModule.forwardRef((props, ref) => {
        ReactModule.useImperativeHandle(ref, () => ({ seek: mockSeek }));
        return ReactModule.createElement('Video', props);
    });
});
jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: require('react-native').View },
    useSharedValue: value => require('react').useRef({ value }).current,
    useAnimatedStyle: fn => fn(),
    useAnimatedGestureHandler: handlers => handlers,
    withSpring: value => value,
    withTiming: (value, _, callback) => {
        callback?.(true);
        return value;
    },
    runOnJS: fn => fn,
    interpolate: value => value,
}));

const media = [
    { id: 'video', block_type: 'video', content: 'https://example.test/video.mp4' },
    { id: 'image', block_type: 'image', content: 'https://example.test/image.jpg' },
    { id: 'other-video', block_type: 'video', content: 'https://example.test/other.mp4' },
];

beforeEach(() => {
    mockSeek.mockClear();
    jest.spyOn(PanResponder, 'create').mockImplementation(handlers => ({
        panHandlers: {
            onStartShouldSetResponder: handlers.onStartShouldSetPanResponder,
            onResponderGrant: handlers.onPanResponderGrant,
            onResponderMove: handlers.onPanResponderMove,
            onResponderRelease: handlers.onPanResponderRelease,
            onResponderTerminate: handlers.onPanResponderTerminate,
        },
    }));
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

it('allows pausing, resuming and changing audio without blocking gallery swipes', async () => {
    const onClose = jest.fn();
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<GalleryViewer mediaBlocks={media} initialIndex={0} onClose={onClose} />); });
    const videos = () => renderer.root.findAllByType('Video');
    const pager = () => renderer.root.findByType('PagerView');
    expect(videos()[0].props.paused).toBe(false);
    expect(videos()[0].props.muted).toBe(true);

    await act(() => renderer.root.findByProps({ accessibilityLabel: 'Pause video' }).props.onPress());
    expect(videos()[0].props.paused).toBe(true);
    const overlay = renderer.root.findAll(node => node.props.pointerEvents === 'none' && node.findAllByType('Icon').some(icon => icon.props.name === 'play-arrow'));
    expect(overlay.length).toBeGreaterThan(0);
    await act(() => renderer.root.findByProps({ accessibilityLabel: 'Play video' }).props.onPress());
    await act(() => renderer.root.findByProps({ accessibilityLabel: 'Unmute video' }).props.onPress());
    expect(videos()[0].props.paused).toBe(false);
    expect(videos()[0].props.muted).toBe(false);
    expect(pager().props.scrollEnabled).toBe(true);

    await act(() => pager().props.onPageSelected({ nativeEvent: { position: 1 } }));
    expect(videos()[0].props.paused).toBe(true);
    await act(() => pager().props.onPageSelected({ nativeEvent: { position: 0 } }));
    expect(videos()[0].props.paused).toBe(true);
    await act(() => renderer.root.findByProps({ accessibilityLabel: 'Play video' }).props.onPress());
    expect(videos()[0].props.paused).toBe(false);
    await act(() => pager().props.onPageSelected({ nativeEvent: { position: 2 } }));
    expect(videos()[0].props.paused).toBe(true);
    expect(videos()[1].props.paused).toBe(true);
    await act(() => videos()[0].props.onLoad({ duration: 100 }));
    expect(videos()[0].props.paused).toBe(true);

    const dismiss = renderer.root.findByType('PanGestureHandler');
    expect(dismiss.props.enabled).toBe(true);
    await act(() => dismiss.props.onGestureEvent.onEnd({ translationY: 500, velocityY: 0, translationX: 0, velocityX: 0 }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(() => renderer.unmount());
});

it('shows progress and seeks while temporarily disabling gallery gestures', async () => {
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<GalleryViewer mediaBlocks={media} initialIndex={0} onClose={jest.fn()} />); });
    const pager = () => renderer.root.findByType('PagerView');
    const dismiss = () => renderer.root.findByType('PanGestureHandler');
    const progress = () => renderer.root.findByProps({ accessibilityLabel: 'Video progress' });
    const video = renderer.root.findAllByType('Video')[0];

    await act(() => {
        video.props.onLoad({ duration: 100 });
        video.props.onProgress({ currentTime: 20 });
        progress().props.onLayout({ nativeEvent: { layout: { width: 200 } } });
    });
    expect(progress().props.accessibilityValue.now).toBe(20);
    expect(progress().props.onStartShouldSetResponder()).toBe(true);
    await act(() => progress().props.onResponderGrant({ nativeEvent: { locationX: 50 } }));
    expect(pager().props.scrollEnabled).toBe(false);
    expect(dismiss().props.enabled).toBe(false);
    await act(() => progress().props.onResponderMove({}, { dx: 50 }));
    expect(progress().props.accessibilityValue.now).toBe(50);
    await act(() => progress().props.onResponderRelease());
    expect(mockSeek).toHaveBeenCalledWith(50);
    expect(pager().props.scrollEnabled).toBe(true);
    expect(dismiss().props.enabled).toBe(true);

    await act(() => progress().props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(mockSeek).toHaveBeenLastCalledWith(55);
    await act(() => progress().props.onResponderGrant({ nativeEvent: { locationX: 180 } }));
    await act(() => progress().props.onResponderMove({}, { dx: 100 }));
    expect(progress().props.accessibilityValue.now).toBe(100);
    await act(() => progress().props.onResponderTerminate());
    expect(mockSeek).toHaveBeenCalledTimes(2);
    expect(pager().props.scrollEnabled).toBe(true);
    expect(dismiss().props.enabled).toBe(true);
    await act(() => renderer.unmount());
});

it('seeks ten seconds on double taps without toggling playback and clamps to the video', async () => {
    jest.useFakeTimers();
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<GalleryViewer mediaBlocks={media} initialIndex={0} onClose={jest.fn()} />); });
    const video = () => renderer.root.findAllByType('Video')[0];
    const tap = x => renderer.root.findByProps({ accessibilityLabel: 'Hide gallery controls' }).props.onPress({ nativeEvent: { locationX: x, locationY: 10 } });
    const right = Dimensions.get('window').width - 10;

    await act(() => {
        video().props.onLoad({ duration: 100 });
        video().props.onProgress({ currentTime: 95 });
        tap(right);
        tap(right);
    });
    expect(mockSeek).toHaveBeenLastCalledWith(100);
    expect(video().props.paused).toBe(false);
    await act(() => {
        video().props.onProgress({ currentTime: 4 });
        tap(10);
        tap(10);
    });
    expect(mockSeek).toHaveBeenLastCalledWith(0);
    expect(video().props.paused).toBe(false);
    await act(() => renderer.root.findByProps({ accessibilityLabel: 'Hide gallery controls' }).props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(mockSeek).toHaveBeenLastCalledWith(10);

    await act(() => {
        tap(right);
        jest.advanceTimersByTime(300);
    });
    expect(video().props.paused).toBe(false);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Close gallery' })).toHaveLength(0);
    await act(() => {
        renderer.root.findByProps({ accessibilityLabel: 'Show gallery controls' }).props.onPress({ nativeEvent: { locationX: right, locationY: 10 } });
        renderer.root.findByType('PagerView').props.onPageSelected({ nativeEvent: { position: 1 } });
    });
    await act(() => jest.advanceTimersByTime(300));
    await act(() => renderer.root.findByType('PagerView').props.onPageSelected({ nativeEvent: { position: 0 } }));
    expect(video().props.paused).toBe(true);
    await act(() => renderer.unmount());
});

it('toggles gallery controls on outside taps and playback only from the center', async () => {
    jest.useFakeTimers();
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<GalleryViewer mediaBlocks={media} initialIndex={0} onClose={jest.fn()} />); });
    const video = () => renderer.root.findAllByType('Video')[0];
    const size = Dimensions.get('window');
    const tap = (label, x, y) => renderer.root.findByProps({ accessibilityLabel: label }).props.onPress({ nativeEvent: { locationX: x, locationY: y } });
    const singleTap = async (label, x, y) => {
        await act(() => {
            tap(label, x, y);
            jest.advanceTimersByTime(300);
        });
    };

    await singleTap('Hide gallery controls', 10, 10);
    expect(video().props.paused).toBe(false);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Close gallery' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Video progress' })).toHaveLength(0);
    await act(() => {
        video().props.onLoad({ duration: 100 });
        video().props.onProgress({ currentTime: 20 });
        tap('Show gallery controls', size.width - 10, 10);
        tap('Show gallery controls', size.width - 10, 10);
    });
    expect(mockSeek).toHaveBeenLastCalledWith(30);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Close gallery' })).toHaveLength(0);
    await singleTap('Show gallery controls', 10, 10);
    expect(renderer.root.findByProps({ accessibilityLabel: 'Video progress' })).toBeTruthy();

    await singleTap('Hide gallery controls', size.width / 2, size.height / 2);
    expect(video().props.paused).toBe(true);
    expect(renderer.root.findByProps({ accessibilityLabel: 'Close gallery' })).toBeTruthy();
    await singleTap('Hide gallery controls', 10, 10);
    expect(video().props.paused).toBe(true);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Close gallery' })).toHaveLength(0);
    await singleTap('Show gallery controls', size.width / 2, size.height / 2);
    expect(video().props.paused).toBe(false);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Close gallery' })).toHaveLength(0);

    const pager = renderer.root.findByType('PagerView');
    await act(() => pager.props.onPageSelected({ nativeEvent: { position: 1 } }));
    expect(video().props.paused).toBe(true);
    expect(pager.props.scrollEnabled).toBe(true);
    await act(() => renderer.root.findByProps({ accessibilityLabel: 'Show gallery controls' }).props.onPress());
    expect(renderer.root.findByProps({ accessibilityLabel: 'Close gallery' })).toBeTruthy();
    await act(() => renderer.root.findByProps({ accessibilityLabel: 'Hide gallery controls' }).props.onPress());
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'Close gallery' })).toHaveLength(0);
    expect(renderer.root.findByType('PanGestureHandler').props.enabled).toBe(true);
    await act(() => renderer.unmount());
});

it('adjusts volume on hold and drag, then hides the control and restores gallery gestures', async () => {
    jest.useFakeTimers();
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<GalleryViewer mediaBlocks={media} initialIndex={0} onClose={jest.fn()} />); });
    const video = () => renderer.root.findAllByType('Video')[0];
    const audio = () => renderer.root.findByProps({ accessibilityLabel: video().props.muted ? 'Unmute video' : 'Mute video' });
    const pager = () => renderer.root.findByType('PagerView');
    const dismiss = () => renderer.root.findByType('PanGestureHandler');
    const text = value => renderer.root.findAll(node => node.type === 'Text' && React.Children.toArray(node.props.children).join('') === value);

    await act(() => {
        audio().props.onPressIn({ nativeEvent: { pageY: 400 } });
        audio().props.onLongPress();
    });
    expect(text('0%').length).toBeGreaterThan(0);
    expect(pager().props.scrollEnabled).toBe(false);
    expect(dismiss().props.enabled).toBe(false);
    await act(() => audio().props.onTouchMove({ nativeEvent: { pageY: 340 } }));
    expect(video().props.volume).toBe(0.5);
    expect(video().props.muted).toBe(false);
    await act(() => audio().props.onTouchMove({ nativeEvent: { pageY: 100 } }));
    expect(video().props.volume).toBe(1);
    await act(() => audio().props.onPressOut());
    expect(pager().props.scrollEnabled).toBe(true);
    expect(dismiss().props.enabled).toBe(true);
    expect(text('100%').length).toBeGreaterThan(0);
    await act(() => jest.advanceTimersByTime(900));
    expect(text('100%')).toHaveLength(0);
    await act(() => {
        audio().props.onPressIn({ nativeEvent: { pageY: 400 } });
        audio().props.onPress();
    });
    expect(video().props.muted).toBe(true);
    await act(() => audio().props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } }));
    expect(video().props.volume).toBe(0.1);
    expect(video().props.muted).toBe(false);
    await act(() => renderer.unmount());
});
