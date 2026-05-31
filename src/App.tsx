import { AppShell } from "@/components/layout/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { useReloadShortcut } from "@/hooks/useReloadShortcut";

function App() {
  useReloadShortcut();

  return (
    <>
      <AppShell />
      <Toaster position="bottom-right" richColors closeButton />
    </>
  );
}

export default App;
