// Turns an error into a message that is safe to show a visitor.
// Friendly validation messages pass through; anything that looks internal (database, network,
// stack details) is replaced, so table names, columns and provider errors never reach the browser.
const INTERNAL = /(violates|relation|column|constraint|duplicate key|syntax|PGRST|JSON|fetch failed|ECONN|ETIMEDOUT|ENOTFOUND|permission denied|schema|null value|invalid input|could not find|undefined|cannot read|is not a function|stack|supabase|postgres|razorpay|smtp|nodemailer|\bat\s+\S+\s+\()/i;

export function publicError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!msg || msg.length > 200 || INTERNAL.test(msg)) return fallback;
  return msg;
}
