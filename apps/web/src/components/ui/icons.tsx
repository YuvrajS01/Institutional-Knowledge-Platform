const PATHS = {
  home: 'M4 11 12 4l8 7v8.5a.5.5 0 0 1-.5.5H15v-6H9v6H4.5a.5.5 0 0 1-.5-.5V11Z',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8',
  ask: 'M5 4h14v12h-8l-4.5 4v-4H5V4ZM9 8.5h6M9 11.5h4',
  library: 'M6 3h8l4 4v14H6V3ZM14 3v4h4M9 12h6M9 16h6',
  dates: 'M4 6h16v14H4V6ZM4 10.5h16M8 3v4M16 3v4',
  saved: 'M7 4h10v16l-5-3.5L7 20V4Z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 20.5h4',
  admin: 'M4 5h16v14H4V5ZM4 9.5h16M9 9.5V19',
  upload: 'M12 16V5M7.5 9 12 4.5 16.5 9M5 19.5h14',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
  back: 'M19 12H5M11 6l-6 6 6 6',
  filter: 'M4 7h16M7 12h10M10 17h4',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  filled = false,
  className = 'h-5 w-5',
}: {
  name: IconName;
  filled?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
