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

// Opens the photo library and uploads the chosen image. Resolves null when cancelled.
export async function pickAndUploadImage(fallbackName: string): Promise<UploadedMedia | null> {
    const { launchImageLibrary } = require('react-native-image-picker');
    const result = await launchImageLibrary({
        mediaType: 'photo',
        selectionLimit: 1,
        assetRepresentationMode: 'compatible',
    });
    if (result.didCancel) return null;
    if (result.errorCode) throw new Error(result.errorMessage || 'Could not open the photo library.');
    const asset = result.assets?.[0];
    if (!asset?.uri) throw new Error('The selected image could not be read.');
    const type = normalizeMimeType(asset.type);
    if (getMediaKind(type) !== 'image') throw new Error('Unsupported image type. Use JPEG, PNG or WebP.');
    const uploaded = await uploadMedia({
        uri: asset.uri,
        name: asset.fileName ?? `${fallbackName}.${type.split('/')[1]}`,
        type,
    });
    if (!uploaded.media_id || !uploaded.url) throw new Error('The upload response is missing the image ID or URL.');
    return uploaded;
}

export const PREVIEW_FRAME_MS = 750;

// Local-only preview for the composer. Uses the frame at 750ms, or the first
// frame when the video is shorter than that. Returns null if it can't be read.
export async function getVideoPreviewFrame(uri: string, durationSeconds?: number): Promise<string | null> {
    const durationMs = (durationSeconds ?? 0) * 1000;
    const timeStamp = durationMs > PREVIEW_FRAME_MS ? PREVIEW_FRAME_MS : 0;
    try {
        // Required lazily: the library throws on import when the native module isn't in the build.
        const { createThumbnail } = require('react-native-create-thumbnail');
        // The iOS implementation treats non-http urls as plain paths, so "file://" must be removed.
        const url = decodeURIComponent(uri.replace(/^file:\/\//, ''));
        const { path } = await createThumbnail({ url, timeStamp });
        return path;
    } catch (error) {
        console.log('Video preview frame failed:', error);
        return null;
    }
}

export type PendingAttachment = PickedMedia & { id: string; kind: MediaKind; previewUri: string };

let attachmentCounter = 0;

// Lets the user choose photos and videos without uploading them; the upload happens when they send.
export async function pickAttachments(limit: number): Promise<{ attachments: PendingAttachment[]; errors: string[] }> {
    const { launchImageLibrary } = require('react-native-image-picker');
    const result = await launchImageLibrary({
        mediaType: 'mixed',
        selectionLimit: limit,
        assetRepresentationMode: 'compatible',
    });
    if (result.didCancel) return { attachments: [], errors: [] };
    if (result.errorCode) throw new Error(result.errorMessage || 'Could not open the photo library.');
    const attachments: PendingAttachment[] = [];
    const errors: string[] = [];
    for (const asset of (result.assets ?? []).slice(0, limit)) {
        const type = normalizeMimeType(asset.type);
        const kind = getMediaKind(type);
        if (!asset.uri || !kind) {
            errors.push(`Unsupported file (${type || 'unknown type'}). Use JPEG, PNG or WebP images, or MP4 videos.`);
            continue;
        }
        const previewUri = kind === 'video' ? await getVideoPreviewFrame(asset.uri, asset.duration) : asset.uri;
        attachmentCounter += 1;
        attachments.push({
            id: `attachment-${Date.now()}-${attachmentCounter}`,
            uri: asset.uri,
            name: asset.fileName ?? `upload.${type.split('/')[1]}`,
            type,
            kind,
            previewUri: previewUri ?? '',
        });
    }
    return { attachments, errors };
}

// Uploads in order so the media IDs keep the order the user picked.
export async function uploadAttachments(attachments: PendingAttachment[]): Promise<string[]> {
    const ids: string[] = [];
    for (const attachment of attachments) {
        const uploaded = await uploadMedia(attachment);
        if (!uploaded.media_id) throw new Error('The upload response is missing the media ID.');
        ids.push(uploaded.media_id);
    }
    return ids;
}

const remoteKindCache = new Map<string, Promise<MediaKind>>();

// Messages only carry media IDs, so the type is read from the served file's Content-Type.
export function getRemoteMediaKind(url: string): Promise<MediaKind> {
    let kind = remoteKindCache.get(url);
    if (!kind) {
        kind = fetch(url, { method: 'HEAD' })
            .then(response => (response.headers.get('content-type') ?? '').startsWith('video/') ? 'video' as const : 'image' as const)
            .catch(() => {
                remoteKindCache.delete(url);
                return 'image' as const;
            });
        remoteKindCache.set(url, kind);
    }
    return kind;
}
