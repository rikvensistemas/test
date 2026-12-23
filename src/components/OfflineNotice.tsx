import { useEffect, useState } from "react";

export function OfflineNotice() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="fixed bottom-3 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-black">
      Sem internet. As vendas ficam neste aparelho e sobem quando a conexão voltar.
    </div>
  );
}
