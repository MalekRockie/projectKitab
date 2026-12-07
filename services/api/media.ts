import { API_BASE_URL } from '../../config/env';
import { privateApi } from './base';

export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const VIDEO_MIME_TYPES = ['video/mp4'];

export type MediaKind = 'image' | 'video';

export type PickedMedia = { uri: string; name: string; type: string };

export type UploadedMedia = {
    media_id: string;
    url: string;
    mime_type: string;
    file_size_bytes: number;
    width: number;
    height: number;
    duration_ms?: number;
};

// react-native-image-picker reports iOS JPEGs as image/jpg.
export const normalizeMimeType = (mimeType?: string | null) =>
    mimeType === 'image/jpg' ? 'image/jpeg' : mimeType ?? '';

export const getMediaKind = (mimeType?: string | null): MediaKind | null => {
    if (mimeType && IMAGE_MIME_TYPES.includes(mimeType)) return 'image';
    if (mimeType && VIDEO_MIME_TYPES.includes(mimeType)) return 'video';
    return null;
};

// The server returns uploaded media as a path such as /local-media/<id>.
export const resolveMediaUrl = (url?: string | null) =>
    url && url.startsWith('/') ? `${API_BASE_URL}${url}` : url ?? '';

export async function uploadMedia(file: PickedMedia): Promise<UploadedMedia> {
    if (!getMediaKind(file.type)) {
        throw new Error('Unsupported media type. Use JPEG, PNG, WebP or MP4.');
    }
    const form = new FormData();
    // React Native's FormData accepts a { uri, name, type } descriptor in place of a Blob.
    form.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
    const response = await privateApi.post('/api/p/v1/media', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000,
    });
    return response.data;
}

// Surfaces the backend's message ({ error } or { message }), falling back by failure type.
export function getUploadErrorMessage(error: any): string {
    const data = error?.response?.data;
    const serverMessage =
        typeof data === 'string' ? data : data?.error ?? data?.message;
    if (typeof serverMessage === 'string' && serverMessage.trim()) {
        return serverMessage.trim();
    }
    if (error?.response) return 'Upload failed. Please try again.';
    if (error?.message && !error?.request) return error.message;
    return 'Could not reach the server. Check your connection and try again.';
}
