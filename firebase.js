import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getFirestore,
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBAMcBmWWwNFoKsjd79dV6UuqxwNqqdFz8",
  authDomain: "khatu-shyam-yatra-2027.firebaseapp.com",
  projectId: "khatu-shyam-yatra-2027",
  storageBucket: "khatu-shyam-yatra-2027.firebasestorage.app",
  messagingSenderId: "386421173363",
  appId: "1:386421173363:web:ed336011ead3d9d3600e06",
  measurementId: "G-7H6MFS3ZFD"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const storage = getStorage(app);
export const auth = getAuth(app);

export {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  getDoc,
  serverTimestamp,
  ref,
  uploadBytes,
  getDownloadURL,
  signInAnonymously,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
};
