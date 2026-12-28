import {
  auth, db,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  collection, getDocs, getDoc,
  doc, updateDoc
} from "./firebase.js";

const $ = (id) => document.getElementById(id);

let passengers = [];
let scanner = null;
let scannerRunning = false;
let processingScan = false;

function status(message, error = false) {
  $("loginStatus").textContent = message;
  $("loginStatus").style.color = error ? "#b00020" : "#176b25";
}

function scanStatus(message) {
  $("scanStatus").textContent = message;
}

async function isAdmin(user) {
  const adminRef = doc(db, "admins", user.uid);
  const adminSnap = await getDoc(adminRef);

  return adminSnap.exists() && adminSnap.data().role === "admin";
}

$("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    status("Login हो रहा है...");

    const email = $("adminEmail").value.trim();
    const password = $("adminPassword").value;

    const result = await signInWithEmailAndPassword(auth, email, password);

    if (!(await isAdmin(result.user))) {
      await signOut(auth);
      return status("इस अकाउंट को Admin की अनुमति नहीं है।", true);
    }

    status("Login सफल!");
  } catch (error) {
    console.error(error);
    status("Login नहीं हुआ: " + error.message, true);
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    $("loginSection").classList.remove("hidden");
    $("dashboard").classList.add("hidden");
    stopScanner();
    return;
  }

  try {
    if (!(await isAdmin(user))) {
      await signOut(auth);
      status("आप Admin नहीं हैं।", true);
      return;
    }

    $("loginSection").classList.add("hidden");
    $("dashboard").classList.remove("hidden");

    await loadPassengers();
    startScanner();
  } catch (error) {
    console.error(error);
    status("Admin डेटा लोड नहीं हुआ: " + error.message, true);
  }
});

$("logoutBtn").addEventListener("click", async () => {
  await stopScanner();
  await signOut(auth);
});

async function loadPassengers() {
  const snapshot = await getDocs(collection(db, "bookings"));

  passengers = snapshot.docs.map(item => ({
    id: item.id,
    ...item.data()
  }));

  renderPassengers();
  updateStats();
}

function updateStats() {
  $("totalCount").textContent = passengers.length;

  $("outCount").textContent =
    passengers.filter(p => p.outboundBoarding === true).length;

  $("returnCount").textContent =
    passengers.filter(p => p.returnBoarding === true).length;
}

function renderPassengers() {
  const body = $("passengerRows");
  const search = $("searchInput").value.trim().toLowerCase();

  body.innerHTML = "";

  const filtered = passengers.filter(p =>
    (p.name || "").toLowerCase().includes(search) ||
    (p.phone || "").includes(search)
  );

  for (const p of filtered) {
    const tr = document.createElement("tr");

    const nameTd = document.createElement("td");
    nameTd.textContent = p.name || "";

    const phoneTd = document.createElement("td");
    phoneTd.textContent = p.phone || "";

    const addressTd = document.createElement("td");
    addressTd.textContent = p.address || "";

    const busTd = document.createElement("td");
    const busSelect = document.createElement("select");

    ["", "Bus 1", "Bus 2", "Bus 3", "Bus 4", "Bus 5"].forEach(bus => {
      const option = document.createElement("option");
      option.value = bus;
      option.textContent = bus || "बस चुनें";
      busSelect.appendChild(option);
    });

    busSelect.value = p.busNumber || "";

    const assignBtn = document.createElement("button");
    assignBtn.textContent = "Group को बस दें";
    assignBtn.addEventListener("click", () => assignGroupBus(p.groupId, busSelect.value));

    busTd.append(busSelect, assignBtn);

    const outTd = document.createElement("td");
    outTd.textContent = p.outboundBoarding ? "हाँ" : "नहीं";

    const returnTd = document.createElement("td");
    returnTd.textContent = p.returnBoarding ? "हाँ" : "नहीं";

    const photoTd = document.createElement("td");
    if (p.photoUrl) {
      const img = document.createElement("img");
      img.src = p.photoUrl;
      img.alt = "यात्री फोटो";
      photoTd.appendChild(img);
    } else {
      photoTd.textContent = "नहीं";
    }

    tr.append(
      nameTd, phoneTd, addressTd, busTd,
      outTd, returnTd, photoTd
    );

    body.appendChild(tr);
  }
}

