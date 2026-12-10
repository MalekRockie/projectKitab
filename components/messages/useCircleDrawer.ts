import { useEffect, useState } from 'react';
import { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture } from 'react-native-gesture-handler';

export const CIRCLE_RAIL_WIDTH = 64;

const SLIDE_MS = 220;

export function useCircleDrawer(enabled: boolean, width: number) {
    const [open, setOpen] = useState(false);
    const x = useSharedValue(-width);
    const opening = useSharedValue(false);
    const dragStartX = useSharedValue(0);

    useEffect(() => {
        x.value = withTiming(open ? 0 : -width, { duration: SLIDE_MS });
    }, [open, width, x]);

    const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

    const openGesture = Gesture.Pan()
        .enabled(enabled && !open)
        .activeOffsetX(18)
        .failOffsetX(-18)
        .failOffsetY([-12, 12])
        .onStart(() => { opening.value = true; })
        .onChange(event => {
            x.value = Math.max(-width, Math.min(0, -width + event.translationX));
        })
        .onFinalize((event, success) => {
            if (opening.value) {
                opening.value = false;
                const shouldOpen = success && (x.value > -width * 0.55 || event.velocityX > 550);
                x.value = withTiming(shouldOpen ? 0 : -width, { duration: SLIDE_MS });
                runOnJS(setOpen)(shouldOpen);
            }
        });

    // Drag the open drawer itself to close or settle it.
    const dragGesture = Gesture.Pan()
        .activeOffsetX([-10, 10])
        .failOffsetY([-12, 12])
        .onBegin(() => { dragStartX.value = x.value; })
        .onChange(event => {
            x.value = Math.max(-width, Math.min(0, dragStartX.value + event.translationX));
        })
        .onEnd(event => {
            const shouldOpen = event.translationX > 0
                ? x.value > -width * 0.55 || event.velocityX > 450
                : x.value > -width * 0.35 && event.velocityX > -450;
            x.value = withTiming(shouldOpen ? 0 : -width, { duration: SLIDE_MS });
            runOnJS(setOpen)(shouldOpen);
        })
        .onFinalize((_, success) => {
            if (!success) {
                x.value = withTiming(open ? 0 : -width, { duration: SLIDE_MS });
            }
        });

    return {
        open,
        openDrawer: () => setOpen(true),
        closeDrawer: () => setOpen(false),
        style,
        openGesture,
        dragGesture,
    };
}

export type CircleDrawerController = ReturnType<typeof useCircleDrawer>;
