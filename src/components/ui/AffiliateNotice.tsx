import { AMAZON_DISCLOSURE } from '@/lib/amazon-compliance';

export function AffiliateNotice() {
  return <p className="text-xs leading-relaxed text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">We may earn a commission from purchases through store links. {AMAZON_DISCLOSURE} OnlineSaleLive is independently operated. <a href="/affiliate-disclosure" className="underline">Affiliate disclosure</a>.</p>;
}
