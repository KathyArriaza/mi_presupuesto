import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// La configuración web de Firebase es pública por diseño; la seguridad la dan
// las reglas de Firestore (ver firestore.rules).
const firebaseConfig = {
  apiKey: "AIzaSyAzxPMjjOEAFSRFigjOzi5Q1u06spPMlkY",
  authDomain: "presupuesto-1ee84.firebaseapp.com",
  projectId: "presupuesto-1ee84",
  storageBucket: "presupuesto-1ee84.firebasestorage.app",
  messagingSenderId: "4724509867",
  appId: "1:4724509867:web:8392089935a7b1b5e0fbee"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

const APP_ID = 'mi-presupuesto-personal';

// Rutas en Firestore (como arreglos de segmentos para usar con doc()/collection())
const userPath = (uid) => ['artifacts', APP_ID, 'users', uid];
export const mesesPath = (uid) => [...userPath(uid), 'meses'];
export const mesPath = (uid, mesId) => [...mesesPath(uid), mesId];
export const creditoPath = (uid) => [...userPath(uid), 'credito', 'principal'];
export const splitPath = (uid) => [...userPath(uid), 'split'];
export const perfilPath = (uid) => [...userPath(uid), 'perfil', 'principal'];
