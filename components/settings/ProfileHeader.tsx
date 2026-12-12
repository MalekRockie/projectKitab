import React, { useEffect, useMemo, useState } from 'react';
import { Image, TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { avatarImageSource } from '../common/UserAvatar';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

interface Props {
  handle: string;
  avatarUrl?: string | null;
  onPress?: () => void;
}

const ProfileHeader: React.FC<Props> = ({ handle, avatarUrl, onPress }) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [avatarFailed, setAvatarFailed] = useState(false);
    useEffect(() => { setAvatarFailed(false); }, [avatarUrl]);
    return (
        <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Edit profile">
            <Image
                style={styles.avatar}
                source={avatarImageSource(avatarFailed ? null : avatarUrl, require('../../icons/avatarB.png'))}
                onError={() => setAvatarFailed(true)}
                accessibilityLabel="Profile photo"
            />
            <View>
                <Text style={styles.handle}>{handle}</Text>
                <Text style={styles.hint}>Tap to edit profile</Text>
            </View>
        </TouchableOpacity>
    );
};

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        backgroundColor: colors.surface,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#C6C6C8',
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: '#F2F2F7',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    handle: {
        fontSize: 17,
        fontWeight: '600',
        color: colors.text,
    },
    hint: {
        fontSize: 13,
        color: '#8E8E93',
        marginTop: 2,
    },
});

export default ProfileHeader;