import { resolveMediaUrl } from "../media";
import { privateApi } from "../base";


const api = privateApi;

/** @typedef {{ page?: number, limit?: number, hasMedia?: boolean, mediaType?: string, includeComments?: boolean, includeReplies?: boolean, commentsLimit?: number, repliesLimit?: number }} MyPostsOptions */

export async function getCurrentUser (updateProfile) {
    const user = await getAccount();
    if (!user) return null;

    updateProfile({
        userId: user.id,
        username: user.username,
        displayName: user.display_name ?? '',
        bio: user.bio ?? '',
        createdAt: user.created_at,
        updatedAt: user.updated_at,
        profilePic: resolveMediaUrl(user.avatar_url),
        onboardingCompleted: user.onboarding_completed ?? false,
    });
    return user;
    };

export async function getPublicProfile(userId) {
    try {
        const response = await api.get(`/api/p/v1/getUserProfile/${encodeURIComponent(userId)}`);
        return response.data.profile ?? null;
    } catch (error) {
        console.log('Could not load public profile', error);
        return null;
    }
}

export async function toggleFollowUser(userId) {
    await api.post(`/api/p/v1/follow/${encodeURIComponent(userId)}`);
}

/** @param {{ username?: string, bio?: string, avatar_media_id?: string, banner_media_id?: string }} update */
export async function patchProfile(update) {
    const response = await api.patch('/api/p/v1/updateProfile', update);
    return response.data;
}

export async function getAccount () {
    try {
        const response = await api.get('/api/p/v1/account')
        return response.data?.user ?? null;
    } catch (error){
        console.log(error);
        return null;
    }
}

/** @param {MyPostsOptions} [options] */
export async function getMyPosts(options = {}) {
    const {
        page = 1,
        limit = 20,
        hasMedia,
        mediaType,
        includeComments = false,
        includeReplies = false,
        commentsLimit,
        repliesLimit,
    } = options;
    const params = { page, limit };
    if (hasMedia !== undefined) params.has_media = hasMedia;
    if (mediaType) params.media_type = mediaType;
    if (includeComments) params.include_comments = true;
    if (includeReplies) params.include_replies = true;
    if (commentsLimit !== undefined) params.comments_limit = commentsLimit;
    if (repliesLimit !== undefined) params.replies_limit = repliesLimit;

    const response = await api.get('/api/p/v1/users/me/posts', { params });
    return applyProfileAvatar(response.data);
}

/** @param {string} userId @param {{ page?: number, limit?: number }} [options] */
export async function getUserPosts(userId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const response = await api.get(`/api/p/v1/users/${encodeURIComponent(userId)}/posts`, { params: { page, limit } });
    return applyProfileAvatar(response.data);
}

/** @param {{ page?: number, limit?: number }} [options] */
export async function getMyComments(options = {}) {
    const { page = 1, limit = 20 } = options;
    const response = await api.get('/api/p/v1/users/me/posts', { params: { type: 'comments', page, limit } });
    return response.data;
}

/** @param {string} userId @param {{ page?: number, limit?: number }} [options] */
export async function getUserComments(userId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const response = await api.get(`/api/p/v1/users/${encodeURIComponent(userId)}/comments`, { params: { page, limit } });
    return response.data;
}

function applyProfileAvatar(data) {
    if (Array.isArray(data?.posts) && (typeof data.avatar_url === 'string' || data.avatar_url === null)) {
        return {
            ...data,
            posts: data.posts.map(post => ({ ...post, user_avatar: data.avatar_url })),
        };
    }
    return data;
}