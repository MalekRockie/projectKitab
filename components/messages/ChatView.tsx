import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';
import { Message, getGroupedMessageIds } from '../../services/messages/messageMapping';
import Avatar, { AVATAR_TINTS } from './Avatar';
import Composer, { ComposerProps } from './Composer';
import MessageItem from './MessageItem';
import BottomSheet, { SheetActionList } from '../common/BottomSheet';
import ReportContentSheet from '../posts/ReportContentSheet';
import { updateNavigationBarScroll } from '../common/BottomNavigationBar';

// In the inverted list index 0 is the newest message: keep older rows still, but follow new ones when within 100px of the bottom.
const MESSAGE_LIST_ANCHORING = { minIndexForVisible: 1, autoscrollToTopThreshold: 100 };

const keyExtractor = (item: Message) => item.id;

type ChatViewProps = {
    wide: boolean;
    listRef: React.Ref<FlatList<Message>>;
    // Remounts the list so each conversation opens at its newest message.
    listKey: string;
    messages: Message[];
    title: string;
    subtitle: string;
    leading?: 'hash' | { initials: string };
    onBack?: () => void;
    backLabel?: string;
    onOpenChannels?: () => void;
    onPressAvatar?: (message: Message) => void;
    onReply: (message: Message) => void;
    // Circle id sent as the report's context_id; reporting is only offered when set.
    reportContextId?: string;
    onNavigationBarVisibilityChange?: (visible: boolean) => void;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    hasOlderMessages?: boolean;
    loadingOlderMessages?: boolean;
    olderMessagesError?: string | null;
    onLoadOlderMessages?: () => void;
    onRetryMessage?: (message: Message) => void;
    onDiscardMessage?: (message: Message) => void;
    emptyTitle: string;
    emptyCopy: string;
    composer: Omit<ComposerProps, 'wide'>;
};