async function assignGroupBus(groupId, busNumber) {
  if (!groupId || !busNumber) {
    alert("पहले बस चुनें।");
    return;
  }

  if (!confirm(`इस पूरे Group को ${busNumber} देना है?`)) return;

  try {
    const groupMembers = passengers.filter(p => p.groupId === groupId);

    for (const member of groupMembers) {
      await updateDoc(doc(db, "bookings", member.id), {
        busNumber
      });
    }

    alert("पूरे Group की बस अपडेट हो गई।");
    await loadPassengers();
  } catch (error) {
    console.error(error);
    alert("बस अपडेट नहीं हुई: " + error.message);
  }
}

$("searchInput").addEventListener("input", renderPassengers);

async function markAttendance(bookingId, stage) {
  const passenger = passengers.find(p => p.id === bookingId);

  if (!passenger) {
    scanStatus("यात्री का रिकॉर्ड नहीं मिला।");
    return;
  }

  if (stage !== "OUTBOUND" && stage !== "RETURN") {
    scanStatus("यह QR Code इस यात्रा के लिए सही नहीं है।");
    return;
  }

  const field = stage === "OUTBOUND"
    ? "outboundBoarding"
    : "returnBoarding";

  if (passenger[field]) {
    scanStatus(`${passenger.name}: इस Boarding की Attendance पहले हो चुकी है।`);
    return;
  }

  try {
    await updateDoc(doc(db, "bookings", bookingId), {
      [field]: true,
      [stage === "OUTBOUND" ? "outboundScannedAt" : "returnScannedAt"]:
        new Date().toISOString()
    });

    scanStatus(
      `${passenger.name} की ${stage === "OUTBOUND" ? "जाते समय" : "वापसी"} Attendance सफल!`
    );

    await loadPassengers();
  } catch (error) {
    console.error(error);
    scanStatus("Attendance सेव नहीं हुई: " + error.message);
  }
}

async function onScanSuccess(decodedText) {
  if (processingScan) return;

  processingScan = true;

  try {
    const data = JSON.parse(decodedText);

    if (data.tripId !== "SHYAM-2027" || !data.bookingId || !data.stage) {
      throw new Error("अमान्य QR Code");
    }

    await markAttendance(data.bookingId, data.stage);
  } catch (error) {
    scanStatus("गलत QR Code: " + error.message);
  }

  setTimeout(() => {
    processingScan = false;
  }, 1800);
}

async function startScanner() {
  if (scannerRunning) return;

  try {
    scanner = new Html5Qrcode("reader");

    await scanner.start(
      { facingMode: "environment" },
      {
        fps: 10,
        qrbox: { width: 230, height: 230 }
      },
      onScanSuccess,
      () => {}
    );

    scannerRunning = true;
  } catch (error) {
    console.error(error);
    scanStatus("कैमरा शुरू नहीं हुआ। Browser में Camera Permission दें।");
  }
}

async function stopScanner() {
  if (!scanner || !scannerRunning) return;

  try {
    await scanner.stop();
    await scanner.clear();
  } catch (_) {}

  scannerRunning = false;
  scanner = null;
}

$("exportBtn").addEventListener("click", () => {
  const columns = [
    "Name", "Phone", "Address", "Group ID", "Bus",
    "Outbound Boarding", "Return Boarding"
  ];

  const rows = passengers.map(p => [
    p.name, p.phone, p.address, p.groupId, p.busNumber || "",
    p.outboundBoarding ? "Yes" : "No",
    p.returnBoarding ? "Yes" : "No"
  ]);

  const csv = [columns, ...rows]
    .map(row => row.map(value =>
      `"${String(value ?? "").replace(/"/g, '""')}"`
    ).join(","))
    .join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Khatu_Yatra_2027_Passengers.csv";
  a.click();
  URL.revokeObjectURL(url);
});