export function BrandMark({ size = 38 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
    <rect width="40" height="40" rx="11" fill="#173e35" />
    <path d="M8 27 17 13h6L14 27zm10 0 9-14h6l-9 14z" fill="#c6f36b" />
  </svg>;
}

export function HeroArt() {
  return <svg className="hero-art" viewBox="0 0 420 260" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="art-card" x1="145" y1="47" x2="295" y2="214" gradientUnits="userSpaceOnUse">
        <stop stopColor="#e0ff9b" /><stop offset="1" stopColor="#91c945" />
      </linearGradient>
      <linearGradient id="art-back" x1="130" y1="48" x2="300" y2="222" gradientUnits="userSpaceOnUse">
        <stop stopColor="#75a981" /><stop offset="1" stopColor="#315e4b" />
      </linearGradient>
    </defs>
    <g stroke="#87b398" opacity=".34">
      <ellipse cx="226" cy="134" rx="182" ry="91" transform="rotate(-18 226 134)" />
      <ellipse cx="226" cy="134" rx="159" ry="74" transform="rotate(-18 226 134)" />
      <ellipse cx="226" cy="134" rx="134" ry="57" transform="rotate(-18 226 134)" />
      <path d="M45 180 401 67M91 229 358 23" strokeDasharray="4 7" />
    </g>
    <g transform="rotate(-12 217 132)">
      <rect x="143" y="47" width="140" height="166" rx="17" fill="url(#art-back)" stroke="#9cbe93" />
      <rect x="153" y="42" width="140" height="166" rx="17" fill="url(#art-card)" stroke="#e2ffab" strokeWidth="1.5" />
      <rect x="168" y="59" width="45" height="5" rx="2.5" fill="#42663c" opacity=".55" />
      <rect x="184" y="103" width="78" height="52" rx="8" fill="#234c36" />
      <path d="M205 103v-8a6 6 0 0 1 6-6h25a6 6 0 0 1 6 6v8" stroke="#234c36" strokeWidth="6" />
      <path d="M184 124c20 9 54 9 78 0" stroke="#a8d768" strokeWidth="2" />
      <rect x="218" y="123" width="11" height="10" rx="2" fill="#c9ef88" />
      <rect x="168" y="173" width="90" height="5" rx="2.5" fill="#527947" opacity=".55" />
      <rect x="168" y="184" width="62" height="5" rx="2.5" fill="#527947" opacity=".4" />
    </g>
    <g fill="#d7f98b">
      <path d="m337 40 3 10 10 3-10 3-3 10-3-10-10-3 10-3z" />
      <path d="m105 135 2 7 7 2-7 2-2 7-2-7-7-2 7-2z" />
      <circle cx="365" cy="145" r="4" /><circle cx="123" cy="66" r="3" />
    </g>
    <g transform="rotate(13 320 184)">
      <rect x="298" y="163" width="48" height="39" rx="11" fill="#426e51" stroke="#93b77e" />
      <path d="m311 182 6 6 14-15" stroke="#d6f98c" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  </svg>;
}
