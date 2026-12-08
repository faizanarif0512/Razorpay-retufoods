// Receiver's phone for delivery: 10 digits, or null when empty or the same as the account phone.
export function receiverPhone(input: unknown, accountPhone?: string | null): string | null {
  const d = String(input ?? '').replace(/\D/g, '').slice(-10);
  if (!d) return null;
  const acc = String(accountPhone ?? '').replace(/\D/g, '').slice(-10);
  return d === acc ? null : d;
}

export const isValidReceiverPhone = (input: unknown) => {
  const raw = String(input ?? '').trim();
  return !raw || /^[6-9]\d{9}$/.test(raw.replace(/\D/g, '').slice(-10)) && raw.replace(/\D/g, '').length <= 12;
};
