import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';

// Input text that snaps back to the query this screen represents whenever it regains focus,
// discarding anything typed but not submitted (e.g. text used to start a newer search).
export default function useSubmittedInput(query: string) {
    const [input, setInput] = useState(query);
    useFocusEffect(useCallback(() => setInput(query), [query]));
    return [input, setInput] as const;
}
