import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyB2zYNzSI19S_468ZVRW_sT6zB_VA8CUOM",
  authDomain: "secrethitler-online.firebaseapp.com",
  databaseURL: "https://secrethitler-online-default-rtdb.firebaseio.com",
  projectId: "secrethitler-online",
  storageBucket: "secrethitler-online.firebasestorage.app",
  messagingSenderId: "394585992641",
  appId: "1:394585992641:web:0a9349245dbe9a81dbd340",
  measurementId: "G-HWL1H4V5XV",
};

const app = initializeApp(firebaseConfig);

export const database = getDatabase(app);
export const auth = getAuth(app);
export default app;
