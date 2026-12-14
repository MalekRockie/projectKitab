import React, { memo, useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Video from 'react-native-video';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';
import { MessageMedia as MessageMediaItem } from '../../services/messages/messageMapping';
import { MediaKind, getRemoteMediaKind } from '../../services/api/media';

const GAP = 4;

function MediaTile({ item, size }: { item: MessageMediaItem; size: number }) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [kind, setKind] = useState<MediaKind | undefined>(item.kind);
    useEffect(() => {
        if (item.kind) return;
        let active = true;
        getRemoteMediaKind(item.url).then(result => { if (active) setKind(result); });
        return () => { active = false; };
    }, [item.kind, item.url]);

    return (
        <View style={[styles.tile, { width: size, height: size }]}>
            {kind === 'video' ? (
                <Video source={{ uri: item.url }} style={styles.fill} controls paused resizeMode="cover" />
            ) : kind === 'image' ? (
                <Image source={{ uri: item.url }} style={styles.fill} resizeMode="cover" />
            ) : null}
        </View>
    );
}

function MessageMedia({ media, maxWidth }: { media: MessageMediaItem[]; maxWidth: number }) {
    // One item gets a wide tile; several share a two-column grid.
    const size = media.length === 1 ? maxWidth : (maxWidth - GAP) / 2;
    return (
        <View style={[styles.grid, { width: maxWidth }]}>
            {media.map(item => <MediaTile key={item.id} item={item} size={size} />)}
        </View>
    );
}

const styles = StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP, marginTop: 6 },
});

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    tile: { borderRadius: 10, overflow: 'hidden', backgroundColor: colors.iconBg },
    fill: { width: '100%', height: '100%' },
});

export default memo(MessageMedia);
