"use client";

import { useEffect, useRef, useState } from "react";

type FadeImageProps = {
  src: string;
  alt?: string;
  ariaHidden?: boolean;
  wrapperClassName?: string;
  imgClassName?: string;
  imgStyle?: React.CSSProperties;
  onError?: () => void;
};

/**
 * Smooth crossfade reveal for wallpaper images over a theme-gradient base.
 * Includes a synchronous img.complete + naturalWidth guard so browser-cached
 * images never remain stuck at opacity-0, and obeys prefers-reduced-motion.
 */
export function FadeImage({
  src,
  alt = "",
  ariaHidden = true,
  wrapperClassName = "h-full w-full",
  imgClassName = "h-full w-full object-cover",
  imgStyle,
  onError,
}: FadeImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  if (failed) return null;

  return (
    <div
      className={`${wrapperClassName} transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-opacity motion-reduce:duration-150 motion-reduce:scale-100 ${
        loaded ? "opacity-100 scale-100" : "opacity-0 scale-[1.03]"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        aria-hidden={ariaHidden}
        decoding="async"
        onLoad={() => {
          setLoaded(true);
          setFailed(false);
        }}
        onError={() => {
          setFailed(true);
          onError?.();
        }}
        className={imgClassName}
        style={imgStyle}
      />
    </div>
  );
}
