import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { Icon, IconName } from "./Icon";

export type QuickItem = [module: string, to: string, icon: IconName, title: string, text: string];

/** Botões de atalho, iguais aos do painel principal. */
export function QuickNav({ items }: { items: QuickItem[] }) {
  const navigate = useNavigate();
  const { can } = useAuth();
  return (
    <nav aria-label="Atalhos" className="quick">
      {items.filter(([mod]) => can(mod as Parameters<typeof can>[0], "view")).map(([, to, icon, title, text]) => (
        <button key={to} type="button" className="quick-item" onClick={() => navigate(to)}>
          <span className="quick-icon"><Icon name={icon} size={20} /></span>
          <span><strong>{title}</strong><small>{text}</small></span>
        </button>
      ))}
    </nav>
  );
}
