import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import CircleDrawer from '../components/messages/CircleDrawer';
import { useCircleDrawer } from '../components/messages/useCircleDrawer';

jest.mock('react-native-reanimated', () => ({
    __esModule: true,
    default: { View: require('react-native').View },
    useSharedValue: value => require('react').useRef({ value }).current,
    useAnimatedStyle: callback => ({ get transform() { return callback().transform; } }),
    withTiming: value => value,
    runOnJS: callback => callback,
}));

jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'GestureDetector',
    Gesture: {
        Pan: () => {
            const gesture = {};
            ['enabled', 'activeOffsetX', 'failOffsetX', 'failOffsetY', 'onStart', 'onBegin', 'onChange', 'onEnd', 'onFinalize'].forEach(name => {
                gesture[name] = value => {
                    gesture[`${name}Value`] = value;
                    return gesture;
                };
            });
            return gesture;
        },
    },
}));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../components/messages/CircleRail', () => 'CircleRail');
jest.mock('../components/messages/CircleChannelList', () => 'CircleChannelList');

let drawer;
function Harness({ enabled = true, width = 400 }) {
    drawer = useCircleDrawer(enabled, width);
    return null;
}

it('opens from any horizontal starting position and ignores failed or cancelled gestures', async () => {
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<Harness />); });
    let gesture = drawer.openGesture;
    expect(gesture.enabledValue).toBe(true);
    expect(gesture.activeOffsetXValue).toBe(18);
    expect(gesture.failOffsetXValue).toBe(-18);
    expect(gesture.failOffsetYValue).toEqual([-12, 12]);

    await act(() => gesture.onFinalizeValue({ velocityX: 1000 }, false));
    expect(drawer.open).toBe(false);
    await act(() => {
        gesture.onStartValue({ x: 250 });
        gesture.onChangeValue({ translationX: 200 });
        gesture.onFinalizeValue({ velocityX: 0 }, false);
    });
    expect(drawer.open).toBe(false);
    expect(drawer.style.transform[0].translateX).toBe(-400);

    await act(() => {
        gesture.onStartValue({ x: 250 });
        gesture.onChangeValue({ translationX: 200 });
        gesture.onFinalizeValue({ velocityX: 0 }, true);
    });
    expect(drawer.open).toBe(true);
    expect(drawer.style.transform[0].translateX).toBe(0);
    expect(drawer.openGesture.enabledValue).toBe(false);

    gesture = drawer.dragGesture;
    await act(() => {
        gesture.onBeginValue();
        gesture.onChangeValue({ translationX: -40 });
        gesture.onEndValue({ translationX: -40, velocityX: 0 });
    });
    expect(drawer.open).toBe(true);
    expect(drawer.style.transform[0].translateX).toBe(0);
    await act(() => drawer.closeDrawer());
    gesture = drawer.openGesture;
    await act(() => {
        gesture.onStartValue({ x: 120 });
        gesture.onChangeValue({ translationX: 25 });
        gesture.onFinalizeValue({ velocityX: 0 }, true);
    });
    expect(drawer.open).toBe(false);
    expect(drawer.style.transform[0].translateX).toBe(-400);
    await act(() => {
        gesture.onStartValue({ x: 120 });
        gesture.onChangeValue({ translationX: 25 });
        gesture.onFinalizeValue({ velocityX: 700 }, true);
    });
    expect(drawer.open).toBe(true);
    await act(() => drawer.closeDrawer());
    await act(() => renderer.update(<Harness enabled={false} />));
    expect(drawer.openGesture.enabledValue).toBe(false);
    await act(() => renderer.unmount());
});

it('uses the screen width for its closed position and swipe distance after resizing', async () => {
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<Harness width={320} />); });
    expect(drawer.style.transform[0].translateX).toBe(-320);
    await act(() => renderer.update(<Harness width={500} />));
    expect(drawer.style.transform[0].translateX).toBe(-500);

    const gesture = drawer.openGesture;
    await act(() => {
        gesture.onStartValue();
        gesture.onChangeValue({ translationX: 230 });
    });
    expect(drawer.style.transform[0].translateX).toBe(-270);
    await act(() => gesture.onFinalizeValue({ velocityX: 0 }, true));
    expect(drawer.open).toBe(true);
    expect(drawer.style.transform[0].translateX).toBe(0);
    await act(() => renderer.update(<Harness width={360} />));
    expect(drawer.style.transform[0].translateX).toBe(0);
    await act(() => drawer.closeDrawer());
    expect(drawer.style.transform[0].translateX).toBe(-360);
    await act(() => renderer.unmount());
});

it('renders the drawer across the entire available width', async () => {
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<Harness />); });
    await act(() => drawer.openDrawer());
    await act(() => {
        renderer.update(
            <CircleDrawer drawer={drawer} server={null} circles={[]} servers={[]} folders={[]} />,
        );
    });
    const clip = renderer.root.findByProps({ pointerEvents: 'auto' });
    const clipStyle = StyleSheet.flatten(clip.props.style);
    expect(clipStyle.left).toBe(0);
    expect(clipStyle.right).toBe(0);
    const panel = clip.findAll(node => StyleSheet.flatten(node.props.style)?.width === '100%');
    expect(panel.length).toBeGreaterThan(0);
    await act(() => renderer.unmount());
});
