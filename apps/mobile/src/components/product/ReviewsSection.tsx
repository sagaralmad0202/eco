import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  View,
  Modal,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/ui/text';
import { Touchable } from '@/components/ui/touchable';
import { Ionicons } from '@expo/vector-icons';
import { Icon } from '@ant-design/react-native';
import { useRouter } from 'expo-router';
import { font, haptics, palette, typography, useAppTheme } from '@/theme';
import { useAuth } from '@/context/auth-context';
import {
  reviewsApi,
  ReviewItem,
  ReviewSummary,
  ReviewPagination,
} from '@/services/reviews-api';

interface ReviewsSectionProps {
  productId: string;
  onSummaryUpdate?: (summary: ReviewSummary) => void;
}

const AVATAR_COLORS = [
  palette.sage[600],
  palette.sand[600],
  palette.blue[600],
  palette.amber[600],
  palette.green[600],
  palette.stone[700],
];

function formatDate(dateString?: string): string {
  if (!dateString) return '';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

function StarRow({
  rating,
  size = 14,
  interactive = false,
  onRate,
}: {
  rating: number;
  size?: number;
  interactive?: boolean;
  onRate?: (r: number) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.starRow}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Touchable
          key={star}
          disabled={!interactive}
          onPress={() => {
            if (!onRate) return;
            haptics.selection();
            onRate(star);
          }}
          activeOpacity={0.7}
          hitSlop={interactive ? 6 : 0}
        >
          <Ionicons
            name={star <= rating ? 'star' : 'star-outline'}
            size={size}
            color={star <= rating ? colors.commerce.rating : colors.commerce.ratingEmpty}
          />
        </Touchable>
      ))}
    </View>
  );
}

