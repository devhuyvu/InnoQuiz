import "./components/ui/supplemental.css";
import { RouterProvider } from "react-router-dom";
import router from "./router";
import { NotificationProvider, ToastContainer } from "./components/Notification";
import { ThemeProvider } from "./context/ThemeContext";
import { BlockedAccessBanner } from "./components/security/BlockedAccessBanner";
import FloatingStudyPet from "./features/pet/FloatingStudyPet";
import { SiteInterfaceProvider } from "./features/site-interface/SiteInterfaceProvider";
import { useSiteInterface } from "./features/site-interface/siteInterface";

function ConfiguredStudyPet() {
  const { settings } = useSiteInterface();
  return settings.features.pets === false ? null : <FloatingStudyPet />;
}

export default function App() {
  return (
    <ThemeProvider>
      <NotificationProvider>
        <BlockedAccessBanner />
        <SiteInterfaceProvider>
          <RouterProvider router={router} />
          <ConfiguredStudyPet />
        </SiteInterfaceProvider>
        <ToastContainer />
      </NotificationProvider>
    </ThemeProvider>
  );
}


