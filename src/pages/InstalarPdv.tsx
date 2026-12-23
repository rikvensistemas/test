import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { canInstall, install, onInstallChange } from "../utils/install";

const GUIDES = {
  Windows: ["Abra este endereço no Chrome ou no Edge.", "Clique em Instalar (ou no ícone de instalar na barra de endereço)."],
  Mac: ["No Chrome ou Edge, clique em Instalar.", "No Safari, use Arquivo → Adicionar ao Dock."],
  Android: ["Abra este endereço no Chrome.", "Toque em Instalar, ou no menu ⋮ → Instalar app."],
  "iPhone / iPad": ["Abra este endereço no Safari.", "Toque em Compartilhar → Adicionar à Tela de Início."],
  Linux: ["Abra este endereço no Chrome ou Chromium.", "Clique em Instalar, ou no ícone da barra de endereço."],
};
type System = keyof typeof GUIDES;

function detect(): System {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return "iPhone / iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Mac/.test(ua)) return "Mac";
  return /Linux/.test(ua) ? "Linux" : "Windows";
}

export default function InstalarPdv() {
  const { tenant } = useAuth();
  const [system, setSystem] = useState<System>(detect);
  const [ready, setReady] = useState(canInstall);
  useEffect(() => onInstallChange(() => setReady(canInstall())), []);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="card p-6">
        <h1 className="font-marca text-2xl font-bold">PDV offline{tenant ? ` · ${tenant.panelName}` : ""}</h1>
        <p className="mt-1 text-mist-500">Instale neste aparelho e continue vendendo se a internet cair.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(GUIDES) as System[]).map((s) => (
          <button key={s} className={s === system ? "btn-primary" : "btn-secondary"} aria-pressed={s === system} onClick={() => setSystem(s)}>{s}</button>
        ))}
      </div>
      <div className="card space-y-3 p-6">
        <ol className="list-decimal space-y-1 pl-5">{GUIDES[system].map((t) => <li key={t}>{t}</li>)}</ol>
        {ready && system === detect() && <button className="btn-primary" onClick={install}>Instalar agora</button>}
        <p className="text-sm text-mist-500">Depois de instalar, entre com seu login e abra o caixa uma vez com internet.</p>
        <Link to="/vendas" className="underline">Abrir o caixa</Link>
      </div>
    </div>
  );
}
