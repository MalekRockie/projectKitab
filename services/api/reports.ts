import { privateApi } from './base';

export const REPORT_CATEGORIES = [
    'CSAM_MINOR_SAFETY',
    'SEXUAL_CONTENT',
    'SELF_HARM',
    'VIOLENCE_THREATS',
    'HATE_SPEECH',
    'HARASSMENT_BULLYING',
    'IMPERSONATION',
    'SPAM_SCAM',
    'OTHER',
] as const;

export type ReportCategory = typeof REPORT_CATEGORIES[number];
export type ReportTargetType = 'POST' | 'COMMENT' | 'USER' | 'MESSAGE';

export type ReportContentInput = {
    targetType: ReportTargetType;
    targetId: string;
    category: ReportCategory;
    reasonDetails?: string;
    contextId?: string;
};

export async function reportContent({
    targetType,
    targetId,
    category,
    reasonDetails,
    contextId,
}: ReportContentInput) {
    const body: {
        target_type: ReportTargetType;
        target_id: string;
        category: ReportCategory;
        reason_details?: string;
        context_id?: string;
    } = {
        target_type: targetType,
        target_id: targetId,
        category,
    };

    if (reasonDetails?.trim()) {
        body.reason_details = reasonDetails.trim();
    }
    if (contextId) {
        body.context_id = contextId;
    }

    const response = await privateApi.post('/api/p/v1/reports', body);
    return response.data;
}
