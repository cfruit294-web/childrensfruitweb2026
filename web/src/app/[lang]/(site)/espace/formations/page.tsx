import { getSay } from "@/lib/lang-server";
import { LearnerSteps } from "@/components/formations/learner-steps";
import { CourseTabs, MyCourses, MyOverview } from "@/components/formations/my-courses";
import { NameNotice } from "@/components/formations/official-name";
import { requireUser } from "@/lib/auth";

export default async function Page() {
  const say = await getSay();
  const user = await requireUser();
  return <><h1>{say("Mes formations", "My courses")}</h1><CourseTabs /><NameNotice user={user.id} /><LearnerSteps user={user} back="/espace/formations" /><MyOverview user={user.id} /><MyCourses user={user.id} title={say("Ma progression", "My progress")} /></>;
}
