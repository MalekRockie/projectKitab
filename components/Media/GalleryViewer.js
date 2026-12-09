// src/components/Media/GalleryViewer.js
import React, { useState, useEffect } from 'react';
import { 
    View, Text, Image, StyleSheet, Dimensions, Pressable 
} from 'react-native';
import PagerView from 'react-native-pager-view';
import Animated, {
    useSharedValue,
    useAnimatedStyle,
    withSpring,
    withTiming,
    runOnJS,
    interpolate,
    useAnimatedGestureHandler,
} from 'react-native-reanimated';
import { PanGestureHandler } from 'react-native-gesture-handler'; // Might have to change to V2 later
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GalleryVideo from './GalleryVideo';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const GalleryViewer = ({ mediaBlocks, initialIndex, onClose }) => {
    const [currentIndex, setCurrentIndex] = useState(initialIndex >= 0 ? initialIndex : 0);
    const [isSeeking, setIsSeeking] = useState(false);
    const [controlsVisible, setControlsVisible] = useState(true);
    const insets = useSafeAreaInsets();
    const toggleControls = () => setControlsVisible(visible => !visible);
    
    // Animation values for swipe-down
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(SCREEN_HEIGHT);
    const scale = useSharedValue(1);
    const opacity = useSharedValue(1);
    
    const DISMISS_THRESHOLD = SCREEN_HEIGHT * 0.25;

    useEffect(() => {
        translateY.value = withSpring(0, { damping: 20, stiffness: 200 });
    }, [translateY]);
    // This is the only way to reliably negotiate touch priority with native pagers like PagerView.
const gestureHandler = useAnimatedGestureHandler({
    onActive: (event) => {
        if (event.translationY > 0) {
            translateX.value = event.translationX;
            translateY.value = event.translationY;
        }
    },
    onEnd: (event) => {
        if (event.translationY > DISMISS_THRESHOLD || event.velocityY > 1500) {
            // Exit: fixed-duration timing, not spring — guarantees it
            // finishes quickly regardless of travel distance/velocity.
            translateY.value = withTiming(SCREEN_HEIGHT, { duration: 220 }, (finished) => {
                if (finished) runOnJS(onClose)();
            });
            translateX.value = withTiming(event.translationX + event.velocityX * 0.15, { duration: 220 });
        } else {
            // Snap-back: spring is fine here — short travel distance, no callback gating.
            translateX.value = withSpring(0);
            translateY.value = withSpring(0, { damping: 20, stiffness: 200 });
        }
    },
});

const backgroundStyle = useAnimatedStyle(() => {
    const distance = Math.sqrt(translateX.value ** 2 + translateY.value ** 2);
    const progress = Math.min(distance / SCREEN_HEIGHT, 1);
    return {
        opacity: interpolate(progress, [0, 1], [1, 0]),
    };
});

const animatedContainerStyle = useAnimatedStyle(() => {
    const distance = Math.sqrt(translateX.value ** 2 + translateY.value ** 2);
    const progress = Math.min(distance / SCREEN_HEIGHT, 1);
    return {
        transform: [
            { translateX: translateX.value },
            { translateY: translateY.value },
            { scale: interpolate(progress, [0, 1], [1, 0.7]) },
        ],
    };
});

    const handlePageScroll = (e) => {
        setCurrentIndex(e.nativeEvent.position);
        setIsSeeking(false);
    };

    return (
        <View style={styles.container}>
            {/* Fading black background */}
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, backgroundStyle]} />
            
            <PanGestureHandler 
                onGestureEvent={gestureHandler}
                enabled={!isSeeking}
                activeOffsetY={[-20, 20]} 
                failOffsetX={[-10, 10]} 
            >
                <Animated.View style={[styles.contentContainer, animatedContainerStyle]}>
                    
                    {/* Close Button */}
                    {controlsVisible && (
                        <Pressable style={styles.closeButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close gallery">
                            <Icon name="close" size={28} color="#fff" />
                        </Pressable>
                    )}

                    {/* Horizontal PagerView */}
                    <PagerView
                        style={styles.pager}
                        initialPage={initialIndex}
                        onPageSelected={handlePageScroll}
                        scrollEnabled={!isSeeking}
                    >
                        {mediaBlocks.map((item, index) => {
                            const blockType = item.blockType || item.block_type;
                            return (
                                <View key={item.id} style={styles.slide}>
                                    {blockType === 'video' ? (
                                        <View style={styles.mediaContainer}>
                                            <GalleryVideo
                                                block={item}
                                                active={currentIndex === index}
                                                autoPlay={index === initialIndex}
                                                bottomInset={insets.bottom}
                                                onSeekingChange={setIsSeeking}
                                                controlsVisible={controlsVisible}
                                                onToggleControls={toggleControls}
                                            />
                                        </View>
                                    ) : (
                                        <View style={styles.mediaContainer}>
                                            <Image
                                                source={{ uri: item.content }}
                                                style={styles.image}
                                                resizeMode="contain"
                                            />
                                            {currentIndex === index && (
                                                <Pressable
                                                    style={StyleSheet.absoluteFill}
                                                    onPress={toggleControls}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={controlsVisible ? 'Hide gallery controls' : 'Show gallery controls'}
                                                />
                                            )}
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                    </PagerView>

                    {/* Media counter */}
                    {controlsVisible && mediaBlocks.length > 1 && (
                        <View style={styles.counterContainer}>
                            <Text style={styles.counterText}>
                                {currentIndex + 1} / {mediaBlocks.length}
                            </Text>
                        </View>
                    )}
                </Animated.View>
            </PanGestureHandler>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1 },
    contentContainer: { flex: 1, width: SCREEN_WIDTH },
    pager: { flex: 1, width: SCREEN_WIDTH },
    slide: { width: SCREEN_WIDTH, height: SCREEN_HEIGHT },
    mediaContainer: {
        width: SCREEN_WIDTH,
        height: SCREEN_HEIGHT,
        justifyContent: 'center',
        alignItems: 'center',
    },
    image: { width: '100%', height: '100%' },
    closeButton: {
        position: 'absolute', top: 50, left: 15, zIndex: 10,
        padding: 8, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 20,
    },
    counterContainer: {
        position: 'absolute', top: 50, right: 20,
        backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
    },
    counterText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});

export default GalleryViewer;