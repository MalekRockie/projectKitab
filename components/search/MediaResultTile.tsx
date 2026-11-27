import React, { useMemo } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { PostCard } from '../../services/api/search/search';
import { toFeedPost } from './searchMapping';
import { useTheme } from '../../theme/useTheme';

export const MEDIA_COLUMNS = 3;
const GAP = 2;

function MediaResultTile({ card, size }: { card: PostCard; size: number }) {
    const colors = useTheme();
    const navigation = useNavigation();
    const uri = useMemo(
        () => card.media?.[0]?.url ?? card.blocks.find(block => block.kind === 'image')?.content,
        [card],
    );
    if (!uri) {
        return null;
    }
    return (
        <Pressable
            android_disableSound
            style={{ width: size, height: size, margin: GAP / 2 }}
            onPress={() => navigation.navigate('MainApp' as never, { screen: 'PostScreen', params: { post: toFeedPost(card) } } as never)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Open post by ${card.author.handle}`}
        >
            <View style={{ flex: 1, backgroundColor: colors.iconBg }}>
                <Image source={{ uri }} style={{ flex: 1 }} resizeMode="cover" />
            </View>
        </Pressable>
    );
}

export default React.memo(MediaResultTile);
