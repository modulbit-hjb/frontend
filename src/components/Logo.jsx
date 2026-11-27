// Logo planno z design repa (public/logo). Nepřebarvovat, neotáčet.
export default function Logo({ variant = 'lockup', height = 32 }) {
  const src = variant === 'mark' ? '/logo/planno-mark-color.svg' : '/logo/planno-lockup-horizontal-color.svg';
  return <img src={src} alt="planno" height={height} className="logo" />;
}
