type IconProps = {
  className?: string;
};

export function BotanicalHeroWatermark({ className = "" }: IconProps) {
  return (
    <svg
      viewBox="0 0 220 220"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Main graceful stem */}
      <path
        d="M196 218C178 176 154 136 116 98C96 78 72 60 44 46"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      {/* Secondary stem */}
      <path
        d="M160 156C144 128 142 96 152 64"
        stroke="currentColor"
        strokeWidth="1.05"
        strokeLinecap="round"
      />
      {/* Primary rose bud silhouette */}
      <path
        d="M44 46C34 32 42 15 58 17C69 18 75 28 71 39C66 51 52 54 44 46Z"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M50 38C49 29 56 24 63 27C66 29 66 36 60 39"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      {/* Secondary bud */}
      <path
        d="M152 64C144 52 150 39 162 41C172 43 175 55 166 63C161 67 155 67 152 64Z"
        stroke="currentColor"
        strokeWidth="1.1"
      />
      {/* Botanical leaves */}
      <path
        d="M126 108C104 106 88 118 82 134C102 134 118 124 126 108Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M148 134C166 118 186 116 202 124C190 138 170 142 148 134Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M94 78C92 60 100 46 114 38C116 54 108 68 94 78Z"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {/* Delicate pearl dots */}
      <circle cx="84" cy="30" r="2.2" fill="currentColor" opacity="0.65" />
      <circle cx="132" cy="54" r="1.8" fill="currentColor" opacity="0.55" />
      <circle cx="182" cy="92" r="2" fill="currentColor" opacity="0.5" />
    </svg>
  );
}

export function BouquetTagEmblem({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Bouquet wrap cone */}
      <path
        d="M8.5 14.5L16 27.5L23.5 14.5C20.8 15.8 18.4 16.2 16 16.2C13.6 16.2 11.2 15.8 8.5 14.5Z"
        fill="var(--color-piggy-pink)"
        fillOpacity="0.55"
        stroke="var(--theme-primary)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Blooms peeking out */}
      <circle
        cx="16"
        cy="9.5"
        r="4"
        fill="var(--color-pale-pink)"
        stroke="var(--theme-primary)"
        strokeWidth="1.5"
      />
      <circle
        cx="11.2"
        cy="11.8"
        r="3.1"
        fill="#FFFFFF"
        stroke="var(--theme-primary)"
        strokeWidth="1.4"
      />
      <circle
        cx="20.8"
        cy="11.8"
        r="3.1"
        fill="#FFFFFF"
        stroke="var(--theme-primary)"
        strokeWidth="1.4"
      />
      {/* Ribbon knot */}
      <path
        d="M12.5 20.5C14.5 21.4 17.5 21.4 19.5 20.5"
        stroke="var(--theme-primary)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M16 21L13.5 24.5M16 21L18.5 24.5"
        stroke="var(--color-rose-gold)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BloomProfitEmblem({ className = "h-7 w-7" }: IconProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Subtle porcelain base ring */}
      <circle
        cx="16"
        cy="16"
        r="12"
        fill="#EAF6F0"
        stroke="#1F6E4A"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />
      {/* Rising stem */}
      <path
        d="M16 23.5V11"
        stroke="#1F6E4A"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Left leaf */}
      <path
        d="M16 18.5C12.2 18.5 9.8 16.5 9.6 13.5C12.6 13.5 15.2 15.2 16 18.5Z"
        fill="#1F6E4A"
        fillOpacity="0.18"
        stroke="#1F6E4A"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      {/* Right leaf */}
      <path
        d="M16 15.5C19.6 15.5 22 13.5 22.3 10.6C19.3 10.6 16.8 12.3 16 15.5Z"
        fill="#1F6E4A"
        fillOpacity="0.28"
        stroke="#1F6E4A"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      {/* Top bloom spark */}
      <circle cx="16" cy="8.8" r="2" fill="#1F6E4A" />
    </svg>
  );
}

export function BotanicalDivider({ className = "h-3 w-12" }: IconProps) {
  return (
    <svg
      viewBox="0 0 56 12"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M2 6H20M36 6H54"
        stroke="currentColor"
        strokeOpacity="0.4"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M28 2C30.2 3.8 31.4 5 32.5 6C31.4 7 30.2 8.2 28 10C25.8 8.2 24.6 7 23.5 6C24.6 5 25.8 3.8 28 2Z"
        stroke="currentColor"
        strokeOpacity="0.7"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
