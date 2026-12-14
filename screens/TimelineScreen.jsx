import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    View,
    FlatList,
    StyleSheet,
    ActivityIndicator,
    Text,
    RefreshControl,
    Platform
} from 'react-native';
import { useFeed } from '../services/api/feed/useFeed';
import { usePStore } from '../services/storage/store/postStore';
import PostComponent from '../components/posts/postComp';
import MutedPostNotice from '../components/posts/MutedPostNotice';
import { shallow } from 'zustand/shallow';
import { useTheme } from '../theme/useTheme';

export const TimelineScreen = ({ tabType = 'foryou', isActive = true, onTimelineScroll, contentInsetTop = 0 }) => {
    const hasInitialFetch = useRef(false);
    const endReachedForScroll = useRef(false);
    const isUserScrolling = useRef(false);
    const [mutedPosts, setMutedPosts] = useState({});
    const [isPullRefreshing, setIsPullRefreshing] = useState(false);
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const {
        isLoading,
        isRefreshing,
        error,
        hasNext,
        refresh,
        loadMore,
        feedKey
    } = useFeed(tabType);

    const postIds = usePStore(
        state => state.feeds[feedKey] || [],
        shallow
    );

    useEffect(() => {
        if(!hasInitialFetch.current || hasInitialFetch.current !== tabType){
            hasInitialFetch.current = tabType;
            refresh();
            console.log(tabType);
        }
    }, [tabType]);

    const handleScroll = useCallback(({ nativeEvent }) => {
        const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
        const distanceFromEnd = contentSize.height - layoutMeasurement.height - contentOffset.y;
        if (isUserScrolling.current && distanceFromEnd > 80) {
            endReachedForScroll.current = false;
        }
        const maxScrollOffset = Math.max(0, contentSize.height - layoutMeasurement.height);
        onTimelineScroll?.(contentOffset.y, tabType, isActive, isUserScrolling.current, maxScrollOffset);
    }, [isActive, onTimelineScroll, tabType]);

    const handleScrollBegin = useCallback(() => {
        isUserScrolling.current = true;
    }, []);

    const handleScrollEnd = useCallback(() => {
        isUserScrolling.current = false;
    }, []);

    const handleEndReached = useCallback(() => {
        if (endReachedForScroll.current || !hasNext || isLoading || isRefreshing) {
            return;
        }

        endReachedForScroll.current = true;
        loadMore().catch(() => {});
    }, [hasNext, isLoading, isRefreshing, loadMore]);

    const renderPost = useCallback(({ item: postId }) => {
        const mutedUser = mutedPosts[postId];
        if (mutedUser) {
            return (
                <MutedPostNotice
                    userId={mutedUser.userId}
                    username={mutedUser.username}
                    onRestore={() => setMutedPosts(current => {
                        const next = { ...current };
                        delete next[postId];
                        return next;
                    })}
                />
            );
        }
        return <PostComponent postId={postId} onMuted={user => setMutedPosts(current => ({ ...current, [postId]: user }))} />;
    }, [mutedPosts]);

    const refreshTimeline = async () => {
        setIsPullRefreshing(true);
        const minimumVisible = new Promise(resolve => setTimeout(resolve, 800));
        try {
            const [response] = await Promise.all([refresh(), minimumVisible]);
            if (response) setMutedPosts({});
        } finally {
            setIsPullRefreshing(false);
        }
    };

    const renderFooter = () => {
        if (postIds.length === 0) return null;
        return (
        <View style={styles.footerLoader}>
            {isLoading
                ? <ActivityIndicator size="small" color={colors.accent} />
                : <View style={styles.footerDot} />}
        </View>
        );
    };

    const renderEmpty = useCallback(() => {
        if (isLoading) {
        return (
            <View style={styles.centerContainer}>
                <ActivityIndicator size="large" color={colors.accent} />
            </View>
        );
        }

        if (error) {
        return (
            <View style={styles.centerContainer}>
                <Text style={styles.errorText}>Error: {error}</Text>
                <Text
                    style={styles.retryText}
                    onPress={refresh}
                >
                    Tap to retry
                </Text>
            </View>
        );
        }

        return (
        <View style={styles.centerContainer}>
            <Text style={styles.emptyText}>No posts yet</Text>
        </View>
        );
    }, [isLoading, error, refresh, styles, colors.accent]);

    return (
        <View style={styles.container}>
            <FlatList
                data={postIds}
                renderItem={renderPost}
                keyExtractor={(postId) => postId.toString()}
                onEndReached={handleEndReached}
                onScrollBeginDrag={handleScrollBegin}
                onScrollEndDrag={handleScrollEnd}
                onMomentumScrollBegin={handleScrollBegin}
                onMomentumScrollEnd={handleScrollEnd}
                onScroll={handleScroll}
                onEndReachedThreshold={0.1}
                scrollEventThrottle={16}
                contentContainerStyle={contentInsetTop && Platform.OS !== 'ios' ? { paddingTop: contentInsetTop } : undefined}
                contentInset={Platform.OS === 'ios' ? { top: contentInsetTop } : undefined}
                contentOffset={Platform.OS === 'ios' ? { x: 0, y: -contentInsetTop } : undefined}
                scrollIndicatorInsets={Platform.OS === 'ios' ? { top: contentInsetTop } : undefined}
                ListFooterComponent={renderFooter}
                ListEmptyComponent={renderEmpty}
                refreshControl={
                    <RefreshControl
                        refreshing={isPullRefreshing}
                        tintColor={colors.text}
                        colors={[colors.accent]}
                        progressBackgroundColor={colors.surface}
                        onRefresh={refreshTimeline}
                        progressViewOffset={Math.max(0, contentInsetTop - 120)}
                    />
                }/>
        </View>
    );
};

const createStyles = (colors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
        minHeight: 400,
    },
    footerLoader: {
        height: 120,
        paddingTop: 24,
        alignItems: 'center',
    },
    footerDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginTop: 7,
        backgroundColor: colors.textSecondary,
    },
    errorText: {
        fontSize: 16,
        color: colors.danger,
        marginBottom: 10,
    },
    retryText: {
        fontSize: 14,
        color: colors.accent,
        textDecorationLine: 'underline',
    },
    emptyText: {
        fontSize: 16,
        color: colors.textSecondary,
    },
});

export default TimelineScreen;