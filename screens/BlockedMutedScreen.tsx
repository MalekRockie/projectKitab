import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenHeader from '../components/common/ScreenHeader';
import UserAvatar from '../components/common/UserAvatar';
import { AVATAR_TINTS } from '../components/messages/Avatar';
import { recordUserRestrictions, removeUserRestriction } from '../hooks/useUserModeration';
import { getModeratedUsers } from '../services/api/user/moderation';
import type { ModeratedUser, ModerationList } from '../services/api/user/moderation';
import { useTheme } from '../theme/useTheme';
import { ThemeColors } from '../theme/colors';

type Styles = ReturnType<typeof createStyles>;

function UserRow({ user, list, onRemoved, styles }: {
    user: ModeratedUser;
    list: ModerationList;
    onRemoved: (id: string) => void;
    styles: Styles;
}) {
    const navigation = useNavigation();
    const colors = useTheme();
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const action = list === 'blocked' ? 'Unblock' : 'Unmute';

    const remove = async () => {
        if (busyRef.current) { return; }
        busyRef.current = true;
        setBusy(true);
        try {
            await removeUserRestriction(user.id, list);
            onRemoved(user.id);
        } catch {
            Alert.alert(`Could not ${action.toLowerCase()} user`, 'Please try again.');
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    return (
        <View style={styles.row}>
            <Pressable
                style={styles.identity}
                onPress={() => navigation.navigate('Profile', { userId: user.id })}
                accessibilityRole="button"
                accessibilityLabel={`View ${user.username}'s profile`}
            >
                <UserAvatar uri={user.avatar_url} initials={(user.display_name || user.username).slice(0, 1).toUpperCase()} tint={AVATAR_TINTS.contact} size={44} />
                <View style={styles.names}>
                    <Text style={styles.name} numberOfLines={1}>{user.display_name || user.username}</Text>
                    <Text style={styles.username} numberOfLines={1}>@{user.username}</Text>
                </View>
            </Pressable>
            <Pressable
                style={[styles.action, busy && styles.disabled]}
                onPress={remove}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`${action} ${user.username}`}
                accessibilityState={{ disabled: busy, busy }}
            >
                {busy ? <ActivityIndicator size="small" color={colors.text} /> : <Text style={styles.actionText}>{action}</Text>}
            </Pressable>
        </View>
    );
}

function UserList({ list, active, styles }: { list: ModerationList; active: boolean; styles: Styles }) {
    const colors = useTheme();
    const [users, setUsers] = useState<ModeratedUser[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<'initial' | 'more' | null>(null);
    const generation = useRef(0);
    const inFlight = useRef(false);
    const removed = useRef(new Set<string>());

    const loadPage = useCallback(async (pageCursor: string | null) => {
        if (inFlight.current) { return; }
        inFlight.current = true;
        const requestGeneration = generation.current;
        setLoading(true);
        setError(null);
        try {
            const page = await getModeratedUsers(list, pageCursor ?? undefined);
            if (requestGeneration !== generation.current) { return; }
            if (pageCursor && page.next_cursor === pageCursor) { throw new Error('Pagination cursor did not advance'); }
            const nextUsers = page.users.filter(user => !removed.current.has(user.id));
            recordUserRestrictions(nextUsers.map(user => user.id), list);
            setUsers(current => {
                if (!pageCursor) { return nextUsers; }
                const seen = new Set(current.map(user => user.id));
                return [...current, ...nextUsers.filter(user => !seen.has(user.id))];
            });
            setCursor(page.next_cursor);
        } catch {
            if (requestGeneration === generation.current) { setError(pageCursor ? 'more' : 'initial'); }
        } finally {
            if (requestGeneration === generation.current) {
                inFlight.current = false;
                setLoading(false);
            }
        }
    }, [list]);

    useFocusEffect(useCallback(() => {
        if (!active) { return; }
        generation.current += 1;
        removed.current.clear();
        setUsers([]);
        setCursor(null);
        loadPage(null);
        return () => {
            generation.current += 1;
            inFlight.current = false;
        };
    }, [active, loadPage]));

    const remove = useCallback((id: string) => {
        removed.current.add(id);
        setUsers(current => current.filter(user => user.id !== id));
    }, []);

    const message = list === 'blocked' ? 'No blocked accounts' : 'No muted accounts';
    const empty = loading && users.length === 0 ? (
        <ActivityIndicator color={colors.accent} />
    ) : error ? (
        <View style={styles.messageBox}>
            <Text style={styles.message}>Could not load {list} accounts.</Text>
            <Pressable onPress={() => loadPage(error === 'more' ? cursor : null)} accessibilityRole="button" accessibilityLabel="Retry loading accounts"><Text style={styles.retry}>Try again</Text></Pressable>
        </View>
    ) : <Text style={styles.message}>{message}</Text>;

    if (!active) { return null; }

    return (
        <FlatList
            data={users}
            keyExtractor={user => user.id}
            renderItem={({ item }) => <UserRow user={item} list={list} onRemoved={remove} styles={styles} />}
            ListEmptyComponent={<View style={styles.empty}>{empty}</View>}
            ListFooterComponent={users.length > 0 && (loading || error === 'more') ? (
                <View style={styles.footer}>
                    {loading ? <ActivityIndicator color={colors.accent} /> : (
                        <View style={styles.messageBox}>
                            <Text style={styles.message}>Could not load more accounts.</Text>
                            <Pressable onPress={() => loadPage(cursor)} accessibilityRole="button" accessibilityLabel="Retry loading accounts"><Text style={styles.retry}>Try again</Text></Pressable>
                        </View>
                    )}
                </View>
            ) : null}
            onEndReached={() => { if (cursor && !loading && !error) { loadPage(cursor); } }}
            onEndReachedThreshold={0.4}
        />
    );
}

export default function BlockedMutedScreen() {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [list, setList] = useState<ModerationList>('blocked');

    return (
        <View style={styles.container}>
            <ScreenHeader title="Blocked & muted" />
            <View style={styles.tabs}>
                {(['blocked', 'muted'] as const).map(option => (
                    <Pressable
                        key={option}
                        style={[styles.tab, list === option && styles.selectedTab]}
                        onPress={() => setList(option)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: list === option }}
                        accessibilityLabel={`${option === 'blocked' ? 'Blocked' : 'Muted'} accounts`}
                    >
                        <Text style={[styles.tabText, list === option && styles.selectedTabText]}>{option === 'blocked' ? 'Blocked' : 'Muted'}</Text>
                    </Pressable>
                ))}
            </View>
            <UserList list="blocked" active={list === 'blocked'} styles={styles} />
            <UserList list="muted" active={list === 'muted'} styles={styles} />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    tabs: { flexDirection: 'row', backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
    tab: { flex: 1, alignItems: 'center', paddingVertical: 14, borderBottomWidth: 2, borderBottomColor: 'transparent' },
    selectedTab: { borderBottomColor: colors.text },
    tabText: { color: colors.textSecondary, fontSize: 15, fontWeight: '600' },
    selectedTabText: { color: colors.text },
    row: { backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
    identity: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingRight: 12 },
    names: { flex: 1, marginLeft: 12 },
    name: { color: colors.text, fontSize: 15, fontWeight: '600' },
    username: { color: colors.textSecondary, fontSize: 14, marginTop: 2 },
    action: { minWidth: 82, minHeight: 36, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.divider, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    actionText: { color: colors.text, fontSize: 14, fontWeight: '600' },
    disabled: { opacity: 0.6 },
    empty: { minHeight: 200, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    messageBox: { alignItems: 'center', gap: 8 },
    message: { color: colors.textSecondary, textAlign: 'center', fontSize: 15 },
    retry: { color: colors.accent, fontSize: 14, fontWeight: '600' },
    footer: { padding: 20, alignItems: 'center' },
});
