import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';
import { patchProfile } from '../../services/api/user/currentUser';
import { getUploadErrorMessage, pickAndUploadImage, resolveMediaUrl } from '../../services/api/media';

export type EditableProfile = {
    username?: string;
    bio?: string | null;
    profile_pic?: string | null;
    avatar_url?: string | null;
    banner_url?: string | null;
};

export type ProfileChanges = {
    username?: string;
    bio?: string;
    profile_pic?: string;
    avatar_url?: string;
    banner_url?: string;
};

type Props = {
    visible: boolean;
    profile: EditableProfile | null;
    onClose: () => void;
    onSaved: (changes: ProfileChanges) => void;
};

type Slot = 'avatar' | 'banner';
type Picked = { mediaId: string; url: string } | null;

const BIO_LIMIT = 160;

export default function EditProfileModal({ visible, profile, onClose, onSaved }: Props) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [username, setUsername] = useState('');
    const [bio, setBio] = useState('');
    const [avatar, setAvatar] = useState<Picked>(null);
    const [banner, setBanner] = useState<Picked>(null);
    const [uploading, setUploading] = useState<Slot | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (visible && profile) {
            setUsername(profile.username ?? '');
            setBio(profile.bio ?? '');
            setAvatar(null);
            setBanner(null);
        }
    }, [visible, profile]);

    const busy = saving || uploading !== null;
    const avatarUrl = avatar?.url ?? resolveMediaUrl(profile?.profile_pic ?? profile?.avatar_url);
    const bannerUrl = banner?.url ?? resolveMediaUrl(profile?.banner_url);

    const pickImage = async (slot: Slot) => {
        if (busy) {return;}
        setUploading(slot);
        try {
            const uploaded = await pickAndUploadImage(slot);
            if (!uploaded) {return;}
            const picked = { mediaId: uploaded.media_id, url: resolveMediaUrl(uploaded.url) };
            if (slot === 'avatar') {setAvatar(picked);} else {setBanner(picked);}
        } catch (error) {
            Alert.alert('Upload failed', getUploadErrorMessage(error));
        } finally {
            setUploading(null);
        }
    };

    const save = async () => {
        if (busy) {return;}
        const trimmed = username.trim();
        if (!trimmed) {
            Alert.alert('Username required', 'Please enter a username.');
            return;
        }
        const update: { username?: string; bio?: string; avatar_media_id?: string; banner_media_id?: string } = {};
        const changes: ProfileChanges = {};
        if (trimmed !== (profile?.username ?? '')) {update.username = trimmed; changes.username = trimmed;}
        if (bio !== (profile?.bio ?? '')) {update.bio = bio; changes.bio = bio;}
        if (avatar) {update.avatar_media_id = avatar.mediaId; changes.profile_pic = avatar.url; changes.avatar_url = avatar.url;}
        if (banner) {update.banner_media_id = banner.mediaId; changes.banner_url = banner.url;}
        if (Object.keys(update).length === 0) {
            onClose();
            return;
        }
        setSaving(true);
        try {
            await patchProfile(update);
            onSaved(changes);
            onClose();
        } catch (error) {
            Alert.alert('Could not save', getUploadErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal visible={visible} presentationStyle="pageSheet" animationType="slide" onRequestClose={onClose}>
            <SafeAreaProvider>
                <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                        <View style={styles.header}>
                            <Pressable disabled={saving} onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cancel">
                                <Text style={styles.cancel}>Cancel</Text>
                            </Pressable>
                            <Text style={styles.title}>Edit profile</Text>
                            <Pressable
                                disabled={busy}
                                onPress={save}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel="Save profile"
                                accessibilityState={{ disabled: busy, busy: saving }}
                            >
                                {saving ? <ActivityIndicator color={colors.accent} /> : <Text style={[styles.save, busy && styles.disabled]}>Save</Text>}
                            </Pressable>
                        </View>
                        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                            <Pressable style={styles.banner} onPress={() => pickImage('banner')} accessibilityRole="button" accessibilityLabel="Change banner">
                                {bannerUrl ? <Image source={{ uri: bannerUrl }} style={styles.fill} resizeMode="cover" /> : null}
                                <View style={styles.overlay}>
                                    {uploading === 'banner' ? <ActivityIndicator color="#fff" /> : <Icon name="photo-camera" size={22} color="#fff" />}
                                </View>
                            </Pressable>
                            <Pressable style={styles.avatarWrap} onPress={() => pickImage('avatar')} accessibilityRole="button" accessibilityLabel="Change profile photo">
                                <Image source={avatarUrl ? { uri: avatarUrl } : require('../../icons/avatarB.png')} style={styles.avatar} />
                                <View style={[styles.overlay, styles.avatarOverlay]}>
                                    {uploading === 'avatar' ? <ActivityIndicator color="#fff" /> : <Icon name="photo-camera" size={20} color="#fff" />}
                                </View>
                            </Pressable>
                            <View style={styles.form}>
                                <Text style={styles.label}>Username</Text>
                                <View style={styles.inputRow}>
                                    <Text style={styles.prefix}>@</Text>
                                    <TextInput
                                        value={username}
                                        onChangeText={setUsername}
                                        autoCapitalize="none"
                                        autoCorrect={false}
                                        style={styles.input}
                                        placeholderTextColor={colors.textSecondary}
                                        accessibilityLabel="Username"
                                    />
                                </View>
                                <Text style={styles.label}>Bio</Text>
                                <TextInput
                                    value={bio}
                                    onChangeText={setBio}
                                    multiline
                                    maxLength={BIO_LIMIT}
                                    style={[styles.inputRow, styles.input, styles.bio]}
                                    placeholder="Tell people about yourself"
                                    placeholderTextColor={colors.textSecondary}
                                    accessibilityLabel="Bio"
                                />
                                <Text style={styles.counter}>{bio.length}/{BIO_LIMIT}</Text>
                            </View>
                        </ScrollView>
                    </KeyboardAvoidingView>
                </SafeAreaView>
            </SafeAreaProvider>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
    },
    title: { color: colors.text, fontSize: 17, fontWeight: '700' },
    cancel: { color: colors.text, fontSize: 16 },
    save: { color: colors.accent, fontSize: 16, fontWeight: '700' },
    disabled: { opacity: 0.4 },
    banner: { height: 130, backgroundColor: colors.iconBg },
    fill: { width: '100%', height: '100%' },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.3)',
    },
    avatarWrap: {
        width: 84,
        height: 84,
        marginTop: -34,
        marginLeft: 20,
        borderRadius: 42,
        borderWidth: 3,
        borderColor: colors.background,
        overflow: 'hidden',
        backgroundColor: colors.iconBg,
    },
    avatar: { width: '100%', height: '100%' },
    avatarOverlay: {},
    form: { padding: 20 },
    label: {
        color: colors.textSecondary,
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        marginTop: 12,
        marginBottom: 6,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
        paddingBottom: 8,
    },
    prefix: { color: colors.textSecondary, fontSize: 16, marginRight: 4 },
    input: { flex: 1, color: colors.text, fontSize: 16, padding: 0 },
    bio: { minHeight: 80, textAlignVertical: 'top' },
    counter: { color: colors.textSecondary, fontSize: 12, textAlign: 'right', marginTop: 6 },
});
