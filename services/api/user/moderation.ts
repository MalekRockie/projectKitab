import { privateApi } from '../base';

export type ModerationList = 'blocked' | 'muted';
export type ModeratedUser = {
    id: string;
    username: string;
    display_name: string | null;
    avatar_url: string | null;
};
export type ModeratedUserPage = { users: ModeratedUser[]; next_cursor: string | null };

const path = (userId: string, action: 'block' | 'mute') => `/api/p/v1/users/${userId}/${action}`;

function isModeratedUser(user: unknown): user is ModeratedUser {
    if (!user || typeof user !== 'object') { return false; }
    return 'id' in user && typeof user.id === 'string' && user.id.length > 0
        && 'username' in user && typeof user.username === 'string'
        && 'display_name' in user && (user.display_name === null || typeof user.display_name === 'string')
        && 'avatar_url' in user && (user.avatar_url === null || typeof user.avatar_url === 'string');
}

export async function getModeratedUsers(list: ModerationList, cursor?: string): Promise<ModeratedUserPage> {
    const response = await privateApi.get(`/api/p/v1/users/me/${list}`, {
        params: cursor ? { cursor } : {},
    });
    const data: unknown = response?.data;
    if (!data || typeof data !== 'object' || !('users' in data) || !Array.isArray(data.users)
        || !('next_cursor' in data) || (data.next_cursor !== null && (typeof data.next_cursor !== 'string' || !data.next_cursor))
        || !data.users.every(isModeratedUser)) {
        throw new Error('Invalid moderated users response');
    }
    return { users: data.users, next_cursor: data.next_cursor };
}

export const blockUser = (userId: string) => privateApi.put(path(userId, 'block'));
export const unblockUser = (userId: string) => privateApi.delete(path(userId, 'block'));
export const muteUser = (userId: string) => privateApi.put(path(userId, 'mute'));
export const unmuteUser = (userId: string) => privateApi.delete(path(userId, 'mute'));
