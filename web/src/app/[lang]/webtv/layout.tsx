import { VideoShell } from "@/components/video/video-sidebar";

export default function WebTVLayout({ children }: { children: React.ReactNode }) {
  return <VideoShell>{children}</VideoShell>;
}
