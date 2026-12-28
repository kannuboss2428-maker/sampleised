import {
  auth, db, storage,
  signInAnonymously,
  collection, addDoc, serverTimestamp,
  ref, uploadBytes, getDownloadURL
} from "./firebase.js";

const $ = id => document.getElementById(id);

let demoOtp = "";
let captchaAnswer = 0;
let captchaPassed = false;
let otpPassed = false;

function setStatus(message, error = false) {
  $("status").textContent = message;
  $("status").style.color = error ? "#b00020" : "#176b25";
}

function newCaptcha() {
  const a = Math.floor(Math.random() * 8) + 2;
  const b = Math.floor(Math.random() * 8) + 2;
  captchaAnswer = a + b;
  captchaPassed = false;
  $("captchaQuestion").textContent = `Captcha हल करें: ${a} + ${b} = ?`;
  $("captchaAnswer").value = "";
}

$("refreshCaptcha").addEventListener("click", newCaptcha);
newCaptcha();

function getNames() {
  return $("names").value.split("\n")
    .map(n => n.trim())
    .filter(Boolean);
}

$("sendOtpBtn").addEventListener("click", () => {
  const phone = $("phone").value.trim();
  const names = getNames();
  const photo = $("photo").files[0];

  if (!/^[6-9]\d{9}$/.test(phone)) {
    return setStatus("सही 10 अंकों का मोबाइल नंबर लिखें।", true);
  }

  if (!names.length) {
    return setStatus("यात्री का नाम लिखें।", true);
  }

  if ($("bookingType").value === "single" && names.length !== 1) {
    return setStatus("Single Booking में केवल एक नाम लिखें।", true);
  }

  if (names.length > 20) {
    return setStatus("एक Group में अधिकतम 20 यात्री रख सकते हैं।", true);
  }

  if (!$("address").value.trim()) {
    return setStatus("पूरा पता लिखें।", true);
  }

  if (!photo) {
    return setStatus("फोटो चुनें।", true);
  }

  if (!["image/jpeg", "image/png", "image/webp"].includes(photo.type) ||
      photo.size > 5 * 1024 * 1024) {
    return setStatus("JPG, PNG या WEBP फोटो 5 MB से कम होनी चाहिए।", true);
  }

  if (Number($("captchaAnswer").value) !== captchaAnswer) {
    newCaptcha();
    return setStatus("Captcha गलत है। नया Captcha हल करें।", true);
  }

  captchaPassed = true;
  demoOtp = String(Math.floor(100000 + Math.random() * 900000));

  $("demoOtp").textContent = demoOtp;
  $("otpArea").classList.remove("hidden");
  $("otpInput").value = "";
  $("sendOtpBtn").disabled = true;

  setStatus("Demo OTP तैयार है। स्क्रीन पर दिखा OTP डालें।");
});

$("registrationForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (!captchaPassed) {
    return setStatus("पहले Captcha पूरा करें।", true);
  }

  if ($("otpInput").value.trim() !== demoOtp) {
    return setStatus("Demo OTP गलत है।", true);
  }

  if (otpPassed) {
    return setStatus("रजिस्ट्रेशन पहले ही जमा हो चुका है।", true);
  }

  $("submitBtn").disabled = true;
  setStatus("Firebase से कनेक्ट हो रहे हैं...");

  try {
    let user = auth.currentUser;

    if (!user) {
      const session = await signInAnonymously(auth);
      user = session.user;
    }

    const names = getNames();
    const phone = $("phone").value.trim();
    const address = $("address").value.trim();
    const photo = $("photo").files[0];
    const groupId = crypto.randomUUID();

    setStatus("फोटो Firebase Storage में अपलोड हो रही है...");

    const safeName = photo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const photoPath =
      `pilgrimPhotos/${user.uid}/${groupId}/${Date.now()}_${safeName}`;

    const photoRef = ref(storage, photoPath);

    await uploadBytes(photoRef, photo, {
      contentType: photo.type
    });

    const photoUrl = await getDownloadURL(photoRef);

    setStatus("यात्रियों का डेटा Firestore में सेव हो रहा है...");

    const passengers = [];

    for (const name of names) {
      const record = {
        tripId: "SHYAM-2027",
        groupId,
        bookingType: $("bookingType").value,
        name,
        phone,
        address,
        photoUrl,
        photoPath,
        busNumber: "",
        outboundBoarding: false,
        returnBoarding: false,
        createdByUid: user.uid,
        createdAt: serverTimestamp()
      };

      const saved = await addDoc(collection(db, "bookings"), record);

      passengers.push({ id: saved.id, name });
    }

    otpPassed = true;
    $("registrationForm").classList.add("hidden");
    $("result").classList.remove("hidden");

    $("resultMessage").textContent =
      `${passengers.length} यात्रियों का रजिस्ट्रेशन सफल हुआ। Group ID: ${groupId}`;

    const container = $("qrResults");
    container.replaceChildren();

    for (const person of passengers) {
      const card = document.createElement("div");
      card.className = "qr-card";

      const title = document.createElement("h3");
      title.textContent = person.name;

      const pair = document.createElement("div");
      pair.className = "qr-pair";

      const out = document.createElement("div");
      out.className = "qr-item";
      const outLabel = document.createElement("strong");
      outLabel.textContent = "जाते समय Boarding";
      const outQr = document.createElement("div");
      outQr.className = "qr-image";
      out.append(outLabel, outQr);

      const back = document.createElement("div");
      back.className = "qr-item";
      const backLabel = document.createElement("strong");
      backLabel.textContent = "वापसी Boarding";
      const backQr = document.createElement("div");
      backQr.className = "qr-image";
      back.append(backLabel, backQr);

      pair.append(out, back);
      card.append(title, pair);
      container.appendChild(card);

      new QRCode(outQr, {
        text: JSON.stringify({
          tripId: "SHYAM-2027",
          bookingId: person.id,
          stage: "OUTBOUND"
        }),
        width: 150,
        height: 150
      });

      new QRCode(backQr, {
        text: JSON.stringify({
          tripId: "SHYAM-2027",
          bookingId: person.id,
          stage: "RETURN"
        }),
        width: 150,
        height: 150
      });
    }

    setStatus("रजिस्ट्रेशन पूरा हो गया। दोनों QR Code सुरक्षित रखें।");
  } catch (error) {
    console.error(error);
    setStatus("रजिस्ट्रेशन सेव नहीं हुआ: " + error.message, true);
    $("submitBtn").disabled = false;
  }
});

$("printBtn").addEventListener("click", () => window.print());
