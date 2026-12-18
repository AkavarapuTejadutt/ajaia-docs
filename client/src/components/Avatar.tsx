interface AvatarProps {
  name: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
  title?: string;
}

export function Avatar({ name, color, size = 'md', title }: AvatarProps) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const sizeClass =
    size === 'sm'
      ? 'h-6 w-6 text-[11px]'
      : size === 'lg'
        ? 'h-9 w-9 text-sm'
        : 'h-8 w-8 text-xs';

  return (
    <span
      title={title ?? name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white dark:ring-slate-900 ${sizeClass}`}
      style={{ backgroundColor: color }}
    >
      {initials || '?'}
    </span>
  );
}
