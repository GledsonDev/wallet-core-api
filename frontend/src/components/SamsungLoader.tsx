interface SamsungLoaderProps {
  label?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function SamsungLoader({
  label,
  size = 'md',
}: SamsungLoaderProps) {
  const scaleClass =
    size === 'sm' ? 'scale-75' : size === 'lg' ? 'scale-125' : 'scale-100';

  return (
    <div
      className="flex flex-col items-center justify-center gap-3 py-6"
      role="status"
      aria-live="polite"
    >
      <div className={`sw-loader ${scaleClass}`} aria-hidden="true">
        <span className="sw-loader-dot sw-loader-dot-1" />
        <span className="sw-loader-dot sw-loader-dot-2" />
        <span className="sw-loader-dot sw-loader-dot-3" />
        <span className="sw-loader-dot sw-loader-dot-4" />
      </div>
      {label && (
        <p className="text-[12px] font-medium text-(--sw-text-muted)">
          {label}
        </p>
      )}
    </div>
  );
}