import { useCallback } from 'react';
import { Keyboard } from 'react-native';
import { StackActions, useNavigation } from '@react-navigation/native';

// Every submitted search is pushed as its own results screen so back walks through earlier searches.
export default function useSubmitSearch() {
    const navigation = useNavigation();
    return useCallback((text: string) => {
        const query = text.trim();
        if (!query) {
            return;
        }
        Keyboard.dismiss();
        navigation.dispatch(StackActions.push('SearchResults', { query }));
    }, [navigation]);
}
