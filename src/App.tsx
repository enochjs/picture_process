import { AppShell } from "@/components/layout/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { useImageSessionPersist } from "@/hooks/useImageSessionPersist";
import { useReloadShortcut } from "@/hooks/useReloadShortcut";

function App() {
  useReloadShortcut();
  const sessionReady = useImageSessionPersist();

  if (!sessionReady) {
    return null;
  }

  return (
    <>
      <AppShell />
      <Toaster position="bottom-right" richColors closeButton />
    </>
  );
}

export default App;
