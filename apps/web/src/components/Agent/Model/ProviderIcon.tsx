"use client";

import Image from "next/image";
import { useState } from "react";

import { FALLBACK_PROVIDER_COLOR, PROVIDERS } from "./providers";

type ProviderIconProps = { provider: string; size: number };

// The provider's logo, or its first two letters when it has none or the logo does not load
export function ProviderIcon({ provider, size }: ProviderIconProps) {
  const [hasFailed, setHasFailed] = useState(false);
  const known = PROVIDERS[provider];
  const borderRadius = Math.round(size * 0.3);

  if (!known || hasFailed) {
    const color = known?.color ?? FALLBACK_PROVIDER_COLOR;
    return (
      <span
        style={{
          width: size,
          height: size,
          background: `${color}22`,
          color,
          fontSize: size * 0.4,
          borderRadius,
        }}
        className="flex shrink-0 items-center justify-center font-mono font-semibold select-none"
      >
        {provider.slice(0, 2).toUpperCase()}
      </span>
    );
  }

  return (
    <Image
      src={`https://www.google.com/s2/favicons?domain=${known.domain}&sz=64`}
      alt={provider}
      width={size}
      height={size}
      onError={() => setHasFailed(true)}
      style={{ borderRadius }}
      className="shrink-0 object-contain"
    />
  );
}
