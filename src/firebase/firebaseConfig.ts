import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

// Configuração do projeto Rikven Sistemas (Firebase: rikven-b2083)
const producao = {
  apiKey: "AIzaSyArWKQbvydxGuT08ORbM2Vt6WZydil95rI",
  authDomain: "rikven-b2083.firebaseapp.com",
  projectId: "rikven-b2083",
  storageBucket: "rikven-b2083.firebasestorage.app",
  messagingSenderId: "702029853701",
  appId: "1:702029853701:web:70df4891378a9e9f99d86c",
};

// Ambiente de teste: se existir VITE_FIREBASE_CONFIG (arquivo .env.teste), usa o outro projeto.
const teste = import.meta.env.VITE_FIREBASE_CONFIG;
export const firebaseConfig: typeof producao = teste ? JSON.parse(teste) : producao;

export const app = initializeApp(firebaseConfig);

// Autenticação (E-mail/Senha)
export const auth = getAuth(app);

// Cloud Firestore — banco de dados principal do sistema
// ignoreUndefinedProperties: campos opcionais "undefined" são simplesmente
// omitidos na gravação, em vez de o Firestore recusar o documento inteiro.
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  // guarda os dados no aparelho e envia as vendas quando a internet voltar
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// OBS: Cloud Storage não é utilizado neste projeto (plano Spark / 100% gratuito).
// Campos de imagem (produtos, clientes) devem ser tratados como URL de texto opcional.
