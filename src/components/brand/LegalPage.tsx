import Link from 'next/link';
import { Fragment } from 'react';
import { Section } from '@/components/brand/ui';

// Shared layout for the Privacy Policy, Terms of Service and Refund Policy.
// Text is the client's approved wording; **bold** marks inline emphasis, and [text](/path) an internal link.

export type LegalBlock =
  | { p: string }
  | { ul: string[] }
  | { table: { head: string[]; rows: string[][] } };

export type LegalSection = { title: string; blocks: LegalBlock[] };

export const LEGAL_LAST_UPDATED = '7 December 2026';

function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          return link[2].startsWith('/') ? (
            <Link key={i} href={link[2]} className="underline">{link[1]}</Link>
          ) : (
            <a key={i} href={link[2]} className="underline">{link[1]}</a>
          );
        }
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </>
  );
}

export default function LegalPage({
  title,
  accent,
  intro,
  sections,
}: {
  title: string;
  accent: string;
  intro?: string;
  sections: LegalSection[];
}) {
  return (
    <Section inner="max-w-3xl">
      <h1 className="text-[30px] font-bold leading-tight sm:text-[38px]">
        {title} <span className="text-brand-pink">{accent}</span>
      </h1>
      <p className="mt-3 text-sm text-neutral-600">
        Retü Foods — mi-biotics™ · DancingEarth Food Private Limited · Last updated {LEGAL_LAST_UPDATED}
      </p>
      {intro && <p className="mt-4 text-[15px] leading-relaxed text-neutral-800"><Rich text={intro} /></p>}
      <nav className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-600">
        <Link href="/privacy-policy" className="underline">Privacy Policy</Link>
        <Link href="/terms" className="underline">Terms of Service</Link>
        <Link href="/refund-policy" className="underline">Refund, Return &amp; Cancellation Policy</Link>
      </nav>
      <div className="mt-8 space-y-8">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-bold">{s.title}</h2>
            {s.blocks.map((b, i) => {
              if ('p' in b) {
                return (
                  <p key={i} className="mt-2 text-[15px] leading-relaxed text-neutral-800">
                    <Rich text={b.p} />
                  </p>
                );
              }
              if ('ul' in b) {
                return (
                  <ul key={i} className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-neutral-800">
                    {b.ul.map((item) => (
                      <li key={item.slice(0, 40)}><Rich text={item} /></li>
                    ))}
                  </ul>
                );
              }
              return (
                <div key={i} className="mt-3 overflow-x-auto rounded-lg border border-neutral-200">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead className="bg-neutral-50 text-neutral-600">
                      <tr>{b.table.head.map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {b.table.rows.map((row) => (
                        <tr key={row[0]} className="border-t border-neutral-200 align-top">
                          {row.map((cell, j) => (
                            <td key={j} className="px-3 py-2 leading-relaxed text-neutral-800"><Rich text={cell} /></td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </Section>
  );
}