export default function ReviewsSection({ productId, onSummaryUpdate }: ReviewsSectionProps) {
  const router = useRouter();
  const { colors, elevation } = useAppTheme();
  const { user, isAuthenticated } = useAuth();

  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [summary, setSummary] = useState<ReviewSummary>({
    averageRating: 0,
    totalReviews: 0,
    ratingDistribution: {},
  });
  const [pagination, setPagination] = useState<ReviewPagination>({
    page: 1,
    limit: 6,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });

  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<'newest' | 'oldest' | 'highest_rating' | 'lowest_rating'>('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals state
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  // Review form and the keyboard: iOS lifts the sheet with the keyboard. Android doesn't report the
  // keyboard inside a modal, so while a field is focused the sheet moves to the top half of the
  // screen instead (as the login screen's dialogs do). The form scrolls inside the sheet either way.
  const insets = useSafeAreaInsets();
  const [reviewFieldFocused, setReviewFieldFocused] = useState(false);
  const liftReviewForm = Platform.OS === 'android' && reviewFieldFocused;
  const reviewFormScroll = useRef<ScrollView>(null);
  const focusReviewField = (revealEnd = false) => {
    setReviewFieldFocused(true);
    if (revealEnd) setTimeout(() => reviewFormScroll.current?.scrollToEnd({ animated: true }), 250);
  };
  const [editingReview, setEditingReview] = useState<ReviewItem | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Form states
  const [ratingInput, setRatingInput] = useState(5);
  const [titleInput, setTitleInput] = useState('');
  const [commentInput, setCommentInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fetchReviews = useCallback(async () => {
    if (!productId) return;
    try {
      setLoading(true);
      setError(null);

      const [summaryRes, reviewsRes] = await Promise.all([
        reviewsApi.getReviewSummary(productId).catch(() => ({
          success: false,
          data: { averageRating: 4.5, totalReviews: 0, ratingDistribution: {} },
        })),
        reviewsApi.getProductReviews(productId, { page, limit: 6, sort }).catch(() => ({
          success: false,
          data: {
            reviews: [],
            pagination: { page: 1, limit: 6, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
          },
        })),
      ]);

      if (summaryRes?.data) {
        setSummary(summaryRes.data);
        if (onSummaryUpdate) {
          onSummaryUpdate(summaryRes.data);
        }
      }

      if (reviewsRes?.data?.reviews) {
        setReviews(reviewsRes.data.reviews);
        setPagination(reviewsRes.data.pagination);
      }
    } catch (err: any) {
      console.warn('Failed to load reviews:', err);
      setError('Unable to load reviews for this product.');
    } finally {
      setLoading(false);
    }
  }, [productId, page, sort, onSummaryUpdate]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const openWriteModal = (reviewToEdit?: ReviewItem) => {
    if (!isAuthenticated) {
      router.push('/login');
      return;
    }

    if (reviewToEdit) {
      setEditingReview(reviewToEdit);
      setRatingInput(reviewToEdit.rating);
      setTitleInput(reviewToEdit.title || '');
      setCommentInput(reviewToEdit.comment || '');
    } else {
      setEditingReview(null);
      setRatingInput(5);
      setTitleInput('');
      setCommentInput('');
    }
    setFormError(null);
    setWriteModalOpen(true);
  };

  const handleSubmitReview = async () => {
    if (ratingInput < 1 || ratingInput > 5) {
      setFormError('Please select a star rating (1 to 5).');
      return;
    }
    if (!commentInput.trim()) {
      setFormError('Please write your review comment.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      if (editingReview) {
        await reviewsApi.updateReview(editingReview.id, {
          rating: ratingInput,
          comment: commentInput.trim(),
          title: titleInput.trim() || null,
        });
      } else {
        await reviewsApi.createReview(productId, {
          rating: ratingInput,
          comment: commentInput.trim(),
          title: titleInput.trim() || undefined,
        });
      }
      setWriteModalOpen(false);
      fetchReviews();
    } catch (err: any) {
      setFormError(err.message || 'Failed to submit review.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!deletingId) return;
    setIsSubmitting(true);
    try {
      await reviewsApi.deleteReview(deletingId);
      setDeleteModalOpen(false);
      setDeletingId(null);
      fetchReviews();
    } catch (err: any) {
      console.warn('Failed to delete review:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const avgFormatted = summary.averageRating > 0 ? summary.averageRating.toFixed(1) : '0.0';
  const count = summary.totalReviews || 0;

  return (
    <View style={styles.section} id="reviews">
      {/* Header with aggregate rating & write review button */}
      <View style={styles.headerRow}>
        <View>
          <View style={styles.avgTitleRow}>
            <Ionicons name="star" size={22} color={colors.commerce.rating} />
            <Text style={[styles.avgRatingText, { color: colors.text.primary }]}>
              {avgFormatted}
            </Text>
            <Text style={[styles.countText, { color: colors.text.secondary }]}>
              · {count} {count === 1 ? 'Review' : 'Reviews'}
            </Text>
          </View>
        </View>

        <Touchable
          style={[styles.writeBtn, { backgroundColor: colors.action.primary }]}
          onPress={() => openWriteModal()}
          activeOpacity={0.85}
        >
          <Ionicons name="create-outline" size={16} color={colors.action.onPrimary} />
          <Text style={[styles.writeBtnText, { color: colors.action.onPrimary }]}>
            Write a review
          </Text>
        </Touchable>
      </View>

      {/* Sort row */}
      {count > 0 && (
        <View style={styles.sortContainer}>
          <Text style={[styles.sortLabel, { color: colors.text.secondary }]}>Sort by:</Text>
          <View style={styles.sortChips}>
            {[
              { id: 'newest', label: 'Newest' },
              { id: 'highest_rating', label: 'Top Rated' },
              { id: 'lowest_rating', label: 'Lowest' },
            ].map((chip) => {
              const active = sort === chip.id;
              return (
                <Touchable
                  key={chip.id}
                  style={[
                    styles.sortChip,
                    active
                      ? { backgroundColor: colors.action.primary, borderColor: colors.action.primary }
                      : { backgroundColor: colors.surface.muted, borderColor: colors.border.default },
                  ]}
                  onPress={() => setSort(chip.id as any)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.sortChipText,
                      { color: active ? colors.action.onPrimary : colors.text.secondary },
                    ]}
                  >
                    {chip.label}
                  </Text>
                </Touchable>
              );
            })}
          </View>
        </View>
      )}

      {/* Reviews list */}
      {loading && reviews.length === 0 ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="small" color={colors.text.primary} />
        </View>
      ) : error ? (
        <View style={[styles.errorCard, { backgroundColor: colors.status.danger.surface }]}>
          <Text style={[styles.errorText, { color: colors.status.danger.text }]}>{error}</Text>
          <Touchable onPress={fetchReviews} style={[styles.retryBtn, { backgroundColor: colors.status.danger.solid }]}>
            <Text style={[styles.retryText, { color: colors.status.danger.onSolid }]}>Retry</Text>
          </Touchable>
        </View>
      ) : reviews.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.background.canvas, borderColor: colors.border.default },
          ]}
        >
          <Ionicons name="chatbubbles-outline" size={36} color={colors.text.secondary} />
          <Text style={[styles.emptyTitle, { color: colors.text.primary }]}>No reviews yet</Text>
          <Text style={[styles.emptySub, { color: colors.text.secondary }]}>
            Be the first to share your thoughts about this product!
          </Text>
        </View>
      ) : (
        <View style={styles.reviewsList}>
          {reviews.map((item, idx) => {
            const author = item.user;
            const authorName = author?.fullName || 'Verified Buyer';
            const initial = authorName.charAt(0).toUpperCase() || 'U';
            const isOwner = user?.id && author?.id && user.id === author.id;
            const avatarColor = AVATAR_COLORS[idx % AVATAR_COLORS.length];

            return (
              <View
                key={item.id}
                style={[
                  styles.reviewCard,
                  elevation.xs,
                  {
                    backgroundColor: colors.surface.default,
                    borderColor: colors.border.subtle,
                  },
                ]}
              >
                {/* Author row */}
                <View style={styles.reviewHeader}>
                  <View style={styles.authorInfo}>
                    {author?.avatarUrl ? (
                      <Image source={{ uri: author.avatarUrl }} style={styles.avatarImg} />
                    ) : (
                      <View style={[styles.avatarFallback, { backgroundColor: avatarColor }]}>
                        <Text style={styles.avatarInitial}>{initial}</Text>
                      </View>
                    )}
                    <View style={styles.authorMeta}>
                      <View style={styles.nameRow}>
                        <Text style={[styles.authorName, { color: colors.text.primary }]}>
                          {authorName}
                        </Text>
                        {isOwner && (
                          <View style={[styles.youBadge, { backgroundColor: colors.surface.muted }]}>
                            <Text style={[styles.youText, { color: colors.text.secondary }]}>You</Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.dateText, { color: colors.text.secondary }]}>
                        {formatDate(item.createdAt)}
                      </Text>
                    </View>
                  </View>

                  {/* Keep the rating in the header so it cannot collide with owner controls. */}
                  <View style={styles.headerRight}>
                    <StarRow rating={item.rating} size={14} />
                  </View>
                </View>

                {/* Title and Comment */}
                {!!item.title && (
                  <Text style={[styles.reviewTitle, { color: colors.text.primary }]}>
                    {item.title}
                  </Text>
                )}
                <Text style={[styles.reviewComment, { color: colors.text.secondary }]}>
                  {item.comment}
                </Text>
                {isOwner && (
                  <View style={styles.reviewActions}>
                    <Touchable
                      accessibilityRole="button"
                      accessibilityLabel="Edit your review"
                      style={styles.actionIconBtn}
                      onPress={() => openWriteModal(item)}
                      activeOpacity={0.7}
                    >
                      <Icon name="edit" size={18} color={colors.text.secondary} />
                    </Touchable>
                    <Touchable
                      accessibilityRole="button"
                      accessibilityLabel="Delete your review"
                      style={styles.actionIconBtn}
                      onPress={() => {
                        setDeletingId(item.id);
                        setDeleteModalOpen(true);
                      }}
                      activeOpacity={0.7}
                    >
                      <Icon name="delete" size={18} color={colors.status.danger.text} />
                    </Touchable>
                  </View>
                )}
              </View>
            );
          })}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <View style={styles.paginationRow}>
              <Touchable
                disabled={!pagination.hasPreviousPage || loading}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
                style={[
                  styles.pageBtn,
                  { borderColor: colors.border.strong },
                  !pagination.hasPreviousPage && styles.disabledBtn,
                ]}
              >
                <Text style={[styles.pageBtnText, { color: colors.text.primary }]}>Previous</Text>
              </Touchable>
              <Text style={[styles.pageInfoText, { color: colors.text.secondary }]}>
                {pagination.page} of {pagination.totalPages}
              </Text>
              <Touchable
                disabled={!pagination.hasNextPage || loading}
                onPress={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                style={[
                  styles.pageBtn,
                  { borderColor: colors.border.strong },
                  !pagination.hasNextPage && styles.disabledBtn,
                ]}
              >
                <Text style={[styles.pageBtnText, { color: colors.text.primary }]}>Next</Text>
              </Touchable>
            </View>
          )}
        </View>
      )}

      {/* Write / Edit Modal */}
      <Modal visible={writeModalOpen} transparent animationType="slide" onRequestClose={() => setWriteModalOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.modalBackdrop,
            { backgroundColor: colors.overlay.scrim },
            liftReviewForm && { justifyContent: 'flex-start', paddingTop: insets.top + 12 },
          ]}
        >
          <View
            style={[
              styles.modalBox,
              elevation.xl,
              { backgroundColor: colors.surface.raised, paddingBottom: Math.max(24, insets.bottom + 12) },
              liftReviewForm && styles.modalBoxLifted,
            ]}
          >
          <ScrollView
            ref={reviewFormScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text.primary }]}>
                {editingReview ? 'Edit Your Review' : 'Write a Review'}
              </Text>
              <Touchable onPress={() => setWriteModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.text.primary} />
              </Touchable>
            </View>

            {formError && (
              <View style={[styles.formErrorBox, { backgroundColor: colors.status.danger.surface, borderColor: colors.status.danger.border }]}>
                <Text style={[styles.formErrorText, { color: colors.status.danger.text }]}>{formError}</Text>
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Your Rating *</Text>
            <View style={styles.starPickRow}>
              <StarRow rating={ratingInput} size={28} interactive onRate={setRatingInput} />
              <Text style={[styles.starPickVal, { color: colors.text.primary }]}>{ratingInput} / 5</Text>
            </View>

            <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Review Title (optional)</Text>
            <TextInput
              style={[
                styles.textInput,
                {
                  color: colors.text.primary,
                  backgroundColor: colors.surface.muted,
                  borderColor: colors.border.control,
                },
              ]}
              placeholder="e.g. Beautiful leather craftsmanship"
              placeholderTextColor={colors.text.tertiary}
              value={titleInput}
              onChangeText={setTitleInput}
              onFocus={() => focusReviewField()}
              onBlur={() => setReviewFieldFocused(false)}
              maxLength={150}
            />

            <View style={styles.commentLabelRow}>
              <Text style={[styles.fieldLabel, { color: colors.text.secondary }]}>Your Review *</Text>
              <Text style={[styles.counterText, { color: colors.text.secondary }]}>
                {commentInput.length}/2000
              </Text>
            </View>
            <TextInput
              style={[
                styles.textAreaInput,
                {
                  color: colors.text.primary,
                  backgroundColor: colors.surface.muted,
                  borderColor: colors.border.control,
                },
              ]}
              placeholder="Share what you liked or how it fits..."
              placeholderTextColor={colors.text.tertiary}
              multiline
              numberOfLines={4}
              value={commentInput}
              onChangeText={setCommentInput}
              onFocus={() => focusReviewField(true)}
              onBlur={() => setReviewFieldFocused(false)}
              maxLength={2000}
            />

            <View style={styles.modalActions}>
              <Touchable
                style={[styles.cancelBtn, { borderColor: colors.border.default }]}
                onPress={() => setWriteModalOpen(false)}
                disabled={isSubmitting}
              >
                <Text style={[styles.cancelBtnText, { color: colors.text.secondary }]}>Cancel</Text>
              </Touchable>
              <Touchable
                style={[styles.submitBtn, { backgroundColor: colors.action.primary }]}
                onPress={handleSubmitReview}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={colors.action.onPrimary} />
                ) : (
                  <Text style={[styles.submitBtnText, { color: colors.action.onPrimary }]}>
                    {editingReview ? 'Update review' : 'Submit review'}
                  </Text>
                )}
              </Touchable>
            </View>
          </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal visible={deleteModalOpen} transparent animationType="fade" onRequestClose={() => setDeleteModalOpen(false)}>
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay.scrim }]}>
          <View style={[styles.deleteDialog, elevation.xl, { backgroundColor: colors.surface.raised }]}>
            <View style={[styles.deleteIconWrap, { backgroundColor: colors.status.danger.surface }]}>
              <Ionicons name="trash-outline" size={28} color={colors.status.danger.text} />
            </View>
            <Text style={[styles.deleteTitle, { color: colors.text.primary }]}>Delete your review?</Text>
            <Text style={[styles.deleteSub, { color: colors.text.secondary }]}>
              This action cannot be undone. Are you sure you want to delete this review?
            </Text>
            <View style={styles.deleteBtnRow}>
              <Touchable
                style={[styles.cancelBtn, { borderColor: colors.border.default }]}
                onPress={() => setDeleteModalOpen(false)}
                disabled={isSubmitting}
              >
                <Text style={[styles.cancelBtnText, { color: colors.text.secondary }]}>Cancel</Text>
              </Touchable>
              <Touchable
                style={[styles.confirmDeleteBtn, { backgroundColor: colors.status.danger.solid }]}
                onPress={handleDeleteReview}
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={colors.status.danger.onSolid} />
                ) : (
                  <Text style={[styles.confirmDeleteText, { color: colors.status.danger.onSolid }]}>Delete</Text>
                )}
              </Touchable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginVertical: 18,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  avgTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  avgRatingText: {
    ...typography.titleLarge,
    ...font('bold'),
  },
  countText: {
    ...typography.label,
  },
  writeBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  writeBtnText: {
    ...typography.labelSmall,
    ...font('semibold'),
  },
  sortContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  sortLabel: {
    ...typography.labelSmall,
    ...font('semibold'),
  },
  sortChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flexShrink: 1,
    gap: 8,
  },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
  },
  sortChipText: {
    ...typography.labelSmall,
    ...font('semibold'),
  },
  reviewsList: {
    gap: 12,
  },
  reviewCard: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  authorInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  avatarImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    ...typography.label,
    ...font('bold'),
    color: palette.white,
  },
  authorMeta: {
    gap: 2,
    flexShrink: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  authorName: {
    ...typography.label,
    ...font('semibold'),
  },
  youBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  youText: {
    ...typography.badge,
  },
  dateText: {
    ...typography.caption,
  },
  headerRight: {
    alignItems: 'flex-end',
    marginLeft: 10,
    paddingTop: 2,
  },
  starRow: {
    flexDirection: 'row',
    gap: 3,
  },
  reviewActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
  },
  actionIconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewTitle: {
    ...typography.label,
    ...font('semibold'),
    marginTop: 4,
    marginBottom: 2,
  },
  reviewComment: {
    ...typography.bodySmall,
    marginTop: 4,
  },
  loaderBox: {
    paddingVertical: 30,
    alignItems: 'center',
  },
  errorCard: {
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
    gap: 8,
  },
  errorText: {
    ...typography.bodySmall,
  },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  retryText: {
    ...typography.labelSmall,
    ...font('semibold'),
  },
  emptyCard: {
    padding: 30,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    ...typography.titleSmall,
    marginTop: 6,
  },
  emptySub: {
    ...typography.bodySmall,
    textAlign: 'center',
    maxWidth: 260,
  },
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  pageBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  pageBtnText: {
    ...typography.labelSmall,
    ...font('semibold'),
  },
  disabledBtn: {
    opacity: 0.35,
  },
  pageInfoText: {
    ...typography.labelSmall,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBox: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    maxHeight: '90%',
  },
  // Android, while typing: a card in the top half, clear of the keyboard; its form scrolls.
  modalBoxLifted: {
    borderRadius: 28,
    marginHorizontal: 12,
    maxHeight: '45%',
    paddingBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    ...typography.title,
  },
  formErrorBox: {
    borderWidth: 1,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  formErrorText: {
    ...typography.caption,
  },
  fieldLabel: {
    ...typography.labelSmall,
    ...font('semibold'),
    marginBottom: 6,
    marginTop: 10,
  },
  starPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  starPickVal: {
    ...typography.label,
    ...font('bold'),
  },
  textInput: {
    fontSize: typography.bodyLarge.fontSize,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  commentLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  counterText: {
    ...typography.caption,
  },
  textAreaInput: {
    fontSize: typography.bodyLarge.fontSize,
    height: 100,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 20,
    paddingBottom: 10,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  cancelBtnText: {
    ...typography.label,
    ...font('semibold'),
  },
  submitBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    minWidth: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: {
    ...typography.label,
    ...font('semibold'),
  },
  deleteDialog: {
    margin: 24,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  deleteIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  deleteTitle: {
    ...typography.title,
  },
  deleteSub: {
    ...typography.bodySmall,
    textAlign: 'center',
    marginBottom: 12,
  },
  deleteBtnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    justifyContent: 'center',
  },
  confirmDeleteBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
    minWidth: 100,
    alignItems: 'center',
  },
  confirmDeleteText: {
    ...typography.label,
    ...font('semibold'),
  },
});
