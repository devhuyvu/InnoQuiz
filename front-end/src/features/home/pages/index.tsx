import { useSelector } from "react-redux";
import type { RootState } from "../../../store";
import DashboardLayout from "../../../layouts/Dashboard";
import StudyBanner from "./HomePage1";
import PersonalLinks from "./HomePage2";
import PublishedQuizzesSection from "./HomePage3";
import ImportBanner from "./HomePage4";
import LearningModesHomeSection from "../components/LearningModesHomeSection";
import StudyPetCard from "../../pet/StudyPetCard";
import { useSiteInterface } from "../../site-interface/siteInterface";

export default function HomePage() {
  const signedIn = useSelector((state: RootState) => Boolean(state.auth.user));
  const { settings } = useSiteInterface();
  return (
    <DashboardLayout>
      <div className="base-container space-y-7 pb-8 sm:space-y-9">
        <StudyBanner />
        <LearningModesHomeSection />
        <PublishedQuizzesSection />
        {settings.features.converter !== false && <ImportBanner />}
        {signedIn && <PersonalLinks />}
        {settings.features.pets !== false && <StudyPetCard />}
      </div>
    </DashboardLayout>
  );
}
