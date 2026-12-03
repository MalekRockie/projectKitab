import { privateApi } from '../services/api/base';
import { reportContent } from '../services/api/reports';

jest.mock('../services/api/base', () => ({
    privateApi: { post: jest.fn().mockResolvedValue({ data: { id: 'report-1' } }) },
}));

it('submits post reports to the reports endpoint with optional details', async () => {
    await reportContent({
        targetType: 'POST',
        targetId: 'post-1',
        category: 'SEXUAL_CONTENT',
        reasonDetails: '  Contains explicit content  ',
    });

    expect(privateApi.post).toHaveBeenCalledWith('/api/p/v1/reports', {
        target_type: 'POST',
        target_id: 'post-1',
        category: 'SEXUAL_CONTENT',
        reason_details: 'Contains explicit content',
    });
});

it('submits comment reports and includes context only when supplied', async () => {
    await reportContent({ targetType: 'COMMENT', targetId: 'comment-1', category: 'HARASSMENT_BULLYING' });

    expect(privateApi.post).toHaveBeenCalledWith('/api/p/v1/reports', {
        target_type: 'COMMENT',
        target_id: 'comment-1',
        category: 'HARASSMENT_BULLYING',
    });
});

it('submits user reports with the user id', async () => {
    await reportContent({ targetType: 'USER', targetId: 'user-1', category: 'IMPERSONATION' });

    expect(privateApi.post).toHaveBeenCalledWith('/api/p/v1/reports', {
        target_type: 'USER',
        target_id: 'user-1',
        category: 'IMPERSONATION',
    });
});
