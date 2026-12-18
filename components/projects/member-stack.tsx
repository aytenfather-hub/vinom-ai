import { Avatar } from '@/components/ui/avatar';
import type { MemberView } from '@/lib/api/library';

/** Overlapping avatars (max 4 + "+n"). */
export function MemberStack({ members, size = 26 }: { members: MemberView[]; size?: number }) {
  const shown = members.slice(0, 4);
  const extra = members.length - shown.length;
  return (
    <span className="flex items-center -space-x-2 rtl:space-x-reverse">
      {shown.map((m) => (
        <span key={m.email} className="rounded-full ring-2 ring-surface-1" title={m.displayName}>
          <Avatar seed={m.avatarSeed} name={m.displayName} size={size} className={m.status === 'invited' ? 'opacity-50' : undefined} />
        </span>
      ))}
      {extra > 0 ? <span className="grid place-items-center rounded-full bg-surface-3 font-mono text-[10px] text-text-muted ring-2 ring-surface-1" style={{ width: size, height: size }}>+{extra}</span> : null}
    </span>
  );
}
