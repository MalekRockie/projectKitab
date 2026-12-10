import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';
import { CircleDetails, CircleUpdate } from '../../services/api/messages/circles';
import { getMediaKind, getUploadErrorMessage, normalizeMimeType, resolveMediaUrl, uploadMedia } from '../../services/api/media';

type CircleEditDialogProps = {
    visible: boolean;
    details: CircleDetails | null;
    onClose: () => void;
    onSubmit: (update: CircleUpdate) => Promise<void>;
    onDelete: () => Promise<void>;
};

type ImageSelection = { mediaId: string; url: string } | null | undefined;
type ImageSlot = 'icon' | 'banner';

export default function CircleEditDialog({ visible, details, onClose, onSubmit, onDelete }: CircleEditDialogProps) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [name, setName] = useState('');
    const [icon, setIcon] = useState<ImageSelection>();
    const [banner, setBanner] = useState<ImageSelection>();
    const [animated, setAnimated] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState<ImageSlot | null>(null);
    const selectingImage = useRef(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (visible && details) {
            setName(details.name);
            setIcon(undefined);
            setBanner(undefined);
            setAnimated(details.is_animated_icon);
            setError(null);
        }
    }, [details, visible]);

    const trimmedName = name.trim();
    const busy = saving || uploading !== null;
    const canSave = Boolean(details) && Boolean(trimmedName) && !busy;

    const pickImage = async (slot: ImageSlot) => {
        if (saving || selectingImage.current) {return;}
        selectingImage.current = true;
        setUploading(slot);
        setError(null);
        try {
            const result = await launchImageLibrary({
                mediaType: 'photo',
                selectionLimit: 1,
                assetRepresentationMode: 'compatible',
            });
            if (result.didCancel) {return;}
            if (result.errorCode) {throw new Error(result.errorMessage || 'Could not open the photo library.');}
            const asset = result.assets?.[0];
            if (!asset?.uri) {throw new Error('The selected image could not be read.');}
            const type = normalizeMimeType(asset.type);
            if (getMediaKind(type) !== 'image') {
                throw new Error('Unsupported image type. Use JPEG, PNG or WebP.');
            }
            const uploaded = await uploadMedia({
                uri: asset.uri,
                name: asset.fileName ?? `circle-${slot}.${type.split('/')[1]}`,
                type,
            });
            if (!uploaded.media_id || !uploaded.url) {throw new Error('The upload response is missing the image ID or URL.');}
            const selection = { mediaId: uploaded.media_id, url: uploaded.url };
            if (slot === 'icon') {setIcon(selection);}
            else {setBanner(selection);}
        } catch (failure) {
            const message = getUploadErrorMessage(failure);
            console.warn(`Could not upload circle ${slot}:`, message);
            setError(message);
        } finally {
            selectingImage.current = false;
            setUploading(null);
        }
    };

    const submit = async () => {
        if (!details || !canSave) {return;}
        const update: CircleUpdate = {};
        if (trimmedName !== details.name) {update.name = trimmedName;}
        if (icon) {update.icon_media_id = icon.mediaId;}
        else if (icon === null && (details.icon_media_id || details.icon_url)) {update.icon_media_id = '';}
        if (banner) {update.banner_media_id = banner.mediaId;}
        else if (banner === null && (details.banner_media_id || details.banner_url)) {update.banner_media_id = '';}
        if (animated !== details.is_animated_icon) {update.is_animated_icon = animated;}
        if (!Object.keys(update).length) {
            onClose();
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await onSubmit(update);
            onClose();
        } catch (failure) {
            console.warn('Could not update circle', failure);
            setError('Could not save your changes. Only the owner can edit a circle — check your connection and try again.');
        } finally {
            setSaving(false);
        }
    };

    const close = () => {
        if (!busy) {onClose();}
    };

    const confirmDelete = () => {
        if (!details || busy) {return;}
        Alert.alert(
            `Delete ${details.name}?`,
            'This permanently removes the circle for every member. This cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setSaving(true);
                        setError(null);
                        try {
                            await onDelete();
                            onClose();
                        } catch (failure) {
                            console.warn('Could not delete circle', failure);
                            setError('Could not delete the circle. Only the owner can delete it — try again.');
                        } finally {
                            setSaving(false);
                        }
                    },
                },
            ],
        );
    };

    return (
        <Modal visible={visible} presentationStyle="fullScreen" animationType="slide" onRequestClose={close}>
            <SafeAreaProvider>
                <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
                        <View style={styles.header}>
                            <Pressable disabled={busy} onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close">
                                <Icon name="arrow-back" size={23} color={colors.text} />
                            </Pressable>
                            <View style={styles.titleBlock}>
                                <Text style={styles.title}>Circle settings</Text>
                                <Text style={styles.description} numberOfLines={1}>{details?.name ?? 'Edit circle'}</Text>
                            </View>
                        </View>
                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.scrollContent}
                        >
                            <View style={styles.content}>
                                <Text style={styles.sectionTitle}>Circle details</Text>
                                <Text style={styles.sectionDescription}>Update how your circle appears to members.</Text>
                                <View style={styles.card}>
                                    <Text style={styles.label}>CIRCLE NAME</Text>
                                    <TextInput value={name} onChangeText={setName} editable={!busy} placeholder="Circle name" placeholderTextColor={colors.textSecondary} style={styles.input} maxLength={80} accessibilityLabel="Circle name" />
                                    <Text style={styles.inputHint}>Up to 80 characters</Text>
                                </View>
                                <Text style={styles.sectionTitle}>Appearance</Text>
                                <Text style={styles.sectionDescription}>Choose images for your circle.</Text>
                                <View style={styles.card}>
                                    {(['icon', 'banner'] as const).map(slot => {
                                        const selection = slot === 'icon' ? icon : banner;
                                        const url = selection === undefined
                                            ? (slot === 'icon' ? details?.icon_url : details?.banner_url)
                                            : selection?.url;
                                        return (
                                            <View key={slot} style={slot === 'banner' ? styles.bannerSection : undefined}>
                                                <View style={styles.imageHeading}>
                                                    <View style={styles.titleBlock}>
                                                        <Text style={styles.fieldTitle}>{slot === 'icon' ? 'Circle icon' : 'Circle banner'}</Text>
                                                        <Text style={styles.description} accessibilityLiveRegion="polite">
                                                            {uploading === slot ? 'Uploading image…' : slot === 'icon' ? 'Shown in your circle list.' : 'Shown at the top of your circle.'}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.imageActions}>
                                                        <Pressable disabled={busy} hitSlop={8} onPress={() => pickImage(slot)} accessibilityRole="button" accessibilityLabel={`Choose circle ${slot} image`}>
                                                            <Text style={styles.imageAction}>{url ? 'Change' : 'Choose'}</Text>
                                                        </Pressable>
                                                        {url ? (
                                                            <Pressable disabled={busy} hitSlop={8} onPress={() => slot === 'icon' ? setIcon(null) : setBanner(null)} accessibilityRole="button" accessibilityLabel={`Remove circle ${slot}`}>
                                                                <Text style={styles.removeImage}>Remove</Text>
                                                            </Pressable>
                                                        ) : null}
                                                    </View>
                                                </View>
                                                <Pressable
                                                    disabled={busy}
                                                    onPress={() => pickImage(slot)}
                                                    style={[styles.imagePreview, slot === 'banner' && styles.bannerPreview]}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Choose circle ${slot}`}
                                                >
                                                    {uploading === slot ? <ActivityIndicator color={colors.accent} /> : url
                                                        ? <Image source={{ uri: resolveMediaUrl(url) }} style={styles.previewImage} resizeMode="cover" />
                                                        : <Icon name={slot === 'icon' ? 'add-a-photo' : 'add-photo-alternate'} size={24} color={colors.textSecondary} />}
                                                </Pressable>
                                            </View>
                                        );
                                    })}
                                    <View style={styles.switchRow}>
                                        <View style={styles.titleBlock}>
                                            <Text style={styles.switchTitle}>Animated icon</Text>
                                            <Text style={styles.description}>Turn on for an animated icon.</Text>
                                        </View>
                                        <Switch disabled={busy} value={animated} onValueChange={setAnimated} trackColor={{ false: colors.switchTrackOff, true: colors.accent }} />
                                    </View>
                                </View>
                                <Text style={styles.sectionTitle}>Administration & moderation</Text>
                                <Text style={styles.sectionDescription}>Future tools for managing your circle. These options are not available yet.</Text>
                                <View style={styles.card}>
                                    {[
                                        { title: 'Roles & permissions', description: 'Manage administrator and moderator roles.', icon: 'admin-panel-settings' },
                                        { title: 'Moderation queue', description: 'Review reports and flagged content.', icon: 'flag' },
                                        { title: 'Audit log', description: 'Review moderation and administrative actions.', icon: 'history' },
                                    ].map((item, index) => (
                                        <View key={item.title} style={[styles.futureRow, index > 0 && styles.futureRowBorder]} accessible accessibilityLabel={`${item.title}. ${item.description} Coming soon.`}>
                                            <View style={styles.futureIcon}><Icon name={item.icon} size={20} color={colors.textSecondary} /></View>
                                            <View style={styles.titleBlock}>
                                                <Text style={styles.fieldTitle}>{item.title}</Text>
                                                <Text style={styles.description}>{item.description}</Text>
                                            </View>
                                            <Text style={styles.comingSoon}>Soon</Text>
                                        </View>
                                    ))}
                                </View>
                                {details?.is_owner ? (
                                    <>
                                        <Text style={styles.sectionTitle}>Danger zone</Text>
                                        <Pressable disabled={busy} onPress={confirmDelete} style={styles.deleteButton} accessibilityRole="button" accessibilityLabel="Delete circle">
                                            <Icon name="delete-outline" size={18} color={colors.danger} />
                                            <Text style={styles.deleteText}>Delete circle</Text>
                                        </Pressable>
                                    </>
                                ) : null}
                            </View>
                        </ScrollView>
                        <View style={styles.actions}>
                            {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
                            <Pressable disabled={!canSave} onPress={submit} style={[styles.submitButton, !canSave && styles.submitDisabled]} accessibilityRole="button" accessibilityLabel="Save circle changes">
                                <Text style={styles.submitText}>{saving ? 'Saving…' : uploading ? 'Uploading…' : 'Save changes'}</Text>
                            </Pressable>
                        </View>
                    </KeyboardAvoidingView>
                </SafeAreaView>
            </SafeAreaProvider>
        </Modal>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider, backgroundColor: colors.surface },
    titleBlock: { flex: 1 },
    title: { color: colors.text, fontSize: 18, fontWeight: '700' },
    description: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
    closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    scrollContent: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 28 },
    content: { width: '100%', maxWidth: 640, alignSelf: 'center' },
    sectionTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 24 },
    sectionDescription: { color: colors.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 4, marginBottom: 12 },
    card: { padding: 16, borderRadius: 16, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.divider },
    label: { color: colors.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 0.5, marginBottom: 8 },
    input: { minHeight: 46, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.divider, borderRadius: 12, backgroundColor: colors.surface, color: colors.text, fontSize: 15 },
    inputHint: { color: colors.textSecondary, fontSize: 11, marginTop: 6 },
    fieldTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
    imageHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
    bannerSection: { marginTop: 20, paddingTop: 20, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    imagePreview: { width: 72, height: 72, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.iconBg, alignItems: 'center', justifyContent: 'center' },
    bannerPreview: { width: '100%', height: 120 },
    previewImage: { width: '100%', height: '100%' },
    imageActions: { flexDirection: 'row', gap: 14 },
    imageAction: { color: colors.accent, fontSize: 13, fontWeight: '600' },
    removeImage: { color: colors.danger, fontSize: 13, fontWeight: '600' },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    switchTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
    futureRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    futureRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    futureIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.iconBg },
    comingSoon: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
    error: { color: colors.danger, fontSize: 12, marginBottom: 10 },
    deleteButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 48, marginTop: 12, borderRadius: 12, backgroundColor: colors.dangerBg },
    deleteText: { color: colors.danger, fontSize: 14, fontWeight: '700' },
    actions: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, backgroundColor: colors.surface },
    submitButton: { width: '100%', maxWidth: 640, alignSelf: 'center', minHeight: 48, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
    submitDisabled: { opacity: 0.55 },
    submitText: { color: colors.background, fontSize: 14, fontWeight: '700' },
});
