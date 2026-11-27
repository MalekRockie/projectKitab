import React, { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Avatar, { AVATAR_TINTS } from '../messages/Avatar';
import { UserCard } from '../../services/api/search/search';
import { openUserProfile } from '../../utils/profileNavigation';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

export const getInitials = (name: string) => name.trim().slice(0, 2).toUpperCase() || '?';

export function UserAvatar({ user, size }: { user: UserCard['author']; size: number }) {
    if (user.avatar_url) {
        return <Image source={{ uri: user.avatar_url }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
    }
    return <Avatar initials={getInitials(user.display_name || user.handle)} tint={AVATAR_TINTS.other} size={size} />;
}

export default function UserResultRow({ card }: { card: UserCard }) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const navigation = useNavigation();
    const { author } = card;
    return (
        <Pressable
            android_disableSound
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.iconBg }]}
            onPress={() => openUserProfile(navigation, author.id)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${author.handle}'s profile`}
        >
            <UserAvatar user={author} size={48} />
            <View style={styles.body}>
                <Text style={styles.name} numberOfLines={1}>{author.display_name || author.handle}</Text>
                <Text style={styles.handle} numberOfLines={1}>@{author.handle}</Text>
                {!!author.bio && <Text style={styles.bio} numberOfLines={2}>{author.bio}</Text>}
            </View>
        </Pressable>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    row: {
        flexDirection: 'row',
        padding: 12,
        gap: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
    },
    body: { flex: 1 },
    name: { fontSize: 15, fontWeight: '700', color: colors.text },
    handle: { fontSize: 14, color: colors.textSecondary },
    bio: { fontSize: 14, color: colors.text, marginTop: 4, lineHeight: 19 },
});
