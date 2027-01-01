import { Icon, type IconName } from "@/components/video/icon";
import type { LessonState } from "@/lib/learning";
import { speak, type Lang } from "@/lib/learn-text";

const MARKS: Record<LessonState, [IconName | null, string, string]> = { locked: ["shield", "Verrouillé", "Locked"], new: [null, "À faire", "To do"], started: ["clock", "En cours", "In progress"], done: ["check", "Terminé", "Done"] };
/** L'état se lit aussi sans la couleur. */
export const StateMark = ({ state, lang = "fr" }: { state: LessonState; lang?: Lang }) => { const [icon, fr, en] = MARKS[state], label = speak(lang)(fr, en); return <span className={`f-mark f-${state}`} title={label}>{icon && <Icon name={icon} />}<span className="sr">{label} : </span></span>; };
