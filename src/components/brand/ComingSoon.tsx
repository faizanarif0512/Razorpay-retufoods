import Link from 'next/link';
import { Section } from '@/components/brand/ui';

// Shown on every /store page while Coming Soon mode is on (set in Admin → Settings)
export default function ComingSoon() {
  return (
    <Section inner="max-w-2xl text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-brand-pink">Revive · Restore · Regenerate</p>
      <h1 className="mt-4 text-[34px] font-bold leading-tight sm:text-[46px]">
        Our store is <span className="text-brand-pink">coming soon</span>
      </h1>
      <p className="mx-auto mt-5 max-w-lg text-[16px] leading-relaxed text-neutral-700">
        mi-biotics™, our chilled fermented millet gut shot, is almost ready to order online. Join the waitlist and
        we’ll tell you the moment we launch.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/the-wait-list"
          className="rounded-md bg-brand-pink px-6 py-3 font-button text-sm font-medium text-white hover:bg-[#d01039]"
        >
          Join The Culture
        </Link>
        <Link href="/the-product" className="rounded-md border border-neutral-300 px-6 py-3 font-button text-sm font-medium">
          Discover mi-biotics™
        </Link>
      </div>
      <p className="mt-10 text-sm text-neutral-500">
        Questions? Write to{' '}
        <a href="mailto:restoreme@retufoods.com" className="underline">
          restoreme@retufoods.com
        </a>
      </p>
    </Section>
  );
}
