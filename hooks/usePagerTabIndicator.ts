import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

type TabLayout = { x: number; width: number };

export function usePagerTabIndicator(pagerX: SharedValue<number>, pageWidth: number, tabCount: number) {
    const [layouts, setLayouts] = useState<Array<TabLayout | undefined>>([]);

    const onTabLayout = useCallback((index: number, event: LayoutChangeEvent) => {
        const { x, width } = event.nativeEvent.layout;
        if (width <= 0) { return; }
        setLayouts(current => {
            if (current[index]?.x === x && current[index]?.width === width) { return current; }
            const next = [...current];
            next[index] = { x, width };
            return next;
        });
    }, []);

    const indicatorStyle = useAnimatedStyle(() => {
        const progress = pageWidth > 0 ? Math.max(0, Math.min(tabCount - 1, -pagerX.value / pageWidth)) : 0;
        const startIndex = Math.floor(progress);
        const endIndex = Math.min(startIndex + 1, tabCount - 1);
        const start = layouts[startIndex];
        const end = layouts[endIndex];
        if (!start || !end) {
            return { opacity: 0, width: 0, transform: [{ translateX: 0 }] };
        }
        const fraction = progress - startIndex;
        return {
            opacity: 1,
            width: start.width + (end.width - start.width) * fraction,
            transform: [{ translateX: start.x + (end.x - start.x) * fraction }],
        };
    });

    return { onTabLayout, indicatorStyle };
}
