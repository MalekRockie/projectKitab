import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import SearchHeader from '../components/search/SearchHeader';
import SearchTabs from '../components/search/SearchTabs';
import SearchResultsPage from '../components/search/SearchResultsPage';
import useSubmitSearch from '../components/search/useSubmitSearch';
import useSubmittedInput from '../components/search/useSubmittedInput';
import SwipePager from '../components/common/SwipePager';
import { SearchType } from '../services/api/search/search';
import { useTheme } from '../theme/useTheme';
import { ThemeColors } from '../theme/colors';

const TABS: ReadonlyArray<{ key: SearchType; label: string }> = [
    { key: 'top', label: 'Top' },
    { key: 'relevant', label: 'Relevant' },
    { key: 'users', label: 'Users' },
    { key: 'media', label: 'Media' },
];

// One instance per submitted search. The stack keeps earlier instances mounted, so
// their tab, results and scroll position are intact when the user navigates back.
export function SearchResultsScreen({ route }: { route: { params?: object } }) {
    const { query = '' } = (route.params ?? {}) as { query?: string };
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const navigation = useNavigation();
    const submitSearch = useSubmitSearch();
    const [input, setInput] = useSubmittedInput(query);
    const [tabIndex, setTabIndex] = useState(0);

    return (
        <View style={styles.container}>
            <SearchHeader
                value={input}
                onChangeText={setInput}
                onSubmit={() => submitSearch(input)}
                onBack={() => navigation.goBack()}
            />
            <SearchTabs tabs={TABS} active={TABS[tabIndex].key} onChange={key => setTabIndex(TABS.findIndex(tab => tab.key === key))} />
            <SwipePager index={tabIndex} onIndexChange={setTabIndex}>
                {TABS.map((tab, index) => (
                    <SearchResultsPage key={tab.key} type={tab.key} query={query} active={tabIndex === index} />
                ))}
            </SwipePager>
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
});
