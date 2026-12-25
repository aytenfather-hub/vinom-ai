import { Quote } from 'lucide-react';
import { Avatar } from '@/components/ui/avatar';
import type { PublicReview } from '@/lib/server/reviews';
import { Stars } from './stars';

/** One published review, exactly as the customer wrote it (first name, job, stars, text). */
export function ReviewCard({ review, starsLabel }: { review: PublicReview; starsLabel: string }) {
  return (
    <figure className="flex flex-col gap-4 rounded-lg border border-line bg-surface-1 p-6" data-testid="review-card">
      <div className="flex items-center justify-between gap-3">
        <Stars value={review.stars} label={starsLabel} />
        <Quote className="size-5 text-text-muted rtl:-scale-x-100" aria-hidden />
      </div>
      {review.text ? <blockquote dir="auto" className="whitespace-pre-line text-start t-body-l text-text">{review.text}</blockquote> : null}
      <figcaption className="flex items-center gap-3">
        <Avatar seed={review.id} name={review.name} size={36} />
        <span className="flex min-w-0 flex-col">
          <span dir="auto" className="t-label text-text">{review.name}</span>
          {review.role ? <span dir="auto" className="t-caption text-text-muted">{review.role}</span> : null}
        </span>
      </figcaption>
    </figure>
  );
}
