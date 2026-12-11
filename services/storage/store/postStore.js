import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'react-native';
import { getAvatarSource } from '../../../components/common/UserAvatar';

const normalizePosts = (postsArray) => {
    const entities = {
        posts: {},
        users: {},
        postblocks: {},
    };
    
    const postIds = [];
    
    postsArray.forEach(post => {
        const { postblocks: responseBlocks, ...postData } = post;
        const postblocks = Array.isArray(responseBlocks) ? responseBlocks : [];
        entities.posts[post.id] = {
            ...postData,
            id: post.id,
            userId: post.user_id,
            likesCount: post.likes_count,
            commentCount: post.comments_count,
            canComment: post.can_comment ?? true,
            commentPermission: post.comment_permission,
            privacyLevel: post.privacy_level,
            createdAt: post.created_at,
            editedAt: post.edited_at,
            isLiked: post.is_liked,
            isBookmarked: post.is_bookmarked ?? false,
            blockIds: postblocks.map(block => block.id),
            layout_mode: String(post.layout_mode ?? 'inline').trim().toLowerCase(),
        };
        
        // Warm the image cache so the avatar is ready whenever this post (or author) is shown.
        const avatarSource = getAvatarSource(post.user_avatar);
        if (avatarSource) {
            Image.prefetch(avatarSource.uri).catch(() => {});
        }

        entities.users[post.user_id] = {
            ...entities.users[post.user_id],
            id: post.user_id,
            username: post.username,
            avatar: post.user_avatar,
            ...(post.display_name !== undefined
                ? { display_name: post.display_name }
                : post.user?.display_name !== undefined ? { display_name: post.user.display_name } : {}),
        };
        
        postblocks.forEach(block => {
            entities.postblocks[block.id] = {
                id: block.id,
                blockType: block.block_type,
                content: block.content,
                displayOrder: block.display_order,
                createdAt: block.created_at,
                mediaId: block.media_id,
                media: block.media,
                postId: post.id,
                };
            });
            postIds.push(post.id);
        });
        
    // console.log("logarray: ", postsArray);
    return {entities, postIds};
};

const enrichedPostsCache = new Map();

const mergeUsers = (existing, incoming) => {
    const users = { ...existing };
    for (const [id, user] of Object.entries(incoming)) {
        users[id] = { ...existing[id], ...user };
    }
    return users;
};

const enrichPost = (postId, entities) => {
    const post = entities.posts[postId];
    if (!post) {
        enrichedPostsCache.delete(postId);
        return null;
    }

    const user = entities.users[post.userId];
    const cacheKey = `${postId}-${post.likesCount}-${post.commentCount}-${post.isLiked}-${post.isBookmarked}-${post.editedAt}-${post.layout_mode}-${post.shared_post_muted}-${post.shared_post_blocked}-${JSON.stringify([post.user_avatar, user?.avatar, user?.username, user?.display_name])}`;
    if (enrichedPostsCache.has(cacheKey)) {
        return enrichedPostsCache.get(cacheKey);
    }
    const blocks = post.blockIds
        .map(id => entities.postblocks[id])
        .filter(Boolean)
        .sort((a, b) => a.displayOrder - b.displayOrder);

    const enrichedPost = {
        ...post,
        user,
        postblocks: blocks,
    };

    for (const key of enrichedPostsCache.keys()){
        if(key.startsWith(`${postId}-`)){
            enrichedPostsCache.delete(key);
        }
    }

    enrichedPostsCache.set(cacheKey, enrichedPost);
    return enrichedPost;
};

const initialState = {
    entities: {
        posts: {},
        users: {},
        postblocks: {},
    },
    feeds: {
        foryou: [],
        following: [],
        community: {},
        profileAll: [],
        profileMedia: [], 
        profileVideo: [],
        profileImages: [],
        profileComments: [],
        profileReplies: [],
    },
    pagination: {
        foryou: { page: 1, hasNext: false, totalPosts: 0 },
        following: { page: 1, hasNext: false, totalPosts: 0 },
        profileAll: { page: 1, hasNext: false, totalPosts: 0 },
        profileMedia: { page: 1, hasNext: false, totalPosts: 0 },
        profileVideo: { page: 1, hasNext: false, totalPosts: 0 },
        profileImages: { page: 1, hasNext: false, totalPosts: 0 },
        profileComments: { page: 1, hasNext: false, totalPosts: 0 },
        profileReplies: { page: 1, hasNext: false, totalPosts: 0 },
    },
};

