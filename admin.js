import {
  auth, db,
  signInWithEmailAndPassword,
  onAuthStateChanged, signOut,
  collection, getDocs, getDoc,
  doc, updateDoc
} from "./firebase.js";

const $ = id => document.getElementById(id);

let passengers = [];
let scanner = null;
let scannerRunning = false;
let busy = false;

function loginMessage(message, error = false) {
  $("loginStatus").textContent = message;
  $("loginStatus").style.color = error ? "#b00020" : "#176b25";
}

function scanMessage(message) {
  $("scanStatus").textContent = message;
}

async function checkAdmin(user) {
  const snapshot = await getDoc(doc(db, "admins", user.uid));
  return snapshot.exists() && snapshot.data().role === "admin";
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  try {
    loginMessage("Login हो रहा है...");

    const credential = await signInWithEmailAndPassword(
      auth,
      $("adminEmail").value.trim(),
      $("adminPassword").value
    );

    if (!(await checkAdmin(credential.user))) {
      await signOut(auth);
      return loginMessage("इस खाते को Admin अनुमति नहीं है।", true);
    }

    loginMessage("Login सफल!");
  } catch (error) {
    console.error(error);
    loginMessage("Login असफल: " + error.message, true);
  }
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    $("loginSection").classList.remove("hidden");
    $("dashboard").classList.add("hidden");
    await stopScanner();
    return;
  }

  try {
    if (!(await checkAdmin(user))) {
      await signOut(auth);
      loginMessage("Admin अनुमति नहीं मिली।", true);
      return;
    }

    $("loginSection").classList.add("hidden");
    $("dashboard").classList.remove("hidden");

    await loadPassengers();
    await startScanner();
  } catch (error) {
    console.error(error);
    loginMessage("Dashboard नहीं खुला: " + error.message, true);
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

  renderTable();
  renderManualResults();
  updateStats();
}

function updateStats() {
  $("totalCount").textContent = passengers.length;
  $("outCount").textContent =
    passengers.filter(p => p.outboundBoarding).length;
  $("returnCount").textContent =
    passengers.filter(p => p.returnBoarding).length;
}

function addCell(row, value) {
  const td = document.createElement("td");
  td.textContent = value ?? "";
  row.appendChild(td);
  return td;
}

function renderTable() {
  const body = $("passengerRows");
  body.replaceChildren();

  for (const p of passengers) {
    const row = document.createElement("tr");

    const photoCell = document.createElement("td");

    if (p.photoUrl) {
      const img = document.createElement("img");
      img.src = p.photoUrl;
      img.alt = "यात्री फोटो";
      photoCell.appendChild(img);
    }

    row.appendChild(photoCell);
    addCell(row, p.name);
    addCell(row, p.phone);
    addCell(row, p.address);
    addCell(row, p.groupId);

    const busCell = document.createElement("td");
    const select = document.createElement("select");

    ["", "Bus 1", "Bus 2", "Bus 3", "Bus 4", "Bus 5"].forEach(value => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value || "बस चुनें";
      select.appendChild(option);
    });

    select.value = p.busNumber || "";

    const button = document.createElement("button");
    button.textContent = "पूरे Group को दें";
    button.addEventListener("click", () =>
      assignGroupBus(p.groupId, select.value)
    );

    busCell.append(select, button);
    row.appendChild(busCell);

    addCell(row, p.outboundBoarding ? "हाँ" : "नहीं");
    addCell(row, p.returnBoarding ? "हाँ" : "नहीं");

    body.appendChild(row);
  }
}

async function assignGroupBus(groupId, busNumber) {
  if (!groupId || !busNumber) {
    alert("पहले बस चुनें।");
    return;
  }

  if (!confirm(`इस पूरे Group को ${busNumber} देना है?`)) return;

  try {
    const members = passengers.filter(p => p.groupId === groupId);

    for (const p of members) {
      await updateDoc(doc(db, "bookings", p.id), { busNumber });
    }

    alert("पूरे Group की बस अपडेट हो गई।");
    await loadPassengers();
  } catch (error) {
    console.error(error);
    alert("बस अपडेट नहीं हुई: " + error.message);
  }
}

