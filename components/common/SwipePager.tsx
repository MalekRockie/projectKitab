import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

type SwipePagerProps = {
    index: number;
    onIndexChange: (index: number) => void;
    children: React.ReactNode[];
};

// Horizontal swipe pager matching the Home timeline tabs' feel; the active index is controlled by the parent.
export default function SwipePager({ index, onIndexChange, children }: SwipePagerProps) {
    const { width } = useWindowDimensions();
    const count = children.length;
    const pagerX = useSharedValue(-index * width);
    const startX = useSharedValue(0);

    useEffect(() => {
        pagerX.value = withTiming(-index * width);
    }, [index, pagerX, width]);

    const pan = useMemo(() => Gesture.Pan()
        .activeOffsetX([-10, 10])
        .failOffsetY([-8, 8])
        .onBegin(() => {
            startX.value = pagerX.value;
        })
        .onChange(event => {
            pagerX.value = Math.max(-width * (count - 1), Math.min(0, startX.value + event.translationX));
        })
        .onEnd(event => {
            const raw = -pagerX.value / width;
            let next = Math.round(raw);
            if (Math.abs(event.velocityX) > 450) {
                next = event.velocityX < 0 ? Math.ceil(raw) : Math.floor(raw);
            }
            next = Math.max(0, Math.min(count - 1, next));
            pagerX.value = withTiming(-next * width);
            runOnJS(onIndexChange)(next);
        }), [count, onIndexChange, pagerX, startX, width]);

    const style = useAnimatedStyle(() => ({ transform: [{ translateX: pagerX.value }] }));

    return (
        <GestureDetector gesture={pan}>
            <View collapsable={false} style={styles.viewport}>
                <Animated.View style={[styles.row, { width: width * count }, style]}>
                    {React.Children.map(children, (child, i) => (
                        <View key={i} style={{ width }}>{child}</View>
                    ))}
                </Animated.View>
            </View>
        </GestureDetector>
    );
}

const styles = StyleSheet.create({
    viewport: { flex: 1, overflow: 'hidden' },
    row: { flex: 1, flexDirection: 'row' },
});
