import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import SearchContentCard from './SearchContentCard';
import UserResultRow from './UserResultRow';
import MediaResultTile, { MEDIA_COLUMNS } from './MediaResultTile';
import { PostCard, SearchCard, SearchType, isUserCard, searchContent } from '../../services/api/search/search';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

const TILE_GAP = 2;

type SearchResultsPageProps = {
    type: SearchType;
    query: string;
    active: boolean;
    onScroll?: (event: { nativeEvent: { contentOffset: { y: number } } }) => void;
};

// One page per search tab; it only fetches once it's active, so swiping to a tab loads it lazily.
export default function SearchResultsPage({ type, query, active, onScroll }: SearchResultsPageProps) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { width } = useWindowDimensions();
    const tileSize = (width - TILE_GAP * MEDIA_COLUMNS) / MEDIA_COLUMNS;

    const [cards, setCards] = useState<SearchCard[]>([]);
    const [cursor, setCursor] = useState<string | null>(null);
    const [exhausted, setExhausted] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loadedQuery, setLoadedQuery] = useState('');
    const request = useRef<AbortController | null>(null);

    const fetchPage = useCallback(async (nextCursor: string | null) => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        setLoading(true);
        setError(null);
        try {
            const page = await searchContent(query, type, nextCursor, controller.signal);
            if (controller.signal.aborted) {
                return;
            }
            setCards(current => (nextCursor ? [...current, ...page.cards] : page.cards));
            setCursor(page.cursor);
            setExhausted(page.exhausted);
            setLoading(false);
        } catch (fetchError) {
            if (controller.signal.aborted) {
                return;
            }
            setError(fetchError instanceof Error ? fetchError.message : 'Search failed.');
            setLoading(false);
        }
    }, [query, type]);

    useEffect(() => {
        if (!active || loadedQuery === query) {
            return;
        }
        setLoadedQuery(query);
        setCards([]);
        setCursor(null);
        setExhausted(false);
        fetchPage(null);
    }, [active, query, loadedQuery, fetchPage]);

    useEffect(() => () => request.current?.abort(), []);

    const loadMore = () => {
        if (!loading && !error && !exhausted && cursor) {
            fetchPage(cursor);
        }
    };

    const renderItem = ({ item }: { item: SearchCard }) => {
        if (isUserCard(item)) {
            return <UserResultRow card={item} />;
        }
        return type === 'media'
            ? <MediaResultTile card={item as PostCard} size={tileSize} />
            : <SearchContentCard card={item as PostCard} />;
    };

    const renderEmpty = () => {
        if (loading || loadedQuery !== query) {
            return <ActivityIndicator style={styles.center} color={colors.accent} />;
        }
        if (error) {
            return (
                <View style={styles.center}>
                    <Text style={styles.message}>{error}</Text>
                    <Pressable onPress={() => fetchPage(null)} accessibilityRole="button">
                        <Text style={styles.retry}>Try again</Text>
                    </Pressable>
                </View>
            );
        }
        return <View style={styles.center}><Text style={styles.message}>No results for “{query}”</Text></View>;
    };

    const footer = cards.length > 0 && loading
        ? <ActivityIndicator style={styles.footer} color={colors.accent} />
        : cards.length > 0 && error
            ? (
                <Pressable style={styles.footer} onPress={loadMore} accessibilityRole="button">
                    <Text style={styles.retry}>Couldn’t load more. Tap to retry</Text>
                </Pressable>
            )
            : null;

    return (
        <FlatList
            data={cards}
            keyExtractor={card => `${card.kind}-${card.id}`}
            renderItem={renderItem}
            numColumns={type === 'media' ? MEDIA_COLUMNS : 1}
            columnWrapperStyle={type === 'media' ? styles.gridRow : undefined}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            onScroll={active ? onScroll : undefined}
            scrollEventThrottle={16}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            ListEmptyComponent={renderEmpty}
            ListFooterComponent={footer}
            contentContainerStyle={cards.length === 0 && styles.emptyContent}
        />
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    gridRow: { paddingHorizontal: TILE_GAP / 2 },
    emptyContent: { flexGrow: 1 },
    center: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 10 },
    message: { color: colors.textSecondary, textAlign: 'center', fontSize: 15 },
    retry: { color: colors.accent, fontSize: 14, fontWeight: '600' },
    footer: { minHeight: 56, alignItems: 'center', justifyContent: 'center' },
});
