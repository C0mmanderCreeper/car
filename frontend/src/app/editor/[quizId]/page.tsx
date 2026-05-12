import { Canvas } from "@/components/editor/Canvas";
import { SidePanel } from "@/components/editor/SidePanel";
import { Toolbar } from "@/components/editor/Toolbar";

export default function EditorPage({ params }: { params: { quizId: string } }) {
  return (
    <div className="flex h-screen flex-col">
      <Toolbar quizId={params.quizId} />
      <div className="flex flex-1 overflow-hidden">
        <Canvas quizId={params.quizId} />
        <SidePanel />
      </div>
    </div>
  );
}