export const usePStore = create(
    persist(
        (set, get) => ({
            entities: {
                posts: {},
                users: {},
                postblocks: {},
            },

            feeds: {
                foryou: [],
                following: [],
                community: {},
                profileAll: [],
                profileMedia: [],
                profileVideo: [],
                profileImages: [],
                profileComments: [],
                profileReplies: [],
            },

            pagination: {
                foryou: { page: 1, hasNext: false, totalPosts: 0},
                following: { page: 1, hasNext: false, totalPosts: 0},
                profileAll: { page: 1, hasNext: false, totalPosts: 0},
                profileMedia: { page: 1, hasNext: false, totalPosts: 0},
                profileVideo: { page: 1, hasNext: false, totalPosts: 0},
                profileImages: { page: 1, hasNext: false, totalPosts: 0},
                profileComments: { page: 1, hasNext: false, totalPosts: 0},
                profileReplies: { page: 1, hasNext: false, totalPosts: 0},
            },

            ui: {
                activeTab: 'foryou',
                visiblePosts: new Set(),
                isLoading: false,
            },


            addPosts: (apiResponse, feedKey = 'foryou') => {
                const { posts, pagination } = apiResponse;
                // console.log('addPosts called with feedKey:', feedKey);
                // console.log('Posts array:', posts);
                const { entities: normalized, postIds } = normalizePosts(posts);
                // console.log('Normalized postIds:', postIds);

                set(state => {
                    const newState = {
                        ...state,
                        entities: {
                            posts: { ...state.entities.posts, ...normalized.posts },
                            users: mergeUsers(state.entities.users, normalized.users),
                            postblocks: { ...state.entities.postblocks, ...normalized.postblocks },
                        },
                        pagination : {
                            ...state.pagination, 
                            [feedKey]: {
                                page: pagination.page,
                                hasNext: pagination.has_next && posts.length > 0,
                                totalPosts: pagination.total_posts,
                            }
                        }
                    };

                    if(pagination.page === 1) {
                        newState.feeds[feedKey] = postIds;
                    } else {
                        newState.feeds[feedKey] = [...(state.feeds[feedKey] || []), ...postIds];
                    }

                    return newState;
                });

                return postIds;
            },

            getFeedPosts: (feedKey = 'foryou') => {
                const {entities, feeds}  = get();
                const feedIds = feeds[feedKey] || [];

                return feedIds 
                    .map(id => enrichPost(id, entities))
                    .filter(Boolean);
            },

            getPost: (postId) => {
                const {entities} = get();
                return enrichPost(postId, entities);
            },

            addPostEntities: (posts, { bookmarked = false } = {}) => {
                const { entities: normalized, postIds } = normalizePosts(posts);
                if (bookmarked) {
                    Object.values(normalized.posts).forEach(post => { post.isBookmarked = true; });
                }
                set(state => ({
                    entities: {
                        posts: { ...state.entities.posts, ...normalized.posts },
                        users: mergeUsers(state.entities.users, normalized.users),
                        postblocks: { ...state.entities.postblocks, ...normalized.postblocks },
                    },
                }));
                return postIds;
            },

            updatePost: (postId, updates) => {
                set(state => ({
                    entities :{
                        ...state.entities,
                        posts: {
                            ...state.entities.posts,
                            [postId]: {
                                ...state.entities.posts[postId],
                                ...updates,
                            }
                        }
                    }
                }));
            },

            clearFeed: (feedKey) => {
                set(state => ({
                    feeds: { ...state.feeds, [feedKey]: []},
                    pagination: { ...state.pagination, [feedKey]: { page: 1, hasNext: false }}
                }));
            },

            reset: () => set(initialState),

        }),

        {
            name: 'post-store',
            storage: createJSONStorage(() => AsyncStorage),
            partialize: (state) => ({
                entities: state.entities,
                feeds: state.feeds,
                pagination: state.pagination,
            }),

            merge: (persistedState, currentState) => ({
                ...currentState, 
                ...persistedState,
                feeds: {
                    ...currentState.feeds,
                    ...(persistedState?.feeds || {}),
                },
                pagination: {
                    ...currentState.pagination,
                    ...(persistedState?.pagination || {}),
                },
                ui: currentState.ui,
            }),
        }
    )
);