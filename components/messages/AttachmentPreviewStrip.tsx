import React, { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';
import { PendingAttachment } from '../../services/api/media';

type Props = { attachments: PendingAttachment[]; onRemove: (id: string) => void; wide: boolean };

export default function AttachmentPreviewStrip({ attachments, onRemove, wide }: Props) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors, wide), [colors, wide]);
    if (attachments.length === 0) return null;
    return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip} contentContainerStyle={styles.content}>
            {attachments.map(attachment => (
                <View key={attachment.id} style={styles.tile}>
                    {attachment.previewUri ? <Image source={{ uri: attachment.previewUri }} style={styles.image} /> : <View style={[styles.image, styles.blank]} />}
                    {attachment.kind === 'video' ? (
                        <View style={styles.play} pointerEvents="none"><Icon name="play-arrow" size={22} color="#FFFFFF" /></View>
                    ) : null}
                    <Pressable
                        onPress={() => onRemove(attachment.id)}
                        style={styles.remove}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${attachment.kind}`}
                    >
                        <Icon name="close" size={14} color="#FFFFFF" />
                    </Pressable>
                </View>
            ))}
        </ScrollView>
    );
}

const createStyles = (colors: ThemeColors, wide: boolean) => StyleSheet.create({
    strip: { marginHorizontal: wide ? 18 : 12, marginBottom: 6, flexGrow: 0 },
    content: { gap: 8, paddingTop: 6, paddingRight: 6 },
    tile: { width: 72, height: 72 },
    image: { width: 72, height: 72, borderRadius: 10 },
    blank: { backgroundColor: colors.iconBg },
    play: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    remove: { position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center' },
});
