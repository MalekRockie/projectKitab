import React, { useEffect, useState } from 'react';
import { Image, ImageStyle, StyleProp } from 'react-native';
import Avatar from '../messages/Avatar';
import { resolveMediaUrl } from '../../services/api/media';

type Props = { uri?: string | null; initials: string; tint: string; size?: number };

// force-cache lets iOS reuse the image across screens instead of refetching it. Media URLs are
// immutable per media id, so a changed photo arrives as a new URL.
export const getAvatarSource = (uri?: string | null) => {
    const resolved = resolveMediaUrl(uri);
    return resolved ? { uri: resolved, cache: 'force-cache' as const } : null;
};

// For <Image> sites that show a bundled fallback image instead of initials.
export const avatarImageSource = (uri: string | null | undefined, fallback: number) => getAvatarSource(uri) ?? fallback;

export default function UserAvatar({ uri, initials, tint, size = 40 }: Props) {
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [uri]);
    const source = getAvatarSource(uri);
    if (!source || failed) {
        return <Avatar initials={initials} tint={tint} size={size} />;
    }
    const style: StyleProp<ImageStyle> = { width: size, height: size, borderRadius: size / 2 };
    return <Image source={source} style={style} onError={() => setFailed(true)} />;
}
