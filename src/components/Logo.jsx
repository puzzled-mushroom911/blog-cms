import { PenLine } from 'lucide-react';
import { getConfig } from '../config';

// The CMS name comes from Settings → Site configuration → "CMS title".
export default function Logo({ size = 'md', iconOnly = false }) {
  const box = size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const icon = size === 'lg' ? 'w-5 h-5' : 'w-4 h-4';
  const text = size === 'lg' ? 'text-xl' : 'text-base';
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className={`${box} rounded-lg bg-slate-900 text-white flex items-center justify-center flex-shrink-0`}>
        <PenLine className={icon} />
      </span>
      {!iconOnly && <span className={`${text} font-semibold text-slate-900 tracking-tight`}>{getConfig().cmsTitle}</span>}
    </span>
  );
}
