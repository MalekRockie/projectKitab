import React, { useEffect, useMemo, useState } from 'react';
import {
    ScrollView,
    View,
    Text,
    TextInput,
    StyleSheet,
    TouchableOpacity,
    StatusBar,
    Image,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from '@react-native-vector-icons/ionicons';

import SectionHeader from '../components/settings/SectionHeader';
import SettingRow from '../components/settings/SettingRow';
import ActionButton from '../components/Buttons/ActionButton';
import { Datefield } from '../components/DateField';
import { useCUserStore } from '../services/storage/store/cUserStore';
import { useUserSettingsStore } from '../services/storage/store/useSettingsStore';
import { getAccount, patchProfile } from '../services/api/user/currentUser';
import { getUploadErrorMessage, pickAndUploadImage, resolveMediaUrl } from '../services/api/media';
import { useTheme } from '../theme/useTheme';
import { ThemeColors, darkColors } from '../theme/colors';
import ScreenHeader from '../components/common/ScreenHeader';

/* ─── local reusable input ─── */
interface FormFieldProps {
    label: string;
    value: string;
    onChangeText: (text: string) => void;
    prefix?: string;
    multiline?: boolean;
    maxLength?: number;
    keyboardType?: 'default' | 'email-address';
    autoCapitalize?: 'none' | 'sentences';
}

const FormField: React.FC<FormFieldProps> = ({
    label,
    value,
    onChangeText,
    prefix,
    multiline = false,
    maxLength,
    keyboardType = 'default',
    autoCapitalize = 'sentences',
}) => {
    const colors = useTheme();
    const fieldStyles = useMemo(() => createFieldStyles(colors), [colors]);

    return (
        <View style={fieldStyles.wrapper}>
            <Text style={fieldStyles.label}>{label}</Text>
            <View style={fieldStyles.inputRow}>
                {prefix && <Text style={fieldStyles.prefix}>{prefix}</Text>}
                <TextInput
                    value={value}
                    onChangeText={onChangeText}
                    multiline={multiline}
                    maxLength={maxLength}
                    keyboardType={keyboardType}
                    autoCapitalize={autoCapitalize}
                    placeholderTextColor={colors.textSecondary}
                    style={[fieldStyles.input, multiline && fieldStyles.inputMultiline]}
                />
            </View>
        </View>
    );
};

const createFieldStyles = (colors: ThemeColors) => StyleSheet.create({
    wrapper: {
        paddingVertical: 12,
        paddingHorizontal: 16,
    },
    label: {
        fontSize: 13,
        fontWeight: '500',
        color: colors.textSecondary,
        marginBottom: 6,
        textTransform: 'uppercase',
        letterSpacing: 0.3,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
        paddingBottom: 8,
    },
    prefix: {
        fontSize: 16,
        color: colors.textSecondary,
        marginRight: 4,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: colors.text,
        padding: 0,
    },
    inputMultiline: {
        minHeight: 60,
        textAlignVertical: 'top',
    },
});

/* ─── screen ─── */
const AccountSettingsScreen: React.FC = () => {

    const navigation = useNavigation();
    const updateProfile  = useCUserStore(state => state.updateProfile);
    const updateSettings = useUserSettingsStore(state => state.updateSettings);

    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const isDark = colors === darkColors;

    const [displayName, setDisplayName] = useState('');
    const [username, setUsername] = useState('');
    const [bio, setBio] = useState('');
    const [birthday, setBirthday] = useState<Date | null>(null);
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState<'avatar' | 'banner' | null>(null);
    const [original, setOriginal] = useState({ username: '', bio: '' });
    const [avatar, setAvatar] = useState({ url: '', mediaId: '' });
    const [banner, setBanner] = useState({ url: '', mediaId: '' });

    useEffect(() => {
        const fetchAccount = async () => {
            try {
                setLoading(true);
                const accountDetails = await getAccount();
                
                if (accountDetails) {
                    setDisplayName(accountDetails.display_name || '');
                    setUsername(accountDetails.username || '');
                    setBio(accountDetails.bio || '');
                    if (accountDetails?.date_of_birth) {
                        setBirthday(new Date(accountDetails.date_of_birth));
                    }
                    setEmail(accountDetails.email || '');
                    setOriginal({ username: accountDetails.username || '', bio: accountDetails.bio || '' });
                    setAvatar({ url: resolveMediaUrl(accountDetails.avatar_url), mediaId: '' });
                    setBanner({ url: resolveMediaUrl(accountDetails.banner_url), mediaId: '' });
                }
            } catch (error) {
                console.error('Error fetching account:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchAccount();
    }, []);

    const pickImage = async (slot: 'avatar' | 'banner') => {
        if (uploading || saving) { return; }
        setUploading(slot);
        try {
            const uploaded = await pickAndUploadImage(slot);
            if (!uploaded) { return; }
            const next = { url: resolveMediaUrl(uploaded.url), mediaId: uploaded.media_id };
            if (slot === 'avatar') { setAvatar(next); } else { setBanner(next); }
        } catch (error) {
            Alert.alert('Upload failed', getUploadErrorMessage(error));
        } finally {
            setUploading(null);
        }
    };

    const save = async () => {
        if (saving || uploading || loading) { return; }
        const trimmedUsername = username.trim();
        if (!trimmedUsername) {
            Alert.alert('Username required', 'Please enter a username.');
            return;
        }
        const update: { username?: string; bio?: string; avatar_media_id?: string; banner_media_id?: string } = {};
        if (trimmedUsername !== original.username) { update.username = trimmedUsername; }
        if (bio !== original.bio) { update.bio = bio; }
        if (avatar.mediaId) { update.avatar_media_id = avatar.mediaId; }
        if (banner.mediaId) { update.banner_media_id = banner.mediaId; }
        if (Object.keys(update).length === 0) {
            navigation.goBack();
            return;
        }
        setSaving(true);
        try {
            await patchProfile(update);
            updateProfile({
                username: trimmedUsername,
                bio,
                ...(avatar.mediaId ? { profilePic: avatar.url } : {}),
            });
            navigation.goBack();
        } catch (error) {
            Alert.alert('Could not save', getUploadErrorMessage(error));
        } finally {
            setSaving(false);
        }
    };
    return (
        <View style={styles.container}>
            <StatusBar
                barStyle={isDark ? 'light-content' : 'dark-content'}
                backgroundColor={colors.background}
            />
            <ScreenHeader title={"Account Settings"}/>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* ── Banner ── */}
                <TouchableOpacity style={styles.banner} activeOpacity={0.8} onPress={() => pickImage('banner')} accessibilityRole="button" accessibilityLabel="Change banner">
                    {banner.url ? <Image source={{ uri: banner.url }} style={styles.bannerImage} resizeMode="cover" /> : null}
                    <View style={styles.bannerLabel}>
                        {uploading === 'banner' ? <ActivityIndicator color="#fff" /> : <Icon name="image-outline" size={18} color="#fff" />}
                        <Text style={styles.bannerText}>Change banner</Text>
                    </View>
                </TouchableOpacity>

                {/* ── Avatar ── */}
                <View style={styles.avatarSection}>
                    <View style={styles.avatarWrap}>
                        <View style={styles.avatar}>
                            {avatar.url
                                ? <Image source={{ uri: avatar.url }} style={styles.avatarImage} />
                                : <Icon name="person" size={36} color={colors.textSecondary} />}
                        </View>
                        <TouchableOpacity
                            style={styles.cameraBadge}
                            activeOpacity={0.8}
                            onPress={() => pickImage('avatar')}
                            accessibilityRole="button"
                            accessibilityLabel="Change profile photo"
                        >
                            {uploading === 'avatar' ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="camera" size={14} color="#fff" />}
                        </TouchableOpacity>
                    </View>
                    <TouchableOpacity activeOpacity={0.6} onPress={() => pickImage('avatar')}>
                        <Text style={styles.changePhotoText}>Change profile photo</Text>
                    </TouchableOpacity>
                </View>

            {/* ── Profile ── */}
            <SectionHeader title="Profile" />
            <View style={styles.card}>
                <FormField
                    label="Display name"
                    value={displayName}
                    onChangeText={setDisplayName}
                />
                <View style={styles.divider} />
                <FormField
                    label="Username"
                    value={username}
                    onChangeText={setUsername}
                    prefix="@"
                    autoCapitalize="none"
                />
                <View style={styles.divider} />
                <FormField
                    label="Bio"
                    value={bio}
                    onChangeText={setBio}
                    multiline
                    maxLength={160}
                />
            </View>

            {/* ── Contact ── */}
            <SectionHeader title="Contact" />
            <View style={styles.card}>
                <SettingRow
                    icon="mail-outline"
                    label="Email"
                    meta={`${email} • Verified`}
                    onPress={() => console.log("change email")}
                />
                <View style={styles.divider} />
                <SettingRow
                    icon="call-outline"
                    label="Phone number"
                    meta="Not set"
                    onPress={() => console.log("phone number")}
                    // onPress={() => navigation.navigate('ChangePhone' as never)}
                />
            </View>

            {/* ── Personal info ── */}
            <SectionHeader title="Personal info" />
            <View style={styles.card}>
                <View style={styles.dateWrapper}>
                    <Datefield
                        date={birthday}
                        label="Birthday"
                        error={null}
                        onChange={setBirthday}
                    />
                </View>
            </View>

            {/* ── Security ── */}
            <SectionHeader title="Security" />
            <View style={styles.card}>
                <SettingRow
                    icon="lock-closed-outline"
                    label="Change password"
                    onPress={() => console.log("password")}
                    // onPress={() => navigation.navigate('ChangePassword' as never)}
                />
                <View style={styles.divider} />
                <SettingRow
                    icon="shield-checkmark-outline"
                    label="Two-factor authentication"
                    meta="Off"
                    onPress={() => console.log("2fa")}
                    // onPress={() => navigation.navigate('TwoFactor' as never)}
                />
            </View>

            {/* ── Save CTA ── */}
            <View style={styles.buttonContainer}>
                <ActionButton
                    title={saving ? 'Saving…' : 'Save changes'}
                    size="lg"
                    width={350}
                    onPress={save}
                    disabled={saving || loading || uploading !== null}
                />
            </View>

            <View style={{ height: 40 }} />
            </ScrollView>
        </View>
    );
};

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        paddingTop: 16,
    },
    avatarSection: {
        alignItems: 'center',
        marginBottom: 8,
    },
    avatarWrap: {
        position: 'relative',
    },
    banner: {
        height: 130,
        marginHorizontal: 16,
        marginBottom: -24,
        borderRadius: 10,
        overflow: 'hidden',
        backgroundColor: colors.switchTrackOff,
        justifyContent: 'flex-end',
    },
    bannerImage: {
        ...StyleSheet.absoluteFillObject,
    },
    bannerLabel: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-end',
        gap: 6,
        margin: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 14,
        backgroundColor: 'rgba(0,0,0,0.55)',
    },
    bannerText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '600',
    },
    avatarImage: {
        width: 88,
        height: 88,
        borderRadius: 44,
    },
    avatar: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: colors.switchTrackOff,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cameraBadge: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#0037ff',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 3,
        borderColor: colors.background,
    },
    changePhotoText: {
        marginTop: 10,
        fontSize: 15,
        fontWeight: '500',
        color: '#0037ff',
    },
    card: {
        backgroundColor: colors.surface,
        marginHorizontal: 16,
        borderRadius: 10,
        overflow: 'hidden',
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.divider,
        marginLeft: 16,
    },
    dateWrapper: {
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    buttonContainer: {
        marginHorizontal: 16,
        marginTop: 24,
    },
});

export default AccountSettingsScreen;