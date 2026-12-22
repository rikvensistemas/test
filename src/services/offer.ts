import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

export type OfferCard = { name: string; price: string; note: string; items: string; highlight: boolean };
export type Offer = { active: boolean; badge: string; title: string; text: string; until: string; bg: string; fg: string; accent: string; button: string; cards: OfferCard[] };

export const DEFAULT_OFFER: Offer = {
  active: false, badge: "🎄 Oferta de Natal", title: "Seu negócio organizado em 2027", text: "Escolha o plano que cabe no seu momento.",
  until: "", bg: "#0f2a1d", fg: "#ffffff", accent: "#d4af37", button: "Assinar",
  cards: [
    { name: "Mensal", price: "R$ 250", note: "por mês, sem compromisso", items: "Sistema completo\nSuporte", highlight: false },
    { name: "Anual", price: "R$ 1.199,88", note: "por ano, parcelável em até 12x", items: "Sistema completo\nSuporte\nEconomia de R$ 1.800", highlight: true },
    { name: "Vitalício", price: "R$ 4.997", note: "pagamento único", items: "Uso do sistema sem mensalidade", highlight: false },
  ],
};
// o campo trialDays existe só porque a regra do Firestore exige em platformConfig
const ref = () => doc(db, "platformConfig", "site");
export async function getOffer(): Promise<Offer> {
  return { ...DEFAULT_OFFER, ...((await getDoc(ref())).data()?.offer ?? {}) };
}
export const saveOffer = (offer: Offer) => setDoc(ref(), { offer, trialDays: 30 });
