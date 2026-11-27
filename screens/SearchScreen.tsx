import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import SearchHeader from '../components/search/SearchHeader';
import useSubmitSearch from '../components/search/useSubmitSearch';
import useSubmittedInput from '../components/search/useSubmittedInput';
import { useTheme } from '../theme/useTheme';
import { ThemeColors } from '../theme/colors';

// Default search page: submitting opens a SearchResultsScreen on top of it.
export default function SearchScreen() {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const submitSearch = useSubmitSearch();
    const [submitted, setSubmitted] = useState('');
    const [input, setInput] = useSubmittedInput(submitted);

    return (
        <View style={styles.container}>
            <SearchHeader value={input} onChangeText={setInput} onSubmit={() => { setSubmitted(input.trim()); submitSearch(input); }} />
            <View style={styles.center}>
                <Icon name="search" size={44} color={colors.textSecondary} />
                <Text style={styles.message}>Search for people, posts and media</Text>
            </View>
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 10 },
    message: { color: colors.textSecondary, textAlign: 'center', fontSize: 15 },
});
