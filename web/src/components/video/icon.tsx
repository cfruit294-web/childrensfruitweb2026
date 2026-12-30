const PATHS = {
  home: "M3 11 12 3l9 8M5 9.5V21h5v-6h4v6h5V9.5",
  compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM15.5 8.5l-2 5-5 2 2-5 5-2Z",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  film: "M3 5h18v14H3zM8 5v14M16 5v14M3 9.7h5M3 14.3h5M16 9.7h5M16 14.3h5",
  series: "M4 9h16v11H4zM6 6h12M8.5 3h7M10.5 12v5l4-2.5z",
  book: "M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2ZM12 6.5v14",
  child: "M12 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM5 10l7 3 7-3M12 13v3M12 16l-4 5M12 16l4 5",
  youth: "M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM2.5 20c0-4 2.5-6 5.5-6s5.5 2 5.5 6M16 6a2.5 2.5 0 1 1 0 5M16.5 14c3 0 5 2 5 5",
  heart: "M12 20.5 4.6 13a4.9 4.9 0 0 1 7-7l.4.5.4-.5a4.9 4.9 0 0 1 7 7Z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.5V12l3.2 2",
  bell: "M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 1.5h-15ZM10 20.5h4",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21",
  menu: "M4 6.5h16M4 12h16M4 17.5h16",
  close: "M5 5l14 14M19 5 5 19",
  left: "M14.5 5 8 12l6.5 7",
  right: "M9.5 5 16 12l-6.5 7",
  more: "M12 5.5v.01M12 12v.01M12 18.5v.01",
  share: "M14 4l7 6.5-7 6.5v-4c-5 0-8.500 1.500-11 5 .5-6 4-10 11-10.500Z",
  check: "M4.500 12.500 10 18 20 6.500",
  like: "M7 20H3.500v-9.500H7m0 9.500h9.500c1.500 0 2.200-.8 2.500-2l1.300-5c.4-1.700-.7-3-2.300-3h-4.500l.8-4c.3-1.700-.6-3-2.300-3L7 10.500Z",
  back: "M10 5 3.500 12l6.500 7M4 12h16.500",
  live: "M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM7.800 7.800a6 6 0 0 0 0 8.400M16.200 7.800a6 6 0 0 1 0 8.400M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14",
  calendar: "M4 5.500h16V20H4zM4 10h16M8 3v4M16 3v4",
  link: "M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500",
  down: "M5 9l7 7 7-7",
  pin: "M12 21c-4.500-5-7-8.300-7-11.500a7 7 0 1 1 14 0c0 3.200-2.500 6.500-7 11.500ZM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5",
  hands: "M3 12l4-6 5 2 5-2 4 6-3 3-6 5-6-5ZM12 8l-3 4c1.500 1.500 3.500 1 4.500-.5L18 15",
  gift: "M4 11h16v9.500H4zM3 7.500h18V11H3zM12 7.500v13M12 7.500C10.500 3.500 6.500 3 6.500 5.500c0 1.500 2 2 5.500 2ZM12 7.500c1.500-4 5.500-4.500 5.500-2 0 1.500-2 2-5.500 2Z",
} as const;
export type IconName = keyof typeof PATHS | "play";

export function Icon({ name, filled }: { name: IconName; filled?: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={filled || name === "play" ? "currentColor" : "none"} stroke="currentColor" strokeWidth={name === "more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={name === "play" ? "M8 5.500v13l10.500-6.500z" : PATHS[name]} />
    </svg>
  );
}
