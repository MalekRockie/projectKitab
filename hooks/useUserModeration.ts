import { useCallback } from 'react';
import { Alert } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { blockUser, muteUser, unblockUser, unmuteUser } from '../services/api/user/moderation';
import type { ModerationList } from '../services/api/user/moderation';

type Flags = { blocked?: boolean; muted?: boolean };

// Shared per-user state, persisted so mutes survive restarts while cached posts are still stale.
const useModerationStore = create<{ flags: Record<string, Flags>; set: (id: string, flags: Flags) => void }>()(
    persist(
        set => ({
            flags: {},
            set: (id, flags) => set(state => ({ flags: { ...state.flags, [id]: { ...state.flags[id], ...flags } } })),
        }),
        { name: 'moderation-store', storage: createJSONStorage(() => AsyncStorage), partialize: state => ({ flags: state.flags }) },
    ),
);

async function updateModeration(id: string, flags: Flags, request: () => Promise<unknown>) {
    const response = await request();
    if (!response) { throw new Error('Moderation request returned no response'); }
    useModerationStore.getState().set(id, flags);
}

export async function removeUserRestriction(id: string, list: ModerationList) {
    await updateModeration(id, { [list]: false }, () => list === 'blocked' ? unblockUser(id) : unmuteUser(id));
}

export function recordUserRestrictions(ids: string[], list: ModerationList) {
    if (!ids.length) { return; }
    useModerationStore.setState(state => {
        const flags = { ...state.flags };
        ids.forEach(id => { flags[id] = { ...flags[id], [list]: true }; });
        return { flags };
    });
}

export function useSharedRestriction(post: any, originalPost: any): 'blocked' | 'muted' | null {
    const authorId = originalPost?.user_id ?? originalPost?.userId ?? originalPost?.user?.id ?? originalPost?.author?.id;
    const flags = useModerationStore(state => (authorId ? state.flags[String(authorId)] : undefined));
    if (flags?.blocked ?? post?.shared_post_blocked) return 'blocked';
    if (flags?.muted ?? post?.shared_post_muted) return 'muted';
    return null;
}

export function useUserModeration(userId?: string | null, initial?: Flags, username?: string) {
    const id = userId ? String(userId) : '';
    const stored = useModerationStore(state => (id ? state.flags[id] : undefined));
    const blocked = stored?.blocked ?? initial?.blocked ?? false;
    const muted = stored?.muted ?? initial?.muted ?? false;
    const name = username ? `@${username}` : 'this user';

    const run = useCallback(async (flags: Flags, request: () => Promise<unknown>) => {
        try {
            await updateModeration(id, flags, request);
            return true;
        } catch {
            Alert.alert('Something went wrong', 'Please try again.');
            return false;
        }
    }, [id]);

    const toggleMute = useCallback(() => {
        if (!id) return Promise.resolve(false);
        return run({ muted: !muted }, () => (muted ? unmuteUser(id) : muteUser(id)));
    }, [id, muted, run]);

    const toggleBlock = useCallback(() => {
        if (!id) return;
        if (blocked) {
            run({ blocked: false }, () => unblockUser(id));
            return;
        }
        Alert.alert(`Block ${name}?`, 'They won\'t be able to interact with you and you won\'t see their posts.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Block', style: 'destructive', onPress: () => run({ blocked: true }, () => blockUser(id)) },
        ]);
    }, [blocked, id, name, run]);

    return { blocked, muted, toggleBlock, toggleMute };
}