export default function ChatView({
    wide, listRef, listKey, messages, title, subtitle, leading, onBack, backLabel = 'Back to direct messages', onOpenChannels, onPressAvatar, onReply, reportContextId, onNavigationBarVisibilityChange,
    loading = false, error = null, onRetry, emptyTitle, emptyCopy, composer,
    hasOlderMessages = false, loadingOlderMessages = false, olderMessagesError, onLoadOlderMessages, onRetryMessage, onDiscardMessage,
}: ChatViewProps) {
    const colors = useTheme();
    const historyScrollArmed = useRef(false);
    const lastScrollOffset = useRef<number | null>(null);
    const navigationBarScrollDistance = useRef(0);
    const isUserScrolling = useRef(false);
    const composerRef = useRef<TextInput>(null);
    const [reporting, setReporting] = useState<Message | null>(null);
    const [selected, setSelected] = useState<{ listKey: string; message: Message } | null>(null);
    const selectedMessage = selected?.listKey === listKey ? selected.message : null;
    useEffect(() => {
        setSelected(null);
        lastScrollOffset.current = null;
        navigationBarScrollDistance.current = 0;
        onNavigationBarVisibilityChange?.(true);
    }, [listKey, onNavigationBarVisibilityChange]);
    const focusComposer = useCallback(() => {
        if (!composer.disabled && (!composer.connection || composer.connection.status === 'connected')) {
            composerRef.current?.focus();
        }
    }, [composer.connection, composer.disabled]);
    const handleSwipeReply = useCallback((message: Message) => {
        onReply(message);
        focusComposer();
    }, [focusComposer, onReply]);
    const messagesById = useMemo(() => new Map(messages.map(message => [message.id, message])), [messages]);
    const groupedIds = useMemo(() => getGroupedMessageIds(messages), [messages]);
    const openActions = useCallback((message: Message) => setSelected({ listKey, message }), [listKey]);
    const renderMessage = useCallback(({ item }: { item: Message }) => (
        <MessageItem message={item} grouped={groupedIds.has(item.id)} onPressAvatar={onPressAvatar} onReply={item.deliveryStatus === 'sending' || (item.deliveryStatus === 'failed' && !onRetryMessage) ? undefined : openActions} onSwipeReply={item.deliveryStatus ? undefined : handleSwipeReply} replyTo={item.replyToMessageId ? messagesById.get(item.replyToMessageId) : undefined} />
    ), [groupedIds, handleSwipeReply, messagesById, onPressAvatar, openActions]);
    const handleEndReached = useCallback(() => {
        if (historyScrollArmed.current && hasOlderMessages && !loadingOlderMessages) {
            historyScrollArmed.current = false;
            onLoadOlderMessages?.();
        }
    }, [hasOlderMessages, loadingOlderMessages, onLoadOlderMessages]);
    const styles = useMemo(() => createStyles(colors, wide), [colors, wide]);
    const newestFirst = useMemo(() => [...messages].reverse(), [messages]);

    const emptyState = loading
        ? <ActivityIndicator style={styles.stateBlock} color={colors.accent} />
        : error
            ? (
                <View style={styles.stateBlock}>
                    <Text style={styles.stateText}>{error}</Text>
                    {onRetry ? <Pressable onPress={onRetry} accessibilityRole="button"><Text style={styles.retryText}>Try again</Text></Pressable> : null}
                </View>
            )
            : <View style={styles.empty}><Text style={styles.emptyTitle}>{emptyTitle}</Text><Text style={styles.emptyCopy}>{emptyCopy}</Text></View>;
    const olderMessagesControl = hasOlderMessages || loadingOlderMessages || olderMessagesError
        ? (
            <View style={styles.olderMessages}>
                {loadingOlderMessages ? <ActivityIndicator size="small" color={colors.accent} /> : null}
                {olderMessagesError ? <Text style={styles.stateText}>{olderMessagesError}</Text> : null}
                {!loadingOlderMessages && onLoadOlderMessages ? (
                    <Pressable onPress={onLoadOlderMessages} accessibilityRole="button" disabled={!hasOlderMessages}>
                        <Text style={[styles.retryText, !hasOlderMessages && styles.hiddenText]}>
                            {olderMessagesError ? 'Try loading older messages again' : 'Load older messages'}
                        </Text>
                    </Pressable>
                ) : null}
            </View>
        )
        : null;

    return (
        <View style={styles.pane}>
            <View style={styles.header}>
                {onBack ? <Pressable onPress={onBack} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel={backLabel}><Icon name="arrow-back" size={21} color={colors.text} /></Pressable> : null}
                {leading === 'hash' ? <Text style={styles.headerHash}>#</Text> : leading ? <Avatar initials={leading.initials} tint={AVATAR_TINTS.contact} size={34} /> : null}
                <View style={styles.headerCopy}>
                    <Text style={styles.title}>{title}</Text>
                    <Text style={styles.subtitle}>{subtitle}</Text>
                </View>
                {onOpenChannels ? <Pressable onPress={onOpenChannels} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Open channel list"><Icon name="menu-open" size={22} color={colors.textSecondary} /></Pressable> : null}
            </View>
            <FlatList
                key={listKey}
                ref={listRef}
                data={newestFirst}
                inverted
                maintainVisibleContentPosition={MESSAGE_LIST_ANCHORING}
                keyExtractor={keyExtractor}
                renderItem={renderMessage}
                onScrollBeginDrag={() => { historyScrollArmed.current = true; isUserScrolling.current = true; lastScrollOffset.current = null; }}
                onScrollEndDrag={() => { isUserScrolling.current = false; }}
                onMomentumScrollBegin={() => { isUserScrolling.current = true; }}
                onMomentumScrollEnd={() => { isUserScrolling.current = false; }}
                onScroll={({ nativeEvent }) => {
                    const offset = -nativeEvent.contentOffset.y;
                    if (isUserScrolling.current && lastScrollOffset.current !== null) {
                        const result = updateNavigationBarScroll(navigationBarScrollDistance.current, offset - lastScrollOffset.current);
                        navigationBarScrollDistance.current = result.distance;
                        if (result.visible !== undefined) {
                            onNavigationBarVisibilityChange?.(result.visible);
                        }
                    }
                    lastScrollOffset.current = offset;
                }}
                scrollEventThrottle={16}
                onEndReached={handleEndReached}
                onEndReachedThreshold={0.25}
                contentContainerStyle={styles.list}
                ListFooterComponent={olderMessagesControl}
                ListEmptyComponent={emptyState}
            />
            <Composer wide={wide} {...composer} inputRef={composerRef} />
            <BottomSheet visible={Boolean(selectedMessage)} onClose={() => setSelected(null)} label="message actions">
                {(dismiss: (afterClose?: () => void) => void) => (
                    <SheetActionList
                        dismiss={dismiss}
                        actions={selectedMessage?.deliveryStatus === 'failed' ? [
                            { label: 'Retry sending', icon: 'refresh', onPress: () => selectedMessage && onRetryMessage?.(selectedMessage) },
                            { label: 'Discard message', icon: 'delete', destructive: true, onPress: () => selectedMessage && onDiscardMessage?.(selectedMessage) },
                        ] : [
                            {
                                label: 'Reply',
                                icon: 'reply',
                                onPress: () => {
                                    if (selectedMessage) {
                                        onReply(selectedMessage);
                                        focusComposer();
                                    }
                                },
                            },
                            ...(selectedMessage?.own
                                ? [{ label: 'Delete message', icon: 'delete', destructive: true }]
                                : reportContextId ? [{
                                    label: 'Report message',
                                    icon: 'outlined-flag',
                                    destructive: true,
                                    onPress: () => setReporting(selectedMessage),
                                }] : []),
                        ]}
                    />
                )}
            </BottomSheet>
            <ReportContentSheet
                visible={Boolean(reporting)}
                targetType="MESSAGE"
                targetId={reporting?.id}
                contextId={reportContextId}
                onClose={() => setReporting(null)}
            />
        </View>
    );
}

const createStyles = (colors: ThemeColors, wide: boolean) => StyleSheet.create({
    pane: { flex: 1, minWidth: 0, backgroundColor: colors.background },
    header: { minHeight: 61, flexDirection: 'row', alignItems: 'center', paddingHorizontal: wide ? 20 : 14, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
    headerHash: { color: colors.textSecondary, fontSize: 25 },
    headerCopy: { flex: 1, minWidth: 0 },
    title: { color: colors.text, fontSize: 15, fontWeight: '700' },
    subtitle: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
    headerIcon: { width: 36, height: 36, justifyContent: 'center', alignItems: 'center' },
    list: { paddingHorizontal: wide ? 22 : 15, paddingTop: 20, paddingBottom: 18 },
    empty: { minHeight: 220, justifyContent: 'center', paddingHorizontal: 22 },
    emptyTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
    emptyCopy: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 6 },
    stateBlock: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
    stateText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, textAlign: 'center' },
    retryText: { color: colors.accent, fontSize: 13, fontWeight: '700', marginTop: 10 },
    olderMessages: { minHeight: 34, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
    hiddenText: { opacity: 0 },
});
