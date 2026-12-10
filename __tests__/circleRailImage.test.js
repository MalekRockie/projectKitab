import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Image } from 'react-native';
import CircleRail from '../components/messages/CircleRail';

jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('../services/api/base', () => ({ privateApi: {} }));
jest.mock('react-native-reanimated', () => {
    const transition = { springify: () => transition, damping: () => transition, duration: () => transition };
    return {
        __esModule: true,
        default: { View: require('react-native').View },
        FadeIn: transition,
        FadeOut: transition,
        LinearTransition: transition,
        useSharedValue: value => require('react').useRef({ value }).current,
        useAnimatedStyle: callback => callback(),
        withTiming: value => value,
        runOnJS: callback => callback,
    };
});
jest.mock('react-native-gesture-handler', () => ({
    GestureDetector: 'GestureDetector',
    Gesture: {
        Pan: () => {
            const gesture = {};
            ['activateAfterLongPress', 'onStart', 'onUpdate', 'onEnd', 'onFinalize'].forEach(name => {
                gesture[name] = () => gesture;
            });
            return gesture;
        },
    },
}));

it('shows uploaded circle icons in the rail and folder preview, retaining initials as a fallback', async () => {
    const circles = [
        { id: 'one', name: 'First', icon_url: '/local-media/first', display_order: 0, folder_id: null },
        { id: 'two', name: 'Second', icon_url: 'https://cdn.test/icon.jpg', display_order: 1, folder_id: 'folder' },
        { id: 'three', name: 'Third', display_order: 2, folder_id: null },
    ];
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(
            <CircleRail circles={circles} folders={[{ id: 'folder', name: 'Group', display_order: 1 }]}
                selectedCircleId="one" loading={false} error={null} onChooseCircle={jest.fn()}
                onCreateCircle={jest.fn()} onManageFolders={jest.fn()} onRetry={jest.fn()} onDropCircle={jest.fn()} onReorder={jest.fn()} />,
        );
    });
    expect(renderer.root.findAllByType(Image).map(image => image.props.source.uri)).toEqual([
        'http://api.test/local-media/first', 'https://cdn.test/icon.jpg',
    ]);
    expect(renderer.root.findByProps({ children: 'T' })).toBeTruthy();
    await act(() => renderer.unmount());
});
