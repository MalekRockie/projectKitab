import React, { useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { reportContent, ReportCategory, ReportTargetType } from '../../services/api/reports';
import { ThemeColors } from '../../theme/colors';
import { useTheme } from '../../theme/useTheme';

const CATEGORY_LABELS: Record<ReportCategory, string> = {
    CSAM_MINOR_SAFETY: 'Child safety',
    SEXUAL_CONTENT: 'Sexual content',
    SELF_HARM: 'Self-harm',
    VIOLENCE_THREATS: 'Violence or threats',
    HATE_SPEECH: 'Hate speech',
    HARASSMENT_BULLYING: 'Harassment or bullying',
    IMPERSONATION: 'Impersonation',
    SPAM_SCAM: 'Spam or scam',
    OTHER: 'Other',
};

type Props = {
    visible: boolean;
    targetType: ReportTargetType;
    targetId?: string;
    contextId?: string;
    onClose: () => void;
};

const ReportContentSheet = ({ visible, targetType, targetId, contextId, onClose }: Props) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [category, setCategory] = useState<ReportCategory | null>(null);
    const [reasonDetails, setReasonDetails] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const close = () => {
        if (submitting) {
            return;
        }
        setCategory(null);
        setReasonDetails('');
        onClose();
    };

    const submit = async () => {
        if (!targetId || !category || submitting) {
            return;
        }
        setSubmitting(true);
        try {
            await reportContent({ targetType, targetId, category, reasonDetails, contextId });
            setCategory(null);
            setReasonDetails('');
            onClose();
            Alert.alert('Report submitted', 'Thank you for helping keep the community safe.');
        } catch {
            Alert.alert('Could not submit report', 'Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    const targetLabel = targetType === 'POST' ? 'post' : targetType === 'COMMENT' ? 'comment' : targetType === 'MESSAGE' ? 'message' : 'user';
    const content = (
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    <View style={styles.heading}>
                        <Text style={styles.title}>Report {targetLabel}</Text>
                        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close report form">
                            <Icon name="close" size={23} color={colors.textSecondary} />
                        </Pressable>
                    </View>
                    <Text style={styles.subtitle}>Why are you reporting this {targetLabel}?</Text>
                    <ScrollView style={styles.categories} keyboardShouldPersistTaps="handled">
                        {(Object.entries(CATEGORY_LABELS) as [ReportCategory, string][]).map(([value, label]) => {
                            const selected = category === value;
                            return (
                                <Pressable
                                    key={value}
                                    onPress={() => setCategory(value)}
                                    style={({ pressed }) => [styles.category, pressed && styles.pressed]}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected }}
                                >
                                    <Text style={styles.categoryText}>{label}</Text>
                                    <Icon
                                        name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                                        size={21}
                                        color={selected ? colors.accent : colors.textSecondary}
                                    />
                                </Pressable>
                            );
                        })}
                    </ScrollView>
                    <TextInput
                        value={reasonDetails}
                        onChangeText={setReasonDetails}
                        placeholder="Add details (optional)"
                        placeholderTextColor={colors.textSecondary}
                        multiline
                        maxLength={1000}
                        style={styles.details}
                        accessibilityLabel="Report details"
                    />
                    <Pressable
                        onPress={submit}
                        disabled={!category || !targetId || submitting}
                        style={({ pressed }) => [
                            styles.submit,
                            (!category || !targetId || submitting) && styles.submitDisabled,
                            pressed && styles.pressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel="Submit report"
                        accessibilityState={{ disabled: !category || !targetId || submitting, busy: submitting }}
                    >
                        {submitting
                            ? <ActivityIndicator color={colors.background} />
                            : <Text style={styles.submitText}>Submit report</Text>}
                    </Pressable>
                </View>
    );

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
            <View style={styles.overlay}>
                <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Dismiss report form" />
                {content}
            </View>
        </Modal>
    );
};

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
    sheet: {
        maxHeight: '90%',
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 28,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        backgroundColor: colors.surface,
    },
    handle: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.divider,
        marginBottom: 16,
    },
    heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { color: colors.text, fontSize: 20, fontWeight: '700' },
    subtitle: { color: colors.textSecondary, marginTop: 5, marginBottom: 10 },
    categories: { flexGrow: 0, flexShrink: 1 },
    category: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
    },
    categoryText: { color: colors.text, fontSize: 15 },
    details: {
        minHeight: 72,
        maxHeight: 110,
        marginTop: 12,
        padding: 12,
        borderRadius: 12,
        backgroundColor: colors.iconBg,
        color: colors.text,
        textAlignVertical: 'top',
    },
    submit: {
        minHeight: 46,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 14,
        borderRadius: 999,
        backgroundColor: colors.text,
    },
    submitDisabled: { opacity: 0.4 },
    submitText: { color: colors.background, fontWeight: '700', fontSize: 15 },
    pressed: { opacity: 0.7 },
});

export default ReportContentSheet;
