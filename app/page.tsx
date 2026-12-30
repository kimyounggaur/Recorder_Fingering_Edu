import { redirect } from "next/navigation";
import { preinit } from "react-dom";
import { ALL_NOTE_IDS } from "@/src/features/recorder/data/noteMeta";
import { StartClassroom } from "@/src/features/recorder/components/StartClassroom";
import classroom from "../public/3d.html?raw";

// Use the same static, checked-in markup for the homepage and the standalone URL.
// Neither request data nor the module script is interpolated into the HTML.
function classroomBody(html: string) {
  const stage = html.match(/<body>\s*([\s\S]*?)\s*<script type="module"/)?.[1];
  if (!stage) throw new Error("Missing 3D classroom markup");
  return stage;
}
const stage = classroomBody(classroom);

type Params = Record<string, string | string[] | undefined>;

export default async function Home({ searchParams }: { searchParams: Promise<Params> }) {
  const query = await searchParams;
  // Existing lesson/bookmark IDs use solfège names. 3D URLs use pitches such as g4.
  if (query.bank || query.debug === "1" || ALL_NOTE_IDS.some(id => id === query.note)) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string") params.set(key, value);
    }
    redirect("/2d?" + params.toString());
  }
  preinit("/recorder-3d/style.css", { as: "style", precedence: "classroom" });
  return (
    <>
      <main className="rc-home" dangerouslySetInnerHTML={{ __html: stage }} />
      <StartClassroom />
    </>
  );
}
