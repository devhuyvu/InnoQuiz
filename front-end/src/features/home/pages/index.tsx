import { useSelector } from "react-redux";
import type { RootState } from "../../../store";
import DashboardLayout from "../../../layouts/Dashboard";
import StudyBanner from "./HomePage1";
import PersonalLinks from "./HomePage2";
import PublishedQuizzesSection from "./HomePage3";
import ImportBanner from "./HomePage4";
import LearningModesHomeSection from "../components/LearningModesHomeSection";
import StudyPetCard from "../../pet/StudyPetCard";

export default function HomePage() {
  const signedIn = useSelector((state: RootState) => Boolean(state.auth.user));
  return (
    <DashboardLayout>
      <div className="base-container space-y-6 sm:space-y-8">
        <StudyBanner />
        <LearningModesHomeSection />
        <PublishedQuizzesSection />
        <ImportBanner />
        {signedIn && <PersonalLinks />}
        <StudyPetCard />
      </div>
    </DashboardLayout>
  );
}
