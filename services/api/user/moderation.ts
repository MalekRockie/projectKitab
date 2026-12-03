import { privateApi } from '../base';

const path = (userId: string, action: 'block' | 'mute') => `/api/p/v1/users/${userId}/${action}`;

export const blockUser = (userId: string) => privateApi.put(path(userId, 'block'));
export const unblockUser = (userId: string) => privateApi.delete(path(userId, 'block'));
export const muteUser = (userId: string) => privateApi.put(path(userId, 'mute'));
export const unmuteUser = (userId: string) => privateApi.delete(path(userId, 'mute'));
