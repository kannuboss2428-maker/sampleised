<form id="yatriForm">
  <input type="text" id="yatriName" placeholder="Yatri ka naam" required />
  <input type="number" id="yatriAge" placeholder="Umra" min="1" max="120" required />
  <select id="yatriGender" required>
    <option value="">Gender chunein</option>
    <option value="Male">Male</option>
    <option value="Female">Female</option>
    <option value="Other">Other</option>
  </select>
  <input type="text" id="yatriCity" placeholder="Shehar / Address" required />
  <input type="text" id="yatriBoarding" placeholder="Boarding Point" />
  <textarea id="yatriNotes" placeholder="Extra note (optional)"></textarea>
  <button type="submit">Save Yatri Detail</button>
</form>
<p id="yatriStatus"></p>

<script type="module">
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
  import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";
  import {
    getFirestore,
    collection,
    addDoc,
    serverTimestamp
  } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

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
  const analytics = getAnalytics(app);
  const db = getFirestore(app);

  const form = document.getElementById("yatriForm");
  const statusEl = document.getElementById("yatriStatus");

  export async function saveYatriDetail(yatriData) {
    const cleanPayload = {
      name: String(yatriData.name || "").trim(),
      age: Number(yatriData.age) || null,
      gender: String(yatriData.gender || "").trim(),
      city: String(yatriData.city || "").trim(),
      boardingPoint: String(yatriData.boardingPoint || "").trim(),
      notes: String(yatriData.notes || "").trim(),
      yatra: "Khatu Shyam Yatra 2027",
      createdAt: serverTimestamp()
    };

    const docRef = await addDoc(collection(db, "yatri_details"), cleanPayload);
    return docRef.id;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    statusEl.textContent = "Saving...";

    try {
      const id = await saveYatriDetail({
        name: document.getElementById("yatriName").value,
        age: document.getElementById("yatriAge").value,
        gender: document.getElementById("yatriGender").value,
        city: document.getElementById("yatriCity").value,
        boardingPoint: document.getElementById("yatriBoarding").value,
        notes: document.getElementById("yatriNotes").value
      });

      statusEl.textContent = `Saved! ID: ${id}`;
      form.reset();
    } catch (err) {
      console.error("Firestore save error:", err);
      statusEl.textContent = "Save nahi ho paya, console check karein.";
    }
  });
</script>
