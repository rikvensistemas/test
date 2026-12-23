import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../../firebase/firebaseConfig";
import { SiteView } from "./SiteView";
import { Site } from "./model";

export default function PublicSite() {
  const { codigo = "" } = useParams();
  const [site, setSite] = useState<Site | null | undefined>(undefined);
  useEffect(() => {
    getDoc(doc(db, "tenants", codigo, "publicSite", "main"))
      .then((s) => setSite(s.exists() && s.data().published ? (s.data() as Site) : null))
      .catch(() => setSite(null));
  }, [codigo]);
  if (site === undefined) return <p className="p-8">Carregando…</p>;
  if (!site) return <p className="p-8">Esta página não está disponível.</p>;
  return <div className="min-h-screen" style={{ background: site.bg }}><SiteView site={site} code={codigo} /></div>;
}
