'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// QR code for linking an authenticator app. Drawn in the browser: the secret never leaves this page.
export default function TotpQr({ value, size = 176 }: { value: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#171717', light: '#ffffff' } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [value, size]);

  return (
    <div className="mx-auto rounded-xl border border-retu-border bg-white p-2" style={{ width: size + 18, height: size + 18 }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} width={size} height={size} alt="QR code to scan with your authenticator app" />
      ) : (
        <div style={{ width: size, height: size }} className="animate-pulse rounded-lg bg-gray-100" />
      )}
    </div>
  );
}
