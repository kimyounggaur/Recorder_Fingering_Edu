import { RecorderErrorBoundary } from "@/src/features/recorder/components/RecorderErrorBoundary";
import { RecorderLearningApp } from "@/src/features/recorder/components/RecorderLearningApp";

export const metadata = {
  title: "2D 운지법 · 소프라노 리코더",
  alternates: { canonical: "/2d" },
};

export default function TwoDimensionalLesson() {
  return (
    <RecorderErrorBoundary>
      <RecorderLearningApp />
    </RecorderErrorBoundary>
  );
}