async function markAttendance(id, stage) {
  const p = passengers.find(item => item.id === id);

  if (!p) {
    scanMessage("यात्री का रिकॉर्ड नहीं मिला।");
    return;
  }

  const field = stage === "OUTBOUND"
    ? "outboundBoarding"
    : stage === "RETURN"
      ? "returnBoarding"
      : null;

  if (!field) {
    scanMessage("गलत QR Code।");
    return;
  }

  if (p[field]) {
    scanMessage(`${p.name}: इस Boarding की Attendance पहले हो चुकी है।`);
    return;
  }

  try {
    await updateDoc(doc(db, "bookings", id), {
      [field]: true,
      [stage === "OUTBOUND" ? "outboundScannedAt" : "returnScannedAt"]:
        new Date().toISOString()
    });

    scanMessage(`${p.name} की Attendance सफल हुई।`);
    await loadPassengers();
  } catch (error) {
    console.error(error);
    scanMessage("Attendance सेव नहीं हुई: " + error.message);
  }
}

async function onScanSuccess(text) {
  if (busy) return;
  busy = true;

  try {
    const data = JSON.parse(text);

    if (data.tripId !== "SHYAM-2027") {
      throw new Error("यह QR इस यात्रा का नहीं है।");
    }

    await markAttendance(data.bookingId, data.stage);
  } catch (error) {
    scanMessage("QR पढ़ने में समस्या: " + error.message);
  }

  setTimeout(() => busy = false, 1800);
}

async function startScanner() {
  if (scannerRunning) return;

  try {
    scanner = new Html5Qrcode("reader");

    await scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 230, height: 230 } },
      onScanSuccess,
      () => {}
    );

    scannerRunning = true;
  } catch (error) {
    console.error(error);
    scanMessage("Camera शुरू नहीं हुआ। HTTPS और Camera Permission चेक करें।");
  }
}

async function stopScanner() {
  if (!scanner || !scannerRunning) return;

  try {
    await scanner.stop();
    await scanner.clear();
  } catch (error) {
    console.warn(error);
  }

  scannerRunning = false;
  scanner = null;
}

$("searchInput").addEventListener("input", renderManualResults);

function renderManualResults() {
  const area = $("manualResults");
  area.replaceChildren();

  const search = $("searchInput").value.trim().toLowerCase();

  if (!search) return;

  const matches = passengers.filter(p =>
    (p.name || "").toLowerCase().includes(search) ||
    (p.phone || "").includes(search)
  ).slice(0, 30);

  for (const p of matches) {
    const card = document.createElement("div");
    card.className = "manual-card";

    const title = document.createElement("strong");
    title.textContent = `${p.name} — ${p.phone}`;

    const details = document.createElement("p");
    details.textContent =
      `बस: ${p.busNumber || "अभी नहीं"} | जाते समय: ${p.outboundBoarding ? "हाँ" : "नहीं"} | वापसी: ${p.returnBoarding ? "हाँ" : "नहीं"}`;

    const outBtn = document.createElement("button");
    outBtn.textContent = "जाते समय Attendance";
    outBtn.disabled = !!p.outboundBoarding;
    outBtn.addEventListener("click", () => markAttendance(p.id, "OUTBOUND"));

    const returnBtn = document.createElement("button");
    returnBtn.textContent = "वापसी Attendance";
    returnBtn.disabled = !!p.returnBoarding;
    returnBtn.addEventListener("click", () => markAttendance(p.id, "RETURN"));

    card.append(title, details, outBtn, returnBtn);
    area.appendChild(card);
  }

  if (!matches.length) {
    area.textContent = "कोई यात्री नहीं मिला।";
  }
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

  const csv = [columns, ...rows].map(row =>
    row.map(value =>
      `"${String(value ?? "").replace(/"/g, '""')}"`
    ).join(",")
  ).join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "Khatu_Yatra_2027_Passengers.csv";
  link.click();
  URL.revokeObjectURL(url);
});
