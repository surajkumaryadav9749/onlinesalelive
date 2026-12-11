import React from 'react';
import { ReviewForm } from '@/components/admin/ReviewForm';

export const metadata = {
  title: 'Write Editorial Review | Admin CMS',
};

export default function NewReviewPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Write Editorial Review</h1>
        <p className="text-slate-500 text-sm mt-1">
          Publish editorial research notes, specifications overview, pros/cons, and verdicts.
        </p>
      </div>

      <ReviewForm />
    </div>
  );
}
