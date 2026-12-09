import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Video from 'react-native-video';
import Icon from 'react-native-vector-icons/MaterialIcons';

const DOUBLE_TAP_DELAY = 300;
const VOLUME_DRAG_HEIGHT = 120;
const OVERLAY_HIDE_DELAY = 900;

const GalleryVideo = ({ block, active, autoPlay, bottomInset, onSeekingChange, controlsVisible, onToggleControls }) => {
    const { width: screenWidth, height: screenHeight } = useWindowDimensions();
    const [videoSize, setVideoSize] = useState(null);
    const videoRef = useRef(null);
    const [playing, setPlaying] = useState(autoPlay);
    const [muted, setMuted] = useState(true);
    const [volume, setVolume] = useState(1);
    const [showVolume, setShowVolume] = useState(false);
    const [seekFeedback, setSeekFeedback] = useState(null);
    const [duration, setDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [seekTime, setSeekTime] = useState(null);
    const durationRef = useRef(0);
    const widthRef = useRef(0);
    const seekingRef = useRef(false);
    const startXRef = useRef(0);
    const seekTimeRef = useRef(0);
    const currentTimeRef = useRef(0);
    const pendingTapRef = useRef(null);
    const feedbackTimerRef = useRef(null);
    const volumeTimerRef = useRef(null);
    const volumeGestureRef = useRef({ active: false, startY: 0, startVolume: 0 });

    const clearPendingTap = () => {
        if (pendingTapRef.current) {
            clearTimeout(pendingTapRef.current.timer);
            pendingTapRef.current = null;
        }
    };

    const seekTo = time => {
        if (durationRef.current <= 0) {return;}
        const nextTime = Math.max(0, Math.min(time, durationRef.current));
        videoRef.current?.seek(nextTime);
        currentTimeRef.current = nextTime;
        setCurrentTime(nextTime);
    };

    const skip = side => {
        if (durationRef.current <= 0) {return;}
        seekTo(currentTimeRef.current + (side === 'left' ? -10 : 10));
        setSeekFeedback(side);
        clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = setTimeout(() => setSeekFeedback(null), OVERLAY_HIDE_DELAY);
    };

    const handleVideoTap = event => {
        const { locationX: x, locationY: y } = event?.nativeEvent ?? {};
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            clearPendingTap();
            onToggleControls();
            return;
        }
        const width = videoSize?.width || screenWidth;
        const height = videoSize?.height || screenHeight;
        const side = x < width / 2 ? 'left' : 'right';
        const center = x >= width * 0.35 && x <= width * 0.65 && y >= height * 0.35 && y <= height * 0.65;
        const singleTap = center ? () => setPlaying(value => !value) : onToggleControls;
        if (pendingTapRef.current?.side === side) {
            clearPendingTap();
            skip(side);
            return;
        }
        if (pendingTapRef.current) {
            const previousTap = pendingTapRef.current.singleTap;
            clearPendingTap();
            previousTap();
        }
        const timer = setTimeout(() => {
            pendingTapRef.current = null;
            singleTap();
        }, DOUBLE_TAP_DELAY);
        pendingTapRef.current = { side, timer, singleTap };
    };

    useEffect(() => {
        if (!active) {
            clearPendingTap();
            clearTimeout(feedbackTimerRef.current);
            clearTimeout(volumeTimerRef.current);
            volumeGestureRef.current.active = false;
            setSeekFeedback(null);
            setShowVolume(false);
            setPlaying(false);
        }
    }, [active]);

    useEffect(() => () => {
        clearPendingTap();
        clearTimeout(feedbackTimerRef.current);
        clearTimeout(volumeTimerRef.current);
    }, []);

    const panResponder = useRef(PanResponder.create({
        onStartShouldSetPanResponder: () => durationRef.current > 0 && widthRef.current > 0,
        onMoveShouldSetPanResponder: () => durationRef.current > 0 && widthRef.current > 0,
        onPanResponderGrant: event => {
            clearPendingTap();
            seekingRef.current = true;
            onSeekingChange(true);
            startXRef.current = event.nativeEvent.locationX;
            seekTimeRef.current = Math.max(0, Math.min(startXRef.current / widthRef.current, 1)) * durationRef.current;
            setSeekTime(seekTimeRef.current);
        },
        onPanResponderMove: (_, gesture) => {
            if (!seekingRef.current) {return;}
            seekTimeRef.current = Math.max(0, Math.min((startXRef.current + gesture.dx) / widthRef.current, 1)) * durationRef.current;
            setSeekTime(seekTimeRef.current);
        },
        onPanResponderRelease: () => {
            if (!seekingRef.current) {return;}
            seekTo(seekTimeRef.current);
            seekingRef.current = false;
            setSeekTime(null);
            onSeekingChange(false);
        },
        onPanResponderTerminate: () => {
            seekingRef.current = false;
            setSeekTime(null);
            onSeekingChange(false);
        },
        onPanResponderTerminationRequest: () => false,
    })).current;

    const progress = duration > 0 ? Math.max(0, Math.min((seekTime ?? currentTime) / duration, 1)) : 0;

    return (
        <View style={styles.container} onLayout={event => setVideoSize(event.nativeEvent.layout)}>
            <Video
                ref={videoRef}
                source={{ uri: block.content }}
                style={styles.video}
                resizeMode="contain"
                paused={!active || !playing}
                repeat
                muted={muted}
                volume={volume}
                playInBackground={false}
                playWhenInactive={false}
                onLoad={data => {
                    const value = Number.isFinite(data.duration) && data.duration > 0 ? data.duration : 0;
                    durationRef.current = value;
                    setDuration(value);
                }}
                onProgress={data => {
                    if (!seekingRef.current) {
                        currentTimeRef.current = data.currentTime;
                        setCurrentTime(data.currentTime);
                    }
                }}
            />
            {active && (
                <>
                    <Pressable
                        style={StyleSheet.absoluteFill}
                        onPress={handleVideoTap}
                        accessibilityRole="button"
                        accessibilityLabel={controlsVisible ? 'Hide gallery controls' : 'Show gallery controls'}
                        accessibilityHint="Use accessibility actions to play, pause or skip"
                        accessibilityActions={[{ name: 'playPause', label: playing ? 'Pause video' : 'Play video' }, { name: 'decrement', label: 'Back 10 seconds' }, { name: 'increment', label: 'Forward 10 seconds' }]}
                        onAccessibilityAction={event => {
                            const action = event.nativeEvent.actionName;
                            if (action === 'playPause') {
                                clearPendingTap();
                                setPlaying(value => !value);
                                return;
                            }
                            if (action !== 'increment' && action !== 'decrement') {return;}
                            clearPendingTap();
                            skip(action === 'increment' ? 'right' : 'left');
                        }}
                    />
                    {controlsVisible && !playing && (
                        <View style={styles.playOverlay} pointerEvents="none">
                            <Icon name="play-arrow" size={60} color="rgba(255,255,255,0.8)" />
                        </View>
                    )}
                    {seekFeedback && (
                        <View style={[styles.seekFeedback, seekFeedback === 'left' ? styles.seekFeedbackLeft : styles.seekFeedbackRight]} pointerEvents="none">
                            <Icon name={seekFeedback === 'left' ? 'replay-10' : 'forward-10'} size={36} color="#fff" />
                            <Text style={styles.feedbackText}>10 seconds</Text>
                        </View>
                    )}
                    {controlsVisible && <View style={[styles.controls, { paddingBottom: Math.max(bottomInset, 12) }]} pointerEvents="box-none">
                        <View
                            style={styles.seekArea}
                            onLayout={event => { widthRef.current = event.nativeEvent.layout.width; }}
                            accessibilityRole="adjustable"
                            accessibilityLabel="Video progress"
                            accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
                            accessibilityState={{ disabled: duration === 0 }}
                            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                            onAccessibilityAction={event => {
                                if (duration <= 0) {return;}
                                const action = event.nativeEvent.actionName;
                                if (action !== 'increment' && action !== 'decrement') {return;}
                                seekTo(currentTimeRef.current + (action === 'increment' ? 5 : -5));
                            }}
                            {...panResponder.panHandlers}
                        >
                            <View style={styles.track} pointerEvents="none">
                                <View style={[styles.fill, { width: `${progress * 100}%` }]} />
                                <View style={[styles.thumb, { left: `${progress * 100}%` }]} />
                            </View>
                        </View>
                        <View style={styles.buttons}>
                            <Pressable
                                style={styles.button}
                                onPress={() => {
                                    clearPendingTap();
                                    setPlaying(value => !value);
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={playing ? 'Pause video' : 'Play video'}
                            >
                                <Icon name={playing ? 'pause' : 'play-arrow'} size={28} color="#fff" />
                            </Pressable>
                            <View>
                                {showVolume && (
                                    <View style={styles.volumeOverlay} pointerEvents="none">
                                        <Text style={styles.feedbackText}>{Math.round((muted ? 0 : volume) * 100)}%</Text>
                                        <View style={styles.volumeTrack}>
                                            <View style={[styles.volumeFill, { height: `${(muted ? 0 : volume) * 100}%` }]} />
                                        </View>
                                    </View>
                                )}
                                <Pressable
                                    style={styles.button}
                                    cancelable={false}
                                    delayLongPress={350}
                                    pressRetentionOffset={{ top: VOLUME_DRAG_HEIGHT + 80, bottom: 80, left: 80, right: 80 }}
                                    onPressIn={event => {
                                        volumeGestureRef.current = { active: false, startY: event.nativeEvent.pageY, startVolume: muted ? 0 : volume };
                                    }}
                                    onLongPress={() => {
                                        clearPendingTap();
                                        clearTimeout(volumeTimerRef.current);
                                        volumeGestureRef.current.active = true;
                                        setShowVolume(true);
                                        onSeekingChange(true);
                                    }}
                                    onTouchMove={event => {
                                        const gesture = volumeGestureRef.current;
                                        if (!gesture.active) {return;}
                                        const nextVolume = Math.max(0, Math.min(1, gesture.startVolume + (gesture.startY - event.nativeEvent.pageY) / VOLUME_DRAG_HEIGHT));
                                        setVolume(nextVolume);
                                        setMuted(nextVolume === 0);
                                    }}
                                    onPressOut={() => {
                                        if (!volumeGestureRef.current.active) {return;}
                                        onSeekingChange(false);
                                        volumeTimerRef.current = setTimeout(() => setShowVolume(false), OVERLAY_HIDE_DELAY);
                                    }}
                                    onPress={() => {
                                        if (volumeGestureRef.current.active) {return;}
                                        clearPendingTap();
                                        if (muted && volume === 0) {setVolume(1);}
                                        setMuted(value => !value);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={muted ? 'Unmute video' : 'Mute video'}
                                    accessibilityHint="Hold and drag up or down, or use accessibility actions to adjust volume"
                                    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                                    onAccessibilityAction={event => {
                                        const action = event.nativeEvent.actionName;
                                        if (action !== 'increment' && action !== 'decrement') {return;}
                                        const nextVolume = Math.max(0, Math.min(1, (muted ? 0 : volume) + (action === 'increment' ? 0.1 : -0.1)));
                                        setVolume(nextVolume);
                                        setMuted(nextVolume === 0);
                                    }}
                                >
                                    <Icon name={muted ? 'volume-off' : 'volume-up'} size={26} color="#fff" />
                                </Pressable>
                            </View>
                        </View>
                    </View>}
                </>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: { width: '100%', height: '100%', backgroundColor: '#000' },
    video: { width: '100%', height: '100%' },
    playOverlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.3)',
    },
    seekFeedback: {
        position: 'absolute',
        top: '42%',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
        borderRadius: 30,
        padding: 10,
    },
    seekFeedbackLeft: { left: '12%' },
    seekFeedbackRight: { right: '12%' },
    feedbackText: { color: '#fff', fontSize: 12, fontWeight: '600' },
    controls: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingHorizontal: 16,
        backgroundColor: 'rgba(0,0,0,0.45)',
    },
    seekArea: { height: 32, justifyContent: 'center' },
    track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.4)' },
    fill: { height: '100%', borderRadius: 2, backgroundColor: '#fff' },
    thumb: { position: 'absolute', top: -5, marginLeft: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: '#fff' },
    buttons: { flexDirection: 'row', justifyContent: 'space-between' },
    button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    volumeOverlay: {
        position: 'absolute',
        bottom: 48,
        right: 0,
        width: 44,
        alignItems: 'center',
        paddingVertical: 8,
        borderRadius: 12,
        backgroundColor: 'rgba(0,0,0,0.7)',
        gap: 8,
    },
    volumeTrack: { width: 6, height: VOLUME_DRAG_HEIGHT, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)', justifyContent: 'flex-end', overflow: 'hidden' },
    volumeFill: { width: '100%', backgroundColor: '#fff' },
});

export default GalleryVideo;
